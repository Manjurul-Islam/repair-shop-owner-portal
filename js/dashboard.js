'use strict';
const DS = { period: 'month', from: null, to: null, branch: '', tech: '', status: '', hide: {} };
function deltaHtml(cur, prev, invert = false, label = 'vs prev. period') {
  if (!prev && !cur) return `<span class="dl flat">— ${label}</span>`;
  if (!prev) return `<span class="dl flat">new ${label}</span>`;
  const p = (cur - prev) / Math.abs(prev) * 100; const up = p >= 0; const good = invert ? !up : up;
  return `<span class="dl ${Math.abs(p) < .05 ? 'flat' : good ? 'up' : 'down'}"><b>${ic(up ? 'trendUp' : 'trendDn', 14, 'tr-ic noduo')}${Math.abs(p).toFixed(1)}%</b> ${label}</span>`;
}
function smoothPath(pts) {
  const n = pts.length; if (n < 2) return pts.length ? `M${pts[0][0]} ${pts[0][1]}` : '';
  const dx = [], dy = [], m = [], t = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; dy[i] = pts[i + 1][1] - pts[i][1]; m[i] = dy[i] / dx[i]; }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  for (let i = 0; i < n - 1; i++) { if (m[i] === 0) { t[i] = t[i + 1] = 0; continue; } const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b; if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; } }
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) { const h = dx[i] / 3; d += `C${(pts[i][0] + h).toFixed(1)} ${(pts[i][1] + t[i] * h).toFixed(1)} ${(pts[i + 1][0] - h).toFixed(1)} ${(pts[i + 1][1] - t[i + 1] * h).toFixed(1)} ${pts[i + 1][0].toFixed(1)} ${pts[i + 1][1].toFixed(1)}`; }
  return d;
}
function niceStep(range, ticks) { const raw = range / ticks, mag = Math.pow(10, Math.floor(Math.log10(raw || 1))), r = raw / mag; return (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag; }
function drawChart(el, daily) {
  const W = Math.max(240, el.clientWidth - 16), H = 270, L = 58, R = 18, T = 16, B = 30; const n = daily.length;
  const show = { revenue: !DS.hide.revenue, gross: !DS.hide.gross };
  const vals = daily.flatMap(d => [show.revenue ? d.revenue : 0, show.gross ? d.gross : 0]);
  let lo = Math.min(0, ...vals), hi = Math.max(1000, ...vals); const step = niceStep(hi - lo, 4); lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
  const x = i => n === 1 ? (L + W - R) / 2 : L + i * (W - L - R) / (n - 1), y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  let grid = ''; for (let v = lo; v <= hi + 1; v += step) grid += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="gl ${v === 0 ? 'zero' : ''}"/><text x="${L - 10}" y="${y(v) + 4}" text-anchor="end" class="ax">${v < 0 ? '−' : ''}${cur()}${Math.abs(v) >= 1000 ? (Math.abs(v) / 1000).toFixed(1) + 'k' : Math.abs(v)}</text>`;
  const every = Math.ceil(n / Math.max(2, Math.floor((W - L - R) / 62))); let xl = '';
  daily.forEach((d, i) => { if (i % every === 0 || i === n - 1 && n - 1 - (Math.floor((n - 1) / every) * every) > every / 2) xl += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" class="ax">${fmtShort(d.d)}</text>`; });
  const rp = daily.map((d, i) => [x(i), y(d.revenue)]), gp = daily.map((d, i) => [x(i), y(d.gross)]);
  const gpath = smoothPath(gp), rpath = smoothPath(rp);
  const best = daily.reduce((b, d, i) => d.revenue > b.v ? { v: d.revenue, i } : b, { v: 0, i: -1 });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Revenue and gross profit per day"><defs><linearGradient id="gA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#94A3B8" stop-opacity=".16"/><stop offset="1" stop-color="#94A3B8" stop-opacity=".02"/></linearGradient></defs>${grid}${xl}
    ${show.gross && n > 1 ? `<path d="${gpath}L${x(n - 1)} ${y(0)}L${x(0)} ${y(0)}Z" fill="url(#gA)" class="area"/><path d="${gpath}" class="ln g"/>` : ''}
    ${show.revenue && n > 1 ? `<path d="${rpath}" class="ln r" pathLength="1"/>` : ''}
    ${n === 1 ? daily.map((d, i) => `<circle cx="${x(i)}" cy="${y(d.revenue)}" r="4" fill="#275FCE"/>`).join('') : ''}
    ${show.revenue && best.i >= 0 && best.v > 0 ? `<g class="best"><circle cx="${x(best.i)}" cy="${y(best.v)}" r="3.5" fill="#275FCE"/><text x="${clamp(x(best.i), L + 24, W - R - 24)}" y="${Math.max(11, y(best.v) - 9)}" text-anchor="middle" class="bt">best ${moneyK(best.v)}</text></g>` : ''}
    <line class="cursor" y1="${T}" y2="${H - B}" x1="0" x2="0"/><circle class="cd r" r="4.5"/><circle class="cd g" r="4.5"/><rect class="hit" x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent"/></svg><div class="tip"></div>`;
  const svg = $('svg', el), tip = $('.tip', el), cur_ = $('.cursor', svg), cdr = $('.cd.r', svg), cdg = $('.cd.g', svg);
  const move = ev => {
    const r = svg.getBoundingClientRect(); const px = (ev.clientX - r.left) * (W / r.width); const i = clamp(Math.round((px - L) / ((W - L - R) / Math.max(1, n - 1))), 0, n - 1); const d = daily[i];
    cur_.setAttribute('x1', x(i)); cur_.setAttribute('x2', x(i)); cur_.style.opacity = 1;
    cdr.setAttribute('cx', x(i)); cdr.setAttribute('cy', y(d.revenue)); cdr.style.opacity = show.revenue ? 1 : 0; cdg.setAttribute('cx', x(i)); cdg.setAttribute('cy', y(d.gross)); cdg.style.opacity = show.gross ? 1 : 0;
    tip.innerHTML = `<small>${fmtDate(d.d)}</small>${show.revenue ? `<div><i style="background:#275FCE"></i>Revenue <b>${money(d.revenue)}</b></div>` : ''}${show.gross ? `<div><i style="background:#94A3B8"></i>Gross profit <b>${money(d.gross)}</b></div>` : ''}`;
    tip.classList.add('on'); const tw = tip.offsetWidth; tip.style.left = clamp(x(i) / W * r.width - tw / 2, 0, r.width - tw) + 'px'; tip.style.top = '6px';
  };
  let keyboardIndex = 0;
  el.onkeydown = e => { if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return; e.preventDefault(); keyboardIndex = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : clamp(keyboardIndex + (e.key === 'ArrowRight' ? 1 : -1), 0, n - 1); const r = svg.getBoundingClientRect(); move({ clientX: r.left + x(keyboardIndex) / W * r.width }); };
  svg.addEventListener('mousemove', move); svg.addEventListener('touchmove', e => move(e.touches[0]), { passive: true });
  svg.addEventListener('mouseleave', () => { tip.classList.remove('on'); cur_.style.opacity = 0; cdr.style.opacity = 0; cdg.style.opacity = 0; });
}
function suggestions() {
  const s = []; const t = todayS(); const open = DB.jobs.filter(j => !['delivered', 'cancelled'].includes(j.status));
  const od = open.filter(j => j.due < t); if (od.length) s.push({ t: `${od.length} repair${od.length > 1 ? 's are' : ' is'} past the due date`, d: 'Update the customers or move the due date so expectations stay honest.', a: 'Review jobs', to: 'jobs' });
  const low = DB.items.filter(i => itemState(i) !== 'ok'); if (low.length && isMgr()) s.push({ t: `${low.length} part${low.length > 1 ? 's' : ''} running low`, d: low.slice(0, 2).map(i => i.name).join(', ') + (low.length > 2 ? ` +${low.length - 2} more` : '') + ' — reorder before the next job needs them.', a: 'Create purchase order', fn: () => { go('purchases'); setTimeout(() => PAGES.purchases.newPO && PAGES.purchases.newPO(low.map(i => i.id)), 120); } });
  const ready = open.filter(j => j.status === 'ready'); if (ready.length) s.push({ t: `${ready.length} finished device${ready.length > 1 ? 's' : ''} waiting for pickup`, d: 'Call or message the customers — idle devices tie up shelf space and cash.', a: 'See ready jobs', fn: () => { LVS.jobs && (LVS.jobs.tab = 'ready'); go('jobs'); } });
  const due = DB.invoices.filter(i => !i.void && invBalance(i) > 0); if (due.length && isMgr()) s.push({ t: `${money(sum(due, invBalance))} still to collect`, d: `${due.length} invoice${due.length > 1 ? 's have' : ' has'} an unpaid balance.`, a: 'Open invoices', fn: () => { LVS.invoices && (LVS.invoices.tab = 'due'); go('invoices'); } });
  return s.slice(0, 3);
}
function checklist() {
  if (DB.onboarding.dismissed || !isMgr()) return '';
  const steps = [['Add your first customer', DB.customers.length > 0, 'customers'], ['Create a repair job', DB.jobs.length > 0, 'newjob'], ['Add stock items', DB.items.length > 0, 'inventory'], ['Ring up a POS sale', DB.sales.length > 0, 'sales'], ['Record an expense', DB.expenses.length > 0, 'expenses']];
  const done = steps.filter(s => s[1]).length; if (done === steps.length) return '';
  return `<section class="card checklist"><div class="cl-h"><div><b>Get started</b><span>${done} of ${steps.length} complete</span></div><button class="icon-btn" data-dismiss aria-label="Dismiss checklist">${ic('x', 15)}</button></div><div class="cl-bar"><i style="width:${done / steps.length * 100}%"></i></div><div class="cl-i">${steps.map(s => `<button class="cl ${s[1] ? 'done' : ''}" data-cl="${s[2]}"><i>${ic('check', 12)}</i>${s[0]}</button>`).join('')}</div></section>`;
}

// Rendering and interaction live in dashboard-view.js.
