import React, { memo, useEffect, useRef } from 'react';
import { normalizeCellTypeId } from '../state/projectModel.js';
import { resolveImageAssetRenderInfo } from '../lib/imageAssets.js';
import { getObjectSpriteMetrics } from '../lib/objectGeometry.js';

const CELL = 24;

// A static overview of the actual world. Opening a library must never start
// a game, run user scripts or make changes to the camera being edited.
function drawOverview(canvas, scene, project, images, assets) {
  const ctx = canvas.getContext('2d');
  const { world, objects } = scene;
  const width = Math.max(1, world.cols) * CELL;
  const height = Math.max(1, world.rows) * CELL;
  const scale = Math.min(canvas.width / width, canvas.height / height);
  const hidden = new Set([...project.layers.cells, ...project.layers.objects]
    .filter(layer => layer.visible === false).map(layer => layer.id));
  ctx.resetTransform();
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#10151d';
  ctx.fillStyle = project.meta.display?.backgroundColor || '#10151d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate((canvas.width - width * scale) / 2, (canvas.height - height * scale) / 2);
  ctx.scale(scale, scale);

  function drawImage(id, x, y, w, h) {
    const info = resolveImageAssetRenderInfo(assets, id);
    const img = info && images.get(info.src);
    if (!img?.naturalWidth) return false;
    const r = info.frameRect;
    if (r) ctx.drawImage(img, r.x, r.y, r.w, r.h, x, y, w, h);
    else ctx.drawImage(img, x, y, w, h);
    return true;
  }

  const types = new Map(project.cellTypes.map(type => [type.id, type]));
  for (let y = 0; y < world.rows; y++) {
    const row = world.grid[y] || [];
    for (let x = 0; x < row.length; x++) {
      const type = types.get(normalizeCellTypeId(row[x]));
      if (!type || type.id === 'empty' || hidden.has(type.layerId)) continue;
      if (type.imageAssetId && drawImage(type.imageAssetId, x * CELL, y * CELL, CELL, CELL)) continue;
      ctx.fillStyle = type.color || '#485466';
      ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
      ctx.fillStyle = 'rgba(255,255,255,.08)';
      ctx.fillRect(x * CELL, y * CELL, CELL, 2);
    }
  }
  ctx.beginPath();
  for (let x = 0; x <= width; x += CELL) { ctx.moveTo(x, 0); ctx.lineTo(x, height); }
  for (let y = 0; y <= height; y += CELL) { ctx.moveTo(0, y); ctx.lineTo(width, y); }
  ctx.strokeStyle = 'rgba(179,207,245,.09)';
  ctx.lineWidth = 1 / scale;
  ctx.stroke();

  ctx.translate(-(world.offsetX || 0) * CELL, -(world.offsetY || 0) * CELL);
  ctx.fillStyle = '#f59e0b';
  for (const element of world.elements || []) {
    ctx.fillRect(element.x * CELL + 2, element.y * CELL + 2, CELL - 4, CELL - 4);
  }
  const visible = objects.filter(({ components: c }) => c && !c.Camera && !c.LightingManager
    && c.Render?.visible !== false && !hidden.has(c.Render?.layerId))
    .sort((a, b) => (a.components.Render?.zIndex || 0) - (b.components.Render?.zIndex || 0));
  for (const object of visible) {
    const { Light, Sprite } = object.components;
    const { centerX, centerY, rotation, scaleX, scaleY, baseWidth: w, baseHeight: h } = getObjectSpriteMetrics(object);
    if (Light && Light.enabled !== false && Light.radius > 0) {
      ctx.save();
      ctx.translate(centerX + (Light.offsetX || 0), centerY + (Light.offsetY || 0));
      const radius = Light.radius;
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
      ctx.fillStyle = Light.color || '#ffffff';
      glow.addColorStop(0, ctx.fillStyle);
      glow.addColorStop(1, 'transparent');
      ctx.globalAlpha = Math.min(1, (Light.intensity ?? 1) * 0.68);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = glow;
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
      ctx.restore();
    }
    if (!Sprite) continue;
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(rotation * Math.PI / 180);
    ctx.scale(scaleX, scaleY);
    if (!drawImage(Sprite.frameAssetIds?.[0] || Sprite.assetId, -w / 2, -h / 2, w, h)) {
      ctx.fillStyle = Sprite.color || '#5edaaf';
      ctx.fillRect(-w / 2, -h / 2, w, h);
    }
    ctx.restore();
  }
}

function ScenePreview({ scene, project, compact = false, resolution }) {
  const canvas = useRef(null);
  // The display preview follows the logical canvas, even for portrait games.
  const scale = resolution && 720 / Math.max(resolution.width, resolution.height);
  const width = resolution ? Math.max(1, Math.round(resolution.width * scale)) : compact ? 192 : 720;
  const height = resolution ? Math.max(1, Math.round(resolution.height * scale)) : compact ? 108 : 405;
  useEffect(() => {
    const node = canvas.current;
    const assets = new Map((project.assets || []).map(asset => [asset.id, asset]));
    const images = new Map();
    let frame;
    function draw() { drawOverview(node, scene, project, images, assets); }
    function load(id) {
      const src = resolveImageAssetRenderInfo(assets, id)?.src;
      if (!src || images.has(src)) return;
      const image = new Image();
      images.set(src, image);
      image.onload = () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(draw);
      };
      image.src = src;
    }
    function render() {
      for (const type of project.cellTypes) load(type.imageAssetId);
      for (const { components } of scene.objects) {
        const sprite = components?.Sprite;
        load(sprite?.frameAssetIds?.[0] || sprite?.assetId);
      }
      draw();
    }
    // Large projects only draw previews near the visible part of the list.
    const observer = new IntersectionObserver(entries => {
      if (!entries[0].isIntersecting) return;
      observer.disconnect();
      render();
    }, { rootMargin: '150px' });
    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      for (const img of images.values()) img.onload = null;
    };
  }, [project, scene, width, height]);
  return <canvas className="scene-preview" aria-hidden="true" ref={canvas} width={width} height={height} />;
}

export default memo(ScenePreview);
