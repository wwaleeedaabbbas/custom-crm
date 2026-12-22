import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkedFields } from '../public/ai-rules.js';

const doc = 'Client: Bayview Clinics\nTotal fee: $27,500\namara@bayview.example';
const keys = ['client', 'value', 'email'];

test('a field needs a real quote and must pass the field rules', () => {
  const out = checkedFields({ fields: [
    { key: 'client', value: 'Bayview Clinics', evidence: 'Client: Bayview Clinics', confidence: 'high' },
    { key: 'value', value: '99000', evidence: 'Total fee: $27,500', confidence: 'high' },
    { key: 'email', value: 'not-an-email', evidence: 'amara@bayview.example' },
    { key: 'owner', value: 'x', evidence: 'Client' },
  ] }, doc, keys);
  assert.deepEqual(out.map((f) => [f.key, f.confidence]), [['client', 'high'], ['value', 'check']]);
  assert.deepEqual(checkedFields({ fields: [{ key: 'client', value: 'Acme', evidence: 'Client: Acme' }] }, doc, keys), []);
});
