// Live integration test. Requires dsh-cdp connected with a browser on port 9222.
// Set WEB_URL to the DSH Web origin if it is not the default.
process.env.DSH_WEB_URL = process.env.WEB_URL || 'http://127.0.0.1:51554';

const { createTools } = await import('../lib/tools.js');
const specs = Object.fromEntries(createTools().map((spec) => [spec.name, spec]));

function assert(condition, message) {
  if (!condition) throw new Error('ASSERT FAILED: ' + message);
  console.log('PASS: ' + message);
}

const sample = 'Regular practice improves writing more than occasional cramming. Short daily sessions help ideas settle and make revision easier for most students.';

console.log('--- apply_patterns ---');
const patterned = await specs.apply_patterns.execute({ text: 'Brainstorming\n\n1. First idea\n2. Second idea\n\n*** Main claim ***' });
assert(patterned.text.includes('• First idea'), 'numbered list converted to bullets');
assert(!patterned.text.includes('***'), 'literal markers removed');
assert(patterned.changed === true, 'changed flag set');

console.log('--- zerogpt_check ---');
const score = await specs.zerogpt_check.execute({ text: sample, attempts: 3, target: 10 });
assert(typeof score.ai_confidence === 'number', 'numeric confidence returned');
assert(score.attempts >= 1 && score.attempts <= 3, 'attempt count bounded');
assert(typeof score.under_target === 'boolean', 'under_target flag returned');
console.log('  score:', score.ai_confidence + '%', 'attempts:', score.attempts);

console.log('--- humanize_check ---');
const humanized = await specs.humanize_check.execute({
  text: sample,
  backend: 'humanizeai',
  target: 10,
  max_rounds: 2,
  attempts: 2,
  include_humanized_text: true,
});
assert(typeof humanized.ai_confidence === 'number', 'humanize_check numeric confidence');
assert(humanized.backend_used === 'humanizeai', 'backend reported');
assert(humanized.rounds >= 1 && humanized.rounds <= 2, 'rounds bounded');
assert(typeof humanized.humanized_text === 'string' && humanized.humanized_text.length > 20, 'humanized text returned');
console.log('  score:', humanized.ai_confidence + '%', 'rounds:', humanized.rounds, 'backend:', humanized.backend_used);

console.log('ALL INTEGRATION TESTS PASSED');
