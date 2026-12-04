/**
 * @local/text-humanizer-check
 *
 * Host plugin for DeepSeek Harness. Registers:
 *   - the text-humanizing skill (observed writing patterns and detector quirks)
 *   - three agent tools: humanize_check, zerogpt_check, apply_patterns
 *
 * Humanizing and scoring both run over plain HTTP, so no browser the user has
 * open is involved. The only browser use is a private, throwaway headless
 * instance that the plugin launches itself for the undetectable backend (and
 * as a scoring fallback). The dsh-cdp plugin is not required.
 */

import { createTools, createSkillProvider } from './lib/tools.js';
import { shutdownBrowser } from './lib/browser.js';

export const name = 'text-humanizer-check';
export const inject = ['tools', 'skills'];

export function apply(ctx) {
  ctx.effect(() => ctx.skills.registerProvider(() => createSkillProvider()), 'text-humanizer-check: skill provider');

  for (const spec of createTools()) {
    ctx.tools.register(spec);
  }

  ctx.effect(() => () => { shutdownBrowser().catch(() => {}); }, 'text-humanizer-check: headless browser cleanup');
}
