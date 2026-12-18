import type { DifficultyLevel } from '../data';
import { GameServer, ServerError, type BoardData, type BoardPeriod } from './GameServer';
import { Identity } from './Identity';

/**
 * 線上排行榜，只有平台玩家能用（訪客不連伺服器）。
 * 開局先跟伺服器登記，結束時帶著那一局的編號送分；任何一步失敗都不影響遊戲。
 */

const RETRY_MS = [500, 1500];

/** 這一局的編號；登記失敗是 null，這局就不能上榜 */
let round: Promise<string | null> = Promise.resolve(null);

/** 連線不穩時重送；伺服器明確拒絕就不再試 */
async function withRetry<T>(job: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await Identity.authed(job);
    } catch (e) {
      const unsure = e instanceof ServerError && (e.code === 'NETWORK' || e.code === 'SERVER_ERROR');
      if (!unsure || i >= RETRY_MS.length) throw e;
      await new Promise<void>((r) => window.setTimeout(r, RETRY_MS[i]));
    }
  }
}

export const Leaderboard = {
  get available(): boolean {
    return Identity.sub !== null;
  },

  startRound(level: DifficultyLevel) {
    if (!Leaderboard.available) return;
    round = withRetry(() => GameServer.startRound(level)).then(
      (r) => r.roundId,
      (e) => {
        console.warn('[leaderboard] start failed', e);
        return null;
      },
    );
  },

  /** 送出這一局的分數；回傳自己這週的名次，沒送成功回 null */
  async submit(score: number): Promise<number | null> {
    try {
      const roundId = await round;
      if (!roundId) return null;
      return (await withRetry(() => GameServer.submitScore(roundId, score))).weekRank;
    } catch (e) {
      console.warn('[leaderboard] submit failed', e);
      return null;
    }
  },

  load(level: DifficultyLevel, period: BoardPeriod): Promise<BoardData> {
    return Identity.authed(() => GameServer.leaderboard(level, period));
  },
};
