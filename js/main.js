'use strict';
const PUBLIC = ['login', 'signup', 'forgot', 'reset'];
function route() {
  if (!USER) { const u = getSessionUser(); if (u) loadWorkspace(u); }
  const raw = location.hash.replace(/^#\/?/, ''); const parts = raw.split('/'); const seg = parts[0] || ''; const arg = decodeURIComponent(parts.slice(1).join('/') || '');
  closeMenu();
  if (!USER) { Shell.teardown(); if (!PUBLIC.includes(seg)) { history.replaceState(null, '', '#/login'); return authView('login'); } if (seg === 'reset' && !LS.get('qf:reset', null)) { history.replaceState(null, '', '#/forgot'); return authView('forgot'); } return authView(seg); }
  if (PUBLIC.includes(seg)) { history.replaceState(null, '', '#/dashboard'); return route(); }
  if (seg === 'onboarding') { Shell.teardown(); return onboardingView(); }
  if (!seg || !PAGES[seg]) { history.replaceState(null, '', '#/dashboard'); return route(); }
  Shell.ensure();
  if (!canSee(seg)) { Shell.cur = null; $$('[data-nav]').forEach(a => a.classList.remove('on')); $('#view').innerHTML = `<div class="noacc">${emptyState('lock', 'No access', `Your role (${ROLES[USER.role].l}) can’t open this section. Ask the shop owner if you need it.`, '<a class="btn primary sm" href="#/dashboard">Back to dashboard</a>')}</div>`; return; }
  Shell.open(seg, arg);
}
window.addEventListener('hashchange', route);
window.addEventListener('beforeunload', saveNow);
window.addEventListener('storage', e => { if (e.key === SESS && !e.newValue && USER && localStorage.getItem(SESS) === null && !sessionStorage.getItem(SESS)) { USER = null; DB = null; route(); } });
/* Live sync: bookings made on the public website land in this workspace */
window.addEventListener('storage', e => {
  if (!USER || !DB || e.key !== 'qf:ws:' + DB.id || !e.newValue) return;
  let next; try { next = JSON.parse(e.newValue); } catch (x) { return; }
  const known = new Set(DB.jobs.map(j => j.id)); const fresh = next.jobs.filter(j => !known.has(j.id) && j.online);
  const was = Object.fromEntries(DB.jobs.map(j => [j.id, j.status])); const fbKnown = new Set((DB.feedback || []).map(f => f.id));
  const answered = next.jobs.filter(j => was[j.id] === 'quote' && j.status !== 'quote' && j.quote && j.quote.via === 'website');
  const moved = next.jobs.filter(j => j.online && was[j.id] && was[j.id] !== j.status && j.status === 'cancelled' && !answered.includes(j));
  const reviews = (next.feedback || []).filter(f => !fbKnown.has(f.id));
  DB = next; ensureShopConfig(DB); const cur = Shell.cur; Shell.cur = null; if (cur) Shell.open(cur); DRAWER && DRAWER.refresh();
  fresh.forEach(j => toast(`New online booking <b>${esc(j.code)}</b> — ${esc(j.brand)} ${esc(j.model)}`));
  answered.forEach(j => toast(`<b>${esc(j.code)}</b> — customer ${j.quote.state === 'approved' ? 'approved' : 'declined'} the ${money(j.quote.amount)} quote online`, { tone: j.quote.state === 'approved' ? undefined : 'err' }));
  moved.forEach(j => toast(`<b>${esc(j.code)}</b> was cancelled by the customer online`, { tone: 'err' }));
  reviews.forEach(f => toast(`New ${f.rating}★ review on <b>${esc(f.code)}</b>`));
});
window.addEventListener('error', e => console.error('[Benchly]', e.message, e.filename, e.lineno));
window.addEventListener('unhandledrejection', e => console.error('[Benchly] rejection', e.reason));
(async function boot() {
  await ensureDemo();
  const b = $('#boot'); route(); requestAnimationFrame(() => { b.classList.add('out'); setTimeout(() => b.remove(), 300); });
})();
