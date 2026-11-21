/**
 * Minimal client for the dsh-cdp plugin's loopback command route.
 * The route is discovered from the live webServer origin at activation time,
 * so it keeps working when DSH restarts on a new port.
 */

let route = null;

export function configureCDP(origin) {
  if (typeof origin === 'string' && origin.trim() !== '') {
    route = origin.replace(/\/$/, '') + '/api/dsh-cdp';
  }
}

function cdpRoot() {
  if (route) return route;
  const env = process.env.DSH_WEB_URL;
  if (env) return env.replace(/\/$/, '') + '/api/dsh-cdp';
  return 'http://127.0.0.1:61919/api/dsh-cdp';
}

export async function cdp(cmd, body = {}) {
  let res;
  try {
    res = await fetch(cdpRoot() + '?cmd=' + encodeURIComponent(cmd), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (error) {
    return { ok: false, error: 'unreachable', message: 'CDP route is unreachable; check that DSH Web and the browser-cdp plugin are running (' + error.message + ')' };
  }
  const raw = await res.text();
  try { return JSON.parse(raw); } catch { return { ok: false, error: 'bad-response', raw }; }
}

/** Evaluate an expression in a tab and unwrap the JSON-serialised result. */
export async function evaluate(tabId, expression, awaitPromise = false) {
  const r = await cdp('eval', { tabId, expression, awaitPromise });
  if (!r.ok) throw new Error(r.message || r.error || 'evaluation failed');
  let value = r.value;
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { /* keep as text */ }
  }
  return value;
}

export async function openTab(url, settleMs = 1200) {
  const open = await cdp('open', { url, settleMs });
  if (!open.ok) throw new Error(open.message || 'could not open ' + url);
  return open.id;
}

export async function closeTab(tabId) {
  if (!tabId) return;
  await cdp('close', { tabId });
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
