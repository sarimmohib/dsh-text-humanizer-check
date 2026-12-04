// Exercise the registered tools exactly as the agent would call them.
import { createTools } from '../lib/tools.js';

const specs = Object.fromEntries(createTools().map((s) => [s.name, s]));

function assert(cond, msg) {
  if (!cond) throw new Error('ASSERT FAILED: ' + msg);
  console.log('PASS: ' + msg);
}

const aiText = 'Artificial intelligence has revolutionized numerous aspects of modern society. '
  + 'It is important to note that these technological advancements have significantly impacted '
  + 'various industries. Furthermore, the integration of AI systems has facilitated unprecedented '
  + 'levels of efficiency and productivity across multiple sectors. In conclusion, the '
  + 'transformative potential of artificial intelligence cannot be overstated.';

console.log('--- apply_patterns ---');
const p = await specs.apply_patterns.execute({
  text: 'Brainstorming\n\n1. First idea\n2. Second idea\n\n*** Main claim ***',
});
assert(p.text.includes('• First idea'), 'numbered list becomes bullets');
assert(!p.text.includes('***'), 'asterisk markers stripped');
assert(p.changed === true, 'changed flag set');

console.log('--- zerogpt_check (no browser) ---');
const s = await specs.zerogpt_check.execute({ text: aiText, attempts: 2, target: 10 });
assert(typeof s.ai_confidence === 'number', 'numeric confidence');
assert(s.engine === 'http', 'scored over HTTP without a browser');
assert(s.under_target === false, 'clearly-AI text is over target');
console.log('  ->', s.ai_confidence + '%', s.note);

console.log('--- humanize_check (no browser) ---');
const h = await specs.humanize_check.execute({
  text: aiText,
  backend: 'auto',
  target: 10,
  max_rounds: 1,
  attempts: 2,
  include_humanized_text: true,
});
assert(typeof h.ai_confidence === 'number', 'numeric confidence');
assert(h.backend_used === 'humanizeai', 'humanizeai selected over HTTP');
assert(h.rounds === 1, 'rounds bounded');
assert(h.humanized_text.length > 50, 'rewritten text returned');
assert(h.humanized_text !== aiText, 'text actually changed');
console.log('  ->', h.ai_confidence + '%', 'backend:', h.backend_used, 'rounds:', h.rounds);
console.log('  text:', h.humanized_text.slice(0, 160));

console.log('\nALL TOOL TESTS PASSED');
