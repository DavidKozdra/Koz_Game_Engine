import { hasValidFrameRect, isImageAsset } from './imageAssets.js';

const AUDIO_PATTERN = /\.(mp3|ogg|wav|m4a|flac|aac|opus|webm)(?:[?#].*)?$/i;

export const assetName = item => item.name || item.id;
export const assetUrl = item => item.previewUrl || item.url || item.src || item.path;
export const matchesAsset = (item, query) => [assetName(item), item.id].some(text =>
  String(text || '').toLowerCase().includes(query.trim().toLowerCase()));

export function isAudioAsset(item) {
  return item?.kind === 'audio' || item?.mime?.startsWith('audio/')
    || /^data:audio\//i.test(assetUrl(item)) || AUDIO_PATTERN.test(assetUrl(item));
}

export function assetType(item) {
  if (item.kind === 'prefab') return 'prefab';
  if (item.sourceAssetId || hasValidFrameRect(item)) return 'frame';
  if (isAudioAsset(item)) return 'audio';
  if (isImageAsset(item)) return 'image';
  return 'file';
}

// A frame's crop remains usable without the library entry for its source
// sheet. Older projects sometimes store the image only on the sheet.
export function withoutAsset(assets, removed) {
  return assets.filter(asset => asset.id !== removed.id).map(asset => {
    if (asset.sourceAssetId !== removed.id) return asset;
    const frame = { ...asset, previewUrl: assetUrl(removed) || assetUrl(asset) };
    delete frame.sourceAssetId;
    return frame;
  });
}

export function assetFormat(item) {
  const type = assetType(item);
  if (type === 'prefab') return 'Prefab';
  if (type === 'frame') return 'Frame';
  const url = assetUrl(item) || '';
  const mime = item.mime || /^data:([^;,]+)/i.exec(url)?.[1];
  const format = mime?.split('/')[1] || /\.([a-z0-9]{2,5})(?:[?#].*)?$/i.exec(url)?.[1];
  if (!format) return type === 'audio' ? 'Audio' : type === 'image' ? 'Image' : 'File';
  return ({ 'svg+xml': 'SVG', mpeg: 'MP3', 'x-wav': 'WAV' })[format] || format.toUpperCase();
}

export function mediaDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  if (seconds < 1) return `${Math.round(seconds * 1000)} ms`;
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

export function readAudioFiles(files) {
  const timestamp = Date.now().toString(36);
  return Promise.all(Array.from(files)
    .filter(file => file.type.startsWith('audio/') || AUDIO_PATTERN.test(file.name))
    .map((file, index) => new Promise(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve({
        id: `aud_${timestamp}_${index + 1}`,
        name: file.name.replace(/\.[^.]+$/, ''),
        kind: 'audio',
        mime: file.type || `audio/${file.name.split('.').pop()}`,
        url: reader.result,
      });
      reader.onerror = reader.onabort = () => resolve(null);
      reader.readAsDataURL(file);
    }))).then(items => items.filter(Boolean));
}

export function objectUsesAsset(object, asset) {
  const { Sprite, ParticleEmitter, Sound } = object.components || {};
  if (asset.kind === 'prefab') return object.prefabId === asset.id;
  return Sprite?.assetId === asset.id || Sprite?.frameAssetIds?.includes(asset.id)
    || ParticleEmitter?.image === asset.id || Sound?.assetId === asset.id;
}

// A gallery can contain hundreds of sounds. Read small, embedded PCM waves
// without creating an audio device or decoder for each visible thumbnail.
// Other formats keep their audio icon and can still play in the inspector.
export function sampleWave(asset) {
  const src = assetUrl(asset);
  if (!src || src.length > 8e6 || !/^data:audio\/(?:x-)?wav(?:e)?;base64,/i.test(src)) return null;
  let bytes;
  try {
    bytes = atob(src.slice(src.indexOf(',') + 1));
  } catch {
    return null;
  }
  if (bytes.slice(0, 4) !== 'RIFF' || bytes.slice(8, 12) !== 'WAVE') return null;
  const uint16 = i => bytes.charCodeAt(i) | (bytes.charCodeAt(i + 1) << 8);
  const uint32 = i => uint16(i) + uint16(i + 2) * 65536;
  let rate, stride, bits;
  for (let pos = 12; pos + 8 <= bytes.length;) {
    const chunk = bytes.slice(pos, pos + 4);
    const length = uint32(pos + 4);
    pos += 8;
    if (pos + length > bytes.length) return null;
    if (chunk === 'fmt ') {
      if (length < 16 || uint16(pos) !== 1) return null;
      rate = uint32(pos + 4);
      stride = uint16(pos + 12);
      bits = uint16(pos + 14);
    }
    if (chunk === 'data') {
      if (!rate || !stride || ![8, 16, 24, 32].includes(bits) || stride < bits / 8 || length < stride) return null;
      const peaks = Array(52).fill(0);
      const frames = Math.floor(length / stride);
      for (let i = 0; i < frames; i++) {
        // The most significant byte is sufficient at thumbnail scale.
        const high = bytes.charCodeAt(pos + i * stride + bits / 8 - 1);
        const magnitude = Math.abs(bits === 8 ? high - 128 : (high << 24) >> 24);
        const bin = Math.floor(i * peaks.length / frames);
        peaks[bin] = Math.max(peaks[bin], magnitude);
      }
      const max = Math.max(1, ...peaks);
      return { duration: frames / rate, bars: peaks.map(peak => Math.max(1, 24 * peak / max)) };
    }
    pos += length + (length % 2);
  }
  return null;
}
