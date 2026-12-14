import React, { useEffect, useRef, useState } from 'react';
import Modal from './Modal.jsx';
import { buildExportHtml } from '../lib/exportHtml.js';
import { getDefaultExportTarget, getExportTargetOptions } from '../lib/exportTargets.js';
import { prepareExport, loadExportAsset } from '../lib/prepareExport.mjs';
import { desktopFormats, desktopTarget, exportFileName, hostPlatform, safeExportName } from '../../shared/exportFormats.mjs';

const defaults = {
  includeAssets: true,
  includeScripts: true,
  minify: true,
  pwaOfflineCache: true,
  tarGzip: true,
  electronSingleFile: false,
  desktopPlatform: 'auto',
};

function initialOptions(project, host) {
  const options = { ...defaults, ...project.exportOptions };
  if (!['auto', 'win', 'mac', 'linux'].includes(options.desktopPlatform)) options.desktopPlatform = 'auto';
  const formats = desktopFormats[options.desktopPlatform === 'auto' ? host : options.desktopPlatform];
  if (!formats.includes(options.desktopFormat)) options.desktopFormat = formats[0];
  return options;
}

export default function ExportDialog({ project, projectFile, api, pendingScripts, onClose, onSuccess, onError }) {
  const native = typeof api?.exportBuild === 'function';
  const host = hostPlatform(api?.platform);
  const [options, setOptions] = useState(() => initialOptions(project, host));
  const [target, setTarget] = useState(() => getDefaultExportTarget(project.build?.target, native));
  const [name, setName] = useState(project.meta?.name || 'game');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState([]);
  const [error, setError] = useState('');
  const log = useRef(null);
  const platform = options.desktopPlatform === 'auto' ? host : options.desktopPlatform;
  const formats = desktopFormats[platform];

  useEffect(() => api?.onExportProgress?.(({ message }) => {
    if (message) setProgress((prev) => [...prev.slice(-99), message]);
  }), [api]);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [progress]);

  function checkbox(key, label) {
    return <label>
      <input type="checkbox" checked={options[key]} onChange={(event) => setOptions({ ...options, [key]: event.target.checked })} />
      {label}
    </label>;
  }

  async function handleExport(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setProgress(['Preparing game…']);
    try {
      const fileName = safeExportName(name.trim() || project.meta?.name);
      const snapshot = await prepareExport(project, target, options, {
        loadAsset: (src) => loadExportAsset(src, api, projectFile.projectPath),
        loadScript: (script) => {
          if (!api?.loadScript || !projectFile.projectPath || pendingScripts.has(script.id)) return null;
          return api.loadScript(projectFile.projectPath, script.filePath);
        },
      });
      const projectJson = JSON.stringify(snapshot, null, options.minify ? 0 : 2);
      const html = await buildExportHtml(snapshot, projectJson, target, options);
      const payload = { target, fileName, options };
      let result;
      if (target === 'electron-exe') {
        result = await api.exportBuild({ ...payload, html, projectJson });
      } else {
        const { buildWebPackage, downloadWebPackage } = await import('../lib/exportPackage.mjs');
        const web = await buildWebPackage({ ...payload, html, projectJson });
        if (native) {
          result = await api.exportBuild({ ...payload, bytes: web.bytes });
        } else {
          const download = exportFileName(fileName, web.extension);
          downloadWebPackage(web, download);
          result = { ok: true, path: download };
        }
      }
      if (result?.canceled) {
        setProgress(['Save canceled. Choose Export to retry.']);
        return;
      }
      if (!result?.ok) throw new Error(result?.error || 'The editor did not finish the export.');
      onSuccess(snapshot.build, options, result.path);
    } catch (err) {
      const message = err.message || String(err);
      setError(message);
      onError(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title="Export Project" onClose={onClose} dismissible={!busy}>
      <form onSubmit={handleExport}>
        <fieldset className="export-options" disabled={busy}>
          <div className="field">
            <label htmlFor="export-target">Target</label>
            <select id="export-target" value={target} onChange={(event) => {
              setTarget(event.target.value);
              setProgress([]);
              setError('');
            }}>
              {getExportTargetOptions(native).map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="export-filename">Filename</label>
            <input id="export-filename" value={name} onChange={(event) => setName(event.target.value)} placeholder="Build file name" />
          </div>
          {target === 'electron-exe' && <>
            <div className="field">
              <label htmlFor="desktop-platform">Platform</label>
              <select id="desktop-platform" value={options.desktopPlatform} onChange={(event) => {
                const value = event.target.value;
                const next = desktopFormats[value === 'auto' ? host : value];
                setOptions({ ...options, desktopPlatform: value, desktopFormat: next.includes(options.desktopFormat) ? options.desktopFormat : next[0] });
              }}>
                <option value="auto">Auto (current OS)</option>
                <option value="win">Windows</option>
                <option value="linux">Linux</option>
                <option value="mac">macOS</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="desktop-format">Format</label>
              <select id="desktop-format" disabled={options.electronSingleFile}
                value={desktopTarget(options, host).format}
                onChange={(event) => setOptions({ ...options, desktopFormat: event.target.value })}>
                {formats.map(format => <option key={format} value={format}>{format}</option>)}
              </select>
            </div>
            {platform !== host && <p>Cross-platform builds may need downloads and platform tools. For best results, build on the target OS.</p>}
          </>}
          <div className="export-checks">
            {checkbox('includeAssets', 'Assets')}
            {checkbox('includeScripts', 'Scripts')}
            {checkbox('minify', 'Minify')}
            {target === 'electron-exe' && checkbox('electronSingleFile', 'Single file')}
            {target === 'pwa' && checkbox('pwaOfflineCache', 'Offline cache')}
            {target === 'tarball' && checkbox('tarGzip', 'gzip')}
          </div>
          {target === 'pwa' && <p>Unzip and serve the folder over HTTPS or localhost to install the app.</p>}
        </fieldset>
        {progress.length > 0 && <div className="export-log" role="log" ref={log}>{progress.join('\n')}</div>}
        {error && <div className="export-error" role="alert">{error}</div>}
        <div className="export-actions">
          <button type="button" className="btn btn-sm" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="btn btn-sm btn-play" disabled={busy}>{busy ? 'Exporting…' : 'Export'}</button>
        </div>
      </form>
    </Modal>
  );
}
