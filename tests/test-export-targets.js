const assert = require('assert');
const fs = require('fs');
const path = require('path');

async function main() {
  const modulePath = path.join(__dirname, '..', 'editor', 'src', 'renderer', 'lib', 'exportTargets.js');
  const moduleSource = fs.readFileSync(modulePath, 'utf8');
  const moduleUrl = `data:text/javascript;base64,${Buffer.from(moduleSource).toString('base64')}`;
  const { getDefaultExportTarget, getExportTargetOptions } = await import(moduleUrl);

  const browserOptions = getExportTargetOptions(false);
  assert.deepStrictEqual(browserOptions.map((option) => option.value), ['single-html', 'html-zip', 'pwa', 'tarball']);
  assert.strictEqual(getDefaultExportTarget('electron-exe', false), 'single-html', 'a browser cannot run the native builder');
  assert.strictEqual(getDefaultExportTarget('html-zip', false), 'html-zip', 'browser mode preserves archive targets');

  const nativeOptions = getExportTargetOptions(true);
  assert(nativeOptions.some((option) => option.value === 'electron-exe'), 'native mode keeps desktop export');
  assert(nativeOptions.some((option) => option.value === 'pwa'), 'native mode keeps archive exports');
  assert.strictEqual(getDefaultExportTarget('html-zip', true), 'html-zip', 'native mode preserves supported targets');

  const { desktopTarget, webTarget, exportFileName, hostPlatform } = await import('../editor/src/shared/exportFormats.mjs');
  for (const [os, platform, formats, single] of [
    ['linux', 'linux', ['AppImage', 'deb', 'zip'], 'AppImage'],
    ['win32', 'win', ['portable', 'nsis', 'zip'], 'portable'],
    ['darwin', 'mac', ['dmg', 'zip'], 'zip'],
  ]) {
    assert.strictEqual(hostPlatform(os), platform);
    for (const format of formats) {
      const options = { desktopPlatform: 'auto', desktopFormat: format };
      const expected = ['nsis', 'portable'].includes(format) ? 'exe' : format;
      assert.deepStrictEqual(desktopTarget(options, platform), { platform, format, extension: expected });
      assert.strictEqual(desktopTarget({ ...options, electronSingleFile: true }, platform).format, single);
    }
  }
  assert.throws(() => desktopTarget({ desktopPlatform: 'win', desktopFormat: 'deb' }, 'linux'), /Unsupported/);
  assert.throws(() => desktopTarget({ desktopPlatform: 'constructor' }, 'linux'), /Unknown/);
  assert.throws(() => webTarget('invalid'), /Unknown/);
  assert.strictEqual(exportFileName('CON', 'zip'), '_CON.zip');
  assert.strictEqual(exportFileName('../../my:game?.html', 'html'), 'mygame.html');
  assert.strictEqual(exportFileName('世界', 'tar.gz'), '世界.tar.gz');
  assert.strictEqual(exportFileName('..', 'zip'), 'game.zip');

  console.log('\nExport target tests passed!\n');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
