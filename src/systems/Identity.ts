import { GameServer, ServerError } from './GameServer';
import { PlatformBridge } from './PlatformBridge';

/**
 * 接收平台交給遊戲的玩家身分（不是登入畫面）：
 *  1. sdk.getLoginTicket()：SDK 從網址的 `#token=` 讀出登入票並清掉網址
 *  2. 登入票交給遊戲伺服器驗（驗簽、aud、iss、exp、只能用一次），換到遊戲自己的登入 token
 *  3. 之後重新整理就沿用那個 token，不用再跟平台要票
 *
 * 結果：
 *  player  → 平台玩家，鑽石在伺服器上，其他存檔的 key 依 sub 分開
 *  guest   → 不在平台外框裡（本機開發、APK），沿用不分帳號的存檔，不連伺服器
 *  blocked → 在平台外框裡卻進不去。auth：身分無效，要從平台重新開啟；server：連不上伺服器，可以重試
 */

export type IdentityState =
  | { kind: 'player'; sub: string; diamonds: number }
  | { kind: 'guest' }
  | { kind: 'blocked'; reason: 'auth' | 'server' };

let state: IdentityState = { kind: 'guest' };
let readyPromise: Promise<IdentityState> | null = null;
let reloginPromise: Promise<boolean> | null = null;

/** 網址上有沒有新的登入票（只看不清，清掉交給 SDK） */
function hasTokenInHash(): boolean {
  const hash = window.location.hash.replace(/^#/, '');
  return !!hash && !!new URLSearchParams(hash).get('token');
}

/** 伺服器明確拒絕這張票；其他錯誤是連線或平台的問題，換票也沒用 */
function ticketRejected(e: unknown): boolean {
  return e instanceof ServerError && e.code === 'INVALID_TICKET';
}

async function loginWithTicket(refresh: boolean) {
  const sdk = PlatformBridge.sdk;
  if (!sdk) throw new ServerError('NO_SDK');
  const { ticket } = await sdk.getLoginTicket({ refresh });
  return GameServer.login(ticket);
}

async function resolve(): Promise<IdentityState> {
  await PlatformBridge.init();
  if (!PlatformBridge.sdk) return { kind: 'guest' };

  try {
    // 網址上有新票就一定重新登入：可能換了平台帳號
    if (!hasTokenInHash() && GameServer.restore()) {
      try {
        const me = await GameServer.me();
        return { kind: 'player', sub: me.uid, diamonds: me.diamonds };
      } catch (e) {
        if (!(e instanceof ServerError) || e.code !== 'UNAUTHORIZED') throw e;
        GameServer.logout();
      }
    }
    let r;
    try {
      r = await loginWithTicket(false);
    } catch (e) {
      // SDK 先給網址或快取裡的票，可能過期或用過了：跟外框要一張新的再試一次
      if (!ticketRejected(e)) throw e;
      r = await loginWithTicket(true);
    }
    return { kind: 'player', sub: r.uid, diamonds: r.diamonds };
  } catch (e) {
    console.warn('[identity]', e);
    const serverDown = e instanceof ServerError && e.code !== 'INVALID_TICKET';
    return { kind: 'blocked', reason: serverDown ? 'server' : 'auth' };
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

  /** 玩到一半登入 token 過期：跟平台要新票重登。平台那邊換了帳號的話回 false，不能把鑽石記到別人頭上 */
  relogin(): Promise<boolean> {
    if (!reloginPromise) {
      reloginPromise = loginWithTicket(true)
        .then((r) => r.uid === Identity.sub)
        .catch(() => false)
        .finally(() => {
          reloginPromise = null;
        });
    }
    return reloginPromise;
  },

  /** 呼叫伺服器；登入過期時重登一次再試 */
  async authed<T>(job: () => Promise<T>): Promise<T> {
    try {
      return await job();
    } catch (e) {
      if (e instanceof ServerError && e.code === 'UNAUTHORIZED' && (await Identity.relogin())) return job();
      throw e;
    }
  },

  get state(): IdentityState {
    return state;
  },

  /** 平台玩家 id；訪客或還沒確定時是 null */
  get sub(): string | null {
    return state.kind === 'player' ? state.sub : null;
  },
};
