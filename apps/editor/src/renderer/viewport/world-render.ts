/**
 * Draws level brushes: solids (after live subtract) as one lit mesh per material, subtract brushes as orange
 * see-through volumes, and outlines for selected brushes. Rebuilt whenever brushes change.
 */
import { buildMesh, edges, polygons, samePlane, type Brush, type BrushMesh, type WorldBrush } from '@cocoaworlds/geometry';
import { buildLevel, type WorldResult } from './world-build';
import WorldWorker from './world-worker?worker&inline';
import * as THREE from 'three';
import { DEFAULT_WATER_LOOK, waterMaterialFor, type WaterLook } from './water-look';
import { DEV_TEXTURE_SIZE, devMaterial, paintDevTexture, paintToolTexture } from '../brush/materials';
import { assetVersion, isTexture, onAssetChanged } from '../assets';
import { isMaterialId } from '@cocoaworlds/core';
import { loadImage, missingTexture, projectMaterial, releaseMaterial } from './project-materials';

const TEX_SIZE = DEV_TEXTURE_SIZE;

function devTexture(base: string, tool?: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = TEX_SIZE;
  if (tool) paintToolTexture(c.getContext('2d')!, base, tool, TEX_SIZE);
  else paintDevTexture(c.getContext('2d')!, base, TEX_SIZE);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * The material for a face's material name: a development colour, a COL face, a project texture (loaded in the
 * background: `onUpdate` is called when it arrives), or a colour from the name. Used by the editor and the game.
 * A tint (`#rrggbb`) is multiplied into its colour.
 */
export function sceneMaterial(name: string, onUpdate: () => void, tint?: string): THREE.Material {
  const dev = devMaterial(name);
  // See-through in the editor so what's behind stays visible; hidden in the game.
  if (dev?.tool) return new THREE.MeshBasicMaterial({ map: devTexture(dev.base, 'COL'), transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
  if (isMaterialId(name)) return projectMaterial(name, onUpdate, { tint });
  if (isTexture(name)) return imageMaterial(name, onUpdate, tint);
  const k = new THREE.Color(tint ?? 0xffffff);
  if (dev?.liquid) return new THREE.MeshStandardMaterial({ color: new THREE.Color(dev.base).multiply(k), roughness: 0.08, metalness: 0, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
  if (dev) return new THREE.MeshStandardMaterial({ map: devTexture(dev.base), color: k, roughness: 0.9, metalness: 0 });
  return new THREE.MeshStandardMaterial({ color: hashColor(name).multiply(k), roughness: 0.9 });
}

/** A selected face: the brush entity and the index of the face in its saved face list. */
export interface FaceRef {
  id: string;
  face: number;
}

function hashColor(name: string): THREE.Color {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return new THREE.Color().setHSL((h % 360) / 360, 0.25, 0.55);
}

export interface WorldPick {
  entityId: string;
  point: THREE.Vector3;
  normal: THREE.Vector3;
  distance: number;
}

export class WorldRenderer {
  readonly group = new THREE.Group();
  private solidMesh: THREE.Mesh | null = null;
  private triangleOwner: string[] = [];
  private subtractGroup = new THREE.Group();
  private outlineGroup = new THREE.Group();
  private faceGroup = new THREE.Group();
  private faceFillMat = new THREE.MeshBasicMaterial({ color: 0x4b9cff, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  private faceEdgeMat = new THREE.LineBasicMaterial({ color: 0x4b9cff, transparent: true, opacity: 1, depthTest: false });
  /** Rendered pieces (after live subtract) of each solid, for highlighting faces as they are seen. */
  private piecesById = new Map<string, Brush[]>();
  /** Actual brush surfaces for topology inspection; excludes subtract/trigger zones and selection helpers. */
  get triangleSurfaces(): THREE.Object3D[] {
    return [
      ...(this.solidMesh ? [this.solidMesh] : []),
      ...this.subtractGroup.children.filter((o) => o.userData.triangleSurface === true),
    ];
  }
  /** Counts level builds (what reflection probes are found from changed). */
  version = 0;
  /** Counts changes to what the level's extent is measured from (builds and subtract volumes). */
  shapeVersion = 0;
  /** Every solid piece of the level as built (after live subtract). */
  get solidPieces(): Brush[] {
    return [...this.piecesById.values()].flat();
  }
  private faceRefs: FaceRef[] = [];
  private materials = new Map<string, THREE.Material>();
  // Subtract brushes are coral (they remove); trigger zones are amber (DESIGN_SYSTEM.md: --cw-warn).
  private subtractMat = new THREE.MeshBasicMaterial({ color: 0xff8a73, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide });
  private subtractEdgeMat = new THREE.LineBasicMaterial({ color: 0xff8a73, transparent: true, opacity: 0.9 });
  private triggerMat = new THREE.MeshBasicMaterial({ color: 0xf0a442, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
  private triggerEdgeMat = new THREE.LineBasicMaterial({ color: 0xf0a442, transparent: true, opacity: 0.95 });
  private ladderMat = new THREE.MeshBasicMaterial({ color: 0x7fcf5a, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });
  private ladderEdgeMat = new THREE.LineBasicMaterial({ color: 0x7fcf5a, transparent: true, opacity: 0.95 });
  // No Render zones (asset parks) are lavender, faint so the park inside stays easy to see.
  private noRenderMat = new THREE.MeshBasicMaterial({ color: 0x9a8cff, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide });
  private noRenderEdgeMat = new THREE.LineBasicMaterial({ color: 0x9a8cff, transparent: true, opacity: 0.9 });
  private waterEdgeMat = new THREE.LineBasicMaterial({ color: 0x4fb3e0, transparent: true, opacity: 0.8 });
  private selectedEdgeMat = new THREE.LineBasicMaterial({ color: 0x4b9cff, transparent: true, opacity: 0.95 });
  private selectedHiddenMat = new THREE.LineBasicMaterial({ color: 0x4b9cff, transparent: true, opacity: 0.3, depthTest: false });
  private brushes: WorldBrush[] = [];
  private brushById = new Map<string, WorldBrush>();
  /** Statistics from the last rebuild. */
  stats = { solids: 0, pieces: 0, subtracts: 0, droppedSlivers: 0, buildMs: 0 };
  /** Levels at least this big are built in the background worker; smaller ones right away. */
  static asyncThreshold = 64;
  private worker: Worker | null = null;
  private seq = 0;
  private inFlight = false;
  private pending: WorldBrush[] | null = null;
  /** Called when a background build lands (the view needs a redraw). */
  onUpdate: () => void = () => {};

  /** True while a background build is running. */
  get building(): boolean {
    return this.inFlight;
  }

  constructor() {
    this.group.name = 'world';
    this.group.add(this.subtractGroup, this.outlineGroup, this.faceGroup);
    this.outlineGroup.renderOrder = 10;
    this.faceGroup.renderOrder = 12;
  }

  /** The Three.js material for a material name and tint (shared with Play mode). */
  material(name: string, tint?: string): THREE.Material {
    const key = tint ? `${name}\u0000${tint}` : name;
    let m = this.materials.get(key);
    if (m) return m;
    m = sceneMaterial(name, () => this.onUpdate(), tint);
    this.materials.set(key, m);
    return m;
  }

  rebuild(brushes: WorldBrush[]): void {
    this.brushes = brushes;
    this.brushById = new Map(brushes.map((b) => [b.id, b]));
    const worker = brushes.length >= WorldRenderer.asyncThreshold ? this.ensureWorker() : null;
    if (worker) {
      if (this.inFlight) this.pending = brushes;
      else this.post(worker, brushes);
    } else {
      this.pending = null;
      this.seq++;
      this.apply(buildLevel({ seq: this.seq, brushes }));
    }
    this.rebuildSubtracts(brushes);
    this.shapeVersion++;
  }

  private ensureWorker(): Worker | null {
    if (this.worker) return this.worker;
    try {
      this.worker = new WorldWorker();
      this.worker.onmessage = (e: MessageEvent<WorldResult>) => this.onResult(e.data);
      this.worker.onerror = () => {
        // Fall back to building on the main thread.
        this.worker?.terminate();
        this.worker = null;
        this.inFlight = false;
        WorldRenderer.asyncThreshold = Infinity;
        this.rebuild(this.brushes);
        this.onUpdate();
      };
    } catch {
      WorldRenderer.asyncThreshold = Infinity;
    }
    return this.worker;
  }

  private post(worker: Worker, brushes: WorldBrush[]): void {
    this.inFlight = true;
    worker.postMessage({ seq: ++this.seq, brushes });
  }

  private onResult(r: WorldResult): void {
    this.inFlight = false;
    // A newer edit arrived meanwhile: build that next and skip this stale result's mesh if a sync build overtook it.
    if (r.seq === this.seq && !this.pending) this.apply(r);
    if (this.pending && this.worker) {
      const next = this.pending;
      this.pending = null;
      this.post(this.worker, next);
    }
    this.onUpdate();
  }

  private apply(r: WorldResult): void {
    this.piecesById = new Map(r.pieces);
    this.version++;
    this.shapeVersion++;
    this.stats = { ...r.stats, buildMs: Math.round(r.ms) };
    if (this.solidMesh) {
      this.group.remove(this.solidMesh);
      this.solidMesh.geometry.dispose();
      this.solidMesh = null;
    }
    if (r.mesh) {
      const m = r.mesh;
      this.solidMesh = new THREE.Mesh(toGeometry(m), m.groups.map((g) => this.material(g.material, g.tint)));
      this.solidMesh.name = 'world-solids';
      this.solidMesh.castShadow = this.solidMesh.receiveShadow = true;
      // Faces where brushes touch are removed, so a wall has no bottom face at the floor: shadows are cast by
      // both sides of every face, or light leaks under walls and objects.
      for (const mat of this.solidMesh.material as THREE.Material[]) mat.shadowSide = THREE.DoubleSide;
      this.group.add(this.solidMesh);
    }
    this.triangleOwner = r.triangleOwner;
    this.setFaceSelection(this.faceRefs);
  }

  /** A water body's look (set by the view from the scene). */
  waterLookOf: (id: string) => WaterLook = () => DEFAULT_WATER_LOOK;

  private rebuildSubtracts(brushes: WorldBrush[]): void {
    clear(this.subtractGroup);
    for (const b of brushes) {
      if (b.role === 'solid') continue;
      const m = buildMesh([b.brush]);
      // Water is drawn with its own materials (like in the game), with a blue outline; ladders are green zones.
      const fill = b.role === 'water' ? waterMaterialFor(this.waterLookOf(b.id)) : b.role === 'ladder' ? this.ladderMat : b.role === 'noRender' ? this.noRenderMat : b.role === 'trigger' ? this.triggerMat : this.subtractMat;
      const edge = b.role === 'water' ? this.waterEdgeMat : b.role === 'ladder' ? this.ladderEdgeMat : b.role === 'noRender' ? this.noRenderEdgeMat : b.role === 'trigger' ? this.triggerEdgeMat : this.subtractEdgeMat;
      const mesh = new THREE.Mesh(toGeometry(m), fill);
      mesh.userData.entityId = b.id;
      mesh.userData.triangleSurface = b.role === 'water';
      this.subtractGroup.add(mesh, edgeLines(b.brush, edge));
    }
  }

  /** Highlight faces: the parts of each face that are actually visible (a cut wall shows its doorway). */
  setFaceSelection(refs: FaceRef[]): void {
    this.faceRefs = refs;
    clear(this.faceGroup);
    for (const r of refs) {
      const wb = this.brushById.get(r.id);
      const face = wb?.brush.faces[r.face];
      if (!wb || !face) continue;
      const sources = wb.role === 'solid' ? (this.piecesById.get(r.id) ?? [wb.brush]) : [wb.brush];
      for (const piece of sources) {
        for (const poly of polygons(piece)) {
          if (!samePlane(poly.plane, face.plane)) continue;
          const pts = poly.points;
          const pos = new Float32Array(pts.length * 3);
          pts.forEach((p, i) => pos.set(p, i * 3));
          const idx: number[] = [];
          for (let i = 1; i + 1 < pts.length; i++) idx.push(0, i, i + 1);
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          g.setIndex(idx);
          const fill = new THREE.Mesh(g, this.faceFillMat);
          fill.renderOrder = 12;
          const lg = new THREE.BufferGeometry();
          lg.setAttribute('position', new THREE.BufferAttribute(pos.slice(), 3));
          const line = new THREE.LineLoop(lg, this.faceEdgeMat);
          line.renderOrder = 13;
          this.faceGroup.add(fill, line);
        }
      }
    }
  }

  setSelection(ids: string[]): void {
    clear(this.outlineGroup);
    for (const id of ids) {
      const b = this.brushById.get(id);
      if (!b) continue;
      // Draw selected outlines twice: bright where visible, faint through walls.
      this.outlineGroup.add(edgeLines(b.brush, this.selectedHiddenMat), edgeLines(b.brush, this.selectedEdgeMat, true));
    }
  }

  /** Nearest brush under the ray (solids and, unless `solidsOnly`, subtract volumes). */
  pick(ray: THREE.Raycaster, solidsOnly = false): WorldPick | null {
    let best: WorldPick | null = null;
    if (this.solidMesh) {
      const hit = ray.intersectObject(this.solidMesh, false)[0];
      if (hit && hit.faceIndex != null) {
        const id = this.triangleOwner[hit.faceIndex];
        if (id) best = { entityId: id, point: hit.point, normal: hit.face?.normal.clone() ?? new THREE.Vector3(0, 1, 0), distance: hit.distance };
      }
    }
    if (!solidsOnly) for (const o of this.subtractGroup.children) {
      if (!(o instanceof THREE.Mesh)) continue;
      const hit = ray.intersectObject(o, false)[0];
      if (hit && (!best || hit.distance < best.distance)) {
        best = { entityId: o.userData.entityId as string, point: hit.point, normal: hit.face?.normal.clone() ?? new THREE.Vector3(0, 1, 0), distance: hit.distance };
      }
    }
    return best;
  }

  brush(id: string): WorldBrush | undefined {
    return this.brushById.get(id);
  }

  get all(): WorldBrush[] {
    return this.brushes;
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
    this.solidMesh?.geometry.dispose();
    clear(this.subtractGroup);
    clear(this.outlineGroup);
    clear(this.faceGroup);
    for (const m of this.materials.values()) {
      releaseMaterial(m);
      const map = (m as THREE.MeshStandardMaterial).map;
      if (map && !isTexture(m.name) && map !== missingTexture()) map.dispose();
      m.dispose();
    }
  }
}

export function toGeometry(m: BrushMesh): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.normals, 3));
  // Texel coordinates → texture repeats.
  const uv = new Float32Array(m.uvs.length);
  for (let i = 0; i < uv.length; i++) uv[i] = m.uvs[i]! / TEX_SIZE;
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  // Distances to edges and creases, for wear (CM3).
  if (m.wear) g.setAttribute('aWear', new THREE.BufferAttribute(m.wear, 2));
  g.setIndex(new THREE.BufferAttribute(m.indices, 1));
  m.groups.forEach((gr, i) => g.addGroup(gr.start, gr.count, i));
  g.computeBoundingSphere();
  return g;
}

export function edgeLines(b: Brush, mat: THREE.LineBasicMaterial, onTop = false): THREE.LineSegments {
  const { verts, edges: es } = edges(b);
  const pos = new Float32Array(es.length * 6);
  es.forEach(([a, c], i) => {
    pos.set(verts[a]!, i * 6);
    pos.set(verts[c]!, i * 6 + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const l = new THREE.LineSegments(g, mat);
  if (onTop) l.renderOrder = 11;
  return l;
}

function clear(g: THREE.Group): void {
  for (const c of [...g.children]) {
    g.remove(c);
    if (c instanceof THREE.Mesh || c instanceof THREE.Line) c.geometry.dispose();
  }
}

/**
 * A material from a project image. Face coordinates are in texels, so the texture repeats every image width
 * (a 512-pixel image at the usual 0.25 scale covers 128 units). Grey until the image has loaded; pixels with
 * less than half opacity are cut out (fences, grilles).
 */
function imageMaterial(path: string, loaded: () => void, tint?: string): THREE.MeshStandardMaterial {
  const white = new THREE.Color(tint ?? 0xffffff);
  const m = new THREE.MeshStandardMaterial({ color: 0x8a8a8a, roughness: 0.9, metalness: 0, alphaTest: 0.5 });
  m.name = path;
  let disposed = false;
  const clear = () => {
    if (m.map && m.map !== missingTexture()) m.map.dispose();
    m.map = null;
  };
  const reload = () => {
    const version = assetVersion(path);
    void loadImage(path).then((base) => {
      if (disposed || version !== assetVersion(path)) return;
      const tex = base.clone();
      const img = tex.image as { width: number; height: number };
      tex.flipY = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 8;
      tex.repeat.set(TEX_SIZE / Math.max(1, img.width), TEX_SIZE / Math.max(1, img.height));
      tex.needsUpdate = true;
      clear();
      m.map = tex;
      m.color.copy(white);
      m.needsUpdate = true;
      loaded();
    }).catch(() => {
      if (disposed || version !== assetVersion(path)) return;
      clear();
      m.map = missingTexture();
      m.color.set(0xffffff);
      m.needsUpdate = true;
      loaded();
    });
  };
  const unsubscribe = onAssetChanged((changed) => { if (changed === path) reload(); });
  m.addEventListener('dispose', () => {
    disposed = true;
    unsubscribe();
    clear();
  });
  reload();
  return m;
}

