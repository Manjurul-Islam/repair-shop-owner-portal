'use strict';
/* =====================================================================
   Benchly native app layer (Android / iOS via Capacitor)
   Active only when <html> has .is-app (set by the native build, or ?app=1
   for a browser preview). Adds Material-style chrome around the same
   portal pages: top app bar, bottom navigation, FAB, "More" sheet,
   full-screen detail pages, bottom-sheet dialogs and the hardware back key.
   ===================================================================== */
const APP = {
  on: document.documentElement.classList.contains('is-app'),
  cap: () => window.Capacitor && window.Capacitor.Plugins ? window.Capacitor.Plugins : {},
  native: () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()),
  TABS: [
    { k: 'dashboard', l: 'Home', i: 'grid' },
    { k: 'jobs', l: 'Jobs', i: 'wrench' },
    { k: 'sales', l: 'Sales', i: 'receipt' },
    { k: 'customers', l: 'Customers', i: 'user' }
  ],
  FAB: { dashboard: 1, jobs: 1 },
  TITLES: { dashboard: 'Home', sales: 'Sales', dayclose: 'Day Close' },
  label(n) { return this.TITLES[n.k] && n.k !== 'dashboard' ? this.TITLES[n.k] : n.l.replace(/\b\w/g, c => c.toUpperCase()); },

  tabs() { return this.TABS.filter(t => canSee(t.k)); },
  buzz(kind = 'Light') { try { const H = this.cap().Haptics; H && H.impact({ style: kind }); } catch (e) { } },

  /* ---------- chrome ---------- */
  mount() {
    const app = $('#app'); if (!app || $('.ab', app)) return;
    const main = $('.main', app);
    main.insertAdjacentHTML('afterbegin', `<header class="ab" id="ab">
        <button class="ab-ws" data-ws aria-label="Workspace menu"><span class="ab-mark" id="abMark"></span></button>
        <h1 class="ab-t" id="abT"></h1>
        <div class="ab-r">
          <button class="ab-i" data-search aria-label="Search">${ic('search', 20, 'noduo')}</button>
          <button class="ab-i ab-ai" data-ask aria-label="Ask AI about your shop">${ic('aiBeautify', 20, 'noduo')}</button>
          <button class="ab-i" data-bell aria-label="Notifications">${ic('bell', 20, 'noduo')}<b class="ab-dot" id="abDot" hidden></b></button>
        </div></header>`);
    app.insertAdjacentHTML('beforeend', `<nav class="bn" id="bn" aria-label="Main">${this.tabs().map(t => `<a class="bn-i" href="#/${t.k}" data-tab="${t.k}"><span class="bn-p">${ic(t.i, 22)}<b class="bn-b" data-tabbadge="${t.k}" hidden></b></span><span class="bn-l">${t.l}</span></a>`).join('')}
        <button class="bn-i" data-more aria-haspopup="dialog"><span class="bn-p">${ic('menu', 22, 'noduo')}</span><span class="bn-l">More</span></button></nav>
      <button class="fab" id="fab" data-newjob aria-label="New repair">${ic('plus', 22, 'noduo')}<span>New Repair</span></button>`);
    app.addEventListener('click', e => {
      const t = e.target;
      if (t.closest('[data-more]')) { e.preventDefault(); this.buzz(); return this.more(); }
      if (t.closest('.bn-i[data-tab]')) this.buzz();
    });
    /* Scroll: one read per frame, class writes only when the state flips */
    const sheet = $('#sheet'), ab = $('#ab'), fab = $('#fab'); let last = 0, ticking = false, lifted = false, mini = false;
    sheet.addEventListener('scroll', () => {
      if (ticking) return; ticking = true;
      requestAnimationFrame(() => { ticking = false; const y = sheet.scrollTop;
        const l = y > 4; if (l !== lifted) { lifted = l; ab.classList.toggle('lifted', l); }
        const m = y > last && y > 80 ? true : y < last ? false : mini; if (m !== mini) { mini = m; fab.classList.toggle('mini', m); } last = y; });
    }, { passive: true });
    this.resetFab = () => { mini = false; fab.classList.remove('mini'); };
    this.ripples(app);
  },
  update(seg) {
    if (!$('#ab')) return;
    const n = NAV.find(x => x.k === seg); $('#abT').textContent = this.TITLES[seg] || (n ? this.label(n) : '');
    $('#abMark').textContent = (DB.settings.shop.trim()[0] || 'B').toUpperCase();
    const inTabs = this.tabs().some(t => t.k === seg);
    $$('.bn-i[data-tab]').forEach(a => { const on = a.dataset.tab === seg; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
    const more = $('[data-more]'); more && more.classList.toggle('on', !inTabs);
    const fab = $('#fab'); fab.hidden = !this.FAB[seg]; this.resetFab && this.resetFab();
    $('#app').classList.toggle('has-fab', !!this.FAB[seg]); document.documentElement.classList.toggle('app-fab', !!this.FAB[seg]);
  },
  badges() {
    if (!$('#bn')) return; const c = navCounts();
    $$('[data-tabbadge]').forEach(b => { const v = c[b.dataset.tabbadge]; b.hidden = !v; b.textContent = v > 99 ? '99+' : (v || ''); });
    const n = Shell.unread().length, d = $('#abDot'); d.hidden = !n;
    const mo = $('[data-more] .bn-p'); if (mo) { const extra = ['inventory', 'invoices', 'warranty'].reduce((s, k) => s + (canSee(k) ? (c[k] || 0) : 0), 0); let b = $('.bn-b', mo); if (!b) { mo.insertAdjacentHTML('beforeend', '<b class="bn-b dot"></b>'); b = $('.bn-b', mo); } b.hidden = !extra; }
  },

  /* ---------- More sheet ---------- */
  more() {
    const c = navCounts(), inTabs = new Set(this.tabs().map(t => t.k));
    const groups = NAV_GROUPS.map(([g, keys]) => [g || 'General', NAV.filter(n => keys.includes(n.k) && canSee(n.k) && !inTabs.has(n.k))]).filter(([, l]) => l.length);
    const cur = Shell.cur;
    const body = `<div class="ms">
      <button class="ms-me" data-ms-user>${avatar(USER.name, 44)}<span><b>${esc(USER.name)}</b><small>${esc(ROLES[USER.role].l)} · ${esc(DB.settings.shop)}</small></span>${ic('right', 18, 'noduo')}</button>
      ${groups.map(([g, l]) => `<section class="ms-g"><h4>${esc(g)}</h4><div class="ms-grid">${l.map(n => `<a class="ms-t ${cur === n.k ? 'on' : ''}" href="#/${n.k}" data-ms-go><span class="ms-ic">${ic(n.i, 22)}${c[n.k] ? `<b>${c[n.k] > 99 ? '99+' : c[n.k]}</b>` : ''}</span><span class="ms-l">${esc(this.label(n))}</span></a>`).join('')}</div></section>`).join('')}
      <button class="ms-out" data-ms-out>${ic('logout', 20, 'noduo')}<span>Sign Out</span></button></div>`;
    const h = modal({ title: 'More', body, cls: 'app-more', size: 'md' });
    h.el.addEventListener('click', e => {
      if (e.target.closest('[data-ms-go]')) { this.buzz(); h.close(); }
      if (e.target.closest('[data-ms-user]')) { h.close(); go('settings'); }
      if (e.target.closest('[data-ms-out]')) { h.close(); logout('Signed out'); }
    });
  },

  /* ---------- touch ripple ---------- */
  ripples(root) {
    root.addEventListener('pointerdown', e => {
      const el = e.target.closest('.bn-i,.ab-i,.ab-ws,.fab,.ms-t,.ms-me,.ms-out'); if (!el) return;
      const r = el.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2;
      const w = document.createElement('i'); w.className = 'rpl'; w.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
      const host = el.classList.contains('bn-i') ? el.querySelector('.bn-p') : el; host.appendChild(w); setTimeout(() => w.remove(), 520);
    });
    document.addEventListener('pointerdown', e => {
      const el = e.target.closest('.ms-t,.ms-me,.ms-out'); if (!el || root.contains(el)) return;
      const r = el.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2;
      const w = document.createElement('i'); w.className = 'rpl'; w.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
      el.appendChild(w); setTimeout(() => w.remove(), 520);
    });
  },

  /* ---------- hardware back ---------- */
  back() {
    if (typeof MENU !== 'undefined' && MENU) return closeMenu();
    const pal = $('.palette'); if (pal) { const x = pal.closest('.overlay,.pal-wrap') || pal; const esc2 = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }); document.dispatchEvent(esc2); if (document.body.contains(pal)) x.remove(); return; }
    if (typeof STACK !== 'undefined' && STACK.length) return STACK[STACK.length - 1].close();
    if ($('#app') && $('#app').classList.contains('nav-open')) return $('#app').classList.remove('nav-open');
    const seg = (location.hash.replace(/^#\/?/, '').split('/')[0]) || 'dashboard';
    if (!USER) { if (seg !== 'login') return go('login'); return this.exit(); }
    if (seg !== 'dashboard') return go('dashboard');
    this.exit();
  },
  exit() { const A = this.cap().App; if (A && A.minimizeApp) A.minimizeApp(); },

  /* ---------- native setup ---------- */
  native_init() {
    const P = this.cap();
    try { P.StatusBar && P.StatusBar.setStyle({ style: 'LIGHT' }); P.StatusBar && P.StatusBar.setBackgroundColor && P.StatusBar.setBackgroundColor({ color: '#FFFFFF' }); } catch (e) { }
    try { P.App && P.App.addListener('backButton', () => this.back()); } catch (e) { }
    try { P.Keyboard && P.Keyboard.addListener('keyboardWillShow', () => document.documentElement.classList.add('kb')); P.Keyboard && P.Keyboard.addListener('keyboardWillHide', () => document.documentElement.classList.remove('kb')); } catch (e) { }
    setTimeout(() => { try { P.SplashScreen && P.SplashScreen.hide({ fadeOutDuration: 250 }); } catch (e) { } }, 350);
  },

  init() {
    if (!this.on) return;
    /* Hook the shell without forking it */
    const ensure = Shell.ensure.bind(Shell), open = Shell.open.bind(Shell), chrome = Shell.chrome.bind(Shell);
    Shell.ensure = () => { ensure(); this.mount(); };
    Shell.open = (seg, arg) => { open(seg, arg); this.update(seg); };
    Shell.chrome = () => { chrome(); this.badges(); };
    /* AI calls go to the hosted API from inside the app */
    window.API_BASE = 'https://repair-shop-owner-portal.vercel.app/';
    if (this.native()) this.native_init();
    else document.addEventListener('keydown', e => { if (e.key === 'Backspace' && e.altKey) this.back(); });
  }
};
APP.init();
