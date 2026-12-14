import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import Modal from './Modal.jsx';

export function SearchBox({ value, onChange, placeholder, autoFocus = false, onEnter }) {
  const input = useRef(null);
  return (
    <div className="search-control">
      <Icon name="search" size={15} />
      <input ref={input} type="search" data-initial-focus={autoFocus || undefined} autoFocus={autoFocus} placeholder={placeholder} aria-label={placeholder}
        value={value} onChange={event => onChange(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && onEnter && !event.nativeEvent.isComposing) {
            event.preventDefault();
            onEnter();
          }
          if (event.key === 'Escape' && value) {
            event.preventDefault();
            event.stopPropagation();
            onChange('');
          }
        }} />
      {value && <button className="tool-button" aria-label="Clear search" type="button"
        onClick={() => { onChange(''); input.current?.focus(); }}><Icon name="close" /></button>}
    </div>
  );
}

export function ViewToggle({ value, onChange }) {
  return (
    <div className="view-switch" role="group" aria-label="Layout">
      {['grid', 'list'].map(mode => (
        <button key={mode} type="button" className="tool-button" aria-pressed={value === mode}
          title={mode === 'grid' ? 'Grid view' : 'List view'} onClick={() => onChange(mode)}>
          <Icon name={mode === 'grid' ? 'assets' : 'list'} size={16} />
        </button>
      ))}
    </div>
  );
}

// Presentation preferences stay with the editor tab, outside project JSON.
export function useLibraryPreference(name, choices) {
  const key = 'koz-editor:library:' + name;
  const [value, setValue] = useState(() => {
    try {
      const saved = sessionStorage.getItem(key);
      if (choices.includes(saved)) return saved;
    } catch { /* Storage can be unavailable in a private browser. */ }
    return choices[0];
  });
  return [value, next => {
    setValue(next);
    try { sessionStorage.setItem(key, next); } catch { /* In-memory state still works. */ }
  }];
}

export function EmptyResults({ children, onClear }) {
  return (
    <div className="empty-results" role="status">
      <Icon name="search" size={24} />
      <strong>{children}</strong>
      <button className="action" onClick={onClear}>Clear filters</button>
    </div>
  );
}

export function NameField({ value, onCommit, label }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <label className="detail-field">
      {label}
      <input value={draft} onChange={e => setDraft(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            setDraft(value);
            e.stopPropagation();
          }
        }}
        onBlur={() => {
          const name = draft.trim() || value;
          if (name !== value) onCommit(name);
          setDraft(name);
        }} />
    </label>
  );
}

export function ConfirmRemoval({ name, children, onClose, onConfirm }) {
  return (
    <Modal open title={`Delete “${name}”?`} onClose={onClose} resizable={false}>
      <p className="confirmation">{children}</p>
      <div className="dialog-actions">
        <button className="action" data-initial-focus onClick={onClose}>Cancel</button>
        <button className="action destructive" onClick={onConfirm}>Delete</button>
      </div>
    </Modal>
  );
}

export function Popover({ className = '', label, trigger, children, disabled }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const button = useRef(null);
  const panel = useRef(null);
  function close() { setOpen(false); }
  useLayoutEffect(() => {
    if (!open) return;
    // Keep the menu visible even when the trigger sits inside a scrolled inspector.
    function position(event) {
      const menu = panel.current;
      if (!menu || !button.current || (event?.type === 'scroll' && menu.contains(event.target))) return;
      const rect = button.current.getBoundingClientRect();
      const below = window.innerHeight - rect.bottom - 12;
      const above = rect.top - 12;
      const flip = below < menu.scrollHeight && above > below;
      menu.style.maxHeight = `${Math.max(0, flip ? above : below)}px`;
      menu.style.top = flip ? 'auto' : `${rect.bottom + 4}px`;
      menu.style.bottom = flip ? `${window.innerHeight - rect.top + 4}px` : 'auto';
      menu.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - menu.offsetWidth - 8))}px`;
    }
    function outside(event) {
      if (root.current && !root.current.contains(event.target)) close();
    }
    function escape(event) {
      if (event.key === 'Escape') {
        close();
        button.current?.focus();
      }
    }
    position();
    window.addEventListener('resize', position);
    document.addEventListener('scroll', position, true);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('resize', position);
      document.removeEventListener('scroll', position, true);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  return (
    <div className={`popover ${className}`} ref={root}>
      <button type="button" ref={button} className="popover-trigger" aria-label={label} aria-expanded={open}
        disabled={disabled} onClick={() => setOpen(value => !value)}>
        {trigger}<Icon name="chevronDown" size={13} />
      </button>
      {open && <div ref={panel} className="popover-panel">{children(close)}</div>}
    </div>
  );
}

// Let a keyboard user move through a responsive grid in visual row order.
export function navigateCards(event) {
  const current = event.target.closest('[data-entry]');
  if (!current || !['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  const grid = event.currentTarget;
  const cards = Array.from(grid.querySelectorAll('[data-entry]'));
  const index = cards.indexOf(current);
  const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
  const delta = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns };
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? cards.length - 1 : index + delta[event.key];
  event.preventDefault();
  event.stopPropagation();
  cards[Math.min(cards.length - 1, Math.max(0, next))]?.focus();
}

export function useSelectedEntry(id, view, index) {
  const grid = useRef(null);
  useEffect(() => {
    if (!id) return;
    grid.current?.querySelector('[data-entry][aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
  }, [id, view, index]);
  return grid;
}

export function NameDialog({ title, initial, label, onClose, onConfirm }) {
  const [name, setName] = useState(initial);
  return (
    <Modal open title={title} onClose={onClose} resizable={false}>
      <form className="library-form" onSubmit={event => {
        event.preventDefault();
        if (!name.trim()) return;
        onConfirm(name.trim());
        onClose();
      }}>
        <label className="detail-field">{label}
          <input data-initial-focus value={name} onFocus={event => event.target.select()}
            onChange={event => setName(event.target.value)} />
        </label>
        <div className="dialog-actions">
          <button type="button" className="action" onClick={onClose}>Cancel</button>
          <button className="action primary" disabled={!name.trim()}>{title}</button>
        </div>
      </form>
    </Modal>
  );
}
