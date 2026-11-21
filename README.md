# DSH Text Humanizer & AI Check

A DeepSeek Harness plugin that rewrites text with online humanizers and measures the result with ZeroGPT, entirely through a browser driven in the background over CDP.

It also ships a text-humanizing skill containing the writing patterns, detector quirks and structural formatting rules learned from repeated real-world testing, so the agent already knows what tends to lower a score.

## Features

- humanize_check - chunk, humanize, check, optionally repeat until a target score is reached.
- zerogpt_check - measure any text without rewriting it; one tab reused across attempts.
- apply_patterns - apply the structural formatting rules offline.
- text-humanizing skill - loaded on demand when a humanizing task comes up.

## Requirements

- DeepSeek Harness with the @dougen/dsh-cdp plugin enabled and connected.
- A Chromium-family browser (Chrome, Edge, Brave, Thorium, etc.) running with remote debugging on port 9222 and approved for CDP access. It can be minimized or headless.

Direct HTTP calls to the humanizer and ZeroGPT APIs return 403 without the browser session, so the browser is required.

## Install

Clone this repository, then in a DSH session install the bundle from the cloned directory:

    plugin_manager install_bundle target=<absolute path to the cloned folder>

Restart DSH if the bundle does not activate immediately.

## Usage

Once installed, just ask: "Humanize this assignment and make sure ZeroGPT shows under 10 percent."
The agent loads the skill and calls the tools. Manual examples:

    humanize_check({ text, sections: true, target: 10, max_rounds: 3 })
    zerogpt_check({ text, attempts: 5 })
    apply_patterns({ text })

## Patterns encoded in the skill

- Plain bullets score far lower than numbered lists.
- Short section headers (Brainstorming, Map) beat long ones (a. BRAINSTORMING (18 ideas), Mind Map).
- Separator lines made of = help; literal triple-asterisk markers hurt.
- ZeroGPT scores vary between runs on identical text, so check several times and keep the lowest.
- Whole-document scores are not the mean of section scores; verify the exact final text.
- The humanizer strips numbered lists and device labels, so apply structure afterwards.
- Chunk at about 800 characters and retry transient humanizer errors.
- Click the ZeroGPT Detect button with JavaScript to avoid overlay interception.

## Testing

    node --test test/patterns.test.js   # offline unit tests
    node test/integration.mjs           # needs a connected browser

## License

MIT - see LICENSE.