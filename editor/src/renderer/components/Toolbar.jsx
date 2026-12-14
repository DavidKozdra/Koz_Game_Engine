import React from 'react';
import KozLogo from './KozLogo.jsx';
import Icon from './Icon.jsx';
import { Popover } from './LibraryControls.jsx';

const WORKSPACES = [
  ['world', 'World'], ['scenes', 'Scenes'], ['assets', 'Assets'], ['scripts', 'Scripts'], ['settings', 'Settings'],
];
const TOOLS = [
  ['select', 'Select', 'V'], ['brush', 'Brush', 'B'], ['fill', 'Fill', 'F'],
  ['erase', 'Erase', 'X'], ['worldMove', 'World', 'G', 'move'], ['place', 'Place', 'P'],
];

export default function Toolbar({ project, mainTab, onChangeTab, isPlaying, onUndo, onRedo, onNewProject, onSaveProject,
  onSaveAsProject, onLoadProject, onExport, onPlayToggle, undoCount, redoCount }) {
  const actions = [
    ['folder', 'Project hub', onNewProject], ['load', 'Load project', onLoadProject],
    ['save', 'Save project', onSaveProject], ['saveAs', 'Save project as', onSaveAsProject],
  ];
  return (
    <header className="editor-toolbar">
      <div className="app-tools">
        <Popover className="project-menu" label="Project menu" trigger={<>
          <KozLogo />
          <span className="project-name" title={project.meta.name}>{project.meta.name || 'Untitled'}</span>
        </>}>
          {close => actions.map(([icon, label, run]) => (
            <button key={icon} onClick={() => { close(); run(); }}><Icon name={icon} />{label}</button>
          ))}
        </Popover>
        <div className="tool-group file-tools">
          <button className="tool-button" onClick={onSaveProject} title="Save project (Ctrl+S)" aria-label="Save project"><Icon name="save" size={16} /></button>
          <button className="tool-button" title="Undo (Ctrl+Z)" aria-label="Undo" onClick={onUndo} disabled={!undoCount || isPlaying}><Icon name="undo" size={16} /></button>
          <button className="tool-button" title="Redo (Ctrl+Y)" aria-label="Redo" onClick={onRedo} disabled={!redoCount || isPlaying}><Icon name="redo" size={16} /></button>
        </div>
      </div>
      <nav className="main-tabs" aria-label="Editor workspaces">
        {WORKSPACES.map(([id, label]) => (
          <button key={id} className={`main-tab${mainTab === id ? ' active' : ''}`}
            title={label} aria-label={label} aria-current={mainTab === id ? 'page' : undefined}
            disabled={isPlaying && id !== 'world'} onClick={() => onChangeTab(id)}>
            <Icon name={id} size={16} /><span>{label}</span>
          </button>
        ))}
      </nav>
      <div className="app-actions">
        <button className={`action ${isPlaying ? 'destructive' : 'primary'}`} title="Play / Stop (F5)"
          aria-label={isPlaying ? 'Stop play mode' : 'Start play mode'} onClick={onPlayToggle}>
          <Icon name={isPlaying ? 'stop' : 'play'} size={16} /><span>{isPlaying ? 'Stop' : 'Play'}</span>
        </button>
        <button className="action" onClick={onExport} title="Export project" aria-label="Export project">
          <Icon name="export" size={16} /><span>Export</span>
        </button>
      </div>
    </header>
  );
}

export function WorldToolbar({ project, editorState, updateEditor, onAlignObjects, onFrame, onToggleGrid }) {
  const { activeTool, gizmoMode, gridVisible, showColliders, snapToGrid, selectedObjectIds = [] } = editorState;
  return (
    <div className="world-toolbar" role="toolbar" aria-label="World tools">
      <div className="tool-group">
        {TOOLS.map(([id, label, key, icon]) => (
          <button className="tool-button" key={id} onClick={() => updateEditor({ activeTool: id })}
            aria-pressed={activeTool === id} aria-label={`${label} tool (${key})`} title={`${label} (${key})`}>
            <Icon name={icon || id} size={16} /><span>{label}</span>
          </button>
        ))}
      </div>
      {activeTool === 'select' && (
        <div className="tool-group">
          {['move', 'rotate', 'scale'].map((mode, i) => (
            <button className="tool-button" key={mode} aria-pressed={gizmoMode === mode}
              title={`${mode} gizmo (${'WER'[i]})`} onClick={() => updateEditor({ gizmoMode: mode })}><Icon name={mode} size={16} /></button>
          ))}
        </div>
      )}
      {activeTool === 'select' && selectedObjectIds.length > 1 && (
        <div className="tool-group">
          {['left', 'centerH', 'right', 'top', 'centerV', 'bottom'].map(dir => (
            <button className="tool-button" key={dir} title={`Align ${dir}`} onClick={() => onAlignObjects(dir)}>
              <Icon name={`align${dir[0].toUpperCase()}${dir.slice(1)}`} />
            </button>
          ))}
        </div>
      )}
      {['brush', 'fill'].includes(activeTool) && (
        <select aria-label="Cell type" value={editorState.brushValue} onChange={event => updateEditor({ brushValue: event.target.value })}>
          {project.cellTypes.map(type => <option key={type.id} value={type.id}>{type.name}</option>)}
        </select>
      )}
      <div className="tool-group view-tools">
        <button className="tool-button" title="Snap to grid" aria-label="Toggle snap to grid" aria-pressed={!!snapToGrid}
          onClick={() => updateEditor({ snapToGrid: !snapToGrid })}><Icon name="snap" size={16} /></button>
        <button className="tool-button" title="Show collider bounds (C)" aria-pressed={!!showColliders}
          onClick={() => updateEditor({ showColliders: !showColliders })}><Icon name="collider" size={16} /></button>
        <button className="tool-button" aria-pressed={gridVisible} title={gridVisible ? 'Hide grid' : 'Show grid'}
          onClick={onToggleGrid}><Icon name="grid" size={16} /></button>
        <button className="tool-button" title="Frame scene" aria-label="Reset viewport camera" onClick={onFrame}><Icon name="fullscreen" size={16} /></button>
      </div>
    </div>
  );
}
