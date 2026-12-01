import { SKILL_INDEX, type SkillMeta } from '../data/skills';
import { tokenize } from '../utils/retrieval';

/**
 * Two-stage skill selection: task rules first, lexical retrieval second.
 * Skills are methods, not facts — a plan never cites them for numbers.
 */
export const REQUIRED_SKILLS: Record<'marketing' | 'business', string[]> = {
  marketing: ['marketing-plan', 'product-marketing'],
  business: ['product-marketing', 'competitor-profiling'],
};

const SECTION_SKILLS: Record<string, string[]> = {
  acquisition: ['ads', 'content-strategy', 'seo-audit'],
  activation: ['cro', 'onboarding'],
  retention: ['emails', 'churn-prevention'],
  referral: ['referrals', 'co-marketing'],
  revenue: ['pricing', 'offers'],
  financials: ['pricing'],
  competition: ['competitor-profiling', 'competitors'],
  ideas: ['marketing-ideas'],
  roadmap: ['launch'],
  summary: ['marketing-plan'],
};

export function skillsForSection(sectionId: string): string[] {
  return SECTION_SKILLS[sectionId] ?? [];
}

/** Rank skills against a goal with the app's existing tokenizer; never inject all 53. */
export function selectSkills(goal: string, required: string[] = [], limit = 4): SkillMeta[] {
  const tokens = new Set(tokenize(goal));
  const scored = SKILL_INDEX.map((skill) => {
    const haystack = `${skill.id} ${skill.description} ${skill.headings.join(' ')} ${skill.tags.join(' ')}`;
    const skillTokens = tokenize(haystack);
    const score = skillTokens.reduce((sum, token) => sum + (tokens.has(token) ? 1 : 0), 0);
    return { skill, score: required.includes(skill.id) ? score + 1000 : score };
  });
  return scored
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.skill);
}

const ATTACHED_KEY = 'brandpilot:skills:attached:v1';

export function loadAttachedSkills(): string[] {
  try {
    const raw = window.localStorage.getItem(ATTACHED_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id) => SKILL_INDEX.some((s) => s.id === id)) : [];
  } catch {
    return [];
  }
}

export function toggleAttachedSkill(id: string): string[] {
  const current = loadAttachedSkills();
  const next = current.includes(id) ? current.filter((s) => s !== id) : [...current, id];
  window.localStorage.setItem(ATTACHED_KEY, JSON.stringify(next));
  return next;
}
