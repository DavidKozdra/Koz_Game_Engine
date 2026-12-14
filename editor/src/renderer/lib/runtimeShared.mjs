// These functions also run in the standalone HTML. Keep them self-contained so
// the exporter can embed them without any imports or a dependency on the editor.
export function compileGameScript(source) {
  // End the source on its own line so a final // comment cannot hide the hooks.
  return new Function('self', 'props', 'console', 'keyIsDown', 'LEFT_ARROW',
    'RIGHT_ARROW', 'UP_ARROW', 'DOWN_ARROW', 'SPACE',
    source + '\n;return { onInit: typeof onInit === "function" ? onInit : null, onUpdate: typeof onUpdate === "function" ? onUpdate : null };');
}

export function createAnimator(objects, clips) {
  const clipIndex = new Map(clips.map((clip) => [clip.id, clip]));
  const states = new Map();
  const idOf = (target) => typeof target === 'string' ? target : target && target.id;
  const find = (target) => objects.find((obj) => obj.id === idOf(target));
  const stateFor = (target) => states.get(idOf(target));

  function initState(id, clipId, playing) {
    const state = { clipId, playing, paused: false, localTime: 0, speed: 1 };
    states.set(id, state);
    return state;
  }

  function reset() {
    states.clear();
    for (const obj of objects) {
      const anim = obj.components && obj.components.Animator;
      if (anim && anim.clipId && clipIndex.has(anim.clipId)) {
        initState(obj.id, anim.clipId, !!anim.autoplay);
      }
    }
  }

  const api = {
    play(target, clipId) {
      if (!idOf(target) || !clipIndex.has(clipId)) return false;
      const state = stateFor(target) || initState(idOf(target), clipId, true);
      Object.assign(state, { clipId, localTime: 0, playing: true, paused: false });
      return true;
    },
    stop(target) {
      const state = stateFor(target);
      if (state) Object.assign(state, { playing: false, paused: false, localTime: 0 });
    },
    pause(target) {
      const state = stateFor(target);
      if (state && state.playing) state.paused = true;
    },
    resume(target) {
      const state = stateFor(target);
      if (state && state.playing) state.paused = false;
    },
    setSpeed(target, speed) {
      if (!idOf(target)) return;
      const state = stateFor(target) || initState(idOf(target), null, false);
      state.speed = Number.isFinite(speed) ? speed : 1;
    },
    isPlaying(target) {
      const state = stateFor(target);
      return !!(state && state.playing && !state.paused);
    },
    getClipId(target) {
      const state = stateFor(target);
      return state ? state.clipId : null;
    },
    setFrame(target, index) {
      const obj = find(target);
      if (obj) obj._frameIndex = Math.max(0, Math.floor(Number(index) || 0));
    },
    getFrame(target) {
      const obj = find(target);
      return obj && typeof obj._frameIndex === 'number' ? obj._frameIndex : 0;
    },
    getFrameCount(target) {
      const obj = find(target);
      const sprite = obj && obj.components && obj.components.Sprite;
      return (sprite && sprite.frameAssetIds && sprite.frameAssetIds.length)
        || (sprite && sprite.assetId ? 1 : 0);
    },
    setFPS(target, fps) {
      const obj = find(target);
      const sprite = obj && obj.components && obj.components.Sprite;
      if (sprite) sprite.fps = Number.isFinite(fps) ? fps : 8;
    },
  };

  function sample(frames, time) {
    if (time <= frames[0].time) return frames[0].value;
    for (let i = 1; i < frames.length; i += 1) {
      const next = frames[i];
      if (time > next.time) continue;
      const prev = frames[i - 1];
      const range = next.time - prev.time;
      const fraction = range > 0 ? (time - prev.time) / range : 0;
      return prev.value + (next.value - prev.value) * fraction;
    }
    return frames[frames.length - 1].value;
  }

  function applyTrack(obj, track, time) {
    if (obj && track.keyframes && track.keyframes.length) {
      obj[track.property] = sample(track.keyframes, time);
    }
  }

  function update(dt, elapsed) {
    states.forEach((state, id) => {
      if (!state.playing || state.paused) return;
      const clip = clipIndex.get(state.clipId);
      if (!clip || !clip.tracks) return;
      const duration = clip.duration || 1;
      state.localTime += dt * state.speed;
      if (clip.loop) {
        state.localTime %= duration;
      } else if (state.localTime >= duration) {
        state.localTime = duration;
        state.playing = false;
      }
      const obj = find(id);
      for (const track of clip.tracks) {
        if (track.targetObjectId === id) applyTrack(obj, track, state.localTime);
      }
    });
    // Timeline clips continue to run for objects without an Animator binding.
    for (const clip of clips) {
      const duration = clip.duration || 1;
      const time = clip.loop ? elapsed % duration : Math.min(elapsed, duration);
      for (const track of clip.tracks || []) {
        if (!states.has(track.targetObjectId)) applyTrack(find(track.targetObjectId), track, time);
      }
    }
  }

  return { api, reset, update };
}

export function readGameState() {
  if (typeof window === 'undefined') return null;
  const gsm = window.gameStateManager;
  if (!gsm) return 'RUNNING';
  if (typeof gsm.getState === 'function') return gsm.getState();
  if (gsm.currentState !== undefined) return gsm.currentState;
  if (gsm.state !== undefined) return gsm.state;
  if (gsm.current !== undefined) return gsm.current;
  return null;
}

export function createKozUIManager({ rootRef, onLog, getContext }) {
  const screens = new Map();
  const layers = new Map();

  function resolveNode(node) {
    if (!node) return null;
    if (typeof HTMLElement !== 'undefined' && node instanceof HTMLElement) return node;
    if (node.elt && typeof HTMLElement !== 'undefined' && node.elt instanceof HTMLElement) return node.elt;
    return null;
  }

  function getRoot() {
    const root = rootRef && rootRef.current;
    if (!root) return null;
    if (!root.style.position) root.style.position = 'absolute';
    if (!root.style.inset) root.style.inset = '0';
    if (!root.style.pointerEvents) root.style.pointerEvents = 'none';
    return root;
  }

  function ensureLayer(layerId, order = 0) {
    const id = layerId || 'default';
    if (layers.has(id)) return layers.get(id);
    const root = getRoot();
    if (!root) return null;
    const layer = document.createElement('div');
    layer.dataset.uiLayer = id;
    layer.style.position = 'absolute';
    layer.style.inset = '0';
    layer.style.zIndex = String(order);
    layer.style.pointerEvents = 'none';
    root.appendChild(layer);
    layers.set(id, layer);
    return layer;
  }

  function ensureContainer(screen) {
    if (screen.container) return screen.container;
    const root = getRoot();
    if (!root) return null;
    const ctx = getContext ? getContext() : {};
    let node = null;
    if (screen.def && typeof screen.def.create === 'function') {
      try {
        node = resolveNode(screen.def.create(ctx));
      } catch (e) {
        onLog({ type: 'error', message: `UI create error (${screen.id}): ${e.message}`, time: new Date().toLocaleTimeString() });
      }
    }
    if (!node) {
      node = document.createElement('div');
      node.textContent = screen.id;
    }
    if (!node.id) node.id = screen.id;
    node.dataset.uiScreen = screen.id;
    screen.display = node.style.display === 'none' ? '' : node.style.display;
    node.style.display = 'none';
    node.style.pointerEvents = node.style.pointerEvents || 'auto';
    if (Number.isFinite(screen.def && screen.def.zIndex)) node.style.zIndex = String(screen.def.zIndex);
    const layer = ensureLayer((screen.def && screen.def.layer) || 'default', (screen.def && screen.def.layerOrder) || 0);
    if (layer) layer.appendChild(node);
    screen.container = node;
    return node;
  }

  function isValidForScene(screen, ctx) {
    const def = screen.def || {};
    const validScenes = Array.isArray(def.validScenes) ? def.validScenes : null;
    if (!validScenes || validScenes.length === 0) return true;
    return validScenes.some((scene) => scene === ctx.sceneId || scene === ctx.sceneName);
  }

  function isValidForState(screen, ctx) {
    const def = screen.def || {};
    const validStates = Array.isArray(def.validStates) ? def.validStates : null;
    if (!validStates || validStates.length === 0) return true;
    return validStates.includes(ctx.gameState);
  }

  function shouldShow(screen, ctx) {
    if (!isValidForScene(screen, ctx)) return false;
    if (!isValidForState(screen, ctx)) return false;
    const def = screen.def || {};
    if (typeof def.isVisible === 'function') {
      try {
        return !!def.isVisible(ctx);
      } catch (e) {
        onLog({ type: 'error', message: `UI visibility error (${screen.id}): ${e.message}`, time: new Date().toLocaleTimeString() });
        return false;
      }
    }
    return true;
  }

  function showScreen(screen, ctx) {
    const node = ensureContainer(screen);
    if (!node) return;
    if (screen.fadeTimer) {
      clearTimeout(screen.fadeTimer);
      screen.fadeTimer = null;
    }
    if (!screen.visible) node.style.display = screen.display;
    if (!screen.visible && screen.def && typeof screen.def.show === 'function') {
      try { screen.def.show.call(screen, ctx); }
      catch (e) { onLog({ type: 'error', message: `UI show error (${screen.id}): ${e.message}`, time: new Date().toLocaleTimeString() }); }
    }
    screen.visible = true;
  }

  function hideScreen(screen, ctx) {
    if (!screen.container) {
      screen.visible = false;
      return;
    }
    if (!screen.visible) return;
    if (screen.container.style.display !== 'none') screen.display = screen.container.style.display;
    if (screen.def && typeof screen.def.hide === 'function') {
      try { screen.def.hide.call(screen, ctx); }
      catch (e) { onLog({ type: 'error', message: `UI hide error (${screen.id}): ${e.message}`, time: new Date().toLocaleTimeString() }); }
    }
    if (!screen.fadeTimer) screen.container.style.display = 'none';
    screen.visible = false;
  }

  const api = {
    registerScreen(id, def = {}) {
      if (!id) return null;
      const existing = screens.get(id);
      if (existing && existing.container && existing.container.parentElement) {
        existing.container.parentElement.removeChild(existing.container);
      }
      if (existing && existing.fadeTimer) clearTimeout(existing.fadeTimer);
      const screen = { id, def, container: null, visible: false, fadeTimer: null };
      screens.set(id, screen);
      if (def.createOnRegister !== false) ensureContainer(screen);
      return api;
    },
    unregisterScreen(id) {
      const screen = screens.get(id);
      if (!screen) return;
      if (screen.fadeTimer) clearTimeout(screen.fadeTimer);
      if (screen.container && screen.container.parentElement) screen.container.parentElement.removeChild(screen.container);
      screens.delete(id);
    },
    scheduleFadeHide(id, delay = 200) {
      const screen = screens.get(id);
      if (!screen || !screen.container) return;
      if (screen.fadeTimer) clearTimeout(screen.fadeTimer);
      screen.fadeTimer = setTimeout(() => {
        screen.fadeTimer = null;
        if (!screen.visible && screen.container) screen.container.style.display = 'none';
      }, Math.max(0, delay || 0));
    },
    updateAll(extra = {}) {
      const ctx = { ...(getContext ? getContext() : {}), ...extra };
      screens.forEach((screen) => {
        const visible = shouldShow(screen, ctx);
        if (visible) showScreen(screen, ctx);
        else hideScreen(screen, ctx);
        if (visible && screen.def && typeof screen.def.update === 'function') {
          try { screen.def.update.call(screen, ctx); }
          catch (e) { onLog({ type: 'error', message: `UI update callback error (${screen.id}): ${e.message}`, time: new Date().toLocaleTimeString() }); }
        }
      });
    },
    getScreen(id) {
      const screen = screens.get(id);
      return screen ? (screen.container || null) : null;
    },
    clear() {
      const root = getRoot();
      if (root && root.contains(document.activeElement)) document.activeElement.blur();
      screens.forEach((screen) => {
        if (screen.fadeTimer) clearTimeout(screen.fadeTimer);
        if (screen.container && screen.container.parentElement) {
          screen.container.parentElement.removeChild(screen.container);
        }
      });
      screens.clear();
      layers.forEach((layer) => {
        if (layer.parentElement) layer.parentElement.removeChild(layer);
      });
      layers.clear();
    },
    destroy() {
      api.clear();
    },
  };

  return api;
}
