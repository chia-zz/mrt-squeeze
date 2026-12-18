import { createHash, createHmac, generateKeyPairSync, randomBytes, randomUUID, sign } from 'node:crypto';

/** 扮演平台後端：簽登入票、對發放請求簽章。測試與本機的模擬外框共用 */
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
// 鑰匙每次執行都重新產生，編號也要跟著換，遊戲伺服器才知道要重抓公鑰
const KID = `local-${Date.now()}`;
const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');

export const jwks = { keys: [{ ...publicKey.export({ format: 'jwk' }), kid: KID, use: 'sig', alg: 'ES256' }] };

export function makeTicket(uid, claims = {}, header = {}) {
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64({ alg: 'ES256', typ: 'JWT', kid: KID, ...header })}.${b64({
    iss: 'gameplatform', aud: 'g_41', sub: uid, iat: now, exp: now + 300, jti: randomUUID(), ...claims,
  })}`;
  return `${body}.${sign('sha256', Buffer.from(body), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}

export function signedHeaders(method, path, body, { key = 'local-test-key', gameId = 'g_41', timestamp, nonce } = {}) {
  const ts = String(timestamp ?? Math.floor(Date.now() / 1000));
  const n = nonce ?? randomBytes(16).toString('hex');
  const text = [method, path, ts, n, createHash('sha256').update(body).digest('hex')].join('\n');
  return {
    'content-type': 'application/json; charset=utf-8',
    'x-gameplatform-game-id': gameId,
    'x-gameplatform-timestamp': ts,
    'x-gameplatform-nonce': n,
    'x-gameplatform-signature': createHmac('sha256', key).update(text).digest('hex'),
  };
}

export function makeDelivery(uid, productCode, over = {}) {
  return {
    orderId: `IORD${Date.now()}${randomBytes(3).toString('hex')}`,
    uid, roleId: uid, serverId: null, productCode, productName: '測試商品',
    points: 30, price: '30', currency: 'TWD', paidAt: new Date().toISOString(),
    gameOrderId: null, extra: null, attempt: 1, ...over,
  };
}
