import { useState } from 'react';
import type { PrimaryArchetype } from '../types/analysis.ts';

export const ARCHETYPE_ASSETS: Partial<Record<PrimaryArchetype, string>> = {
  'THE PERSONA':
    '/assets/aistudio/AaKnO6oz-kQisKRg3YW75A-AaKnO6ozANZTFHY6jFUbZg_20261224_034938_0000_543d4fbf.png',
  'THE TRICKSTER':
    '/assets/aistudio/AaKnOjX3VQyCtYdFLzlu3Q-AaKnOjX3p-YlFPp93gVNZg_20261224_034947_0000_16839c69.png',
};

export interface ArchetypeMeta {
  id: Exclude<PrimaryArchetype, ''>;
  shortLabel: string;
  lensHint: string;
  assetUrl?: string;
}

export const ARCHETYPE_CATALOG: ArchetypeMeta[] = [
  {
    id: 'THE PERSONA',
    shortLabel: 'Persona',
    lensHint: 'Composed surface masking strain',
    assetUrl: ARCHETYPE_ASSETS['THE PERSONA'],
  },
  {
    id: 'THE TRICKSTER',
    shortLabel: 'Trickster',
    lensHint: 'Paradox, deflection, shifting rules',
    assetUrl: ARCHETYPE_ASSETS['THE TRICKSTER'],
  },
  {
    id: 'THE SHADOW',
    shortLabel: 'Shadow',
    lensHint: 'Unspoken impulse or disowned friction',
  },
  {
    id: 'THE THRESHOLD GUARDIAN',
    shortLabel: 'Threshold Guardian',
    lensHint: 'Hesitation before an irreversible step',
  },
  {
    id: 'THE EXILE',
    shortLabel: 'Exile',
    lensHint: 'Withdrawal and quiet self-removal',
  },
  {
    id: 'THE SABOTEUR',
    shortLabel: 'Saboteur',
    lensHint: 'Undermining momentum right before impact',
  },
  {
    id: 'THE SOVEREIGN',
    shortLabel: 'Sovereign',
    lensHint: 'Over-carrying order and total control',
  },
  {
    id: 'THE MIRROR',
    shortLabel: 'Mirror',
    lensHint: 'Projecting inner tension onto others',
  },
];

interface ArchetypeEmblemProps {
  archetype: PrimaryArchetype;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ArchetypeEmblemProps['size']>, string> = {
  sm: 'w-10 h-10 rounded-lg',
  md: 'w-14 h-14 rounded-xl',
  lg: 'w-24 h-24 rounded-xl',
  xl: 'w-40 h-40 rounded-2xl',
};

function FallbackGeometricGlyph({ archetype }: { archetype: PrimaryArchetype }) {
  const stroke = '#D98A2B';
  const faint = 'rgba(217, 138, 43, 0.35)';

  switch (archetype) {
    case 'THE SHADOW':
      return (
        <svg viewBox="0 0 64 64" className="w-[74%] h-[74%]" fill="none" aria-hidden="true">
          <circle cx="32" cy="32" r="22" stroke={faint} strokeWidth="1.2" />
          <path d="M32 10 A22 22 0 0 0 32 54 Z" fill={stroke} fillOpacity="0.85" />
          <line x1="32" y1="6" x2="32" y2="58" stroke={stroke} strokeWidth="1.5" />
        </svg>
      );
    case 'THE THRESHOLD GUARDIAN':
      return (
        <svg viewBox="0 0 64 64" className="w-[74%] h-[74%]" fill="none" aria-hidden="true">
          <path d="M16 54 V24 A16 16 0 0 1 48 24 V54" stroke={stroke} strokeWidth="1.8" />
          <path d="M23 54 V26 A9 9 0 0 1 41 26 V54" stroke={faint} strokeWidth="1.2" />
          <line x1="12" y1="54" x2="52" y2="54" stroke={stroke} strokeWidth="1.5" />
          <polygon points="32,18 36,30 32,42 28,30" fill={stroke} fillOpacity="0.85" />
        </svg>
      );
    case 'THE EXILE':
      return (
        <svg viewBox="0 0 64 64" className="w-[74%] h-[74%]" fill="none" aria-hidden="true">
          <circle cx="32" cy="32" r="22" stroke={faint} strokeWidth="1.2" strokeDasharray="4 4" />
          <circle cx="32" cy="32" r="12" stroke={stroke} strokeWidth="1.4" />
          <circle cx="48" cy="18" r="4" fill={stroke} />
          <line x1="38" y1="26" x2="45" y2="20" stroke={stroke} strokeWidth="1.2" />
        </svg>
      );
    case 'THE SABOTEUR':
      return (
        <svg viewBox="0 0 64 64" className="w-[74%] h-[74%]" fill="none" aria-hidden="true">
          <rect x="14" y="14" width="36" height="36" stroke={faint} strokeWidth="1.2" />
          <path d="M14 44 L28 30 L34 36 L50 18" stroke={stroke} strokeWidth="2" />
          <line x1="16" y1="16" x2="48" y2="48" stroke={stroke} strokeWidth="1.4" />
        </svg>
      );
    case 'THE SOVEREIGN':
      return (
        <svg viewBox="0 0 64 64" className="w-[74%] h-[74%]" fill="none" aria-hidden="true">
          <polygon points="14,44 18,22 32,32 46,22 50,44" stroke={stroke} strokeWidth="1.8" />
          <polygon points="32,12 36,24 32,32 28,24" fill={stroke} fillOpacity="0.85" />
          <line x1="14" y1="49" x2="50" y2="49" stroke={faint} strokeWidth="1.5" />
        </svg>
      );
    case 'THE MIRROR':
      return (
        <svg viewBox="0 0 64 64" className="w-[74%] h-[74%]" fill="none" aria-hidden="true">
          <polygon points="32,10 50,32 32,54 14,32" stroke={stroke} strokeWidth="1.6" />
          <polygon points="32,18 42,32 32,46 22,32" stroke={faint} strokeWidth="1.2" />
          <line x1="32" y1="10" x2="32" y2="54" stroke={stroke} strokeWidth="1.4" />
        </svg>
      );
    case 'THE PERSONA':
      return (
        <svg viewBox="0 0 64 64" className="w-[74%] h-[74%]" fill="none" aria-hidden="true">
          <path d="M32 10 C20 10 15 20 16 34 C17 45 24 53 32 55 Z" fill={stroke} fillOpacity="0.85" />
          <path d="M32 10 C44 10 49 20 48 34 C47 45 40 53 32 55" stroke={stroke} strokeWidth="1.5" />
          <line x1="32" y1="10" x2="32" y2="55" stroke={stroke} strokeWidth="1.5" />
        </svg>
      );
    case 'THE TRICKSTER':
    default:
      return (
        <svg viewBox="0 0 64 64" className="w-[74%] h-[74%]" fill="none" aria-hidden="true">
          <circle cx="32" cy="32" r="22" stroke={faint} strokeWidth="1.2" />
          <polygon points="32,14 50,46 14,46" stroke={stroke} strokeWidth="1.8" />
          <line x1="32" y1="8" x2="32" y2="56" stroke={stroke} strokeWidth="1.4" />
        </svg>
      );
  }
}

export default function ArchetypeEmblem({
  archetype,
  size = 'md',
  className = '',
}: ArchetypeEmblemProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const assetUrl = ARCHETYPE_ASSETS[archetype];

  return (
    <div
      className={`relative shrink-0 overflow-hidden bg-[#050608] border border-[#1F242D] flex items-center justify-center ${SIZE_CLASSES[size]} ${className}`}
    >
      {assetUrl && !imgFailed ? (
        <img
          src={assetUrl}
          alt={`${archetype} emblem`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover select-none"
          draggable={false}
        />
      ) : (
        <FallbackGeometricGlyph archetype={archetype} />
      )}
    </div>
  );
}
