import { ApiError, gameIds, nowSec, sha256Hex, useOnce, type Env } from './http';
import { ensurePlayer } from './wallet';

const LEEWAY_SEC = 30;
const SESSION_TTL_SEC = 24 * 60 * 60;
const JWKS_TTL_MS = 60 * 60 * 1000;
/** 遇到沒看過的 kid 會重抓公鑰，但至少隔這麼久，免得亂填 kid 的票讓我們一直打平台 */
const JWKS_REFETCH_MS = 60 * 1000;

interface Jwk extends JsonWebKey {
  kid?: string;
}

let jwks: { keys: Jwk[]; at: number } | null = null;

async function findKey(env: Env, kid: unknown): Promise<Jwk | undefined> {
  const pick = () => jwks?.keys.find((k) => k.kid === kid);
  const age = jwks ? Date.now() - jwks.at : Infinity;
  if (age > JWKS_TTL_MS || (!pick() && age > JWKS_REFETCH_MS)) {
    try {
      const res = await fetch(env.JWKS_URL, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) throw new Error(`jwks ${res.status}`);
      const body = (await res.json()) as { keys?: Jwk[] };
      jwks = { keys: body.keys ?? [], at: Date.now() };
    } catch (e) {
      console.error('[jwks]', e);
      // 手上有舊的公鑰就先用，平台暫時連不上時玩家還是登得進來
      if (!pick()) throw new ApiError(503, 'UPSTREAM_ERROR', '抓不到平台公鑰', true);
    }
  }
  return pick();
}

function b64url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** 驗平台的登入票（22-H5〈登入〉），回平台玩家 id。票只能用一次 */
async function verifyTicket(env: Env, ticket: string): Promise<string> {
  const deny = (why: string) => new ApiError(401, 'INVALID_TICKET', why);
  const parts = ticket.split('.');
  if (parts.length !== 3) throw deny('登入票格式不對');
  let header: Record<string, unknown>;
  let claims: Record<string, unknown>;
  let signature: Uint8Array;
  try {
    header = JSON.parse(new TextDecoder().decode(b64url(parts[0])));
    claims = JSON.parse(new TextDecoder().decode(b64url(parts[1])));
    signature = b64url(parts[2]);
  } catch {
    throw deny('登入票格式不對');
  }
  // 只收 ES256：演算法不能由票自己決定
  if (header.alg !== 'ES256') throw deny('不支援的演算法');
  const jwk = await findKey(env, header.kid);
  if (!jwk || jwk.kty !== 'EC') throw deny('找不到對應的公鑰');
  const key = await crypto.subtle.importKey(
    'jwk',
    { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['verify'],
  );
  const signed = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  if (!(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, signature, signed))) throw deny('簽章不對');

  const now = nowSec();
  const { aud, iss, exp, nbf, sub, jti } = claims;
  const audiences = Array.isArray(aud) ? aud : [aud];
  if (!audiences.some((a) => gameIds(env).includes(String(a)))) throw deny('不是這款遊戲的登入票');
  if (iss !== env.TICKET_ISSUER) throw deny('iss 不對');
  if (typeof exp !== 'number' || exp + LEEWAY_SEC < now) throw deny('登入票已過期');
  if (typeof nbf === 'number' && nbf - LEEWAY_SEC > now) throw deny('登入票還沒生效');
  if (typeof sub !== 'string' || !sub || sub.length > 128) throw deny('沒有 sub');
  if (typeof jti !== 'string' || !jti || jti.length > 128) throw deny('沒有 jti');
  if (!(await useOnce(env, 'jti', jti, exp + LEEWAY_SEC))) throw deny('登入票用過了');
  return sub;
}

/** 用登入票換遊戲自己的登入狀態；第一次來的玩家順便建檔 */
export async function login(env: Env, ticket: string) {
  const uid = await verifyTicket(env, ticket);
  const token = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
  await env.DB.prepare('INSERT INTO sessions (token_hash, uid, expires_at) VALUES (?, ?, ?)')
    .bind(await sha256Hex(token), uid, nowSec() + SESSION_TTL_SEC)
    .run();
  return { token, uid, diamonds: await ensurePlayer(env, uid) };
}

/** `Authorization: Bearer <token>` → uid；沒登入或過期丟 401 */
export async function requireUid(req: Request, env: Env): Promise<string> {
  const m = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get('authorization') ?? '');
  const row = m
    ? await env.DB.prepare('SELECT uid FROM sessions WHERE token_hash = ? AND expires_at > ?')
        .bind(await sha256Hex(m[1]), nowSec())
        .first<{ uid: string }>()
    : null;
  if (!row) throw new ApiError(401, 'UNAUTHORIZED', '沒有登入或已過期');
  return row.uid;
}
