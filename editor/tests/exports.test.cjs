const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');
const { unzipSync, gunzipSync } = require('fflate');

async function serve(t) {
  const root = path.resolve(__dirname, '../src/renderer/dist');
  const files = new Map();
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const name = url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname;
    const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
    try {
      const bytes = files.get(name) || await fs.readFile(path.join(root, name));
      res.writeHead(200, { 'Content-Type': mime[path.extname(name)] || 'application/octet-stream' });
      res.end(bytes);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  return { url: `http://127.0.0.1:${server.address().port}/`, files };
}

async function download(page, target, configure) {
  await page.getByRole('button', { name: 'Export project' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export Project' });
  await dialog.getByLabel('Target').selectOption(target);
  if (configure) await configure(dialog);
  const result = Promise.race([
    page.waitForEvent('download'),
    dialog.getByRole('alert').waitFor().then(async () => {
      throw new Error(await dialog.getByRole('alert').textContent());
    }),
  ]);
  await dialog.getByRole('button', { name: 'Export', exact: true }).click();
  const file = await result;
  const bytes = await fs.readFile(await file.path());
  return { name: file.suggestedFilename(), bytes };
}

async function checkGame(page, url, scene) {
  await page.goto(url);
  await page.waitForFunction(() => window.sceneManager?.activeSceneId === 'scene_menu');
  const start = page.locator('#ui-root button').first();
  await start.click();
  await page.waitForFunction((id) => window.sceneManager.activeSceneId === id, scene);
  await page.waitForFunction(() => document.querySelector('canvas[data-koz-play-active="true"]')?.clientWidth > 0);
}

test('production editor exports runnable games and offline PWA downloads', { timeout: 150000 }, async (t) => {
  const { url, files } = await serve(t);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'koz-web-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1600, height: 960 } });
  context.setDefaultTimeout(15000);
  const errors = [];
  context.on('page', (page) => {
    page.on('pageerror', (error) => { console.error(error); errors.push(error.message); });
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('favicon.ico')) {
        console.error(msg.text().slice(0, 300));
        errors.push(msg.text().slice(0, 300));
      }
    });
  });
  const editor = await context.newPage();
  const game = await context.newPage();

  async function createProject(label) {
    await editor.goto(url);
    await editor.getByPlaceholder('Project name').fill('Café & Cosmos');
    await editor.getByRole('button', { name: new RegExp(label) }).click();
    await editor.getByLabel('Create new project').click();
  }

  await createProject('2D Clicker');
  const single = await download(editor, 'single-html');
  assert.equal(single.name, 'Café & Cosmos.html');
  const file = path.join(dir, single.name);
  await fs.writeFile(file, single.bytes);
  await checkGame(game, pathToFileURL(file).href, 'scene_click_arena');
  assert.equal(await game.title(), 'Café & Cosmos');

  const archive = await download(editor, 'html-zip', dialog => dialog.getByLabel('Minify').uncheck());
  assert.equal(archive.name, 'Café & Cosmos.zip');
  const zip = unzipSync(archive.bytes);
  assert.deepEqual(Object.keys(zip).sort(), ['index.html', 'project.json']);
  assert.equal(JSON.parse(Buffer.from(zip['project.json'])).meta.name, 'Café & Cosmos');
  files.set('/zip/index.html', zip['index.html']);
  await checkGame(game, url + 'zip/', 'scene_click_arena');

  for (const gzip of [true, false]) {
    const archive = await download(editor, 'tarball', dialog => dialog.getByLabel('gzip').setChecked(gzip));
    assert.equal(archive.name, 'Café & Cosmos.tar' + (gzip ? '.gz' : ''));
    const tar = Buffer.from(gzip ? gunzipSync(archive.bytes) : archive.bytes);
    assert.equal(tar.subarray(0, 10).toString(), 'index.html');
    const length = parseInt(tar.subarray(124, 135).toString(), 8);
    assert.match(tar.subarray(512, 512 + length).toString(), /^<!doctype html>/);
    const next = 512 + Math.ceil(length / 512) * 512;
    assert.equal(tar.subarray(next, next + 12).toString(), 'project.json');
  }

  const online = unzipSync((await download(editor, 'pwa', dialog => dialog.getByLabel('Offline cache').uncheck())).bytes);
  assert(!online['sw.js']);
  assert(!Buffer.from(online['index.html']).toString().includes('serviceWorker.register'));
  const app = unzipSync((await download(editor, 'pwa', dialog => dialog.getByLabel('Offline cache').check())).bytes);
  for (const [name, bytes] of Object.entries(app)) files.set('/apps/demo/' + name, bytes);
  for (const size of [192, 512]) {
    const icon = Buffer.from(app[`icon-${size}.png`]);
    assert.equal(icon.readUInt32BE(16), size);
    assert.equal(icon.readUInt32BE(20), size);
  }
  assert.equal(JSON.parse(Buffer.from(app['manifest.json'])).start_url, './index.html');
  await checkGame(game, url + 'apps/demo/', 'scene_click_arena');
  await game.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await game.reload();
  await game.waitForFunction(() => window.sceneManager?.activeSceneId === 'scene_menu');
  await game.locator('#ui-root button').first().click();
  await game.waitForFunction(() => window.sceneManager.activeSceneId === 'scene_click_arena');
  await context.setOffline(false);

  for (const [template, scene] of [
    ['2D Platformer', 'scene_level_one'],
    ['Adventure Platformer', 'scene_level_1'],
    ['3D FPS Template', 'scene_fps_lab'],
  ]) {
    await createProject(template);
    const build = await download(editor, 'single-html');
    files.set('/play/index.html', build.bytes);
    await checkGame(game, url + 'play/', scene);
    if (scene === 'scene_fps_lab') {
      await game.waitForFunction(() => document.getElementById('game-3d').dataset.kozPlayActive === 'true');
    }
  }
  assert.deepEqual(errors, []);
});
