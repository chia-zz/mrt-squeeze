import { CONFIG } from '../data';
import { PlatformBridge } from './PlatformBridge';

/**
 * 接收平台交給遊戲的玩家身分（不是登入畫面），用平台的 H5 SDK：
 *  1. sdk.getLoginTicket()：SDK 從網址的 `#token=` 讀出登入票並清掉網址
 *  2. sdk.verifyToken()：用平台公鑰驗簽，檢查 aud（gameId）/ iss / exp
 *  3. 通過後把 sub 記在 sessionStorage，之後重新整理就沿用，不再重新驗票
 *     （票 5 分鐘就過期，過期後 SDK 要跟外框換新票，測試站外框還不支援）
 *
 * 結果：
 *  player  → 平台玩家，存檔 key 依 sub 分開
 *  guest   → 不在平台外框裡（本機開發等），沿用不分帳號的存檔
 *  blocked → 在平台外框裡卻沒有有效身分，要請玩家從平台重新開啟
 *
 * DEMO：沒有後端，驗證只在前端做，玩家改程式碼就能繞過，只能當示範。
 */

export type IdentityState =
  | { kind: 'player'; sub: string }
  | { kind: 'guest' }
  | { kind: 'blocked'; reason: string };

const SESSION_KEY = 'mrt-squeeze.session';

let state: IdentityState = { kind: 'guest' };
let readyPromise: Promise<IdentityState> | null = null;

/** 網址上有沒有新的登入票（只看不清，清掉交給 SDK） */
function hasTokenInHash(): boolean {
  const hash = window.location.hash.replace(/^#/, '');
  return !!hash && !!new URLSearchParams(hash).get('token');
}

function loadSession(): string | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { sub?: unknown; aud?: unknown };
    // 換了 gameId 的舊 session 不算
    return typeof v.sub === 'string' && v.sub && v.aud === CONFIG.platform.gameId ? v.sub : null;
  } catch {
    return null;
  }
}

function saveSession(sub: string | null) {
  try {
    if (sub) sessionStorage.setItem(SESSION_KEY, JSON.stringify({ sub, aud: CONFIG.platform.gameId }));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* 無痕模式等：只在這次載入有效 */
  }
}

function errorText(e: unknown): string {
  if (e && typeof e === 'object' && 'code' in e) return `${String(e.code)}: ${e instanceof Error ? e.message : ''}`;
  return e instanceof Error ? e.message : 'unknown';
}

async function resolve(): Promise<IdentityState> {
  await PlatformBridge.init();
  const sdk = PlatformBridge.sdk;
  if (!sdk) return { kind: 'guest' };

  // 重新整理（網址上沒有新票）：沿用這個分頁驗過的身分，不再跟外框要票
  const fresh = hasTokenInHash();
  if (!fresh) {
    const sub = loadSession();
    if (sub) return { kind: 'player', sub };
  }

  const cfg = CONFIG.platform.identity;
  const verify = async (refresh: boolean) => {
    const { ticket } = await sdk.getLoginTicket({ refresh });
    return sdk.verifyToken(ticket, { jwksUrl: cfg.jwksUrl, issuer: cfg.issuer, leeway: cfg.leewaySec });
  };
  try {
    let claims;
    try {
      claims = await verify(false);
    } catch (e) {
      // SDK 先給網址或快取裡的票，可能已過期：跟外框要一張新的再驗一次
      if (import.meta.env.DEV) console.info('[identity] cached ticket rejected, refreshing', e);
      claims = await verify(true);
    }
    saveSession(claims.sub);
    return { kind: 'player', sub: claims.sub };
  } catch (e) {
    saveSession(null);
    return { kind: 'blocked', reason: errorText(e) };
  }
}

export const Identity = {
  /** main.ts 呼叫一次；BootScene 用 ready() 等結果 */
  init(): Promise<IdentityState> {
    if (!readyPromise) {
      readyPromise = resolve().then((s) => {
        state = s;
        if (import.meta.env.DEV) console.info('[identity]', s);
        return s;
      });
    }
    return readyPromise;
  },

  ready(): Promise<IdentityState> {
    return Identity.init();
  },

  get state(): IdentityState {
    return state;
  },

  /** 平台玩家 id；訪客或還沒確定時是 null */
  get sub(): string | null {
    return state.kind === 'player' ? state.sub : null;
  },
};
