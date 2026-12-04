# Text humanizer and AI check

Rewrites text with an online humanizer and reports the AI-confidence percentage returned by ZeroGPT. Both calls go out over plain HTTP, so nothing depends on a browser being open. Ships a skill that records the writing patterns and detector quirks learned from repeated testing.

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

## Transport

- Scoring posts JSON to https://api.zerogpt.com/api/detect/detectText. Browser-shaped headers are required; a bare request is refused with a 403 purchase wall.
- The humanizeai backend posts the form field aiText to https://www.humanizeai.io/humanize_adv_new1.php.
- The undetectable backend has no usable HTTP route and gates its free tier behind an account, so it is driven in a private headless Chromium that the plugin launches and discards itself. It is opt-in and reports a clear error when signed out. Your own browser is never attached to.

## Requirements

No companion plugin and no debugging port. Only the optional undetectable backend or a detector outage needs a Chromium-family browser to be installed; it is auto-detected, or set DSH_HUMANIZER_BROWSER to an explicit path.

## Limits

ZeroGPT scores vary between runs; a low score is not a guarantee against other detectors. The free humanizer has a per-request word limit, so long text is chunked. A fluent rewrite is not automatically a passing one, so always re-score. Humanizer rewrites can introduce awkward phrasing - review academic work before submitting.
