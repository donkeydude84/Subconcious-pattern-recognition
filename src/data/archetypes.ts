import type { PrimaryArchetype } from '../types/analysis.ts';
import {
  ARCHETYPE_ASSET_LIST as LIB_ASSET_LIST,
  findArchetypeAsset,
  type EnrichedArchetypeAsset,
} from '../lib/archetypeAssets.ts';

export type ArchetypeKey = Exclude<PrimaryArchetype, ''>;
export type ArchetypeAsset = EnrichedArchetypeAsset;

export const ARCHETYPE_ASSETS: Record<ArchetypeKey, ArchetypeAsset> = LIB_ASSET_LIST.reduce(
  (acc, item) => {
    acc[item.archetype] = item;
    return acc;
  },
  {} as Record<ArchetypeKey, ArchetypeAsset>
);

export const ARCHETYPE_ASSET_LIST: ArchetypeAsset[] = LIB_ASSET_LIST;

export function getArchetypeAsset(
  archetype: string | null | undefined
): ArchetypeAsset | null {
  return findArchetypeAsset(archetype);
}
