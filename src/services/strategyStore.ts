import { DEFAULT_VENTURES, DEFAULT_VENTURE_ID } from '../data/ventures';
import {
  PlanDocSchema,
  VentureProfileSchema,
  type PlanDoc,
  type VentureProfile,
} from '../schemas/strategy';

const VENTURES_KEY = 'brandpilot:ventures:v1';
const PLANS_KEY = 'brandpilot:plans:v1';
const ACTIVE_VENTURE_KEY = 'brandpilot:activeVenture:v1';

function readVentureOverrides(): Record<string, VentureProfile> {
  try {
    const raw = window.localStorage.getItem(VENTURES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const result: Record<string, VentureProfile> = {};
    for (const [id, value] of Object.entries(parsed)) {
      const validated = VentureProfileSchema.safeParse(value);
      if (validated.success) result[id] = validated.data;
    }
    return result;
  } catch {
    return {};
  }
}

/** Seed profiles plus any locally edited versions, RFE first. */
export function loadVentures(): VentureProfile[] {
  const overrides = readVentureOverrides();
  const seeds = DEFAULT_VENTURES.map((v) => overrides[v.id] ?? v);
  const seedIds = new Set(DEFAULT_VENTURES.map((v) => v.id));
  const custom = Object.values(overrides).filter((v) => !seedIds.has(v.id));
  return [...seeds, ...custom];
}

export function saveVenture(profile: VentureProfile): void {
  const overrides = readVentureOverrides();
  overrides[profile.id] = { ...profile, updatedAt: new Date().toISOString() };
  window.localStorage.setItem(VENTURES_KEY, JSON.stringify(overrides));
}

export function resetVenture(id: string): void {
  const overrides = readVentureOverrides();
  delete overrides[id];
  window.localStorage.setItem(VENTURES_KEY, JSON.stringify(overrides));
}

export function loadActiveVentureId(): string {
  return window.localStorage.getItem(ACTIVE_VENTURE_KEY) ?? DEFAULT_VENTURE_ID;
}

export function saveActiveVentureId(id: string): void {
  window.localStorage.setItem(ACTIVE_VENTURE_KEY, id);
}

export function loadPlans(): PlanDoc[] {
  try {
    const raw = window.localStorage.getItem(PLANS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((doc) => PlanDocSchema.safeParse(doc))
      .filter((r) => r.success)
      .map((r) => r.data as PlanDoc);
  } catch {
    return [];
  }
}

export function savePlan(doc: PlanDoc): PlanDoc[] {
  const plans = loadPlans().filter((p) => p.id !== doc.id);
  const next = [doc, ...plans];
  window.localStorage.setItem(PLANS_KEY, JSON.stringify(next));
  return next;
}

export function deletePlan(id: string): PlanDoc[] {
  const next = loadPlans().filter((p) => p.id !== id);
  window.localStorage.setItem(PLANS_KEY, JSON.stringify(next));
  return next;
}
