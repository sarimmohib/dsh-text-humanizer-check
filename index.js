/**
 * @local/text-humanizer-check
 *
 * Host plugin for DeepSeek Harness. Registers:
 *   - the text-humanizing skill (all observed writing patterns and detector quirks)
 *   - three agent tools: humanize_check, zerogpt_check, apply_patterns
 *
 * All browser work goes through the dsh-cdp plugin's loopback route. The route
 * is discovered from the live webServer origin so restarts on a new port work.
 */

import { configureCDP } from './lib/cdp.js';
import { createTools, createSkillProvider } from './lib/tools.js';

export const name = 'text-humanizer-check';
export const inject = ['tools', 'skills', 'webServer'];

export function apply(ctx) {
  try {
    configureCDP(ctx.webServer.getOrigin());
  } catch {
    // Fall back to DSH_WEB_URL inside the cdp module.
    configureCDP(process.env.DSH_WEB_URL);
  }

  ctx.effect(() => ctx.skills.registerProvider(() => createSkillProvider()), 'text-humanizer-check: skill provider');

  for (const spec of createTools()) {
    ctx.tools.register(spec);
  }
}
