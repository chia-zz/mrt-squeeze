-- 一個平台帳號一份資料。CHECK 是餘額的最後一道防線：扣到負數時整個 batch 會退回
CREATE TABLE players (
  uid        TEXT PRIMARY KEY,
  diamonds   INTEGER NOT NULL CHECK (diamonds >= 0),
  created_at INTEGER NOT NULL
);

-- 鑽石的每一筆異動。(kind, ref) 唯一，擋同一筆重複入帳或重複扣款
CREATE TABLE ledger (
  kind          TEXT NOT NULL,     -- initial | delivery | spend
  ref           TEXT NOT NULL,     -- initial：uid；delivery：orderId；spend：uid:requestId
  uid           TEXT NOT NULL,
  item          TEXT,              -- delivery：商品 ID；spend：broadcast | continue
  delta         INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  created_at    INTEGER NOT NULL,
  PRIMARY KEY (kind, ref)
);
CREATE INDEX ledger_uid ON ledger (uid, created_at);

-- 平台的發放。order_id 是冪等的依據
CREATE TABLE deliveries (
  order_id      TEXT PRIMARY KEY,
  delivery_id   TEXT NOT NULL,
  uid           TEXT NOT NULL,
  role_id       TEXT NOT NULL,
  server_id     TEXT,
  product_code  TEXT NOT NULL,
  diamonds      INTEGER NOT NULL,
  price         TEXT,
  currency      TEXT,
  game_order_id TEXT,
  paid_at       TEXT,
  delivered_at  TEXT NOT NULL
);

-- 玩家的登入狀態。只存 token 的雜湊，資料庫外流也不能拿去登入
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  uid        TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_expires ON sessions (expires_at);

-- 用過的登入票（jti）與簽章 nonce，擋重送
CREATE TABLE used_once (
  kind       TEXT NOT NULL,        -- jti | nonce
  value      TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  PRIMARY KEY (kind, value)
);
CREATE INDEX used_once_expires ON used_once (expires_at);
