export interface Env {
  DB: D1Database;
  GAME_IDS: string;
  TICKET_ISSUER: string;
  JWKS_URL: string;
  /** 平台給的簽章金鑰（Secret） */
  DELIVERY_KEY?: string;
  /** 換金鑰時的下一把；兩把都認，換完再刪掉舊的 */
  DELIVERY_KEY_NEXT?: string;
}

/** 要回給呼叫端的錯誤；形狀照平台的信封（26-遊戲端串接 2-1、2-4） */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly retryable = false,
    readonly data?: Record<string, unknown>,
  ) {
    super(message);
  }
}

const HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };

export function ok(data: unknown): Response {
  return new Response(JSON.stringify({ success: true, data }), { headers: HEADERS });
}

export function fail(e: unknown): Response {
  const err = e instanceof ApiError ? e : new ApiError(500, 'SERVER_ERROR', '伺服器錯誤', true);
  if (err !== e) console.error(e);
  const error = { code: err.code, message: err.message, retryable: err.retryable, ...err.data };
  return new Response(JSON.stringify({ success: false, error }), { status: err.status, headers: HEADERS });
}

const MAX_BODY = 16 * 1024;

export async function readBody(req: Request): Promise<Uint8Array> {
  const raw = new Uint8Array(await req.arrayBuffer());
  if (raw.byteLength > MAX_BODY) throw new ApiError(400, 'VALIDATION', 'body 太大');
  return raw;
}

export function parseObject(raw: Uint8Array): Record<string, unknown> {
  try {
    const v: unknown = JSON.parse(new TextDecoder().decode(raw));
    if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
  } catch {
    /* 下面一起丟 */
  }
  throw new ApiError(400, 'VALIDATION', 'body 不是 JSON 物件');
}

/** 必填字串；沒有或太長就丟 VALIDATION */
export function str(body: Record<string, unknown>, key: string, max = 128): string {
  const v = body[key];
  if (typeof v !== 'string' || !v || v.length > max) throw new ApiError(400, 'VALIDATION', `${key} 缺漏或格式不對`);
  return v;
}

export function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

export function gameIds(env: Env): string[] {
  return env.GAME_IDS.split(',').map((s) => s.trim()).filter(Boolean);
}

export function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(data: string | Uint8Array): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? new TextEncoder().encode(data) : data));
}

/** 記住用過的一次性值；已經用過回 false */
export async function useOnce(env: Env, kind: 'jti' | 'nonce', value: string, expiresAt: number): Promise<boolean> {
  const r = await env.DB.prepare('INSERT OR IGNORE INTO used_once (kind, value, expires_at) VALUES (?, ?, ?)')
    .bind(kind, value, expiresAt)
    .run();
  return r.meta.changes > 0;
}
