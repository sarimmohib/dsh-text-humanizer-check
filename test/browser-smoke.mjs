// Verify the private headless browser launches, evaluates, and cleans up.
import { PrivateBrowser, resolveBinary, shutdownBrowser } from '../lib/browser.js';

console.log('binary:', resolveBinary());

const t0 = Date.now();
const browser = await PrivateBrowser.launch();
console.log('launched in', Date.now() - t0, 'ms');

const page = await browser.newPage('data:text/html,<title>ok</title><body><h1 id=t>hello</h1></body>', { settleMs: 200 });
console.log('title:', await page.evaluate('document.title'));
console.log('h1:', await page.evaluate('document.querySelector("#t").textContent'));
console.log('async eval:', await page.evaluate('(async()=>{await new Promise(r=>setTimeout(r,120));return 6*7;})()', { awaitPromise: true }));

await page.close();
await browser.close();
await shutdownBrowser();
console.log('closed cleanly');
