import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import type { CompactLedgerEntry, PrimaryArchetype, StoredEntry } from '../types/analysis.ts';
import { getFirebaseDb } from './firebase.ts';

const VALID_ARCHETYPES = new Set<string>([
  'THE SHADOW',
  'THE PERSONA',
  'THE TRICKSTER',
  'THE THRESHOLD GUARDIAN',
  'THE EXILE',
  'THE SABOTEUR',
  'THE SOVEREIGN',
  'THE MIRROR',
  '',
]);

/**
 * Compacts a StoredEntry into a strictly bounded ~120-150 token Ledger Record.
 * Never includes raw audio, base64 payloads, or full transcripts.
 */
export function toCompactLedgerTokenBudget(entry: StoredEntry): CompactLedgerEntry {
  const title = entry.analysis.entry_title.trim().slice(0, 72);
  const defense = entry.analysis.defense_mechanism.trim().slice(0, 40);
  const motifs = entry.analysis.recurring_motifs
    .map((m) => m.trim().slice(0, 28))
    .filter(Boolean)
    .slice(0, 4);
  const summary = entry.analysis.surface_summary.trim().slice(0, 220);
  const reflection = entry.reflectionNote?.trim().slice(0, 120);

  const charge = Number.isFinite(entry.analysis.emotional_charge)
    ? Math.min(1, Math.max(0, Math.round(entry.analysis.emotional_charge * 100) / 100))
    : 0;

  const record: CompactLedgerEntry = {
    id: entry.id.trim().slice(0, 80),
    date: entry.createdAt.slice(0, 10),
    entry_title: title || 'Untitled Observation',
    primary_archetype: VALID_ARCHETYPES.has(entry.analysis.primary_archetype)
      ? entry.analysis.primary_archetype
      : '',
    defense_mechanism: defense,
    recurring_motifs: motifs,
    emotional_charge: charge,
    surface_summary: summary,
  };

  if (reflection) {
    record.reflection_excerpt = reflection;
  }

  return record;
}

export async function saveLedgerRecordToCloud(
  uid: string,
  entry: StoredEntry
): Promise<boolean> {
  if (!uid || entry.analysis.crisis_flag || entry.isDemo) return false;
  const db = getFirebaseDb();
  if (!db) return false;

  try {
    const compact = toCompactLedgerTokenBudget(entry);
    const ref = doc(db, 'users', uid, 'ledger', compact.id);
    await setDoc(ref, {
      ...compact,
      createdAt: entry.createdAt,
      updatedAt: new Date().toISOString(),
    });
    return true;
  } catch (err) {
    console.warn('Cloud ledger save failed:', err instanceof Error ? err.message : err);
    return false;
  }
}

export async function fetchLastLedgerRecordsFromCloud(
  uid: string,
  maxRecords = 20
): Promise<CompactLedgerEntry[]> {
  if (!uid) return [];
  const db = getFirebaseDb();
  if (!db) return [];

  try {
    const colRef = collection(db, 'users', uid, 'ledger');
    const q = query(colRef, orderBy('createdAt', 'desc'), limit(Math.max(1, Math.min(30, maxRecords))));
    const snap = await getDocs(q);
    const records: CompactLedgerEntry[] = [];

    for (const docSnap of snap.docs) {
      const data = docSnap.data() as Partial<CompactLedgerEntry> & { id?: unknown };
      const rawArchetype =
        typeof data.primary_archetype === 'string'
          ? data.primary_archetype.trim().toUpperCase()
          : '';
      const record: CompactLedgerEntry = {
        id: typeof data.id === 'string' && data.id.trim() ? data.id.trim() : docSnap.id,
        date:
          typeof data.date === 'string' && data.date.trim()
            ? data.date.trim().slice(0, 20)
            : new Date().toISOString().slice(0, 10),
        entry_title:
          typeof data.entry_title === 'string' && data.entry_title.trim()
            ? data.entry_title.trim().slice(0, 72)
            : 'Untitled Observation',
        primary_archetype: VALID_ARCHETYPES.has(rawArchetype)
          ? (rawArchetype as PrimaryArchetype)
          : '',
        defense_mechanism:
          typeof data.defense_mechanism === 'string'
            ? data.defense_mechanism.trim().slice(0, 40)
            : '',
        recurring_motifs: Array.isArray(data.recurring_motifs)
          ? data.recurring_motifs
              .map((m) => (typeof m === 'string' ? m.trim().slice(0, 28) : ''))
              .filter(Boolean)
              .slice(0, 4)
          : [],
        emotional_charge:
          typeof data.emotional_charge === 'number' && Number.isFinite(data.emotional_charge)
            ? Math.min(1, Math.max(0, Math.round(data.emotional_charge * 100) / 100))
            : 0,
        surface_summary:
          typeof data.surface_summary === 'string'
            ? data.surface_summary.trim().slice(0, 220)
            : '',
      };
      if (typeof data.reflection_excerpt === 'string' && data.reflection_excerpt.trim()) {
        record.reflection_excerpt = data.reflection_excerpt.trim().slice(0, 120);
      }
      records.push(record);
    }

    return records;
  } catch (err) {
    console.warn('Cloud ledger fetch failed:', err instanceof Error ? err.message : err);
    return [];
  }
}

export async function deleteAllCloudLedgerData(uid: string): Promise<boolean> {
  if (!uid) return false;
  const db = getFirebaseDb();
  if (!db) return false;

  try {
    const colRef = collection(db, 'users', uid, 'ledger');
    const snap = await getDocs(colRef);
    if (snap.empty) return true;

    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 400) {
      const chunk = docs.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const docSnap of chunk) {
        batch.delete(docSnap.ref);
      }
      await batch.commit();
    }

    // Attempt removing optional user profile doc if present
    await deleteDoc(doc(db, 'users', uid)).catch(() => undefined);
    return true;
  } catch (err) {
    console.warn('Cloud ledger wipe failed:', err instanceof Error ? err.message : err);
    return false;
  }
}
