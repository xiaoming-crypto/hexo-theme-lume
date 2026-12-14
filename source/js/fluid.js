(function () {
  'use strict';

  var TWO_PI = Math.PI * 2;
  var FIXED_DT = 1 / 240;
  var MAX_FRAME_DT = 0.032;
  var reducedMotionQuery = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  var displayTransitionSupport;

  function now() {
    return (window.performance && typeof window.performance.now === 'function')
      ? window.performance.now()
      : Date.now();
  }

  function isFiniteNum(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function prefersReducedMotion() {
    return !!(reducedMotionQuery && reducedMotionQuery.matches);
  }

  function project(velocity, decelerationRate) {
    var rate = isFiniteNum(decelerationRate) ? decelerationRate : 0.998;
    if (rate >= 1 || rate <= 0) return 0;
    return (velocity / 1000) * rate / (1 - rate);
  }

  function rubberband(overshoot, dimension, constant) {
    var c = isFiniteNum(constant) ? constant : 0.55;
    if (!isFiniteNum(dimension) || dimension <= 0 || !isFiniteNum(overshoot)) return 0;
    return (overshoot * dimension * c) / (dimension + c * Math.abs(overshoot));
  }

  function springConstants(damping, response) {
    var d = isFiniteNum(damping) && damping > 0 ? damping : 1.0;
    var r = isFiniteNum(response) && response > 0.02 ? response : 0.34;
    var omega = TWO_PI / r;
    return {
      stiffness: omega * omega,
      dampingCoeff: 2 * d * omega
    };
  }

  function stepAxis(state, dt, precision, velPrecision) {
    var force = -state.stiffness * (state.value - state.target);
    var damp = -state.dampingCoeff * state.velocity;
    var accel = force + damp;
    state.velocity += accel * dt;
    state.value += state.velocity * dt;

    if (
      Math.abs(state.target - state.value) <= precision &&
      Math.abs(state.velocity) <= velPrecision
    ) {
      state.value = state.target;
      state.velocity = 0;
      return true;
    }
    return false;
  }

  function createVelocityTracker(windowMs) {
    var span = isFiniteNum(windowMs) && windowMs > 0 ? windowMs : 100;
    var samples = [];

    function prune(t) {
      var cutoff = t - span;
      while (samples.length > 2 && samples[0].t < cutoff) {
        samples.shift();
      }
    }

    return {
      push: function (x, y, t) {
        var stamp = isFiniteNum(t) ? t : now();
        samples.push({ x: x, y: y, t: stamp });
        prune(stamp);
      },
      get: function () {
        if (samples.length < 2) return { vx: 0, vy: 0 };
        var last = samples[samples.length - 1];
        prune(last.t);
        if (samples.length < 2) return { vx: 0, vy: 0 };

        var first = samples[0];
        var dt = last.t - first.t;
        if (dt < 4 && samples.length >= 2) {
          for (var i = samples.length - 2; i >= 0; i -= 1) {
            if (last.t - samples[i].t >= 4) {
              first = samples[i];
              dt = last.t - first.t;
              break;
            }
          }
        }
        if (dt < 4) return { vx: 0, vy: 0 };
        var scale = 1000 / dt;
        return {
          vx: (last.x - first.x) * scale,
          vy: (last.y - first.y) * scale
        };
      },
      reset: function () {
        samples.length = 0;
      }
    };
  }

  function createSpring(options) {
    var opts = options || {};
    var precision = isFiniteNum(opts.precision) ? opts.precision : 0.25;
    var velPrecision = isFiniteNum(opts.velPrecision) ? opts.velPrecision : 1;
    var onUpdate = typeof opts.onUpdate === 'function' ? opts.onUpdate : null;
    var onRest = typeof opts.onRest === 'function' ? opts.onRest : null;

    var d0 = isFiniteNum(opts.damping) ? opts.damping : 1.0;
    var r0 = isFiniteNum(opts.response) ? opts.response : 0.34;
    var k0 = springConstants(d0, r0);

    var state = {
      value: isFiniteNum(opts.value) ? opts.value : 0,
      target: isFiniteNum(opts.value) ? opts.value : 0,
      velocity: 0,
      stiffness: k0.stiffness,
      dampingCoeff: k0.dampingCoeff
    };

    var rafId = 0;
    var lastTime = 0;
    var destroyed = false;

    function cancelLoop() {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastTime = 0;
    }

    function frame(ts) {
      rafId = 0;
      if (destroyed) return;
      if (!lastTime) lastTime = ts;
      var elapsed = Math.min(MAX_FRAME_DT, Math.max(0.001, (ts - lastTime) / 1000));
      lastTime = ts;

      var remaining = elapsed;
      var settled = false;
      while (remaining > 0) {
        var step = remaining > FIXED_DT ? FIXED_DT : remaining;
        remaining -= step;
        if (stepAxis(state, step, precision, velPrecision)) {
          settled = true;
          break;
        }
      }

      if (onUpdate) onUpdate(state.value, state.velocity);

      if (settled) {
        lastTime = 0;
        if (onRest) onRest(state.value);
      } else {
        rafId = window.requestAnimationFrame(frame);
      }
    }

    function ensureLoop() {
      if (!rafId && !destroyed) {
        lastTime = 0;
        rafId = window.requestAnimationFrame(frame);
      }
    }

    return {
      setTarget: function (nextTarget, config) {
        if (destroyed || !isFiniteNum(nextTarget)) return;
        var cfg = config || {};
        if (isFiniteNum(cfg.damping) || isFiniteNum(cfg.response)) {
          var nextD = isFiniteNum(cfg.damping) ? cfg.damping : d0;
          var nextR = isFiniteNum(cfg.response) ? cfg.response : r0;
          d0 = nextD;
          r0 = nextR;
          var k = springConstants(nextD, nextR);
          state.stiffness = k.stiffness;
          state.dampingCoeff = k.dampingCoeff;
        }
        if (isFiniteNum(cfg.velocity)) {
          state.velocity = cfg.velocity;
        }
        state.target = nextTarget;

        if (cfg.immediate || (prefersReducedMotion() && !cfg.allowReducedMotion)) {
          this.jump(nextTarget, true);
          return;
        }

        if (
          Math.abs(state.target - state.value) <= precision &&
          Math.abs(state.velocity) <= velPrecision
        ) {
          this.jump(nextTarget, true);
          return;
        }
        ensureLoop();
      },
      jump: function (nextValue, fireRest) {
        if (destroyed || !isFiniteNum(nextValue)) return;
        cancelLoop();
        state.value = nextValue;
        state.target = nextValue;
        state.velocity = 0;
        if (onUpdate) onUpdate(state.value, 0);
        if (fireRest && onRest) onRest(state.value);
      },
      stop: function () {
        cancelLoop();
        state.velocity = 0;
        state.target = state.value;
      },
      getValue: function () {
        return state.value;
      },
      getVelocity: function () {
        return state.velocity;
      },
      getTarget: function () {
        return state.target;
      },
      isActive: function () {
        return rafId !== 0;
      },
      destroy: function () {
        destroyed = true;
        cancelLoop();
        state.velocity = 0;
      }
    };
  }

  function createSpring2D(options) {
    var opts = options || {};
    var precision = isFiniteNum(opts.precision) ? opts.precision : 0.25;
    var velPrecision = isFiniteNum(opts.velPrecision) ? opts.velPrecision : 1;
    var onUpdate = typeof opts.onUpdate === 'function' ? opts.onUpdate : null;
    var onRest = typeof opts.onRest === 'function' ? opts.onRest : null;

    var d0 = isFiniteNum(opts.damping) ? opts.damping : 1.0;
    var r0 = isFiniteNum(opts.response) ? opts.response : 0.34;
    var k0 = springConstants(d0, r0);

    var sx = {
      value: isFiniteNum(opts.x) ? opts.x : 0,
      target: isFiniteNum(opts.x) ? opts.x : 0,
      velocity: 0,
      stiffness: k0.stiffness,
      dampingCoeff: k0.dampingCoeff
    };
    var sy = {
      value: isFiniteNum(opts.y) ? opts.y : 0,
      target: isFiniteNum(opts.y) ? opts.y : 0,
      velocity: 0,
      stiffness: k0.stiffness,
      dampingCoeff: k0.dampingCoeff
    };

    var rafId = 0;
    var lastTime = 0;
    var destroyed = false;

    function cancelLoop() {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastTime = 0;
    }

    function frame(ts) {
      rafId = 0;
      if (destroyed) return;
      if (!lastTime) lastTime = ts;
      var elapsed = Math.min(MAX_FRAME_DT, Math.max(0.001, (ts - lastTime) / 1000));
      lastTime = ts;

      var remaining = elapsed;
      var doneX = false;
      var doneY = false;
      while (remaining > 0) {
        var step = remaining > FIXED_DT ? FIXED_DT : remaining;
        remaining -= step;
        doneX = stepAxis(sx, step, precision, velPrecision);
        doneY = stepAxis(sy, step, precision, velPrecision);
        if (doneX && doneY) break;
      }

      if (onUpdate) onUpdate(sx.value, sy.value, sx.velocity, sy.velocity);

      if (doneX && doneY) {
        lastTime = 0;
        if (onRest) onRest(sx.value, sy.value);
      } else {
        rafId = window.requestAnimationFrame(frame);
      }
    }

    function ensureLoop() {
      if (!rafId && !destroyed) {
        lastTime = 0;
        rafId = window.requestAnimationFrame(frame);
      }
    }

    return {
      setTarget: function (tx, ty, config) {
        if (destroyed || !isFiniteNum(tx) || !isFiniteNum(ty)) return;
        var cfg = config || {};
        if (isFiniteNum(cfg.damping) || isFiniteNum(cfg.response)) {
          var nextD = isFiniteNum(cfg.damping) ? cfg.damping : d0;
          var nextR = isFiniteNum(cfg.response) ? cfg.response : r0;
          d0 = nextD;
          r0 = nextR;
          var k = springConstants(nextD, nextR);
          sx.stiffness = k.stiffness;
          sx.dampingCoeff = k.dampingCoeff;
          sy.stiffness = k.stiffness;
          sy.dampingCoeff = k.dampingCoeff;
        }
        if (isFiniteNum(cfg.vx)) sx.velocity = cfg.vx;
        if (isFiniteNum(cfg.vy)) sy.velocity = cfg.vy;
        sx.target = tx;
        sy.target = ty;

        if (cfg.immediate || (prefersReducedMotion() && !cfg.allowReducedMotion)) {
          this.jump(tx, ty, true);
          return;
        }

        var settledX =
          Math.abs(sx.target - sx.value) <= precision &&
          Math.abs(sx.velocity) <= velPrecision;
        var settledY =
          Math.abs(sy.target - sy.value) <= precision &&
          Math.abs(sy.velocity) <= velPrecision;
        if (settledX && settledY) {
          this.jump(tx, ty, true);
          return;
        }
        ensureLoop();
      },
      jump: function (x, y, fireRest) {
        if (destroyed || !isFiniteNum(x) || !isFiniteNum(y)) return;
        cancelLoop();
        sx.value = x;
        sx.target = x;
        sx.velocity = 0;
        sy.value = y;
        sy.target = y;
        sy.velocity = 0;
        if (onUpdate) onUpdate(sx.value, sy.value, 0, 0);
        if (fireRest && onRest) onRest(sx.value, sy.value);
      },
      stop: function () {
        cancelLoop();
        sx.velocity = 0;
        sy.velocity = 0;
        sx.target = sx.value;
        sy.target = sy.value;
      },
      getX: function () { return sx.value; },
      getY: function () { return sy.value; },
      getVx: function () { return sx.velocity; },
      getVy: function () { return sy.velocity; },
      isActive: function () { return rafId !== 0; },
      destroy: function () {
        destroyed = true;
        cancelLoop();
        sx.velocity = 0;
        sy.velocity = 0;
      }
    };
  }

  function setOriginFromTrigger(panelEl, triggerEl, fallback) {
    if (!panelEl) return;
    var fb = fallback || '50% 50%';
    if (!triggerEl || !triggerEl.isConnected || typeof triggerEl.getBoundingClientRect !== 'function') {
      panelEl.style.transformOrigin = fb;
      return;
    }
    var tr = triggerEl.getBoundingClientRect();
    var pr = panelEl.getBoundingClientRect();
    if (!tr.width || !tr.height || !pr.width || !pr.height) {
      panelEl.style.transformOrigin = fb;
      return;
    }
    var tcx = tr.left + tr.width * 0.5;
    var tcy = tr.top + tr.height * 0.5;
    var px = clamp(((tcx - pr.left) / pr.width) * 100, 6, 94);
    var py = clamp(((tcy - pr.top) / pr.height) * 100, 6, 94);
    panelEl.style.transformOrigin = px.toFixed(1) + '% ' + py.toFixed(1) + '%';
  }

  function canTransitionDisplay() {
    if (displayTransitionSupport !== undefined) return displayTransitionSupport;
    if (
      !window.CSS ||
      typeof window.CSS.supports !== 'function' ||
      !window.CSS.supports('transition-behavior', 'allow-discrete') ||
      !document.body
    ) {
      return false;
    }
    try {
      var probe = document.createElement('div');
      probe.style.cssText = 'position:fixed;top:-9999px;pointer-events:none;transition:display 1s allow-discrete !important;display:block;';
      document.body.appendChild(probe);
      window.getComputedStyle(probe).display;
      probe.style.display = 'none';
      displayTransitionSupport = window.getComputedStyle(probe).display === 'block';
      probe.remove();
      return displayTransitionSupport;
    } catch (error) {
      displayTransitionSupport = false;
      return false;
    }
  }

  function supportsTopLayerExit() {
    return !!(
      window.CSS &&
      typeof window.CSS.supports === 'function' &&
      window.CSS.supports('overlay', 'auto') &&
      canTransitionDisplay()
    );
  }

  function openTopLayer(dialog, triggerEl, panelEl, fallbackOrigin) {
    if (!dialog) return;
    dialog.__lumeTopSeq = (dialog.__lumeTopSeq || 0) + 1;
    dialog.removeAttribute('data-closing');
    if (!dialog.open && typeof dialog.showModal === 'function') {
      dialog.showModal();
    }
    setOriginFromTrigger(panelEl || dialog, triggerEl, fallbackOrigin);
  }

  function closeTopLayer(dialog, onClosed) {
    if (!dialog || !dialog.open) {
      if (typeof onClosed === 'function') onClosed();
      return;
    }

    var seq = (dialog.__lumeTopSeq || 0) + 1;
    dialog.__lumeTopSeq = seq;

    if (supportsTopLayerExit()) {
      dialog.removeAttribute('data-closing');
      dialog.close();
      if (typeof onClosed === 'function') onClosed();
      return;
    }

    dialog.setAttribute('data-closing', '');
    void dialog.offsetWidth;

    var done = false;
    var safetyTimer = null;
    function finish() {
      if (done) return;
      done = true;
      if (safetyTimer) {
        window.clearTimeout(safetyTimer);
        safetyTimer = null;
      }
      if (dialog.__lumeTopSeq !== seq || !dialog.hasAttribute('data-closing')) return;
      dialog.removeAttribute('data-closing');
      if (dialog.open && typeof dialog.close === 'function') dialog.close();
      if (typeof onClosed === 'function') onClosed();
    }

    var anims = typeof dialog.getAnimations === 'function'
      ? dialog.getAnimations({ subtree: true })
      : [];

    if (!anims || !anims.length) {
      finish();
      return;
    }

    safetyTimer = window.setTimeout(finish, 600);
    var remaining = anims.length;
    function oneDone() {
      remaining -= 1;
      if (remaining <= 0) finish();
    }
    for (var i = 0; i < anims.length; i += 1) {
      var fin = anims[i] && anims[i].finished;
      if (fin && typeof fin.then === 'function') {
        fin.then(oneDone, oneDone);
      } else {
        oneDone();
      }
    }
  }

  function haptic(kind) {
    if (prefersReducedMotion()) return;
    if (!window.navigator || typeof window.navigator.vibrate !== 'function') return;
    var pattern = kind === 'success' ? [8, 28, 12] : (kind === 'snap' ? 10 : 8);
    try {
      window.navigator.vibrate(pattern);
    } catch (error) {
      /* ignore */
    }
  }

  window.LumeFluid = {
    prefersReducedMotion: prefersReducedMotion,
    project: project,
    rubberband: rubberband,
    createVelocityTracker: createVelocityTracker,
    createSpring: createSpring,
    createSpring2D: createSpring2D,
    setOriginFromTrigger: setOriginFromTrigger,
    canTransitionDisplay: canTransitionDisplay,
    supportsTopLayerExit: supportsTopLayerExit,
    openTopLayer: openTopLayer,
    closeTopLayer: closeTopLayer,
    haptic: haptic
  };
})();
