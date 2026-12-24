import type { PrimaryArchetype } from '../types/analysis.ts';

export interface ArchetypeAssetConfig {
  archetype: Exclude<PrimaryArchetype, ''>;
  slug: string;
  tagline: string;
  imageSrc: string;
  dossierBgSrc: string;
  ambientAudioSrc: string;
  motionLoopSrc: string;
  accentHex: string;
}

export const ARCHETYPE_ASSETS: Record<
  Exclude<PrimaryArchetype, ''>,
  ArchetypeAssetConfig
> = {
  'THE SHADOW': {
    archetype: 'THE SHADOW',
    slug: 'the-shadow',
    tagline: 'What you refuse to name still runs the room.',
    imageSrc: '/images/archetypes/the-shadow.webp',
    dossierBgSrc: '/images/dossier-bg/the-shadow.webp',
    ambientAudioSrc: '/audio/archetypes/the-shadow.mp3',
    motionLoopSrc: '/video/archetypes/the-shadow.mp4',
    accentHex: '#f59e0b',
  },
  'THE PERSONA': {
    archetype: 'THE PERSONA',
    slug: 'the-persona',
    tagline: 'The mask fits well enough that you forget the seam.',
    imageSrc: '/images/archetypes/the-persona.webp',
    dossierBgSrc: '/images/dossier-bg/the-persona.webp',
    ambientAudioSrc: '/audio/archetypes/the-persona.mp3',
    motionLoopSrc: '/video/archetypes/the-persona.mp4',
    accentHex: '#eab308',
  },
  'THE TRICKSTER': {
    archetype: 'THE TRICKSTER',
    slug: 'the-trickster',
    tagline: 'Wit buys an exit before the room has to close.',
    imageSrc: '/images/archetypes/the-trickster.webp',
    dossierBgSrc: '/images/dossier-bg/the-trickster.webp',
    ambientAudioSrc: '/audio/archetypes/the-trickster.mp3',
    motionLoopSrc: '/video/archetypes/the-trickster.mp4',
    accentHex: '#fb923c',
  },
  'THE THRESHOLD GUARDIAN': {
    archetype: 'THE THRESHOLD GUARDIAN',
    slug: 'the-threshold-guardian',
    tagline: 'You test the perimeter until the cost is proven.',
    imageSrc: '/images/archetypes/the-threshold-guardian.webp',
    dossierBgSrc: '/images/dossier-bg/the-threshold-guardian.webp',
    ambientAudioSrc: '/audio/archetypes/the-threshold-guardian.mp3',
    motionLoopSrc: '/video/archetypes/the-threshold-guardian.mp4',
    accentHex: '#d97706',
  },
  'THE EXILE': {
    archetype: 'THE EXILE',
    slug: 'the-exile',
    tagline: 'The real file stays off the record to keep peace.',
    imageSrc: '/images/archetypes/the-exile.webp',
    dossierBgSrc: '/images/dossier-bg/the-exile.webp',
    ambientAudioSrc: '/audio/archetypes/the-exile.mp3',
    motionLoopSrc: '/video/archetypes/the-exile.mp4',
    accentHex: '#fbbf24',
  },
  'THE SABOTEUR': {
    archetype: 'THE SABOTEUR',
    slug: 'the-saboteur',
    tagline: 'You pull the wire before anyone else can drop it.',
    imageSrc: '/images/archetypes/the-saboteur.webp',
    dossierBgSrc: '/images/dossier-bg/the-saboteur.webp',
    ambientAudioSrc: '/audio/archetypes/the-saboteur.mp3',
    motionLoopSrc: '/video/archetypes/the-saboteur.mp4',
    accentHex: '#f97316',
  },
  'THE SOVEREIGN': {
    archetype: 'THE SOVEREIGN',
    slug: 'the-sovereign',
    tagline: 'You carry the weight even when nobody elected you.',
    imageSrc: '/images/archetypes/the-sovereign.webp',
    dossierBgSrc: '/images/dossier-bg/the-sovereign.webp',
    ambientAudioSrc: '/audio/archetypes/the-sovereign.mp3',
    motionLoopSrc: '/video/archetypes/the-sovereign.mp4',
    accentHex: '#facc15',
  },
  'THE MIRROR': {
    archetype: 'THE MIRROR',
    slug: 'the-mirror',
    tagline: 'You reflect the angle the other person expects.',
    imageSrc: '/images/archetypes/the-mirror.webp',
    dossierBgSrc: '/images/dossier-bg/the-mirror.webp',
    ambientAudioSrc: '/audio/archetypes/the-mirror.mp3',
    motionLoopSrc: '/video/archetypes/the-mirror.mp4',
    accentHex: '#fde047',
  },
};

export const FALLBACK_ARCHETYPE_ASSET: ArchetypeAssetConfig =
  ARCHETYPE_ASSETS['THE MIRROR'];

export function getArchetypeAsset(
  archetype: PrimaryArchetype | string | null | undefined
): ArchetypeAssetConfig {
  if (!archetype) return FALLBACK_ARCHETYPE_ASSET;
  const normalized = archetype.trim().toUpperCase();
  if (normalized in ARCHETYPE_ASSETS) {
    return ARCHETYPE_ASSETS[normalized as Exclude<PrimaryArchetype, ''>];
  }
  const withPrefix = normalized.startsWith('THE ') ? normalized : `THE ${normalized}`;
  if (withPrefix in ARCHETYPE_ASSETS) {
    return ARCHETYPE_ASSETS[withPrefix as Exclude<PrimaryArchetype, ''>];
  }
  return FALLBACK_ARCHETYPE_ASSET;
}

export const ARCHETYPE_NUMBERS: Record<Exclude<PrimaryArchetype, ''>, string> = {
  'THE SHADOW': '01',
  'THE PERSONA': '02',
  'THE TRICKSTER': '03',
  'THE THRESHOLD GUARDIAN': '04',
  'THE EXILE': '05',
  'THE SABOTEUR': '06',
  'THE SOVEREIGN': '07',
  'THE MIRROR': '08',
};

export interface EnrichedArchetypeAsset extends ArchetypeAssetConfig {
  number: string;
  title: string;
  emblemSrc: string;
  backplateSrc: string;
}

export function formatArchetypeTitle(
  archetype: PrimaryArchetype | string | null | undefined
): string {
  const resolved = getArchetypeAsset(archetype).archetype;
  return resolved
    .toLowerCase()
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function getArchetypeNumber(
  archetype: PrimaryArchetype | string | null | undefined
): string {
  const resolved = getArchetypeAsset(archetype).archetype;
  return ARCHETYPE_NUMBERS[resolved];
}

export const ARCHETYPE_ASSET_LIST: EnrichedArchetypeAsset[] = Object.values(
  ARCHETYPE_ASSETS
)
  .map((asset) => ({
    ...asset,
    number: ARCHETYPE_NUMBERS[asset.archetype],
    title: formatArchetypeTitle(asset.archetype),
    emblemSrc: asset.imageSrc,
    backplateSrc: asset.dossierBgSrc,
  }))
  .sort((a, b) => a.number.localeCompare(b.number));

export function findArchetypeAsset(
  archetype: string | null | undefined
): EnrichedArchetypeAsset | null {
  if (!archetype || typeof archetype !== 'string') return null;
  const normalized = archetype.trim().toUpperCase();
  if (!normalized) return null;
  const candidate = normalized.startsWith('THE ') ? normalized : `THE ${normalized}`;
  return (
    ARCHETYPE_ASSET_LIST.find(
      (item) => item.archetype === normalized || item.archetype === candidate
    ) ?? null
  );
}

export interface ArchetypeDroneProfile {
  baseHz: number;
  fifthHz: number;
  colorHz: number;
  filterCutoffHz: number;
}

const DRONE_PROFILES: Record<Exclude<PrimaryArchetype, ''>, ArchetypeDroneProfile> = {
  'THE SHADOW': { baseHz: 73.42, fifthHz: 110.0, colorHz: 174.61, filterCutoffHz: 240 },
  'THE PERSONA': { baseHz: 82.41, fifthHz: 123.47, colorHz: 196.0, filterCutoffHz: 280 },
  'THE TRICKSTER': { baseHz: 98.0, fifthHz: 146.83, colorHz: 220.0, filterCutoffHz: 340 },
  'THE THRESHOLD GUARDIAN': {
    baseHz: 65.41,
    fifthHz: 98.0,
    colorHz: 155.56,
    filterCutoffHz: 220,
  },
  'THE EXILE': { baseHz: 69.3, fifthHz: 103.83, colorHz: 164.81, filterCutoffHz: 230 },
  'THE SABOTEUR': { baseHz: 77.78, fifthHz: 116.54, colorHz: 185.0, filterCutoffHz: 260 },
  'THE SOVEREIGN': { baseHz: 87.31, fifthHz: 130.81, colorHz: 207.65, filterCutoffHz: 290 },
  'THE MIRROR': { baseHz: 92.5, fifthHz: 138.59, colorHz: 207.65, filterCutoffHz: 310 },
};

export function getArchetypeDroneProfile(
  archetype: PrimaryArchetype | string | null | undefined
): ArchetypeDroneProfile {
  const resolved = getArchetypeAsset(archetype).archetype;
  return DRONE_PROFILES[resolved];
}
