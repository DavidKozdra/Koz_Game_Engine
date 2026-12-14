import React, { useState } from 'react';
import { resolveImageAssetRenderInfo } from '../lib/imageAssets.js';
import Icon from './Icon.jsx';

export default function ImageAssetPreview({ asset, assetById, onSize }) {
  const [size, setSize] = useState(null);
  const [failed, setFailed] = useState(null);
  const { src, frameRect: frame, sourceAsset } = resolveImageAssetRenderInfo(assetById, asset) || {};
  if (!src || src === failed) return <span className="missing-preview"><Icon name="image" />Unavailable</span>;
  const width = sourceAsset?.width || size?.width;
  const height = sourceAsset?.height || size?.height;

  // Fit the frame, not the whole sheet, and clip adjacent cells even if the
  // thumbnail has a very different aspect ratio from the frame.
  if (frame && width && height) {
    return (
      <svg className="image-preview" viewBox={`0 0 ${frame.w} ${frame.h}`} aria-hidden="true">
        <svg width={frame.w} height={frame.h} overflow="hidden">
          <image href={src} x={-frame.x} y={-frame.y} width={width} height={height} onError={() => setFailed(src)} />
        </svg>
      </svg>
    );
  }
  return (
    <img className="image-preview" loading="lazy" src={src} alt="" draggable={false}
      onError={() => setFailed(src)}
      onLoad={event => {
        const { naturalWidth: w, naturalHeight: h } = event.currentTarget;
        if (frame) setSize({ width: w, height: h });
        onSize?.(`${frame?.w || w} × ${frame?.h || h}`);
      }} />
  );
}
