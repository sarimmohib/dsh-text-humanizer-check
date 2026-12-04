import { humanize } from './humanize.js';
import { scoreText, DETECTOR_ENDPOINT } from './detector.js';
import { applyPatterns } from './patterns.js';
import { SKILL_DESCRIPTION, buildSkillBody } from './skill.js';

const TEXT_RESULT = {
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      text: { type: 'string' },
      changed: { type: 'boolean' }
    },
    required: ['text']
  },
  render: (_args, value) => [{ type: 'text', text: value.text }],
};

const SCORE_RESULT = {
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      ai_confidence: { type: 'number' },
      under_target: { type: 'boolean' },
      attempts: { type: 'number' },
      engine: { type: 'string' },
      note: { type: 'string' }
    },
    required: ['ai_confidence', 'under_target']
  },
  render: (_args, value) => [{ type: 'text', text: 'AI confidence: ' + value.ai_confidence + '% | under target: ' + (value.under_target ? 'yes' : 'no') + ' | attempts: ' + value.attempts + ' | engine: ' + value.engine + (value.note ? '\n' + value.note : '') }],
};

export function createTools() {
  return [
    {
      name: 'zerogpt_check',
      description: 'Measure the ZeroGPT AI-confidence percentage for an existing text without rewriting it. Calls the detector over plain HTTP, so no browser or open tab is needed; it falls back to a private headless browser only if that endpoint is unreachable. Use this for every repeated check.',
      parameters: {
        text: { type: 'string', required: true, description: 'The exact text to check, in the form that will be submitted.' },
        attempts: { type: 'number', description: 'How many checks to run; the lowest percentage is returned. Defaults to 3, maximum 8.' },
        target: { type: 'number', description: 'Target percentage. Defaults to 10.' }
      },
      output: SCORE_RESULT,
      async execute(args) {
        const text = typeof args?.text === 'string' ? args.text : '';
        if (!text.trim()) throw new Error('text must not be empty');
        const attempts = Math.max(1, Math.min(8, Number(args?.attempts) || 3));
        const target = Number(args?.target) || 10;
        const result = await scoreText(text, { attempts });
        return {
          ai_confidence: result.percent,
          under_target: result.percent < target,
          attempts: result.attempts ?? attempts,
          engine: result.engine,
          note: result.engine === 'http'
            ? result.textWords + ' words, ' + result.flaggedSentences + ' flagged sentences'
            : 'scored by driving the ZeroGPT page in a private headless browser',
        };
      },
    },
    {
      name: 'apply_patterns',
      description: 'Apply the structural formatting patterns that lower ZeroGPT scores without calling any external service: numbered lists become bullets, long section headers become short ones, and literal *** markers are removed. Use on already-humanized text.',
      parameters: {
        text: { type: 'string', required: true, description: 'The text to reformat.' },
        bullets: { type: 'boolean', description: 'Convert numbered list items to bullets. Defaults to true.' },
        separators: { type: 'boolean', description: 'Normalise ==== separator lines. Defaults to true.' },
        strip_markers: { type: 'boolean', description: 'Remove literal *** markers. Defaults to true.' }
      },
      output: TEXT_RESULT,
      async execute(args) {
        const text = typeof args?.text === 'string' ? args.text : '';
        const out = applyPatterns(text, {
          bullets: args?.bullets !== false,
          separators: args?.separators !== false,
          stripMarkers: args?.strip_markers !== false,
        });
        return { text: out, changed: out !== text };
      },
    },
    {
      name: 'humanize_check',
      description: 'Rewrite text with an online AI humanizer and measure the result with ZeroGPT. Use when the user asks to humanize writing, lower an AI-confidence score, or check text with ZeroGPT. Runs without any browser the user has open: the humanizeai backend and the ZeroGPT check are direct HTTP calls, and only the optional undetectable backend needs a private headless browser. Set target and max_rounds to keep rewriting until the score is under the target.',
      parameters: {
        text: { type: 'string', required: true, description: 'The text to humanize and check.' },
        backend: {
          type: 'string',
          enum: ['auto', 'humanizeai', 'undetectable'],
          description: 'Humanizer backend. auto uses humanizeai.io. undetectable needs a signed-in account and is rarely worth it. Defaults to auto.'
        },
        sections: { type: 'boolean', description: 'Humanize each detected section separately before reassembling. Use for structured assignments. Defaults to false.' },
        target: { type: 'number', description: 'Stop retrying once the score is below this percentage. Defaults to 10.' },
        max_rounds: { type: 'number', description: 'Maximum humanize-and-check rounds. Defaults to 1, maximum 5.' },
        attempts: { type: 'number', description: 'ZeroGPT checks per round; lowest score kept. Defaults to 3, maximum 8.' },
        apply_patterns: { type: 'boolean', description: 'Apply the structural formatting patterns before checking. Defaults to true.' },
        include_humanized_text: { type: 'boolean', description: 'Include the full humanized text in the result. Defaults to true.' }
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: {
            ai_confidence: { type: 'number' },
            under_target: { type: 'boolean' },
            backend_used: { type: 'string' },
            rounds: { type: 'number' },
            attempts: { type: 'number' },
            humanized_text: { type: 'string' },
            note: { type: 'string' }
          },
          required: ['ai_confidence', 'under_target']
        },
        render: (_args, value) => [{ type: 'text', text: 'AI confidence: ' + value.ai_confidence + '% | under target: ' + (value.under_target ? 'yes' : 'no') + ' | backend: ' + value.backend_used + ' | rounds: ' + value.rounds + ' | attempts: ' + value.attempts + '\n\n' + (value.humanized_text || '') + (value.note ? '\n' + value.note : '') }],
      },
      async execute(args) {
        const text = typeof args?.text === 'string' ? args.text : '';
        if (!text.trim()) throw new Error('text must not be empty');
        const backend = args?.backend === 'undetectable' ? 'undetectable' : 'auto';
        const useSections = args?.sections === true;
        const target = Number(args?.target) || 10;
        const maxRounds = Math.max(1, Math.min(5, Number(args?.max_rounds) || 1));
        const attempts = Math.max(1, Math.min(8, Number(args?.attempts) || 3));
        const usePatterns = args?.apply_patterns !== false;
        const includeText = args?.include_humanized_text !== false;

        let finalText = '';
        let best = { percent: null, attempts: 0 };
        let usedBackend = '';
        let rounds = 0;
        for (let round = 0; round < maxRounds; round += 1) {
          const result = await humanize(round === 0 ? text : finalText, { backend, sections: useSections });
          usedBackend = result.backend;
          finalText = usePatterns ? applyPatterns(result.text) : result.text;
          const score = await scoreText(finalText, { attempts });
          rounds = round + 1;
          if (best.percent === null || score.percent < best.percent) {
            best = { percent: score.percent, attempts: score.attempts ?? attempts };
          }
          if (score.percent < target) break;
        }

        return {
          ai_confidence: best.percent,
          under_target: best.percent < target,
          backend_used: usedBackend,
          rounds,
          attempts: best.attempts,
          humanized_text: includeText ? finalText : '',
          note: 'Humanizing and scoring run over direct HTTP; no browser is needed unless the undetectable backend is used. ZeroGPT scores vary between runs.',
        };
      },
    },
  ];
}

export function createSkillProvider() {
  const summary = {
    name: 'text-humanizing',
    description: SKILL_DESCRIPTION,
    invocation: { modelInvocable: true, userInvocable: true },
    provider: 'text-humanizer-check',
    source: 'bundled',
    rank: 600,
  };
  return {
    name: 'text-humanizer-check',
    list: () => Promise.resolve([summary]),
    get: () => Promise.resolve({ ...summary, content: buildSkillBody() }),
  };
}

export { DETECTOR_ENDPOINT };
