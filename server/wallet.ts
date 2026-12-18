import config from '../src/data/config.json';
import { ApiError, nowSec, type Env } from './http';

/** 鑽石能買的東西。價格以伺服器這邊為準，前端只說要買哪一個 */
const PRICES: Record<string, number> = {
  broadcast: config.diamonds.broadcastCost,
  continue: config.diamonds.continueCost,
};

async function balanceOf(env: Env, uid: string): Promise<number | null> {
  return env.DB.prepare('SELECT diamonds FROM players WHERE uid = ?').bind(uid).first<number>('diamonds');
}

/** 建檔的兩句 SQL；已經有這個玩家時兩句都不做事，初始鑽石只會給一次 */
export function createPlayerSql(env: Env, uid: string): D1PreparedStatement[] {
  const now = nowSec();
  const initial = config.diamonds.initial;
  return [
    env.DB.prepare('INSERT OR IGNORE INTO players (uid, diamonds, created_at) VALUES (?, ?, ?)').bind(uid, initial, now),
    env.DB.prepare(
      "INSERT OR IGNORE INTO ledger (kind, ref, uid, item, delta, balance_after, created_at) VALUES ('initial', ?, ?, NULL, ?, ?, ?)",
    ).bind(uid, uid, initial, initial, now),
  ];
}

/** 沒有這個玩家就建立；回目前餘額 */
export async function ensurePlayer(env: Env, uid: string): Promise<number> {
  const have = await balanceOf(env, uid);
  if (have !== null) return have;
  await env.DB.batch(createPlayerSql(env, uid));
  return (await balanceOf(env, uid)) ?? 0;
}

/**
 * 扣鑽石。同一個 requestId 只扣一次（斷線重送用），重送時照樣回成功。
 *
 * 先更新餘額、再寫異動，兩句在同一個交易裡：餘額不夠（CHECK）或 requestId 重複（主鍵）都會整組退回。
 */
export async function spend(env: Env, uid: string, item: string, requestId: string) {
  const price = Object.hasOwn(PRICES, item) ? PRICES[item] : undefined;
  if (price === undefined) throw new ApiError(400, 'VALIDATION', '不認得的 item');
  const ref = `${uid}:${requestId}`;
  try {
    await env.DB.batch([
      env.DB.prepare('UPDATE players SET diamonds = diamonds - ? WHERE uid = ?').bind(price, uid),
      env.DB.prepare(
        `INSERT INTO ledger (kind, ref, uid, item, delta, balance_after, created_at)
         SELECT 'spend', ?, uid, ?, ?, diamonds, ? FROM players WHERE uid = ?`,
      ).bind(ref, item, -price, nowSec(), uid),
    ]);
  } catch (e) {
    const done = await env.DB.prepare("SELECT 1 AS n FROM ledger WHERE kind = 'spend' AND ref = ?").bind(ref).first();
    const diamonds = (await balanceOf(env, uid)) ?? 0;
    if (done) return { diamonds };
    if (diamonds < price) throw new ApiError(402, 'INSUFFICIENT', '鑽石不夠', false, { diamonds });
    throw e;
  }
  return { diamonds: (await balanceOf(env, uid)) ?? 0 };
}
