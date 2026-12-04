// Rendering trace: total time in style recalc, layout, paint, raster, parse for a reload or a scroll.
const mode = process.argv[2] || 'scroll';
const list = await (await fetch('http://127.0.0.1:9333/json')).json();
const ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl);
let id = 0; const wait = new Map(); const events = [];
const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
let done; const complete = new Promise(r => done = r);
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.method === 'Tracing.dataCollected') events.push(...d.params.value); if (d.method === 'Tracing.tracingComplete') done(); if (d.id && wait.has(d.id)) { wait.get(d.id)(d.result); wait.delete(d.id); } };
await new Promise(r => ws.onopen = r);
if (mode === 'scroll') { await send('Runtime.evaluate', { awaitPromise: true, expression: `(async()=>{location.hash='#/${process.argv[3] || 'jobs'}';await new Promise(r=>setTimeout(r,1500));document.querySelector('#sheet').scrollTop=0;await new Promise(r=>setTimeout(r,400))})()` }); }
await send('Tracing.start', { categories: 'devtools.timeline,blink,disabled-by-default-devtools.timeline', transferMode: 'ReportEvents' });
if (mode === 'reload') { await send('Page.reload', { ignoreCache: true }); await new Promise(r => setTimeout(r, 6000)); }
else await send('Runtime.evaluate', { awaitPromise: true, expression: `(async()=>{const s=document.querySelector('#sheet');const t0=performance.now();await new Promise(res=>{(function f(){s.scrollTop+=24;if(performance.now()-t0<2500)requestAnimationFrame(f);else res()})()})})()` });
await send('Tracing.end'); await complete;
const pick = ['UpdateLayoutTree', 'RecalculateStyles', 'Layout', 'Paint', 'RasterTask', 'ParseAuthorStyleSheet', 'ParseHTML', 'EvaluateScript', 'v8.compile', 'FunctionCall', 'PrePaint', 'Layerize', 'UpdateLayer', 'CompositeLayers', 'HitTest', 'ScheduleStyleRecalculation', 'IntersectionObserverController::computeIntersections'];
const sum = {}, cnt = {}, worst = {};
for (const e of events) { if (!pick.includes(e.name) || e.ph !== 'X' || !e.dur) continue; sum[e.name] = (sum[e.name] || 0) + e.dur; cnt[e.name] = (cnt[e.name] || 0) + 1; worst[e.name] = Math.max(worst[e.name] || 0, e.dur); }
const big = events.filter(e => (e.name === 'Layout' || e.name === 'FunctionCall' || e.name==='UpdateLayoutTree') && e.ph === 'X' && e.dur > 15000).map(e => [e.name, Math.round(e.dur / 1000), JSON.stringify(e.args).slice(0, 260)]);
console.log(big.map(b => b.join(' | ')).join('\n'));
console.log(Object.entries(sum).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k.padEnd(28)} total ${(v / 1000).toFixed(0).padStart(6)} ms  x${String(cnt[k]).padStart(4)}  worst ${(worst[k] / 1000).toFixed(1)} ms`).join('\n'));
ws.close();
