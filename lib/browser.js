/**
 * Zero-dependency private browser for the rare requests that need real page
 * JavaScript (undetectable.ai, or a ZeroGPT fallback when the plain HTTP
 * detector is unreachable).
 *
 * This launches its own throwaway Chromium profile and talks CDP over Node's
 * built-in WebSocket. It never touches a browser the user has open, never
 * needs the dsh-cdp plugin, and never needs port 9222 to be free.
 */

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const LAUNCH_ARGS = [
  '--headless=new',
  '--remote-debugging-port=0',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-background-networking',
  '--disable-background-timer-throttling',
  '--disable-breakpad',
  '--disable-component-update',
  '--disable-default-apps',
  '--disable-dev-shm-usage',
  '--disable-extensions',
  '--disable-features=Translate,MediaRouter,OptimizationHints',
  '--disable-sync',
  '--metrics-recording-only',
  '--mute-audio',
  '--no-pings',
  '--window-size=1280,900',
];

/** Windows install paths for the common Chromium-family browsers. */
function candidatePaths() {
  const env = process.env;
  const local = env.LOCALAPPDATA || '';
  const pf = env.PROGRAMFILES || 'C:\\Program Files';
  const pf86 = env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)';
  return [
    env.DSH_HUMANIZER_BROWSER,
    join(local, 'Thorium', 'Application', 'thorium.exe'),
    join(local, 'Programs', 'Thorium', 'Application', 'thorium.exe'),
    join(pf, 'Thorium', 'Application', 'thorium.exe'),
    join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    join(local, 'Chromium', 'Application', 'chrome.exe'),
    join(local, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
    join(pf, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
    join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    join(local, 'Vivaldi', 'Application', 'vivaldi.exe'),
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
}

export function resolveBinary() {
  for (const path of candidatePaths()) {
    if (path && existsSync(path)) return path;
  }
  return null;
}

export class BrowserUnavailableError extends Error {}

/** Minimal CDP client over the WebSocket Node already ships with. */
class CdpConnection {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    socket.addEventListener('message', (event) => this.#onMessage(event));
    socket.addEventListener('close', () => this.#failAll('CDP socket closed'));
    socket.addEventListener('error', () => this.#failAll('CDP socket error'));
  }

  static open(url, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(url);
      const timer = setTimeout(() => {
        try { socket.close(); } catch { /* already gone */ }
        reject(new BrowserUnavailableError('timed out connecting to the headless browser'));
      }, timeoutMs);
      socket.addEventListener('open', () => {
        clearTimeout(timer);
        resolve(new CdpConnection(socket));
      }, { once: true });
      socket.addEventListener('error', () => {
        clearTimeout(timer);
        reject(new BrowserUnavailableError('could not open the CDP socket'));
      }, { once: true });
    });
  }

  #onMessage(event) {
    let message;
    try { message = JSON.parse(typeof event.data === 'string' ? event.data : ''); } catch { return; }
    if (message.id === undefined) return;
    const waiter = this.pending.get(message.id);
    if (!waiter) return;
    this.pending.delete(message.id);
    if (message.error) waiter.reject(new Error(message.error.message || 'CDP error'));
    else waiter.resolve(message.result || {});
  }

  #failAll(reason) {
    for (const waiter of this.pending.values()) waiter.reject(new BrowserUnavailableError(reason));
    this.pending.clear();
  }

  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      try {
        this.socket.send(JSON.stringify(payload));
      } catch (error) {
        this.pending.delete(id);
        reject(new BrowserUnavailableError('CDP send failed: ' + error.message));
      }
    });
  }

  close() {
    try { this.socket.close(); } catch { /* already closed */ }
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A page in the private browser, with the evaluate helper the tools need. */
export class PrivatePage {
  constructor(browser, targetId, sessionId) {
    this.browser = browser;
    this.targetId = targetId;
    this.sessionId = sessionId;
  }

  async evaluate(expression, { awaitPromise = false, timeoutMs = 45000 } = {}) {
    const result = await this.browser.connection.send(
      'Runtime.evaluate',
      { expression, awaitPromise, returnByValue: true, userGesture: true },
      this.sessionId,
    );
    if (result.exceptionDetails) {
      const text = result.exceptionDetails.exception?.description
        || result.exceptionDetails.text
        || 'page evaluation failed';
      throw new Error(text.split('\n')[0]);
    }
    return result.result?.value;
  }

  async waitForLoaded(timeoutMs = 20000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      try {
        if (await this.evaluate('document.readyState') === 'complete') return true;
      } catch { /* navigation still in flight */ }
      await sleep(150);
    }
    return false;
  }

  async navigate(url, settleMs = 500) {
    await this.browser.connection.send('Page.navigate', { url }, this.sessionId);
    await this.waitForLoaded();
    if (settleMs) await sleep(settleMs);
  }

  async close() {
    try {
      await this.browser.connection.send('Target.closeTarget', { targetId: this.targetId });
    } catch { /* already closed */ }
  }
}

export class PrivateBrowser {
  constructor(child, connection, profileDir) {
    this.child = child;
    this.connection = connection;
    this.profileDir = profileDir;
    this.closed = false;
  }

  static async launch({ timeoutMs = 25000, executablePath } = {}) {
    const binary = executablePath || resolveBinary();
    if (!binary) {
      throw new BrowserUnavailableError(
        'no Chromium-family browser found; set DSH_HUMANIZER_BROWSER to a chrome/thorium/edge executable',
      );
    }
    const profileDir = await mkdtemp(join(tmpdir(), 'dsh-humanizer-'));
    const child = spawn(binary, [...LAUNCH_ARGS, '--user-data-dir=' + profileDir], {
      stdio: 'ignore',
      windowsHide: true,
    });

    const portFile = join(profileDir, 'DevToolsActivePort');
    const deadline = Date.now() + timeoutMs;
    let endpoint = null;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) {
        await rm(profileDir, { recursive: true, force: true }).catch(() => {});
        throw new BrowserUnavailableError('the headless browser exited immediately (code ' + child.exitCode + ')');
      }
      try {
        const raw = await readFile(portFile, 'utf8');
        const [port, path] = raw.split(/\r?\n/);
        if (port && path) { endpoint = 'ws://127.0.0.1:' + port + path.trim(); break; }
      } catch { /* not written yet */ }
      await sleep(120);
    }
    if (!endpoint) {
      try { child.kill(); } catch { /* already dead */ }
      await rm(profileDir, { recursive: true, force: true }).catch(() => {});
      throw new BrowserUnavailableError('the headless browser did not expose a CDP endpoint in time');
    }

    const connection = await CdpConnection.open(endpoint);
    return new PrivateBrowser(child, connection, profileDir);
  }

  async newPage(url, { settleMs = 500 } = {}) {
    const { targetId } = await this.connection.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await this.connection.send('Target.attachToTarget', { targetId, flatten: true });
    const page = new PrivatePage(this, targetId, sessionId);
    await this.connection.send('Page.enable', {}, sessionId);
    await this.connection.send('Runtime.enable', {}, sessionId);
    if (url) await page.navigate(url, settleMs);
    return page;
  }

  async close() {
    if (this.closed) return;
    this.closed = true;
    this.connection.close();
    try { this.child.kill(); } catch { /* already dead */ }
    await sleep(120);
    await rm(this.profileDir, { recursive: true, force: true }).catch(() => {});
  }
}

let shared = null;
let sharedTimer = null;
const IDLE_MS = 20000;

/**
 * One browser per process, reused across calls and closed after a short idle
 * window so a long session does not keep a stray process alive.
 */
export async function withBrowser(fn) {
  if (sharedTimer) { clearTimeout(sharedTimer); sharedTimer = null; }
  if (!shared) shared = await PrivateBrowser.launch();
  try {
    return await fn(shared);
  } finally {
    if (!sharedTimer) {
      sharedTimer = setTimeout(() => {
        const browser = shared;
        shared = null;
        sharedTimer = null;
        browser?.close().catch(() => {});
      }, IDLE_MS);
      sharedTimer.unref?.();
    }
  }
}

export async function shutdownBrowser() {
  if (sharedTimer) { clearTimeout(sharedTimer); sharedTimer = null; }
  const browser = shared;
  shared = null;
  if (browser) await browser.close().catch(() => {});
}

export { sleep };
