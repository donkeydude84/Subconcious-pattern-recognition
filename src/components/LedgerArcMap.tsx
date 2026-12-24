import { useMemo, useState } from 'react';
import type { StoredEntry } from '../types/analysis.ts';
import { formatChargeOutOfTen, formatShortDate } from '../utils/export.ts';

interface LedgerArcMapProps {
  entries: StoredEntry[];
  selectedEntryId: string | null;
  activeArchetypeFilter: string | null;
  activeMotifFilter: string | null;
  onFilterArchetype: (archetype: string | null) => void;
  onFilterMotif: (motif: string | null) => void;
  onSelectEntry: (id: string) => void;
}

export default function LedgerArcMap({
  entries,
  selectedEntryId,
  activeArchetypeFilter,
  activeMotifFilter,
  onFilterArchetype,
  onFilterMotif,
  onSelectEntry,
}: LedgerArcMapProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const chronoEntries = useMemo(
    () =>
      [...entries]
        .filter((e) => !e.analysis.crisis_flag)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .slice(-12),
    [entries]
  );

  const archetypes = useMemo(() => {
    const set = new Set<string>();
    for (const e of chronoEntries) {
      if (e.analysis.primary_archetype) set.add(e.analysis.primary_archetype);
    }
    return Array.from(set);
  }, [chronoEntries]);

  const motifs = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of chronoEntries) {
      for (const m of e.analysis.recurring_motifs) {
        const key = m.trim().toLowerCase();
        if (!key) continue;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [chronoEntries]);

  if (chronoEntries.length < 2) return null;

  const width = 420;
  const height = 148;
  const padX = 24;
  const baseLineY = 104;
  const maxArcH = 62;
  const innerW = width - padX * 2;

  const nodes = chronoEntries.map((entry, idx) => {
    const x = padX + (idx / (chronoEntries.length - 1)) * innerW;
    const chargeY = baseLineY - Math.min(1, Math.max(0, entry.analysis.emotional_charge)) * 28;
    const matchesArch =
      !activeArchetypeFilter || entry.analysis.primary_archetype === activeArchetypeFilter;
    const matchesMotif =
      !activeMotifFilter ||
      entry.analysis.recurring_motifs.some(
        (m) => m.trim().toLowerCase() === activeMotifFilter.trim().toLowerCase()
      );
    return {
      entry,
      idx,
      x,
      y: chargeY,
      highlighted: matchesArch && matchesMotif,
    };
  });

  const nodeById = new Map(nodes.map((n) => [n.entry.id, n]));

  const loopArcs: Array<{ key: string; d: string; active: boolean }> = [];
  const threadArcs: Array<{ key: string; d: string; active: boolean }> = [];

  for (const node of nodes) {
    const priorIds = node.entry.analysis.matched_prior_ids ?? [];
    for (const pid of priorIds) {
      const target = nodeById.get(pid);
      if (!target || target.entry.id === node.entry.id) continue;
      const midX = (target.x + node.x) / 2;
      const spanRatio = Math.abs(node.x - target.x) / innerW;
      const apexY = Math.min(target.y, node.y) - Math.max(20, spanRatio * maxArcH);
      const isSelectedLink =
        selectedEntryId === node.entry.id ||
        selectedEntryId === target.entry.id ||
        hoveredId === node.entry.id ||
        hoveredId === target.entry.id;
      loopArcs.push({
        key: `loop-${target.entry.id}-${node.entry.id}`,
        d: `M ${target.x.toFixed(1)} ${target.y.toFixed(1)} Q ${midX.toFixed(1)} ${apexY.toFixed(1)} ${node.x.toFixed(1)} ${node.y.toFixed(1)}`,
        active: isSelectedLink || (node.highlighted && target.highlighted),
      });
    }

    if (node.entry.parentEntryId) {
      const parent = nodeById.get(node.entry.parentEntryId);
      if (parent) {
        const midX = (parent.x + node.x) / 2;
        const dipY = Math.max(parent.y, node.y) + 22;
        threadArcs.push({
          key: `thread-${parent.entry.id}-${node.entry.id}`,
          d: `M ${parent.x.toFixed(1)} ${parent.y.toFixed(1)} Q ${midX.toFixed(1)} ${dipY.toFixed(1)} ${node.x.toFixed(1)} ${node.y.toFixed(1)}`,
          active:
            selectedEntryId === node.entry.id ||
            selectedEntryId === parent.entry.id ||
            (node.highlighted && parent.highlighted),
        });
      }
    }
  }

  const focusedNode =
    (hoveredId ? nodeById.get(hoveredId) : null) ??
    (selectedEntryId ? nodeById.get(selectedEntryId) : null) ??
    nodes[nodes.length - 1];

  if (!focusedNode) return null;

  return (
    <section
      aria-label="Ledger Arc and Loop Map"
      className="rounded-xl border border-[#1E232E] bg-[#07080B] p-3.5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
        <span className="text-[#8C93A0] tracking-wider">ARC &amp; LOOP MAP</span>
        <span className="text-[#ECEAE4] truncate">
          {formatShortDate(focusedNode.entry.createdAt)} ·{' '}
          {formatChargeOutOfTen(focusedNode.entry.analysis.emotional_charge)}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[148px] overflow-visible"
        role="img"
        aria-label="Chronological arc map connecting recurring loops and linked follow-ups"
      >
        <line
          x1={padX}
          y1={baseLineY}
          x2={width - padX}
          y2={baseLineY}
          stroke="#1E232E"
          strokeWidth="1"
        />

        {loopArcs.map((arc) => (
          <path
            key={arc.key}
            d={arc.d}
            fill="none"
            stroke="#D9383A"
            strokeWidth={arc.active ? '2' : '1.25'}
            strokeOpacity={arc.active ? '0.88' : '0.32'}
          />
        ))}

        {threadArcs.map((arc) => (
          <path
            key={arc.key}
            d={arc.d}
            fill="none"
            stroke="#E5A93C"
            strokeWidth={arc.active ? '1.75' : '1.1'}
            strokeDasharray="4 3"
            strokeOpacity={arc.active ? '0.9' : '0.4'}
          />
        ))}

        {nodes.map((node) => {
          const isSelected = node.entry.id === selectedEntryId;
          const hasLoop = node.entry.analysis.loops_caught_delta === 1;
          return (
            <g
              key={node.entry.id}
              role="button"
              tabIndex={0}
              aria-label={`Select ${node.entry.analysis.entry_title}`}
              className="cursor-pointer focus:outline-none"
              onMouseEnter={() => setHoveredId(node.entry.id)}
              onMouseLeave={() => setHoveredId(null)}
              onFocus={() => setHoveredId(node.entry.id)}
              onBlur={() => setHoveredId(null)}
              onClick={() => onSelectEntry(node.entry.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectEntry(node.entry.id);
                }
              }}
            >
              <circle cx={node.x} cy={node.y} r="14" fill="transparent" />
              {isSelected && (
                <circle
                  cx={node.x}
                  cy={node.y}
                  r="8"
                  fill="none"
                  stroke="#ECEAE4"
                  strokeWidth="1.5"
                />
              )}
              <circle
                cx={node.x}
                cy={node.y}
                r={isSelected ? '5' : '4'}
                fill={hasLoop ? '#D9383A' : '#0F1117'}
                stroke={node.highlighted ? (hasLoop ? '#D9383A' : '#E5A93C') : '#3A4150'}
                strokeWidth="1.75"
                opacity={node.highlighted ? 1 : 0.35}
              />
              <text
                x={node.x}
                y={baseLineY + 18}
                textAnchor="middle"
                fill={isSelected ? '#ECEAE4' : '#8C93A0'}
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
              >
                {String(node.idx + 1).padStart(2, '0')}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="flex flex-wrap items-center gap-3 text-[10px] font-mono text-[#8C93A0]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-[2px] bg-[#D9383A]" aria-hidden="true" />
          Loop link
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0 border-t border-dashed border-[#E5A93C]" aria-hidden="true" />
          2nd-turn thread
        </span>
      </div>

      {archetypes.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#1E232E]">
          {archetypes.map((arch) => {
            const active = activeArchetypeFilter === arch;
            return (
              <button
                key={arch}
                type="button"
                onClick={() => onFilterArchetype(active ? null : arch)}
                className={`min-h-[44px] px-2.5 rounded-lg border font-mono text-[10px] transition-colors ${
                  active
                    ? 'border-[#D9383A] bg-[#D9383A]/15 text-[#ECEAE4]'
                    : 'border-[#1E232E] bg-[#0F1117] text-[#8C93A0] hover:text-[#ECEAE4]'
                }`}
              >
                {arch.replace(/^THE\s+/, '')}
              </button>
            );
          })}
        </div>
      )}

      {motifs.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {motifs.map(([motif, count]) => {
            const active = activeMotifFilter === motif;
            return (
              <button
                key={motif}
                type="button"
                onClick={() => onFilterMotif(active ? null : motif)}
                className={`min-h-[44px] px-2.5 rounded-lg border font-mono text-[10px] inline-flex items-center gap-1 transition-colors ${
                  active
                    ? 'border-[#E5A93C]/70 bg-[#E5A93C]/15 text-[#ECEAE4]'
                    : 'border-[#1E232E] bg-[#0F1117] text-[#8C93A0] hover:text-[#ECEAE4]'
                }`}
              >
                <span>#{motif}</span>
                {count > 1 && <span className="text-[#D9383A]">×{count}</span>}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
