# Changelog

## 1.3.0

- **Installable by package name.** Renamed from the placeholder scope `@local/text-humanizer-check` to the unscoped `dsh-text-humanizer-check`, so the bundle installs with `dsh plugin add <spec>` instead of a `link:` to a working tree.
- **Publish metadata.** Dropped `"private": true`, added `publishConfig.access: public`, `repository`, `homepage` and `engines.dsh` (`>=0.2.2-rc.5`), which the plugin market uses to gate compatibility.
- **Market index.** Ships `market/index.json`, a `format: 1` index that lists the plugin with a `git` source pinned to a commit SHA. That makes a Discover listing work with no npm publication at all.
- **Bundle patch repointed** at the new name, along with the module header.
- No runtime behaviour changes: the 1.2.0 no-browser HTTP path is untouched.

## 1.2.0

- **No browser required for the normal path.** ZeroGPT scoring and humanizeai.io rewriting now run over plain HTTP, so the plugin no longer needs a browser you have open, port 9222, or the dsh-cdp plugin.
- **ZeroGPT over HTTP.** Scoring posts to `api.zerogpt.com/api/detect/detectText` with browser-shaped headers; a bare request is still refused with a 403 purchase wall. The response's `aiWords`, `textWords` and flagged-sentence count are surfaced.
- **humanizeai over HTTP.** The form endpoint is called directly. The session cookie helps but is not required.
- **Private headless browser.** undetectable.ai - and the scoring fallback - now use a throwaway Chromium the plugin launches itself: `--headless=new --remote-debugging-port=0`, a temp profile, the port read from `DevToolsActivePort`, CDP over Node's built-in `WebSocket`. No dependencies added, and it never attaches to the user's browser.
- **Removed `lib/cdp.js`** and the `webServer` injection; `inject` is now `['tools', 'skills']`.
- **Automatic browser discovery** across Chrome, Edge, Brave, Thorium and Vivaldi, overridable with `DSH_HUMANIZER_BROWSER`.
- **Browser lifecycle.** One instance per process, reused across calls, closed after 20 seconds idle and on plugin teardown.
- **Docs and skill rewritten** to drop the old claim that direct HTTP calls return 403.
- **Tests** split into offline, HTTP-only, browser-only and live integration; none of them need a port or a running browser.

## 1.1.0

- Structural pattern engine, skill provider and the three tools, driven through a browser on port 9222.

## 1.0.0

- Initial release.
