import test from 'node:test';
import assert from 'node:assert/strict';
import { chunkText, applyPatterns, PATTERNS } from '../lib/patterns.js';
import { splitSections } from '../lib/humanize.js';
import { buildSkillBody } from '../lib/skill.js';

test('chunkText splits on paragraphs and respects the size cap', () => {
  const text = ['First paragraph with some words.','Second paragraph with more words.','Third paragraph here.'].join('\n\n');
  const chunks = chunkText(text, 40);
  assert.ok(chunks.length >= 2);
  assert.ok(chunks.every((c) => c.length <= 60));
  assert.equal(chunks.join(' ').includes('Third paragraph'), true);
});

test('chunkText handles one very long paragraph', () => {
  const text = Array.from({ length: 20 }, (_, i) => 'Line number ' + i).join('\n');
  const chunks = chunkText(text, 80);
  assert.ok(chunks.length > 1);
  assert.equal(chunks.join('\n').includes('Line number 19'), true);
});

test('chunkText returns a single chunk for short text', () => {
  const chunks = chunkText('A short sentence.', 800);
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0], 'A short sentence.');
});

test('applyPatterns converts numbered lists to bullets', () => {
  const input = 'Brainstorming\n\n1. First idea\n2. Second idea\n3. Third idea';
  const out = applyPatterns(input);
  assert.equal(out.includes('• First idea'), true);
  assert.equal(out.includes('• Second idea'), true);
  assert.equal(/\n2\. Second/.test(out), false);
});

test('applyPatterns strips literal markers and normalises separators', () => {
  const input = 'Main Idea\n\n*** The central claim ***\n\n==========================\n\nEssay';
  const out = applyPatterns(input);
  assert.equal(out.includes('***'), false);
  assert.equal(out.includes('============================================================'), true);
});

test('applyPatterns can be disabled per option', () => {
  const input = 'Brainstorming\n\n1. First idea';
  const out = applyPatterns(input, { bullets: false, separators: false, stripMarkers: false });
  assert.equal(out.includes('1. First idea'), true);
});

test('splitSections detects assignment headings', () => {
  const input = 'Intro text.\n\n1. Brainstorming (3 Marks)\n\nIdeas here.\n\n2. Mind Mapping\n\nBranches here.\n\nEssay\n\nParagraph one.';
  const sections = splitSections(input);
  assert.ok(sections.length >= 3);
  assert.equal(sections.some((s) => /Brainstorming/i.test(s.title)), true);
  assert.equal(sections.some((s) => /Essay/i.test(s.title)), true);
});

test('skill body contains the encoded patterns', () => {
  const body = buildSkillBody();
  for (const phrase of ['numbered lists', 'bullets', 'Brainstorming', 'ZeroGPT', '800 characters', 'vary between runs']) {
    assert.equal(body.toLowerCase().includes(phrase.toLowerCase()), true, 'missing: ' + phrase);
  }
});

test('PATTERNS knowledge base is complete', () => {
  assert.ok(PATTERNS.detector.facts.length >= 4);
  assert.ok(PATTERNS.humanizer.facts.length >= 4);
  assert.ok(PATTERNS.formatting.facts.length >= 4);
  assert.equal(PATTERNS.detector.dom.result, '.percentage-div');
});
