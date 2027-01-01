/**
 * Host reactivity levels observed on search BFF responses (`user.reactivityLevel`).
 * Undocumented upstream; labels are best-effort for agent-facing summaries.
 */
const REACTIVITY_LEVEL_LABELS: Readonly<Record<number, string>> = {
  0: 'inactive',
  1: 'low',
  2: 'average',
  3: 'high',
  4: 'very_high',
};

export const REACTIVITY_LEVEL_LABEL_DOCUMENTATION = { ...REACTIVITY_LEVEL_LABELS };

export function describeReactivityLevel(code: unknown): { code: number | null; label: string } {
  if (typeof code !== 'number' || !Number.isFinite(code)) {
    return { code: null, label: 'unknown' };
  }
  return { code, label: REACTIVITY_LEVEL_LABELS[code] ?? 'unknown' };
}