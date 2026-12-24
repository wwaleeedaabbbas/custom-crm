// Pixel AI Solutions: custom CRM demo engine.
// Fixed rules on invented data. The "AI-assisted" features are rule-based in this demo (templates, patterns, a small synonym list).
// No server, accounts, email, calendar, billing or e-signature service is used. Everything runs in the browser.

export const ALLOWED_EXT = ['pdf', 'png', 'jpg', 'jpeg', 'docx', 'xlsx', 'pptx', 'txt'];
export const ROLES = { member: 'Team member', manager: 'Manager' };
export const money = (n) => (n == null || n === '' ? 'not set' : '$' + Number(n).toLocaleString('en-US'));

// ---- two businesses, to show that record types, stages, fields and rules are the client's own
export const SETUPS = {
  consultancy: {
    id: 'consultancy', business: 'Cedar Advisory', record: 'Engagement', records: 'Engagements', person: 'Decision maker', signature: 'agreement',
    stages: ['Enquiry', 'Scoping', 'Proposal', 'Agreement', 'Delivery'], signatureFrom: 3,
    fields: [['client', 'Client'], ['contact', 'Contact'], ['email', 'Email'], ['value', 'Fee (USD)'], ['service', 'Service'], ['decisionMaker', 'Decision maker']],
    flow: {
      Scoping: { tasks: [['Book a scoping call', 'in 2 days']] },
      Proposal: { gates: { fields: ['contact', 'value'] }, tasks: [['Draft the proposal', 'in 3 days']], approvals: ['Pricing sign-off'] },
      Agreement: { gates: { fields: ['value', 'decisionMaker', 'email'], approval: 'Pricing sign-off' }, tasks: [['Send the agreement for e-signature', 'in 1 day']] },
      Delivery: { gates: { signature: true }, tasks: [['Hold the kickoff meeting', 'in 3 days'], ['Create the first invoice', 'in 5 days']], notify: 'Billing: first invoice is due for this engagement' },
    },
  },
  recruiting: {
    id: 'recruiting', business: 'Brightpath Recruitment', record: 'Placement', records: 'Placements', person: 'Hiring manager', signature: 'offer letter',
    stages: ['Brief', 'Sourcing', 'Interviews', 'Offer', 'Placed'], signatureFrom: 3,
    fields: [['client', 'Client'], ['contact', 'Contact'], ['email', 'Email'], ['value', 'Fee (USD)'], ['service', 'Role'], ['decisionMaker', 'Hiring manager']],
    flow: {
      Sourcing: { tasks: [['Post the role and search the talent pool', 'in 1 day']] },
      Interviews: { gates: { fields: ['contact', 'service'] }, tasks: [['Schedule the first interviews', 'in 3 days']], approvals: ['Fee sign-off'] },
      Offer: { gates: { fields: ['value', 'decisionMaker', 'email'], approval: 'Fee sign-off' }, tasks: [['Send the offer letter for e-signature', 'in 1 day']] },
      Placed: { gates: { signature: true }, tasks: [['Confirm the start date', 'in 2 days'], ['Create the placement invoice', 'in 5 days']], notify: 'Billing: placement invoice is due' },
    },
  },
};

const R = (id, name, stage, owner, f, extra = {}) => ({
  id, name, stage, owner, fields: { client: '', contact: '', email: '', value: null, service: '', decisionMaker: '', ...f },
  tasks: [], docs: [], approvals: [], notes: [], history: [], signature: 'none', invoice: null, summary: null, pending: null, ...extra,
});
const T = (id, title, due, done = false) => ({ id, title, due, done });
const H = (t, who, text, kind = 'info', source) => ({ t, who, text, kind, source });

const SEEDS = {
  consultancy: () => [
    R('e1', 'Atlas Foods: pricing strategy', 1, 'Sam', { client: 'Atlas Foods', contact: 'Priya Nair', email: 'priya@atlasfoods.example', service: 'Pricing strategy', decisionMaker: 'Omar Haddad' },
      { tasks: [T('t1', 'Book a scoping call', 'in 2 days', true), T('t2', 'Collect last year\'s price list', 'in 4 days')], notes: [{ text: 'Priya wants a fixed fee. Budget is around the mid teens, to be confirmed.', who: 'Sam', when: 'Yesterday' }],
        history: [H('Yesterday 15:10', 'Sam', 'Moved from Enquiry to Scoping'), H('Yesterday 11:02', 'Sam', 'Record created')] }),
    R('e2', 'Northline Logistics: operations review', 2, 'Maya', { client: 'Northline Logistics', contact: 'Elena Cruz', email: 'elena@northline.example', value: 24000, service: 'Operations review' },
      { tasks: [T('t3', 'Draft the proposal', 'in 3 days', true)], approvals: [{ id: 'a1', title: 'Pricing sign-off', status: 'pending' }],
        notes: [{ text: 'Elena asked for a contract that can start in January.', who: 'Maya', when: 'Mon' }],
        history: [H('Today 09:05', 'Workflow', 'Requested approval: Pricing sign-off', 'workflow'), H('Mon 16:40', 'Maya', 'Moved from Scoping to Proposal')] }),
    R('e3', 'Bayview Clinics: onboarding redesign', 0, 'Sam', { client: 'Bayview Clinics', contact: 'Dr. Amara Okafor', service: 'Process redesign' },
      { notes: [{ text: 'Inbound enquiry from the website form.', who: 'System', when: 'Today' }], history: [H('Today 08:15', 'System', 'Record created from the website form', 'info', 'Web form (sample)')] }),
    R('e4', 'Fieldstone Bank: risk workshop', 3, 'Maya', { client: 'Fieldstone Bank', contact: 'James Whitfield', email: 'james@fieldstone.example', value: 36000, service: 'Risk workshop', decisionMaker: 'James Whitfield' },
      { signature: 'sent', approvals: [{ id: 'a2', title: 'Pricing sign-off', status: 'approved', by: 'Manager' }], tasks: [T('t4', 'Send the agreement for e-signature', 'in 1 day', true)],
        history: [H('Wed 14:20', 'Maya', 'Sent for e-signature', 'info', 'E-signature (sample)'), H('Wed 14:00', 'Maya', 'Moved from Proposal to Agreement')] }),
    R('e5', 'Juniper Retail: loyalty audit', 4, 'Sam', { client: 'Juniper Retail', contact: 'Hana Sato', email: 'hana@juniper.example', value: 15000, service: 'Loyalty audit', decisionMaker: 'Hana Sato' },
      { signature: 'signed', invoice: { id: 'INV-5001', amount: 15000 }, tasks: [T('t5', 'Hold the kickoff meeting', 'in 3 days', true), T('t6', 'Create the first invoice', 'in 5 days', true)],
        history: [H('Last week', 'Sam', 'Moved from Agreement to Delivery')] }),
    R('e6', 'Orchard Media: brand positioning', 2, 'Maya', { client: 'Orchard Media', contact: 'Tom Reyes', email: 'tom@orchard.example', value: 9000, service: 'Brand positioning', decisionMaker: 'Lena Park' },
      { notes: [{ text: 'Prefers a fixed fee. Decision expected after the board meeting on Thursday.', who: 'Maya', when: 'Tue' }], tasks: [T('t7', 'Draft the proposal', 'in 3 days')],
        approvals: [{ id: 'a3', title: 'Pricing sign-off', status: 'pending' }], history: [H('Tue 10:30', 'Maya', 'Moved from Scoping to Proposal')] }),
  ],
  recruiting: () => [
    R('p1', 'Harlow Tech: senior engineer', 1, 'Dana', { client: 'Harlow Tech', contact: 'Ruth Adeyemi', email: 'ruth@harlow.example', service: 'Senior engineer', decisionMaker: 'Ben Carter' },
      { tasks: [T('t1', 'Post the role and search the talent pool', 'in 1 day')], notes: [{ text: 'Needs someone who can start within a month.', who: 'Dana', when: 'Mon' }], history: [H('Mon 13:00', 'Dana', 'Moved from Brief to Sourcing')] }),
    R('p2', 'Mosaic Health: operations lead', 2, 'Lee', { client: 'Mosaic Health', contact: 'Ines Duarte', email: 'ines@mosaic.example', value: 14000, service: 'Operations lead' },
      { approvals: [{ id: 'a1', title: 'Fee sign-off', status: 'pending' }], tasks: [T('t2', 'Schedule the first interviews', 'in 3 days', true)], history: [H('Today 09:20', 'Workflow', 'Requested approval: Fee sign-off', 'workflow')] }),
    R('p3', 'Quill Studio: product designer', 0, 'Dana', { client: 'Quill Studio', contact: 'Marcus Webb' }, { history: [H('Today 08:30', 'System', 'Record created from the website form', 'info', 'Web form (sample)')] }),
    R('p4', 'Delta Freight: finance manager', 3, 'Lee', { client: 'Delta Freight', contact: 'Sofia Petrov', email: 'sofia@delta.example', value: 16500, service: 'Finance manager', decisionMaker: 'Sofia Petrov' },
      { signature: 'sent', approvals: [{ id: 'a2', title: 'Fee sign-off', status: 'approved', by: 'Manager' }], history: [H('Wed 11:00', 'Lee', 'Sent for e-signature', 'info', 'E-signature (sample)')] }),
    R('p5', 'Ember Foods: head of sales', 4, 'Dana', { client: 'Ember Foods', contact: 'Paul Kim', email: 'paul@ember.example', value: 22000, service: 'Head of sales', decisionMaker: 'Paul Kim' },
      { signature: 'signed', invoice: { id: 'INV-6001', amount: 22000 }, history: [H('Last week', 'Dana', 'Moved from Offer to Placed')] }),
  ],
};

const clone = (x) => JSON.parse(JSON.stringify(x));
export function newCrm(setupId = 'consultancy') {
  return { setupId, records: SEEDS[setupId](), clock: 40, seq: 100, notifications: [] };
}
export const setupOf = (s) => SETUPS[s.setupId];
const stamp = (s) => { s.clock += 1 + (s.seq % 2); return `Today ${10 + Math.floor(s.clock / 60)}:${String(s.clock % 60).padStart(2, '0')}`; };
const ok = (message, extra) => ({ ok: true, message, ...extra });
const no = (reason) => ({ ok: false, reason });
const label = (setup, key) => setup.fields.find(([k]) => k === key)?.[1] || key;
const rec = (s, id) => s.records.find((r) => r.id === id);
function log(s, r, who, text, kind = 'info', source) { s.seq++; r.history.unshift({ t: stamp(s), who, text, kind, source }); }

// ---- gates: what must be true before a record may enter a stage
export function unmetGates(s, r, stageName) {
  const setup = setupOf(s), g = setup.flow[stageName]?.gates; if (!g) return [];
  const out = [];
  for (const k of g.fields || []) { const v = r.fields[k]; if (v == null || String(v).trim() === '') out.push(`add the ${label(setup, k).replace(' (USD)', '').toLowerCase()}`); }
  if (g.approval) {
    const a = r.approvals.filter((x) => x.title === g.approval && !x.superseded).at(-1);
    if (!a) out.push(`get "${g.approval}" requested and approved`);
    else if (a.status === 'pending') out.push(`wait for a manager to approve "${g.approval}"`);
    else if (a.status === 'rejected') out.push(`"${g.approval}" was rejected: request it again`);
  }
  if (g.signature && r.signature !== 'signed') out.push(r.signature === 'sent' ? `wait for the signed ${setup.signature}` : `send the ${setup.signature} for e-signature and get it signed`);
  return out;
}

// ---- field rules
const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/;
export function cleanField(key, raw) {
  const v = String(raw ?? '').trim();
  if (key === 'value') {
    if (v === '') return { ok: true, value: null };
    const n = Number(v.replace(/[$,\s]/g, '')); if (!Number.isFinite(n) || n < 0 || n > 10_000_000) return { ok: false, reason: 'Fee must be a number between 0 and 10,000,000.' };
    return { ok: true, value: Math.round(n) };
  }
  if (key === 'email') { if (v !== '' && !EMAIL.test(v)) return { ok: false, reason: 'That does not look like an email address.' }; return { ok: true, value: v }; }
  if (v.length > 80) return { ok: false, reason: 'Keep it to 80 characters or fewer.' };
  if (/[<>]/.test(v)) return { ok: false, reason: 'Angle brackets are not allowed.' };
  return { ok: true, value: v };
}

// ---- actions
export function act(s, role, action, p = {}) {
  const setup = setupOf(s); const r = p.id ? rec(s, p.id) : null;
  const who = ROLES[role];
  if (p.id && !r) return no('That record does not exist.');
  switch (action) {
    case 'move': {
      const to = p.to === 'back' ? r.stage - 1 : r.stage + 1;
      if (to < 0 || to >= setup.stages.length) return no(p.to === 'back' ? `Already at the first stage.` : `Already at the last stage.`);
      if (to < r.stage) { r.stage = to; log(s, r, who, `Moved back to ${setup.stages[to]}`); return ok(`Moved back to ${setup.stages[to]}.`); }
      const name = setup.stages[to], unmet = unmetGates(s, r, name);
      if (unmet.length) { log(s, r, 'System', `Move to ${name} blocked: ${unmet.join('; ')}`, 'alert'); return no(`Cannot move to ${name} yet. First ${unmet.join(', ')}.`); }
      const from = setup.stages[r.stage]; r.stage = to; log(s, r, who, `Moved from ${from} to ${name}`);
      const flow = setup.flow[name] || {}; const made = [];
      for (const [title, due] of flow.tasks || []) if (!r.tasks.some((t) => t.title === title)) { s.seq++; r.tasks.push({ id: 't' + s.seq, title, due, done: false }); made.push(`task "${title}"`); log(s, r, 'Workflow', `Created task: ${title} (due ${due})`, 'workflow'); }
      for (const title of flow.approvals || []) if (!r.approvals.some((a) => a.title === title && !a.superseded && a.status !== 'rejected')) { s.seq++; r.approvals.push({ id: 'a' + s.seq, title, status: 'pending' }); made.push(`approval "${title}"`); log(s, r, 'Workflow', `Requested approval: ${title}`, 'workflow'); }
      if (flow.notify) { s.notifications.unshift({ text: flow.notify, record: r.name }); made.push('a notification'); log(s, r, 'Workflow', `Notified: ${flow.notify}`, 'workflow'); }
      return ok(`Moved to ${name}.${made.length ? ' Workflow created ' + made.join(', ') + '.' : ''}`, { created: made });
    }
    case 'edit': {
      if (!setup.fields.some(([k]) => k === p.key)) return no('Unknown field.');
      const c = cleanField(p.key, p.value); if (!c.ok) return no(c.reason);
      const old = r.fields[p.key]; if (old === c.value || (old == null && c.value === '') ) return no('Nothing changed.');
      r.fields[p.key] = c.value;
      const show = (v) => (p.key === 'value' ? money(v) : v === '' || v == null ? 'empty' : v);
      log(s, r, p.source ? 'Reviewed' : who, `${label(setup, p.key)} changed: ${show(old)} → ${show(c.value)}`, 'info', p.source);
      return ok(`${label(setup, p.key)} updated.`);
    }
    case 'addTask': {
      const title = String(p.title || '').trim(); if (title.length < 3 || title.length > 80) return no('Give the task a title of 3 to 80 characters.');
      s.seq++; r.tasks.push({ id: 't' + s.seq, title, due: p.due || 'in 3 days', done: false }); log(s, r, who, `Added task: ${title}`); return ok('Task added.');
    }
    case 'toggleTask': {
      const t = r.tasks.find((x) => x.id === p.taskId); if (!t) return no('That task does not exist.');
      t.done = !t.done; log(s, r, who, `${t.done ? 'Completed' : 'Reopened'} task: ${t.title}`); return ok(t.done ? 'Task completed.' : 'Task reopened.');
    }
    case 'note': {
      const text = String(p.text || '').trim(); if (!text) return no('Write a note first.'); if (text.length > 300) return no('Notes can be up to 300 characters.');
      r.notes.unshift({ text, who, when: stamp(s) }); log(s, r, who, 'Added a note'); return ok('Note added.');
    }
    case 'addDoc': {
      const name = String(p.name || '').trim();
      if (!name || name.length > 60 || /[\\/:*?"<>|]/.test(name)) return no('Give a file name of up to 60 characters, without slashes or special characters.');
      const ext = (name.split('.').pop() || '').toLowerCase();
      if (!name.includes('.') || !ALLOWED_EXT.includes(ext)) return no(`File check failed: .${ext} is not an allowed type. Allowed: ${ALLOWED_EXT.join(', ')}.`);
      s.seq++; r.docs.unshift({ id: 'd' + s.seq, name, by: who, when: stamp(s) }); log(s, r, who, `Attached ${name}`); return ok(`${name} attached. File type checked.`);
    }
    case 'requestApproval': {
      const title = String(p.title || '').trim(); if (title.length < 3 || title.length > 60) return no('Give the approval a title of 3 to 60 characters.');
      const open = r.approvals.find((a) => a.title === title && !a.superseded && a.status !== 'rejected'); if (open) return no(`"${title}" is already ${open.status}.`);
      r.approvals.filter((a) => a.title === title && a.status === 'rejected').forEach((a) => { a.superseded = true; });
      s.seq++; r.approvals.push({ id: 'a' + s.seq, title, status: 'pending' }); log(s, r, who, `Requested approval: ${title}`); return ok('Approval requested.');
    }
    case 'approve': case 'reject': {
      const a = r.approvals.find((x) => x.id === p.approvalId && !x.superseded); if (!a) return no('That approval does not exist.');
      if (role !== 'manager') { log(s, r, 'System', `Blocked: a team member tried to ${action} "${a.title}"`, 'alert'); return no('Only a manager can approve or reject. The attempt was recorded.'); }
      if (a.status !== 'pending') return no('That approval has already been answered.');
      if (action === 'approve') { a.status = 'approved'; a.by = 'Manager'; log(s, r, 'Manager', `Approved: ${a.title}`, 'success'); return ok(`Approved: ${a.title}.`); }
      const note = String(p.note || '').trim(); if (note.length < 3) return no('Give a short reason for rejecting.');
      a.status = 'rejected'; a.note = note.slice(0, 200); log(s, r, 'Manager', `Rejected: ${a.title} (${a.note})`, 'alert'); return ok(`Rejected: ${a.title}.`);
    }
    case 'signature': {
      if (p.step === 'send') {
        if (r.stage < setup.signatureFrom) return no(`The ${setup.signature} can be sent from the ${setup.stages[setup.signatureFrom]} stage.`);
        if (r.signature !== 'none') return no(`The ${setup.signature} has already been sent.`);
        const miss = ['value', 'email', 'decisionMaker'].filter((k) => !r.fields[k]); if (miss.length) return no(`Add the ${miss.map((k) => label(setup, k).replace(' (USD)', '').toLowerCase()).join(', ')} first.`);
        r.signature = 'sent'; log(s, r, who, `Sent the ${setup.signature} for e-signature to ${r.fields.decisionMaker}`, 'info', 'E-signature (sample)'); return ok(`Sent to ${r.fields.decisionMaker} (sample e-signature).`);
      }
      if (r.signature !== 'sent') return no(r.signature === 'signed' ? 'Already signed.' : 'Nothing has been sent for signature yet.');
      r.signature = 'signed'; log(s, r, r.fields.decisionMaker || 'Client', `Signed the ${setup.signature}`, 'success', 'E-signature (sample)'); return ok(`Signed by ${r.fields.decisionMaker}. Sample signature, no real document.`);
    }
    case 'invoice': {
      if (r.signature !== 'signed') return no(`Create the invoice once the ${setup.signature} is signed.`);
      if (r.invoice) return no(`Invoice ${r.invoice.id} already exists.`); if (!r.fields.value) return no('Add the fee first.');
      s.seq++; r.invoice = { id: 'INV-' + (7000 + s.seq), amount: r.fields.value }; log(s, r, who, `Created invoice ${r.invoice.id} for ${money(r.invoice.amount)}`, 'success', 'Billing (sample)'); return ok(`Invoice ${r.invoice.id} created (sample, nothing is billed).`);
    }
    case 'email': {
      if (!r.fields.email || !r.fields.contact) return no('Add the contact and their email first.');
      const subject = String(p.subject || 'Follow-up').trim().slice(0, 60) || 'Follow-up';
      log(s, r, who, `Logged an email to ${r.fields.contact}: "${subject}"`, 'info', 'Email (sample)'); return ok('Email logged to the record (sample, nothing was sent).');
    }
    case 'meeting': {
      if (!r.fields.contact) return no('Add the contact first.');
      log(s, r, who, `Booked a meeting with ${r.fields.contact} for Tue 10:00`, 'info', 'Calendar (sample)'); return ok('Meeting booked (sample calendar).');
    }
    case 'summarise': { r.summary = { text: summarise(s, r), version: r.history.length, status: 'draft' }; return ok('Draft summary written. Please review it.'); }
    case 'acceptSummary': {
      if (!r.summary) return no('Write a summary first.'); if (r.summary.version !== r.history.length) return no('The record changed after this summary was written. Write a new one.');
      r.summary.status = 'accepted'; r.summary.by = who; log(s, r, who, 'Reviewed and accepted the AI-assisted summary', 'info', 'Summary (sample)'); r.summary.version = r.history.length; return ok('Summary accepted.');
    }
    case 'extract': {
      const text = String(p.text || ''); if (text.trim().length < 10) return no('Paste some document text first.'); if (text.length > 4000) return no('Please paste 4,000 characters or fewer.');
      const found = extractFields(text); if (!found.length) return no('Nothing recognisable was found in that text.');
      r.pending = found; return ok(`Found ${found.length} possible field${found.length > 1 ? 's' : ''}. Review before applying.`);
    }
    case 'applyExtraction': {
      if (!r.pending) return no('There is no extraction to apply.');
      const chosen = r.pending.filter((f) => (p.keys || []).includes(f.key)); if (!chosen.length) return no('Tick at least one field to apply.');
      const applied = [];
      for (const f of chosen) { const res = act(s, role, 'edit', { id: r.id, key: f.key, value: f.value, source: 'Document extraction (reviewed)' }); if (res.ok) applied.push(label(setup, f.key)); }
      r.pending = null; return applied.length ? ok(`Applied after review: ${applied.join(', ')}.`) : no('Those values are already on the record.');
    }
    case 'discardExtraction': { r.pending = null; return ok('Discarded. Nothing was changed.'); }
    case 'commitImport': return commitImport(s, role, p.preview);
    default: return no('Unknown action.');
  }
}

// ---- AI-assisted summary (a template over the record's own data; always shown as a draft for review)
export function summarise(s, r) {
  const setup = setupOf(s), f = r.fields, open = r.tasks.filter((t) => !t.done), pend = r.approvals.filter((a) => a.status === 'pending' && !a.superseded);
  const parts = [`${f.client || r.name} is at the ${setup.stages[r.stage]} stage, owned by ${r.owner}. Fee: ${money(f.value)}.`];
  parts.push(open.length ? `${open.length} open task${open.length > 1 ? 's' : ''}, next: ${open[0].title} (${open[0].due}).` : 'No open tasks.');
  if (pend.length) parts.push(`Waiting on approval: ${pend.map((a) => a.title).join(', ')}.`);
  if (r.signature !== 'none') parts.push(`${setup.signature[0].toUpperCase() + setup.signature.slice(1)}: ${r.signature === 'signed' ? 'signed' : 'sent, not yet signed'}.`);
  const missing = setup.fields.filter(([k]) => !r.fields[k]).map(([, l]) => l.replace(' (USD)', '').toLowerCase()); if (missing.length) parts.push(`Missing: ${missing.join(', ')}.`);
  if (r.notes[0]) parts.push(`Latest note: "${r.notes[0].text}"`);
  return parts.join(' ');
}

// ---- document data extraction (patterns, with a confidence that tells the reviewer what to check)
export function extractFields(text) {
  const out = []; const lines = text.split(/\r?\n/);
  const labelled = (names) => { for (const ln of lines) { const m = ln.match(new RegExp(`^\\s*(?:${names})\\s*[:\\-]\\s*(.+?)\\s*$`, 'i')); if (m) return m[1]; } return null; };
  const client = labelled('client|company|bill to|customer'); if (client) out.push({ key: 'client', value: client.slice(0, 80), confidence: 'high', evidence: `Labelled "${client}"` });
  const contact = labelled('attn|attention|contact|prepared for'); if (contact) out.push({ key: 'contact', value: contact.slice(0, 80), confidence: 'high', evidence: `Labelled "${contact}"` });
  const email = text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/); if (email) out.push({ key: 'email', value: email[0], confidence: 'high', evidence: `Found ${email[0]}` });
  let amount = null;
  for (const ln of lines) { const m = ln.match(/(?:total|fee|amount|price|investment)[^0-9$]{0,25}\$?\s?([\d]{1,3}(?:,\d{3})+|\d+)(?:\.\d{2})?/i); if (m) { amount = { v: Number(m[1].replace(/,/g, '')), ev: ln.trim(), conf: 'high' }; break; } }
  if (!amount) { const m = text.match(/\$\s?([\d]{1,3}(?:,\d{3})+|\d{3,})/); if (m) amount = { v: Number(m[1].replace(/,/g, '')), ev: `Found $${m[1]}`, conf: 'check' }; }
  if (amount) out.push({ key: 'value', value: amount.v, confidence: amount.conf, evidence: amount.ev.slice(0, 80) });
  return out;
}

// ---- importing existing data
export function parseCsv(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; } else if (c !== '\r') cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}
const ALIASES = { client: ['client', 'company', 'organisation', 'organization', 'account', 'name'], contact: ['contact', 'contact name', 'person'], email: ['email', 'e-mail', 'email address'],
  value: ['value', 'fee', 'amount', 'budget', 'price'], stage: ['stage', 'status'], service: ['service', 'role', 'project'], decisionMaker: ['decision maker', 'hiring manager', 'approver'] };

export function previewImport(s, csv) {
  const setup = setupOf(s); const text = String(csv || '');
  if (text.trim().length < 5) return { error: 'Paste some CSV rows first.' };
  if (text.length > 20000) return { error: 'That file is too large for the demo (20,000 characters).' };
  const table = parseCsv(text); if (table.length < 2) return { error: 'Add a header row and at least one data row.' };
  if (table.length > 201) return { error: 'The demo imports up to 200 rows at a time.' };
  const header = table[0].map((h) => h.trim().toLowerCase()); const map = {};
  for (const [key, names] of Object.entries(ALIASES)) { const i = header.findIndex((h) => names.includes(h)); if (i >= 0) map[key] = i; }
  if (map.client == null) return { error: 'No client column found. Expected a header such as client, company or organisation.' };
  const seenClients = new Set(s.records.map((r) => r.fields.client.toLowerCase())), seenEmails = new Set(s.records.map((r) => r.fields.email.toLowerCase()).filter(Boolean));
  const rows = table.slice(1).map((cells, i) => {
    const get = (k) => (map[k] == null ? '' : (cells[map[k]] || '').trim());
    const data = { client: get('client'), contact: get('contact'), email: get('email'), value: get('value'), service: get('service'), decisionMaker: get('decisionMaker') };
    const reasons = []; let status = 'ok';
    for (const k of ['client', 'contact', 'email', 'value', 'service', 'decisionMaker']) { if (k === 'client' && !data.client) { reasons.push('client is empty'); continue; } if (data[k] !== '') { const c = cleanField(k, data[k]); if (!c.ok) reasons.push(`${label(setup, k).replace(' (USD)', '').toLowerCase()}: ${c.reason}`); else data[k] = c.value; } else data[k] = k === 'value' ? null : ''; }
    if (reasons.length) status = 'invalid';
    const stageName = get('stage'); let stage = setup.stages.findIndex((x) => x.toLowerCase() === stageName.toLowerCase());
    if (stage < 0) { if (stageName) reasons.push(`stage "${stageName}" not recognised, using ${setup.stages[0]}`); stage = 0; }
    if (status === 'ok') {
      const ck = data.client.toLowerCase(), ek = (data.email || '').toLowerCase();
      if (seenClients.has(ck) || (ek && seenEmails.has(ek))) { status = 'duplicate'; reasons.push('already in your records (or earlier in this file)'); }
      else { seenClients.add(ck); if (ek) seenEmails.add(ek); }
    }
    return { n: i + 2, data, stage, status, reasons };
  });
  const count = (st) => rows.filter((r) => r.status === st).length;
  return { rows, mapped: Object.keys(map), counts: { ok: count('ok'), invalid: count('invalid'), duplicate: count('duplicate') } };
}
export function commitImport(s, role, preview) {
  if (!preview || !preview.rows) return no('Preview the file first.');
  const rows = preview.rows.filter((r) => r.status === 'ok'); if (!rows.length) return no('There are no valid rows to import.');
  for (const r of rows) {
    s.seq++; const id = 'i' + s.seq; const name = `${r.data.client}${r.data.service ? ': ' + r.data.service : ''}`;
    const record = R(id, name, r.stage, 'Imported', r.data, { history: [] }); s.records.push(record);
    log(s, record, ROLES[role], `Imported from CSV (row ${r.n})`, 'info', 'CSV import');
  }
  return ok(`Imported ${rows.length} record${rows.length > 1 ? 's' : ''}. ${preview.rows.length - rows.length} skipped.`, { imported: rows.length });
}
export const SAMPLE_CSV = `Company,Contact Name,Email,Budget,Status,Project
Marlow & Finch,Chloe Marlow,chloe@marlowfinch.example,"$12,500",Scoping,Pricing review
Atlas Foods,Priya Nair,priya@atlasfoods.example,18000,Enquiry,Pricing strategy
Copperleaf Studio,Dev Patel,dev-at-copperleaf,7000,Enquiry,Brand audit
Redwood Partners,Mia Thompson,mia@redwood.example,not agreed,Proposal,Growth plan
Silverline Health,Jonas Weber,jonas@silverline.example,"21,000",Negotiation,Operations review`;

// ---- search (keywords plus a small synonym list, with the reason each record matched)
const SYN = { price: ['fee', 'cost', 'budget', 'value'], cost: ['fee', 'price'], budget: ['fee', 'value'], contract: ['agreement', 'signature', 'signed', 'offer'], sign: ['signature', 'signed', 'agreement'],
  start: ['kickoff', 'begin', 'january'], approve: ['approval', 'sign-off'], sign_off: ['approval'], invoice: ['billing', 'invoice'], decision: ['decision', 'approve', 'board'] };
export function search(s, query) {
  const setup = setupOf(s); const terms = String(query || '').toLowerCase().split(/[^a-z0-9$@.-]+/).filter((t) => t.length > 1); if (!terms.length) return [];
  const out = [];
  for (const r of s.records) {
    const parts = [['name', r.name, 3], ['field', setup.fields.map(([k]) => r.fields[k] ?? '').join(' · '), 2], ['stage', setup.stages[r.stage], 2],
      ['note', r.notes.map((n) => n.text).join(' | '), 1.5], ['document', r.docs.map((d) => d.name).join(' | '), 1], ['task', r.tasks.map((t) => t.title).join(' | '), 1], ['history', r.history.map((h) => h.text).join(' | '), 1],
      ['signature', r.signature === 'none' ? '' : `${setup.signature} ${r.signature}`, 1.5]];
    let score = 0; const why = []; let allMatched = true;
    for (const t of terms) {
      const alts = [t, ...(SYN[t] || [])]; let hit = false;
      for (const [kind, text, w] of parts) {
        const low = text.toLowerCase(); const alt = alts.find((a) => low.includes(a)); if (!alt) continue;
        hit = true; score += w * (alt === t ? 1 : .7);
        const i = low.indexOf(alt); const snip = text.slice(Math.max(0, i - 28), i + alt.length + 36).trim();
        const msg = `${kind}${alt !== t ? ` (matches "${t}" via "${alt}")` : ''}: …${snip}…`; if (!why.includes(msg) && why.length < 3) why.push(msg);
      }
      if (!hit) { allMatched = false; break; }
    }
    if (allMatched) out.push({ id: r.id, name: r.name, stage: setup.stages[r.stage], score, why });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 8);
}

export function stats(s) {
  const setup = setupOf(s); const last = setup.stages.length - 1;
  return { perStage: setup.stages.map((name, i) => { const rs = s.records.filter((r) => r.stage === i); return { name, count: rs.length, value: rs.reduce((a, r) => a + (r.fields.value || 0), 0) }; }),
    open: s.records.filter((r) => r.stage < last).reduce((a, r) => a + (r.fields.value || 0), 0), total: s.records.length };
}

// ---- guided walk-throughs: each step is a real action through the same rules
export const SCENARIOS = [
  { id: 'move', setup: 'consultancy', title: 'Move a record forward', blurb: 'Rules block it, then a workflow fires.', steps: [
    { as: 'member', select: 'e1', tab: 'overview', caption: 'Atlas Foods is in Scoping. The team wants to send a proposal.' },
    { as: 'member', select: 'e1', tab: 'overview', action: 'move', payload: { id: 'e1' }, expectFail: true, caption: 'The CRM will not let it move: a proposal needs a fee. The blocked attempt is in the history.' },
    { as: 'member', select: 'e1', tab: 'overview', action: 'edit', payload: { id: 'e1', key: 'value', value: '18000' }, caption: 'The team adds the fee. The history keeps the old value and the new one.' },
    { as: 'member', select: 'e1', tab: 'history', action: 'move', payload: { id: 'e1' }, caption: 'Now it moves to Proposal. The workflow creates a task and asks a manager to approve the pricing, with no manual steps.' },
  ] },
  { id: 'approve', setup: 'consultancy', title: 'Approval before the agreement', blurb: 'Only a manager can approve. Then e-signature.', steps: [
    { as: 'member', select: 'e2', tab: 'approvals', action: 'approve', payload: { id: 'e2', approvalId: 'a1' }, expectFail: true, caption: 'A team member tries to approve their own pricing. Only a manager can.' },
    { as: 'manager', select: 'e2', tab: 'approvals', action: 'approve', payload: { id: 'e2', approvalId: 'a1' }, caption: 'The manager approves the pricing sign-off.' },
    { as: 'manager', select: 'e2', tab: 'overview', action: 'move', payload: { id: 'e2' }, expectFail: true, caption: 'The agreement stage still needs the decision maker. The rules say exactly what is missing.' },
    { as: 'manager', select: 'e2', tab: 'overview', action: 'edit', payload: { id: 'e2', key: 'decisionMaker', value: 'Marco Rossi' }, caption: 'The team adds the decision maker.' },
    { as: 'manager', select: 'e2', tab: 'overview', action: 'move', payload: { id: 'e2' }, caption: 'Now the record moves to Agreement, and a task to send the agreement is created.' },
    { as: 'manager', select: 'e2', tab: 'overview', action: 'signature', payload: { id: 'e2', step: 'send' }, caption: 'The agreement goes out for e-signature (a sample connection).' },
    { as: 'manager', select: 'e2', tab: 'overview', action: 'signature', payload: { id: 'e2', step: 'sign' }, caption: 'The client signs. The record can now move to Delivery.' },
    { as: 'manager', select: 'e2', tab: 'history', action: 'move', payload: { id: 'e2' }, caption: 'Delivery starts. The kickoff and invoice tasks appear, and billing is notified.' },
  ] },
  { id: 'extract', setup: 'consultancy', title: 'Read a document', blurb: 'Extract fields, then review before applying.', steps: [
    { as: 'member', select: 'e3', tab: 'documents', action: 'extract', payload: { id: 'e3', text: 'QUOTE\nClient: Bayview Clinics\nAttn: Dr. Amara Okafor\namara@bayview.example\nTotal fee: $27,500' }, caption: 'The team pastes a quote. The CRM finds the fee, the contact and an email.' },
    { as: 'member', select: 'e3', tab: 'documents', action: 'applyExtraction', payload: { id: 'e3', keys: ['value', 'email'] }, caption: 'The reviewer ticks the fields they trust and applies them. Nothing is applied automatically.' },
    { as: 'member', select: 'e3', tab: 'overview', action: 'summarise', payload: { id: 'e3' }, caption: 'A draft summary is written from the record. It stays a draft until someone reviews it.' },
  ] },
  { id: 'import', setup: 'consultancy', title: 'Bring in your old data', blurb: 'Preview, catch problems, then import.', steps: [
    { as: 'member', import: true, caption: 'A spreadsheet export is pasted in. The CRM maps the columns and checks every row.' },
    { as: 'member', import: 'commit', caption: 'Only the clean rows are imported. A duplicate and two problem rows are held back, with reasons.' },
  ] },
  { id: 'search', setup: 'consultancy', title: 'Find anything', blurb: 'Search finds notes, fees and contracts.', steps: [
    { as: 'member', search: 'contract january', caption: 'Searching "contract january" finds the record where a client asked for a January start, even though the word "contract" is in the note.' },
    { as: 'member', search: 'price fixed', caption: 'Searching "price" also finds fees. Each result says why it matched.' },
  ] },
  { id: 'custom', setup: 'recruiting', title: 'Make it yours', blurb: 'Your terms, stages and rules.', steps: [
    { as: 'member', setup: 'recruiting', select: 'p2', tab: 'overview', caption: 'The same CRM for a recruitment agency: Placements instead of Engagements, its own stages, fields and rules.' },
    { as: 'member', setup: 'recruiting', select: 'p2', tab: 'approvals', caption: 'A "Fee sign-off" approval guards the Offer stage here. Every business gets its own gates.' },
  ] },
];

export function runStep(s, step, ui = {}) {
  if (step.import) { if (step.import === 'commit') return commitImport(s, step.as, ui.preview); return { ok: true, message: '', preview: previewImport(s, SAMPLE_CSV) }; }
  if (step.search) return { ok: true, message: '', results: search(s, step.search) };
  if (!step.action) return ok('');
  const res = act(s, step.as, step.action, step.payload || {});
  return res;
}
