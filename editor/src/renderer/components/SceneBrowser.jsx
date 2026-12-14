import React, { useState } from 'react';
import Icon from './Icon.jsx';
import Modal from './Modal.jsx';
import ScenePreview from './ScenePreview.jsx';
import { ConfirmRemoval, EmptyResults, NameField, Popover, SearchBox, ViewToggle, navigateCards, useLibraryPreference, useSelectedEntry } from './LibraryControls.jsx';

const modes = [['2d', '2D Canvas'], ['webgl-3d', '3D WebGL']];
const modeLabel = scene => scene.renderMode === 'webgl-3d' ? '3D' : '2D';
const matches = (scene, query) => [scene.name, scene.id].some(text => text.toLowerCase().includes(query.trim().toLowerCase()));
const orderNumber = index => String(index + 1).padStart(2, '0');

function SceneChoices({ project, selectedId, select, manage }) {
  const [query, setQuery] = useState('');
  const results = project.scenes.filter(scene => matches(scene, query));
  return (
    <>
      <SearchBox value={query} onChange={setQuery} placeholder="Find a scene" autoFocus
        onEnter={() => results.length && select(results[0].id)} />
      <div className="scene-options">
        {!manage && <button onClick={() => select('')}>None</button>}
        {results.map(scene => (
          <button key={scene.id} aria-pressed={scene.id === selectedId} onClick={() => select(scene.id)}>
            <ScenePreview scene={scene} project={project} compact />
            <span className="truncate">{scene.name}</span>
            {project.activeSceneId === scene.id && <Icon name="start" />}
          </button>
        ))}
        {!results.length && <p>No matching scenes</p>}
      </div>
      {manage && <button className="manage-scenes" onClick={manage}><Icon name="scenes" />Manage scenes<Icon name="open" /></button>}
    </>
  );
}

export function SceneSwitcher({ project, value, onChange, onManage, disabled, label = 'Switch scene' }) {
  const scene = project.scenes.find(item => item.id === value);
  return (
    <Popover className="scene-switcher" disabled={disabled} label={label} trigger={<>
      <Icon name="scenes" size={17} /><span className="truncate">{scene?.name || 'Select scene'}</span>
    </>}>
      {close => <SceneChoices project={project} selectedId={value}
        select={id => { close(); onChange(id); }} manage={onManage && (() => { close(); onManage(); })} />}
    </Popover>
  );
}

function ModeSelector({ value, onChange }) {
  return (
    <div className="detail-field">
      Renderer
      <div className="segmented" role="group" aria-label="Renderer">
        {modes.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>{label}</button>
        ))}
      </div>
    </div>
  );
}

function NewScene({ scene, onCreate, onClose }) {
  const [name, setName] = useState('');
  const [renderMode, setMode] = useState(scene.renderMode);
  return (
    <Modal open title="New scene" onClose={onClose} resizable={false}>
      <form className="library-form" onSubmit={event => {
        event.preventDefault();
        if (!name.trim()) return;
        const { cols, rows, defaultCell = 'empty' } = scene.world;
        const grid = Array.from({ length: rows }, () => Array(cols).fill(defaultCell));
        onCreate({
          name: name.trim(), renderMode, objects: [],
          world: { cols, rows, offsetX: 0, offsetY: 0, grid, defaultCell, elements: [], meta: {} },
        });
      }}>
        <label className="detail-field">Scene name
          <input data-initial-focus placeholder="New scene name" value={name} onChange={e => setName(e.target.value)} />
        </label>
        <ModeSelector value={renderMode} onChange={setMode} />
        <p>Creates an empty {scene.world.cols} × {scene.world.rows} world with a camera.</p>
        <div className="dialog-actions">
          <button type="button" className="action" onClick={onClose}>Cancel</button>
          <button type="submit" className="action primary" disabled={!name.trim()}>Create scene</button>
        </div>
      </form>
    </Modal>
  );
}

export default function SceneBrowser({ project, selectedSceneId, onSelectScene, onSetStartScene, onOpenScene, onPatchProject }) {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('all');
  const [view, setView] = useLibraryPreference('scenes', window.innerWidth < 500 ? ['list', 'grid'] : ['grid', 'list']);
  const [dialog, setDialog] = useState(null);
  const [dropId, setDropId] = useState(null);
  const { scenes, activeSceneId } = project;
  const results = scenes.filter(item => (mode === 'all' || item.renderMode === mode) && matches(item, query));
  const selected = results.find(item => item.id === selectedSceneId) || results[0] || scenes[0];
  const position = scenes.indexOf(selected);
  const isStart = selected.id === activeSceneId;
  const grid = useSelectedEntry(selected.id, view, results.indexOf(selected));
  const resetFilters = () => { setQuery(''); setMode('all'); };
  const close = () => setDialog(null);
  function update(patch) {
    if (selectedSceneId !== selected.id) onSelectScene(selected.id);
    onPatchProject({ scenes: scenes.map(item => item === selected ? { ...item, ...patch } : item) });
    if (patch.renderMode) setMode('all');
    if (patch.name) setQuery('');
  }
  function insert(scene) {
    const next = { ...scene, id: `scene_${Date.now().toString(36)}` };
    onPatchProject({ scenes: [...scenes, next] });
    onSelectScene(next.id, next);
    resetFilters();
    close();
  }
  function remove() {
    if (scenes.length < 2) return;
    const remaining = scenes.filter(item => item !== selected);
    const next = remaining[Math.min(position, remaining.length - 1)];
    onPatchProject({ scenes: remaining, activeSceneId: isStart ? next.id : activeSceneId });
    onSelectScene(next.id);
    close();
  }
  function move(fromId, to) {
    const from = scenes.findIndex(item => item.id === fromId);
    if (from === -1 || to < 0 || to >= scenes.length || from === to) return;
    const ordered = scenes.slice();
    ordered.splice(to, 0, ...ordered.splice(from, 1));
    onPatchProject({ scenes: ordered });
  }

  return (
    <div className="library scene-browser">
      <section className="library-main" aria-label="Scene library">
        <div className="library-header">
          <h1>Scenes <span>{scenes.length}</span></h1>
          <SearchBox placeholder="Search scenes" value={query} onChange={setQuery} />
          <button className="action primary" onClick={() => setDialog('new')}><Icon name="add" />New scene</button>
        </div>
        <div className="library-bar">
          <div className="library-filters" role="group" aria-label="Scene type">
            {[['all', 'All scenes'], ...modes].map(([id, label]) => (
              <button key={id} aria-pressed={mode === id} onClick={() => setMode(id)}>{label}</button>
            ))}
          </div>
          <ViewToggle value={view} onChange={setView} />
        </div>
        <div className="library-scroll">
          <div ref={grid} className={`entry-grid scene-grid ${view}`} onKeyDown={navigateCards}>
            {results.map(item => {
              const index = scenes.indexOf(item);
              const current = selected.id === item.id;
              const start = activeSceneId === item.id;
              return (
                <button key={item.id} className={`entry scene-entry${dropId === item.id ? ' drop-target' : ''}`}
                  aria-label={`Select scene ${item.name}`} aria-pressed={current} data-entry
                  onClick={() => { if (item.id !== selectedSceneId) onSelectScene(item.id); }}
                  onDoubleClick={() => onOpenScene(item.id)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') { e.preventDefault(); onOpenScene(item.id); }
                  }}
                  draggable onDragStart={e => {
                    e.dataTransfer.setData('application/koz-scene-id', item.id);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={e => {
                    if (!e.dataTransfer.types.includes('application/koz-scene-id')) return;
                    e.preventDefault();
                    setDropId(item.id);
                  }}
                  onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setDropId(null); }}
                  onDragEnd={() => setDropId(null)}
                  onDrop={e => {
                    e.preventDefault();
                    setDropId(null);
                    move(e.dataTransfer.getData('application/koz-scene-id'), index);
                  }}>
                  <span className="scene-thumb">
                    <ScenePreview scene={item} project={project} compact={view === 'list'} />
                    <span className="renderer-tag">{modeLabel(item)}</span>
                  </span>
                  <span className="entry-caption">
                    <span className="scene-number"><Icon name="drag" />{orderNumber(index)}</span>
                    <span className="entry-copy">
                      <strong className="truncate" title={item.name}>{item.name}</strong>
                      <small>{item.objects.length} {item.objects.length === 1 ? 'object' : 'objects'} · {item.world.cols} × {item.world.rows} cells</small>
                    </span>
                    {start && <span className="start-label"><Icon name="start" size={13} />Start</span>}
                  </span>
                </button>
              );
            })}
          </div>
          {!results.length && <EmptyResults onClear={resetFilters}>No matching scenes</EmptyResults>}
        </div>
        <div className="library-footer">
          <span>{results.length} of {scenes.length} scenes</span>
          <span>Double-click to open · Drag to reorder</span>
        </div>
      </section>
      <aside className="library-detail" aria-label="Scene properties">
        <div className="detail-title"><Icon name="scenes" size={17} />Scene properties</div>
        {results.length === 0 ? <p className="empty-results">Select a scene to inspect it.</p> : <>
          <div className="detail-content">
            <NameField key={selected.id} value={selected.name} label="Scene name" onCommit={name => update({ name })} />
            <ModeSelector value={selected.renderMode} onChange={renderMode => update({ renderMode })} />
            <div className="detail-row">
              <span>Play order</span><strong>{position + 1} / {scenes.length}</strong>
              <button className="tool-button" disabled={!position} title="Move up" aria-label={`Move ${selected.name} up`}
                onClick={() => move(selected.id, position - 1)}><Icon name="arrowUp" /></button>
              <button className="tool-button" disabled={position === scenes.length - 1} title="Move down" aria-label={`Move ${selected.name} down`}
                onClick={() => move(selected.id, position + 1)}><Icon name="arrowDown" /></button>
            </div>
            <button className="action primary full" onClick={() => onOpenScene(selected.id)}>Open scene<Icon name="open" /></button>
            <button className="action full" aria-label={isStart ? 'Start scene' : `Set ${selected.name} as the start scene`}
              disabled={isStart} onClick={() => onSetStartScene(selected.id)}>
              <Icon name="start" />{isStart ? 'Start scene' : 'Set as start scene'}
            </button>
            <div className="detail-actions">
              <button className="action" aria-label={`Duplicate ${selected.name}`}
                onClick={() => insert({ ...selected, name: `${selected.name} Copy` })}><Icon name="duplicate" />Duplicate</button>
              <button className="action danger" disabled={scenes.length === 1} title={scenes.length === 1 ? 'Keep at least one scene' : 'Delete scene'}
                aria-label={`Delete ${selected.name}`} onClick={() => setDialog('delete')}><Icon name="delete" />Delete</button>
            </div>
          </div>
          <div className="detail-section">
            <h2>Objects <span>{selected.objects.length}</span></h2>
            {selected.objects.map(object => (
              <button key={object.id} className="detail-link" onClick={() => onOpenScene(selected.id, object.id)}>
                <Icon name={object.components?.Camera ? 'camera' : object.components?.Light ? 'objLight' : 'objGeneric'} />
                <span className="truncate">{object.name || object.id}</span><Icon name="open" />
              </button>
            ))}
          </div>
        </>}
      </aside>
      {dialog === 'new' && <NewScene scene={selected} onClose={close} onCreate={insert} />}
      {dialog === 'delete' && <ConfirmRemoval name={selected.name} onClose={close} onConfirm={remove}>
        This removes the scene and its {selected.objects.length} objects.
        {isStart && ' The next remaining scene will become the start scene.'}
      </ConfirmRemoval>}
    </div>
  );
}
