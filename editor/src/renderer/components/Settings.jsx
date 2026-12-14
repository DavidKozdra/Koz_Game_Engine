import React, { useState } from 'react';
import Icon from './Icon.jsx';
import Modal from './Modal.jsx';
import DisplaySettings from './DisplaySettings.jsx';
import { ConfirmRemoval, SearchBox, useLibraryPreference } from './LibraryControls.jsx';
import { SettingRow, Toggle } from './SettingsControls.jsx';
import { getDefaultExportTarget, getExportTargetOptions } from '../lib/exportTargets.js';

const SECTIONS = [
  { id: 'display', panel: DisplaySettings, group: 'Project', icon: 'display', name: 'Display',
    description: 'Set the game canvas size and how it fits inside the window.',
    keywords: 'resolution width height aspect ratio fit fill stretch native scaling fullscreen button background color' },
  { id: 'scripting', panel: Scripting, group: 'Project', icon: 'scripts', name: 'Scripting',
    description: 'Choose script languages and how the editor handles script files.',
    keywords: 'javascript lua python language engine auto-save format confirm delete' },
  { id: 'build', panel: BuildTargets, group: 'Project', icon: 'export', name: 'Build targets',
    description: 'Choose the default format for exporting this project.',
    keywords: 'export desktop electron web pwa zip html tarball' },
  { id: 'plugins', panel: Plugins, group: 'Project', icon: 'plug', name: 'Plugins',
    description: 'Manage plugin names, versions and enabled states for this project.',
    keywords: 'add version enable disable extensions' },
  { id: 'data', panel: ProjectData, group: 'Project', icon: 'database', name: 'Project data',
    description: 'Review the contents of all scenes in this project.',
    keywords: 'storage reset clear delete objects tiles assets scripts animations prefabs' },
  { id: 'appearance', panel: Appearance, group: 'Editor', icon: 'palette', name: 'Appearance',
    description: 'Choose a color theme for the editor. The theme is saved with this project.',
    keywords: 'theme color slate graphite ocean' },
  { id: 'external', panel: ExternalEditor, group: 'Editor', icon: 'console', name: 'External editor',
    description: 'Choose how the desktop app opens script files in another editor.',
    keywords: 'preferred program command args arguments vs code vscode cursor vscodium atom sublime text webstorm' },
];

function Navigation({ section, onSelect }) {
  const [query, setQuery] = useState('');
  const terms = query.toLowerCase().trim().split(/\s+/);
  const matches = SECTIONS.filter(item => {
    const text = [item.group, item.name, item.keywords, item.description].join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });
  function select(item) {
    if (!item) return;
    setQuery('');
    onSelect(item.id);
  }
  function moveFocus(event) {
    const buttons = Array.from(event.currentTarget.querySelectorAll('button'));
    const index = buttons.indexOf(event.target);
    const next = { ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: buttons.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    buttons[(next + buttons.length) % buttons.length]?.focus();
  }
  return (
    <>
      <SearchBox value={query} onChange={setQuery} placeholder="Search settings" onEnter={() => select(matches[0])} />
      <nav aria-label="Settings sections" onKeyDown={moveFocus}>
        {['Project', 'Editor'].map(group => {
          const items = matches.filter(item => item.group === group);
          return items.length > 0 && (
            <div key={group} className="settings-group">
              <h2>{group}</h2>
              {items.map(item => (
                <button key={item.id} onClick={() => select(item)} aria-current={section === item ? 'page' : undefined}>
                  <Icon name={item.icon} size={16} />{item.name}
                </button>
              ))}
            </div>
          );
        })}
        {!matches.length && <p role="status">No matching settings</p>}
      </nav>
    </>
  );
}

function Scripting({ project: { scripting, settings }, onPatchProject }) {
  const update = patch => onPatchProject({ settings: { ...settings, ...patch } });
  return (
    <>
      <section>
        <h2>Languages</h2>
        <div className="settings-rows">
          <Toggle label="JavaScript" hint="Built into the engine." checked disabled />
          {['Lua', 'Python'].map(label => {
            const key = label.toLowerCase();
            return <Toggle key={key} label={label} hint="Planned runtime. Only the preference is saved."
              checked={!!scripting.engines[key]} onChange={enabled => onPatchProject({
                scripting: { ...scripting, engines: { ...scripting.engines, [key]: enabled } },
              })} />;
          })}
        </div>
      </section>
      <section>
        <h2>Script files</h2>
        <div className="settings-rows">
          <Toggle label="Auto-save scripts" hint="Save edits to linked files in the desktop app."
            checked={settings.autoSaveScripts !== false} onChange={autoSaveScripts => update({ autoSaveScripts })} />
          <Toggle label="Format on save" hint="Format source code when writing script files."
            checked={!!settings.formatOnSave} onChange={formatOnSave => update({ formatOnSave })} />
          <Toggle label="Confirm script deletion" hint="Ask before removing a script."
            checked={settings.confirmBeforeScriptDelete !== false}
            onChange={confirmBeforeScriptDelete => update({ confirmBeforeScriptDelete })} />
        </div>
      </section>
    </>
  );
}

function BuildTargets({ project: { build }, nativeExport, onPatchProject }) {
  const formats = [
    ['htmlZip', 'HTML / ZIP', 'A web build bundled into a ZIP file.'],
    ['pwa', 'Progressive web app', 'An installable web app with a manifest.'],
    ['tarball', 'Tarball', 'A TAR archive with optional gzip compression.'],
  ];
  if (nativeExport) formats.push(['electronExe', 'Electron desktop app', 'A standalone build for Linux, Windows or macOS.']);
  return (
    <>
      <div className="settings-rows">
        <SettingRow label="Default target" hint="Selected when you open Export.">
          <select className="setting-field" aria-label="Default target" value={getDefaultExportTarget(build.target, nativeExport)}
            onChange={event => onPatchProject({ build: { ...build, target: event.target.value } })}>
            {getExportTargetOptions(nativeExport).map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
        </SettingRow>
      </div>
      <section>
        <h2>Project targets</h2>
        <p>Mark the formats you plan to ship. Export still builds one format at a time.</p>
        <div className="settings-rows">
          {formats.map(([key, label, hint]) => (
            <Toggle key={key} label={label} hint={hint} checked={!!build.targets[key]} onChange={enabled => onPatchProject({
              build: { ...build, targets: { ...build.targets, [key]: enabled } },
            })} />
          ))}
        </div>
        {!nativeExport && <p>Open this project in the desktop editor to build an Electron app.</p>}
      </section>
    </>
  );
}

function Plugins({ project: { plugins }, onPatchProject }) {
  const [name, setName] = useState('');
  const [removing, setRemoving] = useState(null);
  function add(event) {
    event.preventDefault();
    if (!name.trim()) return;
    const plugin = { id: 'plugin_' + Date.now().toString(36), name: name.trim(), enabled: true, version: '0.1.0' };
    onPatchProject({ plugins: [...plugins, plugin] });
    setName('');
  }
  function update(id, patch) {
    onPatchProject({ plugins: plugins.map(item => item.id === id ? { ...item, ...patch } : item) });
  }
  return (
    <section>
      <form className="plugin-add" onSubmit={add}>
        <input className="setting-field" aria-label="New plugin name" placeholder="Plugin name"
          value={name} onChange={event => setName(event.target.value)} />
        <button className="action primary" disabled={!name.trim()}><Icon name="add" />Add plugin</button>
      </form>
      <div className="settings-rows">
        {!plugins.length && <div className="plugins-empty"><Icon name="plug" size={24} />No plugins in this project</div>}
        {plugins.map(plugin => (
          <div className="plugin-row" key={plugin.id}>
            <label>Name<input className="setting-field" value={plugin.name}
              onChange={event => update(plugin.id, { name: event.target.value })} /></label>
            <label>Version<input className="setting-field" value={plugin.version || ''}
              onChange={event => update(plugin.id, { version: event.target.value })} /></label>
            <input type="checkbox" className="setting-switch" role="switch" aria-label={'Enable ' + plugin.name}
              checked={plugin.enabled !== false} onChange={event => update(plugin.id, { enabled: event.target.checked })} />
            <button className="tool-button" aria-label={'Delete ' + plugin.name} title="Delete plugin"
              onClick={() => setRemoving(plugin)}><Icon name="delete" size={16} /></button>
          </div>
        ))}
      </div>
      {removing && <ConfirmRemoval name={removing.name || 'plugin'} onClose={() => setRemoving(null)}
        onConfirm={() => {
          onPatchProject({ plugins: plugins.filter(plugin => plugin.id !== removing.id) });
          setRemoving(null);
        }}>Remove this plugin from the project?</ConfirmRemoval>}
    </section>
  );
}

function ProjectData({ project, onPatchProject, onClearSelection }) {
  const [confirm, setConfirm] = useState(false);
  const counts = [
    ['Scenes', project.scenes.length],
    ['Objects', project.scenes.reduce((total, scene) => total + scene.objects.length, 0)],
    ['Assets', project.assets?.length], ['Scripts', project.scripts?.length],
    ['Animations', project.animations?.length], ['Prefabs', project.prefabs.length],
  ];
  function clear() {
    onPatchProject({
      scenes: project.scenes.map(scene => ({
        ...scene, objects: [],
        world: { ...scene.world, grid: scene.world.grid.map(row => row.map(() => 'empty')), elements: [] },
      })),
      assets: [], scripts: [], animations: [], prefabs: [],
    });
    onClearSelection();
    setConfirm(false);
  }
  return (
    <>
      <section>
        <h2>Project contents</h2>
        <dl className="settings-rows">
          {counts.map(([name, count]) => <div key={name} className="setting-row"><dt>{name}</dt><dd>{count || 0}</dd></div>)}
        </dl>
      </section>
      <div className="settings-rows project-clear">
        <div className="setting-row">
          <span className="setting-copy">
            <strong>Clear all scenes</strong>
            <small>Remove objects, tiles, assets, scripts, animations and prefabs. Scene names and settings stay in place.</small>
          </span>
          <button className="action danger" onClick={() => setConfirm(true)}><Icon name="delete" />Delete project data</button>
        </div>
      </div>
      <Modal open={confirm} title="Delete project data?" onClose={() => setConfirm(false)} resizable={false}>
        <p className="confirmation">Clear every scene in <strong>{project.meta.name}</strong> and remove all objects, tiles, assets, scripts, animations and prefabs?</p>
        <div className="dialog-actions">
          <button className="action" data-initial-focus onClick={() => setConfirm(false)}>Cancel</button>
          <button className="action destructive" onClick={clear}>Delete data</button>
        </div>
      </Modal>
    </>
  );
}

function Appearance({ project, onPatchProject }) {
  return (
    <section>
      <h2>Editor theme</h2>
      <div className="theme-options" role="group" aria-label="Editor theme">
        {['Slate', 'Graphite', 'Ocean'].map(label => {
          const id = label.toLowerCase();
          const active = (project.editorTheme || 'slate') === id;
          return (
            <button key={id} onClick={() => onPatchProject({ editorTheme: id })} aria-pressed={active}>
              <span className="theme-preview" data-editor-theme={id} aria-hidden="true">
                <span /><span /><span /><span />
              </span>
              <span className="theme-name">{label}{active && <Icon name="apply" size={16} />}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

const EDITORS = [
  ['vscode', 'VS Code'], ['code', 'VS Code (command)'], ['cursor', 'Cursor'], ['vscodium', 'VSCodium'],
  ['atom', 'Atom'], ['sublime', 'Sublime Text'], ['webstorm', 'WebStorm'],
];

function ExternalEditor({ project: { settings }, onPatchProject }) {
  const [draft, setDraft] = useState(null);
  const update = patch => onPatchProject({ settings: { ...settings, ...patch } });
  // Keep whitespace and unfinished quotes while typing, and store an argv array in the project.
  const formatted = settings.editorArgs.map(arg => /[\s"']/.test(arg) ? '"' + arg.replace(/"/g, '\\"') + '"' : arg).join(' ');
  function editArgs(value) {
    setDraft(value);
    const editorArgs = Array.from(value.matchAll(/"((?:\\"|[^"])*)"|'([^']*)'|(\S+)/g),
      match => match[1]?.replace(/\\"/g, '"') ?? match[2] ?? match[3]);
    update({ editorArgs });
  }
  return (
    <section>
      <h2>Open script files</h2>
      <div className="settings-rows">
        <SettingRow label="Preferred editor">
          <select className="setting-field" value={settings.preferredEditor || 'vscode'}
            onChange={event => update({ preferredEditor: event.target.value })}>
            {EDITORS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </SettingRow>
        <SettingRow label="Editor command" hint="Overrides the preferred editor when set.">
          <input className="setting-field" aria-label="Editor command" placeholder="e.g. code-insiders" spellCheck={false}
            value={settings.editorCommand || ''} onChange={event => update({ editorCommand: event.target.value })} />
        </SettingRow>
        <SettingRow label="Editor arguments" hint="Put quotes around arguments that contain spaces.">
          <input className="setting-field" aria-label="Editor arguments" placeholder="e.g. --reuse-window --goto" spellCheck={false}
            value={draft ?? formatted} onChange={event => editArgs(event.target.value)} onBlur={() => setDraft(null)} />
        </SettingRow>
      </div>
    </section>
  );
}

export default function Settings(props) {
  const [id, select] = useLibraryPreference('settings', SECTIONS.map(item => item.id));
  const [drawerOpen, setDrawerOpen] = useState(false);
  const section = SECTIONS.find(item => item.id === id);
  const Panel = section.panel;
  return (
    <div className="settings-workspace">
      <aside className="settings-sidebar">
        <h1>Settings</h1>
        <Navigation section={section} onSelect={select} />
      </aside>
      <div className="settings-mobile-bar">
        <button className="action" aria-label="Open settings menu" aria-haspopup="dialog" aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen(true)}><Icon name="list" size={16} />Settings</button>
        <Icon name="chevronRight" /><h2>{section.name}</h2>
      </div>
      <Modal open={drawerOpen} title="Settings" minWidth={0} maxWidth={300} resizable={false} onClose={() => setDrawerOpen(false)}>
        <Navigation section={section} onSelect={next => { select(next); setDrawerOpen(false); }} />
      </Modal>
      <div className="settings-scroll" key={id}>
        <section className="settings-page" aria-labelledby="settings-heading">
          <header>
            <h2 id="settings-heading">{section.name}</h2>
            <p>{section.description}</p>
          </header>
          <Panel {...props} />
        </section>
      </div>
    </div>
  );
}
