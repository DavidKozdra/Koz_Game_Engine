export const desktopFormats = {
  win: ['portable', 'nsis', 'zip'],
  linux: ['AppImage', 'deb', 'zip'],
  mac: ['dmg', 'zip'],
};

export function hostPlatform(nodePlatform) {
  if (nodePlatform === 'win32') return 'win';
  if (nodePlatform === 'darwin') return 'mac';
  return 'linux';
}

export function desktopTarget(options, host) {
  const { desktopPlatform = 'auto', desktopFormat, electronSingleFile } = options;
  const platform = desktopPlatform === 'auto' ? host : desktopPlatform;
  if (!Object.hasOwn(desktopFormats, platform)) throw new Error('Unknown desktop platform');
  const formats = desktopFormats[platform];
  const format = electronSingleFile
    ? (platform === 'mac' ? 'zip' : formats[0])
    : (desktopFormat || formats[0]);
  if (!formats.includes(format)) throw new Error(`Unsupported ${platform} format: ${format}`);
  const extension = ['nsis', 'portable'].includes(format) ? 'exe' : format;
  return { platform, format, extension };
}

export function webTarget(target, options = {}) {
  switch (target) {
    case 'single-html': return { extension: 'html', mime: 'text/html;charset=utf-8' };
    case 'tarball': return options.tarGzip
      ? { extension: 'tar.gz', mime: 'application/gzip' }
      : { extension: 'tar', mime: 'application/x-tar' };
    case 'html-zip':
    case 'pwa': return { extension: 'zip', mime: 'application/zip' };
    default: throw new Error(`Unknown export target: ${target}`);
  }
}

export function safeExportName(value) {
  const cleaned = String(value || '')
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ').trim()
    .replace(/^\.+|[. ]+$/g, '');
  // Leave room for extensions and packaging suffixes on byte-limited filesystems.
  let name = '';
  const encoder = new TextEncoder();
  for (const char of cleaned) {
    if (encoder.encode(name + char).length > 160) break;
    name += char;
  }
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name)) name = '_' + name;
  return name.replace(/[. ]+$/g, '') || 'game';
}

export function exportFileName(value, extension) {
  const name = safeExportName(value);
  return name.toLowerCase().endsWith('.' + extension.toLowerCase()) ? name : `${name}.${extension}`;
}
