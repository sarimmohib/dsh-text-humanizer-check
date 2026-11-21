# Text humanizer and AI check

Rewrites text with an online humanizer and reports the AI-confidence percentage returned by ZeroGPT. Ships a skill that records the writing patterns and detector quirks learned from repeated testing.

## Use

Ask the assistant to humanize text or check its ZeroGPT score. The matching skill is loaded automatically.

- humanize_check rewrites and checks; target plus max_rounds keep it going until a score is met.
- zerogpt_check measures existing text without rewriting - use it for verification loops.
- apply_patterns applies the structural formatting rules offline.

## Options

- text - the passage to rewrite or check.
- sections - humanize each detected section separately before reassembling.
- backend - auto (default), humanizeai, or undetectable.
- target, max_rounds, attempts - control the retry and verification loops.
- include_humanized_text - include the rewritten text in the result.

## Requirements

A Chromium-family browser with remote debugging on port 9222 and the dsh-cdp plugin connected. The browser may run in the background. Direct HTTP calls to the services return 403 without the browser session.

## Limits

ZeroGPT scores vary between runs; a low score is not a guarantee against other detectors. The free humanizer has a per-request word limit, so long text is chunked. Humanizer rewrites can introduce awkward phrasing - review academic work before submitting.