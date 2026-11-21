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
    'Direct HTTP calls to the humanizer and ZeroGPT endpoints return 403 without the browser session. A Chromium browser with remote debugging enabled (port 9222) must be running and the dsh-cdp plugin connected. The browser may be minimized or headless. The tools in this plugin do the driving.',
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
    '',
    '## Detector facts',
    '',
    bullets(PATTERNS.detector.facts),
    '',
    'Endpoint: ' + PATTERNS.detector.api,
    'DOM: input ' + PATTERNS.detector.dom.input + ', button ' + PATTERNS.detector.dom.button + ', result ' + PATTERNS.detector.dom.result,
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
    '- Prefer zerogpt_check for verification loops; it opens one tab and reuses it for every attempt.',
    '- Use attempts 3 on a single check rather than three separate tool calls.',
    '- Use include_humanized_text false when only the score matters.',
    '- Keep the humanizer tab open across chunks; the tool does this automatically.',
    '',
    '## Limitations',
    '',
    'A low ZeroGPT score is not a guarantee against other detectors. Humanizer rewrites can introduce awkward phrasing; review the result before submitting academic work.',
  ].join('\n');
}

export const SKILL_DESCRIPTION = 'Humanize writing and drive the ZeroGPT AI score below a target. Use when the user asks to humanize text, bypass AI detection, or check AI confidence. Encodes the observed writing patterns, structural formatting rules, detector quirks, and efficient verification workflow.';
