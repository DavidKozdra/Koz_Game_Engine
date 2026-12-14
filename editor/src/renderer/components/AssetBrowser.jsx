import React, { useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import Modal from './Modal.jsx';
import { AssetGrid, AssetThumbnail } from './AssetPicker.jsx';
import { ConfirmRemoval, EmptyResults, NameDialog, NameField, SearchBox, ViewToggle, useLibraryPreference } from './LibraryControls.jsx';
import SpriteSheetSlicerModal from './SpriteSheetSlicerModal.jsx';
import { buildSpriteFrameAssets, readImageFilesAsAssets } from '../lib/imageAssets.js';
import { assetName, assetFormat, assetType, assetUrl, matchesAsset, objectUsesAsset, readAudioFiles, withoutAsset } from '../lib/assetLibrary.js';

const filters = [['all', 'All'], ['image', 'Images'], ['frame', 'Frames'], ['audio', 'Audio'], ['prefab', 'Prefabs']];

function ImageLink({ onClose, onAdd }) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  return (
    <Modal open title="Link image" resizable={false} onClose={onClose}>
      <form className="library-form" onSubmit={event => {
        event.preventDefault();
        if (!name.trim() || !url.trim()) return;
        onAdd([{ id: `img_${Date.now().toString(36)}`, kind: 'image', name: name.trim(), url: url.trim() }]);
        onClose();
      }}>
        <label className="detail-field">Image name
          <input data-initial-focus value={name} onChange={e => setName(e.target.value)} placeholder="Image name" />
        </label>
        <label className="detail-field">Image URL or path
          <input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://…" />
        </label>
        <div className="dialog-actions">
          <button type="button" className="action" onClick={onClose}>Cancel</button>
          <button className="action primary" disabled={!name.trim() || !url.trim()}>Add image</button>
        </div>
      </form>
    </Modal>
  );
}

function PrefabDetails({ item, project, references, selectedObject, onEditPrefabSource, onSavePrefabVariantFromObject, onVariant }) {
  const variants = item.variants || [];
  const source = project.scenes.find(scene => scene.objects.some(object => object.id === item.sourceObjectId));
  const canCapture = selectedObject?.prefabId === item.id && selectedObject.id !== item.sourceObjectId;
  return (
    <>
      <div className="detail-row">Revision<strong>{item.revision || 1}</strong></div>
      <div className="detail-row">Source<strong className="truncate">{source?.name || 'Missing'}</strong></div>
      <button className="action full" disabled={!source} onClick={() => onEditPrefabSource(item.id)}>Edit source<Icon name="open" /></button>
      <button className="action full" disabled={!canCapture} title="Select a linked instance in World to capture a variant"
        onClick={() => onSavePrefabVariantFromObject(selectedObject.id)}>Save selected as variant</button>
      <div className="variant-list">
        <h3>Variants ({variants.length})</h3>
        {variants.map(variant => (
          <div className="detail-row" key={variant.id}>
            <span className="truncate" title={variant.name}>{variant.name}</span>
            <strong title="Instances">{references.filter(row => row.object.variantId === variant.id).length}</strong>
            <button className="tool-button" title="Rename variant" onClick={() => onVariant('rename', variant)}><Icon name="edit" /></button>
            <button className="tool-button" title="Delete variant" onClick={() => onVariant('remove', variant)}><Icon name="delete" /></button>
          </div>
        ))}
      </div>
    </>
  );
}

function AssetDetails({ item, project, assetById, onOpenScene, onPlaceImage, onRename, onSlice, onDelete, onSelectSource, ...prefabProps }) {
  const [size, setSize] = useState('');
  const type = assetType(item);
  const image = type === 'image' || type === 'frame';
  const dimensions = item.width && item.height ? `${item.width} × ${item.height}` : size;
  const source = assetById.get(item.sourceAssetId);
  const references = useMemo(() => project.scenes.flatMap(scene => scene.objects
    .filter(object => objectUsesAsset(object, item)).map(object => ({ scene, object }))), [project.scenes, item]);
  const cells = project.cellTypes.filter(cell => cell.imageAssetId === item.id);
  const frames = (project.assets || []).filter(asset => asset.sourceAssetId === item.id);
  return (
    <>
      <div className="detail-content">
        <AssetThumbnail asset={item} assetById={assetById} onSize={setSize} />
        {type === 'audio' && (assetUrl(item)
          ? <audio controls preload="metadata" src={assetUrl(item)} aria-label={`Preview ${assetName(item)}`} />
          : <p className="confirmation">No audio source available.</p>)}
        <NameField label="Name" value={assetName(item)} onCommit={onRename} />
        <div className="asset-meta">
          <div className="detail-row">Format<strong>{assetFormat(item)}</strong></div>
          {image && dimensions && <div className="detail-row">Dimensions<strong>{dimensions} px</strong></div>}
          {type === 'audio' && size && <div className="detail-row">Duration<strong>{size}</strong></div>}
          {frames.length > 0 && <div className="detail-row">Frames<strong>{frames.length}</strong></div>}
          <div className="detail-row">ID<strong className="truncate" title={item.id}>{item.id}</strong></div>
        </div>
        {image && <button className="action primary full" onClick={() => onPlaceImage(item)}><Icon name="add" />Add to scene</button>}
        {source && <button className="action full" onClick={() => onSelectSource(source.id)}><Icon name="open" />Show source sheet</button>}
        {type === 'prefab' && <PrefabDetails item={item} project={project} references={references} {...prefabProps} />}
        <div className="detail-actions">
          {type === 'image' && <button className="action" onClick={() => onSlice(item.id)}><Icon name="grid" />Slice</button>}
          <button className="action danger" aria-label={`Delete ${type} ${assetName(item)}`}
            onClick={() => onDelete({ item, frames: frames.length, uses: references.length + cells.length })}>
            <Icon name="delete" />Delete
          </button>
        </div>
      </div>
      <div className="detail-section">
        <h2>{type === 'prefab' ? 'Instances' : 'Used by'} <span>{references.length + cells.length}</span></h2>
        {!references.length && !cells.length && <p className="detail-muted">No object or tile references.</p>}
        {references.map(({ scene, object }) => (
          <button type="button" key={scene.id + ':' + object.id} className="detail-link" onClick={() => onOpenScene(scene.id, object.id)}>
            <Icon name="objGeneric" />
            <span className="entry-copy"><span className="truncate">{object.name || object.id}</span><small>{scene.name}</small></span>
            <Icon name="open" />
          </button>
        ))}
        {cells.map(cell => <div className="detail-muted" key={cell.id}>{cell.name} · Cell type</div>)}
      </div>
    </>
  );
}

export default function AssetBrowser({ project, onPatchProject, selectedObject, onDeletePrefab, onAddPrefab, onShowTiles, ...details }) {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [view, setView] = useLibraryPreference('assets', ['grid', 'list']);
  const [sort, setSort] = useLibraryPreference('sort', ['project', 'type', 'name']);
  const [selectedId, setSelectedId] = useState('');
  const [dragging, setDragging] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState(null);
  const fileInput = useRef(null);
  const importJob = useRef(null);
  useEffect(() => () => { importJob.current = null; }, []);
  const assets = project.assets || [];
  const all = useMemo(() => [
    ...assets, ...project.prefabs.map(prefab => ({ ...prefab, kind: 'prefab' })),
  ], [assets, project.prefabs]);
  const assetById = useMemo(() => new Map(all.map(asset => [asset.id, asset])), [all]);
  const sheets = useMemo(() => assets.filter(asset => assetType(asset) === 'image'), [assets]);
  const results = useMemo(() => {
    const items = all.filter(asset => (filter === 'all' || assetType(asset) === filter) && matchesAsset(asset, query));
    if (sort === 'name') items.sort((a, b) => assetName(a).localeCompare(assetName(b), undefined, { numeric: true }));
    if (sort === 'type') items.sort((a, b) => assetType(a).localeCompare(assetType(b)) || assetName(a).localeCompare(assetName(b)));
    return items;
  }, [all, filter, query, sort]);
  const selected = results.find(item => item.id === selectedId) || results[0];
  const close = () => setDialog(null);
  function resetFilters() { setFilter('all'); setQuery(''); }
  function reveal(id) {
    resetFilters();
    setSelectedId(id);
  }
  function addAssets(items) {
    if (!items.length) return;
    onPatchProject(prev => ({ assets: [...(prev.assets || []), ...items] }));
    reveal(items[0].id);
  }
  async function importFiles(fileList, { onComplete, imagesOnly } = {}) {
    if (importJob.current) return;
    const files = Array.from(fileList);
    importJob.current = files;
    setError('');
    setImporting(true);
    try {
      const [images, audio] = await Promise.all([readImageFilesAsAssets(files), imagesOnly ? [] : readAudioFiles(files)]);
      if (importJob.current !== files) return;
      const imported = [...images, ...audio];
      if (files.length > imported.length) setError('Some files could not be read. Choose image or audio files.');
      addAssets(imported);
      onComplete?.(images);
    } catch (e) {
      if (importJob.current !== files) return;
      setError(e.message);
      onComplete?.([]);
    } finally {
      importJob.current = null;
      setImporting(false);
    }
  }
  function rename(name) {
    const key = selected.kind === 'prefab' ? 'prefabs' : 'assets';
    onPatchProject({ [key]: project[key].map(item => item.id === selected.id ? { ...item, name } : item) });
    setQuery('');
  }
  function remove() {
    const item = dialog.item;
    if (item.kind === 'prefab') onDeletePrefab(item.id);
    else onPatchProject({ assets: withoutAsset(assets, item) });
    setSelectedId('');
    close();
  }
  function changeVariant(name) {
    const { prefabId, variant } = dialog;
    const prefabs = project.prefabs.map(prefab => prefab.id !== prefabId ? prefab : {
      ...prefab, variants: name
        ? prefab.variants.map(v => v.id === variant.id ? { ...v, name } : v)
        : prefab.variants.filter(v => v.id !== variant.id),
    });
    if (name) onPatchProject({ prefabs });
    else {
      const scenes = project.scenes.map(scene => ({
        ...scene,
        objects: scene.objects.map(obj => obj.prefabId === prefabId && obj.variantId === variant.id
          ? { ...obj, variantId: null } : obj),
      }));
      onPatchProject({ prefabs, scenes });
      close();
    }
  }
  function openSlicer(id) { setDialog({ type: 'slice', id: id || sheets[0]?.id || '' }); }

  return (
    <>
      <div className={`library asset-browser${dragging ? ' dragging' : ''}`}
        onDragOver={event => {
          if (!event.dataTransfer.types.includes('Files')) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
          setDragging(true);
        }}
        onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
        onDrop={event => {
          event.preventDefault();
          setDragging(false);
          if (event.dataTransfer.files.length) importFiles(event.dataTransfer.files);
        }}>
        <section className="library-main" aria-label="Asset library">
          <div className="library-header">
            <h1>Assets <span>{all.length}</span></h1>
            <SearchBox placeholder="Search assets" value={query} onChange={setQuery} />
            <button className="action" title="Sprite sheet tool" onClick={() => openSlicer(selected && assetType(selected) === 'image' && selected.id)}>
              <Icon name="grid" />Sprite sheet
            </button>
            <button className="action primary" disabled={importing} onClick={() => fileInput.current.click()}>
              <Icon name="import" />{importing ? 'Importing…' : 'Import files'}
            </button>
            <input type="file" multiple hidden accept="image/*,audio/*,.ogg,.wav,.mp3,.flac,.m4a,.aac,.opus"
              ref={fileInput} aria-label="Import image and audio files"
              onChange={event => { importFiles(event.target.files); event.target.value = ''; }} />
          </div>
          <div className="library-bar">
            <div className="library-filters" role="group" aria-label="Asset type">
              {filters.map(([id, label]) => {
                const count = id === 'all' ? all.length : all.filter(item => assetType(item) === id).length;
                return (
                  <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>
                    {label}{id !== 'all' && <span>{count}</span>}
                  </button>
                );
              })}
            </div>
            <div className="library-layout-controls">
              <label className="sort-select" title="Sort assets">
                <Icon name="sort" />
                <select aria-label="Sort assets" value={sort} onChange={e => setSort(e.target.value)}>
                  <option value="project">Project order</option>
                  <option value="name">Name</option>
                  <option value="type">Type</option>
                </select>
              </label>
              <ViewToggle value={view} onChange={setView} />
            </div>
          </div>
          {error && <div className="import-warning" role="alert">
            {error}<button className="tool-button" title="Dismiss" onClick={() => setError('')}><Icon name="close" /></button>
          </div>}
          <div className="library-scroll">
            {results.length > 0 ? (
              <AssetGrid items={results} assetById={assetById} value={selected?.id} onChange={setSelectedId} view={view} />
            ) : query || filter !== 'all' ? (
              <EmptyResults onClear={resetFilters}>No matching assets</EmptyResults>
            ) : (
              <div className="empty-results drop-zone">
                <Icon name="import" size={30} />
                <strong>Drop images or audio here</strong>
                <p>Import files from your computer or link an image by URL.</p>
                <div className="detail-actions">
                  <button className="action" onClick={() => setDialog({ type: 'link' })}>Link an image</button>
                  <button className="action primary" disabled={importing} onClick={() => fileInput.current.click()}>Browse files</button>
                </div>
              </div>
            )}
          </div>
          <div className="library-footer">
            <span>{results.length} of {all.length} assets</span>
            <div className="library-utilities">
              {selectedObject && !selectedObject.prefabId && <button className="tool-button" onClick={() => {
                const id = onAddPrefab(selectedObject.id);
                if (id) reveal(id);
              }}>
                <Icon name="objGeneric" />Save selected as prefab
              </button>}
              <button className="tool-button" onClick={() => setDialog({ type: 'link' })}><Icon name="link" />Link image</button>
              <button className="tool-button" onClick={onShowTiles}><Icon name="scenes" />Cells & layers</button>
            </div>
          </div>
        </section>
        <aside className="library-detail" aria-label="Asset properties">
          <div className="detail-title"><Icon name="assets" size={17} />Asset properties</div>
          {selected ? (
            <AssetDetails key={selected.id} project={project} item={selected} assetById={assetById}
              onRename={rename} onSelectSource={reveal} onSlice={openSlicer} onDelete={info => setDialog({ type: 'delete', ...info })}
              onVariant={(type, variant) => setDialog({ type, variant, prefabId: selected.id })}
              selectedObject={selectedObject} {...details} />
          ) : <div className="empty-results"><Icon name="assets" size={25} />Select an asset to inspect it.</div>}
        </aside>
        {dragging && <div className="drop-overlay"><Icon name="import" size={25} />Drop to import files</div>}
      </div>
      {dialog?.type === 'link' && <ImageLink onClose={close} onAdd={addAssets} />}
      {dialog?.type === 'rename' && <NameDialog title="Rename variant" label="Variant name"
        initial={dialog.variant.name} onClose={close} onConfirm={changeVariant} />}
      {dialog?.type === 'remove' && <ConfirmRemoval name={dialog.variant.name} onClose={close} onConfirm={() => changeVariant(null)}>
        Instances using this variant will keep their current values as local overrides.
      </ConfirmRemoval>}
      {dialog?.type === 'delete' && <ConfirmRemoval name={assetName(dialog.item)} onClose={close} onConfirm={remove}>
        {dialog.item.kind === 'prefab' ? 'Linked instances will keep their current values and become independent objects.' : <>
          Remove this asset from the project?
          {dialog.frames > 0 && ' Sliced frames will keep their image and crop.'}
          {dialog.uses > 0 && ` ${dialog.uses} ${dialog.uses === 1 ? 'reference needs' : 'references need'} a replacement.`}
        </>}
      </ConfirmRemoval>}
      {dialog?.type === 'slice' && (
        <SpriteSheetSlicerModal open images={sheets} initialAssetId={dialog.id} onClose={close}
          onSlice={({ sourceAsset, frames }) => addAssets(buildSpriteFrameAssets(sourceAsset, frames))}
          onImportImages={(files, options) => importFiles(files, { ...options, imagesOnly: true })} />
      )}
    </>
  );
}
