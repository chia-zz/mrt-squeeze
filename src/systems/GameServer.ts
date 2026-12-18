import type { DifficultyLevel } from '../data';

/**
 * 呼叫遊戲伺服器（`server/`，跟遊戲同一個網址的 `/api/*`）。只有在平台外框裡才會用到。
 *
 * 登入 token 記在 sessionStorage：重新整理不用再跟平台要登入票，關掉分頁就沒了。
 */

const SESSION_KEY = 'mrt-squeeze.session.v2';
const TIMEOUT_MS = 8000;

/** code：伺服器回的錯誤碼；連不上、逾時、回應看不懂一律是 NETWORK（不知道伺服器做了沒） */
export class ServerError extends Error {
  constructor(
    readonly code: string,
    readonly detail: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

interface Session {
  token: string;
  uid: string;
}

let session: Session | null = null;

function load(): Session | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null') as Session | null;
    return v && typeof v.token === 'string' && typeof v.uid === 'string' ? v : null;
  } catch {
    return null;
  }
}

function save(s: Session | null) {
  session = s;
  try {
    if (s) sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* 無痕模式等：只在這次載入有效 */
  }
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let json: { success?: boolean; data?: T; error?: { code?: string } & Record<string, unknown> };
  try {
    const res = await fetch(path, {
      method,
      signal: ctrl.signal,
      headers: {
        ...(body === undefined ? null : { 'content-type': 'application/json' }),
        ...(session ? { authorization: `Bearer ${session.token}` } : null),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    json = await res.json();
  } catch {
    throw new ServerError('NETWORK');
  } finally {
    window.clearTimeout(timer);
  }
  if (json.success) return json.data as T;
  if (!json.error?.code) throw new ServerError('NETWORK');
  throw new ServerError(json.error.code, json.error);
}

export const GameServer = {
  /** 沿用這個分頁上次的登入；沒有回 false */
  restore(): boolean {
    session = load();
    return session !== null;
  },

  async login(ticket: string): Promise<{ uid: string; diamonds: number }> {
    const r = await call<{ token: string; uid: string; diamonds: number }>('POST', '/api/login', { ticket });
    save({ token: r.token, uid: r.uid });
    return r;
  },

  logout() {
    save(null);
  },

  me(): Promise<{ uid: string; diamonds: number }> {
    return call('GET', '/api/me');
  },

  /** 同一個 requestId 重送不會重複扣 */
  spend(item: SpendItem, requestId: string): Promise<{ diamonds: number }> {
    return call('POST', '/api/spend', { item, requestId });
  },

  /** 登記開始一局，送分時要用 */
  startRound(level: DifficultyLevel): Promise<{ roundId: string }> {
    return call('POST', '/api/rounds', { level });
  },

  /** 一局只算第一次送的；weekRank：自己這週最高分的名次 */
  submitScore(roundId: string, score: number): Promise<{ weekRank: number | null }> {
    return call('POST', '/api/scores', { roundId, score });
  },

  leaderboard(level: DifficultyLevel, period: BoardPeriod): Promise<BoardData> {
    return call('GET', `/api/leaderboard?level=${level}&period=${period}`);
  },

  /** delivered：平台的發放到了沒；added：這筆加了多少鑽石 */
  order(orderId: string): Promise<{ delivered: boolean; added: number; diamonds: number }> {
    return call('GET', `/api/orders/${encodeURIComponent(orderId)}`);
  },
};

export type BoardPeriod = 'week' | 'all';

export interface BoardEntry {
  rank: number;
  /** 匿名代號 */
  no: number;
  score: number;
}

export interface BoardData {
  entries: (BoardEntry & { me: boolean })[];
  me: BoardEntry | null;
}

/** 鑽石能買的東西；價格伺服器自己查，前端只報名稱 */
export type SpendItem = 'broadcast' | 'continue';
