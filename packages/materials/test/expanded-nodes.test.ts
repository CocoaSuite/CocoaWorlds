import { describe, expect, it } from 'vitest';
import { EXPANDED_NODES } from '../src/expanded-nodes';
import { NODES, newGraph, newNode, connect, nodeDef, paramsOf, setParam, validateGraph, fragmentShader, uniformsFor, fingerprints, catalogFor, graphForExport, manifestOf, readCocoaMat, writeCocoaMat, changedNodes } from '../src';

describe('expanded node library', () => {
  it('registers every definition exactly once, preserving the previously added advanced nodes', () => {
    expect(EXPANDED_NODES).toHaveLength(31);
    expect(new Set(NODES.map(n => n.type)).size).toBe(NODES.length);
    for (const type of ['bevelProfile','tileSampler','heightShadow','flowAdvection']) expect(nodeDef(type)).toBeDefined();
    for (const n of EXPANDED_NODES) {
      expect(nodeDef(n.type)).toBe(n);
      expect(n.label.ru).not.toBe(n.label.en);
      expect(n.hidden).not.toBe(true);
      expect(fragmentShader(n.type)).toContain(n.glsl.split('\n')[0]!);
    }
  });
  it('creates, wires, changes and reloads every new node; updates downstream fingerprints', () => {
    for (const def of EXPANDED_NODES) {
      let g = newGraph();
      const n = newNode(def.type);
      const source = g.nodes.find(n => n.type === 'noise')!;
      const out = g.nodes.find(n => n.type === 'outColor')!;
      g = {...g, nodes: [...g.nodes,n]};
      for (const input of def.inputs) g = connect(g, source.id,n.id,input.id);
      g = connect(g,n.id,out.id,'in');
      expect(validateGraph(g),def.type).toBeNull();
      expect(g.links.filter(l=>l.to===n.id)).toHaveLength(def.inputs.length);
      const before = fingerprints(g);
      const p = def.params.find(p => p.kind === 'int' || p.kind === 'number');
      if (p && (p.kind === 'int' || p.kind === 'number')) {
        const value = p.default === p.min ? p.max : p.min;
        g = setParam(g,n.id,p.id,value);
        expect(uniformsFor(def.type,paramsOf(g.nodes.find(x=>x.id===n.id)!)).find(u=>u.name==='p_'+p.id)?.value).toBe(value);
        expect(fingerprints(g).get(out.id)).not.toBe(before.get(out.id));
      }
      expect(validateGraph(JSON.parse(JSON.stringify(g))),def.type).toBeNull();
    }
  });
  it('keeps legacy choice indices and accepts every new choice', () => {
    const old: Record<string,string[]> = {
      shape:['circle','square','polygon','star'],
      blend:['mix','add','subtract','multiply','screen','overlay','max','min','difference'],
      math:['add','sub','mul','div','min','max','pow','diff','avg'],
    };
    for (const [type,legacy] of Object.entries(old)) {
      const def = nodeDef(type)!;
      const p = def.params.find(p=>p.kind==='choice')!;
      if(p.kind!=='choice') throw new Error(type);
      expect(p.options.slice(0,legacy.length).map(o=>o.value)).toEqual(legacy);
      for (const [index,option] of p.options.entries()) {
        const n=newNode(type,0,0,{[p.id]:option.value});
        const g=newGraph();
        expect(validateGraph({...g,nodes:[...g.nodes,n]})).toBeNull();
        expect(uniformsFor(type,paramsOf(n)).find(u=>u.name==='p_'+p.id)?.value).toBe(index);
      }
    }
  });
  it('round-trips every expanded node in a portable material', async () => {
    let g = newGraph();
    const source = g.nodes.find(n=>n.type==='noise')!;
    for (const def of EXPANDED_NODES) {
      const n=newNode(def.type);
      g={...g,nodes:[...g.nodes,n]};
      for(const input of def.inputs) g=connect(g,source.id,n.id,input.id);
    }
    expect(validateGraph(g)).toBeNull();
    const graph=graphForExport(g,new Map());
    const bytes=await writeCocoaMat({
      manifest:manifestOf({id:'mat/0000000000000000',name:'Expanded',color:'#ffffff',roughness:.8,metalness:0},g),
      graph,nodes:catalogFor(g),images:new Map()
    });
    const r=await readCocoaMat(bytes);
    if(!r.ok) throw new Error(r.error);
    expect(r.value.graph).toEqual(graph);
    expect(changedNodes(r.value)).toEqual({missing:[],different:[]});
  });
});
