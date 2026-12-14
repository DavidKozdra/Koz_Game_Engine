import React, { useMemo, useState } from 'react';
import Modal from './Modal.jsx';
import Icon from './Icon.jsx';
import { SearchBox, navigateCards } from './LibraryControls.jsx';
import { AssetThumbnail } from './AssetPicker.jsx';
import ImageAssetPreview from './ImageAssetPreview.jsx';

function byName(a, b) {
  return String(a.name || a.id).localeCompare(String(b.name || b.id));
}

function getObjectType(obj) {
  const base = String((obj && obj.type) || 'generic').toLowerCase();
  if (base === 'camera' || (obj && obj.components && obj.components.Camera)) return 'camera';
  return base;
}

const TYPE_ICON_MAP = {
  generic: 'objGeneric',
  sprite: 'objSprite',
  animator: 'objAnimator',
  camera: 'camera',
  light: 'objLight',
  lighting_manager: 'objLightingManager',
  audio_source: 'objAudioSource',
  music_source: 'objMusicSource',
  particle_emitter: 'objParticleEmitter',
};

const TYPE_COLOR_MAP = {
  generic: '#94a3b8',
  sprite: '#a78bfa',
  animator: '#34d399',
  camera: '#93c5fd',
  light: '#fbbf24',
  lighting_manager: '#f59e0b',
  audio_source: '#f472b6',
  music_source: '#c084fc',
  particle_emitter: '#fb923c',
};

function objectTypeIcon(type, size) {
  const iconName = TYPE_ICON_MAP[type] || 'objGeneric';
  const color = TYPE_COLOR_MAP[type] || '#94a3b8';
  return <Icon name={iconName} size={size || 14} style={{ color, flexShrink: 0 }} />;
}

export default function ObjectList({ project, editorState, onSelectObject, onAddObject, onAddCameraObject, onRemoveObject, onDuplicateObject, onReparentObject }) {
  const objects = (project && project.objects) || [];
  const prefabs = (project && project.prefabs) || [];
  const classes = (project && project.defaultClasses) || [];
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [hierarchyFilter, setHierarchyFilter] = useState('');
  const [pickerTab, setPickerTab] = useState('custom');
  const [dragOverId, setDragOverId] = useState(null);
  const [dragging, setDragging] = useState(false);
  const imageAssetById = useMemo(() => new Map((project.assets || []).map(a => [a.id, a])), [project.assets]);

  const objectById = useMemo(() => new Map(objects.map((o) => [o.id, o])), [objects]);
  const hierarchyRoots = useMemo(() => {
    const roots = [];
    const childMap = new Map();
    for (const obj of objects) {
      const parentId = obj.parentId && objectById.has(obj.parentId) ? obj.parentId : null;
      if (!parentId) {
        roots.push(obj);
      } else {
        if (!childMap.has(parentId)) childMap.set(parentId, []);
        childMap.get(parentId).push(obj);
      }
    }
    roots.sort(byName);
    for (const list of childMap.values()) list.sort(byName);
    return { roots, childMap };
  }, [objects, objectById]);

  const templates = useMemo(() => {
    const classTemplates = classes.map((cls) => ({
      id: `class:${cls.id}`,
      group: (cls.baseType || 'generic') === 'camera' ? 'camera' : 'custom',
      kind: 'class',
      name: cls.name || cls.baseType || cls.id,
      type: cls.baseType || 'generic',
      payload: { kind: 'class', baseType: cls.baseType || 'generic', name: cls.name || 'Object' },
    }));
    const prefabTemplates = prefabs.map((prefab) => {
      const obj = prefab.baseObject || prefab.object || null;
      const type = (obj && obj.type) || 'generic';
      return {
        id: `prefab:${prefab.id}`,
        group: type === 'camera' ? 'camera' : 'prefab',
        kind: 'prefab',
        name: prefab.name || 'Prefab',
        type,
        payload: { kind: 'prefab', prefab },
      };
    });
    return [...classTemplates, ...prefabTemplates];
  }, [classes, prefabs]);

  const filteredTemplates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter((t) => {
      if (pickerTab !== t.group) return false;
      if (!q) return true;
      return t.name.toLowerCase().includes(q) || String(t.type).toLowerCase().includes(q);
    });
  }, [templates, pickerTab, query]);

  function addTemplate(template) {
    onAddObject(template.payload);
    setPickerOpen(false);
    setQuery('');
    setHierarchyFilter('');
  }

  function handleSelectClick(e, id) {
    if (e.shiftKey || e.metaKey || e.ctrlKey) {
      onSelectObject(id, { toggle: true });
      return;
    }
    onSelectObject(id);
  }

  function renderNode(obj, depth) {
    const selected = ((editorState.selectedObjectIds || []).includes(obj.id) || editorState.selectedObjectId === obj.id);
    const children = hierarchyRoots.childMap.get(obj.id) || [];
    const sprite = obj.components && obj.components.Sprite;
    const nodeAsset = sprite && sprite.assetId ? imageAssetById.get(sprite.assetId) : null;
    const type = getObjectType(obj);
    const nodeColor = sprite && sprite.color;
    return (
      <React.Fragment key={obj.id}>
        <div
          className={`object-list-item ${selected ? 'selected' : ''}`}
          style={{ paddingLeft: 8 + depth * 16, borderLeft: dragOverId === obj.id ? '3px solid var(--accent)' : '3px solid transparent' }}
          draggable
          onDragEnd={() => { setDragging(false); setDragOverId(null); }}
          onDragStart={(e) => { setDragging(true); e.dataTransfer.setData('application/koz-object-id', obj.id); e.dataTransfer.effectAllowed = 'move'; }}
          onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setDragOverId(obj.id); }}
          onDragLeave={() => setDragOverId(null)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOverId(null);
            const draggedId = e.dataTransfer.getData('application/koz-object-id');
            if (draggedId && draggedId !== obj.id && onReparentObject) {
              onReparentObject(draggedId, obj.id);
            }
          }}
        >
          <button type="button" className="object-link" onClick={e => handleSelectClick(e, obj.id)}
            title={obj.name || obj.id} aria-pressed={selected}>
            {nodeAsset ? (
              <span className="object-thumb"><ImageAssetPreview asset={nodeAsset} assetById={imageAssetById} /></span>
            ) : nodeColor && type === 'generic' ? (
              <span className="object-swatch" style={{ background: nodeColor }} />
            ) : objectTypeIcon(type, 16)}
            <span className="truncate">{obj.name || obj.id}</span>
          </button>
          <span className="object-actions">
            {onDuplicateObject && (
              <button
                className="tool-button"
                onClick={(e) => { e.stopPropagation(); onDuplicateObject(obj.id); }}
                title="Duplicate (Ctrl+D)"
                aria-label={`Duplicate ${obj.name || obj.id}`}
              >
                <Icon name="duplicate" />
              </button>
            )}
            <button
              className="tool-button remove-object"
              onClick={(e) => { e.stopPropagation(); onRemoveObject(obj.id); }}
              title="Delete"
              aria-label={`Delete ${obj.name || obj.id}`}
            >
              <Icon name="delete" />
            </button>
          </span>
        </div>
        {children.filter(hasMatchingDescendant).map((child) => renderNode(child, depth + 1))}
      </React.Fragment>
    );
  }

  const filterLower = hierarchyFilter.trim().toLowerCase();
  function matchesFilter(obj) {
    if (!filterLower) return true;
    return (obj.name || obj.id).toLowerCase().includes(filterLower);
  }
  function hasMatchingDescendant(obj) {
    if (matchesFilter(obj)) return true;
    const children = hierarchyRoots.childMap.get(obj.id) || [];
    return children.some(hasMatchingDescendant);
  }

  const roots = hierarchyRoots.roots.filter(hasMatchingDescendant);
  return (
    <div className="hierarchy">
      <div className="hierarchy-bar">
        <h2>Hierarchy</h2><span className="panel-count">{objects.length}</span>
        <button className="tool-button" onClick={onAddCameraObject} aria-label="Add camera object" title="Add camera"><Icon name="camera" size={16} /></button>
        <button className="tool-button" onClick={() => setPickerOpen(true)} aria-label="Open add object picker" title="Add object"><Icon name="add" size={17} /></button>
      </div>
      <SearchBox placeholder="Find objects" value={hierarchyFilter} onChange={setHierarchyFilter} />
      <div className="hierarchy-tree">
        <div hidden={!dragging} className={`root-drop${dragOverId === '__root__' ? ' active' : ''}`}
          onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setDragOverId('__root__'); }}
          onDragLeave={() => setDragOverId(null)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOverId(null);
            const draggedId = e.dataTransfer.getData('application/koz-object-id');
            if (draggedId && onReparentObject) {
              onReparentObject(draggedId, null);
            }
          }}
        >
          Drop here to move to root
        </div>
        {!roots.length && <p className="detail-muted">{objects.length ? 'No matching objects' : 'No objects yet'}</p>}
        {roots.map(obj => renderNode(obj, 0))}
      </div>
      <Modal open={pickerOpen} title="Add object" onClose={() => setPickerOpen(false)} maxWidth={790}>
        <div className="picker-tools object-picker-tools">
          <div className="library-filters" role="group" aria-label="Object type">
            {[['custom', 'Classes'], ['prefab', 'Prefabs'], ['camera', 'Cameras']].map(([id, label]) => (
              <button key={id} aria-pressed={pickerTab === id} onClick={() => setPickerTab(id)}>{label}</button>
            ))}
          </div>
          <SearchBox value={query} onChange={setQuery} placeholder="Search templates" autoFocus
            onEnter={() => filteredTemplates.length === 1 && addTemplate(filteredTemplates[0])} />
        </div>
        <div className="picker-results">
          {!filteredTemplates.length && <div className="empty-results">
            {query ? 'No matching templates.' : 'No templates in this category.'}
          </div>}
          <div className="entry-grid asset-grid grid" onKeyDown={navigateCards}>
            {filteredTemplates.map(template => (
              <button type="button" key={template.id} className="entry asset-entry" data-entry
                aria-label={'Add ' + template.name} onClick={() => addTemplate(template)}>
                {template.kind === 'prefab'
                  ? <AssetThumbnail asset={{ ...template.payload.prefab, kind: 'prefab' }} assetById={imageAssetById} />
                  : <span className="asset-thumb">{objectTypeIcon(template.type, 36)}</span>}
                <span className="entry-caption">
                  <span className="entry-copy">
                    <strong className="truncate" title={template.name}>{template.name}</strong>
                    <small className="truncate">{template.type.replaceAll('_', ' ')}</small>
                  </span>
                  <Icon name="add" />
                </span>
              </button>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
}
