# DSH Text Humanizer & AI Check

A DeepSeek Harness plugin that rewrites text with an online humanizer and measures the result with ZeroGPT. Both services are called **over plain HTTP**, so the plugin no longer depends on a browser you have to keep open, on remote debugging port 9222, or on the dsh-cdp plugin.

It also ships a text-humanizing skill containing the writing patterns, detector quirks and structural formatting rules learned from repeated real-world testing, so the agent already knows what tends to lower a score.

## How it works

| Step | Transport | Browser needed |
| --- | --- | --- |
| ZeroGPT scoring | `POST https://api.zerogpt.com/api/detect/detectText` | no |
| Humanize with humanizeai.io | `POST https://www.humanizeai.io/humanize_adv_new1.php` | no |
| Humanize with undetectable.ai | private headless Chromium | yes, and needs a signed-in account |
| Structural patterns | local only | no |

The detector endpoint refuses a bare request with a 403 purchase wall, so the plugin sends browser-shaped headers (`User-Agent`, `Origin`, `Referer`, `Accept`). That is enough to get the real payload back.

When a browser is genuinely required, the plugin launches its **own** throwaway Chromium profile with `--headless=new --remote-debugging-port=0`, reads the chosen port from `DevToolsActivePort`, and drives CDP over Node's built-in `WebSocket`. It never attaches to a browser you have open, so your own tabs, logins and extensions are untouched, and the port never collides with anything.

`auto` uses humanizeai only. undetectable.ai gates its free tier behind an account despite advertising "No Signup", so it is opt-in and will report a clear error rather than hanging when signed out.

## Features

- `humanize_check` - chunk, humanize, check, optionally repeat until a target score is reached.
- `zerogpt_check` - measure any text without rewriting it; pure HTTP, so it is cheap to call repeatedly.
- `apply_patterns` - apply the structural formatting rules offline.
- `text-humanizing` skill - loaded on demand when a humanizing task comes up.

## Requirements

- DeepSeek Harness. No companion plugin is required.

Optionally, for the headless scoring fallback if the HTTP detector becomes unreachable:

- A Chromium-family browser installed (Chrome, Edge, Brave, Thorium, Vivaldi). It is detected automatically, or set `DSH_HUMANIZER_BROWSER` to an explicit executable path.

## Install

Install the bundle into the profile you actually run (`desktop`, `web`, …):

    dsh plugin --profile desktop add github:sarimmohib/dsh-text-humanizer-check

Then make sure `dsh-text-humanizer-check` is listed in that profile's
`dsh.profile.bundles` (step 3 of the install skill — the CLI does not always add it).
Restart DSH; profile changes only take effect in a new process.

Once published to npm you can use the shorter form:

    dsh plugin --profile desktop add dsh-text-humanizer-check

**Discover page.** [`market/index.json`](market/index.json) is a `format: 1` index that
pins this plugin to a commit SHA over git, so it can be listed in the plugin market
with no npm publication at all. Add its raw URL to the `plugin-market` row's
`config.indexes` list in your profile's `cordis.patch.yml`:

    - id: plugin-market
      name: "@deepseek-ai/dsh-plugin-market"
      config:
        indexes:
          - https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/index.json
          - https://raw.githubusercontent.com/sarimmohib/dsh-text-humanizer-check/master/market/index.json

`indexes` is a list, so this coexists with the community catalog.

## Usage

Once installed, just ask: "Humanize this assignment and make sure ZeroGPT shows under 10 percent."
The agent loads the skill and calls the tools. Manual examples:

    humanize_check({ text, sections: true, target: 10, max_rounds: 3 })
    zerogpt_check({ text, attempts: 5 })
    apply_patterns({ text })

## Migrating from 1.1

Version 1.2 removes `lib/cdp.js` and the `webServer` injection. Nothing is needed from you: the plugin stops touching the browser on port 9222, and the dsh-cdp plugin may be disabled or removed.

## Patterns encoded in the skill

- Plain bullets score far lower than numbered lists.
- Short section headers (Brainstorming, Map) beat long ones (a. BRAINSTORMING (18 ideas), Mind Map).
- Separator lines made of = help; literal triple-asterisk markers hurt.
- ZeroGPT scores vary between runs on identical text, so check several times and keep the lowest.
- Whole-document scores are not the mean of section scores; verify the exact final text.
- The humanizer strips numbered lists and device labels, so apply structure afterwards.
- Chunk at about 800 characters and retry transient humanizer errors.
- Humanizing does not guarantee a pass: a casual, fluent rewrite can still score 100%, so always re-score.

## Testing

    node --test test/patterns.test.js   # offline unit tests
    node test/tools-smoke.mjs           # tools end to end, no browser
    node test/browser-smoke.mjs         # private headless browser only
    node test/integration.mjs           # live HTTP calls

## License

MIT - see LICENSE.
