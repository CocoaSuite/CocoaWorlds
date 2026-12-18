/** Import a Blender Bridge GLB into the normal Cocoa Materials library.
 * Geometry, unrelated slots, and standard material channels stay in glTF.
 */
import { materialsOf, newMaterial, type MaterialDef } from '@cocoaworlds/core';
import { BLENDER_BRIDGE_KEY, readBlenderPayload, remapBlenderGraph, validateGraph } from '@cocoaworlds/materials';
import type { MeshStandardMaterial } from 'three';
import { loadModel, slotsOf } from '../viewport/models';
import { useEditor } from '../store';
import { graphPathFor, loadGraph, bakeLater } from './graphs';

export async function importBlenderMaterials(path: string, dir: string): Promise<void> {
  const current = () => useEditor.getState().session?.dir === dir;
  const st = useEditor.getState();
  const made: MaterialDef[] = [];
  const problems: string[] = [];
  const model = await loadModel(path);
  if (!current()) return;
  for (const [mat, slot] of slotsOf(model)) {
    const source = mat as MeshStandardMaterial;
    try {
      const payload = readBlenderPayload(mat.userData[BLENDER_BRIDGE_KEY]);
      if (!payload) continue;
      problems.push(...payload.warnings.map(w => slot + ': ' + w));
      if (!payload.graph) continue;
      if (!source.isMeshStandardMaterial || source.transparent || source.alphaTest > 0 || source.opacity < 1) {
        problems.push(slot + ': transparent or non-PBR material kept as glTF.');
        continue;
      }
      const paths = new Map<string, string>();
      for (const image of payload.images) {
        if (!current()) return;
        const bytes = Uint8Array.from(atob(image.data), c => c.charCodeAt(0));
        // Reject arbitrary file contents even if their extension is an image.
        const png = bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v);
        const jpeg = bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
        if (!(image.name.toLowerCase().endsWith('.png') ? png : jpeg)) throw new Error('Invalid embedded image signature.');
        const decoded = await createImageBitmap(new Blob([bytes], { type: png ? 'image/png' : 'image/jpeg' }));
        decoded.close();
        if (!current()) return;
        const w = await window.cocoa.projects.writeAsset(dir, 'textures', 'blender_' + image.name, bytes);
        if (!w.ok) throw new Error(w.error);
        paths.set(image.path, w.value.path);
      }
      const graph = remapBlenderGraph(payload.graph, paths);
      const invalid = validateGraph(graph);
      if (invalid) throw new Error(invalid);
      if (!current()) return;
      const name = path.split('/').pop()!.replace(/\.glb$/i, '') + ' — ' + slot;
      const w = await window.cocoa.projects.writeGraph(dir, graphPathFor(name), graph, true);
      if (!w.ok) throw new Error(w.error);
      const material = newMaterial(name, {
        folder: 'Blender Imports', graph: w.value, bakeSize: payload.bakeSize ?? 512,
        color: '#ffffff', roughness: source.roughness, metalness: source.metalness,
        emissive: '#' + source.emissive.getHexString(), emissiveStrength: Math.min(source.emissiveIntensity, 10),
        cutout: false, doubleSided: source.side === 2,
        blenderSource: { model: path, slot },
      });
      made.push(material);
    } catch (error) {
      problems.push(slot + ': ' + (error instanceof Error ? error.message : String(error)));
    }
  }
  if (!current()) return;
  if (made.length) {
    st.setMaterials([...materialsOf(useEditor.getState().session!.project.settings), ...made], 'Import Blender materials');
    for (const m of made) {
      await loadGraph(m.graph!);
      if (current()) bakeLater(m.graph!);
    }
    if (current()) st.log('info', 'Blender Bridge', 'Imported ' + made.length + ' editable material(s) from ' + path);
  }
  if (!current()) return;
  for (const p of problems) st.log('warn', 'Blender Bridge', p);
  if (problems.length) st.notify('Blender Bridge: ' + problems.length + ' warning(s). See the log; unsupported materials keep glTF.');
}
