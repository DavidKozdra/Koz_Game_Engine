import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import Modal from './Modal.jsx';
import ImageAssetPreview from './ImageAssetPreview.jsx';
import { assetFormat, assetName, assetType, assetUrl, matchesAsset, mediaDuration, sampleWave } from '../lib/assetLibrary.js';
import { EmptyResults, SearchBox, ViewToggle, navigateCards, useSelectedEntry } from './LibraryControls.jsx';

const waveforms = new WeakMap();

function AudioWaveform({ asset, onSize }) {
  const [waveform, setWaveform] = useState(null);
  const container = useRef(null);
  useEffect(() => {
    let cancelled = false;
    const observer = new IntersectionObserver(entries => {
      if (!entries[0].isIntersecting) return;
      observer.disconnect();
      if (cancelled) return;
      if (!waveforms.has(asset)) waveforms.set(asset, sampleWave(asset));
      const data = waveforms.get(asset);
      setWaveform(data);
      if (data) onSize?.(mediaDuration(data.duration));
    });
    observer.observe(container.current);
    return () => { cancelled = true; observer.disconnect(); };
  }, [asset, onSize]);

  return (
    <span className="audio-waveform" ref={container} aria-hidden="true">
      {waveform ? (
        <svg viewBox="0 0 156 54">
          {waveform.bars.map((peak, i) => (
            <rect key={i} fill="currentColor" rx="1" width="2" height={peak * 2} x={i * 3} y={27 - peak} />
          ))}
        </svg>
      ) : <Icon name="audio" size={32} />}
    </span>
  );
}

export function AssetThumbnail({ asset, assetById, onSize }) {
  const type = assetType(asset);
  let preview;
  if (type === 'image' || type === 'frame') {
    preview = <ImageAssetPreview asset={asset} assetById={assetById} onSize={onSize} />;
  } else if (type === 'audio') {
    preview = <AudioWaveform asset={asset} onSize={onSize} />;
  } else if (type === 'prefab') {
    const sprite = (asset.baseObject || asset.object)?.components?.Sprite;
    const image = assetById.get(sprite?.frameAssetIds?.[0] || sprite?.assetId);
    preview = image
      ? <ImageAssetPreview asset={image} assetById={assetById} />
      : <Icon name="objGeneric" size={39} style={{ color: sprite?.color }} />;
  } else {
    preview = <Icon name="folder" size={32} />;
  }
  return <span className={`asset-thumb ${type}`}>{preview}</span>;
}

const AssetEntry = memo(function AssetEntry({ asset, assetById, selected, select, accept }) {
  const type = assetType(asset);
  const image = type === 'image' || type === 'frame';
  const [metadata, setMetadata] = useState('');
  const size = image && asset.width && asset.height ? `${asset.width} × ${asset.height}` : metadata;
  const name = assetName(asset);
  return (
    <button type="button" data-entry className="entry asset-entry" aria-pressed={selected} aria-label={`Select ${type} ${name}`}
      onClick={() => select(asset.id)} onDoubleClick={() => accept?.(asset.id)}
      onKeyDown={event => {
        if (accept && event.key === 'Enter') { event.preventDefault(); accept(asset.id); }
      }}
      draggable={image} onDragStart={event => {
        event.dataTransfer.setData('application/koz-asset-id', asset.id);
        event.dataTransfer.setData('application/koz-asset-name', name);
        event.dataTransfer.effectAllowed = 'copy';
      }}>
      <AssetThumbnail asset={asset} assetById={assetById} onSize={setMetadata} />
      <span className="entry-caption">
        <span className="entry-copy">
          <strong className="truncate" title={name}>{name}</strong>
          <small><Icon name={{ image: 'image', audio: 'audio', frame: 'grid', prefab: 'objGeneric' }[type] || 'folder'} size={13} />
            {assetFormat(asset)}{size && ' · ' + size}
          </small>
        </span>
      </span>
      {selected && <span className="selected-check"><Icon name="apply" size={13} /></span>}
    </button>
  );
});

export function AssetGrid({ items, assetById, value, onChange, view, onAccept }) {
  const sequence = Array.isArray(value) ? new Set(value) : null;
  const grid = useSelectedEntry(sequence ? null : value, view, items.findIndex(item => item.id === value));
  return (
    <div ref={grid} className={`entry-grid asset-grid ${view}`} onKeyDown={navigateCards}>
      {items.map(item => (
        <AssetEntry key={item.id} asset={item} assetById={assetById} selected={sequence ? sequence.has(item.id) : item.id === value}
          select={onChange} accept={onAccept} />
      ))}
    </div>
  );
}

function FrameSelection({ ids, assetById, onChange }) {
  const strip = useRef(null);
  useEffect(() => { strip.current.scrollLeft = strip.current.scrollWidth; }, [ids.length]);
  return (
    <div ref={strip} className="frame-selection" aria-label="Selected frames" role="group">
      {!ids.length && <span>Choose images in playback order. Click a selected frame here to remove it.</span>}
      {ids.map((id, index) => {
        const asset = assetById.get(id);
        const name = asset ? assetName(asset) : 'Missing · ' + id;
        return (
          <button type="button" key={index + ':' + id} title={`Remove ${name}`}
            aria-label={`Remove frame ${index + 1} ${name}`}
            onClick={() => onChange(ids.filter((_, i) => i !== index))}>
            {asset ? <AssetThumbnail asset={asset} assetById={assetById} /> : <Icon name="image" />}
            <span>{index + 1}</span><Icon name="close" size={11} />
          </button>
        );
      })}
    </div>
  );
}

function PickerDialog({ title, items, assetById, value, onChange, onClose, audio }) {
  const [query, setQuery] = useState('');
  const [view, setView] = useState(audio ? 'list' : 'grid');
  const [draft, setDraft] = useState(value);
  const sequence = Array.isArray(draft);
  const results = items.filter(item => matchesAsset(item, query));
  const selected = results.find(item => item.id === draft);
  function choose(id) { onChange(id); onClose(); }
  function addFrame(id) { setDraft(current => [...current, id]); }

  return (
    <Modal open title={title} maxWidth={790} onClose={onClose}>
      <div className={`asset-picker${sequence ? ' frame-picker' : ''}`}>
        <div className="picker-tools">
          <SearchBox placeholder={audio ? 'Search audio' : 'Search images and frames'} value={query} onChange={setQuery} autoFocus
            onEnter={() => {
              if (results.length === 1) (sequence ? addFrame : choose)(results[0].id);
            }} />
          {sequence && <button className="action" disabled={!results.length}
            onClick={() => setDraft([...draft, ...results.map(item => item.id)])}>Add all ({results.length})</button>}
          <ViewToggle value={view} onChange={setView} />
        </div>
        <div className="picker-results">
          {results.length > 0 ? (
            <AssetGrid items={results} assetById={assetById} value={draft} view={view}
              onChange={sequence ? addFrame : setDraft} onAccept={sequence ? undefined : choose} />
          ) : items.length ? (
            <EmptyResults onClear={() => setQuery('')}>No matching assets</EmptyResults>
          ) : <div className="empty-results">Import {audio ? 'audio' : 'images'} in Assets to use them here.</div>}
        </div>
        {sequence && <FrameSelection ids={draft} assetById={assetById} onChange={setDraft} />}
        <div className="picker-actions">
          {sequence ? <>
            <span aria-live="polite">{draft.length} {draft.length === 1 ? 'frame' : 'frames'}</span>
            <button className="tool-button" disabled={!draft.length} onClick={() => setDraft([])}>Clear all</button>
          </> : <span className="truncate">{selected ? assetName(selected) : 'No selection'}</span>}
          {audio && selected && <audio key={selected.id} controls preload="metadata" src={assetUrl(selected)} />}
          <button className="action" onClick={onClose}>Cancel</button>
          <button className="action primary" disabled={!sequence && !selected} onClick={() => choose(draft)}>
            Use {sequence ? 'frames' : audio ? 'audio' : 'image'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default function AssetField({ assets, title, value, onChange, audio = false, empty = 'None' }) {
  const [open, setOpen] = useState(false);
  const items = useMemo(() => (assets || []).filter(item => audio
    ? assetType(item) === 'audio' : ['image', 'frame'].includes(assetType(item))), [assets, audio]);
  const assetById = useMemo(() => new Map(items.map(item => [item.id, item])), [items]);
  const sequence = Array.isArray(value);
  const id = sequence ? value[0] : value;
  const selected = assetById.get(id);
  const label = sequence && id ? `${value.length} ${value.length === 1 ? 'frame' : 'frames'}`
    : selected ? assetName(selected) : id ? `Missing · ${id}` : empty;
  return (
    <div className="asset-field">
      <button type="button" className="asset-field-trigger" title={title} aria-label={title} onClick={() => setOpen(true)}>
        {selected
          ? <AssetThumbnail key={id} asset={selected} assetById={assetById} />
          : <Icon name={audio ? 'audio' : 'image'} size={16} />}
        <span className="truncate">{label}</span>
        <Icon name="chevronDown" size={12} />
      </button>
      {id && <button className="tool-button" type="button" title={sequence ? 'Clear frames' : audio ? 'Clear audio' : 'Clear image'}
        onClick={() => onChange(sequence ? [] : null)}>
        <Icon name="close" size={13} />
      </button>}
      {open && <PickerDialog {...{ title, items, assetById, value, onChange, audio }} onClose={() => setOpen(false)} />}
    </div>
  );
}
