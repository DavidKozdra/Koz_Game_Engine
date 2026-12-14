# Koz Engine editor

## Run an AppImage on Linux

From the repository root, run the newest editor build in `editor/dist` with

```sh
./editor/install_and_run.sh
```

To start an exported game, pass its file path instead. Quote paths containing spaces.

```sh
./editor/install_and_run.sh "$HOME/Downloads/Ashen Vault.AppImage"
```

The launcher extracts the AppImage to a temporary folder and removes the folder on exit. It works without FUSE.

## Run from source

```sh
cd editor
pnpm install --frozen-lockfile
npm start
```

The desktop scripts check the Electron executable before launch. If the binary download was skipped, run `npm run ensure:electron` in `editor`. The first download needs network access.

Use `npm run vite-only` for the browser editor and open the local URL it prints. Browser projects use local storage. Save a file copy before clearing browser data. Desktop packaging is available in Electron.

## Work with a project

- **World** has a scene switcher above the hierarchy. Search by scene name and press Enter to open the first match. Use the Inspector to assign images, ordered frames, audio, and scene references.
- **Scenes** shows static maps without running project scripts. Click to inspect, double-click to open, and drag to reorder. **Set as start scene** controls where Play and exported games start.
- **Assets** accepts dropped files or a selection from **Import files**. Select an asset to see its details and jump to an object that uses it. Choose **Slice** to turn a sprite sheet into frames.
- **Settings** groups project and editor preferences in the sidebar. Type a setting such as `fullscreen` or `theme` and press Enter to open the first matching section. In a narrow window, use the **Settings** button above the page to open the sidebar.
- In **Display**, use the desktop, tablet and phone buttons to preview the current scene at different window sizes. These previews use a static map and leave the project unchanged. Resolution, fit mode, theme and other edits are saved with the project using Ctrl+S or Cmd+S.
- **Play** or F5 runs the project. Stop to return to the selected scene. Open **Console** from the bottom bar to see logs.

## Verify changes

Run the following commands from `editor`. The browser suites need the Chromium version used by the installed `playwright-core` package.

| Command | Coverage |
| --- | --- |
| `npm test` | Project model, templates, storage, and export helpers |
| `npm run test:editor` | Editor workflows, saved data, keyboard controls, and responsive layouts |
| `npm run test:exports` | Browser downloads, gameplay, and offline PWA |
| `npm run test:desktop` | Electron startup, native export dialogs, packaging, and game launch |

On headless Linux, run the desktop suite with `xvfb-run -a npm run test:desktop`. Set `KOZ_EDITOR_EXECUTABLE` to an absolute path to test a packaged editor. Editor screenshots go to `.cache/koz-editor-previews` in the repository. Set `KOZ_EDITOR_SCREENSHOTS` to an empty string to skip them.
