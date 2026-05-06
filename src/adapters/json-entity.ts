import type { CanonicalEntity } from './crud-adapter.interface';

export function serializeAttrs(attrs: Record<string, unknown>): string {
  return JSON.stringify(attrs);
}

export function deserializeAttrs(raw: string): Record<string, unknown> {
  try {
    const v = JSON.parse(raw) as unknown;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      return v as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

export function toEntity(
  type: string,
  id: string,
  attrs: Record<string, unknown>,
): CanonicalEntity {
  return { id, type, attrs: { ...attrs } };
}

export const CONFLICT = 'CONFLICT';
