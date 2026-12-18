/** Versioned, data-only payload stored in glTF material.extras by CocoaWorlds Bridge. */
import { validateGraph, type MatGraph } from './graph';

export const BLENDER_BRIDGE_KEY = 'cocoaworlds_bridge';
export const BLENDER_IMAGE_PREFIX = 'assets/textures/bridge/';
const MAX_PAYLOAD = 96 * 1024 * 1024;
const MAX_IMAGE = 24 * 1024 * 1024;
const NODE_TYPES = new Set(['image', 'color', 'blenderMix', 'blenderHSV', 'blenderBrightness', 'outColor']);

export interface BlenderImage {
  name: string;
  path: string;
  data: string;
}

export interface BlenderPayload {
  version: 1;
  graph?: MatGraph;
  images: BlenderImage[];
  warnings: string[];
  bakeSize?: number;
}

const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Never interpret arbitrary Blender code or accept references to local project files. */
export function readBlenderPayload(raw: unknown): BlenderPayload | null {
  if (raw === undefined) return null;
  if (typeof raw === 'string') {
    if (raw.length > MAX_PAYLOAD) throw new Error('Blender material metadata is too large.');
    raw = JSON.parse(raw);
  }
  if (!object(raw) || raw.version !== 1 || !Array.isArray(raw.images) || !Array.isArray(raw.warnings)) throw new Error('Unsupported Blender Bridge payload.');
  if (raw.images.length > 32 || raw.warnings.length > 32 || !raw.warnings.every((w) => typeof w === 'string' && w.length <= 1024)) throw new Error('Invalid Blender Bridge metadata.');
  const paths = new Set<string>();
  let total = 0;
  for (const i of raw.images) {
    if (!object(i) || typeof i.name !== 'string' || !/^[\w-]+\.(png|jpe?g)$/i.test(i.name) ||
        typeof i.path !== 'string' || i.path !== BLENDER_IMAGE_PREFIX + i.name || paths.has(i.path) ||
        typeof i.data !== 'string' || i.data.length > MAX_IMAGE || !/^[A-Za-z0-9+/]*={0,2}$/.test(i.data) || i.data.length % 4 !== 0)
      throw new Error('Invalid embedded Blender texture.');
    paths.add(i.path);
    total += i.data.length;
  }
  if (total > MAX_PAYLOAD) throw new Error('Blender textures are too large.');
  if (raw.graph !== undefined) {
    if (!object(raw.graph) || !Array.isArray(raw.graph.nodes) || !Array.isArray(raw.graph.links) ||
        raw.graph.nodes.length > 128 || raw.graph.links.length > 256 ||
        raw.graph.exposed !== undefined || raw.graph.sections !== undefined) throw new Error('Invalid Blender material graph.');
    const error = validateGraph(raw.graph, { imagePrefix: BLENDER_IMAGE_PREFIX });
    if (error) throw new Error(error);
    const graph = raw.graph as unknown as MatGraph;
    if (graph.nodes.filter(n => n.type === 'outColor').length !== 1) throw new Error('Blender graph needs exactly one color output.');
    for (const n of graph.nodes) {
      if (!NODE_TYPES.has(n.type) || !Number.isFinite(n.x) || !Number.isFinite(n.y)) throw new Error('Unsupported Blender graph node.');
      if (n.type === 'image' && !paths.has(String(n.params.image))) throw new Error('Blender graph has a missing embedded texture.');
    }
  }
  if (raw.bakeSize !== undefined && ![256, 512, 1024, 2048].includes(raw.bakeSize as number)) throw new Error('Invalid Blender graph resolution.');
  return raw as unknown as BlenderPayload;
}

/** Convert portable texture references into paths returned by the project's asset writer. */
export function remapBlenderGraph(graph: MatGraph, paths: ReadonlyMap<string, string>): MatGraph {
  return { ...graph, nodes: graph.nodes.map(n => {
    if (n.type !== 'image') return { ...n, params: { ...n.params } };
    const path = paths.get(String(n.params.image));
    if (!path) throw new Error('Missing imported Blender texture.');
    return { ...n, params: { ...n.params, image: path } };
  }) };
}

/** Cheap check of the GLB JSON chunk; ordinary model imports don't load geometry or GPU textures early. */
export function hasBlenderBridge(bytes: Uint8Array): boolean {
  if (bytes.length < 20) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2 ||
      view.getUint32(16, true) !== 0x4e4f534a) return false;
  const length = view.getUint32(12, true);
  if (length > bytes.length - 20) return false;
  return new TextDecoder().decode(bytes.subarray(20, 20 + length)).includes('"' + BLENDER_BRIDGE_KEY + '"');
}
