import { getRival, getDrill } from '../config/content.js';

export function createHud() {
  const elHudTop = document.getElementById('hud-top');
  const elSbTag = document.getElementById('sb-tag');
  const elSbTitle = document.getElementById('sb-title');
  const elDotP = document.getElementById('dot-player');
  const elDotA = document.getElementById('dot-ai');
  const elNameP = document.getElementById('name-player');
  const elNameA = document.getElementById('name-ai');
  const elSetsP = document.getElementById('sets-player');
  const elSetsA = document.getElementById('sets-ai');
  const elPtsP = document.getElementById('pts-player');
  const elPtsA = document.getElementById('pts-ai');
  const elRally = document.getElementById('hud-rally');
  const elSpeed = document.getElementById('hud-speed');
  const elToast = document.getElementById('toast');
  const elPromptBar = document.getElementById('prompt-bar');
  const elReticle = document.getElementById('fp-reticle');
  const elPlayControls = document.getElementById('play-controls');
  const elServeHint = document.getElementById('serve-hint');
  const elGestureHint = document.getElementById('gesture-hint');
  const elBanner = document.getElementById('broadcast-banner');
  const elBannerKicker = document.getElementById('bb-kicker');
  const elBannerVerdict = document.getElementById('bb-verdict');
  const elBannerSub = document.getElementById('bb-sub');
  const swipeCanvas = document.getElementById('swipe-canvas');
  const sCtx = swipeCanvas ? swipeCanvas.getContext('2d') : null;

  let toastTimer = null;
  const trailPts = [];

  function resizeSwipeCanvas() {
    if (!swipeCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    swipeCanvas.width = Math.floor(window.innerWidth * dpr);
    swipeCanvas.height = Math.floor(window.innerHeight * dpr);
    if (sCtx) sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeSwipeCanvas();
  window.addEventListener('resize', resizeSwipeCanvas);

  function addSwipePoint(x, y) {
    trailPts.push({ x, y, life: 1.0 });
    if (trailPts.length > 22) trailPts.shift();
  }

  function renderSwipeTrail(dt) {
    if (!sCtx || !swipeCanvas) return;
    sCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    if (trailPts.length < 2) {
      if (trailPts.length === 1) {
        trailPts[0].life -= dt * 4.5;
        if (trailPts[0].life <= 0) trailPts.length = 0;
      }
      return;
    }
    for (let i = trailPts.length - 1; i >= 0; i--) {
      trailPts[i].life -= dt * 4.2;
      if (trailPts[i].life <= 0) trailPts.splice(i, 1);
    }
    for (let i = 1; i < trailPts.length; i++) {
      const p0 = trailPts[i - 1];
      const p1 = trailPts[i];
      const alpha = Math.max(0, Math.min(1, p1.life));
      const frac = i / Math.max(1, trailPts.length - 1);
      sCtx.beginPath();
      sCtx.moveTo(p0.x, p0.y);
      sCtx.lineTo(p1.x, p1.y);
      sCtx.strokeStyle = `rgba(110, 231, 183, ${alpha * 0.85})`;
      sCtx.lineWidth = 2.5 + frac * 7.5;
      sCtx.lineCap = 'round';
      sCtx.stroke();
    }
  }

  function showToast(text, cls = '', duration = 1350) {
    elToast.textContent = text;
    elToast.className = `toast show${cls ? ' ' + cls : ''}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elToast.classList.remove('show'), duration);
  }

  function clearPrompts() {
    elPromptBar.innerHTML = '';
  }

  function showPrompts(buttons) {
    elPromptBar.innerHTML = '';
    buttons.forEach(({ label, cls, onClick }) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `action-chip ${cls || ''}`;
      b.textContent = label;
      b.addEventListener('click', e => {
        e.stopPropagation();
        onClick();
      });
      elPromptBar.appendChild(b);
    });
  }

  function showBanner(kicker, verdict, sub, verdictCls = '') {
    elBannerKicker.textContent = kicker;
    elBannerVerdict.textContent = verdict;
    elBannerVerdict.className = `bb-verdict ${verdictCls}`;
    elBannerSub.textContent = sub || '';
    elBanner.classList.add('show');
  }

  function hideBanner() {
    elBanner.classList.remove('show');
  }

  function updateScoreboard(state, jumbotron) {
    if (state.drill.active) {
      const dCfg = getDrill(state.drill.id);
      elSbTag.textContent = '特訓';
      elSbTag.className = 'sb-tag drill';
      elSbTitle.textContent = dCfg.name;
      elNameP.textContent = '得分';
      elPtsP.textContent = state.drill.score;
      elSetsP.textContent = `x${Math.max(1, state.drill.combo)}`;
      elNameA.textContent = '進度';
      elPtsA.textContent = `${state.drill.shotsCompleted}/${state.drill.goalShots}`;
      elSetsA.textContent = 'MAX ' + state.drill.bestCombo;
      elDotP.classList.add('serving');
      elDotA.classList.remove('serving');
      elRally.textContent = state.drill.combo;
    } else {
      const rival = getRival(state.selectedRivalId);
      elSbTag.textContent = state.matchType === 'pvp' ? 'PvP' : (state.matchType === 'career' ? '生涯' : `${state.settings.targetPoints}分`);
      elSbTag.className = `sb-tag${state.matchType === 'pvp' ? ' pvp' : ''}`;
      elSbTitle.textContent = state.matchType === 'pvp' && state.pvp.roomId ? `ROOM ${state.pvp.roomId}` : `挑戰鷹眼 · 剩 ${state.challengesLeft}`;
      elNameP.textContent = state.matchType === 'pvp' ? state.settings.playerName : 'YOU';
      elNameA.textContent = state.matchType === 'pvp' ? state.opponentName : rival.name;
      elSetsP.textContent = state.sets.player;
      elSetsA.textContent = state.sets.ai;
      elPtsP.textContent = state.score.player;
      elPtsA.textContent = state.score.ai;
      elDotP.classList.toggle('serving', state.server === 'player');
      elDotA.classList.toggle('serving', state.server === 'ai');
      elRally.textContent = state.rallyCount;
    }

    elSpeed.textContent = `${state.lastSpeedKmh} km/h`;
    elSpeed.classList.toggle('hot', state.lastSpeedKmh >= 260);

    if (jumbotron) {
      jumbotron.update({
        pPts: state.drill.active ? state.drill.score : state.score.player,
        aPts: state.drill.active ? state.drill.shotsCompleted : state.score.ai,
        pSets: state.sets.player,
        aSets: state.sets.ai,
        speedKmh: state.lastSpeedKmh,
        pName: state.matchType === 'pvp' ? state.settings.playerName : 'YOU',
        aName: state.drill.active ? 'DRILL' : state.opponentName,
        callout: state.mode === 'hawkeye' ? 'HAWK-EYE REVIEW' : (state.mode === 'replay' ? 'SLOW-MO REPLAY' : 'LIVE MATCH')
      });
    }
  }

  function setGameplayVisible(visible, isFirstPerson) {
    elHudTop.classList.toggle('hidden', !visible);
    elPlayControls.classList.toggle('show', visible);
    elReticle.style.display = visible && isFirstPerson ? 'block' : 'none';
  }

  function updateReticle(strikeInfo, incomingT, active) {
    if (!active) {
      elReticle.className = 'fp-reticle';
      return;
    }
    if (strikeInfo.inRange && strikeInfo.grade === 'perfect') {
      elReticle.className = 'fp-reticle sweet';
    } else if (strikeInfo.inRange) {
      elReticle.className = 'fp-reticle ready';
    } else if (incomingT > 0 && incomingT < 0.72) {
      elReticle.className = 'fp-reticle approaching';
    } else {
      elReticle.className = 'fp-reticle';
    }
  }

  function setServeHint(show) {
    elServeHint.classList.toggle('show', show);
  }

  function fadeGestureHint() {
    if (elGestureHint) elGestureHint.style.opacity = '0';
  }

  return {
    addSwipePoint,
    renderSwipeTrail,
    showToast,
    showPrompts,
    clearPrompts,
    showBanner,
    hideBanner,
    updateScoreboard,
    setGameplayVisible,
    updateReticle,
    setServeHint,
    fadeGestureHint
  };
}
