const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { _electron: electron } = require('playwright-core');
const { unzipSync } = require('fflate');

const editorRoot = path.resolve(__dirname, '..');
const packaged = process.env.KOZ_EDITOR_EXECUTABLE;

test('Electron saves web packages and builds a standalone desktop game', { timeout: 900000 }, async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'koz-native-'));
  const apps = [];
  t.after(async () => {
    for (const app of apps.reverse()) await app.close();
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 3 });
  });
  const env = { ...process.env, HOME: dir, XDG_CACHE_HOME: process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache') };
  const errors = [];
  const editor = await electron.launch({
    executablePath: packaged || require('electron'),
    cwd: editorRoot,
    args: [...(packaged ? [] : ['.']), '--user-data-dir=' + path.join(dir, 'editor')],
    env,
  });
  apps.push(editor);
  const page = await editor.firstWindow();
  page.on('crash', () => {
    errors.push('Electron renderer crashed');
    console.error(errors.at(-1));
  });
  page.setDefaultTimeout(25000);
  page.on('pageerror', e => { console.error(e); errors.push(e.message); });
  assert.equal(await editor.evaluate(({ app }) => app.isPackaged), !!packaged);
  assert.equal(await page.evaluate(() => window.api?.platform), process.platform);
  await page.getByRole('button', { name: 'Open Ashen Vault' }).first().click();

  await t.test('Browse scenes and select assets with the native renderer', { timeout: 45000 }, async () => {
    const click = name => page.getByRole('button', { name, exact: true }).click();
    await click('Scenes');
    assert.equal(await page.locator('.scene-entry').count(), 4);
    await click('Select scene Surface Sanctuary');
    await click('Open scene');
    await click('Lantern Bearer Preview');
    await click('Select Sprite Image');
    await page.getByRole('button', { name: 'Select image Cinder Guard' }).waitFor();
    await page.keyboard.press('Escape');
    await page.locator('dialog[open]').waitFor({ state: 'detached' });
    await click('Assets');
    await page.locator('.audio-waveform rect').first().waitFor();
    await click('Select audio Hub Theme');
    await page.locator('.library-detail audio').waitFor();
  });

  await t.test('Settings keeps the native export target available', async () => {
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('searchbox', { name: 'Search settings' }).fill('electron');
    await page.getByRole('button', { name: 'Build targets' }).click();
    await page.getByRole('switch', { name: 'Electron desktop app' }).waitFor();
    const target = page.getByLabel('Default target');
    await target.selectOption('html-zip');
    await target.selectOption('electron-exe');
    await page.getByRole('button', { name: 'Export project' }).click();
    const dialog = page.getByRole('dialog', { name: 'Export Project' });
    assert.equal(await dialog.getByLabel('Target').inputValue(), 'electron-exe');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
  });

  // Only replace the OS save picker. The real preload, IPC, filesystem and
  // electron-builder all participate, including in an installed editor.
  const saveTo = filePath => editor.evaluate(({ dialog }, destination) => {
    dialog.showSaveDialog = async () => ({ canceled: !destination, filePath: destination });
  }, filePath);
  const dialog = page.getByRole('dialog', { name: 'Export Project' });
  const begin = async target => {
    t.diagnostic('Exporting ' + target);
    await page.getByRole('button', { name: 'Export project' }).click();
    await dialog.getByLabel('Target').selectOption(target);
  };
  const submit = async (name) => {
    const filePath = path.join(dir, name);
    await saveTo(filePath);
    await dialog.getByRole('button', { name: 'Export', exact: true }).click();
    await page.waitForFunction(() => !document.getElementById('export-target') || !!document.querySelector('.export-error'),
      null, { timeout: 840000 });
    assert.equal(await page.locator('.export-error').textContent({ timeout: 200 }).catch(() => null), null);
    assert((await fs.stat(filePath)).size > 0);
    return filePath;
  };

  await begin('single-html');
  await saveTo(null);
  await dialog.getByRole('button', { name: 'Export', exact: true }).click();
  await dialog.getByText(/Save canceled/).waitFor();
  const html = await submit('single.html');
  assert.match(await fs.readFile(html, 'utf8'), /<title>Ashen Vault<\/title>/);
  await begin('html-zip');
  const web = unzipSync(await fs.readFile(await submit('game.zip')));
  assert.match(Buffer.from(web['index.html']).toString(), /<title>Ashen Vault<\/title>/);
  assert.equal(JSON.parse(Buffer.from(web['project.json'])).meta.name, 'Ashen Vault');
  await begin('pwa');
  const app = unzipSync(await fs.readFile(await submit('pwa.zip')));
  assert(app['sw.js'] && app['manifest.json'] && app['icon-512.png']);
  await begin('tarball');
  await dialog.getByLabel('gzip').uncheck();
  const tar = await submit('package.tar');
  assert.equal((await fs.readFile(tar)).subarray(0, 10).toString(), 'index.html');

  await begin('electron-exe');
  await dialog.getByLabel('Platform').selectOption('auto');
  await dialog.getByLabel('Single file').check();
  const platform = process.platform;
  const expected = { linux: 'AppImage', darwin: 'zip', win32: 'portable' }[platform];
  assert.equal(await dialog.getByLabel('Format', { exact: true }).inputValue(), expected);
  const desktop = await submit('Ashen Vault.' + (platform === 'win32' ? 'exe' : expected));
  assert((await fs.stat(desktop)).size > 1000000);
  let executablePath = desktop;
  if (platform === 'linux') {
    execFileSync(desktop, ['--appimage-extract'], { cwd: dir, stdio: 'ignore' });
    executablePath = path.join(dir, 'squashfs-root/ashen-vault');
  } else if (platform === 'darwin') {
    execFileSync('ditto', ['-x', '-k', desktop, dir]);
    executablePath = path.join(dir, 'Ashen Vault.app/Contents/MacOS/Ashen Vault');
  }

  const game = await electron.launch({ executablePath, args: ['--user-data-dir=' + path.join(dir, 'player')], env });
  apps.push(game);
  const player = await game.firstWindow();
  player.on('pageerror', e => { console.error(e); errors.push(e.message); });
  await player.getByRole('button', { name: 'Enter Sanctuary' }).click();
  await player.waitForFunction(() => window.sceneManager.activeSceneId === 'scene_sanctuary');
  assert.equal(await player.title(), 'Ashen Vault');
  assert.equal(await player.evaluate(() => typeof window.api), 'undefined');
  assert.equal(await player.evaluate(() => typeof window.require), 'undefined');
  assert.deepEqual(errors, []);
});
