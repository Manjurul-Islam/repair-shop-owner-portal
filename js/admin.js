'use strict';
/* =============== STAFF =============== */
const genPw = () => { const c = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = ''; const r = crypto.getRandomValues(new Uint32Array(10)); r.forEach(n => s += c[n % c.length]); return s + '7'; };
const roleTone = { owner: 'blue', manager: 'blue', technician: 'blue', cashier: 'blue' };
const canEditUser = u => USER.id !== u.id && u.role !== 'owner' && (USER.role === 'owner' || (USER.role === 'manager' && u.role !== 'manager'));
function showCreds(u, pw, title = 'Share these sign-in details') {
  modal({ title, size: 'sm', body: `<p class="muted-p">Share securely with <b>${esc(u.name)}</b>. For safety, this password is shown only once.</p><div class="creds"><div><small>Email</small><b>${esc(u.email)}</b></div><div><small>Temporary password</small><b class="mono">${esc(pw)}</b></div></div>`, actions: [{ label: 'Copy details', fn: () => { navigator.clipboard && navigator.clipboard.writeText(`Email: ${u.email}\nPassword: ${pw}`); toast('Copied'); } }, { label: 'Done', kind: 'primary', fn: h => h.close() }] });
}
function openStaffForm(u) {
  const edit = !!u; const roles = Object.entries(ROLES).filter(([k]) => k !== 'owner' && (USER.role === 'owner' || k !== 'manager')).map(([k, v]) => [k, v.l]);
  const f = [{ name: 'name', label: 'Full name', req: true, span: 2 }, { name: 'email', label: 'Email (used to sign in)', type: 'email', req: true, ac: 'off', readonly: edit }, { name: 'phone', label: 'Phone', type: 'tel' }, { name: 'role', label: 'Role', type: 'select', options: roles, span: edit ? 1 : 2 }];
  if (edit) f.push({ name: 'status', label: 'Status', type: 'select', options: [['active', 'Active'], ['inactive', 'Deactivated. Can’t sign in']] });
  else f.push({ name: 'password', label: 'Temporary password', req: true, span: 2, ph: 'At least 8 characters', hint: '<button type="button" class="lnk" data-gen>Generate a strong password</button>' });
  formModal({
    title: edit ? 'Edit staff member' : 'Add staff member', sub: edit ? '' : 'They can sign in immediately with these details.', submit: edit ? 'Save changes' : 'Add staff', values: u || { role: 'technician' }, fields: f,
    validate: v => { const e = {}; if (!edit) { if (getUsers().some(x => x.email === v.email.toLowerCase())) e.email = 'This email is already registered'; if ((v.password || '').length < 8) e.password = 'At least 8 characters'; } return e; },
    onMount: (h, form) => { const g = $('[data-gen]', form); g && (g.onclick = () => { form.elements.password.value = genPw(); form.elements.password.type = 'text'; }); },
    onSubmit: async v => {
      if (edit) { Object.assign(u, { name: v.name, phone: v.phone, role: v.role, status: v.status }); saveUser(u); logAct(`Updated staff ${u.name}`, 'staff'); changed(); toast('Staff updated'); }
      else { const nu = await makeUser({ name: v.name, email: v.email, password: v.password, role: v.role, wsId: DB.id, phone: v.phone }); saveUser(nu); logAct(`Added staff ${nu.name} (${ROLES[nu.role].l})`, 'staff'); changed(); showCreds(nu, v.password); }
    }
  });
}
function openResetPw(u) {
  formModal({ title: `Reset password · ${esc(u.name)}`, size: 'sm', submit: 'Set password', values: { password: genPw() }, fields: [{ name: 'password', label: 'New temporary password', req: true, span: 2, hint: 'They can change it under Settings → Account.' }], validate: v => (v.password || '').length < 8 ? { password: 'At least 8 characters' } : {}, onSubmit: async v => { u.salt = uid('s'); u.hash = await hashPw(v.password, u.salt); u.failed = 0; u.lockUntil = 0; saveUser(u); toast('Password reset'); showCreds(u, v.password, 'Password reset'); } });
}
async function removeStaff(u) {
  const hasHistory = DB.jobs.some(j => j.techId === u.id);
  if (await confirmDialog({ title: hasHistory ? 'Deactivate staff member?' : 'Remove staff member?', msg: hasHistory ? `<b>${esc(u.name)}</b> has repair history, so the account will be deactivated (they can no longer sign in) and history is kept.` : `<b>${esc(u.name)}</b> will be removed permanently.`, confirm: hasHistory ? 'Deactivate' : 'Remove', danger: true })) {
    if (hasHistory) { u.status = 'inactive'; saveUser(u); } else setUsers(getUsers().filter(x => x.id !== u.id)); changed(); toast(hasHistory ? 'Staff deactivated' : 'Staff removed');
  }
}
PAGES.staff = {
  cfg() {
    const m30 = addDays(todayS(), -30);
    return {
      id: 'staff', csvName: 'staff', searchPh: 'Search staff…', sort: 'name', dir: 'asc', rows: () => wsUsers(), search: u => `${u.name} ${u.email} ${ROLES[u.role].l} ${u.phone}`,
      tabs: [{ k: 'all', l: 'All' }, { k: 'active', l: 'Active', fn: u => u.status !== 'inactive' }, { k: 'inactive', l: 'Deactivated', fn: u => u.status === 'inactive' }],
      filters: [{ k: 'role', l: 'All roles', opts: () => Object.entries(ROLES).map(([k, v]) => [k, v.l]), fn: (u, v) => u.role === v }],
      cols: [
        { k: 'name', label: 'Team member', sort: u => u.name.toLowerCase(), render: u => `<div class="ident">${avatar(u.name, 32)}<div><b>${esc(u.name)}${u.id === USER.id ? ' <span class="mini-tag">You</span>' : ''}</b><small>${esc(u.email)}</small></div></div>`, csv: u => u.name },
        { k: 'role', label: 'Role', sort: u => u.role, render: u => pill(ROLES[u.role].l, roleTone[u.role], false), csv: u => u.role }, { k: 'phone', label: 'Phone', hide: 'md', render: u => esc(u.phone) || '—' },
        { k: 'open', label: 'Open jobs', align: 'right', hide: 'md', sort: u => DB.jobs.filter(j => j.techId === u.id && isOpen(j)).length, render: u => DB.jobs.filter(j => j.techId === u.id && isOpen(j)).length },
        { k: 'del', label: 'Delivered (30d)', align: 'right', hide: 'lg', sort: u => DB.jobs.filter(j => j.techId === u.id && j.deliveredAt >= m30).length, render: u => DB.jobs.filter(j => j.techId === u.id && j.deliveredAt >= m30).length },
        { k: 'last', label: 'Last sign-in', hide: 'lg', sort: u => u.lastLogin || 0, render: u => u.lastLogin ? ago(u.lastLogin) : '<span class="muted">Never</span>' }, { k: 'status', label: 'Status', sort: u => u.status, render: u => u.status === 'inactive' ? pill('Deactivated', 'grey') : pill('Active', 'green'), csv: u => u.status }
      ],
      onRow: id => { const u = getUsers().find(x => x.id === id); canEditUser(u) ? openStaffForm(u) : toast(u.id === USER.id ? 'Edit your own details under Settings → Account' : 'Owner accounts can’t be edited here'); },
      menu: u => canEditUser(u) ? [{ l: 'Edit', i: 'edit', fn: () => openStaffForm(u) }, { l: 'Reset password', i: 'lock', fn: () => openResetPw(u) }, { l: u.status === 'inactive' ? 'Reactivate' : 'Deactivate', i: 'user', fn: () => { u.status = u.status === 'inactive' ? 'active' : 'inactive'; saveUser(u); changed(); toast(u.status === 'inactive' ? 'Deactivated' : 'Reactivated'); } }, '-', { l: 'Remove', i: 'trash', danger: true, fn: () => removeStaff(u) }] : [{ l: 'Not editable', disabled: true }],
      emptyIcon: 'users', emptyTitle: 'No team members'
    };
  },
  render() {
    return `${pageHeader('Staff', 'Team accounts and what each role can do.', `<button class="btn primary" data-addstaff>${ic('plus', 15)}Add staff</button>`)}<div id="stView"></div>
    <section class="card roles"><div class="card-h"><b>Role permissions</b></div><div class="tbl-wrap"><table class="tbl matrix"><thead><tr><th>Area</th>${Object.values(ROLES).map(r => `<th class="c">${r.l}</th>`).join('')}</tr></thead><tbody>${NAV.filter(n => n.k !== 'dashboard').map(n => `<tr><td>${n.l}</td>${Object.keys(ROLES).map(r => `<td class="c">${n.r.includes(r) ? `<span class="ok">${ic('check', 14)}</span>` : '<span class="no">—</span>'}</td>`).join('')}</tr>`).join('')}<tr><td>Profit & revenue figures</td>${Object.keys(ROLES).map(r => `<td class="c">${['owner', 'manager'].includes(r) ? `<span class="ok">${ic('check', 14)}</span>` : '<span class="no">—</span>'}</td>`).join('')}</tr></tbody></table></div></section>`;
  },
  mount(root) { this.root = root; this.c = this.cfg(); $('#stView', root).innerHTML = listHtml(this.c); listMount(this.c); root.addEventListener('click', e => { if (e.target.closest('[data-addstaff]')) openStaffForm(); }); },
  refresh() { this.c.redraw(); }, onArg() { }
};

/* =============== SETTINGS =============== */
const SET = { tab: null };
function inline(id, fields, values, label = 'Save changes') { return `<form id="${id}" class="fgrid inline-f" novalidate>${fields.map(f => fieldHtml(f, values)).join('')}<div class="span2 f-actions"><button class="btn primary" type="submit">${label}</button></div></form>`; }
PAGES.settings = {
  tabs() { const t = [['account', 'Account', 'user']]; if (USER.role === 'owner') t.unshift(['shop', 'Shop & invoices', 'building'], ['branches', 'Branches', 'mapPin'], ['services', 'Services & prices', 'tag'], ['website', 'Website', 'eye'], ['ai', 'AI assistant', 'aiBeautify']); if (USER.role === 'owner') t.push(['data', 'Data & backup', 'download'], ['danger', 'Danger zone', 'alert']); return t; },
  render() { const t = this.tabs(); if (!SET.tab || !t.find(x => x[0] === SET.tab)) SET.tab = t[0][0]; return `${pageHeader('Settings', 'Your workspace, account and data.')}<div class="set"><nav class="set-nav">${t.map(([k, l, i]) => `<button class="${SET.tab === k ? 'on' : ''}" data-st="${k}">${ic(i, 16)}${l}</button>`).join('')}</nav><div class="set-body" id="setBody"></div></div>`; },
  mount(root) { this.root = root; root.addEventListener('click', e => { const b = e.target.closest('[data-st]'); if (b) this.tab(b.dataset.st); }); this.draw(); },
  tab(k) { if (!this.root || !this.root.isConnected) return; if (!this.tabs().find(x => x[0] === k)) return; SET.tab = k; $$('[data-st]', this.root).forEach(b => b.classList.toggle('on', b.dataset.st === k)); this.draw(); },
  refresh() { },
  draw() {
    const el = $('#setBody', this.root), S = DB.settings; const k = SET.tab; let h = '';
    if (k === 'shop') {
      h = `<section class="card pad"><h3>Shop profile</h3><p class="muted-p">Shown on invoices, receipts and job slips.</p>${inline('fShop', [{ name: 'shop', label: 'Shop name', req: true, span: 2 }, { name: 'phone', label: 'Phone' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'address', label: 'Address', span: 2 }, { name: 'currency', label: 'Currency symbol', hint: 'Applied everywhere, e.g. ৳, $, ₹' }, { name: 'invPrefix', label: 'Invoice prefix', hint: 'e.g. INV → INV-0123' }, { name: 'warrantyDays', label: 'Fallback warranty (days)', type: 'number', min: 0, step: '1', hint: 'Only for jobs not linked to a service. Service warranties are set under Services & prices.' }, { name: 'footer', label: 'Invoice footer note', type: 'textarea', span: 2, rows: 2 }], S)}</section>`;
    } else if (k === 'branches') {
      h = `<section class="card pad"><h3>Branches</h3><p class="muted-p">Internal names filter jobs, sales and expenses. Public name, phone, address and landmark appear on the website’s Visit section, footer and booking flow.</p><div class="brlist">${S.branches.map((b, i) => `<div class="br-card"><div class="brrow"><input class="inp" value="${esc(b)}" data-br="${i}" aria-label="Internal branch name"><button class="icon-btn" data-brdel="${i}" aria-label="Remove branch" ${S.branches.length < 2 ? 'disabled' : ''}>${ic('trash', 15)}</button></div>${branchInfoHtml(b)}</div>`).join('')}</div><div class="brrow"><input class="inp" id="newBr" placeholder="New branch name"><button class="btn" data-bradd>${ic('plus', 14)}Add branch</button></div></section>`;
    } else if (k === 'services') { h = servicesPanel();
    } else if (k === 'website') { h = websitePanel();
    } else if (k === 'ai') { h = aiSettingsPanel();
    } else if (k === 'account') {
      h = `<section class="card pad"><h3>Profile</h3><p class="muted-p">Signed in as <b>${esc(USER.email)}</b> · ${ROLES[USER.role].l}</p>${inline('fProf', [{ name: 'name', label: 'Full name', req: true }, { name: 'phone', label: 'Phone', type: 'tel' }], USER)}</section>
      <section class="card pad"><h3>Change password</h3><p class="muted-p">Use at least 8 characters with a number.</p><form id="fPw" class="fgrid inline-f" novalidate><div class="field span2" data-f="cur"><label>Current password</label><input class="inp" type="password" name="cur" autocomplete="current-password"><div class="err"></div></div><div class="field" data-f="np"><label>New password</label><input class="inp" type="password" name="np" autocomplete="new-password"><div class="err"></div></div><div class="field" data-f="np2"><label>Confirm new password</label><input class="inp" type="password" name="np2" autocomplete="new-password"><div class="err"></div></div><div class="span2 f-actions"><button class="btn primary" type="submit">Update password</button></div></form></section>
      <section class="card pad"><h3>Session</h3><p class="muted-p">Last sign-in ${USER.lastLogin ? fmtTs(USER.lastLogin) : '—'}.</p><button class="btn" data-logout>${ic('logout', 15)}Sign out</button></section>`;
    } else if (k === 'data') {
      h = `<section class="card pad"><h3>Backup & restore</h3><p class="muted-p">Everything lives ${document.documentElement.classList.contains('is-app') ? 'on this device' : 'in this browser'}. Export a backup regularly.</p><div class="btn-row"><button class="btn" data-export>${ic('download', 15)}Export workspace (JSON)</button><label class="btn file">${ic('upload', 15)}Import backup<input type="file" accept="application/json" hidden id="importFile"></label></div></section>
      <section class="card pad"><h3>Sample data</h3><p class="muted-p">Fill the workspace with ~2 months of realistic jobs, sales, stock and expenses for exploring.</p><button class="btn" data-sample ${DB.jobs.length ? 'disabled' : ''}>${ic('zap', 15)}Load sample data</button>${DB.jobs.length ? '<p class="hint">Available only on an empty workspace.</p>' : ''}</section>
      <section class="card pad"><h3>Clear business data</h3><p class="muted-p">Removes all jobs, customers, stock, sales, invoices, expenses and warranties. Staff and settings are kept.</p><button class="btn danger-o" data-clear>${ic('trash', 15)}Clear all data…</button></section>`;
    } else if (k === 'danger') {
      h = `<section class="card pad danger-zone"><h3>Delete workspace</h3><p class="muted-p">Permanently deletes this workspace, all data and every staff account. This cannot be undone.</p><button class="btn danger-o" data-delws>${ic('trash', 15)}Delete workspace…</button></section>`;
    }
    el.innerHTML = h; this.bind(); if (k === 'ai') aiBindSettings(this.root);
  },
  bind() {
    const root = this.root; const fe = (f, n, m) => setErr(f, n, m);
    const submit = (id, fn) => { const f = $('#' + id, root); f && f.addEventListener('submit', e => { e.preventDefault(); fn(f, collectForm(f, f.__fields || [])); }); };
    const shopF = $('#fShop', root);
    if (shopF) shopF.addEventListener('submit', e => { e.preventDefault(); const v = Object.fromEntries(new FormData(shopF)); if (!v.shop.trim()) return fe(shopF, 'shop', 'Required'); Object.assign(DB.settings, { shop: v.shop.trim(), phone: v.phone.trim(), email: v.email.trim(), address: v.address.trim(), currency: v.currency.trim() || '৳', invPrefix: (v.invPrefix.trim() || 'INV').toUpperCase(), warrantyDays: +v.warrantyDays || 0, footer: v.footer.trim() }); changed(); toast('Settings saved'); });
    const prof = $('#fProf', root);
    if (prof) prof.addEventListener('submit', e => { e.preventDefault(); const v = Object.fromEntries(new FormData(prof)); if (!v.name.trim()) return fe(prof, 'name', 'Required'); USER.name = v.name.trim(); USER.phone = v.phone.trim(); saveUser(USER); changed(); toast('Profile updated'); });
    const pw = $('#fPw', root);
    if (pw) pw.addEventListener('submit', async e => {
      e.preventDefault(); const v = Object.fromEntries(new FormData(pw)); ['cur', 'np', 'np2'].forEach(n => fe(pw, n, '')); let bad = false;
      if (!v.cur) { fe(pw, 'cur', 'Enter your current password'); bad = true; } if (v.np.length < 8 || !/\d/.test(v.np)) { fe(pw, 'np', '8+ characters including a number'); bad = true; } if (v.np !== v.np2) { fe(pw, 'np2', 'Passwords don’t match'); bad = true; } if (bad) return;
      if (await hashPw(v.cur, USER.salt) !== USER.hash) return fe(pw, 'cur', 'Current password is incorrect');
      USER.salt = uid('s'); USER.hash = await hashPw(v.np, USER.salt); saveUser(USER); pw.reset(); toast('Password updated');
    });
    $$('[data-br]', root).forEach(i => i.addEventListener('change', () => { const v = i.value.trim(); const idx = +i.dataset.br; const old = DB.settings.branches[idx]; if (!v) { i.value = old; return; } if (DB.settings.branches.some((b, j) => j !== idx && b === v)) { i.value = old; return toast('Branch name already exists', { tone: 'err' }); } DB.settings.branches[idx] = v; DB.settings.branchInfo[v] = DB.settings.branchInfo[old] || branchInfo(old); delete DB.settings.branchInfo[old]; DB.jobs.forEach(j => j.branch === old && (j.branch = v)); DB.sales.forEach(j => j.branch === old && (j.branch = v)); DB.invoices.forEach(j => j.branch === old && (j.branch = v)); DB.expenses.forEach(j => j.branch === old && (j.branch = v)); DB.payments.forEach(j => j.branch === old && (j.branch = v)); changed(); this.draw(); toast('Branch renamed'); }));
    $$('[data-brdel]', root).forEach(b => b.addEventListener('click', async () => { const i = +b.dataset.brdel, name = DB.settings.branches[i]; if (DB.settings.branches.length < 2) return; if (await confirmDialog({ title: 'Remove branch?', msg: `<b>${esc(name)}</b> will be removed. Existing records are moved to <b>${esc(DB.settings.branches[i === 0 ? 1 : 0])}</b>.`, confirm: 'Remove', danger: true })) { const to = DB.settings.branches[i === 0 ? 1 : 0]; [DB.jobs, DB.sales, DB.invoices, DB.expenses, DB.payments].forEach(l => l.forEach(x => x.branch === name && (x.branch = to))); DB.settings.branches.splice(i, 1); delete DB.settings.branchInfo[name]; changed(); this.draw(); toast('Branch removed'); } }));
    const addBr = $('[data-bradd]', root); if (addBr) { const add = () => { const inp = $('#newBr', root), v = inp.value.trim(); if (!v) return inp.focus(); if (DB.settings.branches.includes(v)) return toast('Branch already exists', { tone: 'err' }); DB.settings.branches.push(v); DB.settings.branchInfo[v] = { label: v, addr: '', phone: DB.settings.phone || '', near: '' }; changed(); this.draw(); toast('Branch added'); }; addBr.onclick = add; $('#newBr', root).addEventListener('keydown', e => e.key === 'Enter' && add()); }
    bindServices(root, () => this.draw()); bindWebsite(root, () => this.draw()); bindBranchInfo(root);
    const lo = $('[data-logout]', root); lo && (lo.onclick = () => logout('Signed out'));
    const ex = $('[data-export]', root); ex && (ex.onclick = () => { saveNow(); downloadFile(`${DB.settings.shop.replace(/\W+/g, '-').toLowerCase()}-backup-${todayS()}.json`, JSON.stringify({ app: 'quickfix', version: 1, exportedAt: new Date().toISOString(), data: DB }, null, 1), 'application/json'); toast('Backup downloaded'); });
    const imp = $('#importFile', root); imp && imp.addEventListener('change', async e => {
      const file = e.target.files[0]; if (!file) return; let j; try { j = JSON.parse(await file.text()); } catch (er) { return toast('That file is not valid JSON', { tone: 'err' }); }
      const d = j && j.app === 'quickfix' ? j.data : null; if (!d || !d.settings || !Array.isArray(d.jobs) || !Array.isArray(d.customers)) return toast('Not a Benchly backup file', { tone: 'err' });
      if (await confirmDialog({ title: 'Replace workspace data?', msg: `Importing <b>${esc(file.name)}</b> will replace everything in this workspace (${d.jobs.length} jobs, ${d.customers.length} customers). Staff accounts are not changed.`, confirm: 'Import & replace', danger: true })) { d.id = DB.id; Object.assign(DB, newDB('x'), d); DB.id = d.id; saveNow(); toast('Backup restored'); changed(); this.draw(); }
    });
    const sm = $('[data-sample]', root); sm && (sm.onclick = async () => { sm.disabled = true; sm.textContent = 'Loading…'; await addSampleData(DB, USER); changed(); this.draw(); toast('Sample data loaded'); });
    const cl = $('[data-clear]', root); cl && (cl.onclick = () => typeToConfirm('CLEAR', 'Clear all business data', 'This removes every job, customer, item, sale, invoice, expense and warranty.', () => { Object.assign(DB, { counters: {}, customers: [], jobs: [], items: [], suppliers: [], purchases: [], sales: [], invoices: [], payments: [], expenses: [], warranties: [], moves: [], activity: [], notifRead: [] }); changed(); toast('All business data cleared'); this.draw(); }));
    const dw = $('[data-delws]', root); dw && (dw.onclick = () => typeToConfirm(DB.settings.shop, 'Delete workspace', 'This deletes the workspace and every staff account, and signs you out.', () => { const id = DB.id; setUsers(getUsers().filter(u => u.wsId !== id)); LS.del('qf:ws:' + id); logout('Workspace deleted'); }));
  }
};
function typeToConfirm(word, title, msg, fn) {
  const h = modal({ title, size: 'sm', body: `<p class="muted-p">${msg}</p><div class="field"><label>Type <b>${esc(word)}</b> to confirm</label><input class="inp" id="ttc" autocomplete="off"></div>`, actions: [{ label: 'Cancel', kind: 'ghost', fn: h => h.close() }, { label: 'Confirm', kind: 'danger', fn: h => { if ($('#ttc', h.el).value.trim() !== word) return setErr(h.el, '', '') || $('#ttc', h.el).classList.add('bad-i'); h.close(); fn(); } }] });
  $('#ttc', h.el).addEventListener('input', e => e.target.classList.remove('bad-i'));
}
