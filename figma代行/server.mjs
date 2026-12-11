// 橋渡しサーバー。send.mjs から受けた命令を、Figma の中で動いているプラグインへ渡し、結果を返す。
//   node server.mjs
// この PC の中 (127.0.0.1 と ::1) からしか届かない。図面の中身を外へ送らない。
//
//   プラグイン側  GET  /next    … 次の命令を待つ (最長 25 秒。無ければ 204)
//                 POST /hello   … 開いているファイルの名前を知らせる
//                 POST /result  … 命令の結果を返す
//   send.mjs 側   POST /run     … 命令を出し、結果が返るまで待つ
//                 GET  /status  … プラグインがつながっているか
import http from 'node:http';

export const PORT = 38600;
const POLL_MS = 25000;
const RUN_TIMEOUT_MS = 300000;

const queue = []; // まだプラグインへ渡していない命令
const running = new Map(); // 命令の id → 結果を受け取る関数
let waitingPoll = null; // 命令を待っているプラグインへの返事
let lastSeen = 0;
let client = {};
let nextId = 1;

// 受け付ける送り手を絞る。絞らないと、ブラウザで開いたほかのサイトからも命令を出せてしまう。
// - プラグインの窓は送り元を持たない iframe なので、Origin が "null" で届く。待ち受けの 3 つの宛先はこれだけを通す。
// - send.mjs (node の fetch) は Origin を付けない。ブラウザは別のサイトへの POST や fetch に必ず Origin を付けるので、
//   命令と状態の宛先は Origin の無いものだけを通す。
// - Host も見る。悪意のあるサイトが自分の名前をこの PC へ向け直すと (DNS リバインディング)、同じ送り元として
//   Origin を付けずに届くことがあるため。
const PLUGIN_ROUTES = new Set(['GET /next', 'POST /hello', 'POST /result']);
const LOCAL_HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`, `[::1]:${PORT}`]);

function allowed(request, route) {
  if (!LOCAL_HOSTS.has(request.headers.host)) return false;
  const origin = request.headers.origin;
  if (request.method === 'OPTIONS' || PLUGIN_ROUTES.has(route)) return origin === 'null';
  return origin === undefined;
}

const cors = {
  'Access-Control-Allow-Origin': 'null',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Private-Network': 'true',
};

function send(response, status, body) {
  if (body === undefined) {
    response.writeHead(status, cors);
    response.end();
    return;
  }
  response.writeHead(status, { ...cors, 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

async function readJson(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function handOver() {
  if (waitingPoll && queue.length > 0) {
    clearTimeout(waitingPoll.timer);
    send(waitingPoll.response, 200, queue.shift());
    waitingPoll = null;
  }
}

async function handle(request, response) {
  const route = `${request.method} ${request.url}`;
  if (!allowed(request, route)) {
    console.log(`断った: ${route} (Origin: ${request.headers.origin}, Host: ${request.headers.host})`);
    send(response, 403, { ok: false, error: '受け付けない送り手' });
  } else if (request.method === 'OPTIONS') {
    send(response, 204);
  } else if (route === 'GET /next') {
    lastSeen = Date.now();
    if (waitingPoll) {
      clearTimeout(waitingPoll.timer);
      send(waitingPoll.response, 204);
    }
    const timer = setTimeout(() => {
      waitingPoll = null;
      lastSeen = Date.now();
      send(response, 204);
    }, POLL_MS);
    waitingPoll = { response, timer };
    handOver();
  } else if (route === 'POST /hello') {
    client = await readJson(request);
    lastSeen = Date.now();
    console.log(`プラグインがつながった: ${client.file} / ${client.page}`);
    send(response, 204);
  } else if (route === 'POST /result') {
    const result = await readJson(request);
    lastSeen = Date.now();
    const finish = running.get(result.id);
    if (finish) finish(result);
    send(response, 204);
  } else if (route === 'POST /run') {
    const job = await readJson(request);
    job.id = nextId++;
    const timer = setTimeout(() => {
      running.delete(job.id);
      send(response, 504, { ok: false, error: 'プラグインから結果が返らなかった' });
    }, RUN_TIMEOUT_MS);
    running.set(job.id, result => {
      clearTimeout(timer);
      running.delete(job.id);
      send(response, 200, result);
    });
    queue.push(job);
    console.log(`命令 ${job.id}: ${job.command}`);
    handOver();
  } else if (route === 'GET /status') {
    send(response, 200, { connected: Date.now() - lastSeen < POLL_MS + 15000, lastSeen, ...client });
  } else {
    send(response, 404, { ok: false, error: `知らない宛先: ${route}` });
  }
}

function listen(host) {
  const server = http.createServer((request, response) => {
    handle(request, response).catch(error => send(response, 500, { ok: false, error: String(error) }));
  });
  server.on('error', error => console.log(`${host} では待ち受けない: ${error.message}`));
  server.listen(PORT, host, () => console.log(`待ち受け中: http://${host}:${PORT}`));
}

// プラグインは localhost へつなぐ。IPv4 と IPv6 のどちらに解決されても届くよう、両方で待つ。
listen('127.0.0.1');
listen('::1');
