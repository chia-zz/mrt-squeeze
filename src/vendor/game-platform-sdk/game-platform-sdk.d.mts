/**
 * 平台 H5 遊戲 SDK 的型別（給 TypeScript 的遊戲用）。規格見 game-platform 的 docs/api-v1/22-H5.md〈JS SDK〉。
 */

export declare const VERSION: string;

export type SdkErrorCode =
  | 'NOT_IN_FRAME'
  | 'NO_TOKEN'
  | 'INVALID_TOKEN'
  | 'PAYMENT_IN_PROGRESS'
  | 'TIMEOUT'
  | 'UNAVAILABLE'
  | 'INVALID_ARGUMENT';

/** SDK 丟出的錯誤。`message` 給工程師看，不要直接顯示給玩家 */
export interface SdkError extends Error {
  code: SdkErrorCode;
}

export type Callback<T> = (error: SdkError | null, result?: T) => void;

export interface InitOptions {
  /** 平台的遊戲 id（`g_41`），也是登入票的 `aud` */
  gameId: string;
  /** 認得的平台網域（含 `https://`、不含路徑）；不給用內建的 */
  platformOrigins?: string[];
}

export interface LoginTicket {
  /** 平台簽發的 JWT，送回遊戲伺服器驗簽 */
  ticket: string;
  /** JWT 的 `sub`（平台的玩家 id）。**沒驗過簽** */
  uid: string;
  /** ISO 時間；`null` ＝ 不知道 */
  expiresAt: string | null;
}

export interface VerifyOptions {
  /** 平台的 `GET /v1/h5/jwks` */
  jwksUrl: string;
  /** 預設 `gameplatform` */
  issuer?: string;
  /** 時間容許的誤差（秒），預設 30 */
  leeway?: number;
}

export interface TicketClaims {
  sub: string;
  aud: string | string[];
  iss: string;
  exp: number;
  iat?: number;
  nbf?: number;
  jti?: string;
  [claim: string]: unknown;
}

export interface Product {
  /** 商品 ID（開發者後台「內購商品」的 productCode） */
  productId: string;
  name: string;
  price: number;
  /** ISO 4217 */
  currency: string;
  image: string | null;
}

export interface PayParams {
  /** 開發者後台「內購商品」的商品 ID。**不帶金額**，金額以平台為準 */
  productCode: string;
  roleId?: string | number;
  serverId?: string | number;
  /** 遊戲自己的訂單編號，最長 64 字；平台發放時原樣帶回 */
  gameOrderId?: string;
  /** 透傳資料，最長 1024 字（物件請先 JSON.stringify） */
  extra?: string;
}

export type PayStatus = 'success' | 'failed' | 'cancelled' | 'pending';

export interface PayResult {
  /** `pending` ＝ ATM 已取號、還沒入帳 */
  status: PayStatus;
  productCode: string;
  /** 只有成功時有 */
  orderId?: string;
}

export interface GamePlatformSdk {
  readonly version: string;
  readonly gameId: string;
  /** 在平台外框裡才是 `true`；`false` 時其他方法丟 `NOT_IN_FRAME` */
  readonly inFrame: boolean;
  readonly platformOrigin: string | null;
  getLoginTicket(options?: { refresh?: boolean }, callback?: Callback<LoginTicket>): Promise<LoginTicket>;
  getLoginTicket(callback: Callback<LoginTicket>): Promise<LoginTicket>;
  /** 在瀏覽器裡驗簽。只給沒有伺服器的遊戲 */
  verifyToken(ticket: string, options: VerifyOptions, callback?: Callback<TicketClaims>): Promise<TicketClaims>;
  getProducts(callback?: Callback<Product[]>): Promise<Product[]>;
  /** `success` 只是讓遊戲刷新畫面，發放以平台通知遊戲伺服器為準 */
  pay(params: PayParams, callback?: Callback<PayResult>): Promise<PayResult>;
  /** 回一支取消註冊的函式 */
  onPayResult(listener: (result: PayResult) => void): () => void;
}

export declare function init(options: InitOptions, callback?: Callback<GamePlatformSdk>): Promise<GamePlatformSdk>;
