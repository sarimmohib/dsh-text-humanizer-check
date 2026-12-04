// Smoke test: score and humanize with no browser involved.
import { scoreText } from '../lib/detector.js';
import { humanize } from '../lib/humanize.js';

const aiText = 'Artificial intelligence has revolutionized numerous aspects of modern society. '
  + 'It is important to note that these technological advancements have significantly impacted '
  + 'various industries. Furthermore, the integration of AI systems has facilitated unprecedented '
  + 'levels of efficiency and productivity across multiple sectors. In conclusion, the '
  + 'transformative potential of artificial intelligence cannot be overstated.';

console.log('--- detector (HTTP) ---');
const scored = await scoreText(aiText, { attempts: 2 });
console.log('  engine:', scored.engine, 'percent:', scored.percent,
  'words:', scored.textWords, 'flagged:', scored.flaggedSentences);

console.log('--- humanizer (HTTP, no browser) ---');
const out = await humanize(aiText, { backend: 'humanizeai', maxChars: 800 });
console.log('  backend:', out.backend, 'engine:', out.engine, 'chunks:', out.chunks);
console.log('  text:', out.text.slice(0, 180).replace(/\n/g, ' '));

console.log('--- re-score the humanized text ---');
const after = await scoreText(out.text, { attempts: 2 });
console.log('  percent:', after.percent, 'engine:', after.engine);
