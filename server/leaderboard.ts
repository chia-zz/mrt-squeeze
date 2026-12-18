import config from '../src/data/config.json';
import difficulty from '../src/data/difficulty.json';
import route from '../src/data/route.json';
import { doorSecondsFor, platformCountFor } from '../src/data/station';
import { ApiError, nowSec, type Env } from './http';

type Level = keyof typeof difficulty.levels;

const B = config.leaderboard;
const ALL = 'all';

function toLevel(v: string | null): Level {
  if (v === null || !Object.hasOwn(difficulty.levels, v)) throw new ApiError(400, 'VALIDATION', '不認得的 level');
  return v as Level;
}

/** 這個時間點屬於哪一週：星期一的日期（台灣時間） */
function weekOf(sec: number): string {
  const d = new Date((sec + B.utcOffsetHours * 3600) * 1000);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/**
 * 開局後經過這麼多秒，最多可能拿到幾分：時間只夠跑完前 k 站，而且每一站都完美。
 * 分數在玩家的瀏覽器算，這裡只擋得住不可能的分數，擋不住刻意造假的合理分數。
 */
function maxScore(level: Level, elapsedSec: number): number {
  const mods = difficulty.levels[level];
  const S = config.scoring;
  let time = -B.elapsedLeewaySec;
  let score = 0;
  for (const [i, s] of route.stations.entries()) {
    time += doorSecondsFor(s, mods) + (i > 0 ? config.ride.durationMs / 1000 : 0);
    if (time > elapsedSec) break;
    const n = platformCountFor(s, mods);
    score += n * S.board * (i + 1) + S.allBoardBonus + n * S.special;
  }
  return score;
}

/** 代號：不重複、看不出加入順序（乘數與 900000 互質） */
const nameNo = (seq: number) => 100000 + ((seq * 611953) % 900000);

export async function startRound(env: Env, uid: string, level: string) {
  const roundId = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO rounds (id, uid, level, started_at) VALUES (?, ?, ?, ?)')
    .bind(roundId, uid, toLevel(level), nowSec())
    .run();
  return { roundId };
}

/** 送出一局的分數，回自己在這週的名次。一局只算第一次送的，斷線重送不會重複登記 */
export async function submitScore(env: Env, uid: string, roundId: string, score: unknown) {
  const r = await env.DB.prepare('SELECT level, started_at, score FROM rounds WHERE id = ? AND uid = ?')
    .bind(roundId, uid)
    .first<{ level: Level; started_at: number; score: number | null }>();
  if (!r) throw new ApiError(404, 'ROUND_NOT_FOUND', '沒有這一局或已過期');
  const now = nowSec();
  const week = weekOf(now);
  if (r.score === null) {
    if (!Number.isSafeInteger(score) || (score as number) < 0) throw new ApiError(400, 'VALIDATION', 'score 格式不對');
    if ((score as number) > maxScore(r.level, now - r.started_at)) throw new ApiError(422, 'SCORE_REJECTED', '分數不合理');
    // 分數從 rounds 讀回來寫：同一局同時送兩個分數時，兩邊都只會登記先到的那個
    const record = (period: string) =>
      env.DB.prepare(
        `INSERT INTO scores (level, period, uid, score, achieved_at)
         SELECT level, ?, uid, score, ? FROM rounds WHERE id = ? AND score > 0
         ON CONFLICT (level, period, uid) DO UPDATE SET score = excluded.score, achieved_at = excluded.achieved_at
         WHERE excluded.score > scores.score`,
      ).bind(period, now, roundId);
    await env.DB.batch([
      env.DB.prepare('UPDATE rounds SET score = ? WHERE id = ? AND score IS NULL').bind(score, roundId),
      env.DB.prepare('INSERT INTO board_names (uid) SELECT ? WHERE NOT EXISTS (SELECT 1 FROM board_names WHERE uid = ?)').bind(uid, uid),
      record(week),
      record(ALL),
    ]);
  }
  return { weekRank: (await standing(env, uid, r.level, week))?.rank ?? null };
}

/** 自己在某個榜的名次；沒上榜回 null。排序要跟 leaderboard() 一樣 */
async function standing(env: Env, uid: string, level: Level, period: string) {
  const row = await env.DB.prepare(
    `SELECT me.score, n.seq, (
       SELECT COUNT(*) FROM scores s WHERE s.level = me.level AND s.period = me.period AND s.score >= me.score
         AND (s.score > me.score OR s.achieved_at < me.achieved_at OR (s.achieved_at = me.achieved_at AND s.uid < me.uid))
     ) + 1 AS rank
     FROM scores me JOIN board_names n ON n.uid = me.uid
     WHERE me.level = ? AND me.period = ? AND me.uid = ?`,
  )
    .bind(level, period, uid)
    .first<{ score: number; seq: number; rank: number }>();
  return row && { rank: row.rank, no: nameNo(row.seq), score: row.score };
}

/** 前幾名與自己的名次。只回代號，不回別人的 uid */
export async function leaderboard(env: Env, uid: string, levelParam: string | null, periodParam: string | null) {
  const level = toLevel(levelParam);
  if (periodParam !== 'week' && periodParam !== ALL) throw new ApiError(400, 'VALIDATION', '不認得的 period');
  const period = periodParam === ALL ? ALL : weekOf(nowSec());
  const { results } = await env.DB.prepare(
    `SELECT s.uid, s.score, n.seq FROM scores s JOIN board_names n ON n.uid = s.uid
     WHERE s.level = ? AND s.period = ? ORDER BY s.score DESC, s.achieved_at, s.uid LIMIT ?`,
  )
    .bind(level, period, B.size)
    .all<{ uid: string; score: number; seq: number }>();
  return {
    entries: results.map((r, i) => ({ rank: i + 1, no: nameNo(r.seq), score: r.score, me: r.uid === uid })),
    me: await standing(env, uid, level, period),
  };
}

/** 每日清理：過期的局、太久以前的週榜 */
export function cleanupSql(env: Env): D1PreparedStatement[] {
  const now = nowSec();
  return [
    env.DB.prepare('DELETE FROM rounds WHERE started_at < ?').bind(now - B.roundTtlHours * 3600),
    env.DB.prepare('DELETE FROM scores WHERE period <> ? AND period < ?').bind(ALL, weekOf(now - B.weekKeepDays * 86400)),
  ];
}
