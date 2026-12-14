import { gzipSync, strToU8, zipSync } from 'fflate';
import { webTarget } from '../../shared/exportFormats.mjs';

// The web tarball contains only fixed, short ASCII paths and regular files.
// POSIX ustar uses 512-byte records followed by two empty end records.
function tar(files) {
  const entries = Object.entries(files);
  const padded = (length) => Math.ceil(length / 512) * 512;
  const size = entries.reduce((sum, [, bytes]) => sum + 512 + padded(bytes.length), 1024);
  const archive = new Uint8Array(size);
  const octal = (n, digits) => strToU8(n.toString(8).padStart(digits, '0'));
  let offset = 0;
  for (const [name, bytes] of entries) {
    const header = archive.subarray(offset, offset + 512);
    header.set(strToU8(name));
    header.set(octal(0o644, 7), 100);
    header.set(octal(0, 7), 108);
    header.set(octal(0, 7), 116);
    header.set(octal(bytes.length, 11), 124);
    header.set(octal(Math.floor(Date.now() / 1000), 11), 136);
    header.fill(32, 148, 156);
    header[156] = 48;
    header.set(strToU8('ustar\0' + '00'), 257);
    const checksum = header.reduce((a, b) => a + b, 0);
    header.set(octal(checksum, 6), 148);
    header[154] = 0;
    archive.set(bytes, offset + 512);
    offset += 512 + padded(bytes.length);
  }
  return archive;
}

async function renderIcons() {
  const logo = new Image();
  logo.src = './koz_engine_logo.png';
  await logo.decode();
  const canvas = document.createElement('canvas');
  const icons = {};
  for (const size of [192, 512]) {
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(0, 0, size, size);
    const height = Math.round(size * logo.naturalHeight / logo.naturalWidth);
    ctx.drawImage(logo, 0, Math.round((size - height) / 2), size, height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Could not render the app icon.');
    icons[`icon-${size}.png`] = new Uint8Array(await blob.arrayBuffer());
  }
  return icons;
}

function offlineWorker(paths) {
  // New builds can replace cached data without touching other games on this origin.
  const revision = crypto.getRandomValues(new Uint32Array(4)).join('-');
  return `const prefix = 'koz:' + self.registration.scope + '|';
const cacheName = prefix + '${revision}';
const urls = ${JSON.stringify(paths)}.map(path => new URL(path, self.registration.scope).href);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName)
    .then(cache => cache.addAll(urls.map(url => new Request(url, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName)
      .map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  url.hash = '';
  const path = url.href === self.registration.scope ? urls[0] : url.href;
  if (!urls.includes(path)) return;
  event.respondWith(caches.open(cacheName)
    .then(cache => cache.match(path))
    .then(response => response || fetch(event.request)));
});
`;
}

export async function buildWebPackage({ target, html, projectJson, fileName, options = {} }) {
  const { extension, mime } = webTarget(target, options);
  if (!html || !html.trim()) throw new Error('The exported HTML is empty.');
  const index = strToU8(html);
  if (target === 'single-html') return { bytes: index, extension, mime };
  const files = { 'index.html': index, 'project.json': strToU8(projectJson) };
  if (target === 'tarball') {
    const bytes = tar(files);
    return { bytes: options.tarGzip ? gzipSync(bytes) : bytes, extension, mime };
  }
  if (target === 'pwa') {
    const icons = await renderIcons();
    const manifest = {
      name: fileName,
      short_name: Array.from(fileName).slice(0, 12).join(''),
      start_url: './index.html',
      scope: './',
      display: 'standalone',
      background_color: '#0b1220',
      theme_color: '#0b1220',
      icons: [192, 512].map(size => ({
        src: `./icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png',
      })),
    };
    files['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2));
    Object.assign(files, icons);
    if (options.pwaOfflineCache !== false) {
      files['sw.js'] = strToU8(offlineWorker(['index.html', 'manifest.json', ...Object.keys(icons)]));
    }
  }
  return { bytes: zipSync(files), extension, mime };
}

export function downloadWebPackage({ bytes, mime }, fileName) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    // Some browsers start reading a download on a later task.
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}
