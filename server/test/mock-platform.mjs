import { createServer } from 'node:http';
import { jwks, makeDelivery, makeTicket, signedHeaders } from './platform.mjs';

/**
 * 本機的模擬平台外框：http://127.0.0.1:5173（用法見 docs/SERVER.md〈本機測試〉）。
 * 把遊戲嵌進 iframe、給登入票、回商品、付款成功後隔幾秒照規格打遊戲伺服器的 /deliveries。
 */
const PORT = 5173;
const GAME = process.env.GAME_URL ?? 'http://127.0.0.1:8787';
const DELAY_MS = Number(process.env.DELIVERY_DELAY_MS ?? 3000);

// 每次換網址都帶不同的 ?t=：只有 # 後面不同的話，瀏覽器不會重新載入遊戲
const page = `<!doctype html><html lang="zh-Hant-TW"><meta charset="utf-8"><title>模擬平台</title>
<style>body{margin:0;font:14px sans-serif;display:flex;height:100vh}iframe{border:0;flex:1}aside{width:230px;padding:12px;overflow:auto;background:#f4f4f5}
button{display:block;width:100%;margin:6px 0;padding:8px}pre{white-space:pre-wrap;font-size:12px}</style>
<aside><b>模擬平台</b> <span id="who"></span><button id="swap">換一個玩家</button>
<div id="pay" hidden><p id="item"></p><button data-s="success">付款成功</button><button data-s="lost">付款成功，但不發放</button><button data-s="pending">已取號（ATM，晚點入帳）</button><button data-s="failed">失敗</button><button data-s="cancelled">取消</button></div><pre id="log"></pre></aside>
<iframe id="game"></iframe><script>
const game=document.getElementById('game'),pay=document.getElementById('pay'),logEl=document.getElementById('log');
let uid=sessionStorage.uid||'u_mock_1',req=null;
const log=s=>{logEl.textContent=s+'\\n'+logEl.textContent};
const post=(p,b)=>fetch(p,{method:'POST',body:JSON.stringify(b)}).then(r=>r.json());
const reply=(type,requestId,payload)=>game.contentWindow.postMessage({source:'game-platform',version:1,type,requestId,payload},${JSON.stringify(new URL(GAME).origin)});
async function open(){document.getElementById('who').textContent=uid;const {token}=await post('/ticket',{uid});game.src=${JSON.stringify(GAME)}+'/?t='+Date.now()+'#token='+token}
document.getElementById('swap').onclick=()=>{uid=sessionStorage.uid='u_mock_'+Date.now();open()};
addEventListener('message',async e=>{const m=e.data;if(e.source!==game.contentWindow||!m||m.source!=='game-platform-sdk')return;log('← '+m.type);
 if(m.type==='auth:token')reply('auth:token',m.requestId,{token:(await post('/ticket',{uid})).token});
 if(m.type==='products:list')reply('products:list',m.requestId,{error:'mock'});
 if(m.type==='payment:open'){req=m;document.getElementById('item').textContent=m.payload.productId;pay.hidden=false}});
pay.onclick=async e=>{const s=e.target.dataset.s;if(!s||!req)return;pay.hidden=true;const id=req.payload.productId,r=req;req=null;
 let orderId;if(s==='success'||s==='pending'||s==='lost')orderId=(await post('/pay',{uid,productCode:id,deliver:s!=='lost'})).orderId;
 const status=s==='lost'?'success':s;reply('payment:result',r.requestId,{productId:id,status,...(status==='success'?{orderId}:{})});log('→ '+status+' '+(orderId||''))};
open();</script></html>`;

async function body(req) {
  let s = '';
  for await (const c of req) s += c;
  return JSON.parse(s || '{}');
}

createServer(async (req, res) => {
  const json = (v) => res.setHeader('content-type', 'application/json').end(JSON.stringify(v));
  if (req.url === '/jwks') return json(jwks);
  if (req.url === '/ticket') return json({ token: makeTicket((await body(req)).uid) });
  if (req.url === '/pay') {
    const { uid, productCode, deliver } = await body(req);
    const d = makeDelivery(uid, productCode);
    if (deliver) {
      setTimeout(async () => {
        const raw = JSON.stringify(d);
        const path = '/gameplatform/deliveries';
        const r = await fetch(GAME + path, { method: 'POST', headers: signedHeaders('POST', path, raw), body: raw }).catch((e) => e);
        console.log('發放', d.orderId, r.status ?? r, r.text ? await r.text() : '');
      }, DELAY_MS);
    }
    return json({ orderId: d.orderId });
  }
  return res.setHeader('content-type', 'text/html; charset=utf-8').end(page);
}).listen(PORT, '127.0.0.1', () => console.log(`模擬平台：http://127.0.0.1:${PORT}（遊戲：${GAME}）`));
