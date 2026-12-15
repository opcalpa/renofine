/**
 * What someone with the drawing's link changed, kept as edits against the owner's drawing, never as a copy of it
 * (beslut-fable-2026-12-15-foresla-andringar § 4). Pure: two lists of shapes in, edits out; edits laid on whatever
 * the owner's drawing is now.
 *
 * An edit says, field by field, what the part was in the owner's drawing and what the visitor made it. Laid on a
 * drawing the owner has changed since, a field the owner left alone takes the visitor's value; a field both changed
 * is a conflict, and the caller says who wins (the visitor in her own view; the owner chooses when approving).
 * Fields inside `metadata` are compared one by one, or a new colour would overwrite a new height.
 */

import type { FloorMapShape } from '../../types';
import type { Patch } from '../core/patches';

export interface FieldChange {
  /** Absent: the field was not set. */
  before?: unknown;
  /** Absent: the visitor removed the field. */
  after?: unknown;
}

export type ShapeEdit =
  | { id: string; op: 'add'; shape: FloorMapShape }
  | { id: string; op: 'remove'; before: FloorMapShape }
  /** `fields` keys are top-level field names, or `metadata.<key>` one level down. */
  | { id: string; op: 'update'; fields: Record<string, FieldChange> };

export interface EditConflict {
  id: string;
  field: string;
  /** The owner's value now. */
  theirs: unknown;
  /** The visitor's value. */
  mine: unknown;
}

/** What only the view or the bookkeeping decides: never a change someone proposes. */
const IGNORED = new Set(['selected', 'hidden', 'locked', 'zIndex', 'updatedAt', 'createdAt', 'planId']);
/** Underlay pictures are the owner's files: a visitor never adds or removes one. */
const counts = (s: FloorMapShape) => s.type !== 'image';

const round = (n: number) => Math.round(n * 1000) / 1000;

/** JSON with sorted keys and rounded numbers, so key order and float noise never count as a change. */
export function stable(value: unknown): string {
  if (typeof value === 'number') return Number.isFinite(value) ? String(round(value)) : 'null';
  if (value === null || value === undefined || typeof value !== 'object') return JSON.stringify(value ?? null);
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(',')}}`;
}

const same = (a: unknown, b: unknown) => stable(a) === stable(b);
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Every field of a shape, `metadata` opened one level, without the ignored ones. */
function fieldsOf(shape: FloorMapShape): Map<string, unknown> {
  const out = new Map<string, unknown>();
  for (const [key, value] of Object.entries(shape)) {
    if (IGNORED.has(key) || value === undefined) continue;
    if (key === 'metadata' && isRecord(value)) {
      for (const [mk, mv] of Object.entries(value)) if (mv !== undefined) out.set(`metadata.${mk}`, mv);
    } else out.set(key, value);
  }
  return out;
}

function readField(shape: FloorMapShape, field: string): unknown {
  if (field.startsWith('metadata.')) {
    const meta = (shape as { metadata?: unknown }).metadata;
    return isRecord(meta) ? meta[field.slice('metadata.'.length)] : undefined;
  }
  return (shape as unknown as Record<string, unknown>)[field];
}

function writeField(shape: FloorMapShape, field: string, change: FieldChange): FloorMapShape {
  const has = 'after' in change && change.after !== undefined;
  if (field.startsWith('metadata.')) {
    const key = field.slice('metadata.'.length);
    const meta = { ...(isRecord(shape.metadata) ? shape.metadata : {}) } as Record<string, unknown>;
    if (has) meta[key] = change.after;
    else delete meta[key];
    return { ...shape, metadata: meta as FloorMapShape['metadata'] };
  }
  const next = { ...shape } as unknown as Record<string, unknown>;
  if (has) next[field] = change.after;
  else delete next[field];
  return next as unknown as FloorMapShape;
}

/** The visitor's edits: what differs between the owner's drawing and hers, part by part and field by field. */
export function diffShapes(original: readonly FloorMapShape[], mine: readonly FloorMapShape[]): ShapeEdit[] {
  const was = new Map(original.filter(counts).map((s) => [s.id, s]));
  const now = new Map(mine.filter(counts).map((s) => [s.id, s]));
  const edits: ShapeEdit[] = [];
  for (const [id, after] of now) {
    const before = was.get(id);
    if (!before) {
      edits.push({ id, op: 'add', shape: after });
      continue;
    }
    const a = fieldsOf(before);
    const b = fieldsOf(after);
    const fields: Record<string, FieldChange> = {};
    for (const key of new Set([...a.keys(), ...b.keys()])) {
      if (same(a.get(key), b.get(key))) continue;
      const change: FieldChange = {};
      if (a.has(key)) change.before = a.get(key);
      if (b.has(key)) change.after = b.get(key);
      fields[key] = change;
    }
    if (Object.keys(fields).length) edits.push({ id, op: 'update', fields });
  }
  for (const [id, before] of was) if (!now.has(id)) edits.push({ id, op: 'remove', before });
  return edits;
}

export interface Applied {
  shapes: FloorMapShape[];
  conflicts: EditConflict[];
  /** Edits about parts the owner's drawing no longer has. */
  gone: string[];
}

/**
 * The edits laid on the owner's drawing as it is now. `wins` says who keeps a field both of them changed:
 * 'mine' (the visitor, in her own view) or 'theirs' (the owner, until the owner chooses).
 */
export function applyEdits(current: readonly FloorMapShape[], edits: readonly ShapeEdit[], wins: 'mine' | 'theirs' = 'mine'): Applied {
  const byId = new Map(current.map((s) => [s.id, s]));
  const order = current.map((s) => s.id);
  const conflicts: EditConflict[] = [];
  const gone: string[] = [];
  for (const edit of edits) {
    if (edit.op === 'add') {
      if (!byId.has(edit.id)) {
        byId.set(edit.id, edit.shape);
        order.push(edit.id);
      }
      continue;
    }
    if (edit.op === 'remove') {
      byId.delete(edit.id);
      continue;
    }
    let shape = byId.get(edit.id);
    if (!shape) {
      gone.push(edit.id);
      continue;
    }
    for (const [field, change] of Object.entries(edit.fields)) {
      const theirs = readField(shape, field);
      if (same(theirs, change.after)) continue;
      if (!same(theirs, change.before)) {
        conflicts.push({ id: edit.id, field, theirs, mine: change.after });
        if (wins === 'theirs') continue;
      }
      shape = writeField(shape, field, change);
    }
    byId.set(edit.id, shape);
  }
  return { shapes: order.filter((id) => byId.has(id)).map((id) => byId.get(id)!), conflicts, gone };
}

/** Whether an edit has already happened in the owner's drawing (approved, or the owner did the same). */
export function isSettled(current: readonly FloorMapShape[], edit: ShapeEdit): boolean {
  const shape = current.find((s) => s.id === edit.id);
  if (edit.op === 'add') return !!shape;
  if (edit.op === 'remove') return !shape;
  if (!shape) return true;
  return Object.entries(edit.fields).every(([field, change]) => same(readField(shape, field), change.after));
}

/** The same edit, said the same way: a rejected edit stays rejected until the visitor changes it again. */
export function fingerprint(edit: ShapeEdit): string {
  if (edit.op === 'add') return `add:${stable(edit.shape)}`;
  if (edit.op === 'remove') return 'remove';
  return `update:${stable(Object.fromEntries(Object.entries(edit.fields).map(([k, v]) => [k, v.after ?? null])))}`;
}

/**
 * Fields a stranger's proposal never carries into the owner's drawing: links to the project's rooms, jobs and files,
 * and addresses to follow. The owner's drawing keeps its own values there.
 */
const NEVER_CARRIED = new Set(['roomId', 'taskId', 'productLink', 'instructionPhotos', 'assets', 'imageUrl', 'metadata.productLink', 'metadata.url', 'metadata.link', 'metadata.imageUrl', 'metadata.photos']);

export function carriedEdit(edit: ShapeEdit): ShapeEdit | null {
  if (edit.op === 'remove') return edit;
  if (edit.op === 'add') {
    if (edit.shape.type === 'image') return null;
    const shape = { ...edit.shape } as unknown as Record<string, unknown>;
    for (const key of NEVER_CARRIED) if (!key.startsWith('metadata.')) delete shape[key];
    if (isRecord(shape.metadata)) {
      const meta = { ...shape.metadata };
      for (const key of NEVER_CARRIED) if (key.startsWith('metadata.')) delete meta[key.slice('metadata.'.length)];
      shape.metadata = meta;
    }
    return { ...edit, shape: shape as unknown as FloorMapShape };
  }
  // The edits come from the visitor as stored jsonb: never let them rename, retype or move a shape to another plan.
  const fields = Object.fromEntries(Object.entries(edit.fields).filter(([k]) => !NEVER_CARRIED.has(k) && !IGNORED.has(k) && k !== 'id' && k !== 'type'));
  return Object.keys(fields).length ? { ...edit, fields } : null;
}

/**
 * The edits as the executor's patches against the drawing now, so approving is one step Ångra takes back.
 * A field both changed keeps the owner's value unless `takeMine` names it (`<id>:<field>`).
 */
export function editPatches(current: readonly FloorMapShape[], edits: readonly ShapeEdit[], takeMine: ReadonlySet<string> = new Set()): Patch[] {
  const byId = new Map(current.map((s) => [s.id, s]));
  const patches: Patch[] = [];
  for (const raw of edits) {
    const edit = carriedEdit(raw);
    if (!edit) continue;
    const shape = byId.get(edit.id);
    if (edit.op === 'add') {
      if (!shape) patches.push({ op: 'add', shape: { ...edit.shape, planId: current.find((s) => s.planId)?.planId ?? edit.shape.planId } });
      continue;
    }
    if (edit.op === 'remove') {
      if (shape) patches.push({ op: 'remove', shape });
      continue;
    }
    if (!shape) continue;
    let next = shape;
    for (const [field, change] of Object.entries(edit.fields)) {
      const theirs = readField(next, field);
      if (same(theirs, change.after)) continue;
      if (!same(theirs, change.before) && !takeMine.has(`${edit.id}:${field}`)) continue;
      next = writeField(next, field, change);
    }
    if (next === shape) continue;
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    for (const key of new Set([...Object.keys(shape), ...Object.keys(next)])) {
      const a = (shape as unknown as Record<string, unknown>)[key];
      const b = (next as unknown as Record<string, unknown>)[key];
      if (a === b) continue;
      before[key] = a;
      after[key] = b;
    }
    patches.push({ op: 'update', id: edit.id, before: before as Partial<FloorMapShape>, after: after as Partial<FloorMapShape> });
  }
  return patches;
}
