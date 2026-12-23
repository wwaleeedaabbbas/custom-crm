import { SETUPS, ROLES, SCENARIOS, SAMPLE_CSV, newCrm, setupOf, act, unmetGates, stats, search, previewImport, money, runStep } from './engine.js';
import { aiStatus, aiCall } from './ai-client.js';
import { factsFor, checkedFields } from './ai-rules.js';

const $ = (id) => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, reduce ? 0 : ms));

// tiny DOM builder: text always goes in as text, never as HTML
const h = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const k of kids.flat(Infinity)) { if (k == null || k === false) continue; e.append(k.nodeType ? k : document.createTextNode(String(k))); }
  return e;
};

const COLOURS = [['#c62828', '#fdecec', 'Red'], ['#1f5fbf', '#e8f0fc', 'Blue'], ['#1f7a5a', '#e5f4ee', 'Green']];
const SAMPLE_QUOTE = 'QUOTE\nClient: Bayview Clinics\nAttn: Dr. Amara Okafor\namara@bayview.example\nTotal fee: $27,500';
let S = newCrm(), role = 'member', sel = 'e1', tab = 'overview', toast = null, gtoast = null, accent = 0, imp = null, rejecting = null;
let token = 0, drafts = {}, focusKey = null, checked = {};
const rec = () => S.records.find((r) => r.id === sel);

// ---- left column
function renderControls() {
  $('setups').replaceChildren(...Object.values(SETUPS).map((st) => h('button', { type: 'button', class: 'pxd-role', 'aria-pressed': String(S.setupId === st.id), onclick: () => switchSetup(st.id) }, h('strong', null, st.business), h('span', null, `Records are called ${st.records}`))));
  $('roles').replaceChildren(...Object.entries(ROLES).map(([id, name]) => h('button', { type: 'button', class: 'pxd-role', 'aria-pressed': String(role === id), onclick: () => { stopWalk(); role = id; toast = null; render(); } }, h('strong', null, name), h('span', null, id === 'manager' ? 'Can approve or reject' : 'Cannot approve'))));
  $('role-note').textContent = role === 'manager' ? 'A manager can approve pricing and other sign-offs.' : 'A team member can request an approval but cannot give one.';
  $('swatches').replaceChildren(...COLOURS.map(([c, , name], i) => h('button', { type: 'button', class: 'pxd-sw', style: `background:${c}`, 'aria-label': name + ' brand colour', 'aria-pressed': String(accent === i), onclick: () => { accent = i; render(); } })));
  $('scenarios').replaceChildren(...SCENARIOS.map((sc) => h('button', { type: 'button', class: 'pxd-record', onclick: () => walk(sc) }, h('strong', null, sc.title), h('span', null, sc.blurb))));
}
function switchSetup(id) { stopWalk(); S = newCrm(id); sel = S.records[0].id; tab = 'overview'; toast = gtoast = null; imp = null; drafts = {}; rejecting = null; render(); }

// ---- helpers
let caretPos = null;
function field(key, props, tag = 'input', onType) {
  const el = h(tag, { ...props, 'data-key': key, oninput: (e) => { drafts[key] = e.target.value; focusKey = key; if (onType) { caretPos = e.target.selectionStart; onType(); } }, onfocus: () => { focusKey = key; }, onblur: () => { if (focusKey === key) focusKey = null; } });
  el.value = drafts[key] ?? ''; return el;
}
function doAct(action, payload, after) {
  const r = act(S, role, action, { id: sel, ...payload }); toast = { ok: r.ok, text: r.ok ? r.message : r.reason }; if (r.ok) after?.(); render(); return r;
}
function submit(key, action, payloadOf, after) {
  const v = (drafts[key] || '').trim(); const r = act(S, role, action, { id: sel, ...payloadOf(v) });
  toast = { ok: r.ok, text: r.ok ? r.message : r.reason }; if (r.ok) { drafts[key] = ''; after?.(); } render();
}
// field edits are held as drafts until saved; Move saves them first so a click is never lost
function pendingEdits() { const r = rec(); if (!r) return []; return setupOf(S).fields.filter(([k]) => { const d = drafts[`${r.id}:${k}`]; return d !== undefined && d !== String(r.fields[k] ?? ''); }); }
function saveEdits() {
  const r = rec(); let last = null, count = 0;
  for (const [k] of pendingEdits()) { const res = act(S, role, 'edit', { id: r.id, key: k, value: drafts[`${r.id}:${k}`] }); if (res.ok) { delete drafts[`${r.id}:${k}`]; count++; } else { last = res; break; } }
  return { last, count };
}
let AI = { live: false }, busy = '';
async function aiSummary() {
  const id = sel, state = S, r = rec(); busy = 'summary'; render();
  try {
    const out = await aiCall({ task: 'summary', facts: factsFor(S, r) }); const text = String(out.result.summary || '').trim().slice(0, 700); if (!text) throw new Error('empty');
    if (S === state && act(S, role, 'summarise', { id }).ok) { const x = S.records.find((y) => y.id === id); x.summary.text = text; x.summary.from = out.provider; }
  } catch { if (S === state) { act(S, role, 'summarise', { id }); toast = { ok: false, text: 'The AI is not available, so this draft uses the built-in template.' }; } }
  busy = ''; render();
}
async function aiRead() {
  const id = sel, state = S, text = (drafts.extract || '').trim(); if (text.length < 10 || text.length > 4000) return submit('extract', 'extract', (v) => ({ text: v }));
  busy = 'extract'; checked = {}; render();
  try {
    const out = await aiCall({ task: 'extract', text }); const found = checkedFields(out.result, text, setupOf(state).fields.map(([k]) => k)); if (!found.length) throw new Error('none');
    if (S === state) { S.records.find((y) => y.id === id).pending = found; drafts.extract = ''; toast = { ok: true, text: `${out.provider} found ${found.length} field${found.length > 1 ? 's' : ''}, each quoted from your text. Review before applying.` }; }
  } catch { if (S === state) { const r = act(S, role, 'extract', { id, text }); toast = { ok: r.ok, text: r.ok ? `Read with built-in patterns. ${r.message}` : r.reason }; if (r.ok) drafts.extract = ''; } }
  busy = ''; render();
}
const chip = (cls, text) => h('span', { class: 'cr-chip ' + cls }, text);

// ---- render
function render() {
  const setup = setupOf(S), st = stats(S), r = rec();
  const crm = $('crm'); crm.style.setProperty('--accent', COLOURS[accent][0]); crm.style.setProperty('--accent-soft', COLOURS[accent][1]);
  const q = (drafts.search || '').trim(); const results = q ? search(S, q) : null;
  const edits = pendingEdits();
  crm.replaceChildren(...[
    h('div', { class: 'cr-top' },
      h('div', { class: 'cr-logo', 'aria-hidden': 'true' }, setup.business[0]),
      h('div', { class: 'cr-brand' }, h('strong', null, setup.business), h('span', null, `${setup.records} · pipeline`)),
      h('span', { class: 'cr-ai', style: 'font-size:12px;font-weight:600;padding:3px 9px;border-radius:99px;border:1px solid currentColor' }, AI.live ? `AI on · ${AI.label}` : 'AI off · built-in rules'),
      h('div', { class: 'cr-stat' }, h('b', null, money(st.open)), 'open pipeline'),
      h('div', { class: 'cr-stat' }, h('b', null, st.total), setup.records.toLowerCase()),
      h('div', { class: 'cr-search' }, field('search', { type: 'search', placeholder: `Search ${setup.records.toLowerCase()}, notes, fees…`, 'aria-label': 'Search records', autocomplete: 'off' }, 'input', render),
        results ? h('div', { class: 'cr-results', role: 'region', 'aria-label': 'Search results' }, results.length ? results.map((x) => h('button', { type: 'button', onclick: () => { sel = x.id; tab = 'overview'; drafts.search = ''; toast = null; render(); } }, h('strong', null, x.name), ` · ${x.stage}`, x.why.map((w) => h('small', null, w)))) : h('p', null, 'Nothing found.')) : null),
      h('button', { type: 'button', class: 'cr-btn', onclick: () => { imp = imp ? null : { csv: SAMPLE_CSV, preview: null }; gtoast = null; render(); } }, imp ? 'Close import' : 'Import data')),
    h('div', { class: 'cr-tools' }, 'Connected tools:', ['Email', 'Calendar', 'Billing', 'E-signature'].map((t) => h('span', { class: 'cr-tool' }, `${t} (sample)`))),
    S.notifications.length ? h('p', { class: 'cr-notes' }, 'Workflow notification: ', S.notifications[0].text, ` (${S.notifications[0].record})`) : null,
    gtoast ? h('div', { class: 'cr-toast ' + (gtoast.ok ? 'ok' : 'bad'), role: 'status' }, gtoast.text) : null,
    imp ? importPanel() : null,
    h('div', { class: 'cr-board', role: 'list', 'aria-label': 'Pipeline' }, setup.stages.map((name, i) => h('div', { class: 'cr-col', role: 'listitem' },
      h('h3', null, name, h('span', null, `${st.perStage[i].count} · ${money(st.perStage[i].value)}`)),
      S.records.filter((x) => x.stage === i).map((x) => card(x, setup, i))))),
    h('div', { class: 'cr-detail' }, r ? detail(r, setup, edits) : h('div', { class: 'cr-body' }, h('p', { class: 'cr-empty' }, 'Select a record on the board to see it.'))),
  ].filter(Boolean));
  renderControls();
  if (focusKey) { const el = document.querySelector(`[data-key="${CSS.escape(focusKey)}"]`); if (el) { el.focus(); const n = caretPos ?? el.value.length; el.setSelectionRange?.(n, n); caretPos = null; } }
}

function card(x, setup, i) {
  const next = setup.stages[i + 1]; const unmet = next ? unmetGates(S, x, next) : null;
  const pend = x.approvals.filter((a) => a.status === 'pending' && !a.superseded).length;
  return h('button', { type: 'button', class: 'cr-card', 'aria-pressed': String(sel === x.id), onclick: () => { sel = x.id; tab = 'overview'; toast = null; rejecting = null; render(); } },
    h('strong', null, x.name), h('small', null, `${x.owner} · ${money(x.fields.value)}`),
    h('div', { class: 'cr-badges' },
      pend ? h('span', { class: 'cr-badge warn' }, 'Needs approval') : null,
      x.signature !== 'none' ? h('span', { class: 'cr-badge ' + (x.signature === 'signed' ? 'good' : 'warn') }, x.signature === 'signed' ? 'Signed' : 'Out for signature') : null,
      next ? h('span', { class: 'cr-badge ' + (unmet.length ? '' : 'good') }, unmet.length ? `${unmet.length} to do for ${next}` : `Ready for ${next}`) : null));
}

function importPanel() {
  const p = imp.preview;
  return h('div', { class: 'cr-import' }, h('h3', null, 'Bring in your existing data'),
    h('p', { class: 'cr-hint', style: 'margin:0 0 8px' }, 'Paste rows from a spreadsheet export (CSV). Columns are matched by name, and every row is checked before anything is imported.'),
    (() => { const t = h('textarea', { 'aria-label': 'CSV data', spellcheck: 'false', oninput: (e) => { imp.csv = e.target.value; imp.preview = null; } }); t.value = imp.csv; return t; })(),
    h('div', { class: 'cr-actions' }, h('button', { type: 'button', class: 'cr-btn', onclick: () => { const pv = previewImport(S, imp.csv); if (pv.error) { gtoast = { ok: false, text: pv.error }; imp.preview = null; } else { gtoast = null; imp.preview = pv; } render(); } }, 'Preview'),
      h('button', { type: 'button', class: 'cr-btn ghost', onclick: () => { imp.csv = SAMPLE_CSV; imp.preview = null; render(); } }, 'Use the sample file')),
    p ? [h('p', { class: 'cr-hint' }, `Mapped columns: ${p.mapped.join(', ')}. ${p.counts.ok} ready, ${p.counts.invalid} with problems, ${p.counts.duplicate} duplicate${p.counts.duplicate === 1 ? '' : 's'}.`),
      h('div', { class: 'cr-scroll' }, h('table', { class: 'cr-table' }, h('thead', null, h('tr', null, ['Row', 'Client', 'Result', 'Notes'].map((c) => h('th', null, c)))),
        h('tbody', null, p.rows.map((r) => h('tr', null, h('td', null, r.n), h('td', null, r.data.client || '(empty)'), h('td', null, chip(r.status === 'ok' ? 'approved' : r.status === 'duplicate' ? 'pending' : 'rejected', r.status === 'ok' ? 'Ready' : r.status === 'duplicate' ? 'Duplicate' : 'Problem')), h('td', null, r.reasons.join('; ') || '-')))))),
      h('div', { class: 'cr-actions' }, h('button', { type: 'button', class: 'cr-btn', disabled: !p.counts.ok, onclick: () => { const r = act(S, role, 'commitImport', { preview: p }); gtoast = { ok: r.ok, text: r.ok ? r.message : r.reason }; if (r.ok) imp = null; render(); } }, `Import ${p.counts.ok} clean row${p.counts.ok === 1 ? '' : 's'}`))] : null);
}

function detail(r, setup, edits) {
  const open = r.tasks.filter((t) => !t.done).length, pend = r.approvals.filter((a) => a.status === 'pending' && !a.superseded).length;
  const tabs = [['overview', 'Overview'], ['tasks', 'Tasks', open], ['documents', 'Documents'], ['approvals', 'Approvals', pend], ['history', 'History'], ['notes', 'Notes']];
  const next = setup.stages[r.stage + 1];
  return [
    h('div', { class: 'cr-dhead' },
      h('div', { style: 'flex:1 1 260px' }, h('h2', null, r.name), h('p', null, `${setup.record} · ${setup.stages[r.stage]} stage · owner ${r.owner}`)),
      h('button', { type: 'button', class: 'cr-btn ghost', disabled: r.stage === 0, onclick: () => { doAct('move', { to: 'back' }); } }, 'Back a stage'),
      h('button', { type: 'button', class: 'cr-btn', disabled: !next, onclick: () => { const s = saveEdits(); if (s.last) { toast = { ok: false, text: s.last.reason }; render(); return; } doAct('move', { to: 'next' }); } }, next ? `Move to ${next}` : 'Final stage')),
    h('div', { class: 'cr-tabs', role: 'tablist' }, tabs.map(([k, label, n]) => h('button', { type: 'button', class: 'cr-tab', role: 'tab', 'aria-selected': String(tab === k), onclick: () => { tab = k; toast = null; render(); } }, label, n ? h('em', null, n) : null))),
    toast ? h('div', { class: 'cr-toast ' + (toast.ok ? 'ok' : 'bad'), role: 'status' }, toast.text) : null,
    h('div', { class: 'cr-body', role: 'tabpanel' }, panel(r, setup, edits)),
  ];
}

function panel(r, setup, edits) {
  if (tab === 'overview') {
    const sum = r.summary; const stale = sum && sum.version !== r.history.length;
    return [
      h('div', { class: 'cr-grid' }, setup.fields.map(([k, label]) => { const key = `${r.id}:${k}`; const el = h('input', { type: 'text', id: 'f-' + k, 'data-key': 'ed-' + key, maxlength: 80, oninput: (e) => { drafts[key] = e.target.value; focusKey = 'ed-' + key; }, onfocus: () => { focusKey = 'ed-' + key; }, onblur: () => { if (focusKey === 'ed-' + key) focusKey = null; } });
        el.value = drafts[key] ?? (r.fields[k] ?? ''); return h('div', { class: 'cr-field' }, h('label', { for: 'f-' + k }, label), el); })),
      h('div', { class: 'cr-actions' }, h('button', { type: 'button', class: 'cr-btn', disabled: !edits.length, onclick: () => { const s = saveEdits(); toast = s.last ? { ok: false, text: s.last.reason } : { ok: true, text: `Saved ${s.count} change${s.count === 1 ? '' : 's'}. Each one is in the history.` }; render(); } }, edits.length ? `Save ${edits.length} change${edits.length === 1 ? '' : 's'}` : 'No changes to save')),
      h('div', { class: 'cr-card2 cr-sum' }, h('h3', null, 'AI-assisted summary', sum ? h('span', { class: 'cr-draft' + (sum.status === 'accepted' && !stale ? ' ok' : '') }, stale ? 'Out of date' : sum.status === 'accepted' ? 'Reviewed' : 'Draft: needs review') : null),
        sum ? h('p', null, sum.text) : h('p', { class: 'cr-empty' }, 'Write a summary from this record. It stays a draft until someone reviews it.'),
        h('div', { class: 'cr-actions', style: 'margin-top:0' }, h('button', { type: 'button', class: 'cr-btn ghost', disabled: busy === 'summary', onclick: () => (AI.live ? aiSummary() : doAct('summarise')) }, busy === 'summary' ? 'Writing…' : sum ? 'Write a new summary' : 'Write a summary'),
          sum && sum.status === 'draft' ? h('button', { type: 'button', class: 'cr-btn', onclick: () => doAct('acceptSummary') }, 'Accept after review') : null),
        h('p', { class: 'cr-hint' }, AI.live ? 'Written by a language model from this record only. Check it before accepting.' : 'AI is off, so the summary is a template over the record\'s own data.')),
      h('div', { class: 'cr-card2' }, h('h3', null, 'Connected tools (samples)'),
        h('div', { class: 'cr-actions', style: 'margin-top:0' },
          h('button', { type: 'button', class: 'cr-btn ghost', onclick: () => doAct('email', { subject: 'Follow-up' }) }, 'Log an email'),
          h('button', { type: 'button', class: 'cr-btn ghost', onclick: () => doAct('meeting') }, 'Book a meeting'),
          h('button', { type: 'button', class: 'cr-btn ghost', onclick: () => doAct('signature', { step: 'send' }) }, `Send ${setup.signature} for e-signature`),
          h('button', { type: 'button', class: 'cr-btn ghost', onclick: () => doAct('signature', { step: 'sign' }) }, 'Mark signed (as the client)'),
          h('button', { type: 'button', class: 'cr-btn ghost', onclick: () => doAct('invoice') }, 'Create invoice')),
        h('p', { class: 'cr-hint' }, `Signature: ${r.signature === 'none' ? 'not sent' : r.signature === 'sent' ? 'sent, waiting' : 'signed'}. Invoice: ${r.invoice ? r.invoice.id + ' (' + money(r.invoice.amount) + ')' : 'none yet'}. Nothing is really sent, signed or billed.`)),
    ];
  }
  if (tab === 'tasks') return [
    r.tasks.length ? r.tasks.map((t) => h('div', { class: 'cr-row' + (t.done ? ' done' : '') }, h('div', { class: 'grow' }, h('strong', null, t.title), h('small', null, `Due ${t.due}`)), h('button', { type: 'button', class: 'cr-btn ghost', onclick: () => doAct('toggleTask', { taskId: t.id }) }, t.done ? 'Reopen' : 'Mark done'))) : h('p', { class: 'cr-empty' }, 'No tasks yet. Moving the record forward can create them.'),
    h('div', { class: 'cr-form' }, field('task', { type: 'text', placeholder: 'Add a task', maxlength: 80, 'aria-label': 'New task' }), h('button', { type: 'button', class: 'cr-btn', onclick: () => submit('task', 'addTask', (v) => ({ title: v })) }, 'Add task')),
  ];
  if (tab === 'documents') {
    const fields = r.pending;
    return [
      r.docs.length ? r.docs.map((d) => h('div', { class: 'cr-row' }, h('div', { class: 'grow' }, h('strong', null, d.name), h('small', null, `${d.by} · ${d.when}`)))) : h('p', { class: 'cr-empty' }, 'No documents attached.'),
      h('div', { class: 'cr-form' }, field('doc', { type: 'text', placeholder: 'File name, e.g. Proposal-v1.pdf', maxlength: 70, 'aria-label': 'File name' }), h('button', { type: 'button', class: 'cr-btn', onclick: () => submit('doc', 'addDoc', (v) => ({ name: v })) }, 'Attach (sample)')),
      h('p', { class: 'cr-hint' }, 'Files are type-checked. Try "setup.exe" to see the check.'),
      h('div', { class: 'cr-card2' }, h('h3', null, 'Read a document'),
        h('p', { class: 'cr-hint', style: 'margin:0 0 8px' }, 'Paste text from a quote or contract. The CRM finds fields, and you choose which to apply.'),
        field('extract', { placeholder: 'Paste document text…', maxlength: 4000, 'aria-label': 'Document text', rows: 5 }, 'textarea'),
        h('div', { class: 'cr-actions' }, h('button', { type: 'button', class: 'cr-btn', disabled: busy === 'extract', onclick: () => { checked = {}; if (AI.live) aiRead(); else submit('extract', 'extract', (v) => ({ text: v }), () => { drafts.extract = ''; }); } }, busy === 'extract' ? 'Reading…' : 'Read document'),
          h('button', { type: 'button', class: 'cr-btn ghost', onclick: () => { drafts.extract = SAMPLE_QUOTE; render(); } }, 'Use a sample quote')),
        fields ? h('div', { class: 'cr-ext' }, h('p', { class: 'cr-hint' }, 'Review before applying. Tick what you trust.'),
          fields.map((f) => { const on = checked[f.key] ?? f.confidence === 'high'; return h('label', null, h('input', { type: 'checkbox', checked: on, onchange: (e) => { checked[f.key] = e.target.checked; } }), h('span', null, h('strong', null, `${setup.fields.find(([k]) => k === f.key)[1]}: ${f.key === 'value' ? money(f.value) : f.value}`), ' ', chip(f.confidence === 'high' ? 'approved' : 'pending', f.confidence === 'high' ? 'High confidence' : 'Please check'), h('small', { style: 'display:block;color:#69727e' }, f.evidence))); }),
          h('div', { class: 'cr-actions' }, h('button', { type: 'button', class: 'cr-btn', onclick: () => doAct('applyExtraction', { keys: fields.filter((f) => checked[f.key] ?? f.confidence === 'high').map((f) => f.key) }, () => { checked = {}; }) }, 'Apply ticked fields'),
            h('button', { type: 'button', class: 'cr-btn ghost', onclick: () => doAct('discardExtraction') }, 'Discard'))) : null),
    ];
  }
  if (tab === 'approvals') {
    const list = r.approvals.filter((a) => !a.superseded);
    return [
      list.length ? list.map((a) => h('div', { class: 'cr-row' }, h('div', { class: 'grow' }, h('strong', null, a.title), a.note ? h('small', { style: 'color:#8d2323' }, `Reason: ${a.note}`) : null, a.by ? h('small', null, `By ${a.by}`) : null),
        chip(a.status, a.status === 'pending' ? 'Waiting for approval' : a.status === 'approved' ? 'Approved' : 'Rejected'),
        a.status === 'pending' ? [h('button', { type: 'button', class: 'cr-btn', onclick: () => doAct('approve', { approvalId: a.id }) }, 'Approve'),
          h('button', { type: 'button', class: 'cr-btn ghost', onclick: () => { rejecting = rejecting === a.id ? null : a.id; render(); } }, 'Reject')] : null)) : h('p', { class: 'cr-empty' }, 'No approvals yet.'),
      rejecting ? h('div', { class: 'cr-form' }, field('reject', { type: 'text', placeholder: 'Reason for rejecting', maxlength: 200, 'aria-label': 'Reason for rejecting' }), h('button', { type: 'button', class: 'cr-btn', onclick: () => submit('reject', 'reject', (v) => ({ approvalId: rejecting, note: v }), () => { rejecting = null; }) }, 'Reject')) : null,
      h('div', { class: 'cr-form' }, field('approval', { type: 'text', placeholder: 'Ask for an approval, e.g. Discount sign-off', maxlength: 60, 'aria-label': 'New approval request' }), h('button', { type: 'button', class: 'cr-btn', onclick: () => submit('approval', 'requestApproval', (v) => ({ title: v })) }, 'Request approval')),
      h('p', { class: 'cr-hint' }, role === 'manager' ? 'You are viewing as a manager.' : 'Switch to Manager above to approve. A team member cannot.'),
    ];
  }
  if (tab === 'history') return [h('ul', { class: 'cr-log' }, r.history.map((e) => h('li', null, h('time', null, e.t), h('span', { class: e.kind }, h('span', { class: 'who' }, e.who), e.text, e.source ? h('span', { class: 'cr-tag' }, 'via ' + e.source) : null)))), h('p', { class: 'cr-hint' }, 'Every change, workflow step and blocked attempt is recorded.')];
  if (tab === 'notes') return [
    r.notes.length ? r.notes.map((n) => h('div', { class: 'cr-row' }, h('div', { class: 'grow' }, h('strong', null, n.text), h('small', null, `${n.who} · ${n.when}`)))) : h('p', { class: 'cr-empty' }, 'No notes yet.'),
    h('div', { class: 'cr-form' }, field('note', { type: 'text', placeholder: 'Add a note', maxlength: 300, 'aria-label': 'New note' }), h('button', { type: 'button', class: 'cr-btn', onclick: () => submit('note', 'note', (v) => ({ text: v })) }, 'Save note')),
  ];
  return null;
}

// ---- guided walk-throughs: each step runs through the same rules as a click
function stopWalk() { token++; $('caption').hidden = true; }
async function walk(sc) {
  token++; const my = token; S = newCrm(sc.setup); drafts = {}; toast = gtoast = null; imp = null; rejecting = null; checked = {}; role = 'member'; sel = S.records[0].id; tab = 'overview';
  const ui = {};
  for (let i = 0; i < sc.steps.length; i++) {
    const st = sc.steps[i];
    role = st.as; if (st.setup && st.setup !== S.setupId) { S = newCrm(st.setup); sel = S.records[0].id; } if (st.select) sel = st.select; if (st.tab) tab = st.tab; toast = gtoast = null;
    const cap = $('caption'); cap.hidden = false; cap.replaceChildren(h('small', null, `${sc.title} · step ${i + 1} of ${sc.steps.length}`), st.caption);
    if (st.import === true) imp = { csv: SAMPLE_CSV, preview: null };
    if (st.search) drafts.search = st.search;
    render(); await PXT.lead(st); if (my !== token) return;
    const res = runStep(S, st, ui);
    if (res.preview) { ui.preview = res.preview; imp.preview = res.preview; }
    if (st.import === 'commit') { gtoast = { ok: res.ok, text: res.ok ? res.message : res.reason }; imp = null; }
    else if (st.action) toast = { ok: res.ok, text: res.ok ? res.message : res.reason };
    render(); await PXT.hold(); if (my !== token) return;
  }
  drafts.search = ''; const cap = $('caption'); cap.replaceChildren(h('small', null, 'Walk-through finished'), 'Now try it yourself: click a record, switch between team member and manager, or change the business.'); render();
}

$('reset').addEventListener('click', () => { stopWalk(); S = newCrm(S.setupId); role = 'member'; sel = S.records[0].id; tab = 'overview'; toast = gtoast = null; imp = null; drafts = {}; rejecting = null; checked = {}; render(); });
render();
aiStatus().then((s) => { AI = s; render(); });
addEventListener('pxt:stop', stopWalk);
