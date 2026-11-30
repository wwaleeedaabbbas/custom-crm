import test from 'node:test';
import assert from 'node:assert/strict';
import { SETUPS, SCENARIOS, SAMPLE_CSV, newCrm, act, unmetGates, cleanField, summarise, extractFields, parseCsv, previewImport, commitImport, search, stats, runStep, setupOf } from '../public/engine.js';

const rec = (s, id) => s.records.find((r) => r.id === id);
const stageName = (s, id) => setupOf(s).stages[rec(s, id).stage];

test('every rule refers to a real stage and a real field, in both businesses', () => {
  for (const setup of Object.values(SETUPS)) {
    const keys = setup.fields.map(([k]) => k);
    for (const [stage, flow] of Object.entries(setup.flow)) {
      assert.ok(setup.stages.includes(stage), `${setup.id}: unknown stage ${stage}`);
      for (const k of flow.gates?.fields || []) assert.ok(keys.includes(k), `${setup.id}: unknown field ${k}`);
      if (flow.gates?.approval) assert.ok(setup.stages.some((st) => setup.flow[st]?.approvals?.includes(flow.gates.approval)), `${setup.id}: approval ${flow.gates.approval} is never requested`);
    }
    assert.ok(setup.signatureFrom < setup.stages.length);
  }
});

test('a record cannot move forward until its gates are met, and the message says exactly what is missing', () => {
  const s = newCrm();
  const r = act(s, 'member', 'move', { id: 'e1' });
  assert.equal(r.ok, false); assert.match(r.reason, /Cannot move to Proposal yet\. First add the fee/);
  assert.equal(stageName(s, 'e1'), 'Scoping');
  assert.equal(rec(s, 'e1').history[0].kind, 'alert', 'the blocked attempt is in the history');
  const r2 = act(s, 'member', 'move', { id: 'e2' });
  assert.match(r2.reason, /add the decision maker, wait for a manager to approve "Pricing sign-off"/);
});

test('moving forward fires the stage workflow once: tasks, approvals and history', () => {
  const s = newCrm(); act(s, 'member', 'edit', { id: 'e1', key: 'value', value: '18000' });
  const m = act(s, 'member', 'move', { id: 'e1' });
  assert.equal(m.ok, true); assert.equal(stageName(s, 'e1'), 'Proposal');
  const r = rec(s, 'e1');
  assert.ok(r.tasks.some((t) => t.title === 'Draft the proposal'));
  assert.equal(r.approvals.filter((a) => a.title === 'Pricing sign-off' && a.status === 'pending').length, 1);
  assert.ok(r.history.some((h) => h.kind === 'workflow' && /Created task: Draft the proposal/.test(h.text)));
  act(s, 'member', 'move', { id: 'e1', to: 'back' }); act(s, 'member', 'move', { id: 'e1' });
  assert.equal(r.tasks.filter((t) => t.title === 'Draft the proposal').length, 1, 'no duplicate tasks after going back and forward');
  assert.equal(r.approvals.filter((a) => a.title === 'Pricing sign-off').length, 1, 'no duplicate approvals');
});

test('only a manager can approve or reject, and rejection needs a reason', () => {
  const s = newCrm();
  const denied = act(s, 'member', 'approve', { id: 'e2', approvalId: 'a1' });
  assert.equal(denied.ok, false); assert.match(denied.reason, /Only a manager/);
  assert.equal(rec(s, 'e2').approvals[0].status, 'pending');
  assert.equal(rec(s, 'e2').history[0].kind, 'alert');
  assert.equal(act(s, 'manager', 'reject', { id: 'e2', approvalId: 'a1', note: '' }).ok, false);
  assert.equal(act(s, 'manager', 'reject', { id: 'e2', approvalId: 'a1', note: 'Fee is too low' }).ok, true);
  assert.match(unmetGates(s, rec(s, 'e2'), 'Agreement').join('|'), /rejected: request it again/);
  assert.equal(act(s, 'member', 'requestApproval', { id: 'e2', title: 'Pricing sign-off' }).ok, true);
  assert.equal(act(s, 'member', 'requestApproval', { id: 'e2', title: 'Pricing sign-off' }).ok, false, 'already pending');
  assert.equal(act(s, 'manager', 'approve', { id: 'e2', approvalId: rec(s, 'e2').approvals.at(-1).id }).ok, true);
});

test('the full path to Delivery needs the fields, the approval and a signed agreement', () => {
  const s = newCrm();
  act(s, 'manager', 'approve', { id: 'e2', approvalId: 'a1' });
  assert.equal(act(s, 'manager', 'move', { id: 'e2' }).ok, false);
  act(s, 'manager', 'edit', { id: 'e2', key: 'decisionMaker', value: 'Marco Rossi' });
  assert.equal(act(s, 'manager', 'move', { id: 'e2' }).ok, true);
  assert.equal(act(s, 'manager', 'move', { id: 'e2' }).ok, false, 'not signed yet');
  assert.match(act(s, 'manager', 'signature', { id: 'e2', step: 'sign' }).reason, /Nothing has been sent/);
  assert.equal(act(s, 'manager', 'signature', { id: 'e2', step: 'send' }).ok, true);
  assert.match(act(s, 'manager', 'move', { id: 'e2' }).reason, /wait for the signed agreement/);
  assert.equal(act(s, 'manager', 'invoice', { id: 'e2' }).ok, false, 'no invoice before signing');
  act(s, 'manager', 'signature', { id: 'e2', step: 'sign' });
  const m = act(s, 'manager', 'move', { id: 'e2' });
  assert.equal(m.ok, true); assert.equal(stageName(s, 'e2'), 'Delivery');
  assert.equal(s.notifications[0].text.startsWith('Billing:'), true);
  assert.equal(act(s, 'manager', 'invoice', { id: 'e2' }).ok, true);
  assert.equal(act(s, 'manager', 'invoice', { id: 'e2' }).ok, false, 'only one invoice');
  assert.equal(act(s, 'manager', 'move', { id: 'e2' }).ok, false, 'already at the last stage');
});

test('field edits are validated and the history shows the old and new value', () => {
  const s = newCrm();
  for (const [k, v] of [['value', 'abc'], ['value', '-5'], ['value', '99999999'], ['email', 'not-an-email'], ['contact', 'x'.repeat(81)], ['contact', '<script>']]) assert.equal(act(s, 'member', 'edit', { id: 'e1', key: k, value: v }).ok, false, k + ' ' + v);
  assert.equal(act(s, 'member', 'edit', { id: 'e1', key: 'nope', value: 'x' }).ok, false);
  act(s, 'member', 'edit', { id: 'e1', key: 'value', value: '$18,000' });
  assert.equal(rec(s, 'e1').fields.value, 18000);
  assert.equal(rec(s, 'e1').history[0].text, 'Fee (USD) changed: not set → $18,000');
  act(s, 'member', 'edit', { id: 'e1', key: 'value', value: '20000' });
  assert.equal(rec(s, 'e1').history[0].text, 'Fee (USD) changed: $18,000 → $20,000');
  assert.equal(act(s, 'member', 'edit', { id: 'e1', key: 'value', value: '20000' }).ok, false, 'no change, no history entry');
  assert.equal(cleanField('value', '').value, null);
});

test('tasks, notes and documents: validation, checks and history', () => {
  const s = newCrm(); const n = rec(s, 'e1').history.length;
  assert.equal(act(s, 'member', 'addTask', { id: 'e1', title: 'ab' }).ok, false);
  assert.equal(act(s, 'member', 'addTask', { id: 'e1', title: 'Call Priya' }).ok, true);
  const t = rec(s, 'e1').tasks.at(-1); act(s, 'member', 'toggleTask', { id: 'e1', taskId: t.id }); assert.equal(rec(s, 'e1').tasks.at(-1).done, true);
  assert.equal(act(s, 'member', 'note', { id: 'e1', text: '   ' }).ok, false); assert.equal(act(s, 'member', 'note', { id: 'e1', text: 'x'.repeat(301) }).ok, false);
  for (const name of ['setup.exe', 'run.js', 'nofile', '../x.pdf', 'a'.repeat(70) + '.pdf']) assert.equal(act(s, 'member', 'addDoc', { id: 'e1', name }).ok, false, name);
  assert.equal(act(s, 'member', 'addDoc', { id: 'e1', name: 'Brief.pdf' }).ok, true);
  assert.ok(rec(s, 'e1').history.length > n + 2);
});

test('connected tools are samples that log to the record and respect what the record has', () => {
  const s = newCrm();
  assert.equal(act(s, 'member', 'email', { id: 'e3', subject: 'Hello' }).ok, false, 'no email on file yet');
  assert.equal(act(s, 'member', 'email', { id: 'e1', subject: 'Scope questions' }).ok, true);
  assert.match(rec(s, 'e1').history[0].text, /Logged an email to Priya Nair: "Scope questions"/); assert.equal(rec(s, 'e1').history[0].source, 'Email (sample)');
  assert.equal(act(s, 'member', 'meeting', { id: 'e1' }).ok, true); assert.equal(rec(s, 'e1').history[0].source, 'Calendar (sample)');
  assert.equal(act(s, 'member', 'signature', { id: 'e1', step: 'send' }).ok, false, 'too early in the pipeline');
});

test('summaries are drafts, built from the record, and go stale when the record changes', () => {
  const s = newCrm();
  assert.match(summarise(s, rec(s, 'e2')), /Northline Logistics is at the Proposal stage.*Fee: \$24,000.*Waiting on approval: Pricing sign-off/);
  assert.match(summarise(s, rec(s, 'e1')), /Fee: not set.*Missing: .*fee/);
  assert.equal(act(s, 'member', 'acceptSummary', { id: 'e2' }).ok, false, 'nothing to accept yet');
  act(s, 'member', 'summarise', { id: 'e2' }); assert.equal(rec(s, 'e2').summary.status, 'draft');
  act(s, 'member', 'note', { id: 'e2', text: 'Called the client' });
  assert.match(act(s, 'member', 'acceptSummary', { id: 'e2' }).reason, /changed after this summary/);
  act(s, 'member', 'summarise', { id: 'e2' }); assert.equal(act(s, 'member', 'acceptSummary', { id: 'e2' }).ok, true); assert.equal(rec(s, 'e2').summary.status, 'accepted');
});

test('document extraction finds labelled fields, flags loose guesses and never applies anything by itself', () => {
  const found = extractFields('QUOTE\nClient: Bayview Clinics\nAttn: Dr. Amara Okafor\namara@bayview.example\nTotal fee: $27,500');
  const by = Object.fromEntries(found.map((f) => [f.key, f]));
  assert.equal(by.value.value, 27500); assert.equal(by.value.confidence, 'high'); assert.equal(by.email.value, 'amara@bayview.example'); assert.equal(by.contact.value, 'Dr. Amara Okafor');
  const loose = extractFields('We discussed roughly $12,000 for this.'); assert.equal(loose[0].confidence, 'check');
  const s = newCrm(); const before = JSON.stringify(rec(s, 'e3').fields);
  assert.equal(act(s, 'member', 'extract', { id: 'e3', text: 'short' }).ok, false);
  assert.equal(act(s, 'member', 'extract', { id: 'e3', text: 'nothing useful in here at all' }).ok, false);
  act(s, 'member', 'extract', { id: 'e3', text: 'Client: Bayview Clinics\nTotal fee: $27,500\nbayview@x.example' });
  assert.equal(JSON.stringify(rec(s, 'e3').fields), before, 'extraction alone changes nothing');
  assert.equal(act(s, 'member', 'applyExtraction', { id: 'e3', keys: [] }).ok, false);
  assert.equal(act(s, 'member', 'applyExtraction', { id: 'e3', keys: ['value'] }).ok, true);
  assert.equal(rec(s, 'e3').fields.value, 27500); assert.equal(rec(s, 'e3').fields.email, '', 'unticked fields are not applied');
  assert.equal(rec(s, 'e3').history[0].source, 'Document extraction (reviewed)');
});

test('CSV import maps columns, validates rows, catches duplicates and imports only clean rows', () => {
  const s = newCrm(); const before = s.records.length;
  const p = previewImport(s, SAMPLE_CSV);
  assert.deepEqual(p.counts, { ok: 2, invalid: 2, duplicate: 1 });
  const by = Object.fromEntries(p.rows.map((r) => [r.data.client, r]));
  assert.equal(by['Atlas Foods'].status, 'duplicate'); assert.match(by['Copperleaf Studio'].reasons.join(' '), /email/); assert.match(by['Redwood Partners'].reasons.join(' '), /fee/);
  assert.equal(by['Marlow & Finch'].data.value, 12500); assert.equal(by['Marlow & Finch'].stage, 1);
  assert.match(by['Silverline Health'].reasons.join(' '), /stage "Negotiation" not recognised/); assert.equal(by['Silverline Health'].stage, 0);
  assert.equal(s.records.length, before, 'previewing imports nothing');
  assert.equal(commitImport(s, 'member', null).ok, false);
  const c = act(s, 'member', 'commitImport', { preview: p }); assert.equal(c.ok, true); assert.equal(s.records.length, before + 2);
  const imported = s.records.at(-1); assert.equal(imported.history[0].source, 'CSV import');
  assert.equal(previewImport(s, SAMPLE_CSV).counts.duplicate >= 3, true, 'importing twice is caught as duplicates');
  assert.ok(previewImport(s, 'a,b\n1,2').error, 'no client column'); assert.ok(previewImport(s, 'x').error);
  assert.ok(previewImport(s, 'client\n' + 'a\n'.repeat(250)).error, 'row cap');
  assert.deepEqual(parseCsv('a,"b,c",d\n1,"say ""hi""",3\r\n'), [['a', 'b,c', 'd'], ['1', 'say "hi"', '3']]);
});

test('search finds notes, fees and contracts, explains why, and requires every word to match', () => {
  const s = newCrm();
  const r1 = search(s, 'contract january'); assert.equal(r1[0].id, 'e2'); assert.match(r1[0].why.join(' '), /note.*January/s);
  const r2 = search(s, 'price fixed'); assert.ok(r2.map((r) => r.id).includes('e1') && r2.map((r) => r.id).includes('e6'));
  assert.match(r2[0].why.join(' '), /via "(fee|budget|cost|value)"/);
  assert.deepEqual(search(s, 'contract zzzz'), []); assert.deepEqual(search(s, ''), []);
  assert.equal(search(s, 'fieldstone')[0].id, 'e4'); assert.ok(search(s, 'signed').map((r) => r.id).includes('e5'));
});

test('stats add up and the two businesses use their own words', () => {
  const s = newCrm(); const st = stats(s);
  assert.equal(st.total, 6); assert.equal(st.perStage.reduce((a, x) => a + x.count, 0), 6);
  assert.equal(st.open, 24000 + 36000 + 9000, 'open pipeline excludes the delivered engagement and records with no fee');
  const r = newCrm('recruiting');
  assert.equal(setupOf(r).record, 'Placement'); assert.deepEqual(setupOf(r).stages, ['Brief', 'Sourcing', 'Interviews', 'Offer', 'Placed']);
  assert.match(act(r, 'member', 'move', { id: 'p2' }).reason, /decision|hiring manager/i);
  assert.match(unmetGates(r, rec(r, 'p4'), 'Placed').join(), /signed offer letter/);
});

test('every guided walk-through runs and ends as described', () => {
  for (const sc of SCENARIOS) {
    const s = newCrm(sc.setup); const ui = {};
    for (const step of sc.steps) {
      const r = runStep(s, step, ui); if (r.preview) ui.preview = r.preview;
      assert.equal(r.ok !== false, !step.expectFail, `${sc.id}: ${step.caption} -> ${r.reason || r.message}`);
    }
  }
  const s = newCrm(); for (const st of SCENARIOS[1].steps) runStep(s, st); assert.equal(stageName(s, 'e2'), 'Delivery');
  const m = newCrm(); for (const st of SCENARIOS[0].steps) runStep(m, st); assert.equal(stageName(m, 'e1'), 'Proposal');
});
