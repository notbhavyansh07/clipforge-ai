import fs from 'fs';
import path from 'path';

export interface StoredUpload {
  ytId: string;
  timestamp: number;
  title?: string;
  clipId?: string;
}

export interface StoredHistoryRow {
  clip_id: string;
  source_youtube_id?: string | null;
  normalized_title: string;
  mp4_hash?: string | null;
  output_path?: string | null;
  slot_date_ist?: string | null;
  slot_number?: number | null;
  uploaded_youtube_id?: string | null;
}

export interface DecisionMemoryRow {
  key: string;
  outcome: 'hit' | 'avoid';
  note: string;
  updatedAt: string;
}

interface PipelineState {
  uploadedToday: string[];
  uploadedClips: Record<string, StoredUpload>;
  history: StoredHistoryRow[];
  decisionMemory?: DecisionMemoryRow[];
}

function statePath(): string {
  return path.join(process.cwd(), 'data', 'pipeline-state.json');
}

function emptyState(): PipelineState {
  return { uploadedToday: [], uploadedClips: {}, history: [] };
}

export function loadPipelineState(): PipelineState {
  try {
    const file = statePath();
    if (!fs.existsSync(file)) return emptyState();
    const parsed = JSON.parse(fs.readFileSync(file, 'utf-8'));
    return {
      uploadedToday: Array.isArray(parsed.uploadedToday) ? parsed.uploadedToday : [],
      uploadedClips: parsed.uploadedClips && typeof parsed.uploadedClips === 'object' ? parsed.uploadedClips : {},
      history: Array.isArray(parsed.history) ? parsed.history : [],
    };
  } catch {
    return emptyState();
  }
}

export function savePipelineState(state: PipelineState): void {
  try {
    const file = statePath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(state, null, 2), 'utf-8');
  } catch (err) {
    console.error('[pipelineStore] persist failed', err);
  }
}

export function markSlotUploaded(dedupeKey: string): void {
  const state = loadPipelineState();
  if (!state.uploadedToday.includes(dedupeKey)) state.uploadedToday.push(dedupeKey);
  savePipelineState(state);
}

export function wasSlotUploaded(dedupeKey: string): boolean {
  return loadPipelineState().uploadedToday.includes(dedupeKey);
}

export function markClipUploaded(key: string, upload: StoredUpload): void {
  const state = loadPipelineState();
  state.uploadedClips[key] = upload;
  savePipelineState(state);
}

export function getClipUpload(key: string): StoredUpload | undefined {
  return loadPipelineState().uploadedClips[key];
}

export function appendHistory(row: StoredHistoryRow): void {
  const state = loadPipelineState();
  state.history.unshift(row);
  state.history = state.history.slice(0, 400);
  savePipelineState(state);
}

export function historyTitles(): string[] {
  return loadPipelineState().history.map((h) => h.normalized_title).filter(Boolean);
}

/** Graft + Codebase-Memory inspired persistent architectural/hook decision log. */
export function recordPipelineDecision(key: string, outcome: 'hit' | 'avoid', note: string): void {
  const state = loadPipelineState();
  const list = Array.isArray(state.decisionMemory) ? state.decisionMemory : [];
  const filtered = list.filter((d) => d.key !== key);
  filtered.unshift({ key, outcome, note, updatedAt: new Date().toISOString() });
  state.decisionMemory = filtered.slice(0, 100);
  savePipelineState(state);
}

export function getPipelineDecisions(): DecisionMemoryRow[] {
  return loadPipelineState().decisionMemory || [];
}

export function backendBaseUrl(): string {
  const raw =
    process.env.BACKEND_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:8000';
  const withProto = raw.startsWith('http') ? raw : `http://${raw}`;
  return withProto.replace(/\/$/, '');
}
