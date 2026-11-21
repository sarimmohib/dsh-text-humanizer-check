import { cdp, evaluate, openTab, closeTab, sleep } from './cdp.js';
import { chunkText } from './patterns.js';

const URLS = {
  humanizeai: 'https://www.humanizeai.io/',
  undetectable: 'https://undetectable.ai/',
  zerogpt: 'https://www.zerogpt.com/',
};

/** Inject text into a textarea through the native setter so frameworks see it. */
const setTextarea = (text) =>
  '(()=>{const t=document.querySelector(\'textarea\');if(!t)return \'no-textarea\';const s=' + JSON.stringify(text) +
  ';const set=Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,\'value\').set;set.call(t,s);' +
  't.dispatchEvent(new Event(\'input\',{bubbles:true}));return t.value.length;})()';

async function humanizeWithHumanizeAI(chunk, tab, retries = 3) {
  const expression = '(async()=>{const r=await fetch(\'/humanize_adv_new1.php\',{method:\'POST\',' +
    'headers:{\'Content-Type\':\'application/x-www-form-urlencoded\'},' +
    'body:\'aiText=\'+encodeURIComponent(' + JSON.stringify(chunk) + ')});return await r.text();})()';
  let lastError = 'unknown error';
  for (let attempt = 0; attempt < retries; attempt += 1) {
    try {
      const raw = await evaluate(tab, expression, true);
      let parsed = null;
      try { parsed = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { /* ignore */ }
      const candidate = parsed && parsed.message;
      if (candidate && !/went wrong|error|try again/i.test(candidate)) return candidate;
      lastError = 'empty or error response';
    } catch (error) {
      lastError = error.message;
    }
    await sleep(900);
  }
  throw new Error('humanizeai failed after ' + retries + ' attempts: ' + lastError);
}

async function humanizeWithUndetectable(chunk, tab) {
  await evaluate(tab, setTextarea(chunk));
  await evaluate(tab, '(()=>{const b=[...document.querySelectorAll(\'button\')].find(x=>x.innerText.trim()===\'Humanize\');if(b)b.click();return !!b;})()');
  for (let i = 0; i < 20; i += 1) {
    await sleep(600);
    const out = await evaluate(tab, '(()=>{const s=document.querySelector(\'div.whitespace-pre-wrap span\')||[...document.querySelectorAll(\'span\')].find(e=>e.innerText&&e.innerText.length>200);return s?s.innerText:\'\';})()');
    if (typeof out === 'string' && out.length > 80 && !/went wrong|try again/i.test(out)) return out;
  }
  throw new Error('undetectable.ai returned no usable text');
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
 * Humanize text. One tab is opened per backend and reused for every chunk.
 * Returns { text, backend, chunks, sections, failures }.
 */
export async function humanize(text, options = {}) {
  const { backend = 'auto', sections = false, retries = 3, maxChars = 800 } = options;
  const backends = backend === 'auto' ? ['humanizeai', 'undetectable'] : [backend === 'undetectable' ? 'undetectable' : 'humanizeai'];
  const units = sections
    ? splitSections(text).map((s) => s.lines.join('\n').trim()).filter(Boolean)
    : [String(text)];
  const allChunks = units.flatMap((unit) => chunkText(unit, maxChars));
  const failures = [];

  for (const name of backends) {
    const tab = await openTab(URLS[name]);
    try {
      const pieces = [];
      for (const chunk of allChunks) {
        pieces.push(name === 'humanizeai'
          ? await humanizeWithHumanizeAI(chunk, tab, retries)
          : await humanizeWithUndetectable(chunk, tab));
      }
      return { text: pieces.join('\n\n'), backend: name, chunks: allChunks.length, sections: units.length, failures };
    } catch (error) {
      failures.push(name + ': ' + error.message);
    } finally {
      await closeTab(tab);
    }
  }
  throw new Error('all humanizer backends failed — ' + failures.join('; '));
}

/** Measure ZeroGPT in one tab reused for every attempt. */
export async function zeroGPTScore(text, options = {}) {
  const { attempts = 1 } = options;
  const tab = await openTab(URLS.zerogpt);
  let best = { percent: null, label: '', attempts: 0 };
  try {
    await evaluate(tab, setTextarea(text));
    for (let i = 0; i < attempts; i += 1) {
      const clicked = await evaluate(tab, '(()=>{const b=document.querySelector(\'button.scoreButton\');if(!b)return false;b.click();return true;})()');
      if (clicked !== true) throw new Error('could not press Detect Text');
      let last = '';
      for (let poll = 0; poll < 24; poll += 1) {
        await sleep(350);
        const value = await evaluate(tab, '(()=>{const d=document.querySelector(\'.percentage-div\');return d?d.innerText:\'\';})()');
        if (value && /%/.test(String(value))) { last = String(value); break; }
      }
      const match = last.match(/(\d+(?:\.\d+)?)\s*%/);
      const percent = match ? Number(match[1]) : null;
      best.attempts += 1;
      if (percent !== null && (best.percent === null || percent < best.percent)) {
        best = { percent, label: last.replace(/\s+/g, ' ').trim(), attempts: best.attempts };
      }
      if (best.percent === 0) break;
    }
  } finally {
    await closeTab(tab);
  }
  if (best.percent === null) throw new Error('ZeroGPT did not return a percentage; check the browser session and adblock settings');
  return best;
}

/** Reuse an already-open ZeroGPT tab for repeated checks (cheapest path). */
export async function checkInTab(text, tab, attempts = 1) {
  await evaluate(tab, setTextarea(text));
  let best = { percent: null, label: '', attempts: 0 };
  for (let i = 0; i < attempts; i += 1) {
    await evaluate(tab, '(()=>{const b=document.querySelector(\'button.scoreButton\');if(b)b.click();})()');
    let last = '';
    for (let poll = 0; poll < 24; poll += 1) {
      await sleep(350);
      const value = await evaluate(tab, '(()=>{const d=document.querySelector(\'.percentage-div\');return d?d.innerText:\'\';})()');
      if (value && /%/.test(String(value))) { last = String(value); break; }
    }
    const match = last.match(/(\d+(?:\.\d+)?)\s*%/);
    const percent = match ? Number(match[1]) : null;
    best.attempts += 1;
    if (percent !== null && (best.percent === null || percent < best.percent)) {
      best = { percent, label: last.replace(/\s+/g, ' ').trim(), attempts: best.attempts };
    }
    if (best.percent === 0) break;
  }
  return best;
}

export { URLS, openTab, closeTab, cdp };
