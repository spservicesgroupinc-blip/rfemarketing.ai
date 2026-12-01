import rawIndex from './index.json';

export interface SkillMeta {
  id: string;
  name: string;
  description: string;
  version: string;
  bytes: number;
  headings: string[];
  tags: string[];
}

export const SKILL_INDEX = rawIndex as SkillMeta[];

export function getSkill(id: string): SkillMeta | undefined {
  return SKILL_INDEX.find((s) => s.id === id);
}

export function skillUrl(id: string): string {
  return `/skills/${id}/SKILL.md`;
}
