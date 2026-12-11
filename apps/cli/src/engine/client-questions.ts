import type { WorkType } from '@turbine-hall/turbine-contracts';

/** Every assessment leaves at least this many open questions for the client to answer in SPEC.md. */
export const MIN_CLIENT_QUESTIONS = 4;

/** A standard question, and the wording that shows an existing question already asks about its topic. */
type StandardQuestion = { topic: RegExp; text: string };

const UNCHANGED: StandardQuestion = {
  topic: /must (not|stay)|existing behaviou?r|unchanged|regress/i,
  text: 'Which existing behaviour must stay exactly as it is today?',
};
const DONE: StandardQuestion = {
  topic: /\bdone\b|sign[- ]?off|how will you (check|confirm|verify)/i,
  text: 'How will you check that this is done: what will you look at or measure?',
};

/** From the question checklist in skills/core/assess-requirements/SKILL.md, most useful first. */
const STANDARD_QUESTIONS: Record<'feature' | 'bug' | 'maintenance', StandardQuestion[]> = {
  feature: [
    {
      topic: /\b(roles?|permissions?|authori[sz]ed|who (may|can|is allowed))\b/i,
      text: 'Who may use this (which roles or permissions), and who must not?',
    },
    {
      topic: /\b(inputs?|formats?|fields?|file types?|size limits?)\b/i,
      text: 'Which inputs does it accept: required fields, formats and size limits?',
    },
    {
      topic: /\b(errors?|empty|invalid|fails?|goes wrong)\b/i,
      text: 'What should the user see when something goes wrong, and when there is nothing to show?',
    },
    UNCHANGED,
    {
      topic: /\b(volumes?|limits?|how many|scale)\b/i,
      text: 'What volumes or limits must it handle (records, users, requests)?',
    },
    DONE,
  ],
  bug: [
    {
      topic: /\b(reproduce|repro|steps)\b/i,
      text: 'What are the exact steps to reproduce it, and what did you expect to happen instead?',
    },
    {
      topic: /\b(environments?|versions?|browsers?|devices?|accounts?)\b/i,
      text: 'Which environments, versions or accounts are affected?',
    },
    {
      topic: /\b(when did|since when|started|worked before)\b/i,
      text: 'When did it start, and did anything change just before (a release, a setting, the data)?',
    },
    UNCHANGED,
    {
      topic: /\b(workaround|how many users|impact)\b/i,
      text: 'How many users does it affect, and is there a workaround today?',
    },
    DONE,
  ],
  maintenance: [
    {
      topic: /\b(target|versions?|end state)\b/i,
      text: 'What is the target version or end state, and what should happen if it is not available?',
    },
    UNCHANGED,
    {
      topic: /\b(deadline|freeze|downtime|window)\b/i,
      text: 'Is there a deadline, a freeze window or a downtime limit for this change?',
    },
    {
      topic: /\b(roll ?back|revert)\b/i,
      text: 'If it goes wrong, how far back should it be rolled, and who decides?',
    },
    {
      topic: /\bscope\b/i,
      text: 'Which parts are out of scope for this change?',
    },
    DONE,
  ],
};

function familyOf(type: WorkType): keyof typeof STANDARD_QUESTIONS {
  if (type === 'bug') return 'bug';
  if (type === 'maintenance' || type === 'migration' || type === 'refactor') return 'maintenance';
  return 'feature';
}

/**
 * Standard questions to add when an assessment asked the client fewer than `min` questions.
 * Topics nobody asked about yet come first; a question already in `clientQuestions` is never repeated.
 * Returns only the additions, so the caller can record how many came from this list.
 */
export function standardQuestionsToAdd(type: WorkType, clientQuestions: string[], min = MIN_CLIENT_QUESTIONS): string[] {
  const missing = min - clientQuestions.length;
  if (missing <= 0) return [];
  const asked = new Set(clientQuestions.map((q) => q.trim().toLowerCase()));
  const candidates = STANDARD_QUESTIONS[familyOf(type)].filter((s) => !asked.has(s.text.toLowerCase()));
  const newTopics = candidates.filter((s) => !clientQuestions.some((q) => s.topic.test(q)));
  const coveredTopics = candidates.filter((s) => !newTopics.includes(s));
  return [...newTopics, ...coveredTopics].slice(0, missing).map((s) => s.text);
}
