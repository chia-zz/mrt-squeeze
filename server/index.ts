import { deliver, deliveryStatus, orderForPlayer } from './deliveries';
import { ApiError, fail, nowSec, ok, parseObject, readBody, str, type Env } from './http';
import { cleanupSql, leaderboard, startRound, submitScore } from './leaderboard';
import { login, requireUid } from './session';
import { verifySignature } from './signature';
import { ensurePlayer, spend } from './wallet';

/**
 * 《門要關了！》的遊戲伺服器（Cloudflare Workers ＋ D1），跟遊戲本體同一個網址。
 *
 * | 路徑 | 誰呼叫 | 做什麼 |
 * | --- | --- | --- |
 * | POST /api/login | 遊戲前端 | 平台登入票 → 遊戲自己的登入 token |
 * | GET /api/me | 遊戲前端 | 鑽石餘額 |
 * | POST /api/spend | 遊戲前端 | 扣鑽石（廣播、續命） |
 * | GET /api/orders/{orderId} | 遊戲前端 | 這筆儲值入帳了沒 |
 * | POST /api/rounds | 遊戲前端 | 登記開始一局 |
 * | POST /api/scores | 遊戲前端 | 送出一局的分數 |
 * | GET /api/leaderboard?level=&period= | 遊戲前端 | 排行榜（period：week、all） |
 * | POST /gameplatform/deliveries | 平台後端（有簽章） | 發放鑽石 |
 * | GET /gameplatform/deliveries/{orderId} | 平台後端（有簽章） | 查發放結果 |
 *
 * 平台後台的 baseUrl 填 `https://<網址>/gameplatform`。
 */
async function route(req: Request, env: Env): Promise<Response> {
  const { pathname: path, searchParams } = new URL(req.url);
  const is = (method: string, p: string) => req.method === method && path === p;

  if (path.startsWith('/gameplatform/')) {
    const raw = await readBody(req);
    await verifySignature(req, raw, env);
    if (is('POST', '/gameplatform/deliveries')) return ok(await deliver(env, parseObject(raw)));
    const m = /^\/gameplatform\/deliveries\/([^/]+)$/.exec(path);
    if (m && req.method === 'GET') return ok(await deliveryStatus(env, decodeId(m[1])));
    throw new ApiError(404, 'NOT_FOUND', '沒有這個端點');
  }

  if (is('POST', '/api/login')) return ok(await login(env, str(parseObject(await readBody(req)), 'ticket', 4096)));
  if (is('GET', '/api/me')) {
    const uid = await requireUid(req, env);
    return ok({ uid, diamonds: await ensurePlayer(env, uid) });
  }
  if (is('POST', '/api/spend')) {
    const uid = await requireUid(req, env);
    const body = parseObject(await readBody(req));
    return ok(await spend(env, uid, str(body, 'item', 32), str(body, 'requestId', 64)));
  }
  if (is('POST', '/api/rounds')) {
    const uid = await requireUid(req, env);
    return ok(await startRound(env, uid, str(parseObject(await readBody(req)), 'level', 16)));
  }
  if (is('POST', '/api/scores')) {
    const uid = await requireUid(req, env);
    const body = parseObject(await readBody(req));
    return ok(await submitScore(env, uid, str(body, 'roundId', 64), body.score));
  }
  if (is('GET', '/api/leaderboard')) {
    return ok(await leaderboard(env, await requireUid(req, env), searchParams.get('level'), searchParams.get('period')));
  }
  const m = /^\/api\/orders\/([^/]+)$/.exec(path);
  if (m && req.method === 'GET') return ok(await orderForPlayer(env, await requireUid(req, env), decodeId(m[1])));
  throw new ApiError(404, 'NOT_FOUND', '沒有這個端點');
}

function decodeId(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    throw new ApiError(400, 'VALIDATION', 'orderId 格式不對');
  }
}

export default {
  async fetch(req, env) {
    try {
      return await route(req, env);
    } catch (e) {
      return fail(e);
    }
  },
  async scheduled(_event, env) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM used_once WHERE expires_at < ?').bind(nowSec()),
      env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(nowSec()),
      ...cleanupSql(env),
    ]);
  },
} satisfies ExportedHandler<Env>;
