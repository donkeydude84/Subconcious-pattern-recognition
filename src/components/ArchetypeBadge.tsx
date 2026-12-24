import { useEffect, useState } from 'react';
import type { PrimaryArchetype } from '../types/analysis.ts';
import { formatArchetypeTitle, getArchetypeAsset } from '../lib/archetypeAssets.ts';

interface ArchetypeBadgeProps {
  archetype: PrimaryArchetype | string | null | undefined;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ArchetypeBadgeProps['size']>, string> = {
  xs: 'w-6 h-6 rounded-md text-[10px]',
  sm: 'w-9 h-9 rounded-lg text-xs',
  md: 'w-14 h-14 rounded-xl text-sm',
  lg: 'w-20 h-20 rounded-xl text-base',
};

export default function ArchetypeBadge({
  archetype,
  size = 'md',
  className = '',
}: ArchetypeBadgeProps) {
  const asset = getArchetypeAsset(archetype);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [asset.imageSrc]);

  const title = formatArchetypeTitle(asset.archetype);
  const monogram = title
    .replace(/^The\s+/i, '')
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')
    .slice(0, 2);

  return (
    <div
      className={`shrink-0 overflow-hidden border bg-[#0A0B0D] flex items-center justify-center ${SIZE_CLASSES[size]} ${className}`}
      style={{ borderColor: failed ? `${asset.accentHex}66` : '#2B3242' }}
      title={title}
    >
      {failed ? (
        <span
          className="font-mono font-bold tracking-wider select-none"
          style={{ color: asset.accentHex }}
          aria-label={title}
        >
          {monogram}
        </span>
      ) : (
        <img
          src={asset.imageSrc}
          alt={`${title} emblem`}
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      )}
    </div>
  );
}
