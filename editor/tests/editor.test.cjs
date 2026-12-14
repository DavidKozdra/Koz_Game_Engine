const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { serve } = require('./serve.cjs');
const project = require('../../projects/ashen-vault/project.json');

const screenshots = process.env.KOZ_EDITOR_SCREENSHOTS ?? path.resolve(__dirname, '../../.cache/koz-editor-previews');
async function capture(page, name) {
  if (!screenshots) return;
  await fs.mkdir(screenshots, { recursive: true });
  await page.evaluate(async () => {
    await document.fonts.ready;
    const visible = Array.from(document.images).filter(image => {
      const rect = image.getBoundingClientRect();
      return rect.height && rect.width && rect.bottom > 0 && rect.top < innerHeight;
    });
    await Promise.all(visible.map(image => image.decode().catch(() => {})));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await page.screenshot({ path: path.join(screenshots, name + '.png'), animations: 'disabled' });
}

async function layout(page) {
  const overflow = await page.evaluate(() => {
    const selectors = ['.editor-layout', '.editor-toolbar', '.editor-center', '.library-header',
      '.library-bar', '.library-main', '.library-scroll', '.library-detail', '.hierarchy-tree',
      '.inspector-scroll', '.editor-dialog', '.editor-statusbar', '.project-hub', '.world-toolbar'];
    return [...document.querySelectorAll(selectors.join(','))]
      .filter(node => node.scrollWidth > node.clientWidth + 2).map(node => node.className);
  });
  assert.deepEqual(overflow, [], 'panels should not overflow horizontally');
}

test('edit projects in the browser', { timeout: 125000 }, async t => {
  const { url } = await serve(t);
  const browser = await chromium.launch();
  t.after(() => browser.close());

  async function open(t, data = project) {
    const page = await browser.newPage({ viewport: { width: 1200, height: 765 } });
    const errors = [];
    page.setDefaultTimeout(5500);
    page.on('pageerror', error => { console.error(error); errors.push(error.message); });
    t.after(async () => {
      if (!t.passed) await capture(page, 'failure-' + t.name.split(' ')[0]);
      await page.close();
      assert.deepEqual(errors, []);
    });
    // Seed an isolated copy. No test ever writes to the user's project files.
    await page.addInitScript(p => {
      if (localStorage.getItem('koz-editor:browser-projects:content:sample')) return;
      localStorage.setItem('koz-editor:browser-projects:index', JSON.stringify([{ id: 'sample', name: p.meta.name }]));
      localStorage.setItem('koz-editor:browser-projects:content:sample', JSON.stringify(p));
    }, data);
    await page.goto(url);
    const button = (name, root = page) => root.getByRole('button', { name, exact: typeof name === 'string' });
    const click = name => button(name).click();
    await button('Open ' + data.meta.name).waitFor();
    if (t.name.startsWith('World')) {
      await layout(page);
      await capture(page, 'hub');
      assert((await page.getByRole('button', { name: 'Create new project' }).boundingBox()).y < 710);
      const search = page.getByPlaceholder('Search projects');
      await search.fill('no results');
      await page.getByText('No matching projects').waitFor();
      await search.press('Escape');
      assert.equal(await search.inputValue(), '');
    }
    await click('Open ' + data.meta.name);
    await page.locator('.editor-toolbar').waitFor();
    const save = async () => {
      await click('Save project');
      return page.evaluate(() => JSON.parse(localStorage.getItem('koz-editor:browser-projects:content:sample')));
    };
    return { page, button, click, save };
  }

  await t.test('World switcher, viewport, console and object inspector', async t => {
    const animations = [{ id: 'existing', name: 'Existing animation', duration: 1, tracks: [] }];
    const { page, click, button, save } = await open(t, { ...project, animations });
    assert.equal(await page.getByText(/Timeline|New Clip|Animation Clips/).count(), 0);
    await layout(page);
    await capture(page, 'world');
    const viewport = page.locator('.editor-viewport');
    const initial = await viewport.boundingBox();
    await click(/^Console/);
    assert((await viewport.boundingBox()).height < initial.height);
    await click(/^Console/);
    assert.equal((await viewport.boundingBox()).height, initial.height);
    await click('Switch scene');
    await page.getByPlaceholder('Find a scene').fill('descent');
    await capture(page, 'switcher');
    await click('Descent 01');
    assert.equal(await button('Switch scene').textContent(), 'Descent 01');
    await click('Switch scene');
    await click('Surface Sanctuary');
    await click('Lantern Bearer Preview');
    await layout(page);
    await capture(page, 'object');
    await click('Select Sprite Image');
    const dialog = page.getByRole('dialog');
    await capture(page, 'picker');
    await page.getByPlaceholder('Search images and frames').fill('cinder');
    await click('Select image Cinder Guard');
    await click('Use image');
    assert.match(await button('Select Sprite Image').innerText(), /Cinder Guard/);
    await click('Select Sprite Frames');
    await page.getByPlaceholder('Search images and frames').fill('lantern');
    await click('Add all (3)');
    await click('Remove frame 2 Lantern Bearer - Thread');
    await click('Select image Lantern Bearer - Iron');
    await capture(page, 'frames');
    await click('Use frames');
    await click('Select Sprite Frames');
    await click('Clear all');
    await click('Cancel');
    assert.match(await button('Select Sprite Frames').innerText(), /3 frames/);
    await click('Scene Music');
    await click('Select Audio File');
    await click('Select audio Descent Theme');
    await dialog.locator('audio').waitFor();
    await click('Use audio');
    const saved = await save();
    const objects = saved.scenes.find(s => s.id === 'scene_sanctuary').objects;
    assert.equal(objects.find(o => o.name === 'Scene Music').components.Sound.assetId, 'asset_descent_theme');
    const sprite = objects.find(o => o.name === 'Lantern Bearer Preview').components.Sprite;
    assert.equal(sprite.assetId, 'img_enemy_guard');
    assert.deepEqual(sprite.frameAssetIds, ['img_player_iron', 'img_player_ash', 'img_player_iron']);
    assert.equal(saved.activeSceneId, project.activeSceneId);
    assert.deepEqual(saved.animations, animations);
  });

  await t.test('Scene management, order, independent start scene and undo', async t => {
    const { page, click, button, save } = await open(t);
    await click('Scenes');
    const cards = page.locator('.scene-entry');
    assert.equal(await cards.count(), 4);
    assert.equal(await page.locator('.asset-browser, audio').count(), 0);
    await page.waitForFunction(() => document.querySelector('.scene-preview')?.getContext('2d').getImageData(0, 0, 1, 1).data[3]);
    await layout(page);
    await capture(page, 'scenes');
    await click('List view');
    await page.getByPlaceholder('Search scenes').fill('descent');
    assert.equal(await cards.count(), 1);
    await click('Select scene Descent 01');
    await click('Clear search');
    await click('Set Descent 01 as the start scene');
    await click('Move Descent 01 up');
    await click('Duplicate Descent 01');
    const name = page.getByLabel('Scene name', { exact: true });
    assert.equal(await name.inputValue(), 'Descent 01 Copy');
    await name.fill('Other floor');
    await name.press('Enter');
    await click('Delete Other floor');
    await click('Cancel');
    assert.equal(await cards.count(), 5);
    await click('Delete Other floor');
    await click('Delete');
    assert.equal(await cards.count(), 4);
    await click('Undo');
    assert.equal(await cards.count(), 5);
    await click('Redo');
    await click('New scene');
    const modal = page.getByRole('dialog', { name: 'New scene' });
    await modal.getByPlaceholder('New scene name').fill('Studio');
    await button('3D WebGL', modal).click();
    await click('Create scene');
    await click('Move Studio up');
    const saved = await save();
    assert.equal(saved.activeSceneId, 'scene_descent_01');
    assert.deepEqual(saved.scenes.map(s => s.name), ['Main Menu', 'Descent 01', 'Surface Sanctuary', 'Studio', 'Ending']);
    assert.equal(saved.scenes[3].renderMode, 'webgl-3d');
    assert.deepEqual(saved.scenes[3].world.elements, []);
    assert.equal(saved.scenes[3].objects.length, 1);
    await button('Select scene Studio').dragTo(button('Select scene Descent 01'));
    assert.equal((await save()).scenes[1].name, 'Studio');
    await click('Grid view');
    await button('Select scene Main Menu').dblclick();
    assert.equal(await button('Switch scene').textContent(), 'Main Menu');
    await click('Switch scene');
    await click('Manage scenes');
    await button('3D WebGL', page.getByRole('group', { name: 'Scene type' })).click();
    assert.equal(await cards.count(), 1);
    await click('Open scene');
    assert.equal(await button('Switch scene').textContent(), 'Studio');
    await page.reload();
    await click('Open ' + project.meta.name);
    await click('Switch scene');
    await page.getByPlaceholder('Find a scene').fill('studio');
    await page.keyboard.press('Enter');
    assert.equal(await button('Switch scene').textContent(), 'Studio');
  });

  await t.test('Play runs the designated start scene and returns to the chosen workspace scene', async t => {
    const { page, button, click } = await open(t);
    await click('Brush tool (B)');
    const brush = await page.getByLabel('Cell type', { exact: true }).inputValue();
    assert(project.cellTypes.some(type => type.id === brush && type.id !== 'empty'));
    await click('Scenes');
    await click('Select scene Descent 01');
    await click('Start play mode');
    await button('Enter Sanctuary').waitFor();
    await capture(page, 'play');
    for (const [width, height] of [[1200, 765], [820, 680]]) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(() => {
        const stage = document.querySelector('.play-stage').getBoundingClientRect();
        const title = document.querySelector('.play-overlay h1')?.getBoundingClientRect();
        const buttons = [...document.querySelectorAll('.play-overlay button')];
        return stage.width <= innerWidth + 1 && (!title || title.top >= stage.top - 1)
          && buttons.length && buttons.every(button => {
            const rect = button.getBoundingClientRect();
            return rect.top >= stage.top - 1 && rect.bottom <= stage.bottom + 1;
          });
      });
    }
    await click('Enter Sanctuary');
    await button('Enter Sanctuary').waitFor({ state: 'hidden' });
    await click('Stop play mode');
    assert.equal(await button('Switch scene').textContent(), 'Descent 01');
    await layout(page);
  });

  await t.test('Assets, mixed imports, slicing, selection and references', async t => {
    const { page, button, click, save } = await open(t);
    await click('Assets');
    await page.locator('.audio-waveform rect').first().waitFor();
    assert.equal(await page.locator('.asset-entry').count(), 16);
    await layout(page);
    await capture(page, 'assets');
    await click(/^Audio \d|^Audio\d/);
    await click('Select audio Hub Theme');
    await page.locator('.library-detail audio').evaluate(audio => audio.play());
    await click('List view');
    await page.getByLabel('Sort assets').selectOption('name');
    await capture(page, 'audio');
    await click('All');
    await page.getByPlaceholder('Search assets').fill('no such file');
    await click('Clear filters');
    await click('Grid view');
    await click('Select image Cinder Guard');
    await click('Slice');
    await click('Choose source sheet');
    const sources = page.getByRole('dialog', { name: 'Choose source sheet' });
    await button('Select image Glass Acolyte', sources).click();
    await button('Use image', sources).click();
    assert.match(await button('Choose source sheet').textContent(), /Glass Acolyte/);
    const preview = page.getByRole('img', { name: 'Glass Acolyte' });
    const bounds = await preview.boundingBox();
    assert(Math.abs(bounds.width - bounds.height) < 1, 'guides should fit the square image exactly');
    const columns = page.getByLabel('Sheet columns');
    await columns.fill('2');
    const guide = button('Column guide 1');
    await guide.hover({ position: { x: 8, y: 15 } });
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width * .625, bounds.y + 15);
    await page.mouse.up();
    assert(Math.abs((await guide.boundingBox()).x + 8 - bounds.x - bounds.width * .625) < 1);
    await columns.fill('4');
    await capture(page, 'slicer');
    await click('Create Frames');
    await page.getByText(/Created \d+ frame/).waitFor();
    await page.keyboard.press('Escape');
    await page.locator('.asset-entry .frame').first().waitFor();
    assert.equal(await page.locator('.asset-entry .frame').count(), 16);
    await click('Show source sheet');
    await click('Delete image Glass Acolyte');
    await page.getByText(/Sliced frames will keep/).waitFor();
    await click('Delete');
    const frames = (await save()).assets.filter(asset => asset.frameRect);
    assert.equal(frames.length, 16);
    assert(frames.every(frame => !frame.sourceAssetId && frame.previewUrl === project.assets[4].previewUrl));
    await click('Undo');
    await button('Select image Glass Acolyte').waitFor();
    await click('Cells & layers');
    await page.getByRole('button', { name: /^Select image for/ }).first().click();
    assert.equal(await page.locator('dialog[open]').count(), 2);
    await page.keyboard.press('Escape');
    await page.getByRole('dialog', { name: 'Cells & layers' }).waitFor();
    await page.keyboard.press('Escape');
    await page.locator('dialog[open]').waitFor({ state: 'detached' });
    const asFile = (item, name, mimeType) => ({
      name, mimeType, buffer: Buffer.from(item.previewUrl.split(',')[1], 'base64'),
    });
    await page.getByLabel('Import image and audio files').setInputFiles([
      asFile(project.assets[0], 'new-art.svg', 'image/svg+xml'),
      asFile(project.assets[9], 'new-sound.wav', 'audio/wav'),
    ]);
    await button('Select image new-art').waitFor();
    await button('Select audio new-sound').waitFor();
    assert.equal((await save()).assets.length, 34);
    await click('Select audio new-sound');
    await click('Delete audio new-sound');
    await click('Delete');
    assert.equal(await button('Select audio new-sound').count(), 0);
    await click('Select image new-art');
    await click('Add to scene');
    await button('new-art').waitFor();
    await click('Assets');
    assert.equal(await page.getByLabel('Sort assets').inputValue(), 'name');
    await click('Select image Cinder Guard');
    await page.locator('.detail-link').first().click();
    assert.equal(await button('Switch scene').textContent(), 'Descent 01');
    assert.equal(await page.locator('.object-link[aria-pressed=true]').count(), 1);
  });

  await t.test('Prefab creation, source linking, variant naming and deletion', async t => {
    const { page, click, button, save } = await open(t);
    await click('Lantern Bearer Preview');
    await click('Assets');
    await click('Save selected as prefab');
    const name = 'Lantern Bearer Preview Prefab';
    assert.equal(await button('Select prefab ' + name).getAttribute('aria-pressed'), 'true');
    await click('Undo');
    assert.equal(await button('Select prefab ' + name).count(), 0);
    await click('Redo');
    await click('Select prefab ' + name);
    await click('Edit source');
    await page.getByText('SOURCE', { exact: true }).waitFor();
    await layout(page);
    await page.keyboard.press('Control+d');
    assert.equal(await page.locator('.object-link').count(), 12);
    await layout(page);
    await click('Save Variant');
    await page.getByLabel('Variant name').fill('Daylight');
    await click('Save variant');
    await click('Assets');
    await click('Select prefab ' + name);
    await click('Rename variant');
    await page.getByLabel('Variant name').fill('Midday');
    await button('Rename variant', page.getByRole('dialog')).click();
    const saved = await save();
    const prefab = saved.prefabs.find(p => p.name === name);
    const scene = saved.scenes.find(s => s.id === 'scene_sanctuary');
    assert.equal(scene.objects.find(o => o.id === prefab.sourceObjectId).prefabId, prefab.id);
    assert.equal(prefab.variants[0].name, 'Midday');
    assert(scene.objects.some(obj => obj.variantId === prefab.variants[0].id));
    await click('World');
    await click('Open add object picker');
    await click('Prefabs');
    await capture(page, 'templates');
    await click('Add ' + name);
    assert.equal(await page.locator('.object-link').count(), 13);
    await page.reload();
    await click('Open ' + project.meta.name);
    await click('Assets');
    await click('Select prefab ' + name);
    await page.getByText('Midday', { exact: true }).waitFor();
    await click('Delete variant');
    await click('Delete');
    const after = await save();
    assert.deepEqual(after.prefabs.find(p => p.name === name).variants, []);
    assert(!after.scenes.some(s => s.objects.some(o => o.variantId === prefab.variants[0].id)));
  });

  await t.test('Layouts keep navigation and actions reachable', async t => {
    const { page, click } = await open(t);
    for (const [width, height] of [[1440, 900], [1024, 720], [820, 680], [600, 790], [390, 844]]) {
      await page.setViewportSize({ width, height });
      for (const tab of ['World', 'Scenes', 'Assets']) {
        await click(tab);
        await layout(page);
        if (width !== 1024) await capture(page, tab.toLowerCase() + '-' + width);
      }
    }
  });

  await t.test('Prefab source and empty asset library', async t => {
    const { page, click, button, save } = await open(t, require('../../projects/template-2d-adventure-platformer/project.json'));
    await click('Switch scene');
    await click('Meadow Hop');
    await click('Goal Portal');
    const targetScene = 'Select scene for nextSceneId';
    await click(targetScene);
    const options = await page.locator('.scene-switcher .popover-panel').boundingBox();
    assert(options.x >= 0 && options.y >= 0 && options.x + options.width <= 1200 && options.y + options.height <= 765);
    await capture(page, 'portal');
    await click('Sky Relay');
    assert.equal(await button(targetScene).textContent(), 'Sky Relay');
    const updated = await save();
    const portal = updated.scenes.find(scene => scene.name === 'Meadow Hop').objects.find(o => o.name === 'Goal Portal');
    assert.equal(portal.components.ScriptBindings[0].properties.nextSceneId, 'scene_level_4');
    assert.equal(updated.activeSceneId, 'scene_menu');
    await click('Assets');
    await click(/^Prefabs/);
    assert.equal(await page.locator('.asset-entry').count(), 2);
    await capture(page, 'prefabs');
    await click('Edit source');
    await page.locator('.object-link[aria-pressed=true]').waitFor();
    await click('Project menu');
    await click('Project hub');
    await page.getByRole('button', { name: /2D Clicker/ }).click();
    await click('Create new project');
    await click('Assets');
    await page.getByText('Drop images or audio here').waitFor();
    await capture(page, 'empty');
    await click('Link image');
    const dialog = page.getByRole('dialog');
    await dialog.getByPlaceholder('Image name').fill('Test image');
    await dialog.getByLabel('Image URL or path').fill(project.assets[0].previewUrl);
    await click('Add image');
    await page.getByRole('button', { name: 'Select image Test image' }).waitFor();
  });
});
