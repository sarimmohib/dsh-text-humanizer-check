import { PATTERNS } from './patterns.js';

function bullets(items) {
  return items.map((item) => '- ' + item).join('\n');
}

export function buildSkillBody() {
  return [
    '# Text humanizing and AI-score checking',
    '',
    'Use this when a user asks to humanize writing, lower an AI-detection score, or verify text with ZeroGPT.',
    '',
    '## Environment',
    '',
    'Both services are reached over plain HTTP: humanizing posts to the humanizeai.io form endpoint and scoring posts to the ZeroGPT detector endpoint. No browser the user has open is involved, and no port or extension has to be free. A private throwaway headless Chromium is launched only for the undetectable backend or if the detector endpoint stops answering. The tools in this plugin handle all of it.',
    '',
    '## Tools',
    '',
    '- humanize_check rewrites text and reports the lowest ZeroGPT percentage observed. Use max_rounds when a target is required.',
    '- zerogpt_check measures an existing text without rewriting it. This is much cheaper for repeated checks.',
    '- apply_patterns applies the structural rules below without calling any external service.',
    '',
    '## Workflow',
    '',
    '1. Call humanize_check with the user text. Set target 10 and max_rounds 3 when they need a sub-10% result.',
    '2. For long structured documents (assignments with several sections), humanize each section separately with sections true, then reassemble. The humanizer accepts only about 800 characters per request.',
    '3. Apply the structural patterns to the humanized text with apply_patterns or by following the rules below.',
    '4. Verify the exact final text with zerogpt_check. Copying from a Word file changes layout and can change the score.',
    '5. Do not polish the grammar of a passing rewrite. Fluent, tidy prose is exactly what the detector rewards with a high score; small awkwardnesses are load-bearing. Re-check after any edit.',
    '',
    '## Detector facts',
    '',
    bullets(PATTERNS.detector.facts),
    '',
    'Endpoint: ' + PATTERNS.detector.api,
    PATTERNS.detector.note,
    'Fallback DOM: input ' + PATTERNS.detector.dom.input + ', button ' + PATTERNS.detector.dom.button + ', result ' + PATTERNS.detector.dom.result,
    '',
    '## Humanizer facts',
    '',
    bullets(PATTERNS.humanizer.facts),
    '',
    'Endpoint: ' + PATTERNS.humanizer.endpoint + ' (' + PATTERNS.humanizer.method + ', ' + PATTERNS.humanizer.body + ').',
    PATTERNS.humanizer.note,
    '',
    '## Structural formatting rules',
    '',
    'These matter as much as the wording:',
    '',
    bullets(PATTERNS.formatting.facts),
    '',
    '## Efficiency',
    '',
    '- Prefer zerogpt_check for verification loops; attempts 3 in one call replaces three separate calls.',
    '- Use include_humanized_text false when only the score matters.',
    '- Scoring costs one HTTP round trip per attempt, so re-checking a short passage is cheap.',
    '',
    '## Limitations',
    '',
    'A low ZeroGPT score is not a guarantee against other detectors. Humanizer rewrites can introduce awkward phrasing; review the result before submitting academic work.',
  ].join('\n');
}

export const SKILL_DESCRIPTION = 'Humanize writing and drive the ZeroGPT AI score below a target. Use when the user asks to humanize text, bypass AI detection, or check AI confidence. Encodes the observed writing patterns, structural formatting rules, detector quirks, and efficient verification workflow.';
