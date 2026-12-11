import { describe, expect, it } from 'vitest';
import { MIN_CLIENT_QUESTIONS, standardQuestionsToAdd } from '../../apps/cli/src/engine/client-questions.js';

describe('standardQuestionsToAdd', () => {
  it('asks for at least 4 client questions', () => {
    expect(MIN_CLIENT_QUESTIONS).toBe(4);
  });

  it('adds nothing when the assessment already asked enough', () => {
    expect(standardQuestionsToAdd('feature', ['a?', 'b?', 'c?', 'd?'])).toEqual([]);
    expect(standardQuestionsToAdd('feature', ['a?', 'b?', 'c?', 'd?', 'e?'])).toEqual([]);
  });

  it('fills an empty assessment up to the minimum with distinct questions', () => {
    const added = standardQuestionsToAdd('feature', []);
    expect(added).toHaveLength(MIN_CLIENT_QUESTIONS);
    expect(new Set(added).size).toBe(MIN_CLIENT_QUESTIONS);
    for (const q of added) expect(q.endsWith('?')).toBe(true);
  });

  it('adds only what is missing, and skips a topic the assessment already asked about', () => {
    const added = standardQuestionsToAdd('feature', ['Who is authorized to perform this action?']);
    expect(added).toHaveLength(3);
    expect(added.some((q) => /roles or permissions/.test(q))).toBe(false);
  });

  it('never repeats a question that is already there', () => {
    const first = standardQuestionsToAdd('feature', []);
    const again = standardQuestionsToAdd('feature', [first[0]!.toUpperCase(), first[1]!]);
    expect(again).toHaveLength(2);
    for (const q of again) expect(first.slice(0, 2)).not.toContain(q);
  });

  it('still reaches the minimum when the existing questions touch every standard topic', () => {
    const existing = [
      'Which roles may upload which file formats, and what happens on an invalid file or at the size limit?',
      'Which existing behaviour must stay, and how will you check it is done at scale?',
    ];
    const added = standardQuestionsToAdd('feature', existing);
    expect(existing.length + added.length).toBe(MIN_CLIENT_QUESTIONS);
    expect(new Set(added).size).toBe(added.length);
  });

  it('uses the questions that fit the kind of work', () => {
    expect(standardQuestionsToAdd('bug', [])[0]).toMatch(/steps to reproduce/);
    for (const type of ['maintenance', 'migration', 'refactor'] as const) {
      expect(standardQuestionsToAdd(type, [])[0]).toMatch(/target version or end state/);
    }
    expect(standardQuestionsToAdd('investigation', [])).toEqual(standardQuestionsToAdd('feature', []));
  });
});
