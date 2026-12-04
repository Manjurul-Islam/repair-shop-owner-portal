// Performance probe for the app running on a device/emulator (debug build).
// Needs: adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>
// Usage: node scripts/perf.mjs  -> prints JSON with startup, route switch, scroll and memory numbers
const list = await (await fetch('http://127.0.0.1:9333/json')).json();
const page = list.find(t => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0; const wait = new Map();
const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d.result); wait.delete(d.id); } };
await new Promise(r => ws.onopen = r);
const ev = async expr => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r.result.value; };

const out = {};
out.startup0 = null;
if (await ev('!USER')) { await ev(`[...document.querySelectorAll('button')].find(b=>/demo/i.test(b.innerText)).click()`); await new Promise(r => setTimeout(r, 3500)); }
out.startup = await ev(`(()=>{const n=performance.getEntriesByType('navigation')[0];const p=performance.getEntriesByType('paint');const res=performance.getEntriesByType('resource');return {domInteractive:Math.round(n.domInteractive),domContentLoaded:Math.round(n.domContentLoadedEventEnd),load:Math.round(n.loadEventEnd),fcp:Math.round((p.find(x=>x.name==='first-contentful-paint')||{}).startTime||0),files:res.length,bytes:res.reduce((s,r)=>s+(r.decodedBodySize||0),0)}})()`);
out.routes = await ev(`(async()=>{const o={};const pages=['dashboard','jobs','customers','sales','invoices','inventory','reviews','dayclose','settings'];for(const p of pages){location.hash='#/x';await new Promise(r=>setTimeout(r,50));const t0=performance.now();location.hash='#/'+p;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));o[p]=Math.round(performance.now()-t0)}location.hash='#/dashboard';return o})()`);
out.longTasks = await ev(`new Promise(r=>{const L=[];try{new PerformanceObserver(l=>l.getEntries().forEach(e=>L.push(Math.round(e.duration)))).observe({type:'longtask',buffered:true})}catch(e){}setTimeout(()=>r(L),300)})`);
out.scroll = await ev(`(async()=>{location.hash='#/jobs';await new Promise(r=>setTimeout(r,600));const s=document.querySelector('#sheet');s.scrollTop=0;let frames=0,worst=0,last=performance.now();const t0=last;await new Promise(res=>{(function f(){const now=performance.now();worst=Math.max(worst,now-last);last=now;frames++;s.scrollTop+=24;if(now-t0<2000)requestAnimationFrame(f);else res()})()});return JSON.parse(JSON.stringify( {fps:Math.round(frames/2),worstFrameMs:Math.round(worst),scrollH:s.scrollHeight}))})()`);
out.dom = await ev(`(location.hash='#/dashboard',{nodes:document.getElementsByTagName('*').length,cssRules:[...document.styleSheets].reduce((s,x)=>{try{return s+x.cssRules.length}catch(e){return s}},0),localStorageKB:Math.round(JSON.stringify(localStorage).length/1024)})`);
await send('Performance.enable');
const m = await send('Performance.getMetrics');
const g = k => (m.metrics.find(x => x.name === k) || {}).value;
out.memory = { jsHeapMB: +(g('JSHeapUsedSize') / 1048576).toFixed(1), layoutCount: g('LayoutCount'), recalcStyleCount: g('RecalcStyleCount'), scriptMs: Math.round(g('ScriptDuration') * 1000), layoutMs: Math.round(g('LayoutDuration') * 1000), styleMs: Math.round(g('RecalcStyleDuration') * 1000) };
console.log(JSON.stringify(out, null, 1));
ws.close();
