import { CONFIG, DIFFICULTY, isDifficulty, type DifficultyLevel, type PushMode } from '../data';

/** 存在 localStorage 的玩家偏好；讀寫失敗（無痕模式等）就用預設值 */
const KEYS = {
  mode: 'mrt-squeeze.pushMode',
  tutorial: 'mrt-squeeze.tutorialSeen',
  carriage: 'mrt-squeeze.carriagePos',
  difficulty: 'mrt-squeeze.difficulty',
  best: (level: DifficultyLevel) => `mrt-squeeze.best.${level}`,
};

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
};
