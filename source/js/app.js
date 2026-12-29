(function () {
  'use strict';

  var root = document.documentElement;
  var body = document.body;
  var motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var reduceMotion = motionQuery.matches;

  var flags = {
    router: root.getAttribute('data-router') !== 'false',
    viewTransitions: root.getAttribute('data-view-transitions') !== 'false',
    reveal: root.getAttribute('data-reveal-motion') !== 'false',
    parallax: root.getAttribute('data-parallax') !== 'false',
    codeLineNumbers: root.getAttribute('data-code-line-numbers') !== 'false',
    codeWrap: root.getAttribute('data-code-wrap') === 'true',
    codeCollapseLines: Number(root.getAttribute('data-code-collapse-lines')) || 0,
    codeCollapseHeight: Number(root.getAttribute('data-code-collapse-height')) || 360,
    mathEnable: root.getAttribute('data-math-enable') !== 'false',
    mermaidEnable: root.getAttribute('data-mermaid-enable') !== 'false'
  };

  function $(selector, scope) {
    return (scope || document).querySelector(selector);
  }

  function $$(selector, scope) {
    return Array.prototype.slice.call((scope || document).querySelectorAll(selector));
  }

  function wait(ms) {
    return new Promise(function (resolve) {
      window.setTimeout(resolve, ms);
    });
  }

  function yieldToMain(fn) {
    if (typeof window.scheduler !== 'undefined' && typeof window.scheduler.yield === 'function') {
      window.scheduler.yield().then(fn);
    } else {
      window.setTimeout(fn, 0);
    }
  }

  function label(name, fallback) {
    var value = root.getAttribute('data-label-' + name);
    return value || fallback;
  }

  var clamp = function (value, min, max) {
    return Math.min(max, Math.max(min, value));
  };

  function fluid() {
    return window.LumeFluid || null;
  }

  var loadedStyles = new Set();
  var scriptPromises = new Map();

  function loadExternalStyle(href) {
    if (!href || loadedStyles.has(href)) return;
    var existing = document.querySelector('link[href="' + href + '"]');
    if (existing) {
      loadedStyles.add(href);
      return;
    }
    loadedStyles.add(href);
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    document.head.appendChild(link);
  }

  function loadExternalScript(src) {
    if (!src) return Promise.reject(new Error('Missing script URL'));
    if (scriptPromises.has(src)) return scriptPromises.get(src);
    var promise = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.onload = function () {
        resolve();
      };
      script.onerror = function () {
        scriptPromises.delete(src);
        reject(new Error('Failed to load ' + src));
      };
      document.head.appendChild(script);
    });
    scriptPromises.set(src, promise);
    return promise;
  }

  var toastState = {
    timer: 0,
    hideTimer: 0,
    bound: false,
    spring: null,
    tracker: null,
    duration: 2200,
    dragging: false,
    startY: 0,
    baseY: 0,
    y: 0
  };

  function renderToastOffset(el, y) {
    toastState.y = y;
    var opacity = clamp(1 - Math.max(0, y) / 76, 0.15, 1);
    el.style.transform = 'translate3d(-50%, ' + y.toFixed(1) + 'px, 0) scale(1)';
    el.style.opacity = opacity.toFixed(3);
  }

  function finishToastHide(el) {
    window.clearTimeout(toastState.timer);
    window.clearTimeout(toastState.hideTimer);
    if (toastState.spring) toastState.spring.stop();
    toastState.dragging = false;
    toastState.y = 0;
    el.classList.remove('is-on', 'is-dragging');
    el.style.transform = '';
    el.style.opacity = '';
    el.hidden = true;
  }

  function scheduleToastAutoHide(el, ms) {
    window.clearTimeout(toastState.timer);
    window.clearTimeout(toastState.hideTimer);
    toastState.timer = window.setTimeout(function () {
      el.style.transform = '';
      el.style.opacity = '';
      el.classList.remove('is-on');
      toastState.hideTimer = window.setTimeout(function () {
        if (!el.classList.contains('is-on')) finishToastHide(el);
      }, 220);
    }, ms || toastState.duration);
  }

  function bindToastDrag(el) {
    if (toastState.bound) return;
    toastState.bound = true;
    var F = fluid();
    toastState.tracker = F ? F.createVelocityTracker(100) : null;
    toastState.spring = F ? F.createSpring({
      value: 0,
      damping: 0.84,
      response: 0.26,
      precision: 0.3,
      onUpdate: function (y) {
        renderToastOffset(el, y);
      },
      onRest: function (y) {
        if (y > 20) finishToastHide(el);
      }
    }) : null;

    el.addEventListener('pointerdown', function (event) {
      if (event.button !== 0 || !el.classList.contains('is-on')) return;
      window.clearTimeout(toastState.timer);
      window.clearTimeout(toastState.hideTimer);
      if (toastState.spring) toastState.spring.stop();
      toastState.dragging = true;
      toastState.startY = event.clientY;
      toastState.baseY = toastState.y || 0;
      if (toastState.tracker) {
        toastState.tracker.reset();
        toastState.tracker.push(event.clientX, event.clientY, window.performance ? performance.now() : Date.now());
      }
      el.classList.add('is-dragging');
      try {
        el.setPointerCapture(event.pointerId);
      } catch (error) {
        /* ignore */
      }
    });

    el.addEventListener('pointermove', function (event) {
      if (!toastState.dragging) return;
      var dy = event.clientY - toastState.startY;
      var raw = toastState.baseY + dy;
      var nextY = raw < 0 && F ? F.rubberband(raw, 64, 0.4) : raw;
      if (toastState.tracker) {
        toastState.tracker.push(event.clientX, event.clientY, window.performance ? performance.now() : Date.now());
      }
      renderToastOffset(el, nextY);
    });

    var endToastDrag = function () {
      if (!toastState.dragging) return;
      toastState.dragging = false;
      el.classList.remove('is-dragging');
      var v = toastState.tracker ? toastState.tracker.get() : { vx: 0, vy: 0 };
      var curY = toastState.y;
      var projected = curY + (F ? F.project(v.vy, 0.99) : 0);
      if (projected > 28 || curY > 24) {
        if (F) F.haptic('snap');
        if (toastState.spring) {
          toastState.spring.setTarget(Math.max(48, curY + 34), {
            damping: 1.0,
            response: 0.22,
            velocity: Math.max(v.vy, 240)
          });
        } else {
          finishToastHide(el);
        }
      } else {
        if (toastState.spring) {
          toastState.spring.setTarget(0, { damping: 0.84, response: 0.26, velocity: v.vy });
        } else {
          renderToastOffset(el, 0);
        }
        scheduleToastAutoHide(el, toastState.duration);
      }
    };

    el.addEventListener('pointerup', endToastDrag);
    el.addEventListener('pointercancel', endToastDrag);
  }

  function showToast(message, duration) {
    var el = $('[data-toast]');
    if (!el || !message) return;
    window.clearTimeout(toastState.timer);
    window.clearTimeout(toastState.hideTimer);
    bindToastDrag(el);
    if (toastState.spring) toastState.spring.stop();
    toastState.dragging = false;
    toastState.y = 0;
    toastState.duration = duration || 2200;
    el.classList.remove('is-dragging');
    el.style.transform = '';
    el.style.opacity = '';
    el.textContent = message;
    el.hidden = false;
    window.requestAnimationFrame(function () {
      el.classList.add('is-on');
    });
    scheduleToastAutoHide(el, toastState.duration);
  }

  var scrollState = {
    y: 0,
    lastY: 0,
    ticking: false,
    hero: null,
    cover: null,
    header: null,
    toTop: null,
    ring: null,
    readBar: null,
    article: null,
    menuOpen: false,
    isScrolled: null,
    isHidden: null,
    toTopOn: null,
    readActive: null,
    lastRing: '',
    lastReadScale: '',
    lastHeroP: '',
    lastCoverPy: '',
    metricsDirty: true,
    docHeight: 0,
    vh: 0,
    articleTop: 0,
    articleHeight: 0,
    heroTop: 0,
    heroHeight: 0,
    coverTop: 0,
    coverHeight: 0,
    booted: false
  };

  /* Theme ---------------------------------------------------- */
  function readStoredTheme() {
    try {
      return window.localStorage.getItem('lume-theme');
    } catch (error) {
      return null;
    }
  }

  function storeTheme(theme) {
    try {
      window.localStorage.setItem('lume-theme', theme);
    } catch (error) {
      /* ignore */
    }
  }

  function clearStoredTheme() {
    try {
      window.localStorage.removeItem('lume-theme');
    } catch (error) {
      /* ignore */
    }
  }

  function systemTheme() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }

  function currentTheme() {
    return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function syncThemeButton(theme) {
    var button = $('[data-theme-toggle]');
    if (button) button.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
  }

  function syncThemeColor(theme) {
    var color = theme === 'dark' ? '#0b0b0d' : '#f8f8f6';
    $$('meta[name="theme-color"]').forEach(function (meta) {
      meta.setAttribute('content', color);
    });
  }

  function setTheme(theme, silent) {
    root.setAttribute('data-theme', theme);
    root.style.colorScheme = theme;
    syncThemeButton(theme);
    syncThemeColor(theme);
    if (!silent) storeTheme(theme);
    if (typeof rerenderMermaid === 'function') rerenderMermaid(theme);
  }

  var themeChangeTimer = 0;

  function toggleTheme() {
    window.clearTimeout(themeChangeTimer);
    themeChangeTimer = 0;
    if (activeViewTransition) {
      try {
        if (typeof activeViewTransition.skipTransition === 'function') {
          activeViewTransition.skipTransition();
        }
      } catch (error) {
        /* ignore */
      }
      activeViewTransition = null;
    }
    root.classList.remove('nav-vt', 'theme-vt', 'theme-vt--fade');

    var F = fluid();
    if (F) F.haptic('tap');

    var next = currentTheme() === 'dark' ? 'light' : 'dark';
    var scheme = root.getAttribute('data-scheme') || 'auto';
    var matchSystem = scheme === 'auto' && next === systemTheme();
    var apply = function () {
      if (matchSystem) {
        clearStoredTheme();
        setTheme(next, true);
      } else {
        setTheme(next, false);
      }
    };

    var runInstantFallback = function () {
      root.classList.add('is-theme-changing');
      apply();
      var myToken = ++themeChangeTimer;
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(function () {
          if (themeChangeTimer === myToken) {
            root.classList.remove('is-theme-changing');
            themeChangeTimer = 0;
          }
        });
      });
    };

    if (!reduceMotion && typeof document.startViewTransition === 'function') {
      root.classList.add('is-theme-changing', 'theme-vt', 'theme-vt--fade');
      try {
        var transition = document.startViewTransition(apply);
        activeViewTransition = transition;
        if (transition.ready && typeof transition.ready.catch === 'function') {
          transition.ready.catch(function () {});
        }
        if (transition.updateCallbackDone && typeof transition.updateCallbackDone.catch === 'function') {
          transition.updateCallbackDone.catch(function () {});
        }
        transition.finished
          .catch(function () {})
          .then(function () {
            if (activeViewTransition === transition) activeViewTransition = null;
            root.classList.remove('theme-vt', 'theme-vt--fade', 'is-theme-changing');
          });
      } catch (error) {
        activeViewTransition = null;
        root.classList.remove('theme-vt', 'theme-vt--fade');
        runInstantFallback();
      }
    } else {
      runInstantFallback();
    }
  }

  function initTheme() {
    var button = $('[data-theme-toggle]');
    syncThemeButton(currentTheme());
    syncThemeColor(currentTheme());
    if (button) {
      button.addEventListener('click', toggleTheme);
    }

    var scheme = root.getAttribute('data-scheme') || 'auto';
    if (scheme === 'auto' && window.matchMedia) {
      var schemeMedia = window.matchMedia('(prefers-color-scheme: dark)');
      if (typeof schemeMedia.addEventListener === 'function') {
        schemeMedia.addEventListener('change', function (event) {
          if (!readStoredTheme()) setTheme(event.matches ? 'dark' : 'light', true);
        });
      }
    }
  }

  /* Scroll: progress, header, hero, cover, to-top ------------- */
  function markLayoutMetricsDirty(shouldSchedule) {
    scrollState.metricsDirty = true;
    tocState.topsDirty = true;
    if (shouldSchedule && scrollState.booted) requestScrollUpdate();
  }

  function measureScrollMetrics(y, vh) {
    scrollState.vh = vh;
    scrollState.docHeight = root.scrollHeight;
    if (scrollState.article) {
      var articleRect = scrollState.article.getBoundingClientRect();
      scrollState.articleTop = articleRect.top + y;
      scrollState.articleHeight = Math.max(1, articleRect.height || scrollState.article.offsetHeight);
    } else {
      scrollState.articleTop = 0;
      scrollState.articleHeight = 0;
    }
    if (scrollState.hero) {
      var heroRect = scrollState.hero.getBoundingClientRect();
      scrollState.heroTop = heroRect.top + y;
      scrollState.heroHeight = heroRect.height;
    } else {
      scrollState.heroTop = 0;
      scrollState.heroHeight = 0;
    }
    if (scrollState.cover) {
      var coverRect = scrollState.cover.getBoundingClientRect();
      scrollState.coverTop = coverRect.top + y;
      scrollState.coverHeight = coverRect.height;
    } else {
      scrollState.coverTop = 0;
      scrollState.coverHeight = 0;
    }
    scrollState.metricsDirty = false;
  }

  function refreshScrollTargets() {
    scrollState.hero = $('[data-hero]');
    var cover = $('[data-post-cover] .post-cover__frame');
    scrollState.cover = cover;
    scrollState.readBar = $('[data-read-progress]');
    scrollState.article = $('[data-article]');
    scrollState.isScrolled = null;
    scrollState.isHidden = null;
    scrollState.toTopOn = null;
    scrollState.readActive = null;
    scrollState.lastRing = '';
    scrollState.lastReadScale = '';
    scrollState.lastHeroP = '';
    scrollState.lastCoverPy = '';
    scrollState.metricsDirty = true;
    scrollState.docHeight = 0;
    scrollState.articleTop = 0;
    scrollState.articleHeight = 0;
    scrollState.heroTop = 0;
    scrollState.heroHeight = 0;
    scrollState.coverTop = 0;
    scrollState.coverHeight = 0;
  }

  function updateScroll() {
    /* Phase 1: measure cached layout geometry only when dirty, then compute purely arithmetically. */
    var y = window.pageYOffset || 0;
    var vh = window.innerHeight || root.clientHeight || 800;
    var deferMetrics = y === 0 && !scrollState.booted;
    if (!deferMetrics && (scrollState.metricsDirty || scrollState.vh !== vh)) {
      measureScrollMetrics(y, vh);
    }
    var docHeight = deferMetrics ? vh : (scrollState.docHeight || vh);
    var max = Math.max(1, docHeight - vh);
    var ratio = clamp(y / max, 0, 1);

    var readScale = 'scaleX(0)';
    var hasArticle = !!(scrollState.readBar && scrollState.article && scrollState.articleHeight > 0);
    if (hasArticle) {
      var readStart = Math.max(0, scrollState.articleTop - vh * 0.25);
      var readEnd = Math.max(readStart + 1, scrollState.articleTop + scrollState.articleHeight - vh * 0.72);
      var readRatio = clamp((y - readStart) / (readEnd - readStart), 0, 1);
      readScale = 'scaleX(' + readRatio.toFixed(4) + ')';
    }

    var nextHeroP = '';
    if (scrollState.hero && scrollState.heroHeight > 0 && flags.parallax && !reduceMotion) {
      var heroTopRel = scrollState.heroTop - y;
      var heroBottomRel = heroTopRel + scrollState.heroHeight;
      if (heroBottomRel > 0 && heroTopRel < vh) {
        nextHeroP = clamp(-heroTopRel / (scrollState.heroHeight * 0.92), 0, 1).toFixed(3);
      }
    }

    var nextCoverPy = '';
    if (scrollState.cover && scrollState.coverHeight > 0 && flags.parallax && !reduceMotion) {
      var coverTopRel = scrollState.coverTop - y;
      var coverBottomRel = coverTopRel + scrollState.coverHeight;
      if (coverBottomRel > 0 && coverTopRel < vh) {
        var cp = (coverTopRel + scrollState.coverHeight / 2 - vh / 2) / vh;
        nextCoverPy = (cp * -16).toFixed(1) + 'px';
      }
    }

    var toReveal = (!deferMetrics && revealPending.length) ? collectPendingReveals(vh) : [];
    var nextTocHeading = (!deferMetrics && tocState.headings.length) ? findActiveTOCHeading(y, vh, docHeight) : undefined;

    /* Phase 2: apply all dirty-checked DOM writes in one pass. */
    if (scrollState.header) {
      var nextScrolled = y > 8;
      if (scrollState.isScrolled !== nextScrolled) {
        scrollState.isScrolled = nextScrolled;
        scrollState.header.classList.toggle('is-scrolled', nextScrolled);
      }
      var nextHidden = scrollState.isHidden === true;
      if (!scrollState.menuOpen && y > 220 && y > scrollState.lastY + 4) {
        nextHidden = true;
      } else if (y < scrollState.lastY - 4 || y < 120 || scrollState.menuOpen) {
        nextHidden = false;
      }
      if (scrollState.isHidden !== nextHidden) {
        scrollState.isHidden = nextHidden;
        scrollState.header.classList.toggle('is-hidden', nextHidden);
      }
    }

    if (scrollState.readBar) {
      var activeReadBar = !!scrollState.article;
      if (scrollState.readActive !== activeReadBar) {
        scrollState.readActive = activeReadBar;
        scrollState.readBar.classList.toggle('is-active', activeReadBar);
      }
      if (scrollState.lastReadScale !== readScale) {
        scrollState.lastReadScale = readScale;
        scrollState.readBar.style.transform = readScale;
      }
    }

    if (scrollState.toTop) {
      var nextToTop = ratio > 0.06;
      if (scrollState.toTopOn !== nextToTop) {
        scrollState.toTopOn = nextToTop;
        scrollState.toTop.classList.toggle('is-on', nextToTop);
      }
    }

    if (scrollState.ring) {
      var nextRing = (119.4 * (1 - ratio)).toFixed(2);
      if (scrollState.lastRing !== nextRing) {
        scrollState.lastRing = nextRing;
        scrollState.ring.style.strokeDashoffset = nextRing;
      }
    }

    if (nextHeroP !== '' && scrollState.lastHeroP !== nextHeroP) {
      scrollState.lastHeroP = nextHeroP;
      scrollState.hero.style.setProperty('--p', nextHeroP);
    }

    if (nextCoverPy !== '' && scrollState.lastCoverPy !== nextCoverPy) {
      scrollState.lastCoverPy = nextCoverPy;
      scrollState.cover.style.setProperty('--py', nextCoverPy);
    }

    if (toReveal.length) applyPendingReveals(toReveal);

    if (nextTocHeading !== undefined && nextTocHeading !== tocState.activeHeading) {
      tocActivate(nextTocHeading);
    }

    scrollState.y = y;
    scrollState.lastY = y;
    scrollState.ticking = false;
  }

  function requestScrollUpdate() {
    if (scrollState.ticking) return;
    scrollState.ticking = true;
    window.requestAnimationFrame(updateScroll);
  }

  function initScroll() {
    scrollState.header = $('[data-header]');
    scrollState.toTop = $('[data-to-top]');
    scrollState.ring = $('[data-to-top-ring]');
    scrollState.readBar = $('[data-read-progress]');
    scrollState.article = $('[data-article]');
    window.addEventListener('scroll', requestScrollUpdate, { passive: true });
    window.addEventListener('resize', requestScrollUpdate, { passive: true });
  }

  /* Reveal --------------------------------------------------- */
  var revealObserver = null;
  var revealPending = [];

  function removePendingReveal(element) {
    var idx = revealPending.indexOf(element);
    if (idx !== -1) revealPending.splice(idx, 1);
  }

  function clearInstantReveal(elements) {
    if (!elements || !elements.length) return;
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        elements.forEach(function (element) {
          element.classList.remove('is-instant');
        });
      });
    });
  }

  function revealAll(scope) {
    var area = scope || document;
    var instantEls = [];
    if (area === document) revealPending.length = 0;
    $$('[data-reveal]', area).forEach(function (element) {
      element.classList.add('is-in', 'is-instant');
      removePendingReveal(element);
      if (revealObserver) revealObserver.unobserve(element);
      instantEls.push(element);
    });
    clearInstantReveal(instantEls);
  }

  function isNearViewportForReveal(element, vh) {
    var rect = element.getBoundingClientRect();
    var viewH = vh || window.innerHeight || document.documentElement.clientHeight || 800;
    return rect.top < viewH || rect.bottom <= 0;
  }

  function collectPendingReveals(vh) {
    if (!flags.reveal || reduceMotion || !revealPending.length) return [];
    var due = [];
    for (var i = revealPending.length - 1; i >= 0; i -= 1) {
      var element = revealPending[i];
      if (!element.isConnected || element.classList.contains('is-in')) {
        revealPending.splice(i, 1);
        continue;
      }
      if (element.hasAttribute('data-reveal-queued')) continue;
      if (isNearViewportForReveal(element, vh)) {
        revealPending.splice(i, 1);
        due.push(element);
      }
    }
    return due;
  }

  function applyPendingReveals(elements) {
    for (var i = 0; i < elements.length; i += 1) {
      var element = elements[i];
      element.classList.add('is-in');
      if (revealObserver) revealObserver.unobserve(element);
    }
  }

  function sweepReveal() {
    var vh = window.innerHeight || document.documentElement.clientHeight || 800;
    applyPendingReveals(collectPendingReveals(vh));
  }

  function initReveal(scope, options) {
    options = options || {};
    var area = scope || document;
    if (area === document) {
      if (revealObserver) revealObserver.disconnect();
      revealPending.length = 0;
    }
    if (!flags.reveal || reduceMotion || !('IntersectionObserver' in window) || options.instant) {
      revealAll(area);
      return;
    }

    if (!revealObserver) {
      revealObserver = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            removePendingReveal(entry.target);
            entry.target.removeAttribute('data-reveal-queued');
            entry.target.classList.add('is-in');
            revealObserver.unobserve(entry.target);
          });
        },
        { rootMargin: '0px 0px 140px 0px', threshold: 0 }
      );
    }

    if (options.deferObserve) {
      $$('[data-reveal]', area).forEach(function (element) {
        if (element.classList.contains('is-in')) return;
        if (revealPending.indexOf(element) === -1) revealPending.push(element);
        revealObserver.observe(element);
      });
      return;
    }

    var candidates = [];
    var vh = window.innerHeight || document.documentElement.clientHeight || 800;
    $$('[data-reveal]', area).forEach(function (element) {
      if (element.classList.contains('is-in')) return;
      candidates.push({
        el: element,
        rect: element.getBoundingClientRect(),
        hasDelay: !!element.style.getPropertyValue('--i')
      });
    });

    var instantEls = [];
    var enterEls = [];
    candidates.forEach(function (item) {
      var element = item.el;
      var rect = item.rect;
      if (rect.bottom <= 0) {
        element.classList.add('is-in', 'is-instant');
        instantEls.push(element);
        return;
      }
      if (rect.top < vh) {
        if (options.instantAboveFold) {
          element.classList.add('is-in', 'is-instant');
          instantEls.push(element);
          return;
        }
        if (!item.hasDelay) {
          element.style.setProperty('--i', String(Math.min(enterEls.length, 5)));
        }
        element.setAttribute('data-reveal-queued', '1');
        enterEls.push(element);
        return;
      }
      if (revealPending.indexOf(element) === -1) revealPending.push(element);
      revealObserver.observe(element);
    });
    clearInstantReveal(instantEls);

    if (enterEls.length) {
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(function () {
          enterEls.forEach(function (element) {
            if (!element.isConnected) return;
            element.removeAttribute('data-reveal-queued');
            element.classList.add('is-in');
          });
        });
      });
    }
  }

  /* Ambient infinite animation pause ------------------------- */
  var AMBIENT_SELECTOR = '.about__status-dot';
  var ambientObserver = null;

  function initAmbientPause() {
    if (ambientObserver) {
      ambientObserver.disconnect();
    }
    var nodes = $$(AMBIENT_SELECTOR);
    if (!nodes.length) return;

    nodes.forEach(function (node) {
      node.setAttribute('data-anim-ambient', '1');
    });

    if (reduceMotion || !('IntersectionObserver' in window)) {
      nodes.forEach(function (node) {
        node.setAttribute('data-anim-paused', 'false');
      });
      return;
    }

    if (!ambientObserver) {
      ambientObserver = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            entry.target.setAttribute(
              'data-anim-paused',
              entry.isIntersecting && !document.hidden ? 'false' : 'true'
            );
          });
        },
        { rootMargin: '60px 0px 60px 0px', threshold: 0 }
      );
    }

    nodes.forEach(function (node) {
      ambientObserver.observe(node);
    });
  }

  /* Images, tables, code, TOC, comments ----------------------- */
  function initImages() {
    $$('.post-body img, .about__avatar img').forEach(function (image) {
      if (image.hasAttribute('data-lume-img')) return;
      image.setAttribute('data-lume-img', '1');

      var done = function () {
        image.classList.add('is-loaded');
      };

      if (image.complete && image.naturalWidth) done();
      else {
        image.addEventListener('load', done, { once: true });
        image.addEventListener('error', done, { once: true });
      }
    });
  }

  function initCoverFallback() {
    var frame = $('[data-post-cover] .post-cover__frame');
    if (!frame) return;
    var image = $('img', frame);
    var wrapper = frame.closest ? frame.closest('[data-post-cover]') : frame;
    if (!image) {
      wrapper.style.display = 'none';
      return;
    }
    var sync = function () {
      if (image.naturalWidth > 0) {
        frame.classList.add('is-loaded');
      } else if (image.complete) {
        wrapper.style.display = 'none';
      }
    };
    if (image.complete) sync();
    image.addEventListener('error', function () {
      wrapper.style.display = 'none';
    });
    image.addEventListener('load', sync);
  }

  function initTables() {
    $$('.post-body table').forEach(function (table) {
      if (table.closest('figure.highlight')) return;
      if (table.parentElement && table.parentElement.classList.contains('table-wrap')) return;
      var wrap = document.createElement('div');
      wrap.className = 'table-wrap';
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    });
  }

  function legacyCopy(text) {
    try {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(area);
      return ok;
    } catch (error) {
      return false;
    }
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(
        function () {
          return true;
        },
        function () {
          return legacyCopy(text);
        }
      );
    }
    return Promise.resolve(legacyCopy(text));
  }

  function langLabel(language) {
    var value = String(language || '').toLowerCase();
    var map = {
      js: 'JavaScript',
      javascript: 'JavaScript',
      ts: 'TypeScript',
      typescript: 'TypeScript',
      bash: 'Shell',
      sh: 'Shell',
      shell: 'Shell',
      shellscript: 'Shell',
      zsh: 'Shell',
      powershell: 'PowerShell',
      ps: 'PowerShell',
      html: 'HTML',
      xml: 'XML',
      css: 'CSS',
      scss: 'SCSS',
      json: 'JSON',
      yml: 'YAML',
      yaml: 'YAML',
      md: 'Markdown',
      markdown: 'Markdown',
      py: 'Python',
      python: 'Python',
      rb: 'Ruby',
      go: 'Go',
      rust: 'Rust',
      java: 'Java',
      c: 'C',
      cpp: 'C++',
      sql: 'SQL',
      diff: 'Diff',
      ini: 'INI',
      nginx: 'Nginx',
      dockerfile: 'Docker'
    };
    if (!value) return 'Code';
    return map[value] || value.charAt(0).toUpperCase() + value.slice(1);
  }

  var COPY_ICONS = {
    copy:
      '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5.6" y="5.6" width="8" height="8" rx="2"></rect><path d="M10.4 5.6V4.4a2 2 0 0 0-2-2H4.4a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h1.2"></path></svg>',
    check:
      '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.4 8.6l3.1 3.1 6-7"></path></svg>',
    cross:
      '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><path d="M4.4 4.4l7.2 7.2M11.6 4.4l-7.2 7.2"></path></svg>'
  };

  function extractCodeText(code) {
    if (!code) return '';
    var lines = $$('.line', code);
    if (lines.length) {
      return lines
        .map(function (item) {
          return item.textContent || '';
        })
        .join('\n');
    }
    return code.innerText || code.textContent || '';
  }

  /* Mermaid & KaTeX (on-demand) ------------------------------ */
  var mermaidSeq = 0;

  function renderMermaidNodes(themeName) {
    var targets = $$('.post-body .lume-mermaid');
    if (!targets.length || !flags.mermaidEnable) return;
    var src = root.getAttribute('data-mermaid-js');
    if (!src) return;

    var renderOne = function (el, idx) {
      var source = el._mermaidSource || '';
      if (!source || !window.mermaid || typeof window.mermaid.render !== 'function') return Promise.resolve();
      var id = 'lume-mmd-' + (++mermaidSeq) + '-' + idx;
      return Promise.resolve()
        .then(function () {
          return window.mermaid.render(id, source);
        })
        .then(function (result) {
          if (!document.body.contains(el)) return;
          if (result && typeof result.svg === 'string') {
            el.innerHTML = result.svg;
            el.removeAttribute('data-mermaid');
            if (typeof result.bindFunctions === 'function') result.bindFunctions(el);
          }
        })
        .catch(function () {
          if (!document.body.contains(el)) return;
          var pre = document.createElement('pre');
          var code = document.createElement('code');
          code.textContent = source;
          pre.appendChild(code);
          el.innerHTML = '';
          el.appendChild(pre);
        });
    };

    var run = window.mermaid
      ? Promise.resolve()
      : loadExternalScript(src);

    run
      .then(function () {
        if (!window.mermaid || typeof window.mermaid.initialize !== 'function') return;
        window.mermaid.initialize({
          startOnLoad: false,
          theme: themeName === 'dark' ? 'dark' : 'default',
          securityLevel: 'loose'
        });
        return targets.reduce(function (chain, el, idx) {
          return chain.then(function () {
            return renderOne(el, idx);
          });
        }, Promise.resolve());
      })
      .catch(function () {
        targets.forEach(function (el) {
          if (!el._mermaidSource) return;
          var pre = document.createElement('pre');
          var code = document.createElement('code');
          code.textContent = el._mermaidSource;
          pre.appendChild(code);
          el.innerHTML = '';
          el.appendChild(pre);
        });
      });
  }

  function initMermaid() {
    if (!flags.mermaidEnable) return;
    var candidates = $$(
      '.post-body figure.highlight.mermaid, .post-body pre > code.language-mermaid, .post-body pre > code.mermaid'
    );
    if (!candidates.length) return;

    candidates.forEach(function (node) {
      var isCode = node.tagName === 'CODE';
      var host = isCode ? node.parentElement || node : node;
      if (!host || !host.parentNode) return;
      var codeEl = isCode ? node : node.querySelector('.code pre') || node.querySelector('pre');
      var source = extractCodeText(codeEl).trim();
      if (!source) return;

      var wrap = document.createElement('div');
      wrap.className = 'lume-mermaid';
      wrap.setAttribute('data-mermaid', 'pending');
      wrap._mermaidSource = source;
      var fallbackPre = document.createElement('pre');
      var fallbackCode = document.createElement('code');
      fallbackCode.textContent = source;
      fallbackPre.appendChild(fallbackCode);
      wrap.appendChild(fallbackPre);
      host.parentNode.replaceChild(wrap, host);
    });

    renderMermaidNodes(currentTheme());
  }

  function rerenderMermaid(themeName) {
    renderMermaidNodes(themeName);
  }

  function hasMathDelimiters(article) {
    var clone = article.cloneNode(true);
    $$('pre, code, script, style, .lume-mermaid', clone).forEach(function (node) {
      node.remove();
    });
    var text = clone.textContent || '';
    return /\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)/.test(text);
  }

  function initMath() {
    if (!flags.mathEnable) return;
    var article = $('[data-article]');
    if (!article) return;

    var forced = article.getAttribute('data-math-force') === 'true';
    if (!forced && !hasMathDelimiters(article)) return;

    var katexCss = root.getAttribute('data-katex-css');
    var katexJs = root.getAttribute('data-katex-js');
    var autoJs = root.getAttribute('data-katex-auto');
    if (!katexJs || !autoJs) return;

    loadExternalStyle(katexCss);
    loadExternalScript(katexJs)
      .then(function () {
        return loadExternalScript(autoJs);
      })
      .then(function () {
        if (!document.body.contains(article) || typeof window.renderMathInElement !== 'function') return;
        var delimiters = [
          { left: '$$', right: '$$', display: true },
          { left: '\\[', right: '\\]', display: true },
          { left: '\\(', right: '\\)', display: false }
        ];
        if (forced) delimiters.push({ left: '$', right: '$', display: false });
        window.renderMathInElement(article, {
          delimiters: delimiters,
          ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'option'],
          throwOnError: false
        });
        initScrollBlur(article);
      })
      .catch(function () {
        /* Keep raw math text visible on CDN failure */
      });
  }

  /* Lightbox ------------------------------------------------- */
  var lightboxState = {
    dialog: null,
    img: null,
    frame: null,
    stage: null,
    counter: null,
    caption: null,
    prevBtn: null,
    nextBtn: null,
    zoomBtn: null,
    closeBtn: null,
    items: [],
    index: 0,
    zoomed: false,
    scale: 1,
    tx: 0,
    ty: 0,
    dragging: false,
    dragCommitted: false,
    gestureMode: '',
    pointerId: null,
    suppressClick: false,
    downX: 0,
    downY: 0,
    baseX: 0,
    baseY: 0,
    triggerEl: null,
    panSpring: null,
    scaleSpring: null,
    tracker: null,
    flipAnim: null,
    closing: false,
    closingSeq: 0,
    backdropRaf: 0
  };

  function effectiveLightboxScale() {
    if (lightboxState.zoomed || lightboxState.scale > 1.01) {
      return lightboxState.scale;
    }
    if (Math.abs(lightboxState.ty) > 0) {
      return 1 - clamp(Math.abs(lightboxState.ty) / 960, 0, 0.22);
    }
    return 1;
  }

  function applyLightboxTransform() {
    var img = lightboxState.img;
    var dialog = lightboxState.dialog;
    if (!img || !dialog) return;

    var tx = lightboxState.tx;
    var ty = lightboxState.ty;
    var scale = effectiveLightboxScale();

    if (!lightboxState.zoomed && Math.abs(ty) > 0.5) {
      var dim = clamp(1 - Math.abs(ty) / 360, 0.15, 1);
      var uiOp = clamp(1 - Math.abs(ty) / 140, 0, 1);
      dialog.style.setProperty('--lb-backdrop', dim.toFixed(3));
      dialog.style.setProperty('--lb-ui', uiOp.toFixed(3));
    } else if (!lightboxState.closing) {
      dialog.style.removeProperty('--lb-backdrop');
      dialog.style.removeProperty('--lb-ui');
    }

    if (Math.abs(tx) < 0.1 && Math.abs(ty) < 0.1 && Math.abs(scale - 1) < 0.002) {
      img.style.transform = '';
      return;
    }

    img.style.transform =
      'translate3d(' + tx.toFixed(1) + 'px, ' + ty.toFixed(1) + 'px, 0) scale(' + scale.toFixed(4) + ')';
  }

  function lightboxBounds(scale) {
    var img = lightboxState.img;
    if (!img || scale <= 1.01) return { maxX: 0, maxY: 0 };
    var bw = img.offsetWidth || 0;
    var bh = img.offsetHeight || 0;
    var viewW = window.innerWidth - 32;
    var viewH = window.innerHeight - 104;
    return {
      maxX: Math.max(0, (bw * scale - viewW) * 0.5),
      maxY: Math.max(0, (bh * scale - viewH) * 0.5)
    };
  }

  function ensureLightboxSprings() {
    var F = fluid();
    if (!F || lightboxState.panSpring) return;
    lightboxState.tracker = F.createVelocityTracker(100);
    lightboxState.panSpring = F.createSpring2D({
      x: 0,
      y: 0,
      damping: 1.0,
      response: 0.3,
      precision: 0.25,
      velPrecision: 1,
      onUpdate: function (x, y) {
        lightboxState.tx = x;
        lightboxState.ty = y;
        applyLightboxTransform();
      }
    });
    lightboxState.scaleSpring = F.createSpring({
      value: 1,
      damping: 1.0,
      response: 0.26,
      precision: 0.002,
      velPrecision: 0.01,
      onUpdate: function (val) {
        lightboxState.scale = val;
        applyLightboxTransform();
      }
    });
  }

  function setLightboxZoom(next, clientX, clientY, immediate) {
    if (!lightboxState.dialog || !lightboxState.img) return;
    ensureLightboxSprings();
    var F = fluid();
    var targetScale = next ? 2 : 1;
    var prevScale = lightboxState.scale || 1;
    var img = lightboxState.img;

    var targetX = 0;
    var targetY = 0;
    if (next) {
      var bounds = lightboxBounds(targetScale);
      if (typeof clientX === 'number' && typeof clientY === 'number') {
        var rect = img.getBoundingClientRect();
        if (rect.width && rect.height) {
          var ox = clientX - (rect.left + rect.width * 0.5);
          var oy = clientY - (rect.top + rect.height * 0.5);
          var ratio = targetScale / prevScale;
          targetX = clamp(lightboxState.tx * ratio - ox * (ratio - 1), -bounds.maxX, bounds.maxX);
          targetY = clamp(lightboxState.ty * ratio - oy * (ratio - 1), -bounds.maxY, bounds.maxY);
        }
      }
    }

    lightboxState.zoomed = !!next;
    lightboxState.dialog.classList.toggle('is-zoomed', lightboxState.zoomed);
    lightboxState.dialog.classList.remove('is-dragging');
    if (lightboxState.zoomBtn) {
      lightboxState.zoomBtn.setAttribute('aria-pressed', lightboxState.zoomed ? 'true' : 'false');
      var zoomInLabel = lightboxState.zoomBtn.getAttribute('data-label-zoom-in') || 'Zoom in';
      var zoomOutLabel = lightboxState.zoomBtn.getAttribute('data-label-zoom-out') || 'Reset zoom';
      lightboxState.zoomBtn.setAttribute('aria-label', lightboxState.zoomed ? zoomOutLabel : zoomInLabel);
    }

    var jumpNow = !!(immediate || reduceMotion || !F);
    if (lightboxState.scaleSpring && lightboxState.panSpring) {
      if (jumpNow) {
        lightboxState.scaleSpring.jump(targetScale, false);
        lightboxState.panSpring.jump(targetX, targetY, false);
      } else {
        lightboxState.scaleSpring.setTarget(targetScale, { damping: 1.0, response: 0.26 });
        lightboxState.panSpring.setTarget(targetX, targetY, { damping: 1.0, response: 0.26 });
      }
    } else {
      lightboxState.scale = targetScale;
      lightboxState.tx = targetX;
      lightboxState.ty = targetY;
      applyLightboxTransform();
    }
  }

  function animateLightboxOpen(thumbEl) {
    if (reduceMotion || !thumbEl || !lightboxState.img || typeof lightboxState.img.animate !== 'function') return;
    var from = thumbEl.getBoundingClientRect();
    if (!from.width || !from.height || from.bottom < 0 || from.top > window.innerHeight) return;

    var run = function () {
      if (!lightboxState.dialog || !lightboxState.dialog.open || lightboxState.closing) return;
      var to = lightboxState.img.getBoundingClientRect();
      if (!to.width || !to.height) return;
      var dx = from.left + from.width / 2 - (to.left + to.width / 2);
      var dy = from.top + from.height / 2 - (to.top + to.height / 2);
      var sx = clamp(from.width / to.width, 0.12, 2);
      var sy = clamp(from.height / to.height, 0.12, 2);
      if (lightboxState.flipAnim) {
        try {
          lightboxState.flipAnim.cancel();
        } catch (error) {
          /* ignore */
        }
      }
      lightboxState.flipAnim = lightboxState.img.animate(
        [
          { transform: 'translate3d(' + dx.toFixed(1) + 'px, ' + dy.toFixed(1) + 'px, 0) scale(' + sx.toFixed(4) + ', ' + sy.toFixed(4) + ')', opacity: 0.45 },
          { transform: 'none', opacity: 1 }
        ],
        { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' }
      );
      lightboxState.flipAnim.onfinish = function () {
        lightboxState.flipAnim = null;
      };
    };

    if (lightboxState.img.complete && lightboxState.img.naturalWidth) {
      window.requestAnimationFrame(run);
    } else {
      lightboxState.img.addEventListener('load', function () {
        window.requestAnimationFrame(run);
      }, { once: true });
    }
  }

  function showLightboxSlide(index, fromTrigger, entryOffset, entryVx) {
    var items = lightboxState.items;
    if (!items.length || !lightboxState.img) return;
    var total = items.length;
    var targetIndex = ((index % total) + total) % total;
    lightboxState.index = targetIndex;
    setLightboxZoom(false, null, null, true);

    var item = items[targetIndex];
    lightboxState.triggerEl = item ? item.el : null;
    lightboxState.img.hidden = false;
    lightboxState.img.src = item.src;
    lightboxState.img.alt = item.caption || '';

    if (lightboxState.counter) {
      lightboxState.counter.textContent = targetIndex + 1 + ' / ' + total;
    }
    if (lightboxState.caption) {
      lightboxState.caption.textContent = item.caption;
      lightboxState.caption.hidden = !item.caption;
    }
    if (lightboxState.prevBtn) lightboxState.prevBtn.hidden = total <= 1;
    if (lightboxState.nextBtn) lightboxState.nextBtn.hidden = total <= 1;

    if (fromTrigger) {
      animateLightboxOpen(item.el);
    } else if (entryOffset && lightboxState.panSpring && !reduceMotion) {
      lightboxState.panSpring.jump(entryOffset, 0, false);
      lightboxState.panSpring.setTarget(0, 0, {
        damping: 0.88,
        response: 0.28,
        vx: clamp(entryVx || 0, -1200, 1200),
        vy: 0
      });
    }
  }

  function openLightbox(index) {
    if (!lightboxState.dialog || !lightboxState.items.length) return;
    ensureLightboxSprings();
    lightboxState.closingSeq += 1;
    lightboxState.closing = false;
    window.cancelAnimationFrame(lightboxState.backdropRaf);
    if (lightboxState.flipAnim) {
      try {
        lightboxState.flipAnim.cancel();
      } catch (error) {
        /* ignore */
      }
      lightboxState.flipAnim = null;
    }
    lightboxState.dialog.style.removeProperty('--lb-backdrop');
    lightboxState.dialog.style.removeProperty('--lb-ui');
    var item = lightboxState.items[index];
    lightboxState.triggerEl = item ? item.el : null;
    if (!lightboxState.dialog.open) {
      lightboxState.dialog.showModal();
      body.classList.add('lightbox-open');
    }
    showLightboxSlide(index, true);
  }

  function fadeLightboxChromeOut(dialog, seq, durationMs) {
    window.cancelAnimationFrame(lightboxState.backdropRaf);
    var startBackdrop = parseFloat(dialog.style.getPropertyValue('--lb-backdrop'));
    var startUi = parseFloat(dialog.style.getPropertyValue('--lb-ui'));
    if (!isFinite(startBackdrop)) startBackdrop = 1;
    if (!isFinite(startUi)) startUi = 1;
    var t0 = window.performance ? performance.now() : Date.now();

    function step(now) {
      if (seq !== lightboxState.closingSeq) return;
      var elapsed = (now || (window.performance ? performance.now() : Date.now())) - t0;
      var k = clamp(elapsed / durationMs, 0, 1);
      var eased = 1 - Math.pow(1 - k, 2);
      dialog.style.setProperty('--lb-backdrop', (startBackdrop * (1 - eased)).toFixed(3));
      dialog.style.setProperty('--lb-ui', (startUi * (1 - clamp(eased * 1.6, 0, 1))).toFixed(3));
      if (k < 1) {
        lightboxState.backdropRaf = window.requestAnimationFrame(step);
      }
    }
    lightboxState.backdropRaf = window.requestAnimationFrame(step);
  }

  function closeLightbox(exitVy, exitVx, immediate) {
    var dialog = lightboxState.dialog;
    var img = lightboxState.img;
    if (!dialog || !dialog.open) return;

    if (lightboxState.panSpring) lightboxState.panSpring.stop();
    if (lightboxState.scaleSpring) lightboxState.scaleSpring.stop();
    lightboxState.dragging = false;
    lightboxState.dragCommitted = false;
    lightboxState.gestureMode = '';
    lightboxState.pointerId = null;
    dialog.classList.remove('is-dragging');

    var curX = lightboxState.tx;
    var curY = lightboxState.ty;
    var curScale = effectiveLightboxScale();
    var thumbEl = lightboxState.triggerEl;
    var seq = ++lightboxState.closingSeq;
    lightboxState.closing = true;

    function finishClose() {
      if (seq !== lightboxState.closingSeq) return;
      lightboxState.closing = false;
      window.cancelAnimationFrame(lightboxState.backdropRaf);
      lightboxState.backdropRaf = 0;
      if (lightboxState.flipAnim) {
        try {
          lightboxState.flipAnim.cancel();
        } catch (error) {
          /* ignore */
        }
        lightboxState.flipAnim = null;
      }
      setLightboxZoom(false, null, null, true);
      dialog.style.removeProperty('--lb-backdrop');
      dialog.style.removeProperty('--lb-ui');
      if (dialog.open) dialog.close();
      if (img) {
        img.hidden = true;
        img.removeAttribute('src');
      }
      body.classList.remove('lightbox-open');
      if (thumbEl && document.body.contains(thumbEl)) {
        try {
          thumbEl.focus({ preventScroll: true });
        } catch (error) {
          /* ignore */
        }
      }
      lightboxState.triggerEl = null;
    }

    if (immediate || reduceMotion || !img || typeof img.animate !== 'function') {
      finishClose();
      return;
    }

    if (lightboxState.flipAnim) {
      try {
        lightboxState.flipAnim.cancel();
      } catch (error) {
        /* ignore */
      }
      lightboxState.flipAnim = null;
    }

    var fromTransform = img.style.transform || 'none';
    var toTransform = 'translate3d(0px, 0px, 0) scale(0.92)';
    var dur = 200;

    if (typeof exitVy === 'number' && Math.abs(exitVy) > 120) {
      var dir = exitVy >= 0 ? 1 : -1;
      var flyY = curY + dir * 240;
      var flyX = curX + clamp(exitVx || 0, -400, 400) * 0.16;
      toTransform = 'translate3d(' + flyX.toFixed(1) + 'px, ' + flyY.toFixed(1) + 'px, 0) scale(0.78)';
      dur = 220;
    } else if (thumbEl && document.body.contains(thumbEl)) {
      var thumbRect = thumbEl.getBoundingClientRect();
      var imgRect = img.getBoundingClientRect();
      var baseW = img.offsetWidth || imgRect.width;
      var baseH = img.offsetHeight || imgRect.height;
      if (
        thumbRect.width > 0 &&
        thumbRect.height > 0 &&
        thumbRect.bottom > 0 &&
        thumbRect.top < window.innerHeight &&
        baseW > 0 &&
        baseH > 0
      ) {
        var restCx = imgRect.left + imgRect.width * 0.5 - curX;
        var restCy = imgRect.top + imgRect.height * 0.5 - curY;
        var toDx = thumbRect.left + thumbRect.width * 0.5 - restCx;
        var toDy = thumbRect.top + thumbRect.height * 0.5 - restCy;
        var sx = clamp(thumbRect.width / baseW, 0.12, 2);
        var sy = clamp(thumbRect.height / baseH, 0.12, 2);
        toTransform =
          'translate3d(' + toDx.toFixed(1) + 'px, ' + toDy.toFixed(1) + 'px, 0) scale(' + sx.toFixed(4) + ', ' + sy.toFixed(4) + ')';
        dur = 230;
      }
    }

    fadeLightboxChromeOut(dialog, seq, dur);
    lightboxState.flipAnim = img.animate(
      [
        { transform: fromTransform, opacity: 1 },
        { transform: toTransform, opacity: 0.15 }
      ],
      { duration: dur, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' }
    );
    lightboxState.flipAnim.onfinish = finishClose;
    window.setTimeout(finishClose, dur + 60);
  }

  function initLightboxGlobal() {
    var dialog = $('[data-lightbox]');
    if (!dialog) return;

    lightboxState.dialog = dialog;
    lightboxState.img = $('[data-lightbox-img]', dialog);
    lightboxState.frame = $('[data-lightbox-frame]', dialog);
    lightboxState.stage = $('[data-lightbox-stage]', dialog);
    lightboxState.counter = $('[data-lightbox-counter]', dialog);
    lightboxState.caption = $('[data-lightbox-caption]', dialog);
    lightboxState.prevBtn = $('[data-lightbox-prev]', dialog);
    lightboxState.nextBtn = $('[data-lightbox-next]', dialog);
    lightboxState.zoomBtn = $('[data-lightbox-zoom]', dialog);
    lightboxState.closeBtn = $('[data-lightbox-close]', dialog);
    ensureLightboxSprings();

    if (lightboxState.closeBtn) {
      lightboxState.closeBtn.addEventListener('click', function () {
        closeLightbox();
      });
    }
    if (lightboxState.prevBtn) {
      lightboxState.prevBtn.addEventListener('click', function () {
        showLightboxSlide(lightboxState.index - 1, false);
      });
    }
    if (lightboxState.nextBtn) {
      lightboxState.nextBtn.addEventListener('click', function () {
        showLightboxSlide(lightboxState.index + 1, false);
      });
    }
    if (lightboxState.zoomBtn) {
      lightboxState.zoomBtn.addEventListener('click', function () {
        setLightboxZoom(!lightboxState.zoomed);
      });
    }

    if (lightboxState.img) {
      var img = lightboxState.img;
      var F = fluid();

      img.addEventListener('click', function (event) {
        if (lightboxState.suppressClick) {
          lightboxState.suppressClick = false;
          return;
        }
        if (lightboxState.closing) return;
        setLightboxZoom(!lightboxState.zoomed, event.clientX, event.clientY);
      });

      img.addEventListener('pointerdown', function (event) {
        if (event.button !== 0 || lightboxState.closing) return;
        if (lightboxState.panSpring) lightboxState.panSpring.stop();
        if (lightboxState.scaleSpring) lightboxState.scaleSpring.stop();
        lightboxState.dragging = true;
        lightboxState.dragCommitted = false;
        lightboxState.suppressClick = false;
        lightboxState.gestureMode = '';
        lightboxState.pointerId = event.pointerId;
        lightboxState.downX = event.clientX;
        lightboxState.downY = event.clientY;
        lightboxState.baseX = lightboxState.tx;
        lightboxState.baseY = lightboxState.ty;
        if (lightboxState.tracker) {
          lightboxState.tracker.reset();
          lightboxState.tracker.push(event.clientX, event.clientY, window.performance ? performance.now() : Date.now());
        }
      });

      window.addEventListener('pointermove', function (event) {
        if (!lightboxState.dragging || event.pointerId !== lightboxState.pointerId) return;
        var dx = event.clientX - lightboxState.downX;
        var dy = event.clientY - lightboxState.downY;

        if (!lightboxState.dragCommitted) {
          if (Math.hypot(dx, dy) < 10) return;
          lightboxState.dragCommitted = true;
          lightboxState.suppressClick = true;
          dialog.classList.add('is-dragging');
          if (lightboxState.zoomed) {
            lightboxState.gestureMode = 'pan';
          } else {
            lightboxState.gestureMode = Math.abs(dx) > Math.abs(dy) ? 'swipe-x' : 'swipe-y';
          }
          try {
            img.setPointerCapture(event.pointerId);
          } catch (error) {
            /* ignore */
          }
        }

        if (lightboxState.tracker) {
          lightboxState.tracker.push(event.clientX, event.clientY, window.performance ? performance.now() : Date.now());
        }

        var nextX = 0;
        var nextY = 0;
        if (lightboxState.gestureMode === 'pan') {
          var bounds = lightboxBounds(lightboxState.scale);
          var rawX = lightboxState.baseX + dx;
          var rawY = lightboxState.baseY + dy;
          if (Math.abs(rawX) > bounds.maxX && F) {
            var overX = rawX > 0 ? rawX - bounds.maxX : rawX + bounds.maxX;
            nextX = (rawX > 0 ? bounds.maxX : -bounds.maxX) + F.rubberband(overX, 220, 0.55);
          } else {
            nextX = rawX;
          }
          if (Math.abs(rawY) > bounds.maxY && F) {
            var overY = rawY > 0 ? rawY - bounds.maxY : rawY + bounds.maxY;
            nextY = (rawY > 0 ? bounds.maxY : -bounds.maxY) + F.rubberband(overY, 220, 0.55);
          } else {
            nextY = rawY;
          }
        } else if (lightboxState.gestureMode === 'swipe-x') {
          var stageW = lightboxState.stage ? lightboxState.stage.clientWidth : window.innerWidth;
          nextX = lightboxState.items.length > 1 ? dx : (F ? F.rubberband(dx, stageW, 0.45) : dx * 0.35);
          nextY = 0;
        } else if (lightboxState.gestureMode === 'swipe-y') {
          nextX = dx * 0.65;
          nextY = dy;
        }

        if (lightboxState.panSpring) {
          lightboxState.panSpring.jump(nextX, nextY, false);
        } else {
          lightboxState.tx = nextX;
          lightboxState.ty = nextY;
          applyLightboxTransform();
        }
      });

      var endDrag = function (event) {
        if (!lightboxState.dragging) return;
        if (event && event.pointerId !== undefined && event.pointerId !== lightboxState.pointerId) return;
        var mode = lightboxState.gestureMode;
        var committed = lightboxState.dragCommitted;
        lightboxState.dragging = false;
        lightboxState.dragCommitted = false;
        lightboxState.gestureMode = '';
        lightboxState.pointerId = null;
        dialog.classList.remove('is-dragging');
        if (!committed) return;

        var v = lightboxState.tracker ? lightboxState.tracker.get() : { vx: 0, vy: 0 };
        if (mode === 'pan') {
          var bounds = lightboxBounds(lightboxState.scale);
          var projX = lightboxState.tx + (F ? F.project(v.vx, 0.994) : 0);
          var projY = lightboxState.ty + (F ? F.project(v.vy, 0.994) : 0);
          var targetX = clamp(projX, -bounds.maxX, bounds.maxX);
          var targetY = clamp(projY, -bounds.maxY, bounds.maxY);
          if (lightboxState.panSpring) {
            lightboxState.panSpring.setTarget(targetX, targetY, {
              damping: 0.88,
              response: 0.36,
              vx: v.vx,
              vy: v.vy
            });
          }
        } else if (mode === 'swipe-x') {
          var stageW = lightboxState.stage ? lightboxState.stage.clientWidth : window.innerWidth;
          var threshold = Math.min(180, stageW * 0.26);
          var projectedX = lightboxState.tx + (F ? F.project(v.vx, 0.992) : 0);
          if (lightboxState.items.length > 1 && Math.abs(projectedX) > threshold) {
            var step = projectedX < 0 ? 1 : -1;
            var offsetIn = -step * Math.min(140, window.innerWidth * 0.25);
            if (F) F.haptic('snap');
            showLightboxSlide(lightboxState.index + step, false, offsetIn, v.vx);
          } else if (lightboxState.panSpring) {
            lightboxState.panSpring.setTarget(0, 0, {
              damping: 0.84,
              response: 0.32,
              vx: v.vx,
              vy: 0
            });
          }
        } else if (mode === 'swipe-y') {
          var projectedY = lightboxState.ty + (F ? F.project(v.vy, 0.99) : 0);
          if (Math.abs(projectedY) > 130 || Math.abs(lightboxState.ty) > 160) {
            if (F) F.haptic('snap');
            closeLightbox(v.vy, v.vx);
          } else if (lightboxState.panSpring) {
            lightboxState.panSpring.setTarget(0, 0, {
              damping: 0.82,
              response: 0.34,
              vx: v.vx,
              vy: v.vy
            });
          }
        }
      };

      window.addEventListener('pointerup', endDrag);
      window.addEventListener('pointercancel', endDrag);
    }

    dialog.addEventListener('click', function (event) {
      if (
        event.target === dialog ||
        event.target === lightboxState.stage ||
        event.target === lightboxState.frame
      ) {
        closeLightbox();
      }
    });

    dialog.addEventListener('cancel', function (event) {
      event.preventDefault();
      closeLightbox();
    });

    dialog.addEventListener('keydown', function (event) {
      if (!dialog.open) return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        showLightboxSlide(lightboxState.index - 1, false);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        showLightboxSlide(lightboxState.index + 1, false);
      }
    });
  }

  function initLightboxPage() {
    var imageLinkRe = /\.(png|jpe?g|gif|webp|avif|svg)(\?.*)?$/i;
    var rawImages = $$('.post-body img');
    lightboxState.items = [];

    rawImages.forEach(function (img) {
      if (img.classList.contains('no-lightbox')) return;
      if (img.closest && img.closest('.lume-mermaid')) return;
      var parentLink = img.closest ? img.closest('a[href]') : null;
      if (parentLink && !imageLinkRe.test(parentLink.getAttribute('href') || '')) return;

      var figure = img.closest ? img.closest('figure') : null;
      var figcap = figure ? $('figcaption', figure) : null;
      var caption =
        (img.getAttribute('alt') || '').trim() ||
        (figcap ? figcap.textContent.trim() : '');
      var idx = lightboxState.items.length;

      lightboxState.items.push({
        src: img.getAttribute('data-full') || img.currentSrc || img.src,
        caption: caption,
        el: img
      });

      if (img.hasAttribute('data-lightbox-bound')) return;
      img.setAttribute('data-lightbox-bound', '1');
      if (!parentLink) {
        img.setAttribute('tabindex', '0');
        img.setAttribute('role', 'button');
        if (caption) img.setAttribute('aria-label', caption);
      }

      img.addEventListener('click', function (event) {
        if (parentLink) event.preventDefault();
        openLightbox(idx);
      });
      img.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openLightbox(idx);
        }
      });
    });
  }

  var codeRegionObserver = null;

  function applyCodeRegionA11y(meta, codeRegionLabel) {
    var target = meta && meta.scrollPre;
    if (!target || !target.isConnected) return;
    if (target.scrollWidth > target.clientWidth + 1) {
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '0');
      if (!target.hasAttribute('role')) target.setAttribute('role', 'region');
      if (!target.hasAttribute('aria-label')) {
        var regionName = meta.fileName || (meta.language ? langLabel(meta.language) + ' ' + codeRegionLabel : codeRegionLabel);
        target.setAttribute('aria-label', regionName);
      }
    }
  }

  function initCodeBlocks(options) {
    var copyLabel = label('copy', 'Copy');
    var copiedLabel = label('copied', 'Copied');
    var failedLabel = label('copy-failed', 'Failed');
    var copyingLabel = label('copying', 'Copying…');
    var wrapLabel = label('wrap', 'Wrap');
    var unwrapLabel = label('unwrap', 'Unwrap');
    var expandLabel = label('expand-code', 'Expand');
    var collapseLabel = label('collapse-code', 'Collapse');
    var codeRegionLabel = label('code-region', 'Code block');
    var pendingCodeMeta = [];
    var pres = $$('.post-body pre');

    function processCodeBlock(pre) {
      if (pre.closest && pre.closest('.lume-mermaid')) return;
      var figure = pre.closest('figure.highlight');
      var host = figure || pre;
      if (host.hasAttribute('data-code-ready')) return;

      var code = figure
        ? figure.querySelector('.code pre') || figure.querySelector('pre')
        : pre.querySelector('code') || pre;
      if (!code) return;

      host.setAttribute('data-code-ready', '1');

      var language = '';
      var match = (code.className || '').match(/language-([\w+#-]+)/);
      if (match) language = match[1];
      if (!language && figure) {
        var figureMatch = (figure.className || '').match(/highlight\s+([\w+#-]+)/);
        if (figureMatch) language = figureMatch[1];
      }

      var figcap = figure ? $('figcaption', figure) : null;
      var fileName = figcap
        ? figcap.textContent.trim()
        : (pre.getAttribute('data-file') || code.getAttribute('data-file') || '').trim();
      if (figcap) figcap.remove();

      var attrStartLine = figure ? parseInt(figure.getAttribute('data-line-start'), 10) : NaN;
      var firstGutter = figure ? $('td.gutter .line', figure) : null;
      var startLine = !isNaN(attrStartLine) && attrStartLine > 0
        ? attrStartLine
        : (firstGutter ? parseInt(firstGutter.textContent, 10) : 1);
      var lineSpans = $$('.line', code);
      var lineCount = lineSpans.length || extractCodeText(code).replace(/\n$/, '').split('\n').length;

      var block = document.createElement('div');
      block.className = 'code-block';
      var metaObj = {
        block: block,
        pre: pre,
        scrollPre: figure ? (figure.querySelector('.code pre') || figure.querySelector('pre') || pre) : pre,
        language: language,
        fileName: fileName
      };
      block._codeMeta = metaObj;
      pendingCodeMeta.push(metaObj);
      if (flags.codeLineNumbers && lineSpans.length) {
        block.classList.add('has-line-numbers');
        if (startLine > 1 && !isNaN(startLine)) {
          block.style.setProperty('--code-line-start', String(startLine - 1));
        }
      }
      if (flags.codeWrap) block.classList.add('is-wrapped');

      var bar = document.createElement('div');
      bar.className = 'code-block__bar';

      var languageTag = document.createElement('span');
      languageTag.className = 'code-block__lang';
      languageTag.textContent = langLabel(language);
      bar.appendChild(languageTag);

      if (fileName) {
        var fileTag = document.createElement('span');
        fileTag.className = 'code-block__file';
        fileTag.textContent = fileName;
        fileTag.title = fileName;
        bar.appendChild(fileTag);
      }

      var actions = document.createElement('div');
      actions.className = 'code-block__actions';

      var WRAP_ICON =
        '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M2.5 4h11M2.5 8h8a2.25 2.25 0 0 1 0 4.5H7.5"/>' +
        '<path d="m9.5 10.5-2 2 2 2"/>' +
        '</svg>';

      var wrapBtn = document.createElement('button');
      wrapBtn.type = 'button';
      wrapBtn.className = 'code-block__wrap';
      wrapBtn.setAttribute('aria-pressed', flags.codeWrap ? 'true' : 'false');
      wrapBtn.setAttribute('aria-label', flags.codeWrap ? unwrapLabel : wrapLabel);
      wrapBtn.innerHTML =
        '<span class="code-block__wrap-icon" aria-hidden="true">' +
        WRAP_ICON +
        '</span><span class="code-block__wrap-label"></span>';
      var wrapBtnLabel = wrapBtn.querySelector('.code-block__wrap-label');
      wrapBtnLabel.textContent = wrapLabel;
      wrapBtn.addEventListener('click', function () {
        var next = !block.classList.contains('is-wrapped');
        block.classList.toggle('is-wrapped', next);
        wrapBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
        wrapBtn.setAttribute('aria-label', next ? unwrapLabel : wrapLabel);
      });
      actions.appendChild(wrapBtn);

      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'code-block__copy';
      button.setAttribute('data-state', 'idle');
      button.innerHTML =
        '<span class="code-block__copy-spin" aria-hidden="true"></span>' +
        '<span class="code-block__copy-icons" aria-hidden="true">' +
        '<span class="code-block__copy-icon code-block__copy-icon--copy">' + COPY_ICONS.copy + '</span>' +
        '<span class="code-block__copy-icon code-block__copy-icon--check">' + COPY_ICONS.check + '</span>' +
        '<span class="code-block__copy-icon code-block__copy-icon--cross">' + COPY_ICONS.cross + '</span>' +
        '</span>' +
        '<span class="code-block__copy-label"></span>';
      var buttonLabel = button.querySelector('.code-block__copy-label');
      buttonLabel.textContent = copyLabel;
      actions.appendChild(button);

      bar.appendChild(actions);

      var codeBody = document.createElement('div');
      codeBody.className = 'code-block__body';

      host.parentNode.insertBefore(block, host);
      block.appendChild(bar);
      codeBody.appendChild(host);
      block.appendChild(codeBody);

      if (flags.codeCollapseLines > 0 && lineCount > flags.codeCollapseLines) {
        var maxH = flags.codeCollapseHeight || 360;
        var expanded = false;
        var expandText = expandLabel + ' (' + lineCount + ')';

        block.classList.add('is-collapsible', 'is-collapsed');
        codeBody.style.maxHeight = maxH + 'px';

        var fade = document.createElement('div');
        fade.className = 'code-block__fade';
        fade.setAttribute('aria-hidden', 'true');
        codeBody.appendChild(fade);

        var expandBtn = document.createElement('button');
        expandBtn.type = 'button';
        expandBtn.className = 'code-block__expand';
        expandBtn.setAttribute('aria-expanded', 'false');
        expandBtn.textContent = expandText;
        block.appendChild(expandBtn);

        codeBody.addEventListener('transitionend', function (event) {
          if (event.target === codeBody && event.propertyName === 'max-height') {
            if (expanded) codeBody.style.maxHeight = 'none';
            markLayoutMetricsDirty(true);
          }
        });

        expandBtn.addEventListener('click', function () {
          expanded = !expanded;
          expandBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
          expandBtn.textContent = expanded ? collapseLabel : expandText;
          if (expanded) {
            block.classList.remove('is-collapsed');
            var fullH = codeBody.scrollHeight;
            codeBody.style.maxHeight = fullH + 'px';
            if (reduceMotion || fullH <= maxH) codeBody.style.maxHeight = 'none';
          } else {
            if (codeBody.style.maxHeight === 'none') {
              codeBody.style.maxHeight = codeBody.scrollHeight + 'px';
              codeBody.offsetHeight;
            }
            block.classList.add('is-collapsed');
            codeBody.style.maxHeight = maxH + 'px';
          }
          markLayoutMetricsDirty(true);
        });
      }

      var resetTimer = null;

      button.addEventListener('click', function () {
        if (resetTimer) {
          window.clearTimeout(resetTimer);
          resetTimer = null;
        }
        var F = fluid();
        copyText(extractCodeText(code)).then(function (ok) {
          if (!document.body.contains(button)) return;
          button.setAttribute('data-state', ok ? 'copied' : 'failed');
          buttonLabel.textContent = ok ? copiedLabel : failedLabel;
          if (ok && F) F.haptic('success');
          resetTimer = window.setTimeout(function () {
            resetTimer = null;
            if (!document.body.contains(button)) return;
            button.setAttribute('data-state', 'idle');
            buttonLabel.textContent = copyLabel;
          }, ok ? 1500 : 1900);
        });
      });
    }

    function finalizePendingCodeMeta() {
      if (!pendingCodeMeta.length) return;
      if (!('IntersectionObserver' in window)) {
        window.requestAnimationFrame(function () {
          pendingCodeMeta.forEach(function (meta) {
            applyCodeRegionA11y(meta, codeRegionLabel);
          });
        });
        return;
      }
      if (!codeRegionObserver) {
        codeRegionObserver = new IntersectionObserver(
          function (entries) {
            entries.forEach(function (ioEntry) {
              if (!ioEntry.isIntersecting) return;
              codeRegionObserver.unobserve(ioEntry.target);
              if (ioEntry.target._codeMeta) {
                applyCodeRegionA11y(ioEntry.target._codeMeta, label('code-region', 'Code block'));
              }
            });
          },
          { rootMargin: '120px 0px', threshold: 0 }
        );
      }
      pendingCodeMeta.forEach(function (meta) {
        if (meta.block && meta.block.isConnected) {
          codeRegionObserver.observe(meta.block);
        }
      });
    }

    if (options && options.chunked && pres.length > 0) {
      var idx = 0;
      var runChunk = function () {
        var end = Math.min(pres.length, idx + 1);
        while (idx < end) {
          processCodeBlock(pres[idx]);
          idx += 1;
        }
        if (idx < pres.length) {
          window.setTimeout(runChunk, 24);
        } else {
          finalizePendingCodeMeta();
          if (typeof options.onDone === 'function') options.onDone();
        }
      };
      runChunk();
      return;
    }

    pres.forEach(processCodeBlock);
    finalizePendingCodeMeta();
    if (options && typeof options.onDone === 'function') options.onDone();
  }

  function initOutdatedNotice() {
    var box = $('[data-outdated-days]');
    if (!box) return;
    var threshold = Number(box.getAttribute('data-outdated-days')) || 0;
    var iso = box.getAttribute('data-post-updated');
    var dateLabel = box.getAttribute('data-post-date-label') || '';
    var tpl = box.getAttribute('data-outdated-template') || '';
    var textEl = $('[data-outdated-text]', box);
    if (!threshold || !iso || !tpl || !textEl) return;

    var updatedMs = Date.parse(iso);
    if (isNaN(updatedMs)) return;
    var days = Math.floor((Date.now() - updatedMs) / 86400000);
    if (days < threshold) return;

    textEl.textContent = tpl.replace('{days}', String(days)).replace('{date}', dateLabel);
    box.hidden = false;
  }

  function initCopyLink() {
    var btn = $('[data-copy-link]');
    if (!btn) return;
    var textEl = $('[data-copy-link-label]', btn);
    var defaultText = label('copy-link', 'Copy link');
    var copiedMsg = label('link-copied', 'Post link copied');
    var resetTimer = 0;

    btn.addEventListener('click', function () {
      var shareUrl = window.location.origin + window.location.pathname;
      copyText(shareUrl).then(function (ok) {
        if (!ok) return;
        window.clearTimeout(resetTimer);
        btn.classList.add('is-done');
        if (textEl) textEl.textContent = label('copied', 'Copied');
        showToast(copiedMsg);
        resetTimer = window.setTimeout(function () {
          btn.classList.remove('is-done');
          if (textEl) textEl.textContent = defaultText;
        }, 1600);
      });
    });
  }

  var tocDrawerApi = { close: function () {} };

  function syncTocDrawer() {
    var fab = $('[data-toc-fab]');
    var drawer = $('[data-toc-drawer]');
    var bodyBox = drawer ? $('[data-toc-drawer-body]', drawer) : null;
    if (!fab || !drawer || !bodyBox) return;

    var sourceToc = $('.post-aside .toc, .toc-mobile .toc');
    if (!sourceToc) {
      bodyBox.innerHTML = '';
      fab.hidden = true;
      tocDrawerApi.close(true);
      return;
    }

    bodyBox.innerHTML = '';
    var clonedToc = sourceToc.cloneNode(true);
    $$('[data-toc-indicator]', clonedToc).forEach(function (el) {
      el.remove();
    });
    clonedToc.classList.remove('has-indicator', 'is-indicator-ready', 'is-spring-driven');
    clonedToc.style.removeProperty('--toc-y');
    clonedToc.style.removeProperty('--toc-h');
    bodyBox.appendChild(clonedToc);
    fab.hidden = false;
  }

  function initTocDrawer() {
    var fab = $('[data-toc-fab]');
    var drawer = $('[data-toc-drawer]');
    if (!fab || !drawer) return;

    var F = fluid();
    var mainEl = document.getElementById('main');
    var closeBtn = $('[data-toc-drawer-close]', drawer);
    var sheet = $('.toc-drawer__sheet', drawer);
    var grabber = $('.toc-drawer__grabber', drawer);
    var head = $('.toc-drawer__head', drawer);
    var scrollBox = $('[data-toc-drawer-body]', drawer);

    var openFlag = false;
    var activeSeq = 0;

    function sheetHeight() {
      return Math.max(240, sheet ? sheet.offsetHeight : 360);
    }

    function clearMainPush() {
      if (!mainEl || body.classList.contains('menu-open')) return;
      mainEl.style.transform = '';
      mainEl.style.borderRadius = '';
    }

    function renderSheet(y) {
      if (!sheet) return;
      sheet.style.transform = 'translate3d(0, ' + y.toFixed(1) + 'px, 0)';
      var pct = clamp(1 - y / sheetHeight(), 0, 1);
      drawer.style.setProperty('--sheet-backdrop', pct.toFixed(3));
      if (!reduceMotion && mainEl && !body.classList.contains('menu-open')) {
        if (pct > 0.002) {
          mainEl.style.transform = 'scale(' + (1 - 0.025 * pct).toFixed(4) + ')';
          mainEl.style.borderRadius = (18 * pct).toFixed(1) + 'px';
        } else {
          clearMainPush();
        }
      } else {
        clearMainPush();
      }
    }

    var sheetSpring = F ? F.createSpring({
      value: 400,
      damping: 1.0,
      response: 0.3,
      precision: 0.8,
      velPrecision: 8,
      onUpdate: renderSheet,
      onRest: function (val) {
        if (!openFlag && val > 8 && drawer.open) {
          drawer.close();
          drawer.style.setProperty('--sheet-backdrop', '0');
          clearMainPush();
        }
      }
    }) : null;

    var openDrawer = function () {
      var wasOpen = drawer.open;
      openFlag = true;
      activeSeq += 1;
      if (!wasOpen) {
        drawer.showModal();
      }
      fab.setAttribute('aria-expanded', 'true');
      updateTOCActive();
      var h = sheetHeight();
      if (!sheetSpring || reduceMotion) {
        renderSheet(0);
        return;
      }
      if (!wasOpen) {
        sheetSpring.jump(h, false);
        window.requestAnimationFrame(function () {
          if (openFlag) sheetSpring.setTarget(0, { damping: 1.0, response: 0.32 });
        });
      } else {
        sheetSpring.setTarget(0, { damping: 1.0, response: 0.32 });
      }
    };

    var closeDrawer = function (immediate, velocity) {
      if (!drawer.open && !openFlag) return;
      openFlag = false;
      activeSeq += 1;
      fab.setAttribute('aria-expanded', 'false');
      var h = sheetHeight();
      if (!sheetSpring || reduceMotion || immediate) {
        if (sheetSpring) sheetSpring.jump(h, false);
        else renderSheet(h);
        drawer.style.setProperty('--sheet-backdrop', '0');
        clearMainPush();
        if (drawer.open) drawer.close();
        return;
      }
      sheetSpring.setTarget(h, {
        damping: 1.0,
        response: 0.24,
        velocity: typeof velocity === 'number' ? velocity : 0
      });
    };

    tocDrawerApi.close = function (immediate) {
      closeDrawer(immediate);
    };

    fab.addEventListener('click', function () {
      openDrawer();
    });

    if (closeBtn) {
      closeBtn.addEventListener('click', function () {
        closeDrawer(false);
      });
    }

    drawer.addEventListener('click', function (event) {
      if (event.target === drawer) {
        closeDrawer(false);
        return;
      }
      var link = event.target.closest ? event.target.closest('a[href^="#"]') : null;
      if (link) closeDrawer(false);
    });

    drawer.addEventListener('cancel', function (event) {
      event.preventDefault();
      closeDrawer(false);
    });

    drawer.addEventListener('close', function () {
      openFlag = false;
      fab.setAttribute('aria-expanded', 'false');
      if (sheetSpring) sheetSpring.stop();
      clearMainPush();
    });

    if (sheet && F) {
      var drag = null;
      var tracker = F.createVelocityTracker(100);

      sheet.addEventListener('pointerdown', function (event) {
        if (event.button !== 0 || !drawer.open || reduceMotion) return;
        if (closeBtn && closeBtn.contains(event.target)) return;
        var inHandle = (grabber && grabber.contains(event.target)) || (head && head.contains(event.target));
        var inBody = scrollBox && scrollBox.contains(event.target);
        if (!inHandle && !(inBody && scrollBox.scrollTop <= 0)) return;

        drag = {
          id: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          baseY: sheetSpring ? sheetSpring.getValue() : 0,
          fromHandle: !!inHandle,
          committed: false
        };
        tracker.reset();
        tracker.push(event.clientX, event.clientY, window.performance ? performance.now() : Date.now());
        if (inHandle && sheetSpring) sheetSpring.stop();
      });

      sheet.addEventListener('pointermove', function (event) {
        if (!drag || event.pointerId !== drag.id) return;
        var dx = event.clientX - drag.startX;
        var dy = event.clientY - drag.startY;
        if (!drag.committed) {
          var threshold = drag.fromHandle ? 6 : 10;
          if (!drag.fromHandle && scrollBox && scrollBox.scrollTop > 0) {
            drag = null;
            return;
          }
          if (Math.abs(dx) > threshold && Math.abs(dx) > Math.abs(dy)) {
            drag = null;
            return;
          }
          if (drag.fromHandle ? Math.abs(dy) >= threshold : dy >= threshold && Math.abs(dy) > Math.abs(dx)) {
            drag.committed = true;
            if (sheetSpring) sheetSpring.stop();
            try {
              sheet.setPointerCapture(event.pointerId);
            } catch (error) {
              /* ignore */
            }
          } else {
            return;
          }
        }
        tracker.push(event.clientX, event.clientY, window.performance ? performance.now() : Date.now());
        var raw = drag.baseY + dy;
        var nextY = raw < 0 ? F.rubberband(raw, sheetHeight(), 0.26) : raw;
        if (sheetSpring) sheetSpring.jump(nextY, false);
        else renderSheet(nextY);
      });

      var endSheetDrag = function (event) {
        if (!drag) return;
        if (event && event.pointerId !== undefined && event.pointerId !== drag.id) return;
        var committed = drag.committed;
        drag = null;
        if (!committed) return;

        var v = tracker.get();
        var curY = sheetSpring ? sheetSpring.getValue() : 0;
        var h = sheetHeight();
        var projected = curY + F.project(v.vy, 0.99);
        if (projected > h * 0.36) {
          F.haptic('snap');
          closeDrawer(false, v.vy);
        } else {
          openFlag = true;
          if (sheetSpring) {
            sheetSpring.setTarget(0, { damping: 0.82, response: 0.3, velocity: v.vy });
          } else {
            renderSheet(0);
          }
        }
      };

      sheet.addEventListener('pointerup', endSheetDrag);
      sheet.addEventListener('pointercancel', endSheetDrag);
    }
  }

  function initTabs() {
    var F = fluid();
    $$('[data-tabs]').forEach(function (group) {
      if (group.hasAttribute('data-tabs-ready')) return;
      group.setAttribute('data-tabs-ready', '1');

      var bar = $('.lume-tabs__bar', group);
      var tabs = $$('[role="tab"]', group);
      var panels = $$('[role="tabpanel"]', group);
      var syncKey = group.getAttribute('data-tabs-sync') || '';
      var pill = null;
      var posSpring = null;
      var sizeSpring = null;
      var pillPlaced = false;

      if (bar) {
        pill = $('.lume-tabs__pill', bar);
        if (!pill) {
          pill = document.createElement('span');
          pill.className = 'lume-tabs__pill';
          pill.setAttribute('aria-hidden', 'true');
          bar.insertBefore(pill, bar.firstChild);
        }
        if (F) {
          posSpring = F.createSpring2D({
            x: 0,
            y: 0,
            damping: 1.0,
            response: 0.28,
            precision: 0.3,
            onUpdate: function (x, y) {
              bar.style.setProperty('--tab-x', x.toFixed(1) + 'px');
              bar.style.setProperty('--tab-y', y.toFixed(1) + 'px');
            }
          });
          sizeSpring = F.createSpring2D({
            x: 0,
            y: 0,
            damping: 1.0,
            response: 0.28,
            precision: 0.3,
            onUpdate: function (w, h) {
              bar.style.setProperty('--tab-w', w.toFixed(1) + 'px');
              bar.style.setProperty('--tab-h', h.toFixed(1) + 'px');
            }
          });
        }
      }

      var syncTabPill = function (activeIdx, instant) {
        if (!bar || !pill || !tabs.length) return;
        var activeTab = tabs[activeIdx];
        if (!activeTab) return;
        var x = activeTab.offsetLeft;
        var y = activeTab.offsetTop;
        var w = activeTab.offsetWidth;
        var h = activeTab.offsetHeight;
        if (!w || !h) return;
        bar.classList.add('has-pill');
        if (instant || !pillPlaced || reduceMotion || !posSpring || !sizeSpring) {
          pillPlaced = true;
          if (posSpring && sizeSpring) {
            posSpring.jump(x, y, false);
            sizeSpring.jump(w, h, false);
          } else {
            bar.style.setProperty('--tab-x', x + 'px');
            bar.style.setProperty('--tab-y', y + 'px');
            bar.style.setProperty('--tab-w', w + 'px');
            bar.style.setProperty('--tab-h', h + 'px');
          }
          return;
        }
        posSpring.setTarget(x, y);
        sizeSpring.setTarget(w, h);
      };

      var currentIdx = function () {
        for (var i = 0; i < tabs.length; i += 1) {
          if (tabs[i].getAttribute('aria-selected') === 'true') return i;
        }
        return 0;
      };

      var activate = function (idx, syncPeers, fromUser) {
        if (idx < 0 || idx >= tabs.length) return;
        tabs.forEach(function (tab, i) {
          var active = i === idx;
          tab.setAttribute('aria-selected', active ? 'true' : 'false');
          tab.setAttribute('tabindex', active ? '0' : '-1');
        });
        panels.forEach(function (panel, i) {
          var active = i === idx;
          panel.hidden = !active;
          panel.classList.toggle('is-active', active);
        });
        syncTabPill(idx, !fromUser && !pillPlaced);
        if (fromUser && F) F.haptic('tap');

        if (syncPeers && syncKey) {
          $$('[data-tabs-sync]').forEach(function (peer) {
            if (peer === group || peer.getAttribute('data-tabs-sync') !== syncKey) return;
            if (typeof peer._activateTab === 'function') peer._activateTab(idx, false, false);
          });
        }
      };

      group._activateTab = activate;
      syncTabPill(currentIdx(), true);
      if (bar && typeof window.ResizeObserver === 'function') {
        var ro = new window.ResizeObserver(function () {
          syncTabPill(currentIdx(), true);
        });
        ro.observe(bar);
      }

      tabs.forEach(function (tab, idx) {
        tab.addEventListener('click', function () {
          activate(idx, true, true);
        });
        tab.addEventListener('keydown', function (event) {
          var next = -1;
          if (event.key === 'ArrowRight') next = (idx + 1) % tabs.length;
          else if (event.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
          else if (event.key === 'Home') next = 0;
          else if (event.key === 'End') next = tabs.length - 1;
          if (next >= 0) {
            event.preventDefault();
            activate(next, true, true);
            tabs[next].focus();
          }
        });
      });
    });
  }

  var FOCUS_KEY = 'lume-reading-focus';
  var focusAnimTimer = 0;
  var singleColQuery = window.matchMedia ? window.matchMedia('(max-width: 900px)') : null;
  var focusMediaBound = false;

  function isSingleColumnPost() {
    return !!(singleColQuery && singleColQuery.matches) || !$('.post-aside');
  }

  function readFocusPref() {
    try {
      return window.sessionStorage.getItem(FOCUS_KEY) === '1';
    } catch (error) {
      return false;
    }
  }

  function writeFocusPref(active) {
    try {
      window.sessionStorage.setItem(FOCUS_KEY, active ? '1' : '0');
    } catch (error) {
      /* ignore */
    }
  }

  function applyReadingFocus(btn, active, animate) {
    var isOn = !!active;
    var aside = $('.post-aside');
    window.clearTimeout(focusAnimTimer);
    focusAnimTimer = 0;

    if (aside) {
      if (isOn) {
        aside.setAttribute('aria-hidden', 'true');
        aside.setAttribute('inert', '');
      } else {
        aside.removeAttribute('aria-hidden');
        aside.removeAttribute('inert');
      }
    }

    if (animate && !reduceMotion) {
      root.classList.add('is-focus-transitioning');
      focusAnimTimer = window.setTimeout(function () {
        root.classList.remove('is-focus-transitioning');
        focusAnimTimer = 0;
        if (!isOn) updateTOCIndicator(true);
      }, 460);
    } else {
      root.classList.remove('is-focus-transitioning');
    }

    root.classList.toggle('is-reading-focus', isOn);
    if (!btn) return;
    btn.classList.toggle('is-active', isOn);
    btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
    var labelEl = $('[data-reading-focus-label]', btn);
    var enterText = label('focus-mode', 'Focus mode');
    var exitText = label('exit-focus', 'Exit focus');
    if (labelEl) labelEl.textContent = isOn ? exitText : enterText;
    btn.setAttribute('aria-label', isOn ? exitText : enterText);
  }

  function initReadingFocus() {
    var btn = $('[data-reading-focus]');
    if (!btn) {
      window.clearTimeout(focusAnimTimer);
      focusAnimTimer = 0;
      root.classList.remove('is-reading-focus', 'is-focus-transitioning');
      return;
    }

    if (singleColQuery && !focusMediaBound) {
      focusMediaBound = true;
      var syncFocusForViewport = function () {
        var currentBtn = $('[data-reading-focus]');
        if (!currentBtn) return;
        if (singleColQuery.matches || !$('.post-aside')) {
          applyReadingFocus(currentBtn, false, false);
        } else if (readFocusPref()) {
          applyReadingFocus(currentBtn, true, false);
        }
      };
      if (typeof singleColQuery.addEventListener === 'function') {
        singleColQuery.addEventListener('change', syncFocusForViewport);
      } else if (typeof singleColQuery.addListener === 'function') {
        singleColQuery.addListener(syncFocusForViewport);
      }
    }

    applyReadingFocus(btn, !isSingleColumnPost() && readFocusPref(), false);

    btn.addEventListener('click', function () {
      if (isSingleColumnPost()) return;
      var next = !root.classList.contains('is-reading-focus');
      var F = fluid();
      if (F) F.haptic('tap');
      applyReadingFocus(btn, next, true);
      writeFocusPref(next);
      showToast(
        next
          ? label('focus-entered', 'Wide focus mode enabled')
          : label('focus-exited', 'Standard layout restored')
      );
      markLayoutMetricsDirty(true);
      if (!next) {
        window.requestAnimationFrame(function () {
          markLayoutMetricsDirty(true);
          updateTOCIndicator(true);
        });
      }
      window.setTimeout(function () {
        markLayoutMetricsDirty(true);
        if (!next) updateTOCIndicator(true);
      }, 460);
    });
  }

  var tocState = {
    links: [],
    headings: [],
    headingTops: [],
    topsDirty: true,
    map: new Map(),
    activeHeading: null,
    list: null,
    indicator: null,
    spring: null,
    placed: false,
    readyRaf: 0,
    lockTarget: null,
    lockTop: 0,
    lockUntil: 0,
    lockTimer: 0,
    lockListenersBound: false
  };

  function clearTOCLock() {
    if (tocState.lockTimer) {
      window.clearTimeout(tocState.lockTimer);
      tocState.lockTimer = 0;
    }
    tocState.lockTarget = null;
    tocState.lockTop = 0;
    tocState.lockUntil = 0;
  }

  function scheduleTOCLockRelease(delay) {
    if (tocState.lockTimer) {
      window.clearTimeout(tocState.lockTimer);
      tocState.lockTimer = 0;
    }
    if (!tocState.lockTarget) return;
    tocState.lockTimer = window.setTimeout(clearTOCLock, delay);
  }

  function bindTOCLockCancelOnce() {
    if (tocState.lockListenersBound) return;
    tocState.lockListenersBound = true;
    var cancelIfActive = function () {
      if (tocState.lockTarget) clearTOCLock();
    };
    window.addEventListener('wheel', cancelIfActive, { passive: true });
    window.addEventListener('touchstart', cancelIfActive, { passive: true });
    window.addEventListener('keydown', function (event) {
      if (!tocState.lockTarget) return;
      if (
        event.key === 'ArrowUp' ||
        event.key === 'ArrowDown' ||
        event.key === 'PageUp' ||
        event.key === 'PageDown' ||
        event.key === 'Home' ||
        event.key === 'End' ||
        event.key === ' '
      ) {
        clearTOCLock();
      }
    });
    if ('onscrollend' in window) {
      window.addEventListener(
        'scrollend',
        function () {
          if (tocState.lockTarget) scheduleTOCLockRelease(80);
        },
        { passive: true }
      );
    }
  }

  function updateTOCIndicator(instant) {
    var list = tocState.list;
    var indicator = tocState.indicator;
    if (!list || !indicator) return;
    if (list.offsetParent === null) {
      list.classList.remove('has-indicator');
      return;
    }
    var activeLink = $('.toc-link.is-active, .toc-link[aria-current]', list);
    if (!activeLink) {
      list.classList.remove('has-indicator');
      return;
    }
    var listRect = list.getBoundingClientRect();
    var linkRect = activeLink.getBoundingClientRect();
    if (!listRect.height || !linkRect.height) {
      list.classList.remove('has-indicator');
      return;
    }
    var y = linkRect.top - listRect.top;
    var h = linkRect.height;

    if (tocState.spring) {
      list.classList.add('has-indicator', 'is-spring-driven');
      if (instant || !tocState.placed || reduceMotion) {
        tocState.placed = true;
        tocState.spring.jump(y, h, false);
      } else {
        tocState.spring.setTarget(y, h);
      }
      return;
    }

    if (instant || !list.classList.contains('is-indicator-ready')) {
      list.classList.remove('is-indicator-ready');
      window.cancelAnimationFrame(tocState.readyRaf);
      list.style.setProperty('--toc-y', y.toFixed(1) + 'px');
      list.style.setProperty('--toc-h', h.toFixed(1) + 'px');
      list.classList.add('has-indicator');
      if (!reduceMotion) {
        tocState.readyRaf = window.requestAnimationFrame(function () {
          tocState.readyRaf = window.requestAnimationFrame(function () {
            if (document.body.contains(list)) list.classList.add('is-indicator-ready');
          });
        });
      }
      return;
    }

    list.style.setProperty('--toc-y', y.toFixed(1) + 'px');
    list.style.setProperty('--toc-h', h.toFixed(1) + 'px');
    list.classList.add('has-indicator');
  }

  function initTOC(options) {
    options = options || {};
    clearTOCLock();
    var asideToc = $('.post-aside__inner .toc');
    window.cancelAnimationFrame(tocState.readyRaf);
    if (tocState.spring) {
      tocState.spring.destroy();
      tocState.spring = null;
    }
    tocState.placed = false;
    tocState.list = asideToc || null;
    tocState.indicator = null;
    tocState.activeHeading = null;
    if (asideToc) {
      asideToc.classList.remove('has-indicator', 'is-indicator-ready', 'is-spring-driven');
      var indicator = $('[data-toc-indicator]', asideToc);
      if (!indicator) {
        indicator = document.createElement('span');
        indicator.className = 'toc__indicator';
        indicator.setAttribute('data-toc-indicator', '');
        indicator.setAttribute('aria-hidden', 'true');
        asideToc.insertBefore(indicator, asideToc.firstChild);
      }
      tocState.indicator = indicator;
      var F = fluid();
      if (F) {
        asideToc.classList.add('is-spring-driven');
        tocState.spring = F.createSpring2D({
          x: 0,
          y: 0,
          damping: 1.0,
          response: 0.28,
          precision: 0.3,
          onUpdate: function (yVal, hVal) {
            if (tocState.list === asideToc) {
              asideToc.style.setProperty('--toc-y', yVal.toFixed(1) + 'px');
              asideToc.style.setProperty('--toc-h', hVal.toFixed(1) + 'px');
            }
          }
        });
      }
    }

    var links = $$('[data-toc] a[href^="#"]');
    tocState.links = links;
    var rawHeadings = [];
    tocState.headings = [];
    tocState.headingTops = [];
    tocState.topsDirty = false;
    tocState.map = new Map();

    links.forEach(function (link) {
      var raw = link.getAttribute('href').slice(1);
      var id = raw;
      try {
        id = decodeURIComponent(raw);
      } catch (error) {
        /* keep raw */
      }
      var heading = document.getElementById(id);
      if (!heading) return;
      if (!tocState.map.has(heading)) {
        tocState.map.set(heading, []);
        rawHeadings.push(heading);
      }
      tocState.map.get(heading).push(link);
    });

    if (rawHeadings.length) {
      if (options.lazyMeasure) {
        tocState.headings = rawHeadings;
        tocState.headingTops = [];
        tocState.topsDirty = true;
      } else {
        var initScrollY = window.pageYOffset || 0;
        var sortable = rawHeadings.map(function (heading) {
          return {
            el: heading,
            top: heading.getBoundingClientRect().top + initScrollY
          };
        });
        sortable.sort(function (a, b) {
          return a.top - b.top;
        });
        tocState.headings = sortable.map(function (item) { return item.el; });
        tocState.headingTops = sortable.map(function (item) { return item.top; });
      }
    }

    if (options.lazyMeasure) {
      if (rawHeadings.length && (window.pageYOffset || 0) === 0) {
        window.requestAnimationFrame(function () {
          if (!tocState.activeHeading && tocState.headings.length) {
            tocActivate(tocState.headings[0], true);
          }
        });
      }
    } else {
      updateTOCActive();
    }
  }

  function measureTOCHeadingTops(scrollY) {
    var headings = tocState.headings;
    var tops = new Array(headings.length);
    var y = typeof scrollY === 'number' ? scrollY : (window.pageYOffset || 0);
    for (var i = 0; i < headings.length; i += 1) {
      tops[i] = headings[i].getBoundingClientRect().top + y;
    }
    tocState.headingTops = tops;
    tocState.topsDirty = false;
    return tops;
  }

  function tocActivate(heading, force) {
    if (!force && tocState.activeHeading === heading) return;
    tocState.activeHeading = heading || null;
    tocState.links.forEach(function (link) {
      link.classList.remove('is-active');
      link.removeAttribute('aria-current');
    });
    if (tocState.list) {
      $$('.toc-level-2.is-branch-open', tocState.list).forEach(function (item) {
        item.classList.remove('is-branch-open');
      });
    }
    var group = tocState.map.get(heading);
    if (!group) {
      if (tocState.list) tocState.list.classList.remove('has-indicator');
      return;
    }
    group.forEach(function (link) {
      link.classList.add('is-active');
      link.setAttribute('aria-current', 'true');
      if (tocState.list && tocState.list.contains(link)) {
        var branch = link.closest ? link.closest('.toc-level-2') : null;
        if (branch) branch.classList.add('is-branch-open');
      }
    });
    updateTOCIndicator(!!force);

    var scrollerLink = null;
    var scrollerBox = null;
    group.some(function (link) {
      var box = link.closest ? link.closest('[data-toc]') : null;
      if (!box) return false;
      if (box.scrollHeight > box.clientHeight + 4 && link.getClientRects().length) {
        scrollerLink = link;
        scrollerBox = box;
        return true;
      }
      return false;
    });
    if (scrollerLink) {
      var boxRect = scrollerBox.getBoundingClientRect();
      var linkRect = scrollerLink.getBoundingClientRect();
      var pad = 38;
      var nextTop = scrollerBox.scrollTop;
      if (linkRect.top < boxRect.top + pad) {
        nextTop -= boxRect.top + pad - linkRect.top;
      } else if (linkRect.bottom > boxRect.bottom - pad) {
        nextTop += linkRect.bottom - (boxRect.bottom - pad);
      }
      nextTop = Math.max(0, Math.min(nextTop, scrollerBox.scrollHeight - scrollerBox.clientHeight));
      if (Math.abs(nextTop - scrollerBox.scrollTop) > 1) {
        scrollerBox.scrollTo({ top: nextTop, behavior: reduceMotion ? 'auto' : 'smooth' });
      }
    }
  }

  function bindScrollState(host, scroller, isHorizontal) {
    if (!host || !scroller || host.getAttribute('data-scroll-blur-bound') === '1') return;
    host.setAttribute('data-scroll-blur-bound', '1');
    var rafId = 0;

    function update() {
      rafId = 0;
      var pos = isHorizontal ? Math.abs(scroller.scrollLeft) : scroller.scrollTop;
      var max = isHorizontal
        ? (scroller.scrollWidth - scroller.clientWidth)
        : (scroller.scrollHeight - scroller.clientHeight);
      var hasOverflow = max > 2;
      host.classList.toggle('has-scroll-start', hasOverflow && pos > 2);
      host.classList.toggle('has-scroll-end', hasOverflow && (max - pos) > 2);
    }

    function schedule() {
      if (rafId) return;
      rafId = window.requestAnimationFrame(update);
    }

    scroller.addEventListener('scroll', schedule, { passive: true });
    if (typeof window.ResizeObserver === 'function') {
      var ro = new window.ResizeObserver(schedule);
      ro.observe(scroller);
    }
    if (typeof window.MutationObserver === 'function') {
      var mo = new window.MutationObserver(schedule);
      mo.observe(scroller, { childList: true });
    }
    update();
  }

  function initScrollBlur(scope) {
    var hasCSS = typeof CSS !== 'undefined' && typeof CSS.supports === 'function';
    var supportsBlock = hasCSS && CSS.supports('animation-timeline', 'scroll()') && CSS.supports('timeline-scope', '--lume-scroll');
    var supportsInline = hasCSS && CSS.supports('animation-timeline', 'scroll()');
    if (supportsBlock && supportsInline) return;

    if (!supportsBlock) {
      $$('.scroll-blur', scope).forEach(function (wrap) {
        bindScrollState(wrap, $('.scroll-blur__scroller', wrap), false);
      });
    }

    if (!supportsInline) {
      $$('.table-wrap, .code-block pre, .post-body .katex-display', scope).forEach(function (box) {
        bindScrollState(box, box, true);
      });
    }
  }

  function findActiveTOCHeading(y, vh, docHeight) {
    var headings = tocState.headings;
    if (!headings.length) return undefined;

    if (tocState.lockTarget) {
      if (Date.now() < tocState.lockUntil) {
        scheduleTOCLockRelease(140);
        return undefined;
      }
      clearTOCLock();
    }

    var scrollY = typeof y === 'number' ? y : (window.pageYOffset || 0);
    var viewH = vh || scrollState.vh || window.innerHeight || document.documentElement.clientHeight || 800;
    var totalH = docHeight || scrollState.docHeight || document.documentElement.scrollHeight;
    if (scrollY + viewH >= totalH - 8) {
      return headings[headings.length - 1];
    }

    if (tocState.topsDirty || tocState.headingTops.length !== headings.length) {
      measureTOCHeadingTops(scrollY);
    }

    var tops = tocState.headingTops;
    var cutoff = scrollY + 150;
    var lo = 0;
    var hi = tops.length - 1;
    var activeIdx = 0;

    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (tops[mid] <= cutoff) {
        activeIdx = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }

    return headings[activeIdx];
  }

  function updateTOCActive() {
    var active = findActiveTOCHeading();
    if (active !== undefined) tocActivate(active);
  }

  function scrollToHash(hash, updateHistory) {
    var decoded = String(hash || '').replace(/^#/, '');
    try {
      decoded = decodeURIComponent(decoded);
    } catch (error) {
      /* keep raw */
    }
    var target = document.getElementById(decoded);
    if (!target) return false;

    if (updateHistory) {
      try {
        window.history.pushState({ url: window.location.href }, '', '#' + decoded);
      } catch (error) {
        /* ignore */
      }
    }

    // 落点偏移交给 CSS 的 scroll-margin-top 决定（如首页 #latest 只留区块间距），
    // 没写的目标仍沿用 104px 的老偏移，避免标题被吸顶胶囊压住。
    var offset = parseInt(window.getComputedStyle(target).scrollMarginTop, 10);
    if (!offset || isNaN(offset)) offset = 104;
    var top = target.getBoundingClientRect().top + window.pageYOffset - offset;
    var doc = document.documentElement;
    var maxScroll = Math.max(0, doc.scrollHeight - (window.innerHeight || doc.clientHeight || 0));
    var clampedTop = Math.min(Math.max(0, top), maxScroll);
    if (tocState.map && tocState.map.has(target)) {
      if (!reduceMotion && Math.abs(window.pageYOffset - clampedTop) > 4) {
        clearTOCLock();
        tocState.lockTarget = target;
        tocState.lockTop = clampedTop;
        tocState.lockUntil = Date.now() + 3500;
        scheduleTOCLockRelease(400);
      } else {
        clearTOCLock();
      }
      tocActivate(target);
    }
    window.scrollTo({ top: clampedTop, behavior: reduceMotion ? 'auto' : 'smooth' });
    return true;
  }

  function initAnchorScroll() {
    bindTOCLockCancelOnce();
    document.addEventListener('click', function (event) {
      if (event.defaultPrevented) return;
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      var link = event.target.closest ? event.target.closest('a[href*="#"]') : null;
      if (!link) return;

      var url;
      try {
        url = new URL(link.href, window.location.href);
      } catch (error) {
        return;
      }

      if (url.origin !== window.location.origin) return;
      if (url.pathname !== window.location.pathname || url.search !== window.location.search) return;
      if (!url.hash) return;

      event.preventDefault();
      scrollToHash(url.hash, true);
    });
  }

  var twikooPromise = null;
  var commentSessionId = 0;
  var commentsObserver = null;
  var commentsTimer = 0;
  var commentsDebounce = 0;
  var visitorObserver = null;
  var twikooPatchObserver = null;

  function patchTwikooDom(mount, container) {
    if (!mount || !container) return;
    var inputLabel = container.getAttribute('data-label-input') || 'Comment content';
    var nickLabel = container.getAttribute('data-label-nick') || 'Nickname';
    var mailLabel = container.getAttribute('data-label-mail') || 'Email';
    var linkLabel = container.getAttribute('data-label-link') || 'Website';
    var emojiLabel = container.getAttribute('data-label-emoji') || 'Insert emoji';
    var previewLabel = container.getAttribute('data-label-preview') || 'Preview';
    var uploadLabel = container.getAttribute('data-label-upload') || 'Upload image';
    var replyLabel = container.getAttribute('data-label-reply') || 'Reply to comment';
    var likeLabel = container.getAttribute('data-label-like') || 'Like';
    var actionLabel = container.getAttribute('data-label-action') || 'Comment action';

    $$('textarea.tk-textarea__inner, textarea.el-textarea__inner', mount).forEach(function (ta) {
      if (!ta.getAttribute('aria-label') && !ta.getAttribute('aria-labelledby')) {
        var ph = (ta.getAttribute('placeholder') || '').trim();
        ta.setAttribute('aria-label', ph || inputLabel);
      }
    });

    $$('.tk-meta-input input', mount).forEach(function (inp) {
      if (!inp.getAttribute('aria-label') && !inp.getAttribute('aria-labelledby')) {
        var name = (inp.getAttribute('name') || '').toLowerCase();
        var fallback = name === 'mail' ? mailLabel : (name === 'link' ? linkLabel : nickLabel);
        var ph = (inp.getAttribute('placeholder') || '').trim();
        inp.setAttribute('aria-label', ph || fallback);
      }
    });

    $$('a.tk-submit-action-icon', mount).forEach(function (btn, idx) {
      if (!btn.getAttribute('aria-label') && !(btn.textContent && btn.textContent.trim())) {
        var title = (btn.getAttribute('title') || '').trim();
        var fallback = idx === 0 ? emojiLabel : (idx === 1 ? previewLabel : (idx === 2 ? uploadLabel : actionLabel));
        btn.setAttribute('aria-label', title || fallback);
      }
    });

    $$('a.tk-action-link', mount).forEach(function (btn) {
      if (!btn.getAttribute('aria-label')) {
        var text = (btn.textContent || '').replace(/\s+/g, ' ').trim();
        var title = (btn.getAttribute('title') || '').trim();
        var cls = btn.className || '';
        var fallback = /like/i.test(cls) ? likeLabel : (/reply/i.test(cls) ? replyLabel : actionLabel);
        btn.setAttribute('aria-label', title || text || fallback);
      }
    });

    $$('img.tk-avatar-img', mount).forEach(function (img) {
      if (!img.hasAttribute('width')) img.setAttribute('width', '40');
      if (!img.hasAttribute('height')) img.setAttribute('height', '40');
      if (!img.hasAttribute('loading')) img.setAttribute('loading', 'lazy');
      if (!img.hasAttribute('decoding')) img.setAttribute('decoding', 'async');
    });

    $$('img.tk-owo-emotion', mount).forEach(function (img) {
      if (!img.hasAttribute('width')) img.setAttribute('width', '22');
      if (!img.hasAttribute('height')) img.setAttribute('height', '22');
      if (!img.hasAttribute('loading')) img.setAttribute('loading', 'lazy');
      if (!img.hasAttribute('decoding')) img.setAttribute('decoding', 'async');
    });
  }

  function cleanupComments() {
    commentSessionId += 1;
    if (commentsObserver) {
      commentsObserver.disconnect();
      commentsObserver = null;
    }
    if (visitorObserver) {
      visitorObserver.disconnect();
      visitorObserver = null;
    }
    if (twikooPatchObserver) {
      twikooPatchObserver.disconnect();
      twikooPatchObserver = null;
    }
    if (commentsTimer) {
      window.clearTimeout(commentsTimer);
      commentsTimer = 0;
    }
    if (commentsDebounce) {
      window.clearTimeout(commentsDebounce);
      commentsDebounce = 0;
    }
  }

  function loadTwikooScript(cdn, envId) {
    if (window.twikoo) return Promise.resolve(window.twikoo);
    if (twikooPromise) return twikooPromise;

    var isHttpEnv = /^https?:\/\//i.test(String(envId || '').trim());
    var bundle = isHttpEnv ? 'twikoo.min.js' : 'twikoo.all.min.js';
    var sources = [
      cdn,
      'https://cdn.jsdelivr.net/npm/twikoo@2.0.23/dist/' + bundle,
      'https://s4.zstatic.net/ajax/libs/twikoo/2.0.23/' + bundle,
      'https://unpkg.com/twikoo@2.0.23/dist/' + bundle
    ].filter(Boolean);

    twikooPromise = new Promise(function (resolve, reject) {
      var index = 0;
      function next() {
        if (index >= sources.length) {
          reject(new Error('twikoo unavailable'));
          return;
        }
        var script = document.createElement('script');
        script.src = sources[index++];
        script.async = true;
        script.onload = function () {
          if (window.twikoo) resolve(window.twikoo);
          else next();
        };
        script.onerror = next;
        document.head.appendChild(script);
      }
      next();
    });

    return twikooPromise;
  }

  function initComments() {
    cleanupComments();
    var container = $('[data-comments]');
    if (!container || container.hasAttribute('data-comments-ready')) return;
    var mount = $('[data-comments-mount]', container);
    if (!mount) return;
    container.setAttribute('data-comments-ready', '1');
    var session = commentSessionId;
    var targetPath = window.location.pathname;

    function isActiveSession() {
      return session === commentSessionId && document.body.contains(container) && document.body.contains(mount);
    }

    function showCommentError() {
      if (!isActiveSession()) return;
      mount.innerHTML = '';
      var err = document.createElement('p');
      err.className = 'comments__error';
      err.textContent = container.getAttribute('data-label-error') || 'Comments failed to load. Please refresh and try again.';
      mount.appendChild(err);
    }

    function observeVisitorCount() {
      var wrap = $('[data-visitor-count-wrap]');
      var countNode = document.getElementById('twikoo_visitors');
      if (!wrap || !countNode) return;

      var reveal = function () {
        var text = (countNode.textContent || '').trim();
        if (!/^\d+$/.test(text)) return false;
        wrap.removeAttribute('hidden');
        return true;
      };

      if (reveal() || !('MutationObserver' in window)) return;
      visitorObserver = new window.MutationObserver(function () {
        if (!isActiveSession() || reveal()) {
          if (visitorObserver) {
            visitorObserver.disconnect();
            visitorObserver = null;
          }
        }
      });
      visitorObserver.observe(countNode, { childList: true, characterData: true, subtree: true });
    }

    function initTwikoo() {
      var envId = container.getAttribute('data-env-id');
      if (!envId || !isActiveSession()) return;
      var countEl = $('[data-comment-count]');
      var countWrap = $('[data-comment-count-wrap]');

      loadTwikooScript(container.getAttribute('data-cdn'), envId)
        .then(function (twikoo) {
          if (!isActiveSession()) return;
          observeVisitorCount();
          twikoo.init({
            envId: envId,
            el: mount,
            region: container.getAttribute('data-region') || undefined,
            lang: container.getAttribute('data-lang') || 'zh-CN',
            path: targetPath
          });
          patchTwikooDom(mount, container);
          if ('MutationObserver' in window) {
            if (twikooPatchObserver) twikooPatchObserver.disconnect();
            var patchQueued = false;
            twikooPatchObserver = new window.MutationObserver(function () {
              if (!isActiveSession() || patchQueued) return;
              patchQueued = true;
              window.requestAnimationFrame(function () {
                patchQueued = false;
                if (isActiveSession()) patchTwikooDom(mount, container);
              });
            });
            twikooPatchObserver.observe(mount, { childList: true, subtree: true });
          }

          if (countEl && typeof twikoo.getCommentsCount === 'function') {
            twikoo
              .getCommentsCount({ envId: envId, urls: [targetPath], includeReply: false })
              .then(function (result) {
                if (!isActiveSession()) return;
                var row = result && result[0];
                if (!row) return;
                countEl.textContent = String(row.count || 0);
                if (countWrap) countWrap.removeAttribute('hidden');
              })
              .catch(function () {});
          }
        })
        .catch(showCommentError);
    }

    var started = false;

    if (!mount.childNodes.length) {
      var loading = document.createElement('p');
      loading.className = 'comments__loading';
      loading.textContent = container.getAttribute('data-label-loading') || 'Loading comments…';
      mount.appendChild(loading);
    }

    function run() {
      if (started || !isActiveSession()) return;
      started = true;
      var placeholder = mount.querySelector('.comments__loading');
      if (placeholder) placeholder.remove();
      initTwikoo();
    }

    if (container.getAttribute('data-lazyload') !== 'false' && 'IntersectionObserver' in window) {
      commentsObserver = new IntersectionObserver(
        function (entries) {
          if (!entries[0].isIntersecting) return;
          if (commentsObserver) {
            commentsObserver.disconnect();
            commentsObserver = null;
          }
          window.clearTimeout(commentsDebounce);
          commentsDebounce = window.setTimeout(run, 120);
        },
        { rootMargin: '280px 0px' }
      );
      commentsObserver.observe(container);
    } else {
      run();
    }
  }

  var adsenseObserver = null;

  function cleanupAdSense() {
    if (adsenseObserver) {
      adsenseObserver.disconnect();
      adsenseObserver = null;
    }
  }

  function initAdSense() {
    cleanupAdSense();
    var wrappers = $$('[data-post-sponsor]');
    if (!wrappers.length) return;

    function pushAd(wrapper) {
      var ins = $('ins.adsbygoogle', wrapper);
      if (!ins || ins.getAttribute('data-ad-pushed') === '1') return;
      if (ins.getAttribute('data-adsbygoogle-status')) return;
      ins.setAttribute('data-ad-pushed', '1');
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch (error) {
        /* keep container intact */
      }
    }

    if ('IntersectionObserver' in window) {
      adsenseObserver = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            if (adsenseObserver) adsenseObserver.unobserve(entry.target);
            pushAd(entry.target);
          });
        },
        { rootMargin: '240px 0px' }
      );
      wrappers.forEach(function (wrapper) {
        adsenseObserver.observe(wrapper);
      });
    } else {
      wrappers.forEach(pushAd);
    }
  }

  /* Search --------------------------------------------------- */
  var SEARCH_HISTORY_KEY = 'lume-search-history';
  var searchState = {
    dialog: null,
    input: null,
    form: null,
    results: null,
    count: null,
    suggestWrap: null,
    recentWrap: null,
    recentList: null,
    highlightEl: null,
    highlightSpring: null,
    highlightPlaced: false,
    items: [],
    active: -1,
    indexPromise: null,
    postsCache: null,
    indexUrl: null,
    seq: 0,
    slashGuard: false,
    slashGuardTimer: 0
  };

  function armSlashGuard() {
    window.clearTimeout(searchState.slashGuardTimer);
    searchState.slashGuard = true;
    searchState.slashGuardTimer = window.setTimeout(function () {
      searchState.slashGuard = false;
    }, 180);
  }

  function disarmSlashGuard() {
    window.clearTimeout(searchState.slashGuardTimer);
    searchState.slashGuard = false;
  }

  function readSearchHistory() {
    try {
      var raw = window.localStorage.getItem(SEARCH_HISTORY_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.filter(function (item) { return typeof item === 'string' && item.trim(); }).slice(0, 5)
        : [];
    } catch (error) {
      return [];
    }
  }

  function writeSearchHistory(list) {
    try {
      if (list.length) window.localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(list));
      else window.localStorage.removeItem(SEARCH_HISTORY_KEY);
    } catch (error) {
      /* ignore */
    }
  }

  function saveSearchHistory(query) {
    var clean = String(query || '').trim();
    if (!clean) return;
    var list = readSearchHistory().filter(function (item) {
      return item.toLowerCase() !== clean.toLowerCase();
    });
    list.unshift(clean);
    writeSearchHistory(list.slice(0, 5));
    renderSearchHistory();
  }

  function clearSearchHistory() {
    writeSearchHistory([]);
    renderSearchHistory();
  }

  function renderSearchHistory() {
    if (!searchState.recentWrap || !searchState.recentList) return;
    var list = readSearchHistory();
    searchState.recentList.innerHTML = '';
    if (!list.length) {
      searchState.recentWrap.hidden = true;
      return;
    }
    var fragment = document.createDocumentFragment();
    list.forEach(function (item) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('data-search-suggest', item);
      btn.textContent = item;
      fragment.appendChild(btn);
    });
    searchState.recentList.appendChild(fragment);
    searchState.recentWrap.hidden = false;
  }

  function buildSnippet(post, terms) {
    var content = String(post.content || '').trim();
    var fallback = String(post.excerpt || '').trim();
    if (!content || !terms || !terms.length) return fallback;

    var lower = content.toLowerCase();
    var earliest = -1;
    for (var i = 0; i < terms.length; i += 1) {
      var idx = lower.indexOf(terms[i]);
      if (idx !== -1 && (earliest === -1 || idx < earliest)) earliest = idx;
    }
    if (earliest === -1) return fallback;

    var start = Math.max(0, earliest - 32);
    var end = Math.min(content.length, earliest + 88);
    var slice = content.slice(start, end).trim();
    if (start > 0) slice = '…' + slice;
    if (end < content.length) slice = slice + '…';
    return slice;
  }

  function tokenize(query) {
    return String(query || '')
      .toLowerCase()
      .split(/[\s,，、]+/)
      .map(function (term) {
        return term.trim();
      })
      .filter(Boolean);
  }

  function searchIndex(url) {
    if (searchState.postsCache) return Promise.resolve(searchState.postsCache);
    if (!searchState.indexPromise) {
      searchState.indexPromise = fetch(url, { credentials: 'same-origin' })
        .then(function (response) {
          if (!response.ok) throw new Error('Search index failed');
          return response.json();
        })
        .then(function (data) {
          searchState.postsCache = Array.isArray(data) ? data : [];
          return searchState.postsCache;
        });
      searchState.indexPromise.catch(function () {
        searchState.indexPromise = null;
      });
    }
    return searchState.indexPromise;
  }

  function searchPosts(posts, terms) {
    if (!terms.length) return [];

    return posts
      .map(function (post) {
        var title = String(post.title || '').toLowerCase();
        var tags = (post.tags || []).join(' ').toLowerCase();
        var categories = (post.categories || []).join(' ').toLowerCase();
        var content = String(post.content || '').toLowerCase();
        var score = 0;

        for (var i = 0; i < terms.length; i += 1) {
          var term = terms[i];
          var hit = false;

          if (title.indexOf(term) !== -1) {
            score += title === term ? 120 : title.indexOf(term) === 0 ? 70 : 42;
            hit = true;
          }
          if (tags.indexOf(term) !== -1) {
            score += 26;
            hit = true;
          }
          if (categories.indexOf(term) !== -1) {
            score += 16;
            hit = true;
          }
          var position = content.indexOf(term);
          if (position !== -1) {
            score += 8 + Math.max(0, 8 - position / 240);
            hit = true;
          }
          if (!hit) return null;
        }

        return { post: post, score: score };
      })
      .filter(Boolean)
      .sort(function (a, b) {
        return b.score - a.score;
      })
      .map(function (item) {
        return item.post;
      });
  }

  function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function appendHighlighted(parent, text, terms) {
    if (!terms.length) {
      parent.textContent = text;
      return;
    }

    var pattern = new RegExp('(' + terms.map(escapeRegExp).join('|') + ')', 'gi');
    var last = 0;
    var match;

    while ((match = pattern.exec(text))) {
      if (match.index > last) {
        parent.appendChild(document.createTextNode(text.slice(last, match.index)));
      }
      var mark = document.createElement('mark');
      mark.textContent = match[0];
      parent.appendChild(mark);
      last = match.index + match[0].length;
      if (match.index === pattern.lastIndex) pattern.lastIndex += 1;
    }

    if (last < text.length) {
      parent.appendChild(document.createTextNode(text.slice(last)));
    }
  }

  function formatDate(value) {
    var date = new Date(value);
    if (isNaN(date.getTime())) return '';
    var month = String(date.getMonth() + 1).padStart(2, '0');
    var day = String(date.getDate()).padStart(2, '0');
    return date.getFullYear() + '-' + month + '-' + day;
  }

  function renderResults(posts, container, terms, options) {
    container.innerHTML = '';
    var isOverlay = !!(options && options.overlay);

    if (!posts.length) {
      if (isOverlay) {
        container.classList.remove('has-highlight');
        searchState.highlightPlaced = false;
      }
      var empty = document.createElement('div');
      empty.className = 'search-empty';
      var emptyTitle = document.createElement('strong');
      emptyTitle.textContent = label('empty', 'Nothing found');
      var emptyHint = document.createElement('p');
      emptyHint.textContent = label('empty-hint', 'Try another keyword.');
      empty.appendChild(emptyTitle);
      empty.appendChild(emptyHint);
      container.appendChild(empty);
      return [];
    }

    if (isOverlay) {
      if (!searchState.highlightEl) {
        var hl = document.createElement('div');
        hl.className = 'search-results__highlight';
        hl.setAttribute('aria-hidden', 'true');
        searchState.highlightEl = hl;
      }
      searchState.highlightPlaced = false;
      container.appendChild(searchState.highlightEl);
      container.classList.add('has-highlight');
    }

    var fragment = document.createDocumentFragment();

    posts.forEach(function (post) {
      var link = document.createElement('a');
      link.className = 'result';
      link.href = post.url;

      var meta = document.createElement('span');
      meta.className = 'result__meta';
      var minutes = post.minutes ? post.minutes + ' ' + label('minutes', 'min read') : '';
      meta.textContent = [formatDate(post.date), minutes].filter(Boolean).join(' · ');

      var title = document.createElement('span');
      title.className = 'result__title';
      appendHighlighted(title, post.title || '', terms);

      var snippet = buildSnippet(post, terms);
      var excerpt = document.createElement('span');
      excerpt.className = 'result__excerpt';
      appendHighlighted(excerpt, snippet, terms);

      link.appendChild(meta);
      link.appendChild(title);
      if (snippet) link.appendChild(excerpt);
      fragment.appendChild(link);
    });

    container.appendChild(fragment);
    return $$('.result', container);
  }

  function setOverlayActive(index, opts) {
    if (!searchState.items.length) return;
    if (typeof opts === 'boolean') opts = { instant: opts };
    opts = opts || {};
    if (index < 0) index = searchState.items.length - 1;
    if (index >= searchState.items.length) index = 0;

    searchState.items.forEach(function (item) {
      item.classList.remove('is-active');
    });

    searchState.active = index;
    var active = searchState.items[index];
    active.classList.add('is-active');

    var y = active.offsetTop;
    var h = active.offsetHeight;
    if (searchState.highlightEl && h) {
      var F = fluid();
      if (F) {
        if (!searchState.highlightSpring) {
          searchState.highlightSpring = F.createSpring2D({
            x: y,
            y: h,
            damping: 1.0,
            response: 0.2,
            precision: 0.25,
            onUpdate: function (hy, hh) {
              if (!searchState.highlightEl) return;
              searchState.highlightEl.style.setProperty('--hl-y', hy.toFixed(1) + 'px');
              searchState.highlightEl.style.setProperty('--hl-h', hh.toFixed(1) + 'px');
            }
          });
        }
        if (opts.instant || !searchState.highlightPlaced || reduceMotion) {
          searchState.highlightPlaced = true;
          searchState.highlightSpring.jump(y, h, false);
        } else {
          searchState.highlightSpring.setTarget(y, h);
        }
      } else {
        searchState.highlightEl.style.setProperty('--hl-y', y + 'px');
        searchState.highlightEl.style.setProperty('--hl-h', h + 'px');
      }
    }

    if (!opts.noScroll) active.scrollIntoView({ block: 'nearest' });
  }

  function runOverlaySearch(query) {
    var terms = tokenize(query);
    searchState.items = [];
    searchState.active = -1;

    if (searchState.suggestWrap) {
      searchState.suggestWrap.style.display = terms.length ? 'none' : '';
    }

    if (!terms.length) {
      renderSearchHistory();
      searchState.results.classList.remove('has-highlight');
      searchState.highlightPlaced = false;
      searchState.results.innerHTML = '';
      searchState.count.textContent = '';
      return;
    }

    var seq = ++searchState.seq;
    var max = Number(searchState.dialog.getAttribute('data-max-results')) || 12;

    function applyFound(posts) {
      if (seq !== searchState.seq) return;
      var found = searchPosts(posts, terms).slice(0, max);
      searchState.items = renderResults(found, searchState.results, terms, { overlay: true });
      searchState.count.textContent = found.length
        ? found.length + ' ' + label('found', 'posts match')
        : '';
      if (searchState.items.length) setOverlayActive(0, { instant: true });
    }

    if (searchState.postsCache) {
      applyFound(searchState.postsCache);
      return;
    }

    if (!searchState.indexPromise) {
      var loading = document.createElement('div');
      loading.className = 'search-loading';
      loading.textContent = searchState.dialog.getAttribute('data-label-loading') || 'Loading index…';
      searchState.results.innerHTML = '';
      searchState.results.appendChild(loading);
    }

    searchIndex(searchState.indexUrl).then(applyFound).catch(function () {
      if (seq !== searchState.seq) return;
      searchState.results.innerHTML = '';
      var empty = document.createElement('div');
      empty.className = 'search-empty';
      empty.textContent = label('empty', 'Nothing found');
      searchState.results.appendChild(empty);
    });
  }

  function openSearch(initialQuery, triggerEl) {
    if (!searchState.dialog) return;
    var F = fluid();
    var panel = $('.search-dialog__panel', searchState.dialog);
    if (F) {
      F.openTopLayer(searchState.dialog, triggerEl, panel, '50% 0%');
    } else if (!searchState.dialog.open) {
      searchState.dialog.showModal();
    }
    body.classList.add('search-open');
    if (typeof initialQuery === 'string') {
      searchState.input.value = initialQuery;
    }
    renderSearchHistory();
    if (searchState.indexUrl) {
      searchIndex(searchState.indexUrl).catch(function () {});
    }
    try {
      searchState.input.focus({ preventScroll: true });
    } catch (error) {
      searchState.input.focus();
    }
    runOverlaySearch(searchState.input.value);
  }

  function finalizeSearchClose(reset) {
    body.classList.remove('search-open');
    if (reset && searchState.input) {
      searchState.input.value = '';
      runOverlaySearch('');
    }
  }

  function closeSearchNow(reset) {
    if (!searchState.dialog) return;
    searchState.dialog.__lumeTopSeq = (searchState.dialog.__lumeTopSeq || 0) + 1;
    searchState.dialog.removeAttribute('data-closing');
    if (searchState.dialog.open) searchState.dialog.close();
    finalizeSearchClose(reset);
  }

  function closeSearch() {
    if (!searchState.dialog || !searchState.dialog.open) return;
    var F = fluid();
    if (F) {
      F.closeTopLayer(searchState.dialog, function () {
        finalizeSearchClose(false);
      });
    } else {
      closeSearchNow(false);
    }
  }

  function initSearchOverlay() {
    var dialog = $('[data-search-dialog]');
    if (!dialog) return;

    searchState.dialog = dialog;
    searchState.input = $('[data-search-input]', dialog);
    searchState.form = $('[data-search-form]', dialog);
    searchState.results = $('[data-search-results]', dialog);
    searchState.count = $('[data-search-count]', dialog);
    searchState.suggestWrap = $('[data-search-suggest-wrap]', dialog);
    searchState.recentWrap = $('[data-search-recent]', dialog);
    searchState.recentList = $('[data-search-recent-list]', dialog);
    searchState.indexUrl = dialog.getAttribute('data-index') || '/search.json';

    if (!searchState.input || !searchState.form) return;
    renderSearchHistory();

    searchState.form.addEventListener('submit', function (event) {
      event.preventDefault();
      var target = searchState.items[searchState.active] || searchState.items[0];
      if (!target) return;
      saveSearchHistory(searchState.input.value);
      closeSearchNow(true);
      navigateTo(target.href);
    });

    searchState.input.addEventListener('beforeinput', function (event) {
      if (!searchState.slashGuard) return;
      if (event.data === '/') {
        event.preventDefault();
        if (event.defaultPrevented) disarmSlashGuard();
      } else {
        disarmSlashGuard();
      }
    });

    var timer;
    searchState.input.addEventListener('input', function () {
      if (searchState.slashGuard) {
        var val = searchState.input.value;
        disarmSlashGuard();
        if (val.charAt(0) === '/') {
          searchState.input.value = val.slice(1);
          window.clearTimeout(timer);
          runOverlaySearch(searchState.input.value);
          return;
        }
      }
      window.clearTimeout(timer);
      if (searchState.postsCache && searchState.postsCache.length <= 500) {
        runOverlaySearch(searchState.input.value);
      } else {
        timer = window.setTimeout(function () {
          runOverlaySearch(searchState.input.value);
        }, 30);
      }
    });

    searchState.input.addEventListener('keydown', function (event) {
      if (!searchState.items.length) return;
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setOverlayActive(searchState.active + 1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setOverlayActive(searchState.active - 1);
      }
    });

    if (searchState.results) {
      searchState.results.addEventListener('mouseover', function (event) {
        var item = event.target.closest ? event.target.closest('.result') : null;
        if (!item) return;
        var idx = searchState.items.indexOf(item);
        if (idx !== -1 && idx !== searchState.active) {
          setOverlayActive(idx, { noScroll: true });
        }
      });
    }

    dialog.addEventListener('click', function (event) {
      var clearBtn = event.target.closest ? event.target.closest('[data-search-clear-history]') : null;
      if (clearBtn) {
        clearSearchHistory();
        searchState.input.focus();
        return;
      }
      var suggestion = event.target.closest ? event.target.closest('[data-search-suggest]') : null;
      if (suggestion) {
        searchState.input.value = suggestion.getAttribute('data-search-suggest');
        runOverlaySearch(searchState.input.value);
        searchState.input.focus();
        return;
      }
      var resultLink = event.target.closest ? event.target.closest('.result') : null;
      if (resultLink && searchState.input.value.trim()) {
        saveSearchHistory(searchState.input.value);
        return;
      }
      if (event.target === dialog) closeSearch();
    });

    dialog.addEventListener('cancel', function (event) {
      event.preventDefault();
      closeSearch();
    });

    dialog.addEventListener('close', function () {
      body.classList.remove('search-open');
      dialog.removeAttribute('data-closing');
    });
  }

  /* Router --------------------------------------------------- */
  var cache = new Map();
  var prefetched = new Set();
  var prefetchTimer = 0;
  var navController = null;
  var navSeq = 0;
  var activeViewTransition = null;
  var vtSeq = 0;

  var progressBar = (function () {
    var showTimer = 0;
    var stepTimer = 0;
    var hideTimer = 0;
    var resetTimer = 0;

    function el() {
      return $('[data-nav-progress]');
    }

    function clearTimers() {
      window.clearTimeout(showTimer);
      window.clearTimeout(stepTimer);
      window.clearTimeout(hideTimer);
      window.clearTimeout(resetTimer);
    }

    return {
      start: function () {
        var bar = el();
        if (!bar) return;
        clearTimers();
        bar.classList.remove('is-active');
        bar.style.transform = 'scaleX(0)';
        showTimer = window.setTimeout(function () {
          bar.classList.add('is-active');
          bar.style.transform = 'scaleX(0.35)';
          stepTimer = window.setTimeout(function () {
            if (bar.classList.contains('is-active')) bar.style.transform = 'scaleX(0.78)';
          }, 260);
        }, 120);
      },
      done: function () {
        var bar = el();
        if (!bar) return;
        clearTimers();
        if (!bar.classList.contains('is-active')) {
          bar.style.transform = 'scaleX(0)';
          return;
        }
        bar.style.transform = 'scaleX(1)';
        hideTimer = window.setTimeout(function () {
          bar.classList.remove('is-active');
          resetTimer = window.setTimeout(function () {
            if (!bar.classList.contains('is-active')) bar.style.transform = 'scaleX(0)';
          }, 200);
        }, 180);
      },
      cancel: function () {
        var bar = el();
        clearTimers();
        if (!bar) return;
        bar.classList.remove('is-active');
        bar.style.transform = 'scaleX(0)';
      }
    };
  })();

  function isEligible(link) {
    if (!link) return false;
    if (link.getAttribute('target') && link.getAttribute('target') !== '_self') return false;
    if (link.hasAttribute('download')) return false;
    if (link.hasAttribute('data-no-router')) return false;

    var rel = link.getAttribute('rel') || '';
    if (/\bexternal\b/.test(rel)) return false;

    var url;
    try {
      url = new URL(link.href, window.location.href);
    } catch (error) {
      return false;
    }

    if (url.origin !== window.location.origin) return false;
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    if (url.pathname.indexOf('/search.json') !== -1) return false;
    if (/\.[a-z0-9]{2,5}$/i.test(url.pathname) && !/\.html?$/i.test(url.pathname)) return false;
    if (url.pathname === window.location.pathname && url.search === window.location.search) return false;

    return true;
  }

  function fetchPage(url, signal) {
    if (cache.has(url)) return cache.get(url);

    var promise = fetch(url, {
      credentials: 'same-origin',
      headers: { 'X-Requested-With': 'Lume' },
      signal: signal
    }).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.text();
    });

    cache.set(url, promise);
    if (cache.size > 12) {
      var oldest = cache.keys().next().value;
      cache.delete(oldest);
    }

    promise.catch(function () {
      cache.delete(url);
    });

    return promise;
  }

  function prefetch(url) {
    if (prefetched.has(url) || cache.has(url)) return;
    prefetched.add(url);
    fetchPage(url).catch(function () {
      prefetched.delete(url);
    });
  }

  function updateHead(parsed) {
    $$('head [data-managed-meta]').forEach(function (element) {
      element.remove();
    });
    $$('[data-managed-meta]', parsed.head).forEach(function (element) {
      document.head.appendChild(element.cloneNode(true));
    });
    if (parsed.title) document.title = parsed.title;
  }

  var navPillState = { readyRaf: 0, navEl: null, posSpring: null, sizeSpring: null, placed: false };

  function updateNavPill(options) {
    options = options || {};
    var nav = $('[data-site-nav]');
    var pill = nav ? $('[data-nav-pill]', nav) : null;
    if (!nav || !pill) return;

    if (nav.offsetParent === null) {
      nav.classList.remove('has-pill', 'is-pill-ready');
      return;
    }

    var active = $('.nav-link[aria-current="page"]', nav);
    if (!active) {
      nav.classList.remove('has-pill');
      return;
    }

    var x = active.offsetLeft;
    var y = active.offsetTop;
    var w = active.offsetWidth;
    var h = active.offsetHeight;
    if (!w || !h) return;

    var F = fluid();
    if (F) {
      if (navPillState.navEl !== nav || !navPillState.posSpring) {
        if (navPillState.posSpring) navPillState.posSpring.destroy();
        if (navPillState.sizeSpring) navPillState.sizeSpring.destroy();
        navPillState.navEl = nav;
        navPillState.placed = false;
        navPillState.posSpring = F.createSpring2D({
          x: x,
          y: y,
          damping: 0.86,
          response: 0.3,
          precision: 0.25,
          onUpdate: function (px, py) {
            nav.style.setProperty('--pill-x', px.toFixed(1) + 'px');
            nav.style.setProperty('--pill-y', py.toFixed(1) + 'px');
          }
        });
        navPillState.sizeSpring = F.createSpring2D({
          x: w,
          y: h,
          damping: 0.86,
          response: 0.3,
          precision: 0.25,
          onUpdate: function (pw, ph) {
            nav.style.setProperty('--pill-w', pw.toFixed(1) + 'px');
            nav.style.setProperty('--pill-h', ph.toFixed(1) + 'px');
          }
        });
      }
      nav.classList.add('has-pill', 'is-spring-driven');
      if (options.instant || !navPillState.placed || reduceMotion) {
        navPillState.placed = true;
        navPillState.posSpring.jump(x, y, false);
        navPillState.sizeSpring.jump(w, h, false);
      } else {
        navPillState.posSpring.setTarget(x, y);
        navPillState.sizeSpring.setTarget(w, h);
      }
      return;
    }

    var hadPill = nav.classList.contains('has-pill');
    if (options.instant || !hadPill || !nav.classList.contains('is-pill-ready')) {
      nav.classList.remove('is-pill-ready');
      window.cancelAnimationFrame(navPillState.readyRaf);
      nav.style.setProperty('--pill-x', x + 'px');
      nav.style.setProperty('--pill-y', y + 'px');
      nav.style.setProperty('--pill-w', w + 'px');
      nav.style.setProperty('--pill-h', h + 'px');
      nav.classList.add('has-pill');
      if (!reduceMotion) {
        navPillState.readyRaf = window.requestAnimationFrame(function () {
          navPillState.readyRaf = window.requestAnimationFrame(function () {
            if (document.body.contains(nav)) nav.classList.add('is-pill-ready');
          });
        });
      }
      return;
    }

    nav.style.setProperty('--pill-x', x + 'px');
    nav.style.setProperty('--pill-y', y + 'px');
    nav.style.setProperty('--pill-w', w + 'px');
    nav.style.setProperty('--pill-h', h + 'px');
    nav.classList.add('has-pill');
  }

  function normalizeNavPath(inputUrl) {
    try {
      var parsedUrl = new URL(inputUrl, window.location.href);
      return '/' + parsedUrl.pathname.replace(/index\.html$/, '').replace(/^\/+/, '');
    } catch (error) {
      var raw = String(inputUrl || '');
      return '/' + raw.replace(/index\.html$/, '').replace(/^\/+/, '');
    }
  }

  function syncNav(options) {
    options = options || {};
    var path = options.path;
    if (!path) {
      var main = document.getElementById('main');
      var raw = main ? main.getAttribute('data-path') || '' : '';
      path = '/' + raw.replace(/index\.html$/, '').replace(/^\/+/, '');
    }

    var siteNav = $('[data-site-nav]');
    var activeDesktopLink = null;
    var navLinks = $$('.nav-link');
    var hasDirectMatch = false;

    navLinks.forEach(function (link) {
      var target = link.getAttribute('data-nav-path') || '/';
      var base = target === '/' ? '/' : target.charAt(target.length - 1) === '/' ? target : target + '/';
      if (target === '/' ? path === '/' : path.indexOf(base) === 0) {
        hasDirectMatch = true;
      }
    });

    var isLibrarySubpath =
      !hasDirectMatch &&
      (path.indexOf('/categories/') === 0 || path.indexOf('/tags/') === 0);

    navLinks.forEach(function (link) {
      var target = link.getAttribute('data-nav-path') || '/';
      var base = target === '/' ? '/' : target.charAt(target.length - 1) === '/' ? target : target + '/';
      var active =
        (target === '/' ? path === '/' : path.indexOf(base) === 0) ||
        (isLibrarySubpath && base === '/archives/');
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
      if (active && siteNav && siteNav.contains(link)) {
        activeDesktopLink = link;
      }
    });

    if (!options.deferPill) updateNavPill(options);
    return activeDesktopLink;
  }

  function focusHeading(main) {
    if (!main) return;
    var heading = main.querySelector('h1');
    var target = heading || main;
    if (heading) heading.setAttribute('tabindex', '-1');
    try {
      target.focus({ preventScroll: true });
    } catch (error) {
      target.focus();
    }
  }

  function ensureRouteStyles(parsed) {
    if (!parsed || !parsed.head) return Promise.resolve();
    var links = parsed.head.querySelectorAll('link[data-route-css]');
    var pending = [];
    Array.prototype.forEach.call(links, function (node) {
      var href = node.getAttribute('href');
      if (!href) return;
      var key = node.getAttribute('data-route-css') || '';
      var exists = key
        ? document.head.querySelector('link[data-route-css="' + key + '"]')
        : document.head.querySelector('link[rel="stylesheet"][href="' + href + '"]');
      if (exists) return;
      pending.push(new Promise(function (resolve) {
        var link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        if (key) link.setAttribute('data-route-css', key);
        var settled = false;
        var done = function () {
          if (settled) return;
          settled = true;
          resolve();
        };
        link.addEventListener('load', done, { once: true });
        link.addEventListener('error', done, { once: true });
        window.setTimeout(done, 600);
        document.head.appendChild(link);
      }));
    });
    return pending.length ? Promise.all(pending) : Promise.resolve();
  }

  function navigateTo(url, options) {
    options = options || {};

    if (!flags.router || !window.fetch || !window.DOMParser) {
      window.location.href = url;
      return Promise.resolve();
    }

    closeSearchNow(true);
    closeLightbox(0, 0, true);
    tocDrawerApi.close(true);
    closeMenu(true);
    cleanupComments();
    var seq = ++navSeq;
    if (navController) {
      try {
        navController.abort();
      } catch (error) {
        /* ignore */
      }
      navController = null;
    }
    navController = typeof AbortController === 'function' ? new window.AbortController() : null;
    var signal = navController ? navController.signal : undefined;

    if (options.push !== false) {
      try {
        window.history.replaceState(
          Object.assign({}, window.history.state || {}, { scrollY: window.pageYOffset }),
          ''
        );
      } catch (error) {
        /* ignore */
      }
    }

    var siteNav = $('[data-site-nav]');
    var prevNavLink = siteNav ? $('.nav-link[aria-current="page"]', siteNav) : null;
    var nextNavLink = syncNav({ path: normalizeNavPath(url) });
    var isNavTabSwitch = !!(
      prevNavLink &&
      nextNavLink &&
      prevNavLink !== nextNavLink &&
      siteNav &&
      siteNav.offsetParent !== null
    );

    progressBar.start();

    function jumpScrollTo(y) {
      root.style.scrollBehavior = 'auto';
      try {
        window.scrollTo({ top: y, left: 0, behavior: 'instant' });
      } catch (error) {
        window.scrollTo(0, y);
      }
      void root.scrollTop;
      root.style.scrollBehavior = '';
    }

    function applySwap(parsed, newMain, targetScroll, useVT) {
      updateHead(parsed);

      var main = document.getElementById('main');
      main.innerHTML = newMain.innerHTML;
      main.setAttribute('data-path', newMain.getAttribute('data-path') || '');
      if (parsed.body && parsed.body.className) body.className = parsed.body.className;
      var pageEl = $('.page', main);
      if (pageEl && useVT) pageEl.classList.add('is-vt-swapped');

      jumpScrollTo(targetScroll);
      root.classList.remove('is-leaving');
      scrollState.lastY = targetScroll;
      if (targetScroll < 120 && scrollState.header) {
        scrollState.header.classList.remove('is-hidden');
        scrollState.isHidden = false;
      }

      initPage({
        skipNav: false,
        instantReveal: targetScroll > 0,
        instantAboveFold: targetScroll === 0
      });
      if (targetScroll > 0) {
        window.requestAnimationFrame(function () {
          if (seq === navSeq) {
            jumpScrollTo(targetScroll);
          }
        });
      }
      focusHeading(main);
      progressBar.done();
    }

    return fetchPage(url, signal)
      .then(function (html) {
        if (seq !== navSeq) return;
        var parsed = new window.DOMParser().parseFromString(html, 'text/html');
        var newMain = parsed.querySelector('#main');
        if (!newMain || !newMain.innerHTML || !newMain.innerHTML.trim()) {
          throw new Error('Missing or empty main');
        }
        return ensureRouteStyles(parsed).then(function () {
          return { parsed: parsed, newMain: newMain };
        });
      })
      .then(function (bundle) {
        if (!bundle || seq !== navSeq) return;
        var parsed = bundle.parsed;
        var newMain = bundle.newMain;

        if (options.push !== false) {
          window.history.pushState({ url: url, scrollY: 0 }, '', url);
        }

        var targetScroll = options.scroll || 0;
        if (activeViewTransition) {
          try {
            if (typeof activeViewTransition.skipTransition === 'function') {
              activeViewTransition.skipTransition();
            }
          } catch (error) {
            /* ignore */
          }
          activeViewTransition = null;
        }
        root.classList.remove('nav-vt', 'theme-vt', 'theme-vt--fade', 'is-theme-changing', 'is-leaving');

        var canVT =
          !isNavTabSwitch &&
          !reduceMotion &&
          !document.hidden &&
          flags.viewTransitions &&
          typeof document.startViewTransition === 'function';

        if (canVT) {
          var currentVtId = ++vtSeq;
          var swapped = false;
          var runSwap = function (useVT) {
            if (swapped) return;
            swapped = true;
            applySwap(parsed, newMain, targetScroll, useVT);
          };

          root.classList.add('nav-vt');
          try {
            var vt = document.startViewTransition(function () {
              runSwap(true);
            });
            activeViewTransition = vt;
            if (vt.ready && typeof vt.ready.catch === 'function') vt.ready.catch(function () {});
            if (vt.updateCallbackDone && typeof vt.updateCallbackDone.catch === 'function') {
              vt.updateCallbackDone.catch(function () {});
            }
            var finishVT = function () {
              if (activeViewTransition === vt) activeViewTransition = null;
              if (currentVtId === vtSeq) root.classList.remove('nav-vt');
              if (seq === navSeq) {
                updateTOCIndicator(true);
                if (document.activeElement === document.body) {
                  focusHeading(document.getElementById('main'));
                }
              }
            };
            vt.finished.then(finishVT, finishVT);
            return;
          } catch (error) {
            root.classList.remove('nav-vt');
            activeViewTransition = null;
            if (swapped) {
              updateTOCIndicator(true);
            } else {
              runSwap(false);
            }
            return;
          }
        }

        applySwap(parsed, newMain, targetScroll, false);
      })
      .catch(function (error) {
        if (error && error.name === 'AbortError') {
          if (seq === navSeq) syncNav();
          return;
        }
        if (seq !== navSeq) return;
        progressBar.cancel();
        root.classList.remove('is-leaving');
        root.classList.remove('nav-vt');
        window.location.href = url;
      })
      .then(function () {
        if (seq === navSeq) navController = null;
      });
  }

  function initRouter() {
    if (!flags.router) return;

    try {
      window.history.replaceState(
        Object.assign({}, window.history.state || {}, {
          url: window.location.href,
          scrollY: scrollState.y || 0
        }),
        ''
      );
    } catch (error) {
      /* ignore */
    }

    document.addEventListener('click', function (event) {
      if (event.defaultPrevented) return;
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      var link = event.target.closest ? event.target.closest('a[href]') : null;
      if (!link || !isEligible(link)) return;

      event.preventDefault();
      closeMenu(true);
      navigateTo(link.href);
    });

    document.addEventListener(
      'pointerdown',
      function (event) {
        var link = event.target.closest ? event.target.closest('a[href]') : null;
        if (!link || !isEligible(link)) return;
        prefetch(link.href);
      },
      { passive: true }
    );

    document.addEventListener(
      'pointerover',
      function (event) {
        var link = event.target.closest ? event.target.closest('a[href]') : null;
        if (!link || !isEligible(link)) return;
        var href = link.href;
        window.clearTimeout(prefetchTimer);
        prefetchTimer = window.setTimeout(function () {
          prefetch(href);
        }, 40);
      },
      { passive: true }
    );

    document.addEventListener('focusin', function (event) {
      var link = event.target.closest ? event.target.closest('a[href]') : null;
      if (!link || !isEligible(link)) return;
      prefetch(link.href);
    });

    window.addEventListener('popstate', function (event) {
      var state = event.state;
      if (!state || !state.url) {
        window.location.reload();
        return;
      }
      navigateTo(state.url, { push: false, scroll: state.scrollY || 0 });
    });
  }

  /* Menu ----------------------------------------------------- */
  var menuApi = { close: function () {} };

  function initMenu() {
    var button = $('[data-menu-toggle]');
    var panel = $('[data-mobile-nav]');
    var scrim = $('[data-nav-scrim]');
    if (!button || !panel) return;

    var F = fluid();
    var mainEl = document.getElementById('main');
    panel.setAttribute('tabindex', '-1');

    var menuState = { open: false, reducedHideTimer: 0 };
    var menuSpring = null;
    var cachedPanelW = 320;

    function offscreenX() {
      return Math.max(280, cachedPanelW + 44);
    }

    function ensureMenuSpring() {
      cachedPanelW = panel.offsetWidth || 320;
      if (F && !menuSpring) {
        panel.classList.add('is-spring-driven');
        if (scrim) scrim.classList.add('is-spring-driven');
        menuSpring = F.createSpring({
          value: offscreenX(),
          damping: 1.0,
          response: 0.32,
          precision: 0.4,
          velPrecision: 2,
          onUpdate: renderMenuX,
          onRest: function (val) {
            if (!menuState.open && val > 8) {
              finalizeClosed();
            }
          }
        });
      }
      return menuSpring;
    }

    function renderMenuX(x) {
      if (reduceMotion) {
        panel.style.transform = '';
        panel.style.opacity = '';
        if (scrim) scrim.style.opacity = '';
        if (mainEl) {
          mainEl.style.transform = '';
          mainEl.style.borderRadius = '';
        }
        return;
      }
      var maxX = offscreenX();
      var ratio = clamp(1 - x / maxX, 0, 1);
      panel.style.transform = 'translate3d(' + x.toFixed(1) + 'px, 0, 0)';
      panel.style.opacity = ratio.toFixed(3);
      if (scrim) scrim.style.opacity = ratio.toFixed(3);
      if (mainEl) {
        if (ratio > 0.002) {
          mainEl.style.transform = 'scale(' + (1 - 0.025 * ratio).toFixed(4) + ')';
          mainEl.style.borderRadius = (18 * ratio).toFixed(1) + 'px';
        } else {
          mainEl.style.transform = '';
          mainEl.style.borderRadius = '';
        }
      }
    }

    function finalizeClosed() {
      if (menuState.open) return;
      panel.setAttribute('inert', '');
      panel.setAttribute('aria-hidden', 'true');
      if (mainEl) {
        mainEl.style.transform = '';
        mainEl.style.borderRadius = '';
      }
      if (reduceMotion) {
        panel.style.visibility = '';
      } else {
        panel.style.visibility = 'hidden';
      }
      panel.style.transform = '';
      panel.style.opacity = '';
      if (scrim) {
        scrim.hidden = true;
        scrim.setAttribute('aria-hidden', 'true');
        scrim.style.opacity = '';
      }
      if (panel.contains(document.activeElement)) {
        try {
          button.focus({ preventScroll: true });
        } catch (error) {
          /* ignore */
        }
      }
    }

    function set(open, opts) {
      opts = opts || {};
      window.clearTimeout(menuState.reducedHideTimer);
      menuState.reducedHideTimer = 0;
      menuState.open = !!open;
      scrollState.menuOpen = !!open;

      if (open) {
        panel.removeAttribute('inert');
        panel.setAttribute('aria-hidden', 'false');
        if (reduceMotion) {
          panel.style.visibility = '';
          panel.style.transform = '';
          panel.style.opacity = '';
        } else {
          panel.style.visibility = 'visible';
        }
        if (scrim) {
          scrim.hidden = false;
          scrim.setAttribute('aria-hidden', 'false');
          if (reduceMotion) scrim.style.opacity = '';
        }
        body.classList.add('menu-open');
        button.setAttribute('aria-expanded', 'true');
        if (scrollState.header) scrollState.header.classList.remove('is-hidden');
        requestScrollUpdate();

        if (!reduceMotion) {
          var springInst = ensureMenuSpring();
          if (springInst) {
            if (opts.immediate) {
              springInst.jump(0, false);
            } else {
              springInst.setTarget(0, {
                damping: opts.fromDrag ? 0.84 : 1.0,
                response: opts.fromDrag ? 0.3 : 0.32,
                velocity: typeof opts.velocity === 'number' ? opts.velocity : 0
              });
            }
          }
        }
        if (!opts.fromDrag) {
          try {
            panel.focus({ preventScroll: true });
          } catch (error) {
            /* ignore */
          }
        }
        return;
      }

      body.classList.remove('menu-open');
      button.setAttribute('aria-expanded', 'false');
      requestScrollUpdate();

      if (opts.immediate || reduceMotion || !menuSpring) {
        if (menuSpring) {
          menuSpring.stop();
          if (!reduceMotion) menuSpring.jump(offscreenX(), false);
        }
        if (reduceMotion && !opts.immediate) {
          panel.setAttribute('inert', '');
          panel.setAttribute('aria-hidden', 'true');
          panel.style.visibility = '';
          panel.style.transform = '';
          panel.style.opacity = '';
          if (panel.contains(document.activeElement)) {
            try {
              button.focus({ preventScroll: true });
            } catch (error) {
              /* ignore */
            }
          }
          menuState.reducedHideTimer = window.setTimeout(finalizeClosed, 170);
        } else {
          finalizeClosed();
        }
        return;
      }

      menuSpring.setTarget(offscreenX(), {
        damping: 1.0,
        response: 0.28,
        velocity: typeof opts.velocity === 'number' ? opts.velocity : 0
      });
    }

    menuApi.close = function (immediate) {
      var stillVisible = (scrim && !scrim.hidden) || panel.style.visibility === 'visible';
      if (immediate ? (menuState.open || body.classList.contains('menu-open') || stillVisible) : (menuState.open || body.classList.contains('menu-open'))) {
        set(false, { immediate: !!immediate });
      }
    };

    button.addEventListener('click', function () {
      set(!menuState.open);
    });

    if (scrim) {
      scrim.addEventListener('click', function () {
        set(false);
      });
    }

    panel.addEventListener('click', function (event) {
      if (event.target.closest('[data-random-post]')) {
        set(false, { immediate: true });
      } else if (event.target.closest('a') || event.target.closest('[data-menu-close]')) {
        set(false);
      }
    });

    if (F) {
      var drag = null;
      var tracker = F.createVelocityTracker(100);

      panel.addEventListener('pointerdown', function (event) {
        if (reduceMotion || event.button !== 0 || !menuState.open) return;
        var sp = ensureMenuSpring();
        if (!sp) return;
        drag = {
          id: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          baseX: sp.getValue(),
          committed: false,
          aborted: false
        };
        tracker.reset();
        tracker.push(event.clientX, event.clientY, window.performance ? performance.now() : Date.now());
      });

      panel.addEventListener('pointermove', function (event) {
        if (!drag || drag.aborted || event.pointerId !== drag.id || !menuSpring) return;
        var dx = event.clientX - drag.startX;
        var dy = event.clientY - drag.startY;
        if (!drag.committed) {
          if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
            drag.aborted = true;
            return;
          }
          if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
            drag.committed = true;
            menuSpring.stop();
            try {
              panel.setPointerCapture(event.pointerId);
            } catch (error) {
              /* ignore */
            }
          } else {
            return;
          }
        }
        tracker.push(event.clientX, event.clientY, window.performance ? performance.now() : Date.now());
        var raw = drag.baseX + dx;
        var nextX = raw < 0 ? F.rubberband(raw, panel.offsetWidth || 320, 0.28) : raw;
        menuSpring.jump(nextX, false);
      });

      var endMenuDrag = function (event) {
        if (!drag) return;
        if (event && event.pointerId !== undefined && event.pointerId !== drag.id) return;
        var committed = drag.committed;
        drag = null;
        if (!committed) return;

        var v = tracker.get();
        var curX = menuSpring.getValue();
        var maxX = offscreenX();
        var projected = curX + F.project(v.vx, 0.99);
        if (projected > maxX * 0.4) {
          F.haptic('snap');
          set(false, { velocity: v.vx });
        } else {
          set(true, { fromDrag: true, velocity: v.vx });
        }
      };

      panel.addEventListener('pointerup', endMenuDrag);
      panel.addEventListener('pointercancel', endMenuDrag);
    }

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && menuState.open) set(false);
    });

    window.addEventListener('resize', function () {
      if (window.innerWidth > 900 && menuState.open) set(false, { immediate: true });
    });
  }

  function closeMenu(immediate) {
    menuApi.close(immediate);
  }

  function initToTop() {
    var button = $('[data-to-top]');
    if (!button) return;
    button.addEventListener('click', function () {
      var F = fluid();
      if (F) F.haptic('tap');
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    });
  }

  /* Page lifecycle ------------------------------------------- */
  function initPage(options) {
    options = options || {};
    initReveal(document, {
      instant: !!options.instantReveal,
      instantAboveFold: !!options.instantAboveFold
    });
    initAmbientPause();
    initImages();
    initCoverFallback();
    initOutdatedNotice();
    initCopyLink();
    initReadingFocus();
    initTables();
    initTabs();
    initMermaid();
    initCodeBlocks();
    initMath();
    initLightboxPage();
    syncTocDrawer();
    initTOC();
    initScrollBlur(document.getElementById('main') || document);
    initComments();
    initAdSense();
    refreshScrollTargets();
    if (!options.skipNav) syncNav();
    updateScroll();

    if (window.location.hash) {
      window.setTimeout(function () {
        scrollToHash(window.location.hash, false);
      }, 30);
    }

    if (window.LumeExtras && typeof window.LumeExtras.init === 'function') {
      window.LumeExtras.init();
    }
  }

  function initGlobalSearchTriggers() {
    var isApple = /(Mac|iPhone|iPad|iPod)/i.test(
      (navigator.platform || '') + ' ' + (navigator.userAgent || '')
    );
    var kbdLabel = isApple ? '⌘K' : 'Ctrl K';
    $$('[data-search-kbd]').forEach(function (kbd) {
      kbd.textContent = kbdLabel;
    });

    document.addEventListener('click', function (event) {
      var trigger = event.target.closest ? event.target.closest('[data-search-open]') : null;
      if (!trigger) return;
      event.preventDefault();
      closeMenu(true);
      openSearch(undefined, trigger);
    });

    document.addEventListener('keydown', function (event) {
      if (!searchState.dialog) return;
      var isCmdK = (event.metaKey || event.ctrlKey) && String(event.key).toLowerCase() === 'k';
      if (isCmdK) {
        event.preventDefault();
        if (searchState.dialog.open) closeSearch();
        else openSearch(undefined, null);
        return;
      }
      if (
        event.key === '/' &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !searchState.dialog.open
      ) {
        var target = event.target;
        var tag = target && target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          (target && target.isContentEditable)
        ) {
          return;
        }
        event.preventDefault();
        closeMenu(true);
        armSlashGuard();
        openSearch(undefined, null);
      }
    });
  }

  function checkInitialSearchQuery() {
    if (!searchState.dialog || !window.location.search) return;
    try {
      var params = new window.URLSearchParams(window.location.search);
      var query = (params.get('q') || '').trim();
      if (query) openSearch(query);
    } catch (error) {
      /* ignore */
    }
  }

  var mainResizeObserver = null;
  var mainObservedEl = null;
  var lastMainWidth = -1;
  var lastMainHeight = -1;

  function initMainResizeObserver() {
    if (typeof window.ResizeObserver !== 'function') return;
    var mainEl = document.getElementById('main');
    if (!mainEl) return;
    if (!mainResizeObserver) {
      mainResizeObserver = new window.ResizeObserver(function (entries) {
        var entry = entries && entries.length ? entries[entries.length - 1] : null;
        var rect = entry && entry.contentRect;
        var w = rect ? Math.round(rect.width) : mainEl.offsetWidth;
        var h = rect ? Math.round(rect.height) : mainEl.offsetHeight;
        if (lastMainWidth === -1 && lastMainHeight === -1) {
          lastMainWidth = w;
          lastMainHeight = h;
          return;
        }
        if (w !== lastMainWidth || h !== lastMainHeight) {
          lastMainWidth = w;
          lastMainHeight = h;
          markLayoutMetricsDirty(true);
        }
      });
    }
    if (mainObservedEl !== mainEl) {
      if (mainObservedEl) mainResizeObserver.unobserve(mainObservedEl);
      mainResizeObserver.observe(mainEl);
      mainObservedEl = mainEl;
    }
  }

  function initGlobalMotionListeners() {
    initMainResizeObserver();
    var syncVisibility = function () {
      root.classList.toggle('is-page-hidden', !!document.hidden);
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);

    var layoutTimer = 0;
    window.addEventListener(
      'resize',
      function () {
        window.clearTimeout(layoutTimer);
        layoutTimer = window.setTimeout(function () {
          markLayoutMetricsDirty(true);
          updateNavPill({ instant: true });
          updateTOCIndicator(true);
        }, 60);
      },
      { passive: true }
    );

    if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
      document.fonts.ready
        .then(function () {
          markLayoutMetricsDirty(false);
          window.requestAnimationFrame(function () {
            updateNavPill({ instant: true });
            if (tocState.list) updateTOCIndicator(true);
          });
        })
        .catch(function () {});
    }
  }

  function boot() {
    initScroll();
    initMenu();
    initToTop();
    initGlobalSearchTriggers();
    initAnchorScroll();
    initRouter();
    if (window.LumeExtras && typeof window.LumeExtras.boot === 'function') {
      window.LumeExtras.boot();
    }
    syncNav({ instant: true, deferPill: true });

    var slice4 = function () {
      if (window.LumeExtras && typeof window.LumeExtras.init === 'function') {
        window.LumeExtras.init();
      }
      scrollState.booted = true;
      checkInitialSearchQuery();
      if (window.location.hash) {
        window.setTimeout(function () {
          scrollToHash(window.location.hash, false);
        }, 30);
      }
    };

    var slice3b = function () {
      initTocDrawer();
      syncTocDrawer();
      initTOC({ lazyMeasure: true });
      initAmbientPause();
      initScrollBlur(document);
      initComments();
      initAdSense();
      window.setTimeout(slice4, 24);
    };

    var slice3a = function () {
      initSearchOverlay();
      initLightboxGlobal();
      initLightboxPage();
      window.setTimeout(slice3b, 24);
    };

    var slice2 = function () {
      initTables();
      initTabs();
      initMermaid();
      initMath();
      initCodeBlocks({
        chunked: true,
        onDone: function () {
          window.setTimeout(slice3a, 24);
        }
      });
    };

    var slice1b = function () {
      refreshScrollTargets();
      initReveal(document, { deferObserve: true });
      updateScroll();
      initGlobalMotionListeners();
      window.requestAnimationFrame(function () {
        updateNavPill({ instant: true });
      });
      window.setTimeout(slice2, 24);
    };

    var slice1a = function () {
      initImages();
      initCoverFallback();
      initOutdatedNotice();
      initCopyLink();
      initReadingFocus();
      window.setTimeout(slice1b, 24);
    };

    window.setTimeout(slice1a, 24);
  }

  function scheduleBoot() {
    initTheme();
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(function () {
        window.setTimeout(boot, 0);
      });
    } else {
      window.setTimeout(boot, 0);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scheduleBoot);
  } else {
    scheduleBoot();
  }

  if (typeof motionQuery.addEventListener === 'function') {
    motionQuery.addEventListener('change', function (event) {
      reduceMotion = event.matches;
      if (reduceMotion) {
        revealAll(document);
      }
    });
  }

  window.Lume = {
    navigate: navigateTo,
    openSearch: openSearch,
    closeSearch: closeSearchNow,
    toast: showToast
  };
})();
