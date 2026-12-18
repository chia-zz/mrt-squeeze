import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { jwks, makeDelivery, makeTicket, signedHeaders } from './platform.mjs';

/** 開一個真的 Workers 執行環境與全新的本機資料庫來測（不連網路、不動 npm run dev:server 的資料） */
const PORT = 8799;
const BASE = `http://127.0.0.1:${PORT}`;
const WRANGLER = join('node_modules', 'wrangler', 'bin', 'wrangler.js');
const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' };
const dir = mkdtempSync(join(tmpdir(), 'mrt-server-'));
let jwksServer;
let worker;

before(async () => {
  jwksServer = createServer((_req, res) => res.setHeader('content-type', 'application/json').end(JSON.stringify(jwks)));
  await new Promise((r) => jwksServer.listen(0, '127.0.0.1', r));
  const m = spawnSync(process.execPath, [WRANGLER, 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', dir], { env, encoding: 'utf8' });
  assert.equal(m.status, 0, m.stdout + m.stderr);
  let log = '';
  worker = spawn(process.execPath, [
    WRANGLER, 'dev', '--port', String(PORT), '--inspector-port', '0', '--persist-to', dir, '--test-scheduled',
    '--var', `JWKS_URL:http://127.0.0.1:${jwksServer.address().port}/`, '--var', 'DELIVERY_KEY:local-test-key',
  ], { env, stdio: ['pipe', 'pipe', 'pipe'] });
  worker.stdout.on('data', (d) => (log += d));
  worker.stderr.on('data', (d) => (log += d));
  for (let i = 0; i < 120; i++) {
    if (await fetch(`${BASE}/api/me`).then((r) => r.status === 401, () => false)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`伺服器沒有啟動\n${log}`);
});

after(async () => {
  const closed = new Promise((r) => worker.once('exit', r));
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(worker.pid), '/t', '/f']);
  else worker.kill();
  await closed;
  jwksServer.close();
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch { /* 暫存資料夾，系統會清 */ }
});

let n = 0;
const newUid = () => `u_test_${Date.now()}_${n++}`;
const api = async (method, path, { token, body } = {}) => {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, ...(await res.json()) };
};
const login = async (uid) => (await api('POST', '/api/login', { body: { ticket: makeTicket(uid) } })).data;
const balance = async (token) => (await api('GET', '/api/me', { token })).data.diamonds;
const send = async (method, path, body, opts) => {
  const raw = body === undefined ? '' : JSON.stringify(body);
  const res = await fetch(BASE + path, { method, headers: signedHeaders(method, path, raw, opts), body: raw || undefined });
  return { status: res.status, ...(await res.json()) };
};
const deliver = (body, opts) => send('POST', '/gameplatform/deliveries', body, opts);

test('第一次登入給 100 鑽石，再登入不會再給', async () => {
  const uid = newUid();
  assert.equal((await login(uid)).diamonds, 100);
  assert.equal((await login(uid)).diamonds, 100);
});

test('App ID 的登入票也收', async () => {
  const r = await api('POST', '/api/login', { body: { ticket: makeTicket(newUid(), { aud: 'test_41' }) } });
  assert.equal(r.status, 200);
});

test('擋掉不對的登入票', async () => {
  const uid = newUid();
  const past = Math.floor(Date.now() / 1000) - 3600;
  const used = makeTicket(uid);
  assert.equal((await api('POST', '/api/login', { body: { ticket: used } })).status, 200);
  const [h, , s] = makeTicket(uid).split('.');
  const forged = `${h}.${makeTicket('u_other').split('.')[1]}.${s}`;
  for (const [name, ticket] of Object.entries({
    用過的: used,
    別款遊戲: makeTicket(uid, { aud: 'g_6' }),
    過期: makeTicket(uid, { exp: past }),
    iss: makeTicket(uid, { iss: 'evil' }),
    改過內容: forged,
    不簽章: makeTicket(uid, {}, { alg: 'none' }),
    沒有jti: makeTicket(uid, { jti: undefined }),
    亂打: 'abc',
  })) {
    const r = await api('POST', '/api/login', { body: { ticket } });
    assert.deepEqual([r.status, r.error.code], [401, 'INVALID_TICKET'], name);
  }
});

test('沒登入不能讀餘額、不能扣鑽石', async () => {
  assert.equal((await api('GET', '/api/me')).status, 401);
  assert.equal((await api('GET', '/api/me', { token: 'f'.repeat(64) })).status, 401);
  assert.equal((await api('POST', '/api/spend', { body: { item: 'broadcast', requestId: 'a' } })).status, 401);
});

test('扣鑽石：同一個 requestId 只扣一次，不夠不扣', async () => {
  const { token } = await login(newUid());
  const spend = (item, requestId) => api('POST', '/api/spend', { token, body: { item, requestId } });
  assert.equal((await spend('continue', 'r1')).data.diamonds, 40);
  assert.equal((await spend('continue', 'r1')).data.diamonds, 40);
  const r = await spend('continue', 'r2');
  assert.deepEqual([r.status, r.error.code, r.error.diamonds], [402, 'INSUFFICIENT', 40]);
  assert.equal(await balance(token), 40);
  assert.equal((await spend('free', 'r3')).status, 400);
  assert.equal((await spend('toString', 'r4')).status, 400);
});

test('同時連點：餘額不會變負', async () => {
  const { token } = await login(newUid());
  const rs = await Promise.all(Array.from({ length: 10 }, (_, i) => api('POST', '/api/spend', { token, body: { item: 'broadcast', requestId: `c${i}` } })));
  assert.equal(rs.filter((r) => r.status === 200).length, 5);
  assert.equal(await balance(token), 0);
});

test('發放：入帳一次，重送回同一個結果', async () => {
  const uid = newUid();
  const { token } = await login(uid);
  const d = makeDelivery(uid, 'com.coffee.mrt_30');
  assert.deepEqual((await api('GET', `/api/orders/${d.orderId}`, { token })).data, { delivered: false, added: 0, diamonds: 100 });
  const first = await deliver(d);
  assert.deepEqual([first.status, first.data.status], [200, 'success']);
  const again = await deliver({ ...d, attempt: 2 });
  assert.deepEqual(again.data, first.data);
  assert.equal(await balance(token), 160);
  assert.deepEqual((await api('GET', `/api/orders/${d.orderId}`, { token })).data, { delivered: true, added: 60, diamonds: 160 });
  assert.deepEqual((await send('GET', `/gameplatform/deliveries/${d.orderId}`)).data, first.data);
});

test('同一筆發放同時到 8 次，只入帳一次', async () => {
  const uid = newUid();
  const { token } = await login(uid);
  const d = makeDelivery(uid, 'com.coffee.mrt_60');
  const rs = await Promise.all(Array.from({ length: 8 }, () => deliver(d)));
  assert.deepEqual([...new Set(rs.map((r) => r.data?.deliveryId))].length, 1);
  assert.equal(await balance(token), 220);
});

test('沒開過遊戲的玩家也收得到，之後登入看得到', async () => {
  const uid = newUid();
  assert.equal((await deliver(makeDelivery(uid, 'com.coffee.mrt_30'))).status, 200);
  assert.equal((await login(uid)).diamonds, 160);
});

test('發放內容不對', async () => {
  const uid = newUid();
  const other = newUid();
  const d = makeDelivery(uid, 'com.coffee.mrt_30');
  await deliver(d);
  const code = async (body) => {
    const r = await deliver(body);
    return [r.status, r.error?.code];
  };
  assert.deepEqual(await code({ ...d, productCode: 'com.coffee.mrt_60' }), [409, 'CONFLICT']);
  assert.deepEqual(await code({ ...d, uid: other, roleId: other }), [409, 'CONFLICT']);
  assert.deepEqual(await code(makeDelivery(uid, 'nope')), [404, 'ITEM_NOT_FOUND']);
  assert.deepEqual(await code(makeDelivery(uid, 'com.coffee.mrt_30', { roleId: 'r1' })), [404, 'ROLE_NOT_FOUND']);
  assert.deepEqual(await code(makeDelivery(uid, 'com.coffee.mrt_30', { orderId: undefined })), [400, 'VALIDATION']);
});

test('簽章：錯的金鑰、過期、重送 nonce、別款遊戲都擋，而且不入帳', async () => {
  const uid = newUid();
  const { token } = await login(uid);
  const now = Math.floor(Date.now() / 1000);
  const nonce = `nonce-${Date.now()}-abcdef`;
  assert.equal((await send('GET', '/gameplatform/deliveries/x', undefined, { nonce })).status, 404);
  for (const opts of [{ key: 'wrong' }, { timestamp: now - 400 }, { timestamp: now + 400 }, { nonce: 'short' }, { nonce }, { gameId: 'g_6' }]) {
    const r = await deliver(makeDelivery(uid, 'com.coffee.mrt_30'), opts);
    assert.deepEqual([r.status, r.error.code], [401, 'UNAUTHORIZED'], JSON.stringify(opts));
  }
  const raw = JSON.stringify(makeDelivery(uid, 'com.coffee.mrt_30'));
  const tampered = await fetch(`${BASE}/gameplatform/deliveries`, {
    method: 'POST', headers: signedHeaders('POST', '/gameplatform/deliveries', raw), body: raw.replace('mrt_30', 'mrt_800'),
  });
  assert.equal(tampered.status, 401);
  assert.equal(await balance(token), 100);
});

test('App ID 的簽章標頭也收', async () => {
  assert.equal((await deliver(makeDelivery(newUid(), 'com.coffee.mrt_30'), { gameId: 'test_41' })).status, 200);
});

test('看不到別人的訂單', async () => {
  const d = makeDelivery(newUid(), 'com.coffee.mrt_30');
  await deliver(d);
  const { token } = await login(newUid());
  assert.equal((await api('GET', `/api/orders/${d.orderId}`, { token })).data.delivered, false);
});

const sql = (command) => {
  const r = spawnSync(process.execPath, [WRANGLER, 'd1', 'execute', 'DB', '--local', '--persist-to', dir, '--command', command], { env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
};
const startRound = async (token, level = 'hard') => (await api('POST', '/api/rounds', { token, body: { level } })).data.roundId;
const submit = (token, roundId, score) => api('POST', '/api/scores', { token, body: { roundId, score } });
const board = async (token, level, period = 'week') => (await api('GET', `/api/leaderboard?level=${level}&period=${period}`, { token })).data;
/** 假裝這些局是一小時前開始的，不用真的等 */
const age = () => sql('UPDATE rounds SET started_at = started_at - 3600 WHERE score IS NULL');

test('排行榜：沒登入都擋，參數不對也擋', async () => {
  assert.equal((await api('POST', '/api/rounds', { body: { level: 'hard' } })).status, 401);
  assert.equal((await api('POST', '/api/scores', { body: { roundId: 'x', score: 1 } })).status, 401);
  assert.equal((await api('GET', '/api/leaderboard?level=hard&period=week')).status, 401);
  const { token } = await login(newUid());
  assert.equal((await api('POST', '/api/rounds', { token, body: { level: 'toString' } })).status, 400);
  assert.equal((await api('GET', '/api/leaderboard?level=hard&period=day', { token })).status, 400);
  assert.equal((await api('GET', '/api/leaderboard', { token })).status, 400);
});

test('排行榜：照分數排、每人只留最高分、難度分開、看不到別人的 uid', async () => {
  const [a, b, c] = [newUid(), newUid(), newUid()];
  const [ta, tb, tc] = (await Promise.all([a, b, c].map(login))).map((r) => r.token);
  const [a1, a2, a3, b1] = [await startRound(ta, 'easy'), await startRound(ta, 'easy'), await startRound(ta, 'easy'), await startRound(tb, 'easy')];
  age();
  assert.equal((await submit(ta, a1, 3000)).data.weekRank, 1);
  assert.equal((await submit(tb, b1, 5000)).data.weekRank, 1);
  assert.equal((await submit(ta, a2, 1000)).data.weekRank, 2);
  for (const period of ['week', 'all']) {
    const r = await board(ta, 'easy', period);
    assert.deepEqual(r.entries.map((e) => [e.rank, e.score, e.me]), [[1, 5000, false], [2, 3000, true]]);
    assert.deepEqual([r.me.rank, r.me.score, r.me.no], [2, 3000, r.entries[1].no]);
    assert.notEqual(r.entries[0].no, r.entries[1].no);
    assert.ok(!JSON.stringify(r).includes('u_test'));
  }
  assert.equal((await submit(ta, a3, 6000)).data.weekRank, 1);
  const r = await board(tc, 'easy');
  assert.deepEqual([r.entries.map((e) => e.score), r.me], [[6000, 5000], null]);
  assert.deepEqual((await board(ta, 'normal')).entries, []);
});

test('排行榜：一局只算一次，不能用別人的局，0 分不上榜', async () => {
  const [x, y] = [await login(newUid()), await login(newUid())];
  const [r1, r2, r3] = [await startRound(x.token), await startRound(x.token), await startRound(y.token)];
  age();
  assert.equal((await submit(y.token, r1, 2000)).status, 404);
  const rs = await Promise.all([2000, 2100, 2200, 2300].map((s) => submit(x.token, r1, s)));
  assert.ok(rs.every((r) => r.status === 200));
  const first = (await board(x.token, 'hard')).me.score;
  assert.equal((await submit(x.token, r1, 9000)).status, 200);
  assert.equal((await board(x.token, 'hard')).me.score, first);
  // 同分：先達成的在前面
  await new Promise((r) => setTimeout(r, 1100));
  assert.equal((await submit(y.token, r3, first)).data.weekRank, 2);
  const z = await login(newUid());
  const r4 = await startRound(z.token);
  assert.equal((await submit(z.token, r4, 0)).data.weekRank, null);
  for (const bad of [-100, 1.5, '2000', null, 1e9]) assert.notEqual((await submit(x.token, r2, bad)).status, 200, String(bad));
});

test('排行榜：時間不夠跑出來的分數不收', async () => {
  const { token } = await login(newUid());
  const id = await startRound(token);
  const r = await submit(token, id, 100);
  assert.deepEqual([r.status, r.error.code], [422, 'SCORE_REJECTED']);
  sql(`UPDATE rounds SET started_at = started_at - 15 WHERE id = '${id}'`);
  // 困難第 1 站最多 4 人：4×100 ＋ 500 ＋ 4×300
  assert.equal((await submit(token, id, 2200)).status, 422);
  assert.equal((await submit(token, id, 2100)).status, 200);
});

test('每日清理跑得起來，沒過期的登入還在', async () => {
  const { token } = await login(newUid());
  assert.equal((await fetch(`${BASE}/__scheduled`)).status, 200);
  assert.equal(await balance(token), 100);
});

test('遊戲本體跟後端同一個網址', async () => {
  const res = await fetch(BASE);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /門要關了/);
});
