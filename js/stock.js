'use strict';
/* =============== INVENTORY =============== */
const ST_PILL = { ok: ['In stock', 'green'], low: ['Low stock', 'amber'], out: ['Out of stock', 'red'] };
const stockPill = i => pill(ST_PILL[itemState(i)][0], ST_PILL[itemState(i)][1]);
const margin = i => i.price > 0 ? (i.price - i.cost) / i.price * 100 : 0;
function openItemForm(item, after) {
  const edit = !!item;
  formModal({
    title: edit ? 'Edit item' : 'Add inventory item', size: 'lg', submit: edit ? 'Save changes' : 'Add item', values: item || { category: 'Parts', reorder: 3, warrantyDays: 0, stock: 0 }, fields: [
      { name: 'name', label: 'Item name', req: true, span: 2, ph: 'e.g. iPhone 12 OLED Display' }, { name: 'sku', label: 'SKU / barcode', ph: 'Auto-generated if empty' }, { name: 'category', label: 'Category', type: 'select', options: ITEM_CATS },
      { name: 'supplierId', label: 'Preferred supplier', type: 'select', options: [['', '— None —'], ...DB.suppliers.map(s => [s.id, s.name])] }, { name: 'warrantyDays', label: 'Warranty (days)', type: 'number', min: 0, step: '1', hint: 'Issued automatically when sold' },
      { name: 'cost', label: 'Cost price', type: 'number', min: 0, step: '0.01', prefix: cur(), req: true }, { name: 'price', label: 'Selling price', type: 'number', min: 0, step: '0.01', prefix: cur(), req: true },
      ...(edit ? [] : [{ name: 'stock', label: 'Opening stock', type: 'number', min: 0, step: '1' }]), { name: 'reorder', label: 'Reorder level', type: 'number', min: 0, step: '1', hint: 'Alert when stock falls to this' }],
    validate: v => { const e = {}; if (v.sku && DB.items.some(i => i.sku.toLowerCase() === v.sku.toLowerCase() && (!item || i.id !== item.id))) e.sku = 'SKU already exists'; return e; },
    onSubmit: v => {
      if (edit) { Object.assign(item, { ...v, cost: v.cost || 0, price: v.price || 0, reorder: v.reorder || 0, warrantyDays: v.warrantyDays || 0 }); logAct(`Updated item ${item.name}`, 'inventory/' + item.id); toast('Item updated'); }
      else { item = { id: uid('it'), ...v, sku: v.sku || (v.category.slice(0, 3).toUpperCase() + '-' + (100 + DB.items.length + 1)), cost: v.cost || 0, price: v.price || 0, stock: 0, reorder: v.reorder || 0, warrantyDays: v.warrantyDays || 0 }; DB.items.push(item); if (v.stock > 0) moveStock(item.id, v.stock, 'Opening stock'); logAct(`Added item ${item.name}`, 'inventory/' + item.id); toast(`<b>${esc(item.name)}</b> added`); }
      changed(); after && after(item);
    }
  });
}
function openAdjustStock(item) {
  formModal({
    title: 'Adjust stock', sub: `${esc(item.name)} · currently ${item.stock}`, size: 'sm', submit: 'Apply', values: { mode: 'add', qty: 1, reason: 'Recount' }, fields: [
      { name: 'mode', label: 'Action', type: 'select', options: [['add', 'Add stock'], ['remove', 'Remove stock'], ['set', 'Set exact count']], span: 2 }, { name: 'qty', label: 'Quantity', type: 'number', min: 0, step: '1', req: true, span: 2 }, { name: 'reason', label: 'Reason', type: 'select', options: ['Recount', 'Damaged', 'Lost / stolen', 'Customer return', 'Supplier return', 'Other'], span: 2 }],
    validate: v => v.mode === 'remove' && v.qty > item.stock ? { qty: `Only ${item.stock} in stock` } : {},
    onSubmit: v => { const d = v.mode === 'add' ? v.qty : v.mode === 'remove' ? -v.qty : v.qty - item.stock; if (!d) { toast('No change'); return; } moveStock(item.id, d, 'Adjustment: ' + v.reason); logAct(`Stock adjusted: ${item.name} ${d > 0 ? '+' : ''}${d}`, 'inventory/' + item.id); changed(); toast(`Stock is now ${item.stock}`); }
  });
}
async function deleteItem(item) {
  const used = DB.jobs.some(j => j.parts.some(p => p.itemId === item.id)) || DB.sales.some(s => s.lines.some(l => l.itemId === item.id)) || DB.purchases.some(p => p.lines.some(l => l.itemId === item.id));
  if (used) return toast('This item appears in jobs, sales or purchases and can’t be deleted. Set its stock to 0 instead.', { tone: 'err', ms: 4800 });
  if (await confirmDialog({ title: 'Delete item?', msg: `<b>${esc(item.name)}</b> will be removed from inventory.`, confirm: 'Delete', danger: true })) { DB.items = DB.items.filter(i => i.id !== item.id); DB.moves = DB.moves.filter(m => m.itemId !== item.id); closeDrawer(); changed(); toast('Item deleted'); }
}
function openItemDrawer(id) {
  if (!itemOf(id)) { toast('Item not found', { tone: 'err' }); quietHash('inventory'); return; }
  const I = () => itemOf(id);
  drawer({
    width: 480, onClose: () => quietHash('inventory'), title: () => esc(I().name), sub: () => `${esc(I().sku)} · ${stockPill(I())}`,
    render: () => {
      const i = I(), mv = DB.moves.filter(m => m.itemId === id).sort((a, b) => b.ts - a.ts).slice(0, 14), s = supOf(i.supplierId);
      return `<div class="tiles"><div class="${itemState(i) !== 'ok' ? 'warn' : ''}"><small>In stock</small><b>${i.stock}</b></div><div><small>Cost</small><b>${money(i.cost)}</b></div><div><small>Price</small><b>${money(i.price)}</b></div><div><small>Margin</small><b>${pct(margin(i), 0)}</b></div></div>
      <section class="dsec"><div class="dsec-h">Details <button class="lnk" data-a="edit">${ic('edit', 12)}Edit</button></div>${kvList([['Category', esc(i.category)], ['Supplier', s ? `<a class="lnk" href="#/suppliers/${s.id}">${esc(s.name)}</a>` : '—'], ['Reorder level', i.reorder], ['Warranty', i.warrantyDays ? i.warrantyDays + ' days' : 'None'], ['Stock value (cost)', money(i.stock * i.cost)], ['Retail value', money(i.stock * i.price)]])}</section>
      <section class="dsec"><div class="dsec-h">Stock movements</div>${mv.length ? mv.map(m => `<div class="prow"><span>${esc(m.reason)}<small>${fmtShort(m.date)}${m.ref ? ' · ' + esc(m.ref) : ''}</small></span><b class="${m.delta < 0 ? 'neg' : 'pos'}">${m.delta > 0 ? '+' : ''}${m.delta} <small>→ ${m.balance}</small></b></div>`).join('') : '<p class="muted">No movements recorded yet.</p>'}</section>`;
    },
    actions: () => [{ label: 'Delete', kind: 'ghost danger-t', icon: 'trash', fn: () => deleteItem(I()) }, ...(isMgr() ? [{ label: 'Reorder', icon: 'cart', fn: () => { go('purchases'); setTimeout(() => PAGES.purchases.newPO([id]), 120); } }] : []), { label: 'Adjust stock', kind: 'primary', icon: 'package', fn: () => openAdjustStock(I()) }]
  }).el.addEventListener('click', e => { if (e.target.closest('[data-a=edit]')) openItemForm(I()); if (e.target.closest('a.lnk')) DRAWER && DRAWER.close(true); });
}
PAGES.inventory = {
  cfg() {
    return {
      id: 'inventory', csvName: 'inventory', searchPh: 'Search name or SKU…', sort: 'name', dir: 'asc', rows: () => DB.items, search: i => `${i.name} ${i.sku} ${i.category}`,
      tabs: [{ k: 'all', l: 'All' }, { k: 'low', l: 'Low stock', fn: i => itemState(i) === 'low' }, { k: 'out', l: 'Out of stock', fn: i => itemState(i) === 'out' }],
      filters: [{ k: 'cat', l: 'All categories', opts: () => ITEM_CATS, fn: (i, v) => i.category === v }, { k: 'sup', l: 'All suppliers', opts: () => DB.suppliers.map(s => [s.id, s.name]), fn: (i, v) => i.supplierId === v }],
      cols: [
        { k: 'name', label: 'Item', sort: i => i.name.toLowerCase(), render: i => `<div class="ident"><span class="tile-ic">${ic('package', 15)}</span><div><b>${esc(i.name)}</b><small>${esc(i.sku)} · ${esc(i.category)}</small></div></div>`, csv: i => i.name },
        { k: 'sku', label: 'SKU', hide: 'xl', sort: i => i.sku, render: i => `<span class="mono">${esc(i.sku)}</span>`, csv: i => i.sku }, { k: 'cat', label: 'Category', hide: 'xl', sort: i => i.category, render: i => i.category, csv: i => i.category },
        { k: 'sup', label: 'Supplier', hide: 'lg', sort: i => (supOf(i.supplierId) || {}).name || '', render: i => `<span class="clip">${esc((supOf(i.supplierId) || {}).name || '—')}</span>`, csv: i => (supOf(i.supplierId) || {}).name || '' },
        { k: 'stock', label: 'Stock', sort: i => i.stock, render: i => `<div class="stk"><b class="${itemState(i)}">${i.stock}</b><div class="mini"><i class="${itemState(i)}" style="width:${clamp(i.stock / Math.max(1, i.reorder * 3) * 100, 4, 100)}%"></i></div></div>` },
        { k: 'state', label: 'Status', sort: i => ['out', 'low', 'ok'].indexOf(itemState(i)), render: stockPill, csv: i => ST_PILL[itemState(i)][0] },
        { k: 'cost', label: 'Cost', align: 'right', hide: 'md', sort: i => i.cost, render: i => money(i.cost), csv: i => i.cost }, { k: 'price', label: 'Price', align: 'right', sort: i => i.price, render: i => money(i.price), csv: i => i.price },
        { k: 'margin', label: 'Margin', align: 'right', hide: 'lg', sort: margin, render: i => pct(margin(i), 0), csv: i => margin(i).toFixed(1) }, { k: 'value', label: 'Stock value', align: 'right', hide: 'lg', sort: i => i.stock * i.cost, render: i => money(i.stock * i.cost), csv: i => i.stock * i.cost }
      ],
      onRow: id => go('inventory/' + id), menu: i => [{ l: 'View details', i: 'eye', fn: () => go('inventory/' + i.id) }, { l: 'Adjust stock', i: 'package', fn: () => openAdjustStock(i) }, { l: 'Edit', i: 'edit', fn: () => openItemForm(i) }, ...(isMgr() ? [{ l: 'Reorder', i: 'cart', fn: () => { go('purchases'); setTimeout(() => PAGES.purchases.newPO([i.id]), 120); } }] : []), '-', { l: 'Delete', i: 'trash', danger: true, fn: () => deleteItem(i) }],
      emptyIcon: 'package', emptyTitle: 'No inventory yet', emptyMsg: 'Add the parts and accessories you stock to track levels and cost.', emptyAction: '<button class="btn primary sm" data-additem>+ Add item</button>'
    };
  },
  kpis() { const it = DB.items; const low = it.filter(i => itemState(i) !== 'ok').length; return `<div class="kpis k4"><div class="kpi"><div class="kpi-l">Items (SKUs)</div><div class="kpi-v">${it.length}</div></div><div class="kpi"><div class="kpi-l">Stock value (cost)</div><div class="kpi-v">${moneyW(sum(it, i => i.stock * i.cost))}</div></div><div class="kpi"><div class="kpi-l">Retail value</div><div class="kpi-v">${moneyW(sum(it, i => i.stock * i.price))}</div></div><div class="kpi"><div class="kpi-l">Needs reorder</div><div class="kpi-v ${low ? 'warn-t' : ''}">${low}</div></div></div>`; },
  render() { return `${pageHeader('Inventory', 'Parts and accessories — live stock, cost and margin.', `<button class="btn primary" data-additem>${ic('plus', 15)}Add item</button>`)}<div id="iKpis"></div><div id="iView"></div>`; },
  mount(root, arg) { this.root = root; this.c = this.cfg(); $('#iKpis', root).innerHTML = this.kpis(); $('#iView', root).innerHTML = listHtml(this.c); listMount(this.c); root.addEventListener('click', e => { if (e.target.closest('[data-additem]')) openItemForm(); }); if (arg) this.onArg(arg); },
  refresh() { $('#iKpis', this.root).innerHTML = this.kpis(); this.c.redraw(); },
  onArg(arg) { arg ? openItemDrawer(arg) : closeDrawer(); }
};

/* =============== PURCHASES =============== */
const PO_ST = { ordered: ['Ordered', 'blue'], received: ['Received', 'green'], cancelled: ['Cancelled', 'grey'] };
const poPay = p => { const t = poTotal(p), x = poPaid(p); return p.status === 'cancelled' ? ['—', 'grey'] : x >= t - .005 ? ['Paid', 'green'] : x > 0 ? ['Partial', 'amber'] : ['Unpaid', 'red']; };
function openPOForm(preIds = [], supplierId = '') {
  if (!DB.suppliers.length) { toast('Add a supplier first', { tone: 'err' }); go('suppliers'); return; }
  if (!DB.items.length) { toast('Add inventory items first', { tone: 'err' }); go('inventory'); return; }
  const sup = supplierId || (preIds[0] && itemOf(preIds[0]).supplierId) || '';
  const itemOpts = sel => `<option value="">Choose item…</option>` + DB.items.map(i => `<option value="${i.id}" data-cost="${i.cost}" ${i.id === sel ? 'selected' : ''}>${esc(i.name)} (${i.stock} in stock)</option>`).join('');
  const row = (id = '', qty = 1, cost = '') => { const it = itemOf(id); return `<tr class="po-r"><td><select class="inp sm">${itemOpts(id)}</select></td><td><input class="inp sm q" type="number" min="1" step="1" value="${qty}"></td><td><input class="inp sm c" type="number" min="0" step="0.01" value="${cost !== '' ? cost : it ? it.cost : ''}"></td><td class="r lt">${money(0)}</td><td><button type="button" class="icon-btn sm" data-rm aria-label="Remove line">${ic('x', 13)}</button></td></tr>`; };
  const ids = preIds.length ? preIds : [''];
  formModal({
    title: 'New purchase order', sub: 'Order parts from a supplier. Stock is added when you mark it received.', size: 'lg', submit: 'Create purchase', values: { supplierId: sup, date: todayS(), status: 'ordered', method: 'Bank transfer', paid: 0 }, fields: [
      { name: 'supplierId', label: 'Supplier', type: 'select', options: [['', 'Select supplier…'], ...DB.suppliers.map(s => [s.id, s.name])], req: true }, { name: 'date', label: 'Order date', type: 'date', req: true },
      { type: 'html', html: `<label>Items</label><table class="po-t"><thead><tr><th>Item</th><th style="width:80px">Qty</th><th style="width:110px">Unit cost</th><th class="r" style="width:100px">Total</th><th style="width:34px"></th></tr></thead><tbody>${ids.map(i => row(i, preIds.length ? Math.max(1, (itemOf(i).reorder * 2) - itemOf(i).stock) : 1)).join('')}</tbody></table><div class="po-f"><button type="button" class="btn sm" data-addline>${ic('plus', 13)}Add line</button><div class="po-tot">Total <b id="poTot">${money(0)}</b></div></div>` },
      { name: 'status', label: 'Status', type: 'select', options: [['ordered', 'Ordered (awaiting delivery)'], ['received', 'Received now (add to stock)']] }, { name: 'paid', label: 'Paid now', type: 'number', min: 0, step: '0.01', prefix: cur() }, { name: 'method', label: 'Payment method', type: 'select', options: PAY_METHODS }, { name: 'note', label: 'Note', ph: 'Optional' }],
    onMount: (h, f) => {
      const tb = $('.po-t tbody', f), calc = () => { let t = 0; $$('.po-r', tb).forEach(r => { const q = +$('.q', r).value || 0, c = +$('.c', r).value || 0; $('.lt', r).textContent = money(q * c); t += q * c; }); $('#poTot', f).textContent = money(t); return t; };
      f.addEventListener('input', calc); f.addEventListener('change', e => { if (e.target.matches('.po-r select')) { const o = e.target.selectedOptions[0]; if (o && o.dataset.cost) $('.c', e.target.closest('tr')).value = o.dataset.cost; calc(); } });
      f.addEventListener('click', e => { if (e.target.closest('[data-addline]')) { tb.insertAdjacentHTML('beforeend', row()); } const rm = e.target.closest('[data-rm]'); if (rm && $$('.po-r', tb).length > 1) { rm.closest('tr').remove(); calc(); } }); calc();
    },
    validate: v => { const rows = $$('.po-r', $('.po-t').closest('form')).filter(r => $('select', r).value); const e = {}; if (!rows.length) { toast('Choose at least one item for the order', { tone: 'err' }); e.date = 'Add at least one item below'; } return e; },
    onSubmit: (v, h) => {
      const rows = $$('.po-r', h.form).filter(r => $('select', r).value); const lines = rows.map(r => ({ itemId: $('select', r).value, qty: +$('.q', r).value || 1, cost: +$('.c', r).value || 0 }));
      const merged = []; lines.forEach(l => { const m = merged.find(x => x.itemId === l.itemId && x.cost === l.cost); m ? m.qty += l.qty : merged.push(l); });
      const p = { id: uid('po'), code: poCode(), supplierId: v.supplierId, date: v.date, status: 'ordered', lines: merged, payments: [], note: v.note, receivedAt: null }; const tot = poTotal(p);
      if (v.paid > tot + .005) { setErr(h.form, 'paid', `Exceeds total ${money(tot)}`); return false; }
      DB.purchases.push(p); if (v.paid > 0) p.payments.push({ date: v.date, amount: v.paid, method: v.method }); if (v.status === 'received') receivePO(p, v.date);
      logAct(`Purchase ${p.code} created — ${money(tot)}`, 'purchases/' + p.code); changed(); toast(`<b>${p.code}</b> created`); go('purchases/' + p.code);
    }
  });
}
function openPOPayment(p) {
  const due = poTotal(p) - poPaid(p);
  formModal({ title: `Pay supplier · ${p.code}`, sub: `Balance due ${money(due)}`, size: 'sm', submit: 'Record payment', values: { amount: due, method: 'Bank transfer' }, fields: [{ name: 'amount', label: 'Amount', type: 'number', min: 0.01, step: '0.01', prefix: cur(), req: true, span: 2 }, { name: 'method', label: 'Method', type: 'select', options: PAY_METHODS, span: 2 }], validate: v => v.amount > due + .005 ? { amount: `Can't exceed ${money(due)}` } : {}, onSubmit: v => { p.payments.push({ date: todayS(), amount: v.amount, method: v.method }); logAct(`Paid ${money(v.amount)} to ${(supOf(p.supplierId) || {}).name} (${p.code})`, 'purchases/' + p.code); changed(); toast('Payment recorded'); } });
}
function openPODrawer(code) {
  const p0 = DB.purchases.find(p => p.code === code); if (!p0) { toast('Purchase not found', { tone: 'err' }); quietHash('purchases'); return; }
  const P = () => byId(DB.purchases, p0.id);
  drawer({
    width: 520, onClose: () => quietHash('purchases'), title: () => P().code, sub: () => `${pill(PO_ST[P().status][0], PO_ST[P().status][1])} ${pill(poPay(P())[0], poPay(P())[1], false)}`,
    render: () => {
      const p = P(), s = supOf(p.supplierId) || { name: 'Deleted supplier' }, t = poTotal(p), x = poPaid(p);
      return `<div class="tiles"><div><small>Total</small><b>${money(t)}</b></div><div><small>Paid</small><b>${money(x)}</b></div><div class="${t - x > .005 && p.status !== 'cancelled' ? 'warn' : ''}"><small>Due</small><b>${p.status === 'cancelled' ? '—' : money(t - x)}</b></div><div><small>Ordered</small><b>${fmtShort(p.date)}</b></div></div>
      <section class="dsec"><div class="dsec-h">Supplier</div><div class="cust-row"><a class="cust-l" href="#/suppliers/${s.id || ''}">${avatar(s.name, 36)}<span><b>${esc(s.name)}</b><small>${esc(s.phone || '')}</small></span></a></div>${p.note ? `<p class="muted-p">${esc(p.note)}</p>` : ''}${p.receivedAt ? `<p class="muted-p">Received on ${fmtDate(p.receivedAt)}</p>` : ''}</section>
      <section class="dsec"><div class="dsec-h">Items</div><table class="mini-t"><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Unit cost</th><th class="r">Total</th></tr></thead><tbody>${p.lines.map(l => `<tr><td>${esc((itemOf(l.itemId) || { name: 'Deleted item' }).name)}</td><td class="r">${l.qty}</td><td class="r">${money(l.cost)}</td><td class="r">${money(l.qty * l.cost)}</td></tr>`).join('')}<tr class="grand"><td colspan="3">Total</td><td class="r">${money(t)}</td></tr></tbody></table></section>
      <section class="dsec"><div class="dsec-h">Payments to supplier</div>${p.payments.length ? p.payments.map(y => `<div class="prow"><span>${fmtShort(y.date)} · ${esc(y.method)}</span><b>${money(y.amount)}</b></div>`).join('') : '<p class="muted">No payments yet.</p>'}</section>`;
    },
    actions: () => { const p = P(), a = []; if (p.status === 'ordered') a.push({ label: 'Cancel order', kind: 'ghost danger-t', fn: async () => { if (await confirmDialog({ title: 'Cancel purchase?', msg: `${p.code} will be marked cancelled. Stock is unchanged.`, confirm: 'Cancel order', danger: true })) { p.status = 'cancelled'; changed(); toast('Purchase cancelled'); } } }); if (p.status !== 'cancelled' && poTotal(p) - poPaid(p) > .005) a.push({ label: 'Pay supplier', icon: 'wallet', fn: () => openPOPayment(P()) }); if (p.status === 'ordered') a.push({ label: 'Mark received', kind: 'primary', icon: 'check', fn: () => { receivePO(P(), todayS()); changed(); toast('Stock updated from purchase'); } }); return a; }
  }).el.addEventListener('click', e => { if (e.target.closest('a')) DRAWER && DRAWER.close(true); });
}
PAGES.purchases = {
  cfg() {
    return {
      id: 'purchases', csvName: 'purchases', searchPh: 'Search PO or supplier…', sort: 'date', dir: 'desc', rows: () => DB.purchases, search: p => `${p.code} ${(supOf(p.supplierId) || {}).name}`,
      tabs: [{ k: 'all', l: 'All' }, { k: 'ordered', l: 'Ordered', fn: p => p.status === 'ordered' }, { k: 'received', l: 'Received', fn: p => p.status === 'received' }, { k: 'unpaid', l: 'Unpaid', fn: p => p.status !== 'cancelled' && poTotal(p) - poPaid(p) > .005 }, { k: 'cancelled', l: 'Cancelled', fn: p => p.status === 'cancelled' }],
      filters: [{ k: 'sup', l: 'All suppliers', opts: () => DB.suppliers.map(s => [s.id, s.name]), fn: (p, v) => p.supplierId === v }],
      cols: [
        { k: 'code', label: 'Purchase', sort: p => p.code, render: p => `<span class="mono">${p.code}</span>` }, { k: 'sup', label: 'Supplier', sort: p => (supOf(p.supplierId) || {}).name || '', render: p => `<div class="ident">${avatar((supOf(p.supplierId) || { name: '?' }).name, 28)}<div><b>${esc((supOf(p.supplierId) || { name: 'Deleted supplier' }).name)}</b><small>${p.lines.length} line${p.lines.length > 1 ? 's' : ''} · ${sum(p.lines, l => l.qty)} units</small></div></div>`, csv: p => (supOf(p.supplierId) || {}).name },
        { k: 'date', label: 'Date', sort: p => p.date, render: p => fmtDate(p.date), csv: p => p.date }, { k: 'total', label: 'Total', align: 'right', sort: poTotal, render: p => money(poTotal(p)), csv: poTotal },
        { k: 'paid', label: 'Paid', align: 'right', hide: 'md', sort: poPaid, render: p => money(poPaid(p)), csv: poPaid }, { k: 'pay', label: 'Payment', hide: 'md', render: p => pill(poPay(p)[0], poPay(p)[1], false), csv: p => poPay(p)[0] }, { k: 'status', label: 'Status', sort: p => p.status, render: p => pill(PO_ST[p.status][0], PO_ST[p.status][1]), csv: p => p.status }
      ],
      onRow: id => go('purchases/' + byId(DB.purchases, id).code), menu: p => [{ l: 'View', i: 'eye', fn: () => go('purchases/' + p.code) }, ...(p.status === 'ordered' ? [{ l: 'Mark received', i: 'check', fn: () => { receivePO(p, todayS()); changed(); toast('Stock updated'); } }] : []), ...(p.status !== 'cancelled' && poTotal(p) - poPaid(p) > .005 ? [{ l: 'Pay supplier', i: 'wallet', fn: () => openPOPayment(p) }] : [])],
      emptyIcon: 'cart', emptyTitle: 'No purchases yet', emptyMsg: 'Record stock you order from suppliers to keep cost and levels accurate.', emptyAction: '<button class="btn primary sm" data-newpo>+ New purchase</button>'
    };
  },
  kpis() { const act = DB.purchases.filter(p => p.status !== 'cancelled'); const m = todayS().slice(0, 7); return `<div class="kpis k4"><div class="kpi"><div class="kpi-l">Purchased this month</div><div class="kpi-v">${moneyW(sum(act.filter(p => p.date.startsWith(m)), poTotal))}</div></div><div class="kpi"><div class="kpi-l">Awaiting delivery</div><div class="kpi-v">${DB.purchases.filter(p => p.status === 'ordered').length}</div></div><div class="kpi"><div class="kpi-l">Owed to suppliers</div><div class="kpi-v ${sum(act, p => poTotal(p) - poPaid(p)) > 0 ? 'warn-t' : ''}">${moneyW(sum(act, p => poTotal(p) - poPaid(p)))}</div></div><div class="kpi"><div class="kpi-l">Total orders</div><div class="kpi-v">${DB.purchases.length}</div></div></div>`; },
  render() { return `${pageHeader('Purchases', 'Stock orders from suppliers — receive to update inventory.', `<button class="btn primary" data-newpo>${ic('plus', 15)}New purchase</button>`)}<div id="pKpis"></div><div id="pView"></div>`; },
  mount(root, arg) { this.root = root; this.c = this.cfg(); $('#pKpis', root).innerHTML = this.kpis(); $('#pView', root).innerHTML = listHtml(this.c); listMount(this.c); root.addEventListener('click', e => { if (e.target.closest('[data-newpo]')) openPOForm(); }); if (arg) this.onArg(arg); },
  refresh() { $('#pKpis', this.root).innerHTML = this.kpis(); this.c.redraw(); },
  newPO(ids, sup) { openPOForm(ids || [], sup); },
  onArg(arg) { arg ? openPODrawer(arg) : closeDrawer(); }
};

/* =============== SUPPLIERS =============== */
function openSupplierForm(s, after) {
  const edit = !!s;
  formModal({
    title: edit ? 'Edit supplier' : 'Add supplier', submit: edit ? 'Save changes' : 'Add supplier', values: s || {}, fields: [
      { name: 'name', label: 'Company name', req: true, span: 2 }, { name: 'contact', label: 'Contact person' }, { name: 'phone', label: 'Phone', type: 'tel', req: true }, { name: 'email', label: 'Email', type: 'email' }, { name: 'address', label: 'Address' }, { name: 'notes', label: 'Notes', type: 'textarea', span: 2 }],
    onSubmit: v => { if (edit) { Object.assign(s, v); toast('Supplier updated'); } else { s = { id: uid('s'), ...v }; DB.suppliers.push(s); logAct(`Added supplier ${s.name}`, 'suppliers/' + s.id); toast(`<b>${esc(s.name)}</b> added`); } changed(); after && after(s); }
  });
}
async function deleteSupplier(s) {
  if (DB.purchases.some(p => p.supplierId === s.id)) return toast('This supplier has purchase history and can’t be deleted.', { tone: 'err', ms: 4200 });
  if (await confirmDialog({ title: 'Delete supplier?', msg: `<b>${esc(s.name)}</b> will be removed. Items linked to it will have no preferred supplier.`, confirm: 'Delete', danger: true })) { DB.items.forEach(i => { if (i.supplierId === s.id) i.supplierId = ''; }); DB.suppliers = DB.suppliers.filter(x => x.id !== s.id); closeDrawer(); changed(); toast('Supplier deleted'); }
}
function openSupplierDrawer(id) {
  if (!supOf(id)) { toast('Supplier not found', { tone: 'err' }); quietHash('suppliers'); return; }
  const S_ = () => supOf(id);
  drawer({
    width: 500, onClose: () => quietHash('suppliers'), title: () => esc(S_().name), sub: () => esc(S_().contact || 'Supplier'),
    render: () => {
      const s = S_(), ps = DB.purchases.filter(p => p.supplierId === id).sort((a, b) => b.date.localeCompare(a.date)), its = DB.items.filter(i => i.supplierId === id);
      return `<div class="tiles"><div><small>Orders</small><b>${ps.length}</b></div><div><small>Purchased</small><b>${money(sum(ps.filter(p => p.status !== 'cancelled'), poTotal))}</b></div><div class="${supDue(id) > .005 ? 'warn' : ''}"><small>We owe</small><b>${money(supDue(id))}</b></div><div><small>Items</small><b>${its.length}</b></div></div>
      <section class="dsec"><div class="dsec-h">Contact <button class="lnk" data-a="edit">${ic('edit', 12)}Edit</button></div>${kvList([['Contact', esc(s.contact) || '—'], ['Phone', s.phone ? `<a class="lnk" href="tel:${esc(s.phone)}">${esc(s.phone)}</a>` : '—'], ['Email', s.email ? `<a class="lnk" href="mailto:${esc(s.email)}">${esc(s.email)}</a>` : '—'], ['Address', esc(s.address) || '—'], ['Notes', esc(s.notes) || '—']])}</section>
      <section class="dsec"><div class="dsec-h">Purchase history</div><div class="lrows">${ps.map(p => `<a class="lrow" href="#/purchases/${p.code}"><span><b>${p.code}</b><small>${fmtShort(p.date)} · ${p.lines.length} lines</small></span><span class="lr-r"><b>${money(poTotal(p))}</b>${pill(PO_ST[p.status][0], PO_ST[p.status][1])}</span></a>`).join('') || '<p class="muted">No purchases yet.</p>'}</div></section>
      <section class="dsec"><div class="dsec-h">Items supplied</div>${its.length ? its.map(i => `<a class="lrow" href="#/inventory/${i.id}"><span><b>${esc(i.name)}</b><small>${i.stock} in stock · cost ${money(i.cost)}</small></span>${stockPill(i)}</a>`).join('') : '<p class="muted">No items linked to this supplier.</p>'}</section>`;
    },
    actions: () => [{ label: 'Delete', kind: 'ghost danger-t', icon: 'trash', fn: () => deleteSupplier(S_()) }, { label: 'New purchase', kind: 'primary', icon: 'plus', fn: () => openPOForm([], id) }]
  }).el.addEventListener('click', e => { if (e.target.closest('[data-a=edit]')) openSupplierForm(S_()); if (e.target.closest('a.lrow')) DRAWER && DRAWER.close(true); });
}
PAGES.suppliers = {
  cfg() {
    return {
      id: 'suppliers', csvName: 'suppliers', searchPh: 'Search supplier, contact, phone…', sort: 'name', dir: 'asc', rows: () => DB.suppliers, search: s => `${s.name} ${s.contact} ${s.phone} ${s.email}`,
      tabs: [{ k: 'all', l: 'All' }, { k: 'due', l: 'We owe', fn: s => supDue(s.id) > .005 }],
      cols: [
        { k: 'name', label: 'Supplier', sort: s => s.name.toLowerCase(), render: s => `<div class="ident">${avatar(s.name, 32)}<div><b>${esc(s.name)}</b><small>${esc(s.contact) || '—'}</small></div></div>`, csv: s => s.name }, { k: 'phone', label: 'Phone', render: s => esc(s.phone), sort: s => s.phone },
        { k: 'email', label: 'Email', hide: 'lg', render: s => esc(s.email) || '—', sort: s => s.email }, { k: 'items', label: 'Items', align: 'right', hide: 'md', sort: s => DB.items.filter(i => i.supplierId === s.id).length, render: s => DB.items.filter(i => i.supplierId === s.id).length },
        { k: 'tot', label: 'Total purchased', align: 'right', sort: s => sum(DB.purchases.filter(p => p.supplierId === s.id && p.status !== 'cancelled'), poTotal), render: s => money(sum(DB.purchases.filter(p => p.supplierId === s.id && p.status !== 'cancelled'), poTotal)) },
        { k: 'due', label: 'We owe', align: 'right', sort: s => supDue(s.id), render: s => supDue(s.id) > .005 ? `<b class="bad-t">${money(supDue(s.id))}</b>` : '<span class="muted">—</span>' }
      ],
      onRow: id => go('suppliers/' + id), menu: s => [{ l: 'View', i: 'eye', fn: () => go('suppliers/' + s.id) }, { l: 'New purchase', i: 'cart', fn: () => openPOForm([], s.id) }, { l: 'Edit', i: 'edit', fn: () => openSupplierForm(s) }, '-', { l: 'Delete', i: 'trash', danger: true, fn: () => deleteSupplier(s) }],
      emptyIcon: 'truck', emptyTitle: 'No suppliers yet', emptyMsg: 'Add the vendors you buy parts from.', emptyAction: '<button class="btn primary sm" data-addsup>+ Add supplier</button>'
    };
  },
  render() { return `${pageHeader('Suppliers', 'Vendors you buy parts and accessories from.', `<button class="btn primary" data-addsup>${ic('plus', 15)}Add supplier</button>`)}<div id="sView"></div>`; },
  mount(root, arg) { this.root = root; this.c = this.cfg(); $('#sView', root).innerHTML = listHtml(this.c); listMount(this.c); root.addEventListener('click', e => { if (e.target.closest('[data-addsup]')) openSupplierForm(); }); if (arg) this.onArg(arg); },
  refresh() { this.c.redraw(); }, onArg(arg) { arg ? openSupplierDrawer(arg) : closeDrawer(); }
};
