'use strict';
/* =============== INVOICE DOC =============== */
function invoiceHtml(inv, forPrint = true) {
  const S = DB.settings, c = custOf(inv.custId), paid = invPaid(inv), bal = invBalance(inv), pays = DB.payments.filter(p => p.invoiceId === inv.id).sort((a, b) => a.ts - b.ts);
  const j = inv.jobId && jobOf(inv.jobId), sub = sum(inv.lines, l => l.qty * l.price), st = inv.void ? 'void' : invStatus(inv) === 'paid' ? 'paid' : bal > 0 && inv.due < todayS() ? 'overdue' : 'due';
  const stL = { void: 'Void', paid: 'Paid in full', overdue: 'Overdue', due: 'Balance due' }[st];
  const big = st === 'paid' || st === 'void' ? inv.amount : bal, bigL = st === 'paid' ? 'Amount paid' : st === 'void' ? 'Voided amount' : 'Amount due';
  return `<div class="iv iv-${st}">
  <header class="iv-band"><div class="iv-brand"><span class="iv-mark">${esc((S.shop || 'S').trim()[0].toUpperCase())}</span><div><b>${esc(S.shop)}</b><small>${esc(S.address)}</small><small>${esc(S.phone)}${S.email ? ' · ' + esc(S.email) : ''}</small></div></div>
    <div class="iv-ttl"><small>Invoice</small><h2>${esc(inv.code)}</h2><span class="iv-st">${stL}</span></div></header>
  <section class="iv-hero"><div class="iv-big"><small>${bigL}</small><b>${money(big)}</b>${st === 'due' || st === 'overdue' ? `<span>${st === 'overdue' ? 'Was due' : 'Due'} ${fmtDate(inv.due || inv.date)}</span>` : `<span>Issued ${fmtDate(inv.date)}</span>`}</div>
    <dl class="iv-facts"><div><dt>Billed to</dt><dd><b>${esc(c ? c.name : 'Walk-in customer')}</b>${c && c.phone ? `<span>${esc(c.phone)}</span>` : ''}</dd></div>
      ${j ? `<div><dt>Device</dt><dd><b>${esc(j.brand)} ${esc(j.model)}</b><span>Job ${esc(j.code)}</span></dd></div>` : `<div><dt>Sale</dt><dd><b>Counter sale</b><span>${inv.lines.length} item${inv.lines.length === 1 ? '' : 's'}</span></dd></div>`}
      <div><dt>Issued</dt><dd><b>${fmtDate(inv.date)}</b>${inv.due && inv.due !== inv.date ? `<span>Due ${fmtDate(inv.due)}</span>` : ''}</dd></div></dl></section>
  ${j && j.issue ? `<p class="iv-note"><b>Reported issue</b>${esc(j.issue)}</p>` : ''}
  <table class="iv-t"><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">Amount</th></tr></thead><tbody>${inv.lines.map((l, n) => `<tr><td><span class="iv-n">${String(n + 1).padStart(2, '0')}</span>${esc(l.desc)}</td><td class="r">${l.qty}</td><td class="r">${money(l.price)}</td><td class="r">${money(l.qty * l.price)}</td></tr>`).join('')}</tbody></table>
  <div class="iv-sum"><div class="iv-pay">${pays.length ? `<dt>Payments received</dt>${pays.map(p => `<span><i></i>${fmtShort(p.date)} · ${esc(p.method)}<b>${money(p.amount)}</b></span>`).join('')}` : `<dt>Payments received</dt><span class="muted">None yet</span>`}</div>
    <div class="iv-tot"><div><span>Subtotal</span><span>${money(sub)}</span></div>${inv.discount ? `<div><span>Discount</span><span>−${money(inv.discount)}</span></div>` : ''}<div><span>Paid</span><span>${money(paid)}</span></div><div class="g"><span>${st === 'paid' ? 'Total' : 'Balance due'}</span><span>${money(st === 'paid' || inv.void ? inv.amount : bal)}</span></div></div></div>
  <footer class="iv-foot"><b>${esc(S.footer || 'Thank you for your business.')}</b><span>${esc(S.shop)} · ${esc(inv.code)}</span></footer></div>`;
}
function openInvoice(id) {
  const i = invOf(id) || DB.invoices.find(x => x.code === id); if (!i) return;
  if (canSee('invoices')) go('invoices/' + i.code); else openInvoiceDrawer(i.code, true);
}
function shareText(inv) { const c = custOf(inv.custId); return `${DB.settings.shop}: invoice ${inv.code} dated ${fmtDate(inv.date)}: total ${money(inv.amount)}, paid ${money(invPaid(inv))}, balance ${money(invBalance(inv))}. Thank you!`; }
async function openVoidInvoice(inv) {
  const paid = invPaid(inv);
  if (await confirmDialog({ title: `Void ${inv.code}?`, msg: `This cancels the invoice${inv.type === 'sale' ? ' and returns sold items to stock' : ''}. ${paid > 0 ? `A refund of <b>${money(paid)}</b> will be recorded.` : ''}`, confirm: 'Void invoice', danger: true })) { voidInvoice(inv, true); changed(); toast(`${inv.code} voided`); }
}
function openInvoiceDrawer(code, standalone) {
  const i0 = DB.invoices.find(i => i.code === code); if (!i0) { toast('Invoice not found', { tone: 'err' }); !standalone && quietHash('invoices'); return; }
  const I = () => invOf(i0.id);
  const h = drawer({
    width: 560, onClose: () => !standalone && quietHash('invoices'), title: () => I().code, sub: () => `${invPill(I())} <span class="muted">${I().type === 'job' ? 'Repair invoice' : 'POS sale'}</span>`,
    render: () => { const i = I(), t = invPaid(i); return `<div class="tiles"><div><small>Total</small><b>${money(i.amount)}</b></div><div><small>Paid</small><b>${money(t)}</b></div><div class="${invBalance(i) > 0 ? 'warn' : ''}"><small>Balance</small><b>${money(invBalance(i))}</b></div><div><small>${invBalance(i) > 0 && i.due < todayS() ? 'Overdue since' : 'Date'}</small><b>${fmtShort(invBalance(i) > 0 && i.due < todayS() ? i.due : i.date)}</b></div></div><div class="doc iv-doc">${invoiceHtml(i)}</div>${i.type === 'job' && i.jobId && jobOf(i.jobId) ? `<a class="btn sm" href="#/jobs/${jobOf(i.jobId).code}">${ic('wrench', 13)}Open job ${jobOf(i.jobId).code}</a>` : ''}`; },
    actions: () => { const i = I(), a = [{ label: 'Print', icon: 'printer', fn: () => printDoc(invoiceHtml(I()), 'Invoice ' + I().code) }]; if (!i.void) { const c = custOf(i.custId); a.push({ label: 'Share', icon: 'zap', fn: (hh, b) => menu(b, [...(c && c.phone ? [{ l: 'WhatsApp', i: 'phone', fn: () => window.open(waLink(c.phone, shareText(I())), '_blank') }] : []), ...(c && c.email ? [{ l: 'Email', i: 'mail', fn: () => location.href = `mailto:${c.email}?subject=${encodeURIComponent('Invoice ' + I().code)}&body=${encodeURIComponent(shareText(I()))}` }] : []), { l: 'Copy summary', i: 'copy', fn: () => { navigator.clipboard && navigator.clipboard.writeText(shareText(I())); toast('Summary copied'); } }], { align: 'left' }) }); if (isMgr()) a.push({ label: 'Void', kind: 'ghost danger-t', fn: () => openVoidInvoice(I()) }); if (invBalance(i) > 0) a.push({ label: 'Record payment', kind: 'primary', icon: 'plus', fn: () => openRecordPayment({ invoice: I() }) }); } return a; }
  });
  h.el.addEventListener('click', e => { if (e.target.closest('a.btn')) h.close(true); });
}
PAGES.invoices = {
  cfg() {
    return {
      id: 'invoices', csvName: 'invoices', searchPh: 'Search invoices…', sort: 'date', dir: 'desc', rows: () => DB.invoices, search: i => `${i.code} ${custName(i.custId)} ${i.type === 'job' ? 'repair' : 'pos sale'}`,
      tabs: [{ k: 'all', l: 'All' }, { k: 'due', l: 'Balance due', fn: i => !i.void && invBalance(i) > 0 }, { k: 'overdue', l: 'Overdue', fn: i => !i.void && invBalance(i) > 0 && i.due < todayS() }, { k: 'paid', l: 'Paid', fn: i => invStatus(i) === 'paid' }, { k: 'void', l: 'Void', fn: i => i.void }],
      filters: [{ k: 'type', l: 'All types', opts: () => [['job', 'Repair'], ['sale', 'POS sale']], fn: (i, v) => i.type === v }],
      cols: [
        { k: 'code', label: 'Invoice', sort: i => i.code, render: i => `<span class="mono">${i.code}</span>` }, { k: 'cust', label: 'Customer', sort: i => custName(i.custId).toLowerCase(), render: i => `<div class="ident">${avatar(custName(i.custId), 28)}<div><b>${esc(custName(i.custId))}</b><small>${i.type === 'job' ? 'Repair · ' + ((jobOf(i.jobId) || {}).code || '') : 'POS sale'}</small></div></div>`, csv: i => custName(i.custId) },
        { k: 'date', label: 'Date', sort: i => i.date, render: i => fmtDate(i.date), csv: i => i.date }, { k: 'due', label: 'Due', hide: 'md', sort: i => i.due, render: i => `<span class="${!i.void && invBalance(i) > 0 && i.due < todayS() ? 'bad-t' : ''}">${fmtShort(i.due)}</span>`, csv: i => i.due },
        { k: 'amount', label: 'Amount', align: 'right', sort: i => i.amount, render: i => money(i.amount), csv: i => i.amount }, { k: 'paid', label: 'Paid', align: 'right', hide: 'md', sort: invPaid, render: i => money(invPaid(i)), csv: invPaid },
        { k: 'bal', label: 'Balance', align: 'right', sort: invBalance, render: i => invBalance(i) > 0 ? `<b class="bad-t">${money(invBalance(i))}</b>` : '<span class="muted">—</span>', csv: invBalance }, { k: 'status', label: 'Status', sort: i => invStatus(i), render: invPill, csv: i => invStatus(i) }
      ],
      onRow: id => go('invoices/' + invOf(id).code),
      menu: i => [{ l: 'View', i: 'eye', fn: () => go('invoices/' + i.code) }, { l: 'Print', i: 'printer', fn: () => printDoc(invoiceHtml(i), 'Invoice ' + i.code) }, ...(!i.void && invBalance(i) > 0 ? [{ l: 'Record payment', i: 'plus', fn: () => openRecordPayment({ invoice: i }) }] : []), ...(!i.void && isMgr() ? ['-', { l: 'Void invoice', i: 'x', danger: true, fn: () => openVoidInvoice(i) }] : [])],
      emptyIcon: 'file', emptyTitle: 'No invoices yet', emptyMsg: 'Invoices are created when a repair is delivered or a POS sale is completed.'
    };
  },
  kpis() { const act = DB.invoices.filter(i => !i.void), m = todayS().slice(0, 7); const od = act.filter(i => invBalance(i) > 0 && i.due < todayS()); return `<div class="kpis k4"><div class="kpi"><div class="kpi-l">Outstanding</div><div class="kpi-v ${sum(act, invBalance) > 0 ? 'warn-t' : ''}">${moneyW(sum(act, invBalance))}</div></div><div class="kpi"><div class="kpi-l">Invoiced this month</div><div class="kpi-v">${moneyW(sum(act.filter(i => i.date.startsWith(m)), i => i.amount))}</div></div><div class="kpi"><div class="kpi-l">Collected this month</div><div class="kpi-v">${moneyW(sum(DB.payments.filter(p => p.date.startsWith(m)), p => p.amount))}</div></div></div>`; },
  render() { return `${pageHeader('Invoices', 'Repair and POS invoices, balances and payments.')}<div id="vKpis"></div><div id="vView"></div>`; },
  mount(root, arg) { this.root = root; this.c = this.cfg(); $('#vKpis', root).innerHTML = this.kpis(); $('#vView', root).innerHTML = listHtml(this.c); listMount(this.c); if (arg) this.onArg(arg); },
  refresh() { $('#vKpis', this.root).innerHTML = this.kpis(); this.c.redraw(); }, onArg(arg) { arg ? openInvoiceDrawer(arg) : closeDrawer(); }
};

/* =============== POS =============== */
const POS = { cart: [], cust: '', discount: 0, method: 'Cash', received: null, cat: 'All', q: '', tab: 'pos', branch: null };
const posTotals = () => { const sub = sum(POS.cart, l => l.qty * l.price); const disc = clamp(+POS.discount || 0, 0, sub); const total = sub - disc; const rec = POS.received === null ? total : +POS.received || 0; return { sub, disc, total, rec, due: Math.max(0, total - rec), change: Math.max(0, rec - total) }; };
function posAdd(item) {
  if (item.stock <= 0) return toast(`${item.name} is out of stock`, { tone: 'err' });
  const l = POS.cart.find(x => x.itemId === item.id); const cur_ = l ? l.qty : 0; if (cur_ + 1 > item.stock) return toast(`Only ${item.stock} in stock`, { tone: 'err' });
  if (l) l.qty++; else POS.cart.push({ itemId: item.id, name: item.name, qty: 1, price: item.price, cost: item.cost }); PAGES.sales.drawCart();
}
function openCustomLine() {
  formModal({ title: 'Custom item', sub: 'Services or items not in inventory (no stock tracking).', size: 'sm', submit: 'Add to cart', fields: [{ name: 'name', label: 'Description', req: true, span: 2, ph: 'e.g. Screen guard fitting' }, { name: 'price', label: 'Price', type: 'number', min: 0, step: '0.01', prefix: cur(), req: true }, { name: 'qty', label: 'Qty', type: 'number', min: 1, step: '1', req: true }], values: { qty: 1 }, onSubmit: v => { POS.cart.push({ itemId: null, name: v.name, qty: v.qty, price: v.price, cost: 0, custom: true }); PAGES.sales.drawCart(); } });
}
function showReceipt(inv) {
  const c = custOf(inv.custId);
  const h = modal({
    title: 'Sale complete', size: 'md', body: `<div class="rcpt-ok"><span>${ic('check', 22)}</span><b>${money(inv.amount)}</b><small>${inv.code} · ${invStatus(inv) === 'paid' ? 'Paid in full' : 'Balance ' + money(invBalance(inv)) + ' due'}</small></div><div class="doc rc">${invoiceHtml(inv)}</div>`,
    actions: [{ label: 'Print receipt', kind: '', fn: () => printDoc(invoiceHtml(inv), 'Receipt ' + inv.code) }, { label: 'New sale', kind: 'primary', fn: h => h.close() }]
  });
}
async function posCharge() {
  if (!POS.cart.length) return toast('Cart is empty', { tone: 'err' });
  const t = posTotals(); if (t.due > 0.004 && !POS.cust) return toast('Select a customer to sell on credit, or collect the full amount.', { tone: 'err', ms: 4200 });
  if (POS.received !== null && +POS.received < 0) return;
  const { inv } = createSale({ lines: POS.cart.map(l => ({ ...l })), custId: POS.cust || null, discount: t.disc, method: POS.method, received: t.rec, branch: POS.branch || DB.settings.branches[0] });
  POS.cart = []; POS.discount = 0; POS.received = null; POS.cust = ''; changed(); PAGES.sales.drawAll(); showReceipt(inv);
}
PAGES.sales = {
  render() { return `${pageHeader('Sales (POS)', 'Sell accessories and parts over the counter.', segmented('stab', [['pos', 'Point of sale', 'receipt'], ['hist', 'History', 'list']], POS.tab))}<div id="sView"></div>`; },
  mount(root) {
    this.root = root; this.draw();
    root.addEventListener('click', e => {
      const s = e.target.closest('[data-seg=stab] button'); if (s) { POS.tab = s.dataset.v; $$('[data-seg=stab] button', root).forEach(b => b.classList.toggle('on', b === s)); this.draw(); return; }
      const t = e.target; let b;
      if ((b = t.closest('[data-padd]'))) return posAdd(itemOf(b.dataset.padd));
      if ((b = t.closest('[data-pcat]'))) { POS.cat = b.dataset.pcat; this.drawGrid(); $$('[data-pcat]', root).forEach(x => x.classList.toggle('on', x === b)); return; }
      if ((b = t.closest('[data-q]'))) { const l = POS.cart[+b.dataset.i]; const d = +b.dataset.q; if (l) { const it = itemOf(l.itemId); if (d > 0 && it && l.qty + 1 > it.stock) return toast(`Only ${it.stock} in stock`, { tone: 'err' }); l.qty += d; if (l.qty <= 0) POS.cart.splice(+b.dataset.i, 1); this.drawCart(); } return; }
      if ((b = t.closest('[data-prm]'))) { POS.cart.splice(+b.dataset.prm, 1); this.drawCart(); return; }
      if (t.closest('[data-custom]')) return openCustomLine();
      if (t.closest('[data-pjump]')) { $('#pCart', this.root).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); return; }
      if (t.closest('[data-clear]')) { POS.cart = []; POS.discount = 0; POS.received = null; this.drawCart(); return; }
      if (t.closest('[data-charge]')) return posCharge();
      if ((b = t.closest('[data-pm]'))) { POS.method = b.dataset.pm; this.drawCart(); return; }
      if (t.closest('[data-pnewc]')) return openCustomerForm(null, c => { POS.cust = c.id; this.drawCart(); });
    });
    root.addEventListener('keydown', e => { const r = e.target.closest('.cs-pm [role=radio]'); if (!r || !['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return; e.preventDefault(); const all = [...r.parentElement.children]; let k = all.indexOf(r); k = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (k + (/Right|Down/.test(e.key) ? 1 : -1) + all.length) % all.length; POS.method = all[k].dataset.pm; this.drawCart(); const n = $(`.cs-pm [data-pm="${POS.method}"]`, this.root); n && n.focus(); });
    root.addEventListener('change', e => { if (e.target.id === 'posCust') { POS.cust = e.target.value; this.drawCart(); } if (e.target.id === 'posBranch') POS.branch = e.target.value; });
    root.addEventListener('input', e => {
      if (e.target.id === 'posSearch') { POS.q = e.target.value; this.drawGrid(); }
      if (e.target.id === 'posDisc') { POS.discount = e.target.value; this.totals(); } if (e.target.id === 'posRec') { POS.received = e.target.value === '' ? null : e.target.value; this.totals(true); }
    });
    root.addEventListener('keydown', e => { if (e.target.id === 'posSearch' && e.key === 'Enter') { const q = POS.q.trim().toLowerCase(); const ex = DB.items.find(i => i.sku.toLowerCase() === q); const list = ex ? [ex] : this.matches(); if (list.length === 1) { posAdd(list[0]); e.target.value = ''; POS.q = ''; this.drawGrid(); } else if (!list.length) toast('No matching item', { tone: 'err' }); } });
  },
  draw() {
    const v = $('#sView', this.root);
    if (POS.tab === 'hist') { this.c = this.histCfg(); v.innerHTML = listHtml(this.c); listMount(this.c); return; }
    v.innerHTML = `<div class="pos"><section class="pos-l"><div class="lv-bar"><label class="search wide">${ic('search', 15)}<input id="posSearch" type="search" placeholder="Search item or scan SKU, press Enter…" value="${esc(POS.q)}" autocomplete="off"></label></div><div class="chips">${['All', ...ITEM_CATS].map(c => `<button class="chip ${POS.cat === c ? 'on' : ''}" data-pcat="${c}">${c}</button>`).join('')}</div><div class="pgrid" id="pGrid"></div><div class="pos-jump" id="posJump" hidden><span><small id="pjN"></small><b id="pjT"></b></span><button type="button" class="btn" data-pjump>Review Sale</button></div></section><section class="pos-r card" id="pCart"></section></div>`;
    this.drawGrid(); this.drawCart();
  },
  matches() { const q = POS.q.trim().toLowerCase(); return DB.items.filter(i => (POS.cat === 'All' || i.category === POS.cat) && (!q || (i.name + ' ' + i.sku).toLowerCase().includes(q))); },
  drawGrid() {
    const g = $('#pGrid', this.root); if (!g) return; const list = this.matches();
    g.innerHTML = list.length ? list.map(i => { const inCart = (POS.cart.find(l => l.itemId === i.id) || {}).qty || 0; return `<button class="pcard ${i.stock <= 0 ? 'oos' : ''}" data-padd="${i.id}" ${i.stock <= 0 ? 'disabled' : ''}><span class="pc-cat">${esc(i.category)}</span><b>${esc(i.name)}</b><span class="pc-f"><em>${money(i.price)}</em><small class="${itemState(i)}">${i.stock <= 0 ? 'Out' : i.stock + ' left'}</small></span>${inCart ? `<i class="pc-b">${inCart}</i>` : ''}</button>`; }).join('') : emptyState('search', DB.items.length ? 'No matching items' : 'No inventory yet', DB.items.length ? 'Try another search or category.' : 'Add items in Inventory to start selling.', DB.items.length ? '' : '<button class="btn sm primary" onclick="go(\'inventory\')">Go to inventory</button>');
  },
  drawCart() {
    const el = $('#pCart', this.root); if (!el) return; const t = posTotals(); this.drawGrid();
    const pj = $('#posJump', this.root); if (pj) { const n0 = POS.cart.reduce((a, l) => a + l.qty, 0); pj.hidden = !n0; $('#pjN', pj).textContent = `${n0} item${n0 === 1 ? '' : 's'}`; $('#pjT', pj).textContent = money(t.total); }
    const CIC = { Screens: 'smartphone', Batteries: 'battery', Parts: 'chip', Accessories: 'headphones', Tools: 'catTool' }, PIC = { Cash: 'cash', bKash: 'mobilePay', Nagad: 'mobilePay', Card: 'creditCard' };
    const n = POS.cart.reduce((a, l) => a + l.qty, 0), cu = POS.cust && custOf(POS.cust);
    const keep = document.activeElement && el.contains(document.activeElement) ? (['data-q', 'data-pm', 'data-prm'].map(k => document.activeElement.getAttribute(k) !== null ? `[${k}="${document.activeElement.getAttribute(k)}"]${k === 'data-q' ? `[data-i="${document.activeElement.dataset.i}"]` : ''}` : '').find(Boolean) || (document.activeElement.id ? '#' + document.activeElement.id : '')) : '';
    const mi = POS.method && PAY_METHODS.slice(0, 4).includes(POS.method) ? POS.method : PAY_METHODS[0];
    el.classList.add('cs2');
    el.innerHTML = `<header class="cs-h"><div><h3 id="csTitle">Current Sale</h3><p class="cs-meta">${n ? `${n} item${n === 1 ? '' : 's'} · ${POS.cart.length} line${POS.cart.length === 1 ? '' : 's'}` : 'No items yet'}</p></div>${POS.cart.length ? `<button type="button" class="cs-clear" data-clear aria-label="Clear sale, remove all ${n} items">${ic('trash', 15)}<span>Clear</span></button>` : ''}</header>
    <div class="cs-who"><span class="cs-av" aria-hidden="true">${cu ? avatar(cu.name, 36) : `<span class="cs-walk">${ic('userCircle', 18)}</span>`}</span><div class="cs-sel"><label for="posCust">Customer</label><span class="cs-sel-v">${esc(cu ? cu.name : 'Walk-in customer')}</span>${ic('down', 14, 'noduo')}<select id="posCust"><option value="">Walk-in customer</option>${opts(DB.customers.map(c => [c.id, `${c.name} · ${c.phone}`]), POS.cust)}</select></div><button type="button" class="cs-add" data-pnewc aria-label="Add a new customer" title="New customer">${ic('userAdd', 17)}</button></div>
    ${DB.settings.branches.length > 1 ? `<div class="cs-br">${ic('store', 15)}<label for="posBranch">Branch</label><select id="posBranch">${opts(DB.settings.branches, POS.branch || DB.settings.branches[0])}</select>${ic('down', 13, 'noduo')}</div>` : ''}
    <div class="cs-cart" tabindex="${POS.cart.length > 2 ? 0 : -1}" role="region" aria-label="Items in this sale">${POS.cart.length ? `<ul class="cs-lines">${POS.cart.map((l, i) => { const it = l.itemId && itemOf(l.itemId), left = it ? it.stock - l.qty : null; return `<li class="cs-line"><span class="cs-th" aria-hidden="true">${ic(it ? (CIC[it.category] || 'package') : 'tag', 18)}</span>
        <div class="cs-ln"><b title="${esc(l.name)}">${esc(l.name)}</b><small>${money(l.price)} each${it ? ` · <span class="${left <= 2 ? 'cs-low' : ''}">${left} left</span>` : ' · custom item'}</small></div>
        <b class="cs-lt">${money(l.qty * l.price)}</b>
        <div class="cs-q" role="group" aria-label="Quantity of ${esc(l.name)}"><button type="button" data-q="-1" data-i="${i}" aria-label="${l.qty === 1 ? 'Remove' : 'Decrease'} ${esc(l.name)}">${ic(l.qty === 1 ? 'trash' : 'minus', 14, 'noduo')}</button><output aria-live="polite" aria-label="Quantity">${l.qty}</output><button type="button" data-q="1" data-i="${i}" aria-label="Increase ${esc(l.name)}" ${it && l.qty >= it.stock ? 'disabled' : ''}>${ic('plus', 14, 'noduo')}</button></div>
        <button type="button" class="cs-rm" data-prm="${i}" aria-label="Remove ${esc(l.name)} from sale">${ic('x', 14, 'noduo')}</button></li>`; }).join('')}</ul>`
      : `<div class="cs-empty"><span aria-hidden="true">${ic('shoppingBag', 22)}</span><b>No items yet</b><small>Pick an item on the left, or scan a SKU.</small></div>`}</div>
    <button type="button" class="cs-custom" data-custom>${ic('plus', 15, 'noduo')}Add Custom Item</button>
    <div class="cs-pay">
      <dl class="cs-sum"><div><dt>Subtotal</dt><dd id="tSub">${money(t.sub)}</dd></div>
        <div class="cs-disc"><dt><label for="posDisc">Discount</label></dt><dd><span class="cs-in"><span aria-hidden="true">${cur()}</span><input id="posDisc" type="number" inputmode="decimal" min="0" step="0.01" value="${POS.discount || ''}" placeholder="0"></span></dd></div>
        <div class="cs-total"><dt>Total</dt><dd id="tTot">${money(t.total)}</dd></div></dl>
      <fieldset class="cs-pm"><legend>Payment Method</legend><div role="radiogroup" aria-label="Payment method">${PAY_METHODS.slice(0, 4).map(m => `<button type="button" role="radio" aria-checked="${mi === m}" tabindex="${mi === m ? 0 : -1}" class="${mi === m ? 'on' : ''}" data-pm="${m}">${ic(PIC[m] || 'wallet', 16)}<span>${m}</span></button>`).join('')}</div></fieldset>
      <div class="cs-rc"><div class="cs-rc-f"><label for="posRec">Cash Received</label><span class="cs-in"><span aria-hidden="true">${cur()}</span><input id="posRec" type="number" inputmode="decimal" min="0" step="0.01" value="${POS.received === null ? '' : POS.received}" placeholder="${t.total.toFixed(2)}" aria-describedby="tChg"></span></div><div class="cs-chg ${t.due > 0.004 ? 'due' : ''}" id="tChg">${this.chg(t)}</div></div>
      <button type="button" class="btn primary lg block cs-charge" data-charge ${POS.cart.length ? '' : 'disabled aria-describedby="csNeed"'}>${ic('check', 18, 'noduo')}<span>Charge ${money(t.total)}</span></button>${POS.cart.length ? '' : '<p class="cs-need" id="csNeed">Add at least one item to charge.</p>'}
    </div><p class="sr" role="status" aria-live="polite" id="csLive">${n ? `${n} item${n === 1 ? '' : 's'}, total ${money(t.total)}` : ''}</p>`;
    if (keep) { const f = el.querySelector(keep); if (f && !f.disabled) f.focus({ preventScroll: true }); }
  },
  chg(t) { return t.due > 0.004 ? `<span>Balance on credit</span><b>${money(t.due)}</b>` : `<span>Change to give</span><b>${money(t.change)}</b>`; },
  totals(keepRec) { const t = posTotals(); const s = id => $('#' + id, this.root); s('tSub').textContent = money(t.sub); s('tTot').textContent = money(t.total); s('tChg').innerHTML = this.chg(t); const b = $('[data-charge] span', this.root); if (b) b.textContent = 'Charge ' + money(t.total); const c = s('tChg'); c.classList.toggle('due', t.due > 0.004); const lv = s('csLive'); if (lv) lv.textContent = `Total ${money(t.total)}`; const r = s('posRec'); r.placeholder = t.total.toFixed(2); },
  drawAll() { this.draw(); },
  histCfg() {
    return {
      id: 'sales', csvName: 'sales', searchPh: 'Search sales…', sort: 'ts', dir: 'desc', rows: () => DB.sales, search: s => `${s.code} ${custName(s.custId)} ${s.lines.map(l => l.name).join(' ')}`,
      tabs: [{ k: 'all', l: 'All' }, { k: 'today', l: 'Today', fn: s => s.date === todayS() }, { k: 'void', l: 'Voided', fn: s => s.void }],
      cols: [
        { k: 'code', label: 'Sale', sort: s => s.code, render: s => `<span class="mono">${s.code}</span>` }, { k: 'ts', label: 'Date', sort: s => s.ts, render: s => fmtTs(s.ts), csv: s => s.date },
        { k: 'cust', label: 'Customer', sort: s => custName(s.custId), render: s => esc(custName(s.custId)), csv: s => custName(s.custId) }, { k: 'items', label: 'Items', hide: 'md', render: s => `<span class="clip">${esc(s.lines.map(l => l.name + (l.qty > 1 ? ' ×' + l.qty : '')).join(', '))}</span>`, csv: s => s.lines.map(l => l.name + ' x' + l.qty).join('; ') },
        { k: 'method', label: 'Method', hide: 'md', render: s => esc(s.method), sort: s => s.method }, { k: 'total', label: 'Total', align: 'right', sort: s => (invOf(s.invoiceId) || {}).amount || 0, render: s => money((invOf(s.invoiceId) || {}).amount), csv: s => (invOf(s.invoiceId) || {}).amount },
        { k: 'status', label: 'Status', render: s => s.void ? pill('Voided', 'grey') : invPill(invOf(s.invoiceId)), csv: s => s.void ? 'void' : invStatus(invOf(s.invoiceId)) }
      ],
      onRow: id => { const s = byId(DB.sales, id); const i = invOf(s.invoiceId); i && openInvoice(i.id); }, emptyIcon: 'receipt', emptyTitle: 'No sales yet', emptyMsg: 'Completed POS sales will show up here.'
    };
  },
  refresh() { if (POS.tab === 'hist') this.c && this.c.redraw(); else { this.drawGrid(); } },
  onArg() { }
};
