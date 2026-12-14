import React, { useMemo, useState } from 'react';
import AssetBrowser from './AssetBrowser.jsx';
import AssetField from './AssetPicker.jsx';
import Modal from './Modal.jsx';

function idFromName(name, fallback) {
  return (name || fallback || 'item').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || fallback || 'item';
}

function replaceCellTypeInWorld(world, removedId) {
  return {
    ...world,
    grid: ((world && world.grid) || []).map((row) => row.map((cell) => {
      if (cell === removedId) return 'empty';
      if (cell && typeof cell === 'object' && cell.typeId === removedId) return { ...cell, typeId: 'empty' };
      return cell;
    })),
  };
}

export default function SystemsTab({
  project,
  selectedObjectId,
  selectedSceneId,
  onPatchProject,
  onOpenScene,
  onPlaceImage,
  onEditPrefabSource,
  onCreatePrefabFromObject,
  onSavePrefabVariantFromObject,
}) {
  const [cellTypeName, setCellTypeName] = useState('');
  const [showTiles, setShowTiles] = useState(false);
  const objects = project.scenes.find(scene => scene.id === selectedSceneId)?.objects || project.objects || [];
  const selectedObject = useMemo(() => objects.find((o) => o.id === selectedObjectId) || null, [objects, selectedObjectId]);

  function patch(patchData) {
    onPatchProject(patchData);
  }

  function addCellType() {
    const name = cellTypeName.trim() || `Type ${project.cellTypes.length + 1}`;
    const id = idFromName(name, `type-${Date.now().toString(36)}`);
    patch({
      cellTypes: [...project.cellTypes, {
        id,
        name,
        color: '#64748b',
        image: null,
        collision: false,
        layerId: (project.layers.cells[0] && project.layers.cells[0].id) || 'cell-base',
        rigidBody: { enabled: false, weight: 1, friction: 0.5 },
      }],
    });
    setCellTypeName('');
  }

  function updateCellType(id, field, value) {
    patch({ cellTypes: project.cellTypes.map((t) => (t.id === id ? { ...t, [field]: value } : t)) });
  }

  function updateCellTypeRigidBody(id, field, value) {
    patch({
      cellTypes: project.cellTypes.map((t) => {
        if (t.id !== id) return t;
        return { ...t, rigidBody: { ...(t.rigidBody || {}), [field]: value } };
      }),
    });
  }

  function removeCellType(id) {
    if (id === 'empty') return;
    patch({
      cellTypes: project.cellTypes.filter((t) => t.id !== id),
      scenes: (project.scenes || []).map((scene) => ({
        ...scene,
        world: replaceCellTypeInWorld(scene.world, id),
      })),
    });
  }

  function addLayer(group) {
    const key = group === 'cells' ? 'Cell Layer' : 'Object Layer';
    const id = idFromName(`${key} ${project.layers[group].length + 1}`, `${group}-layer-${Date.now().toString(36)}`);
    const order = project.layers[group].length;
    patch({ layers: { ...project.layers, [group]: [...project.layers[group], { id, name: key, order, visible: true }] } });
  }

  function updateLayer(group, id, field, value) {
    patch({
      layers: {
        ...project.layers,
        [group]: project.layers[group].map((l) => (l.id === id ? { ...l, [field]: value } : l)),
      },
    });
  }

  function removePrefab(id) {
    patch({
      prefabs: project.prefabs.filter((p) => p.id !== id),
      scenes: (project.scenes || []).map((scene) => ({
        ...scene,
        objects: (scene.objects || []).map((obj) => {
          if (!obj || obj.prefabId !== id) return obj;
          const next = { ...obj };
          delete next.prefabId;
          delete next.prefabRevision;
          delete next.variantId;
          delete next.prefabOverrides;
          return next;
        }),
      })),
    });
  }

  return (
    <>
      <AssetBrowser
        project={project}
        selectedObject={selectedObject}
        onPatchProject={onPatchProject}
        onOpenScene={onOpenScene}
        onPlaceImage={onPlaceImage}
        onShowTiles={() => setShowTiles(true)}
        onAddPrefab={onCreatePrefabFromObject}
        onEditPrefabSource={onEditPrefabSource}
        onDeletePrefab={removePrefab}
        onSavePrefabVariantFromObject={onSavePrefabVariantFromObject}
      />
      <Modal open={showTiles} title="Cells & layers" maxWidth={740} onClose={() => setShowTiles(false)}>
        <div className="panel-section" style={{ border: '1px solid var(--border)', borderRadius: 6 }}>
          <h3>Cell Types</h3>
          <div className="field">
            <label>New Type</label>
            <input value={cellTypeName} onChange={(e) => setCellTypeName(e.target.value)} placeholder="ground, water, etc" />
            <button className="btn btn-sm" onClick={addCellType}>Add</button>
          </div>
          {(project.cellTypes || []).map((type) => (
            <div key={type.id} style={{ borderTop: '1px solid var(--border)', marginTop: 8, paddingTop: 8 }}>
              <div className="field">
                <label>Name</label>
                <input value={type.name} onChange={(e) => updateCellType(type.id, 'name', e.target.value)} />
              </div>
              <div className="field">
                <label>Color</label>
                <input type="color" value={type.color || '#64748b'} onChange={(e) => updateCellType(type.id, 'color', e.target.value)} />
                <label style={{ width: 80 }}>Layer</label>
                <select value={type.layerId || ''} onChange={(e) => updateCellType(type.id, 'layerId', e.target.value)}>
                  {(project.layers.cells || []).map((layer) => <option key={layer.id} value={layer.id}>{layer.name}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Image</label>
                <AssetField assets={project.assets} title={`Select image for ${type.name}`}
                  value={type.imageAssetId} empty="None (color only)" onChange={id => updateCellType(type.id, 'imageAssetId', id)} />
              </div>
              <div className="field">
                <label>Collision</label>
                <input type="checkbox" checked={!!type.collision} onChange={(e) => updateCellType(type.id, 'collision', e.target.checked)} />
                <label style={{ width: 80 }}>Physics</label>
                <input type="checkbox" checked={!!(type.rigidBody && type.rigidBody.enabled)} onChange={(e) => updateCellTypeRigidBody(type.id, 'enabled', e.target.checked)} />
              </div>
              <div className="field">
                <label>Weight</label>
                <input type="number" value={(type.rigidBody && type.rigidBody.weight) || 0} onChange={(e) => updateCellTypeRigidBody(type.id, 'weight', parseFloat(e.target.value) || 0)} />
                <label style={{ width: 80 }}>Friction</label>
                <input type="number" value={(type.rigidBody && type.rigidBody.friction) || 0} onChange={(e) => updateCellTypeRigidBody(type.id, 'friction', parseFloat(e.target.value) || 0)} />
                {type.id !== 'empty' && <button className="btn btn-sm btn-danger" onClick={() => removeCellType(type.id)}>Delete</button>}
              </div>
            </div>
          ))}
        </div>

        <div className="panel-section" style={{ border: '1px solid var(--border)', borderRadius: 6 }}>
          <h3>Layers</h3>
          {['cells', 'objects'].map((group) => (
            <div key={group} style={{ marginBottom: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <strong style={{ fontSize: 12, textTransform: 'capitalize' }}>{group}</strong>
                <button className="btn btn-sm" onClick={() => addLayer(group)}>+ Layer</button>
              </div>
              {(project.layers[group] || []).map((layer) => (
                <div key={layer.id} className="field">
                  <input value={layer.name} onChange={(e) => updateLayer(group, layer.id, 'name', e.target.value)} />
                  <label style={{ width: 55 }}>Visible</label>
                  <input type="checkbox" checked={layer.visible !== false} onChange={(e) => updateLayer(group, layer.id, 'visible', e.target.checked)} />
                  <label style={{ width: 40 }}>Z</label>
                  <input type="number" value={layer.order || 0} onChange={(e) => updateLayer(group, layer.id, 'order', parseInt(e.target.value, 10) || 0)} />
                </div>
              ))}
            </div>
          ))}
        </div>
      </Modal>
    </>
  );
}
