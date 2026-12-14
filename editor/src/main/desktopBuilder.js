// Runs as a separate Node process using the editor's Electron executable.
// Its cwd is the generated game, never the installed editor or its ASAR.
const { build, Platform } = require('app-builder-lib');

const [platform, format] = process.argv.slice(2);
build({
  projectDir: process.cwd(),
  targets: Platform.fromString(platform).createTarget(format),
  publish: 'never',
}).catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
