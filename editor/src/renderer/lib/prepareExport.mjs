// Work on a snapshot. Disabling content or refreshing a disk script must never
// remove an asset, overwrite a pending edit or change bindings in the editor.
export async function prepareExport(project, target, options, { loadScript, loadAsset } = {}) {
  const snapshot = JSON.parse(JSON.stringify(project, (key, value) => {
    if (!options.includeAssets) {
      if (key === 'assets' || key === 'frameAssetIds') return [];
      if (['assetId', 'imageAssetId', 'imageId'].includes(key)) return null;
    }
    if (!options.includeScripts) {
      if (key === 'scripts' || key === 'ScriptBindings') return [];
      if (key === 'ScriptBinding') return undefined;
    }
    return value;
  }));
  snapshot.build = { ...snapshot.build, target, pwa: target === 'pwa' };
  snapshot.exportOptions = options;
  for (const script of snapshot.scripts || []) {
    if (!script.filePath) continue;
    if (loadScript) {
      const result = await loadScript(script);
      if (result?.ok) script.source = result.content;
      else if (result && !result.notFound) throw new Error(`Cannot read ${script.filePath}: ${result.error}`);
    }
    if (typeof script.source !== 'string') {
      throw new Error(`Missing source for ${script.filePath}. Open the project with its scripts folder and retry.`);
    }
  }

  const sources = new Map();
  for (const asset of snapshot.assets || []) {
    const src = asset.previewUrl || asset.url || asset.src || asset.path;
    if (!src || /^data:/i.test(src)) continue;
    try {
      if (!sources.has(src)) sources.set(src, await loadAsset(src));
      const embedded = sources.get(src);
      if (!embedded || !embedded.startsWith('data:')) throw new Error('No file content');
      for (const key of ['url', 'src', 'previewUrl']) {
        if (asset[key] === src) asset[key] = embedded;
      }
      asset.previewUrl = embedded;
    } catch (error) {
      throw new Error(`Cannot embed ${asset.name || asset.id}. Import the file in Assets and retry. ${error.message}`);
    }
  }
  return snapshot;
}

export async function loadExportAsset(src, api, projectPath) {
  if (api?.loadProjectAsset && !/^(https?:|blob:)/i.test(src)) {
    const result = await api.loadProjectAsset(projectPath, src);
    if (!result?.ok) throw new Error(result?.error || 'File unavailable');
    return result.dataUrl;
  }
  // A browser project imported as JSON has no access to adjacent disk files.
  if (!/^(https?:|blob:)/i.test(src)) throw new Error('A project-relative file requires the desktop editor.');
  const response = await fetch(src, { credentials: 'omit', signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const blob = await response.blob();
  if (!/^(image|audio)\//.test(blob.type)) throw new Error('Expected an image or audio file.');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
