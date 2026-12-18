import { describe, expect, it } from 'vitest';
import { BLENDER_BRIDGE_KEY, BLENDER_IMAGE_PREFIX, hasBlenderBridge, readBlenderPayload, remapBlenderGraph, validateGraph, type MatGraph } from '../src';

const path = BLENDER_IMAGE_PREFIX + 'wood.png';
const graph: MatGraph = {
  format: 'cocoaworlds.material', version: 1,
  nodes: [
    { id: 'a', type: 'image', x: 0, y: 0, params: { image: path } },
    { id: 'b', type: 'color', x: 0, y: 200, params: { color: '#669944' } },
    { id: 'mix', type: 'blenderMix', x: 220, y: 0, params: { mode: 'multiply', factor: 0.6 } },
    { id: 'out', type: 'outColor', x: 440, y: 0, params: {} },
  ],
  links: [
    { from: 'a', to: 'mix', input: 'a' }, { from: 'b', to: 'mix', input: 'b' },
    { from: 'mix', to: 'out', input: 'in' },
  ],
};
const payload = () => ({ version: 1, graph: structuredClone(graph), images: [{ name: 'wood.png', path, data: 'iVBORw0KGgo=' }], warnings: [], bakeSize: 512 });

function glbJson(json: unknown): Uint8Array {
  const data = new TextEncoder().encode(JSON.stringify(json));
  const length = (data.length + 3) & ~3;
  const bytes = new Uint8Array(20 + length).fill(32);
  const view = new DataView(bytes.buffer);
  [0x46546c67, 2, bytes.length, length, 0x4e4f534a].forEach((value, i) => view.setUint32(i * 4, value, true));
  bytes.set(data, 20);
  return bytes;
}

describe('Blender Bridge payload', () => {
  it('detects metadata in GLBs without loading ordinary geometry', () => {
    expect(hasBlenderBridge(glbJson({ materials: [{ extras: { [BLENDER_BRIDGE_KEY]: JSON.stringify(payload()) } }] }))).toBe(true);
    expect(hasBlenderBridge(glbJson({ materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.5, 1, 0.3, 1] } }] }))).toBe(false);
    expect(hasBlenderBridge(new Uint8Array(2))).toBe(false);
    const truncated = glbJson({ [BLENDER_BRIDGE_KEY]: 'test' }).subarray(0, 22);
    expect(hasBlenderBridge(truncated)).toBe(false);
  });
  it('validates and relocates an editable color mix graph', () => {
    const p = readBlenderPayload(JSON.stringify(payload()))!;
    expect(p.graph).toEqual(graph);
    const mapped = remapBlenderGraph(p.graph!, new Map([[path, 'assets/textures/blender_wood.png']]));
    expect(validateGraph(mapped)).toBeNull();
    expect(mapped.nodes[0]!.params.image).toBe('assets/textures/blender_wood.png');
    expect(p.graph!.nodes[0]!.params.image).toBe(path);
    expect(mapped.nodes[2]!.params).toEqual({ mode: 'multiply', factor: 0.6 });
  });
  it('accepts standard/fallback but rejects untrusted and malformed metadata', () => {
    expect(readBlenderPayload(undefined)).toBeNull();
    expect(readBlenderPayload({ version: 1, warnings: ['Noise unsupported'], images: [] })?.graph).toBeUndefined();
    const badPath = payload();
    badPath.graph.nodes[0]!.params.image = 'assets/textures/secret.png';
    expect(() => readBlenderPayload(badPath)).toThrow();
    const noImage = payload();
    noImage.images = [];
    expect(() => readBlenderPayload(noImage)).toThrow('missing embedded texture');
    const unknown = payload();
    unknown.graph.nodes[2]!.type = 'noise';
    expect(() => readBlenderPayload(unknown)).toThrow();
    expect(() => readBlenderPayload({ ...payload(), version: 2 })).toThrow();
    expect(() => remapBlenderGraph(graph, new Map())).toThrow();
  });
});
