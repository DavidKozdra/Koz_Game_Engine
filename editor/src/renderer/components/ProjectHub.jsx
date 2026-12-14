import React, { useMemo, useState } from 'react';
import Icon from './Icon.jsx';
import KozLogo from './KozLogo.jsx';
import { SearchBox } from './LibraryControls.jsx';
import Modal from './Modal.jsx';

const templates = [
  ['blank', 'Blank Project', 'Player and a starting platform', 'new'],
  ['platformer', '2D Platformer', 'Main menu and a side-scrolling level', 'world'],
  ['adventure-platformer', 'Adventure Platformer', 'Five scenes, lighting and save points', 'scenes'],
  ['clicker', '2D Clicker', 'Main menu and a target arena', 'select'],
  ['fps-shell', '3D FPS Template', 'First-person WebGL test scene', 'objGeneric'],
];

function projectDate(timestamp) {
  const date = new Date(Number(timestamp));
  if (!Number.isFinite(date.getTime()) || !Number(timestamp)) return '';
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}

export default function ProjectHub({ projects, root, currentPath, onClose, onOpen, onLoad, onCreate, loadLabel, hint }) {
  const [query, setQuery] = useState('');
  const [name, setName] = useState('Untitled Project');
  const [template, setTemplate] = useState('blank');
  const results = useMemo(() => {
    const term = query.trim().toLowerCase();
    return projects.filter(item => [item.name, item.folderPath].some(text => (text || '').toLowerCase().includes(term)))
      .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
  }, [projects, query]);

  return (
    <Modal open title="Project hub" onClose={onClose} dismissible={!!onClose} showHeader={false} maxWidth={930} resizable={false}>
      <div className="project-hub">
        <header>
          <KozLogo /><strong>Koz Engine</strong><span>Project hub</span>
          {onClose && <button className="tool-button" onClick={onClose} aria-label="Close project hub"><Icon name="close" /></button>}
        </header>
        <div className="hub-columns">
          <section className="hub-recent">
            <h2>Recent projects <span className="panel-count">{results.length}</span></h2>
            <SearchBox value={query} onChange={setQuery} placeholder="Search projects"
              onEnter={() => results.length && onOpen(results[0])} />
            <div className="project-list">
              {results.map(item => {
                const current = currentPath && currentPath === item.projectPath;
                return (
                  <button key={item.projectPath || item.browserProjectId} type="button"
                    onClick={() => current ? onClose() : onOpen(item)} aria-label={`Open ${item.name || 'project'}`}>
                    <Icon name="folder" size={18} />
                    <span className="entry-copy">
                      <strong className="truncate" title={item.name}>{item.name}</strong>
                      {item.folderPath && <small className="truncate" title={item.folderPath}>{item.folderPath}</small>}
                    </span>
                    {current ? <span className="start-label">Current</span> : <small>{projectDate(item.updatedAt)}</small>}
                  </button>
                );
              })}
              {!results.length && (
                <div className="empty-results">
                  <Icon name={projects.length ? 'search' : 'folder'} size={28} />
                  <strong>{projects.length ? 'No matching projects' : 'No recent projects'}</strong>
                  {projects.length ? <button className="action" onClick={() => setQuery('')}>Clear search</button>
                    : <span>Open a project file or start with a template.</span>}
                </div>
              )}
            </div>
            <button className="action" onClick={onLoad}><Icon name="load" size={16} />{loadLabel}</button>
          </section>
          <form className="hub-create" onSubmit={event => { event.preventDefault(); onCreate(name, template); }}>
            <h2>New project</h2>
            <label className="detail-field">Project name
              <input placeholder="Project name" value={name} onChange={event => setName(event.target.value)}
                onFocus={event => event.target.select()} />
            </label>
            <div className="hub-templates" role="group" aria-label="Project template">
              {templates.map(([id, label, description, icon]) => (
                <button type="button" key={id} aria-pressed={template === id} onClick={() => setTemplate(id)}>
                  <Icon name={icon} size={18} />
                  <span className="entry-copy">
                    <strong>{label}</strong>
                    <small>{description}</small>
                  </span>
                  {template === id && <Icon name="apply" size={16} />}
                </button>
              ))}
            </div>
            <button type="submit" className="action primary" aria-label="Create new project">
              <Icon name="add" size={16} />Create project
            </button>
          </form>
        </div>
        <footer><Icon name="folder" /><span className="truncate" title={root}>{root}</span><span>{hint}</span></footer>
      </div>
    </Modal>
  );
}
