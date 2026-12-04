// Debug helper: evaluate JavaScript inside the app's WebView on a connected
// device/emulator (debug builds only).  adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>
// Usage: node scripts/devjs.mjs "<expression>"
const expr = process.argv[2] || 'document.title';
const list = await (await fetch('http://127.0.0.1:9333/json')).json();
const page = list.find(t => t.type === 'page');
if (!page) { console.error('no page target'); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true, awaitPromise: true } }));
ws.onmessage = m => {
  const d = JSON.parse(m.data); if (d.id !== 1) return;
  const r = d.result && d.result.result;
  console.log(d.result && d.result.exceptionDetails ? 'ERR ' + JSON.stringify(d.result.exceptionDetails.exception && d.result.exceptionDetails.exception.description) : (r && 'value' in r ? (typeof r.value === 'string' ? r.value : JSON.stringify(r.value)) : JSON.stringify(r)));
  ws.close();
};
