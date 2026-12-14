import React from 'react';

export function SettingRow({ label, hint, children, disabled }) {
  return (
    <label className={'setting-row' + (disabled ? ' disabled' : '')}>
      <span className="setting-copy">
        <strong>{label}</strong>
        {hint && <small>{hint}</small>}
      </span>
      {children}
    </label>
  );
}

export function Toggle({ label, hint, checked, disabled, onChange }) {
  return (
    <SettingRow label={label} hint={hint} disabled={disabled}>
      <input type="checkbox" role="switch" className="setting-switch" aria-label={label}
        checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} />
    </SettingRow>
  );
}
