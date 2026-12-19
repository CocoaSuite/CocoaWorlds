import { MAP_FIELDS, type MaterialDef } from '@cocoaworlds/core';
import type { OutputRole } from '@cocoaworlds/materials';

/** Use the full immutable material id, never the graph's name or a shortened id.
 * The output path is unchanged when siblings are added, removed, duplicated or renamed. */
export const bakedMapName = (id: string, role: OutputRole): string => `cw_${id.slice(4)}_${role}.png`;
export const bakedMapPath = (id: string, role: OutputRole): string => `assets/textures/generated/${bakedMapName(id, role)}`;

/** Rebuild legacy generated maps in their new private locations; do not touch imported image references. */
export function needsBakedMapRepair(m: MaterialDef): boolean {
  return !!m.graph && (Object.keys(MAP_FIELDS) as OutputRole[]).some((role) => {
    const path = m[MAP_FIELDS[role]];
    return typeof path === 'string' && path.startsWith('assets/textures/generated/') && path !== bakedMapPath(m.id, role);
  });
}
