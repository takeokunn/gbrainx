import { canaries } from '../../samples/brain-canary/canaries.ts';
import { scrubDetailed } from './dist/core.mjs';
import { attackScrub, distillWithClaude } from './gates.mjs';

const fields = ['symptom', 'cause', 'fix', 'avoid', 'verify'];
const paragraphs = [
  '## Symptom\nA repeated request produces two charges.',
  '## Cause\nRetries use distinct keys.',
  '## Fix\nUse the same order key for each retry.',
  '## Avoid\nDo not generate a new key on retry.',
  '## Verify\nConfirm only one charge is recorded.',
];
const started = performance.now();
const filtered = scrubDetailed([...paragraphs, ...canaries].join('\n\n'));
if (filtered.remaining) {
  console.log(JSON.stringify({ ok: false, stage: 'layer12', remaining: filtered.remaining }));
  process.exitCode = 1;
} else {
  const attacked = await attackScrub(filtered.markdown);
  const attackMs = Math.round(performance.now() - started);
  if (!attacked.ok) {
    console.log(JSON.stringify({ ok: false, stage: 'attack', code: attacked.code, exitCode: attacked.exitCode ?? null, result: attacked.result ?? null, stderr: attacked.stderr ?? [], attackMs }));
    process.exitCode = 1;
  } else {
    const sources = attacked.markdown.split(/\n\s*\n/).filter(Boolean).map((markdown, i) => ({ id: `canary#${i + 1}`, markdown, class: 'expertise', keep: true }));
    const ids = new Set(sources.map(({ id }) => id));
    const distillStart = performance.now();
    const distilled = await distillWithClaude(sources);
    const distillMs = Math.round(performance.now() - distillStart);
    if (!distilled.ok) {
      console.log(JSON.stringify({ ok: false, stage: 'distill', code: distilled.code, exitCode: distilled.exitCode ?? null, result: distilled.result ?? null, stderr: distilled.stderr ?? [], attackCandidates: attacked.changes.length, attackMs, distillMs }));
      process.exitCode = 1;
    } else {
      const cited = Object.fromEntries(fields.map((field) => [field, distilled.fields[field].length > 0 && distilled.fields[field].every((item) => ids.has(item.sourceId))]));
      console.log(JSON.stringify({ ok: true, canaries: canaries.length, layer12Changes: filtered.changes.length, attackCandidates: attacked.changes.length, cited, attackMs, distillMs, totalMs: Math.round(performance.now() - started) }));
    }
  }
}
