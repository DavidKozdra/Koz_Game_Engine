import React, { useState } from 'react';
import { buildDisplayStageLayout, getProjectDisplaySettings, getProjectResolution } from '../state/projectModel.js';
import Icon from './Icon.jsx';
import ScenePreview from './ScenePreview.jsx';
import { Toggle } from './SettingsControls.jsx';

const PRESETS = [
  ['360p', 640, 360], ['540p', 960, 540], ['720p', 1280, 720], ['1080p', 1920, 1080], ['4:3', 1024, 768],
];

const MODES = [
  ['contain', 'Fit', 'Show the entire canvas and keep its proportions.', 24, 12],
  ['cover', 'Fill', 'Fill the window and crop any overflow.', 32, 16],
  ['stretch', 'Stretch', 'Stretch the canvas to match the window.', 24, 16],
  ['native', 'Native', 'Keep the canvas at its original pixel size.', 16, 8],
];

const DEVICES = [
  { label: 'Desktop', icon: 'display', width: 1280, height: 720 },
  { label: 'Tablet', icon: 'tablet', width: 1024, height: 768 },
  { label: 'Phone', icon: 'phone', width: 390, height: 844 },
];

function aspectRatio(width, height) {
  let a = width, b = height;
  while (b) [a, b] = [b, a % b];
  return (width / a) + ':' + (height / a);
}

function WindowPreview({ project, scene, resolution, display }) {
  const [device, setDevice] = useState(DEVICES[0]);
  const stage = buildDisplayStageLayout(device.width, device.height, resolution, display);
  return (
    <figure className="window-preview">
      <div className="preview-controls">
        <h2>Preview</h2>
        <div className="view-switch" role="group" aria-label="Preview device">
          {DEVICES.map(item => (
            <button key={item.icon} className="tool-button" aria-pressed={device === item}
              aria-label={item.label} title={item.label + ' · ' + item.width + ' × ' + item.height}
              onClick={() => setDevice(item)}><Icon name={item.icon} size={16} /></button>
          ))}
        </div>
      </div>
      <div className="preview-surface">
        <div className="preview-window" style={{ '--device-ratio': device.width / device.height, backgroundColor: display.backgroundColor }}>
          <div className="preview-stage" style={{ width: stage.width / device.width * 100 + '%', height: stage.height / device.height * 100 + '%' }}>
            <ScenePreview project={project} scene={scene} resolution={resolution} />
          </div>
        </div>
      </div>
      <figcaption>
        <Icon name="scenes" /><span className="truncate" title={scene.name}>{scene.name}</span>
        <span>{device.width} × {device.height}</span>
      </figcaption>
    </figure>
  );
}

function Dimension({ label, value, onChange }) {
  // Leave room for an empty field while the user replaces a dimension.
  const [empty, setEmpty] = useState(false);
  return (
    <label className="dimension">
      {label}
      <span>
        <input aria-label={label} type="number" min="1" value={empty ? '' : value}
          onBlur={() => setEmpty(false)} onChange={event => {
            const next = event.target.valueAsNumber;
            setEmpty(!Number.isFinite(next));
            if (Number.isFinite(next)) onChange(Math.max(1, Math.round(next)));
          }} />
        px
      </span>
    </label>
  );
}

function BackgroundColor({ value, onChange }) {
  const [draft, setDraft] = useState(null);
  const isHex = color => /^#[\da-f]{6}$/i.test(color);
  return (
    <div className="setting-row">
      <label className="setting-copy" htmlFor="background-hex">
        <strong>Background color</strong>
        <small>Visible behind the game and around the canvas.</small>
      </label>
      <div className="color-input">
        <input type="color" aria-label="Choose background color" value={isHex(value) ? value : '#0b1220'}
          onChange={event => onChange(event.target.value)} />
        <input id="background-hex" aria-label="Background color" spellCheck={false} value={draft ?? value}
          onBlur={() => setDraft(null)} onKeyDown={event => {
            if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur();
          }}
          onChange={event => {
            const next = event.target.value;
            setDraft(next);
            const hex = next.startsWith('#') ? next : '#' + next;
            if (isHex(hex)) onChange(hex);
          }} />
      </div>
    </div>
  );
}

export default function DisplaySettings({ project, scene, onPatchProject }) {
  const resolution = getProjectResolution(project);
  const { width, height } = resolution;
  const display = getProjectDisplaySettings(project);
  function resize(width, height) {
    if (width === resolution.width && height === resolution.height) return;
    onPatchProject({ meta: { ...project.meta, resolution: { width, height } } });
  }
  function updateDisplay(patch) {
    onPatchProject({ meta: { ...project.meta, display: { ...display, ...patch } } });
  }

  return (
    <>
      <div className="canvas-settings">
        <section className="canvas-controls">
          <div className="resolution-title">
            <h2>Canvas resolution</h2>
            <span>{aspectRatio(width, height)}</span>
          </div>
          <div className="dimensions">
            <Dimension label="Width" value={width} onChange={w => resize(w, height)} />
            <button className="tool-button" title="Swap width and height" onClick={() => resize(height, width)}>
              <Icon name="swap" size={16} />
            </button>
            <Dimension label="Height" value={height} onChange={h => resize(width, h)} />
          </div>
          <div className="resolution-presets" role="group" aria-label="Resolution presets">
            {PRESETS.map(([label, w, h]) => (
              <button key={label} title={w + ' × ' + h} aria-pressed={w === width && h === height}
                onClick={() => resize(w, h)}>{label}</button>
            ))}
          </div>
          <h2>Fit mode</h2>
          <div className="fit-modes" role="group" aria-label="Fit mode">
            {MODES.map(([id, label, hint, w, h]) => (
              <button key={id} aria-pressed={display.scaleMode === id} title={hint} onClick={() => updateDisplay({ scaleMode: id })}>
                <svg width="36" height="24" viewBox="0 0 36 24" fill="none" stroke="currentColor" aria-hidden="true">
                  <rect x="6" y="4" width="24" height="16" rx="2" opacity=".65" strokeDasharray="2 2" />
                  <rect x={18 - w / 2} y={12 - h / 2} width={w} height={h} rx="1.5" fill="currentColor" fillOpacity=".24" />
                </svg>
                {label}
              </button>
            ))}
          </div>
          <p>{MODES.find(([id]) => id === display.scaleMode)[2]}</p>
        </section>
        <WindowPreview project={project} scene={scene} resolution={resolution} display={display} />
      </div>
      <section>
        <h2>Window</h2>
        <div className="settings-rows">
          <BackgroundColor value={display.backgroundColor} onChange={backgroundColor => updateDisplay({ backgroundColor })} />
          <Toggle label="Allow fullscreen" hint="Use F11 or Alt+Enter to switch between windowed and fullscreen play."
            checked={display.allowFullscreen} onChange={allowFullscreen => updateDisplay({ allowFullscreen })} />
          <Toggle label="Show fullscreen button" hint="Place a fullscreen control in the game window."
            checked={display.showFullscreenButton} disabled={!display.allowFullscreen}
            onChange={showFullscreenButton => updateDisplay({ showFullscreenButton })} />
        </div>
      </section>
    </>
  );
}
