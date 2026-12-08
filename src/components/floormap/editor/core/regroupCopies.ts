/**
 * A copied piece of furniture is a furniture of its own (Carl 8 dec: a pasted own furniture joined the original, and
 * moving one moved both). The copies of one group get a new group id; a lone copied piece of a group is a loose piece.
 */
import { v4 as uuidv4 } from 'uuid';
import type { FloorMapShape } from '../../types';

export function regroupCopies(copies: FloorMapShape[]): void {
  const counts = new Map<string, number>();
  for (const c of copies) if (c.groupId) counts.set(c.groupId, (counts.get(c.groupId) ?? 0) + 1);
  const fresh = new Map([...counts.keys()].map((g) => [g, uuidv4()]));
  for (const c of copies) {
    const old = c.groupId;
    if (!old) continue;
    if (counts.get(old)! < 2) {
      delete c.groupId;
      delete c.isGroupLeader;
      if (c.templateInfo?.templateId === old) delete c.templateInfo;
      continue;
    }
    const next = fresh.get(old)!;
    c.groupId = next;
    if (c.templateInfo?.templateId === old) c.templateInfo = { ...c.templateInfo, templateId: next };
  }
}
