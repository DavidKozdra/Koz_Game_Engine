import React, { useState } from 'react';
import Icon from './Icon.jsx';

export default function WorldTools({ project, editorState, onResizeWorld, onManage, onToggleLabels }) {
  const { world, objects, camera, meta } = project;
  const scene = project.scenes.find(entry => entry.id === editorState.sceneId) || project.scenes[0];
  const [cols, setCols] = useState(world.cols);
  const [rows, setRows] = useState(world.rows);
  const changed = Number(cols) !== world.cols || Number(rows) !== world.rows;
  const target = objects.find(object => object.id === camera?.targetObjectId);
  return (
    <div className="world-properties">
      <section>
        <h2 className="scene-title">
          <span className="truncate" title={scene.name}>{scene.name}</span>
          <button className="tool-button" title="Open scene properties" onClick={onManage}><Icon name="open" size={16} /></button>
        </h2>
        <div className="detail-row">Renderer <strong>{scene.renderMode === 'webgl-3d' ? '3D WebGL' : '2D Canvas'}</strong></div>
        <div className="detail-row">Game view <strong>{meta.resolution.width} × {meta.resolution.height}</strong></div>
        <div className="detail-row">Objects <strong>{objects.length}</strong></div>
        <div className="detail-row">Elements <strong>{world.elements?.length || 0}</strong></div>
      </section>
      <section>
        <h3><Icon name="grid" />World grid</h3>
        <div className="detail-row">Size <strong>{world.cols * 24} × {world.rows * 24} px</strong></div>
        <div className="detail-row">Offset <strong>{world.offsetX || 0}, {world.offsetY || 0}</strong></div>
        <form className="world-size" onSubmit={event => {
          event.preventDefault();
          if (changed) onResizeWorld(Number(cols), Number(rows));
        }}>
          <label>Columns<input type="number" min={1} required value={cols} onChange={e => setCols(e.target.value)} /></label>
          <label>Rows<input type="number" min={1} required value={rows} onChange={e => setRows(e.target.value)} /></label>
          <button className="action" type="submit" disabled={!changed} aria-label="Apply world resize">Resize</button>
        </form>
      </section>
      <section>
        <h3><Icon name="camera" />Camera</h3>
        <div className="detail-row">Speed <strong>{camera?.speed ?? 8}</strong></div>
        <div className="detail-row">Target <strong className="truncate">{target?.name || camera?.targetObjectId || 'None'}</strong></div>
        <div className="detail-row">Zoom <strong>{Math.round(editorState.camera.zoom * 100)}%</strong></div>
        <label className="detail-row">Show all object labels
          <input type="checkbox" checked={!!editorState.showLabels} onChange={onToggleLabels} />
        </label>
      </section>
    </div>
  );
}
