// Regression checks for the shared desktop/web advanced node set.
import { describe, expect, it } from 'vitest';
import {
  catalogFor, changedNodes, connect, graphForExport, manifestOf, newGraph, newNode,
  nodeDef, paramsOf, readCocoaMat, setParam, uniformsFor, validateGraph, writeCocoaMat,
} from '../src';

const advanced = [
  'tileSampler', 'splatterCircular', 'nonUniformBlur', 'vectorWarp',
  'multiDirectionalWarp', 'bevelProfile', 'heightShadow', 'cartesianToPolar',
  'polarToCartesian', 'makeItTile', 'inputFractalSum', 'heightFlowMap',
  'flowAdvection', 'kuwahara', 'skew',
];

describe('advanced material nodes', () => {
  it('uses ordinary graph nodes, typed defaults, inputs and uniforms', () => {
    for (const type of advanced) {
      const def = nodeDef(type)!;
      expect(def, type).toBeDefined();
      expect(def.hidden).not.toBe(true);
      expect(def.label.ru).not.toBe(def.label.en);
      const node = newNode(type);
      let g = newGraph();
      const source = g.nodes.find(n => n.type === 'noise')!;
      const output = g.nodes.find(n => n.type === 'outColor')!;
      g = { ...g, nodes: [...g.nodes, node] };
      for (const input of def.inputs) g = connect(g, source.id, node.id, input.id);
      g = connect(g, node.id, output.id, 'in');
      expect(g.links.filter(l => l.to === node.id)).toHaveLength(def.inputs.length);
      expect(validateGraph(g), type).toBeNull();
      const setting = def.params.find(p => p.kind === 'number' || p.kind === 'int');
      if (setting && (setting.kind === 'number' || setting.kind === 'int')) {
        const value = setting.default === setting.min ? setting.max : setting.min;
        g = setParam(g, node.id, setting.id, value);
        const edited = g.nodes.find(n => n.id === node.id)!;
        expect(paramsOf(edited)[setting.id]).toBe(value);
        expect(uniformsFor(type, paramsOf(edited)).find(u => u.name === 'p_' + setting.id)?.value).toBe(value);
      }
      expect(validateGraph(JSON.parse(JSON.stringify(g))), type).toBeNull();
    }
  });

  it('exports and reads every advanced definition without changing the format or losing parameters', async () => {
    let g = newGraph();
    const source = g.nodes.find(n => n.type === 'noise')!;
    const output = g.nodes.find(n => n.type === 'outColor')!;
    for (const type of advanced) {
      const node = newNode(type);
      g = { ...g, nodes: [...g.nodes, node] };
      for (const input of nodeDef(type)!.inputs) g = connect(g, source.id, node.id, input.id);
      g = connect(g, node.id, output.id, 'in');
    }
    expect(validateGraph(g)).toBeNull();
    const catalog = catalogFor(g);
    for (const type of advanced) expect(catalog.nodes.some(n => n.type === type)).toBe(true);
    const graph = graphForExport(g, new Map());
    const bytes = await writeCocoaMat({
      manifest: manifestOf({ id: 'mat/0000000000000000', name: 'Advanced', color: '#ffffff', roughness: 0.8, metalness: 0 }, g),
      graph,
      nodes: catalog,
      images: new Map(),
    });
    const result = await readCocoaMat(bytes);
    if (!result.ok) throw new Error(result.error);
    expect(result.value.manifest.version).toBe('1.0');
    expect(result.value.graph).toEqual(graph);
    expect(changedNodes(result.value)).toEqual({ missing: [], different: [] });
  });
});
