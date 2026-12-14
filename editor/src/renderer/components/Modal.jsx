import React, { useLayoutEffect, useRef } from 'react';
import Icon from './Icon.jsx';

export default function Modal({
  open,
  title,
  onClose,
  children,
  maxWidth = 460,
  minWidth = 340,
  showHeader = true,
  resizable = true,
  dismissible = true,
}) {
  const ref = useRef(null);
  const startedOutside = useRef(false);
  useLayoutEffect(() => {
    if (!open) return;
    const dialog = ref.current;
    // Native dialogs keep Tab and Escape inside the topmost picker and put
    // focus back on the opening control when nested dialogs close.
    dialog.showModal();
    dialog.querySelector('[data-initial-focus]')?.focus();
    return () => dialog.close();
  }, [open]);
  if (!open) return null;

  function outside(event) {
    if (event.target !== ref.current) return false;
    const { top, bottom, left, right } = ref.current.getBoundingClientRect();
    return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
  }

  const dimension = value => typeof value === 'number' ? `${value}px` : value;
  return (
    <dialog className="editor-dialog" ref={ref} role="dialog" aria-modal="true" aria-label={title || 'Project hub'}
      onCancel={event => { event.preventDefault(); event.stopPropagation(); if (dismissible) onClose(); }}
      onPointerDown={event => { startedOutside.current = outside(event); }}
      onClick={event => { if (dismissible && startedOutside.current && outside(event)) onClose(); }}
      style={{
        width: `min(${dimension(maxWidth)}, 92vw)`,
        minWidth: `min(${dimension(minWidth)}, 92vw)`,
        resize: resizable ? 'both' : 'none',
      }}>
      {showHeader && (
        <div className="dialog-header">
          <span className="truncate">{title}</span>
          <button type="button" className="tool-button" onClick={onClose} disabled={!dismissible} aria-label="Close dialog">
            <Icon name="close" size={16} />
          </button>
        </div>
      )}
      <div className="dialog-content">{children}</div>
    </dialog>
  );
}
