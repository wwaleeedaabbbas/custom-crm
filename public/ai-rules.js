import { cleanField, setupOf, unmetGates } from './engine.js';

const flat = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

export function factsFor(S, r) {
  const setup = setupOf(S); const next = setup.stages[r.stage + 1];
  return {
    name: r.name, owner: r.owner, stage: setup.stages[r.stage], nextStage: next || null, neededForNext: next ? unmetGates(S, r, next) : [],
    fields: Object.fromEntries(setup.fields.map(([k, l]) => [l, r.fields[k] || 'missing'])),
    openTasks: r.tasks.filter((t) => !t.done).map((t) => `${t.title} (due ${t.due})`),
    approvals: r.approvals.filter((a) => !a.superseded).map((a) => `${a.title}: ${a.status}`),
    signature: r.signature, notes: r.notes.slice(0, 4).map((n) => n.text),
  };
}

// every suggested field must quote the pasted text and pass the same field rules as typing it
export function checkedFields(result, text, keys) {
  const doc = flat(text); const seen = new Set(); const out = [];
  for (const f of Array.isArray(result?.fields) ? result.fields : []) {
    const key = String(f?.key); const evidence = String(f?.evidence ?? '').trim();
    if (!keys.includes(key) || seen.has(key) || evidence.length < 3 || !doc.includes(flat(evidence))) continue;
    const c = cleanField(key, f.value); if (!c.ok || c.value === '' || c.value == null) continue;
    const found = key === 'value' ? evidence.replace(/[,\s]/g, '').includes(String(c.value)) : flat(evidence).includes(flat(c.value));
    seen.add(key); out.push({ key, value: c.value, evidence: evidence.slice(0, 80), confidence: found && f.confidence === 'high' ? 'high' : 'check' });
  }
  return out;
}
