'use strict';
const PAGES = {};
const NAV_GROUPS = [['', ['dashboard']], ['Operations', ['jobs', 'customers', 'warranty', 'reviews']], ['Stock', ['inventory', 'purchases', 'suppliers']], ['Money', ['sales', 'invoices', 'expenses', 'dayclose']], ['Workspace', ['staff', 'settings']]];
const go = p => { location.hash = '#/' + p; };
const quietHash = p => history.replaceState(null, '', '#/' + p);
const pageHeader = (title, sub, actions = '') => `<div class="ph"><div><h1>${title}</h1></div><div class="ph-a">${actions}</div></div>`;
function changed() { save(); Shell.chrome(); const p = PAGES[Shell.cur]; p && p.refresh && p.refresh(); DRAWER && DRAWER.refresh(); }

const Shell = {
  mounted: false, cur: null,
  teardown() { this.mounted = false; this.cur = null; },
  ensure() {
    if (this.mounted && $('#app')) return; this.mounted = true; this.cur = null;
    const collapsed = LS.get('qf:collapsed', false);
    $('#root').className = ''; $('#root').innerHTML = `<div class="app ${collapsed ? 'collapsed' : ''}" id="app">
      <aside class="sb" aria-label="Main navigation">
        <div class="sb-top"><button class="ws" data-ws aria-label="Workspace menu"><span class="ws-mark" id="wsMark"></span><span class="ws-n" id="wsName"></span><span class="ws-c">${ic('down', 14)}</span></button><button class="icon-btn sb-x" data-scrim aria-label="Close menu">${ic('panel', 18)}</button><button class="icon-btn collapse-b" data-collapse aria-label="Collapse sidebar">${ic('panel')}</button></div>
        <nav class="nav" aria-label="Primary">${NAV_GROUPS.map(([g, keys]) => { const items = NAV.filter(n => keys.includes(n.k) && canSee(n.k)); return items.length ? `<div class="nav-g">${g ? `<span class="nav-h">${g}</span>` : ''}${items.map(n => `<a class="nav-i" href="#/${n.k}" data-nav="${n.k}" title="${n.l}">${ic(n.i, 18)}<span class="nav-l">${n.l}</span><span class="nav-b" data-badge="${n.k}"></span></a>`).join('')}</div>` : ''; }).join('')}</nav>
        <div class="sb-foot"><button class="usercard" data-user aria-label="Account menu"><span id="ucAv"></span><span class="uc-t"><b id="ucN"></b><small id="ucR"></small></span><span class="uc-m">${ic('more', 16)}</span></button></div>
      </aside>
      <div class="nav-scrim" data-scrim></div>
      <div class="main">
        <header class="tb"><button class="icon-btn mob-menu" data-menu aria-label="Open menu">${ic('panel', 18)}</button>
          <button class="cmdk" data-search aria-label="Search repairs, customers, parts">${ic('search', 15)}<span class="cmdk-l">Search repairs, customers, parts…</span><span class="cmdk-s" aria-hidden="true">Search</span><kbd>⌘K</kbd></button>
          <div class="tb-r"><button class="tb-ask" data-ask aria-label="Ask AI about your shop" title="Ask about your shop (answers from your records)"><svg class="ic tb-ask-ic" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><defs><linearGradient id="aiG" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse"><stop stop-color="#275FCE"/><stop offset="1" stop-color="#8B5CF6"/></linearGradient></defs><g class="tb-ask-fill">${ICONS.aiBeautify}</g></svg><span>Ask AI</span></button><span class="tb-sep" aria-hidden="true"></span><button class="icon-btn bell" data-bell aria-label="Notifications">${ic('bell', 18)}<b class="dot" id="bellDot" hidden></b></button><button class="btn primary tb-new" data-newjob>${ic('plus', 18)}<span>New Repair</span></button></div></header>
        <main class="sheet" id="sheet"><div id="view" class="view"></div></main>
      </div></div>`;
    $('#app').addEventListener('click', e => {
      const t = e.target; let b;
      if (t.closest('[data-collapse]')) { const a = $('#app'); a.classList.toggle('collapsed'); LS.set('qf:collapsed', a.classList.contains('collapsed'));  Shell.collapseLabel(); }
      else if (t.closest('[data-ask]')) aiAsk();
      else if (t.closest('[data-menu]')) $('#app').classList.add('nav-open');
      else if (t.closest('[data-scrim]') || t.closest('.nav-i')) $('#app').classList.remove('nav-open');
      if (t.closest('[data-newjob]')) openNewJob();
      if (t.closest('[data-search]')) openPalette();
      if ((b = t.closest('[data-ws]'))) Shell.wsMenu(b);
      if ((b = t.closest('[data-user]'))) Shell.userMenu(b);
      if ((b = t.closest('[data-bell]'))) Shell.notifs(b);
    });
    this.chrome();
  },
  collapseLabel() { const b = $('[data-collapse]'), a = $('#app'); if (!b || !a) return; const c = a.classList.contains('collapsed'), l = c ? 'Expand sidebar' : 'Collapse sidebar'; b.setAttribute('aria-label', l); b.title = l; b.setAttribute('aria-expanded', String(!c)); },
  chrome() {
  this.collapseLabel && this.collapseLabel();
    if (!$('#app')) return; $('#wsName').textContent = DB.settings.shop; $('#wsMark').textContent = (DB.settings.shop.trim()[0] || 'B').toUpperCase(); $('#ucAv').innerHTML = avatar(USER.name, 32); $('#ucN').textContent = USER.name; $('#ucR').textContent = ROLES[USER.role].l;
    const c = navCounts(); $$('[data-badge]').forEach(b => { const n = c[b.dataset.badge]; b.textContent = n || ''; b.classList.toggle('warn', b.dataset.badge === 'inventory' || b.dataset.badge === 'invoices'); });
    const n = this.unread().length; const d = $('#bellDot'); d.hidden = !n; d.textContent = n > 9 ? '9+' : n;
  },
  unread() { return attentionItems().filter(a => !DB.notifRead.includes(a.id)); },
  open(seg, arg) {
    const page = PAGES[seg]; let view = $('#view');
    $$('[data-nav]').forEach(a => { const on = a.dataset.nav === seg; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
    document.title = `${NAV.find(n => n.k === seg).l} · ${DB.settings.shop}`; $('#app').dataset.route = seg;
    if (this.cur === seg && page.onArg) { page.onArg(arg); return; }
    if (this.cur && PAGES[this.cur].unmount) PAGES[this.cur].unmount();
    this.cur = seg; DRAWER && DRAWER.close(true); const nv = document.createElement('div'); nv.id = 'view'; nv.className = 'view'; view.replaceWith(nv); view = nv; view.innerHTML = page.render(arg); $('#sheet').scrollTop = 0;
    page.mount(view, arg); requestAnimationFrame(() => view.classList.add('in')); this.chrome();
  },
  wsMenu(a) {
    menu(a, [{ head: `${esc(DB.settings.shop)}` }, ...DB.settings.branches.map(b => ({ l: esc(b), i: 'mapPin', fn: () => { } })), '-', ...(canSee('settings') ? [{ l: 'Workspace settings', i: 'sliders', fn: () => go('settings') }] : []), { l: 'Sign out', i: 'logout', fn: () => logout('Signed out') }], { align: 'left', width: 220 });
  },
  userMenu(a) {
    menu(a, [{ head: `${esc(USER.name)}<br><span class="mh-s">${esc(USER.email)}</span>` }, { l: 'Profile & password', i: 'user', fn: () => { go('settings'); setTimeout(() => PAGES.settings.tab && PAGES.settings.tab('account'), 60); } }, { l: 'Search', i: 'search', hint: '⌘K', fn: openPalette }, '-', { l: 'Sign out', i: 'logout', danger: true, fn: () => logout('Signed out') }], { align: 'left', width: 230 });
  },
  notifs(a) {
    const list = attentionItems(); closeMenu();
    const m = document.createElement('div'); m.className = 'menu notif'; const render = () => {
      const un = list.filter(x => !DB.notifRead.includes(x.id)).length;
      m.innerHTML = `<div class="notif-h"><b>Notifications</b>${un ? `<button class="lnk" data-all>Mark all read</button>` : ''}</div>${list.length ? list.map(x => `<button class="notif-i ${DB.notifRead.includes(x.id) ? '' : 'un'}" data-id="${esc(x.id)}"><span class="ni ${x.tone}">${ic(x.icon, 15)}</span><span class="nt"><b>${esc(x.t)}</b><small>${esc(x.s)}</small></span></button>`).join('') : emptyState('check', 'All clear', 'Nothing needs your attention.')}`;
    }; render(); document.body.appendChild(m);
    const r = a.getBoundingClientRect(); m.style.left = clamp(r.right - 340, 8, innerWidth - 348) + 'px'; m.style.top = r.bottom + 8 + 'px'; requestAnimationFrame(() => m.classList.add('in')); MENU = m;
    m.addEventListener('click', e => {
      if (e.target.closest('[data-all]')) { list.forEach(x => !DB.notifRead.includes(x.id) && DB.notifRead.push(x.id)); save(); render(); Shell.chrome(); return; }
      const b = e.target.closest('[data-id]'); if (b) { const x = list.find(y => y.id === b.dataset.id); if (!DB.notifRead.includes(x.id)) DB.notifRead.push(x.id); save(); closeMenu(); Shell.chrome(); go(x.href); }
    });
  }
};

/* ---------- command palette ---------- */
function openPalette() {
  if ($('.palette')) return;
  const wrap = document.createElement('div'); wrap.className = 'overlay top';
  wrap.innerHTML = `<div class="palette" role="dialog" aria-label="Search"><div class="pal-in">${ic('search', 17)}<input type="text" placeholder="Search or type a command…" aria-label="Search" autocomplete="off"><kbd>esc</kbd></div><div class="pal-list"></div></div>`;
  $('#layer').appendChild(wrap); const h = { el: wrap, closed: false, close() { if (h.closed) return; h.closed = true; STACK.splice(STACK.indexOf(h), 1); wrap.classList.remove('in'); setTimeout(() => wrap.remove(), 160); } };
  STACK.push(h); requestAnimationFrame(() => wrap.classList.add('in'));
  const input = $('input', wrap), list = $('.pal-list', wrap); let items = [], sel = 0;
  const acts = [...(isMgr() && AI.enabled('ask') ? [['Ask about your shop', 'aiBeautify', () => aiAsk()]] : []), ['New repair job', 'plus', () => openNewJob()], ['Add customer', 'user', () => openCustomerForm()], ['New sale (POS)', 'receipt', () => go('sales')], ['Add expense', 'wallet', () => openExpenseForm()], ['Add inventory item', 'package', () => openItemForm()]].filter(a => !(a[0] === 'Add expense' && !canSee('expenses')) && !(a[0] === 'New sale (POS)' && !canSee('sales')));
  const build = q => {
    q = q.trim().toLowerCase(); const out = []; const m = (...s) => !q || s.join(' ').toLowerCase().includes(q);
    const sec = (t, arr) => arr.length && out.push({ sec: t }, ...arr);
    if (q && isMgr() && AI.enabled('ask') && (/\?$/.test(q) || /^(how|what|which|who|when|why|show|list)\b/.test(q))) out.push({ sec: 'Ask' }, { l: `Ask: ${input.value.trim()}`, s: 'Answer from your records', i: 'aiBeautify', fn: () => aiAsk(input.value.trim()) });
    sec('Quick actions', acts.filter(a => m(a[0])).map(a => ({ l: a[0], i: a[1], fn: a[2] })));
    sec('Pages', NAV.filter(n => canSee(n.k) && m(n.l)).map(n => ({ l: n.l, i: n.i, fn: () => go(n.k) })));
    if (q) {
      sec('Jobs', DB.jobs.filter(j => m(j.code, j.brand, j.model, j.imei, j.issue, custName(j.custId))).slice(0, 5).map(j => ({ l: `${j.code} · ${j.brand} ${j.model}`, s: `${custName(j.custId)} · ${JOB_ST[j.status].l}`, i: 'wrench', fn: () => go('jobs/' + j.code) })));
      sec('Customers', DB.customers.filter(c => m(c.name, c.phone, c.email)).slice(0, 5).map(c => ({ l: c.name, s: c.phone, i: 'user', fn: () => go('customers/' + c.id) })));
      if (canSee('inventory')) sec('Inventory', DB.items.filter(i => m(i.name, i.sku)).slice(0, 5).map(i => ({ l: i.name, s: `${i.sku} · ${i.stock} in stock`, i: 'package', fn: () => go('inventory/' + i.id) })));
      if (canSee('invoices')) sec('Invoices', DB.invoices.filter(i => m(i.code, custName(i.custId))).slice(0, 5).map(i => ({ l: i.code, s: `${custName(i.custId)} · ${money(i.amount)}`, i: 'file', fn: () => go('invoices/' + i.code) })));
    }
    items = out.filter(x => !x.sec); sel = 0;
    list.innerHTML = out.length ? out.map(x => x.sec ? `<div class="pal-sec">${x.sec}</div>` : `<button class="pal-i" data-n="${items.indexOf(x)}">${ic(x.i, 16)}<span><b>${esc(x.l)}</b>${x.s ? `<small>${esc(x.s)}</small>` : ''}</span><em>${ic('arrow', 13)}</em></button>`).join('') : emptyState('search', 'No results', 'Try a job code, customer name, phone or part.');
    mark();
  };
  const mark = () => { $$('.pal-i', list).forEach(b => b.classList.toggle('sel', +b.dataset.n === sel)); const s = $('.pal-i.sel', list); s && s.scrollIntoView({ block: 'nearest' }); };
  const run = n => { const it = items[n]; if (!it) return; h.close(); it.fn(); };
  input.addEventListener('input', () => build(input.value));
  input.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { sel = Math.min(items.length - 1, sel + 1); mark(); e.preventDefault(); } else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); mark(); e.preventDefault(); } else if (e.key === 'Enter') run(sel); });
  list.addEventListener('click', e => { const b = e.target.closest('.pal-i'); b && run(+b.dataset.n); });
  list.addEventListener('mousemove', e => { const b = e.target.closest('.pal-i'); if (b && +b.dataset.n !== sel) { sel = +b.dataset.n; mark(); } });
  wrap.addEventListener('mousedown', e => { if (e.target === wrap) h.close(); });
  build(''); input.focus();
}
document.addEventListener('keydown', e => {
  if (!USER || !$('#app')) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); }
  else if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); openPalette(); }
});

/* Title Case for every title: page, card, section, modal, drawer, nav and tab labels */
const PT_SEL = '.view h1, .view h2, .view h3, .view h4, .card-h b, .section-heading h2, .modal-h h2, .modal-h h3, .drawer-t h2, .drawer-t h3, .dsec-h, .fsec, .nav-i .nav-l, .nav-i > span:not(.nav-b):not(.cnt), .set-nav button, .seg button, .tabs .tab, .tab, .auth-box h1, .auth-box h2, .ph-a .btn, .pal-sec, .btn, .lnk, .att-c, [role=tab], .queue-tabs button, .lv-tabs button, .modal-f .btn, .drawer-f .btn';
const ptWord = w => { const i = w.search(/[A-Za-z]/); if (i < 0) return w; const c = w[i]; if (c !== c.toLowerCase() || /[A-Z]/.test(w.slice(i + 1))) return w; return w.slice(0, i) + c.toUpperCase() + w.slice(i + 1); };
function ptCaseAll() { document.querySelectorAll(PT_SEL).forEach(el => { const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement.closest('.cnt,.cnt-b,.pill,kbd,small,.muted,.mono,input,textarea,select') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT }); let n; while ((n = tw.nextNode())) { const t = n.nodeValue.replace(/\S+/g, ptWord); if (t !== n.nodeValue) n.nodeValue = t; } }); }
let __ptRaf = 0; new MutationObserver(() => { cancelAnimationFrame(__ptRaf); __ptRaf = requestAnimationFrame(ptCaseAll); }).observe(document.documentElement, { subtree: true, childList: true, characterData: true });
document.addEventListener('DOMContentLoaded', ptCaseAll);

(() => { if (typeof INV_CSS === 'undefined' || document.getElementById('iv-style')) return; const st = document.createElement('style'); st.id = 'iv-style'; st.textContent = INV_CSS; document.head.appendChild(st); })();
