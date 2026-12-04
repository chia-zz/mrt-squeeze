// sdk/h5/src/errors.js
function e(e, t) {
	let n = Error(t);
	return n.code = e, n;
}
function t(e, t) {
	return typeof t == "function" && e.then((e) => t(null, e), (e) => t(e)), e;
}
// sdk/h5/src/bridge.js
var n = "game-platform-sdk";
function r() {
	return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
var i = class {
	constructor(e) {
		this.origin = e, this.pending = /* @__PURE__ */ new Map(), window.addEventListener("message", (e) => {
			if (e.source !== window.parent || e.origin !== this.origin) return;
			let t = e.data;
			if (!t || typeof t != "object" || t.source !== "game-platform" || t.version !== 1) return;
			let n = this.pending.get(t.requestId);
			n && (this.pending.delete(t.requestId), n.timer && clearTimeout(n.timer), n.resolve(t.payload && typeof t.payload == "object" ? t.payload : {}));
		});
	}
	send(e, t = {}) {
		window.parent.postMessage({
			source: n,
			version: 1,
			type: e,
			payload: t
		}, this.origin);
	}
	request(t, i = {}, a = 1e4) {
		let o = r();
		return new Promise((r, s) => {
			let c = a ? setTimeout(() => {
				this.pending.delete(o), s(e("TIMEOUT", `外框沒有回應 ${t}`));
			}, a) : null;
			this.pending.set(o, {
				resolve: r,
				timer: c
			}), window.parent.postMessage({
				source: n,
				version: 1,
				type: t,
				requestId: o,
				payload: i
			}, this.origin);
		});
	}
};
// sdk/h5/src/jwt.js
function a(e) {
	let t = e.replace(/-/g, "+").replace(/_/g, "/"), n = atob(t + "===".slice((t.length + 3) % 4)), r = new Uint8Array(n.length);
	for (let e = 0; e < n.length; e += 1) r[e] = n.charCodeAt(e);
	return r;
}
function o(e) {
	let t = typeof e == "string" ? e.split(".") : [];
	if (t.length !== 3) return null;
	try {
		let e = (e) => JSON.parse(new TextDecoder().decode(a(e)));
		return {
			header: e(t[0]),
			payload: e(t[1])
		};
	} catch (e) {
		return null;
	}
}
var s = /* @__PURE__ */ new Map();
async function c(t, { jwksUrl: n, audience: r, issuer: i = "gameplatform", leeway: c = 30 } = {}) {
	var l;
	if (!n || !r) throw e("INVALID_ARGUMENT", "verifyToken 要給 jwksUrl 與 audience");
	if (!((l = window.crypto) != null && l.subtle)) throw e("UNAVAILABLE", "這個瀏覽器不能驗簽（要 https）");
	let u = o(t);
	if (!u) throw e("INVALID_TOKEN", "token 格式不對");
	let { header: d, payload: f } = u;
	s.has(n) || s.set(n, fetch(n).then((t) => {
		if (!t.ok) throw e("UNAVAILABLE", `抓不到公鑰：${t.status}`);
		return t.json();
	}));
	let p;
	try {
		p = await s.get(n);
	} catch (t) {
		throw s.delete(n), t.code ? t : e("UNAVAILABLE", "抓不到公鑰");
	}
	let m = (p.keys || []).find((e) => e.kid === d.kid);
	if (!m) throw e("INVALID_TOKEN", `找不到 kid ${d.kid} 的公鑰`);
	let h = {
		ES256: {
			importAs: {
				name: "ECDSA",
				namedCurve: "P-256"
			},
			verifyAs: {
				name: "ECDSA",
				hash: "SHA-256"
			}
		},
		RS256: {
			importAs: {
				name: "RSASSA-PKCS1-v1_5",
				hash: "SHA-256"
			},
			verifyAs: { name: "RSASSA-PKCS1-v1_5" }
		}
	}[m.alg];
	if (!h || d.alg !== m.alg) throw e("INVALID_TOKEN", `不支援的演算法 ${d.alg}`);
	let [g, _, v] = t.split("."), y = await window.crypto.subtle.importKey("jwk", {
		kty: m.kty,
		crv: m.crv,
		x: m.x,
		y: m.y,
		n: m.n,
		e: m.e,
		alg: m.alg,
		ext: !0
	}, h.importAs, !1, ["verify"]);
	if (!await window.crypto.subtle.verify(h.verifyAs, y, a(v), new TextEncoder().encode(`${g}.${_}`))) throw e("INVALID_TOKEN", "簽章不對");
	let b = Math.floor(Date.now() / 1e3);
	if (!(Array.isArray(f.aud) ? f.aud : [f.aud]).includes(r)) throw e("INVALID_TOKEN", "aud 不是這款遊戲");
	if (f.iss !== i) throw e("INVALID_TOKEN", "iss 不對");
	if (typeof f.exp != "number" || f.exp + c < b) throw e("INVALID_TOKEN", "token 已過期");
	if (typeof f.nbf == "number" && f.nbf - c > b) throw e("INVALID_TOKEN", "token 還沒生效");
	if (!f.sub) throw e("INVALID_TOKEN", "沒有 sub");
	return f;
}
// sdk/h5/src/index.js
var l = "0.1.0", u = ["https://test.is520.com"], d = 30, f = {
	get(e) {
		try {
			return window.sessionStorage.getItem(e);
		} catch (e) {
			return null;
		}
	},
	set(e, t) {
		try {
			window.sessionStorage.setItem(e, t);
		} catch (e) {}
	}
};
function p(e, t) {
	var n;
	if (window.parent === window) return null;
	let r = [];
	if (window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0 && r.push(window.location.ancestorOrigins[0]), document.referrer) try {
		r.push(new URL(document.referrer).origin);
	} catch (e) {}
	let i = f.get(t);
	i && r.push(i);
	let a = (n = r.find((t) => e.includes(t))) == null ? null : n;
	return a && f.set(t, a), a;
}
function m() {
	let e = window.location.hash.replace(/^#/, "");
	if (!e) return null;
	let t = new URLSearchParams(e), n = t.get("token");
	if (!n) return null;
	t.delete("token");
	let r = t.toString(), i = window.location.pathname + window.location.search + (r ? `#${r}` : "");
	return window.history.replaceState(window.history.state, "", i), n;
}
function h(e, t = null) {
	let n = o(e);
	if (!n || !n.payload.sub) return null;
	let r = typeof n.payload.exp == "number" ? n.payload.exp : null;
	return r !== null && r - d < Date.now() / 1e3 ? null : {
		ticket: e,
		uid: String(n.payload.sub),
		expiresAt: t == null ? r === null ? null : (/* @__PURE__ */ new Date(r * 1e3)).toISOString() : t
	};
}
function g(n, r) {
	return t(new Promise((r, a) => {
		let { gameId: o, platformOrigins: s = u } = n || {};
		if (typeof o != "string" || !o) {
			a(e("INVALID_ARGUMENT", "init 要給 gameId"));
			return;
		}
		let d = `gp-sdk.token.${o}`, g = p(s, `gp-sdk.origin.${o}`), _ = g ? new i(g) : null;
		_ && _.send("ready", { sdkVersion: l });
		let v = null, y = !1, b = [], x = () => {
			if (!_) throw e("NOT_IN_FRAME", "不在平台的外框裡");
		}, S = (e) => (v = e, f.set(d, e.ticket), e), C = async () => {
			var t;
			let n = await _.request("auth:token");
			if (n.error === "unauthorized") throw e("NO_TOKEN", "平台登入過期");
			if (n.error || typeof n.token != "string") throw e("UNAVAILABLE", `拿不到登入 token（${n.error || "no token"}）`);
			let r = h(n.token, (t = n.expiresAt) == null ? null : t);
			if (!r) throw e("UNAVAILABLE", "外框給的 token 格式不對");
			return S(r);
		};
		r({
			version: l,
			gameId: o,
			inFrame: !!_,
			platformOrigin: g,
			getLoginTicket: (e, n) => t((async () => {
				if (x(), !(e != null && e.refresh)) {
					var t, n;
					let e = m(), r = h((t = (n = e == null ? v == null ? void 0 : v.ticket : e) == null ? f.get(d) : n) == null ? "" : t);
					if (r) return S(r);
				}
				return C();
			})(), typeof e == "function" ? e : n),
			verifyToken: (e, n, r) => t(c(e, {
				audience: o,
				...n
			}), r),
			getProducts: (n) => t((async () => {
				x();
				let t = await _.request("products:list");
				if (t.error || !Array.isArray(t.items)) throw e("UNAVAILABLE", `拿不到商品（${t.error || "no items"}）`);
				return t.items;
			})(), n),
			pay: (n, r) => t((async () => {
				x();
				let { productCode: t, roleId: r, serverId: i, gameOrderId: a, extra: o } = n || {};
				if (typeof t != "string" || !t) throw e("INVALID_ARGUMENT", "pay 要給 productCode（開發者後台「內購商品」的商品 ID）");
				if (a !== void 0 && (typeof a != "string" || a.length > 64)) throw e("INVALID_ARGUMENT", "gameOrderId 要是 64 字以內的字串");
				if (o !== void 0 && (typeof o != "string" || o.length > 1024)) throw e("INVALID_ARGUMENT", "extra 要是 1024 字以內的字串（物件請先 JSON.stringify）");
				if (y) throw e("PAYMENT_IN_PROGRESS", "上一筆付款還沒有結果");
				y = !0;
				try {
					var s;
					let e = await _.request("payment:open", {
						productId: t,
						...r == null ? null : { roleId: String(r) },
						...i == null ? null : { serverId: String(i) },
						...a ? { gameOrderId: a } : null,
						...o ? { extra: o } : null
					}, 0), n = {
						status: e.status,
						productCode: (s = e.productId) == null ? t : s,
						...e.orderId ? { orderId: e.orderId } : null
					};
					return b.forEach((e) => {
						try {
							e(n);
						} catch (e) {
							console.error("[GamePlatform] onPayResult listener", e);
						}
					}), n;
				} finally {
					y = !1;
				}
			})(), r),
			onPayResult: (t) => {
				if (typeof t != "function") throw e("INVALID_ARGUMENT", "onPayResult 要給一支函式");
				return b.push(t), () => {
					let e = b.indexOf(t);
					e >= 0 && b.splice(e, 1);
				};
			}
		});
	}), r);
}
export { l as VERSION, g as init };
