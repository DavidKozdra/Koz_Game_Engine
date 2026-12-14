export const BROWSER_EXPORT_TARGETS = [
  { value: 'single-html', label: 'Single HTML' },
  { value: 'html-zip', label: 'HTML / ZIP' },
  { value: 'pwa', label: 'Progressive web app (ZIP)' },
  { value: 'tarball', label: 'Tarball' },
];

export const NATIVE_EXPORT_TARGETS = [
  ...BROWSER_EXPORT_TARGETS,
  { value: 'electron-exe', label: 'Electron desktop app' },
];

export function getExportTargetOptions(hasNativeExport) {
  return hasNativeExport ? NATIVE_EXPORT_TARGETS : BROWSER_EXPORT_TARGETS;
}

export function getDefaultExportTarget(preferredTarget, hasNativeExport) {
  const options = getExportTargetOptions(hasNativeExport);
  if (options.some((option) => option.value === preferredTarget)) return preferredTarget;
  return 'single-html';
}
