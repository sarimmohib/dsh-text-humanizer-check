/**
 * ZeroGPT scoring over plain HTTP.
 *
 * The site's own front end posts to this JSON endpoint, so no browser is
 * needed. It does insist on browser-shaped headers: a bare request is refused
 * with a 403 purchase wall. If the endpoint ever disappears, the caller falls
 * back to driving the page in a private headless browser.
 */

const ENDPOINT = 'https://api.zerogpt.com/api/detect/detectText';
const PAGE = 'https://www.zerogpt.com/';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
  + '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const HEADERS = {
  'content-type': 'application/json',
  'user-agent': UA,
  origin: 'https://www.zerogpt.com',
  referer: PAGE,
  accept: 'application/json, text/plain, */*',
  'accept-language': 'en-US,en;q=0.9',
};

/** Parse a percentage out of any ZeroGPT-shaped payload. */
function toPercent(data) {
  const raw = data?.fakePercentage ?? data?.percent ?? data?.ai;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

export class DetectorUnavailableError extends Error {}

async function scoreHttp(text) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify({ input_text: text }),
    signal: AbortSignal.timeout(40000),
  });
  const raw = await res.text();
  if (!res.ok) throw new DetectorUnavailableError('detector HTTP ' + res.status);
  let payload;
  try { payload = JSON.parse(raw); } catch { throw new DetectorUnavailableError('detector returned non-JSON'); }
  if (!payload?.success) {
    throw new DetectorUnavailableError('detector refused: ' + (payload?.message || 'unknown'));
  }
  const data = payload.data || {};
  const percent = toPercent(data);
  if (percent === null) throw new DetectorUnavailableError('detector returned no percentage');
  return {
    percent,
    isHuman: data.isHuman ?? (percent === 0),
    aiWords: Number(data.aiWords) || 0,
    textWords: Number(data.textWords) || 0,
    flaggedSentences: Array.isArray(data.h) ? data.h.length : 0,
    engine: 'http',
  };
}

/** Fallback: render the page in a private browser and read the result element. */
async function scoreHeadless(text) {
  const { withBrowser, sleep } = await import('./browser.js');
  return withBrowser(async (browser) => {
    const page = await browser.newPage(PAGE, { settleMs: 800 });
    try {
      await page.evaluate(`(()=>{const t=document.querySelector('textarea');if(!t)return false;
        const set=Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set;
        set.call(t,${JSON.stringify(text)});
        t.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
      const clicked = await page.evaluate(
        `(()=>{const b=document.querySelector('button.scoreButton');if(!b)return false;b.click();return true;})()`,
      );
      if (clicked !== true) throw new DetectorUnavailableError('could not press Detect Text');
      for (let i = 0; i < 40; i += 1) {
        await sleep(400);
        const shown = await page.evaluate(
          `(()=>{const d=document.querySelector('.percentage-div');return d?d.innerText:'';})()`,
        );
        const match = String(shown || '').match(/(\d+(?:\.\d+)?)\s*%/);
        if (match) {
          const percent = Number(match[1]);
          return {
            percent,
            isHuman: percent === 0,
            aiWords: 0,
            textWords: 0,
            flaggedSentences: 0,
            engine: 'browser',
          };
        }
      }
      throw new DetectorUnavailableError('ZeroGPT did not show a percentage');
    } finally {
      await page.close();
    }
  });
}

/**
 * Score text. Tries the HTTP endpoint first, then the headless page.
 * Returns the best (lowest) percentage across attempts, since the score
 * varies between identical runs.
 */
export async function scoreText(text, options = {}) {
  const { attempts = 1 } = options;
  const runs = Math.max(1, Math.min(8, attempts));
  const first = await scoreHttp(text).catch((error) => ({ __error: error }));
  if (first.__error) {
    try {
      return await scoreHeadless(text);
    } catch (fallbackError) {
      throw new DetectorUnavailableError(
        first.__error.message + ' (browser fallback also failed: ' + fallbackError.message + ')',
      );
    }
  }

  let best = first;
  for (let i = 1; i < runs && best.percent > 0; i += 1) {
    try {
      const next = await scoreHttp(text);
      if (next.percent < best.percent) best = next;
    } catch { /* keep the best we have */ }
  }
  best.attempts = runs;
  return best;
}

export { ENDPOINT as DETECTOR_ENDPOINT, PAGE as DETECTOR_PAGE };
