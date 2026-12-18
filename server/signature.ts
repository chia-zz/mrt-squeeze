import { ApiError, gameIds, nowSec, sha256Hex, useOnce, type Env } from './http';

const MAX_SKEW_SEC = 300;
const NONCE_TTL_SEC = 600;

function hexToBytes(hex: string): Uint8Array | null {
  if (!/^[0-9a-f]{64}$/.test(hex)) return null;
  return Uint8Array.from(hex.match(/../g)!, (h) => parseInt(h, 16));
}

/**
 * 驗平台的簽章（26-遊戲端串接 2-2）。任何一項不過都丟 401。
 *
 * ⚠️ `raw` 一定要是收到的原始位元組，不能 parse 完再序列化（雜湊會不同）。
 * 比對交給 `crypto.subtle.verify`，本身就是固定時間比對。
 */
export async function verifySignature(req: Request, raw: Uint8Array, env: Env): Promise<void> {
  const deny = (why: string) => new ApiError(401, 'UNAUTHORIZED', why);
  const keys = [env.DELIVERY_KEY, env.DELIVERY_KEY_NEXT].filter((k): k is string => !!k);
  if (keys.length === 0) throw new ApiError(500, 'SERVER_ERROR', '伺服器還沒設定 DELIVERY_KEY', true);

  const gameId = req.headers.get('x-gameplatform-game-id') ?? '';
  const timestamp = req.headers.get('x-gameplatform-timestamp') ?? '';
  const nonce = req.headers.get('x-gameplatform-nonce') ?? '';
  const signature = hexToBytes(req.headers.get('x-gameplatform-signature') ?? '');
  if (!gameIds(env).includes(gameId)) throw deny('不認得的遊戲 id');
  if (!/^\d{1,12}$/.test(timestamp) || Math.abs(nowSec() - Number(timestamp)) > MAX_SKEW_SEC) throw deny('時間戳過期');
  if (nonce.length < 16 || nonce.length > 128) throw deny('nonce 格式不對');
  if (!signature) throw deny('簽章格式不對');

  const url = new URL(req.url);
  const text = [req.method, url.pathname + url.search, timestamp, nonce, await sha256Hex(raw)].join('\n');
  const data = new TextEncoder().encode(text);
  let valid = false;
  for (const k of keys) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(k), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    if (await crypto.subtle.verify('HMAC', key, signature, data)) valid = true;
  }
  if (!valid) throw deny('簽章不對');
  // 簽章過了才記 nonce，不然外人可以亂送把資料表塞滿
  if (!(await useOnce(env, 'nonce', nonce, nowSec() + NONCE_TTL_SEC))) throw deny('nonce 用過了');
}
