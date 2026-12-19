/**
 * Project assets in the UI: their bytes come from the main process (the UI has no file access) and are turned
 * into blob URLs once per project, for images, sounds and models alike.
 */
const MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  ogg: 'audio/ogg',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  glb: 'model/gltf-binary',
  ttf: 'font/ttf',
  otf: 'font/otf',
  woff: 'font/woff',
  woff2: 'font/woff2',
  gltf: 'model/gltf+json',
};

let projectDir: string | null = null;
/** Exported games read their assets from files beside them instead of through the editor. */
let reader: ((path: string) => Promise<ArrayBuffer>) | null = null;
let sourceVersion = 0;
let nextRevision = 0;
const revisions = new Map<string, number>();
const listeners = new Set<(path?: string) => void>();

/** The identity of the asset source (opening another project or game changes it). */
export const assetSourceVersion = () => sourceVersion;
/** A path may point to different bytes after changing projects, rebaking or restoring an asset. */
export const assetVersion = (path: string): string => `${sourceVersion}:${revisions.get(path) ?? 0}`;

export function onAssetChanged(fn: (path?: string) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function changeSource(): void {
  sourceVersion++;
  revisions.clear();
  for (const fn of listeners) fn();
}

/** A project-scoped, asynchronously loaded asset. Rejections from a previous load may not evict later entries. */
export function assetCache<T>(dispose?: (value: T) => void) {
  const items = new Map<string, Promise<T>>();
  const forget = (path: string) => {
    const old = items.get(path);
    items.delete(path);
    if (old && dispose) void old.then(dispose).catch(() => {});
  };
  const clear = () => {
    for (const path of items.keys()) forget(path);
  };
  onAssetChanged((path) => path === undefined ? clear() : forget(path));
  return {
    get(path: string, load: () => Promise<T>): Promise<T> {
      const cached = items.get(path);
      if (cached) return cached;
      const pending = load();
      items.set(path, pending);
      void pending.catch(() => { if (items.get(path) === pending) items.delete(path); });
      return pending;
    },
    forget,
    clear,
  };
}

const urls = assetCache<string>((url) => URL.revokeObjectURL(url));

export function setAssetReader(read: (path: string) => Promise<ArrayBuffer>): void {
  reader = read;
  projectDir = null;
  changeSource();
}

/** The open project (assets are read from it). Invalidate decoded images and models as well as URLs. */
export function setAssetProject(dir: string | null): void {
  if (dir === projectDir && !reader) return;
  projectDir = dir;
  reader = null;
  changeSource();
}

/** A blob URL for a project asset (`assets/textures/brick.png`). */
export function assetUrl(path: string): Promise<string> {
  return urls.get(path, async () => {
    const dir = projectDir, read = reader;
    const ext = path.split('.').pop()?.toLowerCase() ?? '';
    const type = MIME[ext] ?? 'application/octet-stream';
    if (read) return URL.createObjectURL(new Blob([await read(path)], { type }));
    if (!dir) throw new Error('No project is open.');
    const r = await window.cocoa.projects.readAsset(dir, path);
    if (!r.ok) throw new Error(r.error);
    return URL.createObjectURL(new Blob([r.value as BlobPart], { type }));
  });
}

/** Forget one asset (after it changed on disk). */
export function forgetAsset(path: string): void {
  revisions.set(path, ++nextRevision);
  for (const fn of listeners) fn(path);
}

export const isTexture = (material: string) => material.startsWith('assets/textures/');
