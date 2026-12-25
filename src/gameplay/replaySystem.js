/**
 * Ring-buffer match recorder (last 3.4s @ ~60Hz) for:
 *  1. Instant Slow-Motion Multi-Angle Winner Replay
 *  2. Exact Hawk-Eye 3D Laser Trajectory Reconstruction!
 */
const MAX_FRAMES = 220;

export function createReplaySystem() {
  let frames = [];
  let currentShotArc = [];
  let playing = false;
  let playbackIdx = 0;
  let savedSnapshot = null;

  function clear() {
    frames = [];
    currentShotArc = [];
    playing = false;
    playbackIdx = 0;
  }

  function startNewShotArc(x, y, z) {
    currentShotArc = [{ x, y, z }];
  }

  function pushFrame(state) {
    if (playing) return;
    const s = state.shuttle;
    const p = state.player;
    const a = state.ai;

    if (s.active) {
      const last = currentShotArc[currentShotArc.length - 1];
      if (!last || Math.hypot(s.x - last.x, s.y - last.y, s.z - last.z) > 0.08) {
        currentShotArc.push({ x: s.x, y: s.y, z: s.z });
        if (currentShotArc.length > 140) currentShotArc.shift();
      }
    }

    frames.push({
      sx: s.x, sy: s.y, sz: s.z,
      svx: s.vx, svy: s.vy, svz: s.vz,
      sActive: s.active, sStyle: s.trailStyle, sSpin: s.spin,
      px: p.x, py: p.y, pz: p.z,
      pSwing: p.swingTimer, pSwingDur: p.swingDur, pSwingType: p.swingType,
      ax: a.x, ay: a.y, az: a.z,
      aSwing: a.swingTimer, aSwingDur: a.swingDur, aSwingType: a.swingType
    });
    if (frames.length > MAX_FRAMES) frames.shift();
  }

  function getLastShotArc() {
    return currentShotArc.slice();
  }

  function canReplay() {
    return frames.length >= 25;
  }

  function beginReplay(state) {
    if (frames.length < 25) return false;
    savedSnapshot = {
      px: state.player.x, py: state.player.y, pz: state.player.z,
      ax: state.ai.x, ay: state.ai.y, az: state.ai.z,
      sx: state.shuttle.x, sy: state.shuttle.y, sz: state.shuttle.z,
      sActive: state.shuttle.active
    };
    playing = true;
    // Start ~2.6s back so replay tightly showcases the winning exchange
    playbackIdx = Math.max(0, frames.length - 160);
    return true;
  }

  function stepReplay(state, dt, speed = 0.34) {
    if (!playing || frames.length === 0) return false;
    playbackIdx += dt * 60 * speed;
    if (playbackIdx >= frames.length - 1) {
      endReplay(state);
      return false;
    }
    const f = frames[Math.floor(playbackIdx)];
    state.shuttle.x = f.sx; state.shuttle.y = f.sy; state.shuttle.z = f.sz;
    state.shuttle.vx = f.svx; state.shuttle.vy = f.svy; state.shuttle.vz = f.svz;
    state.shuttle.active = f.sActive; state.shuttle.trailStyle = f.sStyle; state.shuttle.spin = f.sSpin;
    state.player.x = f.px; state.player.y = f.py; state.player.z = f.pz;
    state.player.swingTimer = f.pSwing; state.player.swingDur = f.pSwingDur; state.player.swingType = f.pSwingType;
    state.ai.x = f.ax; state.ai.y = f.ay; state.ai.z = f.az;
    state.ai.swingTimer = f.aSwing; state.ai.swingDur = f.aSwingDur; state.ai.swingType = f.aSwingType;
    return true;
  }

  function endReplay(state) {
    playing = false;
    if (savedSnapshot) {
      state.player.x = savedSnapshot.px; state.player.y = savedSnapshot.py; state.player.z = savedSnapshot.pz;
      state.ai.x = savedSnapshot.ax; state.ai.y = savedSnapshot.ay; state.ai.z = savedSnapshot.az;
      state.shuttle.x = savedSnapshot.sx; state.shuttle.y = savedSnapshot.sy; state.shuttle.z = savedSnapshot.sz;
      state.shuttle.active = savedSnapshot.sActive;
      savedSnapshot = null;
    }
  }

  return {
    clear,
    startNewShotArc,
    pushFrame,
    getLastShotArc,
    canReplay,
    beginReplay,
    stepReplay,
    endReplay,
    isPlaying: () => playing
  };
}
