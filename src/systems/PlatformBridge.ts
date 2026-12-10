import { CONFIG, findProduct } from '../data';
import {
  init,
  type GamePlatformSdk,
  type PayStatus,
  type Product as PlatformProduct,
} from '../vendor/game-platform-sdk/game-platform-sdk.mjs';
import { Identity } from './Identity';
import { Settings } from './Settings';

/**
 * 跟遊戲平台外框溝通。整個遊戲只有這裡碰平台的 H5 SDK（src/vendor/game-platform-sdk）。
 * postMessage、判斷外框網域、清網址上的 token 都交給 SDK。
 *
 *  付款：sdk.pay({ productCode, roleId })，結果 success | failed | cancelled | pending
 *  商品：sdk.getProducts()，商店顯示平台的名稱與價格（鑽石數量仍以 config.json 為準）
 */

export type { PlatformProduct };

export type PaymentStatus = PayStatus;

/** platform：在平台外框裡；mock：本機模擬付款（?mockPay=1）；none：不能儲值 */
export type PayMode = 'platform' | 'mock' | 'none';

export interface PaymentOutcome {
  requestId: string;
  productId: string;
  /** timeout = 送出後一段時間沒收到結果（不是平台回傳的狀態） */
  status: PaymentStatus | 'timeout';
  /** 這次實際加了多少鑽石（依遊戲自己的品項表） */
  diamonds: number;
  orderId?: string;
}

interface Pending {
  productId: string;
  timer: number;
  timedOut: boolean;
}

let sdk: GamePlatformSdk | null = null;
let initPromise: Promise<void> | null = null;
let mockPay = false;
let productsPromise: Promise<Map<string, PlatformProduct>> | null = null;
const pending = new Map<string, Pending>();
const listeners = new Set<(o: PaymentOutcome) => void>();

function newRequestId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function emit(o: PaymentOutcome) {
  listeners.forEach((fn) => fn(o));
}

/** 平台回傳與模擬付款都走這一段；同一個 requestId 只處理一次 */
function finish(requestId: string, status: PaymentStatus, orderId?: string) {
  const req = pending.get(requestId);
  if (!req) return;
  pending.delete(requestId);
  window.clearTimeout(req.timer);

  // DEMO：沒有遊戲伺服器，由前端加鑽石，只供測試（玩家可以自己改）。
  // TODO: 正式版由平台呼叫遊戲伺服器的 /deliveries 發放，前端收到結果只重新讀餘額
  let diamonds = 0;
  if (status === 'success') {
    // 依自己的品項表（config.json shop.products 的 diamonds）加
    diamonds = findProduct(req.productId)?.diamonds ?? 0;
    Settings.addDiamonds(diamonds);
  }
  emit({ requestId, productId: req.productId, status, diamonds, orderId });
}

export const PlatformBridge = {
  /** 程式一啟動就呼叫（main.ts）；Identity 會等它完成 */
  init(): Promise<void> {
    if (!initPromise) {
      mockPay = new URLSearchParams(window.location.search).get('mockPay') === '1';
      initPromise = init({ gameId: CONFIG.platform.gameId, platformOrigins: CONFIG.platform.allowedOrigins })
        .then((s) => {
          sdk = s.inFrame ? s : null;
        })
        .catch((e: unknown) => {
          console.error('[platform] SDK init failed', e);
        })
        .then(() => {
          if (import.meta.env.DEV) console.info('[platform]', { origin: sdk?.platformOrigin ?? null, mode: PlatformBridge.mode });
        });
    }
    return initPromise;
  },

  /** 在平台外框裡才有；不在外框裡是 null */
  get sdk(): GamePlatformSdk | null {
    return sdk;
  },

  /** 是否在白名單裡的平台外框中 */
  get inPlatform(): boolean {
    return sdk !== null;
  },

  get mode(): PayMode {
    if (sdk) return 'platform';
    // 本機測試用的模擬付款：只在網址帶 ?mockPay=1 時生效
    if (mockPay) return 'mock';
    return 'none';
  },

  /**
   * 平台後台的商品（名稱、價格）。不在平台裡或拿不到時回空的 Map，商店改用 config.json 的價格。
   * 成功的結果會快取；失敗的下次開商店再試一次。
   */
  loadProducts(): Promise<Map<string, PlatformProduct>> {
    if (!productsPromise) {
      productsPromise = PlatformBridge.init()
        .then(() => (sdk ? sdk.getProducts() : []))
        .then((items) => new Map(items.map((p) => [p.productId, p])))
        .catch((e: unknown) => {
          console.warn('[platform] getProducts failed', e);
          productsPromise = null;
          return new Map<string, PlatformProduct>();
        });
    }
    return productsPromise;
  },

  /** 送出儲值請求；回傳 requestId，不能儲值（不在平台裡、品項不存在）回傳 null */
  requestPayment(productId: string): string | null {
    const mode = PlatformBridge.mode;
    if (mode === 'none' || !findProduct(productId)) return null;
    const requestId = newRequestId();
    const timer = window.setTimeout(() => {
      const req = pending.get(requestId);
      if (!req || req.timedOut) return;
      // 只解除「處理中」；之後如果平台還是回了結果，照樣處理（已付款就要給鑽石）
      req.timedOut = true;
      emit({ requestId, productId, status: 'timeout', diamonds: 0 });
    }, CONFIG.shop.paymentTimeoutMs);
    pending.set(requestId, { productId, timer, timedOut: false });

    if (mode === 'platform' && sdk) {
      // 這款遊戲沒有角色，用平台玩家 id（sub）當 roleId；金額以平台為準，只帶商品 ID
      const roleId = Identity.sub ?? undefined;
      sdk
        .pay({ productCode: productId, roleId })
        .then((r) => finish(requestId, r.status, r.orderId))
        .catch((e: unknown) => {
          // PAYMENT_IN_PROGRESS（上一筆逾時後還沒回來）、外框沒回應等
          console.warn('[platform] pay failed', e);
          finish(requestId, 'failed');
        });
    }
    return requestId;
  },

  /** 模擬付款的按鈕：走同一段收結果的程式碼 */
  mockRespond(requestId: string, status: PaymentStatus) {
    if (PlatformBridge.mode !== 'mock') return;
    finish(requestId, status, status === 'success' ? `mock-${requestId}` : undefined);
  },

  /** 訂閱付款結果；回傳取消訂閱的函式 */
  onResult(fn: (o: PaymentOutcome) => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
