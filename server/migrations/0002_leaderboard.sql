-- 每開一局登記一筆。結束時用 started_at 判斷分數合不合理；score 有值＝這局已經送過分
CREATE TABLE rounds (
  id         TEXT PRIMARY KEY,
  uid        TEXT NOT NULL,
  level      TEXT NOT NULL,        -- easy | normal | hard
  started_at INTEGER NOT NULL,
  score      INTEGER
);
CREATE INDEX rounds_started ON rounds (started_at);

-- 每人在每個榜只留最高分。period：all ＝ 總榜；YYYY-MM-DD ＝ 那一週的星期一（台灣時間）
CREATE TABLE scores (
  level       TEXT NOT NULL,
  period      TEXT NOT NULL,
  uid         TEXT NOT NULL,
  score       INTEGER NOT NULL,
  achieved_at INTEGER NOT NULL,
  PRIMARY KEY (level, period, uid)
);
CREATE INDEX scores_rank ON scores (level, period, score DESC, achieved_at, uid);

-- 排行榜上的代號由 seq 算出來，別的玩家看不到 uid
CREATE TABLE board_names (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  uid TEXT NOT NULL UNIQUE
);
