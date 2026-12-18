import { CONFIG, DIFFICULTY, isDifficulty, type DifficultyLevel, type PushMode } from '../data';
import { Identity } from './Identity';

/**
 * 存在 localStorage 的玩家偏好；讀寫失敗（無痕模式等）就用預設值。
 * 平台玩家的 key 加上 `u.<sub>.`，每個平台帳號各自一份；訪客沿用原本不分帳號的 key。
 */
function prefix(): string {
  const sub = Identity.sub;
  return sub ? `mrt-squeeze.u.${encodeURIComponent(sub)}.` : 'mrt-squeeze.';
}

const KEYS = {
  get mode() { return `${prefix()}pushMode`; },
  get tutorial() { return `${prefix()}tutorialSeen`; },
  get carriage() { return `${prefix()}carriagePos`; },
  get difficulty() { return `${prefix()}difficulty`; },
  best: (level: DifficultyLevel) => `${prefix()}best.${level}`,
  get diamonds() { return `${prefix()}diamonds`; },
};

/** 訪客的鑽石另外留一份在記憶體：localStorage 不能用時（無痕模式）一局內仍然正確 */
let guestDiamondCache: number | null = null;

export type CarriagePos = 'top' | 'bottom';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

export const Settings = {
  get pushMode(): PushMode {
    const v = read(KEYS.mode);
    return v === 'drag' || v === 'sling' ? v : (CONFIG.push.defaultMode as PushMode);
  },
  set pushMode(v: PushMode) {
    write(KEYS.mode, v);
  },
  get tutorialSeen(): boolean {
    return read(KEYS.tutorial) === '1';
  },
  set tutorialSeen(v: boolean) {
    write(KEYS.tutorial, v ? '1' : '0');
  },
  get carriagePos(): CarriagePos {
    return read(KEYS.carriage) === 'bottom' ? 'bottom' : 'top';
  },
  set carriagePos(v: CarriagePos) {
    write(KEYS.carriage, v);
  },
  /** 上次選的難度，沒有就用 difficulty.json 的 default */
  get difficulty(): DifficultyLevel {
    const v = read(KEYS.difficulty);
    return isDifficulty(v) ? v : DIFFICULTY.default;
  },
  set difficulty(v: DifficultyLevel) {
    write(KEYS.difficulty, v);
  },
  /** 各難度分開的最高分 */
  getBest(level: DifficultyLevel): number {
    const n = Number(read(KEYS.best(level)));
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  },
  /** 超過舊紀錄才寫入；回傳是否為新紀錄 */
  submitBest(level: DifficultyLevel, score: number): boolean {
    if (score <= Settings.getBest(level)) return false;
    write(KEYS.best(level), String(score));
    return true;
  },
  /** 訪客的鑽石（第一次讀取時給 config.json 的初始值）。只給 Wallet 用，平台玩家的在伺服器上 */
  get guestDiamonds(): number {
    if (guestDiamondCache === null) {
      const raw = read(KEYS.diamonds);
      const n = Number(raw);
      guestDiamondCache = raw === null || !Number.isFinite(n) || n < 0 ? CONFIG.diamonds.initial : Math.floor(n);
    }
    return guestDiamondCache;
  },
  set guestDiamonds(n: number) {
    guestDiamondCache = Math.max(0, Math.floor(n));
    write(KEYS.diamonds, String(guestDiamondCache));
  },
};
