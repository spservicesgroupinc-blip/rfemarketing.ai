import { SPRAY_FOAM_WORKSPACE } from '../data/research';
import {
  ResearchWorkspaceSchema,
  type Competitor,
  type Finding,
  type ResearchWorkspace,
} from '../schemas/research';

const RESEARCH_KEY = 'brandpilot:research:v1';

export function loadResearchWorkspace(): ResearchWorkspace {
  try {
    const raw = window.localStorage.getItem(RESEARCH_KEY);
    if (raw) {
      const parsed = ResearchWorkspaceSchema.safeParse(JSON.parse(raw));
      if (parsed.success) return parsed.data;
    }
  } catch {
    // Fall through to the seeded dataset.
  }
  return structuredClone(SPRAY_FOAM_WORKSPACE);
}

export function saveResearchWorkspace(workspace: ResearchWorkspace): void {
  try {
    window.localStorage.setItem(RESEARCH_KEY, JSON.stringify(workspace));
  } catch {
    // Quota errors must not break editing; the in-memory state still works.
  }
}

export function resetResearchWorkspace(): ResearchWorkspace {
  const fresh = structuredClone(SPRAY_FOAM_WORKSPACE);
  saveResearchWorkspace(fresh);
  return fresh;
}

export function importResearchWorkspace(raw: string): ResearchWorkspace {
  const parsed = ResearchWorkspaceSchema.parse(JSON.parse(raw));
  saveResearchWorkspace(parsed);
  return parsed;
}

export function updateCompetitor(
  workspace: ResearchWorkspace,
  competitorId: string,
  updater: (competitor: Competitor) => Competitor
): ResearchWorkspace {
  return {
    ...workspace,
    updatedAt: new Date().toISOString(),
    competitors: workspace.competitors.map((c) => (c.id === competitorId ? updater(c) : c)),
  };
}

export function addFinding(
  workspace: ResearchWorkspace,
  finding: Omit<Finding, 'id' | 'retrievedAt'>
): ResearchWorkspace {
  const record: Finding = {
    ...finding,
    id: `finding-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    retrievedAt: new Date().toISOString(),
  };
  return {
    ...workspace,
    updatedAt: new Date().toISOString(),
    findings: [record, ...workspace.findings],
  };
}
