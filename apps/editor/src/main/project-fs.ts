/**
 * Project folders on disk. Pure Node (no Electron imports) so it can be unit-tested.
 *
 * Guarantees:
 *  - Saves are atomic: write a temp file, flush, then rename over the target.
 *  - Paths coming from the UI are resolved inside the project folder or rejected.
 *  - Files upgraded from an older format are backed up before anything is written.
 *  - Autosaves live in .cocoaworlds/autosave and are only ever offered, never applied silently.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  ASSETS_DIR,
  PREFABS_DIR,
  PROJECT_FILE,
  SCENE_EXT,
  SCRIPTS_DIR,
  WORK_DIR,
  fileStem,
  newProject,
  newScene,
  SCENES_DIR,
  parseProject,
  PREFAB_EXT,
  parsePrefab,
  parseScene,
  stringify,
  validatePrefab,
  validateProject,
  validateScene,
  type PrefabFile,
  type ProjectFile,
  type SceneFile,
} from '@cocoaworlds/core';
import type { OpenedProject, PrefabEntry } from '../shared/api';

export class ProjectError extends Error {
  constructor(
    message: string,
    readonly details: string[] = [],
  ) {
    super(message);
  }
}

const exists = (p: string) =>
  fs.stat(p).then(
    () => true,
    () => false,
  );

/** Resolve a project-relative path, refusing anything that escapes the project folder. */
export function resolveInside(dir: string, rel: string): string {
  const root = path.resolve(dir);
  const full = path.resolve(root, rel);
  if (full !== root && !full.startsWith(root + path.sep)) throw new ProjectError('That file is outside the project folder.');
  return full;
}

export async function writeAtomic(file: string, data: string | Uint8Array): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  const h = await fs.open(tmp, 'w');
  try {
    await h.writeFile(data);
    await h.sync();
  } finally {
    await h.close();
  }
  try {
    await fs.rename(tmp, file);
  } catch (e) {
    await fs.rm(tmp, { force: true });
    throw e;
  }
}

const GITIGNORE = `# CocoaWorlds caches, autosaves and builds\n${WORK_DIR}/\nbuilds/\n`;

export async function createProject(parentDir: string, name: string): Promise<OpenedProject> {
  const clean = name.trim();
  if (!clean) throw new ProjectError('Give the project a name.');
  if (clean.length > 80) throw new ProjectError('Project names can be at most 80 characters.');
  const dir = path.join(path.resolve(parentDir), fileStem(clean).replace(/_/g, '-'));
  if (await exists(dir)) {
    const entries = await fs.readdir(dir);
    if (entries.length) throw new ProjectError(`A folder named “${path.basename(dir)}” already exists here and is not empty.`);
  }
  const { project, scenes } = newProject(clean);
  await fs.mkdir(dir, { recursive: true });
  for (const sub of [ASSETS_DIR, SCRIPTS_DIR, PREFABS_DIR, path.join(WORK_DIR, 'autosave')]) {
    await fs.mkdir(path.join(dir, sub), { recursive: true });
  }
  for (const [rel, scene] of Object.entries(scenes)) await writeAtomic(resolveInside(dir, rel), stringify(scene));
  await writeAtomic(path.join(dir, '.gitignore'), GITIGNORE);
  // Project file last: a folder without it is never mistaken for a finished project.
  await writeAtomic(path.join(dir, PROJECT_FILE), stringify(project));
  return openProject(dir);
}

function autosavePath(dir: string, scenePath: string): string {
  return path.join(dir, WORK_DIR, 'autosave', path.basename(scenePath));
}

async function backup(dir: string, file: string): Promise<void> {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dest = path.join(dir, WORK_DIR, 'backups', stamp, path.relative(dir, file));
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.copyFile(file, dest);
}

export async function openProject(dirIn: string, sceneIn?: string): Promise<OpenedProject> {
  let dir = path.resolve(dirIn);
  if (path.basename(dir) === PROJECT_FILE) dir = path.dirname(dir);
  const projFile = path.join(dir, PROJECT_FILE);
  if (!(await exists(projFile))) throw new ProjectError('This folder is not a CocoaWorlds project (no project.cwproj).');

  let parsed;
  try {
    parsed = parseProject(await fs.readFile(projFile, 'utf8'));
  } catch (e) {
    const err = e as Error & { problems?: { path: string; message: string }[] };
    throw new ProjectError(err.message, err.problems?.map((p) => `${p.path}: ${p.message}`));
  }
  const { project } = parsed;
  // A scene of the project, or the one the game starts in.
  const scenePath = sceneIn && project.scenes.includes(sceneIn) ? sceneIn : project.startScene;
  const sceneFile = resolveInside(dir, scenePath);
  if (!(await exists(sceneFile))) throw new ProjectError(`The start scene “${scenePath}” is missing.`);

  let sceneParsed;
  try {
    sceneParsed = parseScene(await fs.readFile(sceneFile, 'utf8'));
  } catch (e) {
    const err = e as Error & { problems?: { path: string; message: string }[] };
    throw new ProjectError(`${scenePath}: ${err.message}`, err.problems?.map((p) => `${p.path}: ${p.message}`));
  }

  const migrated = parsed.migrated || sceneParsed.migrated;
  if (parsed.migrated) {
    await backup(dir, projFile);
    await writeAtomic(projFile, stringify(project));
  }
  if (sceneParsed.migrated) {
    await backup(dir, sceneFile);
    await writeAtomic(sceneFile, stringify(sceneParsed.scene));
  }

  let recovery: OpenedProject['recovery'] = null;
  const auto = autosavePath(dir, scenePath);
  if (await exists(auto)) {
    const [a, s] = await Promise.all([fs.stat(auto), fs.stat(sceneFile)]);
    if (a.mtimeMs > s.mtimeMs) {
      try {
        const r = parseScene(await fs.readFile(auto, 'utf8'));
        recovery = { scene: r.scene, savedAt: a.mtime.toISOString() };
      } catch {
        // A damaged autosave is ignored; the saved scene is untouched.
      }
    }
  }
  return { dir, project, scenePath, scene: sceneParsed.scene, migrated, recovery };
}

/** Add a new scene (a Player start and a sun, like a new project's) to the project. Returns its path. */
export async function createScene(dir: string, name: string): Promise<{ project: ProjectFile; scenePath: string }> {
  const file = path.join(dir, PROJECT_FILE);
  const { project } = parseProject(await fs.readFile(file, 'utf8'));
  const clean = name.trim();
  if (!clean) throw new ProjectError('The scene needs a name.');
  const stem = fileStem(clean);
  let scenePath = `${SCENES_DIR}/${stem}${SCENE_EXT}`;
  for (let i = 2; project.scenes.includes(scenePath) || (await exists(resolveInside(dir, scenePath))); i++) scenePath = `${SCENES_DIR}/${stem}_${i}${SCENE_EXT}`;
  await fs.mkdir(resolveInside(dir, SCENES_DIR), { recursive: true });
  await writeAtomic(resolveInside(dir, scenePath), stringify(newScene(path.basename(scenePath, SCENE_EXT))));
  const next = { ...project, scenes: [...project.scenes, scenePath] };
  await writeAtomic(file, stringify(next));
  return { project: next, scenePath };
}

/** Make a scene the one the game starts in. */
export async function setStartScene(dir: string, scenePath: string): Promise<ProjectFile> {
  const file = path.join(dir, PROJECT_FILE);
  const { project } = parseProject(await fs.readFile(file, 'utf8'));
  if (!project.scenes.includes(scenePath)) throw new ProjectError(`“${scenePath}” isn't a scene of this project.`);
  const next = { ...project, startScene: scenePath };
  await writeAtomic(file, stringify(next));
  return next;
}

/** A scene as saved (upgraded in memory if older), for playing a level change in the editor. */
export async function readScene(dir: string, scenePath: string): Promise<SceneFile> {
  if (!scenePath.endsWith(SCENE_EXT)) throw new ProjectError('Not a scene.');
  return parseScene(await fs.readFile(resolveInside(dir, scenePath), 'utf8')).scene;
}

function checkScene(scenePath: string, scene: unknown): SceneFile {
  if (!scenePath.endsWith(SCENE_EXT)) throw new ProjectError('Scenes must use the .cwscene extension.');
  const r = validateScene(scene);
  if (!r.ok) throw new ProjectError('The scene could not be saved because it is invalid.', r.problems.map((p) => `${p.path}: ${p.message}`));
  return r.value;
}

export async function saveScene(dir: string, scenePath: string, scene: unknown): Promise<{ savedAt: string }> {
  const valid = checkScene(scenePath, scene);
  await writeAtomic(resolveInside(dir, scenePath), stringify(valid));
  // The autosave is now older than (or equal to) the real file; remove it so it isn't offered again.
  await fs.rm(autosavePath(dir, scenePath), { force: true });
  return { savedAt: new Date().toISOString() };
}

export async function autosaveScene(dir: string, scenePath: string, scene: unknown): Promise<{ savedAt: string }> {
  const valid = checkScene(scenePath, scene);
  resolveInside(dir, scenePath);
  await writeAtomic(autosavePath(dir, scenePath), stringify(valid));
  return { savedAt: new Date().toISOString() };
}

/** Save the project file (settings). Only the settings can change; everything else is kept from disk. */
export async function saveProjectSettings(dir: string, settings: unknown): Promise<ProjectFile> {
  const file = path.join(dir, PROJECT_FILE);
  const { project } = parseProject(await fs.readFile(file, 'utf8'));
  const next = { ...project, settings } as ProjectFile;
  const r = validateProject(next);
  if (!r.ok) throw new ProjectError('The project settings could not be saved because they are invalid.', r.problems.map((p) => `${p.path}: ${p.message}`));
  await writeAtomic(file, stringify(r.value));
  return r.value;
}

export async function discardRecovery(dir: string, scenePath: string): Promise<void> {
  resolveInside(dir, scenePath);
  await fs.rm(autosavePath(dir, scenePath), { force: true });
}

// ── Prefabs ──

/** Every prefab in the project. Damaged files are reported, not thrown, so one bad file can't block the rest. */
export async function listPrefabs(dir: string): Promise<{ prefabs: PrefabEntry[]; problems: string[] }> {
  const folder = resolveInside(dir, PREFABS_DIR);
  const names = await fs.readdir(folder).catch(() => [] as string[]);
  const prefabs: PrefabEntry[] = [];
  const problems: string[] = [];
  for (const n of names.filter((n) => n.endsWith(PREFAB_EXT)).sort()) {
    const rel = `${PREFABS_DIR}/${n}`;
    try {
      const { prefab, migrated } = parsePrefab(await fs.readFile(resolveInside(dir, rel), 'utf8'));
      if (migrated) await backup(dir, rel);
      prefabs.push({ path: rel, prefab });
    } catch (e) {
      problems.push(`${rel}: ${(e as Error).message}`);
    }
  }
  return { prefabs, problems };
}

/**
 * Write a prefab. Without `rel`, a new file name is made from the prefab's name (lamp.cwprefab, lamp_2 …).
 * Only files inside the prefabs folder can be written.
 */
export async function savePrefab(dir: string, prefab: unknown, rel?: string): Promise<{ path: string }> {
  const r = validatePrefab(prefab);
  if (!r.ok) throw new ProjectError('The prefab could not be saved because it is not valid.', r.problems.map((p) => `${p.path}: ${p.message}`));
  const value: PrefabFile = r.value;
  let target = rel;
  if (!target) {
    const stem = fileStem(value.name) || 'prefab';
    let n = `${PREFABS_DIR}/${stem}${PREFAB_EXT}`;
    for (let i = 2; await exists(resolveInside(dir, n)); i++) n = `${PREFABS_DIR}/${stem}_${i}${PREFAB_EXT}`;
    target = n;
  }
  if (!target.startsWith(`${PREFABS_DIR}/`) || !target.endsWith(PREFAB_EXT)) throw new ProjectError('Prefabs are kept in the prefabs folder.');
  await writeAtomic(resolveInside(dir, target), stringify(value));
  return { path: target };
}
