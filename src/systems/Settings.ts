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

// TODO: 接 SDK 後餘額以遊戲伺服器為準，不存 localStorage
/** 鑽石餘額另外留一份在記憶體：localStorage 不能用時（無痕模式）一局內仍然正確 */
let diamondCache: number | null = null;
const diamondListeners = new Set<(n: number) => void>();

function loadDiamonds(): number {
  if (diamondCache !== null) return diamondCache;
  const raw = read(KEYS.diamonds);
  const n = Number(raw);
  if (raw === null || !Number.isFinite(n) || n < 0) {
    // 第一次玩：給初始值
    diamondCache = CONFIG.diamonds.initial;
    write(KEYS.diamonds, String(diamondCache));
  } else {
    diamondCache = Math.floor(n);
  }
  return diamondCache;
}

function saveDiamonds(n: number) {
  diamondCache = Math.max(0, Math.floor(n));
  write(KEYS.diamonds, String(diamondCache));
  diamondListeners.forEach((fn) => fn(diamondCache!));
}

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
  /** 鑽石餘額（第一次讀取時給 config.json 的初始值） */
  get diamonds(): number {
    return loadDiamonds();
  },
  addDiamonds(n: number) {
    if (n > 0) saveDiamonds(loadDiamonds() + n);
  },
  /** 夠就扣並回傳 true；不夠不扣，回傳 false */
  spendDiamonds(n: number): boolean {
    const have = loadDiamonds();
    if (have < n) return false;
    saveDiamonds(have - n);
    return true;
  },
  /** 餘額變動時通知；回傳取消訂閱的函式 */
  onDiamondsChange(fn: (n: number) => void): () => void {
    diamondListeners.add(fn);
    return () => diamondListeners.delete(fn);
  },
};
