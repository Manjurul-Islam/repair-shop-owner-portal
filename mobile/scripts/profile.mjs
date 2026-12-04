// CPU profile of a cold reload (or a scroll with --scroll): self-time grouped by file and by function.
const mode = process.argv[2] || 'reload';
const list = await (await fetch('http://127.0.0.1:9333/json')).json();
const ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl);
let id = 0; const wait = new Map();
const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d.result); wait.delete(d.id); } };
await new Promise(r => ws.onopen = r);
const ev = expr => send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
await send('Profiler.enable'); await send('Profiler.setSamplingInterval', { interval: 200 });
await send('Profiler.start');
if (mode === 'reload') { await send('Page.enable'); await send('Page.reload', { ignoreCache: true }); await new Promise(r => setTimeout(r, 6000)); }
else { await ev(`(async()=>{location.hash='#/jobs';await new Promise(r=>setTimeout(r,600));const s=document.querySelector('#sheet');s.scrollTop=0;const t0=performance.now();await new Promise(res=>{(function f(){s.scrollTop+=24;if(performance.now()-t0<2500)requestAnimationFrame(f);else res()})()})})()`); }
const { profile } = await send('Profiler.stop');
const byId = new Map(profile.nodes.map(n => [n.id, n]));
const self = new Map(); const dt = profile.timeDeltas; 
profile.samples.forEach((s, i) => self.set(s, (self.get(s) || 0) + (dt[i] || 0)));
const byFile = {}, byFn = {};
for (const [nid, us] of self) { const n = byId.get(nid); const cf = n.callFrame; const f = (cf.url || '(' + cf.functionName + ')').replace(/^.*\//, ''); byFile[f] = (byFile[f] || 0) + us; const k = (cf.functionName || '(anon)') + ' @' + f + ':' + (cf.lineNumber + 1); byFn[k] = (byFn[k] || 0) + us; }
const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${(v / 1000).toFixed(0).padStart(6)} ms  ${k}`).join('\n');
console.log('== by file ==\n' + top(byFile, 14) + '\n== by function ==\n' + top(byFn, 22));
ws.close();
