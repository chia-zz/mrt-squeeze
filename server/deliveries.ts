import config from '../src/data/config.json';
import { ApiError, nowSec, str, type Env } from './http';
import { createPlayerSql, ensurePlayer } from './wallet';

interface Row {
  order_id: string;
  delivery_id: string;
  uid: string;
  role_id: string;
  server_id: string | null;
  product_code: string;
  diamonds: number;
  delivered_at: string;
}

function find(env: Env, orderId: string): Promise<Row | null> {
  return env.DB.prepare('SELECT * FROM deliveries WHERE order_id = ?').bind(orderId).first<Row>();
}

function result(row: Pick<Row, 'delivery_id' | 'delivered_at'>) {
  return { status: 'success', deliveryId: row.delivery_id, deliveredAt: row.delivered_at };
}

function optional(v: unknown): string | null {
  return v === null || v === undefined ? null : String(v).slice(0, 128);
}

/**
 * 平台付款成功後的發放（26-遊戲端串接 3-4）。
 *
 * ⚠️ 以 orderId 冪等：逾時重送、客服〔重新發放〕都會再送同一筆，只能入帳一次。
 * 發放紀錄、餘額、異動在同一個交易裡，兩筆同時到也只有一筆寫得進去。
 */
export async function deliver(env: Env, body: Record<string, unknown>) {
  const orderId = str(body, 'orderId');
  const uid = str(body, 'uid');
  const roleId = str(body, 'roleId');
  const productCode = str(body, 'productCode');
  const serverId = optional(body.serverId);

  const replay = (row: Row) => {
    const same = row.uid === uid && row.role_id === roleId && row.server_id === serverId && row.product_code === productCode;
    if (!same) throw new ApiError(409, 'CONFLICT', '同一個 orderId 的內容跟上次不一樣');
    return result(row);
  };
  const existing = await find(env, orderId);
  if (existing) return replay(existing);

  // 這款遊戲沒有角色：roleId 就是 uid，也沒有伺服器（1-2-1）
  if (roleId !== uid || serverId !== null) throw new ApiError(404, 'ROLE_NOT_FOUND', '這款遊戲沒有角色，roleId 要等於 uid');
  const product = config.shop.products.find((p) => p.id === productCode);
  if (!product) throw new ApiError(404, 'ITEM_NOT_FOUND', `不認得的商品 ${productCode}`);

  const deliveryId = `dlv_${crypto.randomUUID().replace(/-/g, '')}`;
  const deliveredAt = new Date().toISOString();
  try {
    await env.DB.batch([
      // 還沒開過遊戲就先在儲值中心買的玩家也要收得到
      ...createPlayerSql(env, uid),
      env.DB.prepare(
        `INSERT INTO deliveries
           (order_id, delivery_id, uid, role_id, server_id, product_code, diamonds, price, currency, game_order_id, paid_at, delivered_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        orderId, deliveryId, uid, roleId, serverId, productCode, product.diamonds,
        optional(body.price), optional(body.currency), optional(body.gameOrderId), optional(body.paidAt), deliveredAt,
      ),
      env.DB.prepare('UPDATE players SET diamonds = diamonds + ? WHERE uid = ?').bind(product.diamonds, uid),
      env.DB.prepare(
        `INSERT INTO ledger (kind, ref, uid, item, delta, balance_after, created_at)
         SELECT 'delivery', ?, uid, ?, ?, diamonds, ? FROM players WHERE uid = ?`,
      ).bind(orderId, productCode, product.diamonds, nowSec(), uid),
    ]);
  } catch (e) {
    // 同一筆同時到兩次：另一個請求先寫進去了
    const row = await find(env, orderId);
    if (row) return replay(row);
    throw e;
  }
  return result({ delivery_id: deliveryId, delivered_at: deliveredAt });
}

/** 平台查發放結果（3-5）。沒收過這一筆要回 404，平台才會重送 */
export async function deliveryStatus(env: Env, orderId: string) {
  const row = await find(env, orderId);
  if (!row) throw new ApiError(404, 'NOT_FOUND', '沒有收過這筆訂單');
  return result(row);
}

/** 遊戲前端問「我這筆儲值入帳了沒」。別人的訂單一律當成還沒入帳，不透露存不存在 */
export async function orderForPlayer(env: Env, uid: string, orderId: string) {
  const row = await find(env, orderId);
  const mine = row?.uid === uid ? row : null;
  return { delivered: mine !== null, added: mine?.diamonds ?? 0, diamonds: await ensurePlayer(env, uid) };
}
