import { CONFIG, findProduct } from '../data';
import { Settings } from './Settings';

/**
 * 跟遊戲平台外框（iframe 的上一層）溝通。整個遊戲只有這裡碰 postMessage。
 *
 * 信封格式：{ source, version: 1, type, requestId?, payload? }
 *  遊戲 → 平台  ready          {}
 *  遊戲 → 平台  payment:open   { productId }（只帶 id，金額以平台為準）
 *  平台 → 遊戲  payment:result { productId, status: success|failed|cancelled, orderId? }
 */

const SELF = 'mrt-squeeze';
const PLATFORM = 'game-platform';
const VERSION = 1;
const STATUSES = ['success', 'failed', 'cancelled'] as const;

export type PaymentStatus = (typeof STATUSES)[number];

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

interface Envelope {
  source: string;
  version: number;
  type: string;
  requestId?: string;
  payload?: Record<string, unknown>;
}

interface Pending {
  productId: string;
  timer: number;
  timedOut: boolean;
}

let initialized = false;
let readySent = false;
/** 平台的 origin（從 referrer 取、且在白名單裡）；null = 不在平台裡 */
let parentOrigin: string | null = null;
let mockPay = false;
const pending = new Map<string, Pending>();
const handled = new Set<string>();
const listeners = new Set<(o: PaymentOutcome) => void>();

function isAllowed(origin: string): boolean {
  return CONFIG.platform.allowedOrigins.includes(origin);
}

function resolveParentOrigin(): string | null {
  if (window.parent === window) return null;
  try {
    const origin = new URL(document.referrer).origin;
    return isAllowed(origin) ? origin : null;
  } catch {
    return null;
  }
}

function newRequestId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function send(type: string, payload: Record<string, unknown> = {}, requestId?: string): boolean {
  if (!parentOrigin) return false;
  const msg: Envelope = { source: SELF, version: VERSION, type, payload };
  if (requestId) msg.requestId = requestId;
  // targetOrigin 一律是白名單裡的平台 origin，不用 '*'
  window.parent.postMessage(msg, parentOrigin);
  return true;
}

function emit(o: PaymentOutcome) {
  listeners.forEach((fn) => fn(o));
}

/** 平台回傳與模擬付款都走這一段 */
function handleEnvelope(data: unknown) {
  if (!data || typeof data !== 'object') return;
  const msg = data as Partial<Envelope>;
  if (msg.source !== PLATFORM || msg.version !== VERSION) return;
  if (msg.type !== 'payment:result') return;
  const requestId = msg.requestId;
  if (typeof requestId !== 'string' || handled.has(requestId)) return;
  const req = pending.get(requestId);
  if (!req) return;
  const payload = msg.payload ?? {};
  const status = payload.status;
  if (typeof status !== 'string' || !(STATUSES as readonly string[]).includes(status)) return;
  if (payload.productId !== req.productId) return;

  // 同一個 requestId 只處理一次
  handled.add(requestId);
  pending.delete(requestId);
  window.clearTimeout(req.timer);

  // DEMO：目前由前端加鑽石，只供測試。
  // TODO: 正式版由平台通知遊戲伺服器發放，前端收到結果只重新讀餘額
  let diamonds = 0;
  if (status === 'success') {
    // 不信訊息裡的數量，依自己的品項表（config.json shop.products 的 diamonds）加
    diamonds = findProduct(req.productId)?.diamonds ?? 0;
    Settings.addDiamonds(diamonds);
  }
  const orderId = typeof payload.orderId === 'string' ? payload.orderId : undefined;
  emit({ requestId, productId: req.productId, status: status as PaymentStatus, diamonds, orderId });
}

function onMessage(e: MessageEvent) {
  if (e.source !== window.parent || window.parent === window) return;
  if (!isAllowed(e.origin)) return;
  handleEnvelope(e.data);
}

export const PlatformBridge = {
  /** 程式一啟動就呼叫（main.ts） */
  init() {
    if (initialized) return;
    initialized = true;
    parentOrigin = resolveParentOrigin();
    mockPay = new URLSearchParams(window.location.search).get('mockPay') === '1';
    window.addEventListener('message', onMessage);
    if (import.meta.env.DEV) console.info('[platform]', { parentOrigin, mockPay, mode: PlatformBridge.mode });
  },

  /** 遊戲載完送一次 */
  sendReady() {
    if (readySent) return;
    readySent = true;
    send('ready');
  },

  get mode(): PayMode {
    if (parentOrigin) return 'platform';
    // 本機測試用的模擬付款：只在網址帶 ?mockPay=1 時生效
    if (mockPay) return 'mock';
    return 'none';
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
    if (mode === 'platform') send('payment:open', { productId }, requestId);
    return requestId;
  },

  /** 模擬付款的三顆鈕：組成跟平台一樣的訊息，走同一段收結果的程式碼 */
  mockRespond(requestId: string, status: PaymentStatus) {
    if (PlatformBridge.mode !== 'mock') return;
    const req = pending.get(requestId);
    if (!req) return;
    handleEnvelope({
      source: PLATFORM,
      version: VERSION,
      type: 'payment:result',
      requestId,
      payload: {
        productId: req.productId,
        status,
        ...(status === 'success' ? { orderId: `mock-${requestId}` } : {}),
      },
    } satisfies Envelope);
  },

  /** 訂閱付款結果；回傳取消訂閱的函式 */
  onResult(fn: (o: PaymentOutcome) => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
