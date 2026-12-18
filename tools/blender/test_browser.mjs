// Headless integration: genuine Blender GLB → editor API → graph bake → placed model.
// Run from repo root with a GLB produced by test_bridge.py (see README).
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
import http from 'node:http';
import assert from 'node:assert/strict';

const file = process.argv[2];
if (!file) throw new Error('Pass the test GLB produced by test_bridge.py.');
const bytes = await fs.readFile(file);
const { outputFiles } = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
import { newProject, readComponent } from '@cocoaworlds/core';
import { useEditor, flushProjectSave } from './apps/editor/src/renderer/store';
import { useGraphs, flushGraphs, setGraph, bakeNow } from './apps/editor/src/renderer/materials/graphs';
import { modelInstance, loadModel, slotsOf } from './apps/editor/src/renderer/viewport/models';
import { setParam } from '@cocoaworlds/materials';
import { Texture } from 'three';

window.runBridgeTest = async (fileBytes) => {
  const assets = new Map(), graphs = new Map();
  const ok = (value) => ({ok:true,value});
  const write = (p, b) => { assets.set(p, Uint8Array.from(b)); return p; };
  window.cocoa = {
    window: {setDirty(){},setTitle(){}},
    projects: {
      writeAsset: async (dir, kind, name, b) => ok({path: write('assets/'+kind+'/'+name, b), name, bytes:b.length}),
      readAsset: async (dir, p) => ok(assets.get(p)),
      listAssets: async () => ok({textures:[],models:[],sounds:[],fonts:[]}),
      listPrefabs: async () => ok({prefabs:[],problems:[]}),
      writeGraph: async (dir, p, g) => {graphs.set(p,structuredClone(g));return ok(p)},
      readGraph: async (dir,p) => ok(graphs.get(p)),
      writeGenerated: async (dir,p,b) => ok(write('assets/textures/generated/'+p,b)),
      saveSettings: async () => ok({}),
    }
  };
  const {project,scenes} = newProject('Bridge');
  useEditor.getState().openSession({dir:'bridge',project,scene:scenes[project.startScene],scenePath:project.startScene});
  const [path] = await useEditor.getState().importAssets('models',[new File([new Uint8Array(fileBytes)],'smart.glb')]);
  const materials = () => useEditor.getState().session.project.settings.materials;
  if (materials().length !== 1) throw new Error(JSON.stringify(useEditor.getState().logs));
  const m = materials()[0];
  const graph = graphs.get(m.graph);
  const mix = graph.nodes.find(n => n.type==='blenderMix');
  if (!mix || mix.params.mode !== 'multiply') throw new Error('Missing editable mix');
  await flushGraphs();
  if (useGraphs.getState().baking[m.graph] !== 'done') throw new Error(JSON.stringify(useEditor.getState().logs));
  if (!materials()[0].map) throw new Error('No baked color map');
  const pixels = async (p) => {
    const image = await createImageBitmap(new Blob([assets.get(p)],{type:'image/png'}));
    const c = document.createElement('canvas'); c.width=image.width;c.height=image.height;
    const ctx=c.getContext('2d');ctx.drawImage(image,0,0);return Array.from(ctx.getImageData(0,0,1,1).data);
  };
  const first = await pixels(materials()[0].map);
  const imageNode=graph.nodes.find(n=>n.type==='image');
  const source=await pixels(imageNode.params.image);
  // Confirm correct linear-light multiply, not merely that a PNG was written.
  const toLinear=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
  const toSrgb=c=>c<=.0031308?c*12.92:1.055*c**(1/2.4)-.055;
  const rgb=graph.nodes.find(n=>n.type==='color').params.color.match(/[0-9a-f]{2}/gi).map(x=>parseInt(x,16)/255);
  const expected=source.slice(0,3).map((v,i)=>Math.round(toSrgb(toLinear(v/255)*(.4+.6*toLinear(rgb[i])))*255));
  if(expected.some((v,i)=>Math.abs(v-first[i])>3)) throw new Error('Linear color mix pixels differ: '+JSON.stringify({source,first,expected}));
  // Existing source properties and texture channels survive conversion.
  const original = [...slotsOf(await loadModel(path)).keys()][0];
  const normal = new Texture(); normal.repeat.set(2,3); original.normalMap = normal;
  useEditor.getState().placeModel(path);
  const state=useEditor.getState(), entity=state.doc.get(state.selection[0]);
  const model=readComponent('model',entity.components.model);
  if(model.materials[m.blenderSource.slot]!==m.id) throw new Error('Slot not assigned');
  const instance=await modelInstance(model);
  let rendered; instance.object.traverse(o=>{if(o.isMesh) rendered=o.material;});
  if(rendered.name!==m.id || Math.abs(rendered.roughness-.73)>.001 || Math.abs(rendered.metalness-.27)>.001 ||
    rendered.normalMap===normal || rendered.normalMap.repeat.x!==2 || rendered.normalMap.repeat.y!==3) throw new Error('Native PBR lost');
  // Changing the imported graph actually rebakes the material.
  setGraph(m.graph,setParam(graph,mix.id,'factor',0),'Edit Blender factor');
  await bakeNow(m.graph);
  const second=await pixels(materials()[0].map);
  if(source.some((v,i)=>Math.abs(v-second[i])>3)) throw new Error('Graph change did not restore original texture');
  instance.dispose();
  await flushGraphs(); await flushProjectSave();
  return {first,expected,source,second,material:m.name};
};
`,
  },
  // This harness does not instantiate the level meshing worker (normally bundled by Vite).
  plugins:[{name:'unused-vite-worker',setup(b){
    b.onResolve({filter:/\?worker&inline$/},args=>({path:args.path,namespace:'test-worker'}));
    b.onLoad({filter:/.*/,namespace:'test-worker'},()=>({contents:'export default class UnusedWorker { constructor(){throw Error("Worker not used in bridge test")} }',loader:'js'}));
  }}],
  bundle: true,
  write: false, format: 'iife', platform: 'browser',
});
const server = http.createServer((req,res)=>{
  if (req.url==='/bundle.js') {res.setHeader('Content-Type','text/javascript; charset=utf-8');res.end(outputFiles[0].text);}
  else {res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<script src="/bundle.js"></script>');}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try {
  browser = await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium',headless:true,
    args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage();
  page.on('pageerror',e=>console.error(e));
  await page.goto('http://127.0.0.1:'+server.address().port);
  const result=await page.evaluate(b=>window.runBridgeTest(b),Array.from(bytes));
  assert.ok(result.material);
  console.log('CocoaWorlds browser integration: PASS',result);
} finally {
  await browser?.close();
  server.close();
}
