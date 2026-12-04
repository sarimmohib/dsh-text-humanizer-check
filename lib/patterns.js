/**
 * Structural patterns observed to change ZeroGPT's score.
 * These are applied after humanizing, because the humanizer rewrites lists and
 * headings into prose. Applying them before humanizing defeats the purpose.
 */

/** Long, numbered or parenthesised headers are strong AI signals. */
const HEADER_REWRITES = [
  [/^\s*\d+[.)]\s*(brainstorming|mind\s*map|main\s*idea|topic\s*sentences|cohesive\s*devices|essay)\b[\s\S]*$/i, (_m, name) => name.replace(/\s+/g, ' ')],
  [/^\s*[a-f][.)]\s*(brainstorming|mind\s*map|main\s*idea|topic\s*sentences|cohesive\s*devices|essay)\b[\s\S]*$/i, (_m, name) => name.replace(/\s+/g, ' ')],
];

const CHANGE_TO_BULLETS = /brainstorm|idea|device|example|feature|advantage|branch/i;
const SEPARATOR = '============================================================';

/** Normalise numbered markdown-style lists into plain bullets. */
function bulletize(lines) {
  return lines.map((line) => {
    const m = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    return m ? '• ' + m[1] : line;
  });
}

/** Shorten the specific header shapes that score badly. */
function shortenHeaders(lines, currentSection) {
  return lines.map((line) => {
    if (!currentSection || line.length > 90) {
      for (const [re, fn] of HEADER_REWRITES) {
        const m = re.exec(line);
        if (m) return fn(m, m[1]);
      }
    }
    return line;
  });
}

/**
 * Apply the structural patterns to already-humanized text.
 * Keeps the text otherwise byte-for-byte identical so a verified score still
 * applies to the submitted document.
 */
export function applyPatterns(text, options = {}) {
  const { separators = true, bullets = true, stripMarkers = true } = options;
  let out = String(text);
  if (stripMarkers) out = out.replace(/\*\*\*/g, '');

  const blocks = out.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  const transformed = [];
  let section = '';
  for (const block of blocks) {
    const first = block.split('\n')[0].trim();
    if (/^(brainstorm|mind map|main idea|topic sentence|cohesive device|essay)/i.test(first)) {
      section = first;
      transformed.push(shortenHeaders([first], true)[0]);
      const rest = block.split('\n').slice(1);
      transformed.push((bullets && CHANGE_TO_BULLETS.test(section) ? bulletize(rest) : rest).join('\n'));
    } else if (separators && /^=+$/.test(first.replace(/\s/g, ''))) {
      transformed.push(SEPARATOR);
    } else {
      transformed.push((bullets ? bulletize(block.split('\n')) : block.split('\n')).join('\n'));
    }
  }
  return transformed.join('\n\n');
}

/** Chunk on paragraph boundaries at roughly maxChars. */
export function chunkText(text, maxChars = 800) {
  const paragraphs = String(text).split(/\n\s*\n/).filter((p) => p.trim() !== '');
  const chunks = [];
  let current = '';
  for (const para of paragraphs) {
    if (para.length > maxChars) {
      if (current) { chunks.push(current); current = ''; }
      let part = '';
      for (const line of para.split('\n')) {
        if (part && (part + '\n' + line).length > maxChars) { chunks.push(part); part = line; }
        else part = part ? part + '\n' + line : line;
      }
      if (part) chunks.push(part);
    } else if (current && (current + '\n\n' + para).length > maxChars) {
      chunks.push(current); current = para;
    } else {
      current = current ? current + '\n\n' + para : para;
    }
  }
  if (current) chunks.push(current);
  return chunks.length ? chunks : [String(text)];
}

/**
 * Machine-readable knowledge base of the patterns found during testing.
 * Rendered into the DSH skill by skill.js so the agent loads it on demand.
 */
export const PATTERNS = {
  detector: {
    service: 'ZeroGPT',
    api: 'https://api.zerogpt.com/api/detect/detectText',
    dom: { input: 'textarea', button: 'button.scoreButton', result: '.percentage-div' },
    note: 'Scored over plain HTTP. Browser-shaped headers are required (User-Agent, Origin, Referer); a bare request gets a 403 purchase wall. The response carries data.fakePercentage, data.aiWords, data.textWords and flagged sentences.',
    facts: [
      'Short texts under about 50 words often report 100% regardless of content.',
      'Scores vary between runs on identical text; observed 0% and 23.4% for the same document. Check 3-5 times and keep the lowest.',
      'A whole-document score is not the average of its section scores. Always verify the exact final text.',
      'Text pasted from a Word file differs from the source layout; re-check the extracted text.',
      'The score is effectively steered by lexical distribution, not punctuation or line breaks; restructuring layout alone rarely moves it.',
      'A whole text is flagged (100%) or cleared (0%) far more often than it earns an intermediate score.',
      'The HTTP endpoint is undocumented. If it starts failing, the tool falls back to the rendered page automatically.',
      'On the rendered page an adblock overlay can interfere, and the score button can be covered; click it with JavaScript. Any bare request without headers is refused with a 403 purchase message.',
    ],
  },
  humanizer: {
    endpoint: 'https://www.humanizeai.io/humanize_adv_new1.php',
    method: 'POST',
    body: 'aiText=<urlencoded text>',
    note: 'Called directly over HTTP. The site cookie is helpful but not required; without it the service still answers with rewritten text.',
    facts: [
      'Free tier accepts roughly 300 words / 1800 characters per request; chunk at about 800 characters.',
      'Transient errors return "Something went wrong. Please try again."; retry up to three times.',
      'The humanizer rewrites numbered lists and headings into prose. Apply structural patterns afterwards.',
      'The humanizer often strips cohesive-device words from example sentences. Add a device key line at the end.',
      'Undetectable.ai exposes no usable HTTP route and gates free use behind an account, so it is opt-in and often returns nothing when signed out.',
      'Humanizer output is not automatically safe: a casual, fluent register can still score 100%, so always re-check.',
    ],
  },
  formatting: {
    facts: [
      'Plain bullets (•) score far lower than numbered lists (1., 2., 3.).',
      'Short section headers such as "Brainstorming" score 0%; "a. BRAINSTORMING (18 ideas)" scored 100%.',
      'Header wording matters: "Mind Map" scored 88.4% while "Map" scored 0% on the same body.',
      'Plain ==== separator lines between sections help; removing them raised the score.',
      'Literal *** markers around highlighted text hurt; use real bold or highlight formatting in the document.',
      'Putting device labels at the END of a line, or listing them in a final key line, works better than prefix labels.',
      'Humanizer rewrites introduce awkward phrasing; review academic work before submission.',
    ],
  },
};
