// A prior install may have linked the npm package without running its postinstall.
// Use Electron's own version, platform, checksum and cache handling to repair it.
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');

try {
  const installer = require.resolve('electron/install.js');
  const { ELECTRON_OVERRIDE_DIST_PATH, ELECTRON_SKIP_BINARY_DOWNLOAD } = process.env;
  if (!ELECTRON_OVERRIDE_DIST_PATH && !ELECTRON_SKIP_BINARY_DOWNLOAD) {
    execFileSync(process.execPath, [installer], { stdio: 'inherit' });
  }
  fs.accessSync(require('electron'), fs.constants.X_OK);
} catch (error) {
  const hint = process.env.ELECTRON_OVERRIDE_DIST_PATH
    ? 'Check ELECTRON_OVERRIDE_DIST_PATH and the executable in that directory.'
    : process.env.ELECTRON_SKIP_BINARY_DOWNLOAD
      ? 'Unset ELECTRON_SKIP_BINARY_DOWNLOAD or supply ELECTRON_OVERRIDE_DIST_PATH.'
      : 'Install the editor dependencies (including devDependencies), check access to Electron downloads and run npm run ensure:electron.';
  console.error(`Electron is unavailable. ${hint}\n${error.message}`);
  process.exitCode = 1;
}
