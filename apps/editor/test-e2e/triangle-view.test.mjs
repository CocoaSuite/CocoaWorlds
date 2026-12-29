import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import { drawBrush, launch, newProject, quit, setDraft, shot, tempDirs, until } from './helpers.mjs';

test('triangle display modes work independently of camera views and restore the shaded editor', async () => {
  const { tmp, userData, projectsDir } = await tempDirs();
  const { app, page } = await launch(userData, projectsDir);
  try {
    await newProject(page, 'Triangles');
    await page.keyboard.press('2');
    await page.keyboard.press('b');
    await drawBrush(page);
    await setDraft(page, [128, 128, 128], [-64, 0, -64]);
    await page.getByRole('group', { name: 'Brush tool' }).getByRole('button', { name: 'Create' }).click();
    await page.keyboard.press('v');
    await page.keyboard.press('1');
    const display = page.getByTestId('viewport-display');
    assert.equal(await display.inputValue(), 'shaded');
    await until(() => page.evaluate(() => !!window.__cwViewport.world.group.getObjectByName('world-solids')), true);
    await page.evaluate(() => {
      window.__cwTestMaterial = window.__cwViewport.world.group.getObjectByName('world-solids').material;
    });
    await page.waitForTimeout(250);
    const shadedLines = await page.evaluate(() => window.__cwViewport.renderer.info.render.lines);
    for (const mode of ['wireframe', 'xray', 'shaded']) {
      await display.selectOption(mode);
      await until(() => page.evaluate(() => window.__cwViewport.surfaceView), mode);
      await page.waitForTimeout(250);
      if (mode !== 'shaded') await until(() => page.evaluate((n) => window.__cwViewport.renderer.info.render.lines > n, shadedLines), true);
      assert.equal(await page.evaluate(() => window.__cwViewport.world.group.getObjectByName('world-solids').material === window.__cwTestMaterial), true);
      assert.equal(await display.inputValue(), mode);
      await shot(page, 'triangle-' + mode);
    }
    await display.selectOption('xray');
    await page.getByRole('radio', { name: 'Top', exact: true }).click();
    assert.equal(await display.inputValue(), 'xray');
    await display.selectOption('shaded');
    assert.equal(await page.getByRole('button', { name: /^Lighting (Game|Preview)/ }).isEnabled(), true);
  } finally {
    await quit(app);
    await fs.rm(tmp, { recursive: true, force: true });
  }
});
