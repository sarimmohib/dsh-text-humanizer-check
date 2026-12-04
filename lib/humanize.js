/**
 * Online humanizer backends.
 *
 * Both primary backends are reachable over plain HTTP, so the common path needs
 * no browser at all:
 *   humanizeai   POST the form endpoint directly (a session cookie is optional)
 *   undetectable page-only; driven in a private headless browser on demand
 *
 * Nothing here touches a browser the user has open.
 */

import { chunkText } from './patterns.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
  + '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const URLS = {
  humanizeai: 'https://www.humanizeai.io/',
  undetectable: 'https://undetectable.ai/',
  undetectableHumanizer: 'https://undetectable.ai/ai-humanizer',
};

const HUMANIZEAI_ENDPOINT = 'https://www.humanizeai.io/humanize_adv_new1.php';
const HUMANIZEAI_HEADERS = {
  'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
  'user-agent': UA,
  origin: 'https://www.humanizeai.io',
  referer: 'https://www.humanizeai.io/',
  accept: '*/*',
  'accept-language': 'en-US,en;q=0.9',
  'x-requested-with': 'XMLHttpRequest',
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The service answers with "Something went wrong" on transient failures. */
function looksBroken(text) {
  return !text || /went wrong|try again|error|limit|too (long|short)/i.test(text);
}

async function humanizeaiHttp(chunk) {
  const res = await fetch(HUMANIZEAI_ENDPOINT, {
    method: 'POST',
    headers: HUMANIZEAI_HEADERS,
    body: 'aiText=' + encodeURIComponent(chunk),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error('humanizeai HTTP ' + res.status);
  const raw = await res.text();
  let payload;
  try { payload = JSON.parse(raw); } catch { throw new Error('humanizeai returned non-JSON'); }
  const out = payload?.message;
  if (looksBroken(out)) throw new Error('humanizeai returned an error response');
  return out;
}

async function humanizeWithHumanizeAI(chunk, retries = 3) {
  let lastError = 'unknown error';
  for (let attempt = 0; attempt < retries; attempt += 1) {
    try {
      return await humanizeaiHttp(chunk);
    } catch (error) {
      lastError = error.message;
    }
    await sleep(900 * (attempt + 1));
  }
  throw new Error('humanizeai failed after ' + retries + ' attempts: ' + lastError);
}

/** undetectable.ai exposes no usable HTTP route and gates free use behind an
 *  account, so its page is driven in a private headless browser. It only works
 *  if a signed-in profile is supplied via DSH_HUMANIZER_PROFILE. */
async function humanizeWithUndetectable(chunk) {
  const { withBrowser } = await import('./browser.js');
  return withBrowser(async (browser) => {
    const page = await browser.newPage(URLS.undetectableHumanizer, { settleMs: 4500 });
    try {
      await page.evaluate(`(()=>{const t=document.querySelector('textarea');if(!t)return false;
        const set=Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set;
        set.call(t,${JSON.stringify(chunk)});
        t.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
      await page.evaluate(`(()=>{const t=document.querySelector('textarea');if(!t)return false;
        const box=t.closest('form')||document.body;
        const b=[...box.querySelectorAll('button')].find(x=>/^humanize ai$/i.test(x.innerText.trim())&&x.offsetParent!==null&&!x.disabled);
        if(b){b.click();return true;}
        const any=[...document.querySelectorAll('button')].filter(x=>/^humanize ai$/i.test(x.innerText.trim()));
        if(any.length){any[any.length-1].click();return true;} return false;})()`);
      for (let i = 0; i < 25; i += 1) {
        await sleep(700);
        const out = await page.evaluate(
          `(()=>{const w=[...document.querySelectorAll('div.whitespace-pre-wrap')]
            .map(e=>e.innerText).filter(t=>t&&t.length>80&&!/TRUSTED BY/i.test(t));
            return w.length?w[0]:'';})()`,
        );
        if (typeof out === 'string' && out.length > 80 && !/went wrong|try again/i.test(out)) return out;
      }
      throw new Error('undetectable.ai returned no text while signed out; it needs a signed-in account');
    } finally {
      await page.close();
    }
  });
}

/** Split a structured document at section headings so each is humanized on its own. */
export function splitSections(text) {
  const re = /^(?:\s*)(?:\d+[.)]\s*|[a-f][.)]\s*)?(brainstorming|mind\s*map|main\s*idea|topic\s*sentences|cohesive\s*devices|essay)\b/im;
  const lines = String(text).split('\n');
  const sections = [];
  let current = { title: 'Document', lines: [] };
  for (const line of lines) {
    if (re.test(line) && current.lines.some((l) => l.trim())) {
      sections.push(current);
      current = { title: line.trim(), lines: [line] };
    } else {
      current.lines.push(line);
    }
  }
  if (current.lines.some((l) => l.trim())) sections.push(current);
  return sections.length ? sections : [{ title: 'Document', lines: [String(text)] }];
}

/**
 * Humanize text. Returns { text, backend, chunks, sections, failures, engine }.
 * Chunks are processed sequentially against the same backend.
 *
 * `auto` deliberately tries humanizeai only: it is the one backend that works
 * over plain HTTP. undetectable is opt-in because it needs a signed-in account.
 */
export async function humanize(text, options = {}) {
  const { backend = 'auto', sections = false, retries = 3, maxChars = 800 } = options;
  const order = backend === 'undetectable'
    ? ['undetectable']
    : backend === 'humanizeai'
      ? ['humanizeai']
      : ['humanizeai'];
  const units = sections
    ? splitSections(text).map((s) => s.lines.join('\n').trim()).filter(Boolean)
    : [String(text)];
  const allChunks = units.flatMap((unit) => chunkText(unit, maxChars));
  const failures = [];

  for (const name of order) {
    try {
      const pieces = [];
      for (const chunk of allChunks) {
        pieces.push(name === 'humanizeai'
          ? await humanizeWithHumanizeAI(chunk, retries)
          : await humanizeWithUndetectable(chunk));
      }
      return {
        text: pieces.join('\n\n'),
        backend: name,
        chunks: allChunks.length,
        sections: units.length,
        failures,
        engine: name === 'humanizeai' ? 'http' : 'browser',
      };
    } catch (error) {
      failures.push(name + ': ' + error.message);
    }
  }
  throw new Error('all humanizer backends failed — ' + failures.join('; '));
}

export { humanizeWithHumanizeAI, humanizeWithUndetectable };
