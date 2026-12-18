import { GameServer, ServerError, type SpendItem } from './GameServer';
import { Identity } from './Identity';
import { Settings } from './Settings';
import { CONFIG } from '../data';

/**
 * 鑽石餘額。畫面只看這裡，不用管是哪一種玩家：
 *  平台玩家 → 以遊戲伺服器為準，前端只顯示
 *  訪客     → 存在這台裝置（本機開發、APK），只供試玩
 */

const COST: Record<SpendItem, number> = {
  broadcast: CONFIG.diamonds.broadcastCost,
  continue: CONFIG.diamonds.continueCost,
};
const RETRY_MS = [500, 1500];
const ORDER_POLL_MS = 2000;

/** 伺服器最後一次回的餘額；訪客不用 */
let confirmed = 0;
/** 已經先在畫面上扣、伺服器還沒回的總數 */
let reserved = 0;
const listeners = new Set<(n: number) => void>();
/** 一次只送一個請求：回應照順序回來，餘額才不會被舊的蓋掉 */
let queue: Promise<unknown> = Promise.resolve();

const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
const isPlayer = () => Identity.sub !== null;

function notify() {
  listeners.forEach((fn) => fn(Wallet.diamonds));
}

function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const p = queue.then(job);
  queue = p.catch(() => undefined);
  return p;
}

// 不能在載入時就取 Identity.authed：兩個模組互相引用，這時 Identity 可能還沒建立
const authed = <T>(job: () => Promise<T>) => Identity.authed(job);

async function requestSpend(item: SpendItem): Promise<boolean> {
  const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  for (let i = 0; ; i++) {
    try {
      confirmed = (await authed(() => GameServer.spend(item, requestId))).diamonds;
      return true;
    } catch (e) {
      const code = e instanceof ServerError ? e.code : 'NETWORK';
      if (code === 'INSUFFICIENT' && e instanceof ServerError) confirmed = Number(e.detail.diamonds) || 0;
      // 斷線時不知道扣了沒，用同一個 requestId 再送：扣過的話伺服器不會再扣
      const unsure = code === 'NETWORK' || code === 'SERVER_ERROR';
      if (!unsure || i >= RETRY_MS.length) return false;
      await sleep(RETRY_MS[i]);
    }
  }
}

export const Wallet = {
  /** 身分確定後呼叫一次（BootScene） */
  start() {
    if (Identity.state.kind !== 'player') return;
    confirmed = Identity.state.diamonds;
    // 超商、ATM 付款是離開遊戲去繳的，回來時重新讀一次
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) void Wallet.refresh();
    });
  },

  get diamonds(): number {
    return isPlayer() ? Math.max(0, confirmed - reserved) : Settings.guestDiamonds;
  },

  canAfford(item: SpendItem): boolean {
    return Wallet.diamonds >= COST[item];
  },

  /**
   * 扣鑽石。畫面上的餘額馬上扣，伺服器不同意再加回來，回傳最後有沒有扣成功。
   * 開門只有幾秒，廣播不等結果先生效；續命不趕時間，等 true 才做。
   */
  async spend(item: SpendItem): Promise<boolean> {
    if (!Wallet.canAfford(item)) return false;
    if (!isPlayer()) {
      Settings.guestDiamonds -= COST[item];
      notify();
      return true;
    }
    reserved += COST[item];
    notify();
    return enqueue(async () => {
      const done = await requestSpend(item);
      reserved -= COST[item];
      notify();
      return done;
    });
  },

  /** 跟伺服器重新讀餘額；失敗就維持原本的數字 */
  async refresh(): Promise<void> {
    if (!isPlayer()) return;
    await enqueue(async () => {
      try {
        confirmed = (await authed(() => GameServer.me())).diamonds;
        notify();
      } catch (e) {
        console.warn('[wallet] refresh failed', e);
      }
    });
  },

  /** 等平台把這筆儲值發放到伺服器；回傳加了多少鑽石，等不到回 null */
  async waitForOrder(orderId: string, timeoutMs: number): Promise<number | null> {
    const until = Date.now() + timeoutMs;
    for (;;) {
      const r = await enqueue(async () => {
        try {
          const o = await authed(() => GameServer.order(orderId));
          confirmed = o.diamonds;
          notify();
          return o;
        } catch {
          return null;
        }
      });
      if (r?.delivered) return r.added;
      if (Date.now() + ORDER_POLL_MS > until) return null;
      await sleep(ORDER_POLL_MS);
    }
  },

  /** 模擬付款（?mockPay=1）用；平台玩家的鑽石只有伺服器能加 */
  addGuest(n: number) {
    if (isPlayer() || n <= 0) return;
    Settings.guestDiamonds += n;
    notify();
  },

  /** 餘額變動時通知；回傳取消訂閱的函式 */
  onChange(fn: (n: number) => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
