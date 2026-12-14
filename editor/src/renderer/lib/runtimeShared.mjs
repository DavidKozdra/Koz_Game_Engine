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
