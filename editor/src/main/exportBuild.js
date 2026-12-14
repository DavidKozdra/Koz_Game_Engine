const fs = require('node:fs');
const disk = process.versions.electron ? require('original-fs') : fs;
const path = require('node:path');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const { spawn } = require('node:child_process');
const { fileURLToPath } = require('node:url');
const { createDesktopExportApp, resolveElectronVersion } = require('./exportDesktopApp');

const mediaTypes = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.avif': 'image/avif',
  '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4',
  '.flac': 'audio/flac', '.aac': 'audio/aac', '.opus': 'audio/ogg', '.webm': 'audio/webm',
};

async function readProjectAsset(projectPath, src) {
  const root = await fs.promises.realpath(path.dirname(projectPath));
  const filename = /^file:/i.test(src) ? fileURLToPath(src) : src;
  const absolute = await fs.promises.realpath(path.resolve(root, filename));
  const relative = path.relative(root, absolute);
  if (path.isAbsolute(relative) || relative === '..' || relative.startsWith('..' + path.sep)) {
    throw new Error('Assets must be inside the project folder.');
  }
  const mime = mediaTypes[path.extname(absolute).toLowerCase()];
  if (!mime) throw new Error('Unsupported media type.');
  return `data:${mime};base64,${await fs.promises.readFile(absolute, 'base64')}`;
}

function runBuilder(appDir, builder, platform, format, progress) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [builder, platform, format], {
      cwd: appDir,
      // The builder must read and write app.asar as a regular file.
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', ELECTRON_NO_ASAR: '1' },
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    const onData = (chunk) => {
      output = (output + chunk).slice(-4096);
      if (chunk.trim()) progress(chunk.trim());
    };
    child.stdout.setEncoding('utf8').on('data', onData);
    child.stderr.setEncoding('utf8').on('data', onData);
    child.once('error', reject);
    child.once('close', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(output.trim() || `Desktop builder exited with ${signal || code}`));
    });
  });
}

async function packageDesktop(payload, target, destination, packaged, progress) {
  const { platform, format, extension } = target;
  const editorRoot = path.resolve(__dirname, '../..');
  const builder = packaged
    ? path.join(process.resourcesPath, 'app.asar.unpacked', 'src', 'main', 'desktopBuilder.js')
    : path.join(__dirname, 'desktopBuilder.js');
  const version = process.versions.electron || resolveElectronVersion(editorRoot);
  if (!version || !fs.existsSync(builder)) throw new Error('Desktop build tools are missing. Reinstall the editor.');
  const appDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'koz-desktop-'));
  try {
    progress(`Preparing Electron ${version} for ${platform} (${format})…`);
    const localDist = path.join(editorRoot, 'node_modules', 'electron', 'dist');
    // Reusing a host binary for a different OS produces an invalid package.
    const useLocalDist = !packaged && platform === target.host && fs.existsSync(path.join(localDist, 'version'));
    await createDesktopExportApp(appDir, payload, {
      electronVersion: version,
      electronDist: useLocalDist ? localDist : undefined,
      iconSourcePath: path.join(editorRoot, 'build', 'icon.png'),
    });
    await runBuilder(appDir, builder, platform, format, progress);
    const output = path.join(appDir, 'dist');
    const files = await fs.promises.readdir(output, { withFileTypes: true });
    const artifact = files.find((file) => file.isFile() && file.name.endsWith('.' + extension));
    if (!artifact) throw new Error(`The builder did not create a .${extension} file.`);
    await fs.promises.copyFile(path.join(output, artifact.name), destination, fs.constants.COPYFILE_EXCL);
    if (format === 'AppImage') await fs.promises.chmod(destination, 0o755);
  } finally {
    // Electron 28's recursive async rm still traverses app.asar as a folder,
    // even on original-fs. The native synchronous implementation removes it.
    try {
      disk.rmSync(appDir, { recursive: true, force: true, maxRetries: 2 });
    } catch (error) {
      progress(`Could not remove temporary files: ${error.message}`);
    }
  }
}

async function exportBuild(payload, { downloads, showSaveDialog, packaged = false, progress = () => {} }) {
  const { desktopTarget, hostPlatform, safeExportName, exportFileName, webTarget } = await import('../shared/exportFormats.mjs');
  const { target, options = {} } = payload;
  const isDesktop = target === 'electron-exe';
  const host = hostPlatform(process.platform);
  const format = isDesktop ? desktopTarget(options, host) : webTarget(target, options);
  const { extension } = format;
  const fileName = safeExportName(payload.fileName);
  if (isDesktop) {
    if (typeof payload.html !== 'string' || !payload.html.trim()) throw new Error('Missing desktop game HTML.');
  } else if (!(payload.bytes instanceof Uint8Array) || !payload.bytes.length) {
    throw new Error('The web export is empty.');
  }

  const save = await showSaveDialog({
    title: 'Export Build',
    defaultPath: path.join(downloads, exportFileName(fileName, extension)),
    filters: [{ name: extension.toUpperCase(), extensions: [extension.split('.').pop()] }],
  });
  if (save.canceled || !save.filePath) return { ok: false, canceled: true };

  // A failed build or short write must leave the last good export intact.
  const staged = path.join(path.dirname(save.filePath), `.koz-${randomUUID()}.tmp`);
  try {
    if (isDesktop) {
      await packageDesktop({ ...payload, fileName }, { ...format, host }, staged, packaged, progress);
    } else {
      await fs.promises.writeFile(staged, payload.bytes, { flag: 'wx' });
    }
    const { size } = await fs.promises.stat(staged);
    if (!size) throw new Error('The export produced an empty file.');
    await fs.promises.rename(staged, save.filePath);
    progress(`Created ${path.basename(save.filePath)}`);
    return { ok: true, path: save.filePath };
  } finally {
    await fs.promises.rm(staged, { force: true });
  }
}

module.exports = { exportBuild, readProjectAsset };
