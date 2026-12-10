import passengersJson from './passengers.json';
import routeJson from './route.json';
import configJson from './config.json';
import stringsJson from './strings.json';
import difficultyJson from './difficulty.json';

export type PassengerAction = 'inward' | 'transform' | 'none';

export interface PassengerType {
  name: string;
  label: string;
  color: string;
  w: number;
  h: number;
  density: number;
  frictionAir: number;
  pushFactor: number;
  pressureLimit: number;
  action: PassengerAction;
  transformTo?: string;
  special?: 'prioritySeat';
  backpack?: boolean;
  /** emoji 風格：主圖（多個時每位乘客隨機一個） */
  emoji?: string[];
  /** emoji 風格：疊在主圖上的小圖，x/y 為相對中心的位移（以寬高比例計），size 為相對大小 */
  badge?: { char: string; size: number; x: number; y: number; under?: boolean };
}

export interface PassengerData {
  types: Record<string, PassengerType>;
  spawnWeights: Record<string, number>;
  specialWeights: Record<string, number>;
  initialWeights: Record<string, number>;
}

export interface Station {
  name: string;
  joke: string;
  platform: number;
  doorSeconds: number;
  alightRatio: number;
  specialChance: number;
  note?: string;
}

export interface RouteData {
  lineName: string;
  lineColor: string;
  initialInCarriage: number;
  stations: Station[];
}

export const PASSENGERS = passengersJson as unknown as PassengerData;
export const ROUTE = routeJson as RouteData;
export const CONFIG = configJson;
export const STRINGS = stringsJson;

export type Config = typeof configJson;
export type PushMode = 'drag' | 'sling';

/** 套用 {key} 參數到 strings.json 的字串 */
export function t(key: keyof typeof stringsJson, params: Record<string, string | number> = {}): string {
  return STRINGS[key].replace(/\{(\w+)\}/g, (_, k: string) => String(params[k] ?? ''));
}

// ───────────────────────── 難度 ─────────────────────────

export type DifficultyLevel = 'easy' | 'normal' | 'hard';
export type DifficultyMods = (typeof difficultyJson.levels)['hard'];

export const DIFFICULTY = difficultyJson as {
  default: DifficultyLevel;
  order: DifficultyLevel[];
  levels: Record<DifficultyLevel, DifficultyMods>;
};

export function isDifficulty(v: unknown): v is DifficultyLevel {
  return typeof v === 'string' && v in DIFFICULTY.levels;
}

let currentLevel: DifficultyLevel = DIFFICULTY.default;

/** 開局時設定一次，一局中不切換 */
export function setDifficulty(level: DifficultyLevel) {
  currentLevel = level;
  if (import.meta.env.DEV) {
    console.table(
      ROUTE.stations.map((s) => ({ station: s.name, platform: platformCount(s), doorSeconds: doorSeconds(s) })),
    );
    console.info(`[difficulty] ${level}`, mods());
  }
}

export function difficulty(): DifficultyLevel {
  return currentLevel;
}

const DIFFICULTY_TEXT: Record<DifficultyLevel, { name: keyof typeof stringsJson; desc: keyof typeof stringsJson }> = {
  easy: { name: 'difficultyEasy', desc: 'difficultyEasyDesc' },
  normal: { name: 'difficultyNormal', desc: 'difficultyNormalDesc' },
  hard: { name: 'difficultyHard', desc: 'difficultyHardDesc' },
};

/** 難度的顯示名稱與說明（strings.json） */
export function difficultyText(level: DifficultyLevel): { name: string; desc: string } {
  const k = DIFFICULTY_TEXT[level];
  return { name: t(k.name), desc: t(k.desc) };
}

function mods(): DifficultyMods {
  return DIFFICULTY.levels[currentLevel];
}

/** 套用難度後的開門秒數 */
export function doorSeconds(s: Station): number {
  return s.doorSeconds + mods().doorSecondsAdd;
}

/** 套用難度後的月台人數：round(原人數 × 倍率)，最少 platformMin 人（原本 0 人的站維持 0） */
export function platformCount(s: Station): number {
  const m = mods();
  if (s.platform <= 0) return 0;
  return Math.max(m.platformMin, Math.round(s.platform * m.platformMul));
}

/** 套用難度後的乘客壓力上限；障礙物類（原值 ≥ 門檻）不受影響 */
export function pressureLimit(type: PassengerType): number {
  const m = mods();
  return type.pressureLimit >= m.pressureLimitSkipAtOrAbove ? type.pressureLimit : type.pressureLimit + m.pressureLimitAdd;
}

/** 套用難度後的扣滿意度 */
export function satisfactionLoss() {
  const m = mods();
  const S = CONFIG.satisfaction;
  return {
    jam: S.jam * m.satisfactionJamMul,
    leftBehindEach: S.leftBehindEach * m.satisfactionLeftBehindMul,
    overPressureEach: S.overPressureEach * m.satisfactionOverPressureMul,
  };
}

export function jamDelaySec(): number {
  return mods().jamDelaySec;
}

export function slingAimAssistDeg(): number {
  return mods().slingAimAssistDeg;
}

export function broadcastPerStation(): number {
  return mods().broadcastPerStation;
}

/** 乘客的外觀樣式：emoji 或原本的色塊 */
export function useEmoji(): boolean {
  return CONFIG.art.passengerStyle === 'emoji';
}

/** 某類乘客有幾種外觀（色塊只有 1 種） */
export function variantCount(typeKey: string): number {
  return useEmoji() ? Math.max(1, PASSENGERS.types[typeKey].emoji?.length ?? 1) : 1;
}

/** 乘客貼圖名稱；variant 0 就是 `p_類型`（教學示意圖用這個） */
export function passengerTexture(typeKey: string, variant = 0): string {
  return variant === 0 ? `p_${typeKey}` : `p_${typeKey}#${variant}`;
}

export function hex(color: string): number {
  return parseInt(color.replace('#', ''), 16);
}

export function pickWeighted(weights: Record<string, number>, rand: () => number = Math.random): string {
  const entries = Object.entries(weights).filter(([, w]) => w > 0);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [k, w] of entries) {
    r -= w;
    if (r <= 0) return k;
  }
  return entries[entries.length - 1][0];
}

// ───────────────────────── 鑽石與商店 ─────────────────────────

export interface Product {
  id: string;
  diamonds: number;
  price: number;
  currency: string;
}

export const PRODUCTS = CONFIG.shop.products as Product[];

/** 只認自己品項表裡的 id */
export function findProduct(id: unknown): Product | undefined {
  return typeof id === 'string' ? PRODUCTS.find((p) => p.id === id) : undefined;
}

/** 平台回傳的商品資料（getProducts）；有的話名稱、價格以平台為準 */
export interface ProductOverride {
  name?: string;
  price: number;
  currency: string;
}

/** 價格字串：strings.json 有 currency_XXX 就用，沒有就「XXX 價格」 */
export function priceText(p: Product, platform?: ProductOverride): string {
  const price = platform?.price ?? p.price;
  const currency = platform?.currency ?? p.currency;
  const key = `currency_${currency}` as keyof typeof stringsJson;
  return key in STRINGS ? t(key, { p: price.toLocaleString() }) : `${currency} ${price}`;
}

/** 品項名稱：平台的商品名稱，否則 strings.json 的 product.<id>，都沒有就不顯示 */
export function productName(p: Product, platform?: ProductOverride): string {
  if (platform?.name) return platform.name;
  const key = `product.${p.id}` as keyof typeof stringsJson;
  return key in STRINGS ? STRINGS[key] : '';
}
