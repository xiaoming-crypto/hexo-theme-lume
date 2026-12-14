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
    heroSnap: root.getAttribute('data-hero-snap') === 'true',
    peek: root.getAttribute('data-peek') !== 'false',
    ripple: root.getAttribute('data-ripple') !== 'false',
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
    y: window.pageYOffset || 0,
    lastY: window.pageYOffset || 0,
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

  function syncGiscus(theme) {
    var frame = $('iframe.giscus-frame');
    if (!frame || !frame.contentWindow) return;
    frame.contentWindow.postMessage(
      { giscus: { setConfig: { theme: theme === 'dark' ? 'dark' : 'light' } } },
      'https://giscus.app'
    );
  }

  var themeChangeTimer = 0;

  function syncThemeColor(theme) {
    var color = theme === 'dark' ? '#000000' : '#f5f5f7';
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
    syncGiscus(theme);
    if (typeof rerenderMermaid === 'function') rerenderMermaid(theme);
  }

  function toggleTheme(event) {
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
    var x = event && typeof event.clientX === 'number' ? event.clientX : window.innerWidth - 48;
    var y = event && typeof event.clientY === 'number' ? event.clientY : 48;
    var apply = function () {
      if (matchSystem) {
        clearStoredTheme();
        setTheme(next, true);
      } else {
        setTheme(next, false);
      }
    };
    var toastText = matchSystem
      ? (next === 'dark'
        ? label('theme-dark-auto', 'Back to dark (following system)')
        : label('theme-light-auto', 'Back to light (following system)'))
      : (next === 'dark'
        ? label('theme-dark', 'Switched to dark mode')
        : label('theme-light', 'Switched to light mode'));

    var runInstantFallback = function () {
      root.classList.add('is-theme-changing');
      apply();
      showToast(toastText);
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
      var useRipple = !!flags.ripple;
      root.classList.add('is-theme-changing', 'theme-vt');
      if (!useRipple) root.classList.add('theme-vt--fade');
      try {
        var transition = document.startViewTransition(apply);
        activeViewTransition = transition;
        if (transition.ready && typeof transition.ready.catch === 'function') {
          if (useRipple) {
            transition.ready
              .then(function () {
                var radius = Math.hypot(
                  Math.max(x, window.innerWidth - x),
                  Math.max(y, window.innerHeight - y)
                );
                root.animate(
                  {
                    clipPath: [
                      'circle(0px at ' + x + 'px ' + y + 'px)',
                      'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)'
                    ]
                  },
                  {
                    duration: 380,
                    easing: 'cubic-bezier(.22,1,.36,1)',
                    pseudoElement: '::view-transition-new(root)'
                  }
                );
              })
              .catch(function () {});
          } else {
            transition.ready.catch(function () {});
          }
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
        showToast(toastText);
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
    if (scrollState.metricsDirty || scrollState.vh !== vh) {
      measureScrollMetrics(y, vh);
    }
    var docHeight = scrollState.docHeight || vh;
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

    var toReveal = revealPending.length ? collectPendingReveals(vh) : [];
    var nextTocHeading = tocState.headings.length ? findActiveTOCHeading(y, vh, docHeight) : undefined;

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
        { rootMargin: '0px 0px 48px 0px', threshold: 0 }
      );
    }

    var instantEls = [];
    var enterEls = [];
    var vh = window.innerHeight || document.documentElement.clientHeight || 800;
    $$('[data-reveal]', area).forEach(function (element) {
      if (element.classList.contains('is-in')) return;
      var rect = element.getBoundingClientRect();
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
        if (!element.style.getPropertyValue('--i')) {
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

    var vh = window.innerHeight || document.documentElement.clientHeight || 800;
    nodes.forEach(function (node) {
      var rect = node.getBoundingClientRect();
      var visible =
        rect.width > 0 &&
        rect.height > 0 &&
        rect.bottom >= -60 &&
        rect.top <= vh + 60;
      node.setAttribute('data-anim-paused', visible && !document.hidden ? 'false' : 'true');
      ambientObserver.observe(node);
    });
  }

  /* Cursor cover peek ---------------------------------------- */
  function initPeek() {
    if (!flags.peek) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    var peek = $('[data-peek]');
    if (!peek) return;
    var image = $('[data-peek-img]', peek);
    var F = fluid();
    var state = { shown: false };
    var width = 280;
    var height = 192;

    var spring = F ? F.createSpring2D({
      x: 0,
      y: 0,
      damping: 1.0,
      response: 0.24,
      precision: 0.3,
      velPrecision: 1,
      onUpdate: function (x, y) {
        peek.style.setProperty('--x', x.toFixed(1) + 'px');
        peek.style.setProperty('--y', y.toFixed(1) + 'px');
      }
    }) : null;

    function place(event) {
      var gap = 28;
      var cx = event.clientX + gap + width / 2;
      if (cx + width / 2 > window.innerWidth - 18) {
        cx = event.clientX - gap - width / 2;
      }
      var cy = clamp(event.clientY, height / 2 + 18, window.innerHeight - height / 2 - 18);
      if (!state.shown) {
        state.shown = true;
        if (spring) {
          spring.jump(cx, cy);
        } else {
          peek.style.setProperty('--x', cx + 'px');
          peek.style.setProperty('--y', cy + 'px');
        }
      } else if (spring) {
        spring.setTarget(cx, cy);
      } else {
        peek.style.setProperty('--x', cx + 'px');
        peek.style.setProperty('--y', cy + 'px');
      }
    }

    function show(entry, event) {
      var src = entry.getAttribute('data-cover');
      if (!src) return;
      if (image.getAttribute('src') !== src) {
        image.classList.remove('is-loaded');
        image.src = src;
        if (image.complete && image.naturalWidth) image.classList.add('is-loaded');
      }
      peek.classList.add('is-on');
      place(event);
    }

    function hide() {
      state.shown = false;
      peek.classList.remove('is-on');
      if (spring) spring.stop();
    }

    document.addEventListener(
      'pointerover',
      function (event) {
        if (event.pointerType && event.pointerType !== 'mouse') return;
        var entry = event.target.closest ? event.target.closest('.entry[data-cover]') : null;
        if (!entry) return;
        if (event.relatedTarget && entry.contains(event.relatedTarget)) return;
        show(entry, event);
      },
      { passive: true }
    );

    document.addEventListener(
      'pointerout',
      function (event) {
        var entry = event.target.closest ? event.target.closest('.entry[data-cover]') : null;
        if (!entry) return;
        if (event.relatedTarget && entry.contains(event.relatedTarget)) return;
        hide();
      },
      { passive: true }
    );

    document.addEventListener(
      'pointermove',
      function (event) {
        if (!state.shown) return;
        place(event);
      },
      { passive: true }
    );

    window.addEventListener('scroll', hide, { passive: true });

    if (image) {
      image.addEventListener('load', function () {
        image.classList.add('is-loaded');
      });
    }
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

  function initCodeBlocks() {
    var copyLabel = label('copy', 'Copy');
    var copiedLabel = label('copied', 'Copied');
    var failedLabel = label('copy-failed', 'Failed');
    var copyingLabel = label('copying', 'Copying…');
    var wrapLabel = label('wrap', 'Wrap');
    var unwrapLabel = label('unwrap', 'Unwrap');
    var expandLabel = label('expand-code', 'Expand');
    var collapseLabel = label('collapse-code', 'Collapse');

    $$('.post-body pre').forEach(function (pre) {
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

      var firstGutter = figure ? $('td.gutter .line', figure) : null;
      var startLine = firstGutter ? parseInt(firstGutter.textContent, 10) : 1;
      var lineSpans = $$('.line', code);
      var rawText = extractCodeText(code);
      var lineCount = lineSpans.length || rawText.replace(/\n$/, '').split('\n').length;

      var block = document.createElement('div');
      block.className = 'code-block';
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
          if (ok && window.LumeExtras && typeof window.LumeExtras.celebrate === 'function') {
            window.LumeExtras.celebrate(button);
          }
          resetTimer = window.setTimeout(function () {
            resetTimer = null;
            if (!document.body.contains(button)) return;
            button.setAttribute('data-state', 'idle');
            buttonLabel.textContent = copyLabel;
          }, ok ? 1500 : 1900);
        });
      });
    });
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
        if (window.LumeExtras && typeof window.LumeExtras.celebrate === 'function') {
          window.LumeExtras.celebrate(btn);
        }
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

    applyReadingFocus(btn, readFocusPref(), false);

    btn.addEventListener('click', function () {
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

  function initTOC() {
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

    updateTOCActive();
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
    var group = tocState.map.get(heading);
    if (!group) {
      if (tocState.list) tocState.list.classList.remove('has-indicator');
      return;
    }
    group.forEach(function (link) {
      link.classList.add('is-active');
      link.setAttribute('aria-current', 'true');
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

  function loadTwikooScript(cdn) {
    if (window.twikoo) return Promise.resolve(window.twikoo);
    if (twikooPromise) return twikooPromise;

    var sources = [
      cdn,
      'https://cdn.jsdelivr.net/npm/twikoo@1.6.44/dist/twikoo.all.min.js',
      'https://cdn.staticfile.org/twikoo/1.6.44/twikoo.all.min.js'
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

  var walineInstance = null;

  function destroyWaline() {
    if (walineInstance && typeof walineInstance.destroy === 'function') {
      try {
        walineInstance.destroy();
      } catch (error) {
        /* ignore */
      }
    }
    walineInstance = null;
  }

  function initComments() {
    var container = $('[data-comments]');
    if (!container || container.hasAttribute('data-comments-ready')) return;
    var mount = $('[data-comments-mount]', container);
    if (!mount) return;
    container.setAttribute('data-comments-ready', '1');
    destroyWaline();

    var provider = container.getAttribute('data-provider') || 'giscus';

    function showCommentError() {
      if (!document.body.contains(mount)) return;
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
      var observer = new window.MutationObserver(function () {
        if (reveal()) observer.disconnect();
      });
      observer.observe(countNode, { childList: true, characterData: true, subtree: true });
    }

    function initTwikoo() {
      var envId = container.getAttribute('data-env-id');
      if (!envId) return;
      var countEl = $('[data-comment-count]');
      var countWrap = $('[data-comment-count-wrap]');

      loadTwikooScript(container.getAttribute('data-cdn'))
        .then(function (twikoo) {
          observeVisitorCount();
          twikoo.init({
            envId: envId,
            el: mount,
            region: container.getAttribute('data-region') || undefined,
            lang: container.getAttribute('data-lang') || 'zh-CN',
            path: window.location.pathname
          });

          if (countEl && typeof twikoo.getCommentsCount === 'function') {
            twikoo
              .getCommentsCount({ envId: envId, urls: [window.location.pathname], includeReply: false })
              .then(function (result) {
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

    function initGiscus() {
      var script = document.createElement('script');
      script.src = 'https://giscus.app/client.js';
      script.async = true;
      script.crossOrigin = 'anonymous';

      var attributes = {
        'data-repo': container.getAttribute('data-repo'),
        'data-repo-id': container.getAttribute('data-repo-id'),
        'data-category': container.getAttribute('data-category'),
        'data-category-id': container.getAttribute('data-category-id'),
        'data-mapping': container.getAttribute('data-mapping'),
        'data-strict': container.getAttribute('data-strict'),
        'data-reactions-enabled': container.getAttribute('data-reactions-enabled'),
        'data-emit-metadata': '0',
        'data-input-position': container.getAttribute('data-input-position'),
        'data-theme': currentTheme() === 'dark' ? 'dark' : 'light',
        'data-lang': container.getAttribute('data-lang'),
        'data-loading': 'lazy'
      };

      Object.keys(attributes).forEach(function (key) {
        if (attributes[key]) script.setAttribute(key, attributes[key]);
      });

      mount.appendChild(script);
    }

    function initWaline() {
      var serverURL = container.getAttribute('data-server-url');
      if (!serverURL) return;
      var cssUrl = container.getAttribute('data-waline-css') || 'https://cdn.jsdelivr.net/npm/@waline/client@3/dist/waline.css';
      var jsUrl = container.getAttribute('data-waline-js') || 'https://cdn.jsdelivr.net/npm/@waline/client@3/dist/waline.umd.js';
      if (cssUrl) loadExternalStyle(cssUrl);

      loadExternalScript(jsUrl)
        .then(function () {
          if (!document.body.contains(mount)) return;
          var walineApi = window.Waline && (typeof window.Waline.init === 'function' ? window.Waline : window.Waline.default);
          if (!walineApi || typeof walineApi.init !== 'function') {
            throw new Error('Waline unavailable');
          }
          destroyWaline();
          walineInstance = walineApi.init({
            el: mount,
            serverURL: serverURL,
            path: window.location.pathname,
            lang: container.getAttribute('data-lang') || 'zh-CN',
            dark: 'html[data-theme="dark"]',
            reaction: container.getAttribute('data-waline-reaction') === 'true',
            pageview: container.getAttribute('data-waline-pageview') === 'true',
            comment: container.getAttribute('data-waline-comment') === 'true'
          });
        })
        .catch(showCommentError);
    }

    var load = provider === 'twikoo' ? initTwikoo : (provider === 'waline' ? initWaline : initGiscus);
    var started = false;

    if (!mount.childNodes.length) {
      var loading = document.createElement('p');
      loading.className = 'comments__loading';
      loading.textContent = container.getAttribute('data-label-loading') || 'Loading comments…';
      mount.appendChild(loading);
    }

    function run() {
      if (started) return;
      started = true;
      var placeholder = mount.querySelector('.comments__loading');
      if (placeholder) placeholder.remove();
      load();
    }

    if (container.getAttribute('data-lazyload') !== 'false' && 'IntersectionObserver' in window) {
      var observer = new IntersectionObserver(
        function (entries) {
          if (!entries[0].isIntersecting) return;
          observer.disconnect();
          run();
        },
        { rootMargin: '1200px' }
      );
      observer.observe(container);
    } else {
      run();
    }

    window.setTimeout(function () {
      if (!started && document.body.contains(container)) run();
    }, 2500);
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
      if (isOverlay) link.setAttribute('role', 'option');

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
      item.setAttribute('aria-selected', 'false');
    });

    searchState.active = index;
    var active = searchState.items[index];
    active.classList.add('is-active');
    active.setAttribute('aria-selected', 'true');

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

  function trackPageView() {
    try {
      if (typeof window.gtag === 'function') {
        window.gtag('event', 'page_view', {
          page_path: window.location.pathname + window.location.search,
          page_location: window.location.href,
          page_title: document.title
        });
      }
      if (window.umami && typeof window.umami.track === 'function') {
        window.umami.track();
      }
    } catch (error) {
      /* ignore */
    }
  }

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

    updateNavPill(options);
    return activeDesktopLink;
  }

  function focusHeading(main) {
    var heading = main.querySelector('h1');
    if (!heading) return;
    heading.setAttribute('tabindex', '-1');
    try {
      heading.focus({ preventScroll: true });
    } catch (error) {
      heading.focus();
    }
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
      destroyWaline();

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
        instantAboveFold: !!useVT && targetScroll === 0
      });
      if (targetScroll > 0) {
        window.requestAnimationFrame(function () {
          if (seq === navSeq) {
            jumpScrollTo(targetScroll);
          }
        });
      }
      focusHeading(main);
      trackPageView();
      progressBar.done();
    }

    return fetchPage(url, signal)
      .then(function (html) {
        if (seq !== navSeq) return;
        var parsed = new window.DOMParser().parseFromString(html, 'text/html');
        var newMain = parsed.querySelector('#main');
        if (!newMain) throw new Error('Missing main');

        if (options.push !== false) {
          window.history.pushState({ url: url, scrollY: 0 }, '', url);
        }

        var targetScroll = options.scroll || 0;
        var canVT =
          !isNavTabSwitch &&
          !reduceMotion &&
          !document.hidden &&
          flags.viewTransitions &&
          typeof document.startViewTransition === 'function';

        if (canVT) {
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
          root.classList.remove('theme-vt', 'theme-vt--fade', 'is-theme-changing');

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

        root.classList.remove('is-leaving');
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
          scrollY: window.pageYOffset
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
    panel.classList.add('is-spring-driven');
    if (scrim) scrim.classList.add('is-spring-driven');

    var menuState = { open: false, reducedHideTimer: 0 };

    function offscreenX() {
      return Math.max(280, (panel.offsetWidth || 320) + 44);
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
        panel.style.transform = '';
        panel.style.opacity = '';
      } else {
        panel.style.visibility = 'hidden';
      }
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

    var menuSpring = F ? F.createSpring({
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
    }) : null;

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

        if (!reduceMotion && menuSpring) {
          if (opts.immediate) {
            menuSpring.jump(0, false);
          } else {
            menuSpring.setTarget(0, {
              damping: opts.fromDrag ? 0.84 : 1.0,
              response: opts.fromDrag ? 0.3 : 0.32,
              velocity: typeof opts.velocity === 'number' ? opts.velocity : 0
            });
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
      if (menuState.open || body.classList.contains('menu-open')) {
        set(false, { immediate: !!immediate });
      }
    };

    set(false, { immediate: true });

    button.addEventListener('click', function () {
      set(!menuState.open);
    });

    if (scrim) {
      scrim.addEventListener('click', function () {
        set(false);
      });
    }

    panel.addEventListener('click', function (event) {
      if (event.target.closest('a') || event.target.closest('[data-menu-close]')) set(false);
    });

    if (F && menuSpring) {
      var drag = null;
      var tracker = F.createVelocityTracker(100);

      panel.addEventListener('pointerdown', function (event) {
        if (reduceMotion || event.button !== 0 || !menuState.open) return;
        drag = {
          id: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          baseX: menuSpring.getValue(),
          committed: false,
          aborted: false
        };
        tracker.reset();
        tracker.push(event.clientX, event.clientY, window.performance ? performance.now() : Date.now());
      });

      panel.addEventListener('pointermove', function (event) {
        if (!drag || drag.aborted || event.pointerId !== drag.id) return;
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
    document.documentElement.classList.toggle('has-hero', !!document.querySelector('.hero'));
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

  function initHeroSnap() {
    if (!flags.heroSnap) return;
    var activeSnapDir = 0;
    var snapIdleTimer = 0;

    var cancelSnap = function () {
      window.clearTimeout(snapIdleTimer);
      snapIdleTimer = 0;
      activeSnapDir = 0;
    };
    window.addEventListener('touchstart', cancelSnap, { passive: true });
    window.addEventListener('pointerdown', cancelSnap, { passive: true });
    window.addEventListener('scroll', function () {
      if (!activeSnapDir) return;
      window.clearTimeout(snapIdleTimer);
      snapIdleTimer = window.setTimeout(cancelSnap, 120);
    }, { passive: true });
    if ('onscrollend' in window) {
      window.addEventListener('scrollend', cancelSnap, { passive: true });
    }

    window.addEventListener(
      'wheel',
      function (event) {
        if (reduceMotion || event.ctrlKey) return;
        if (!document.documentElement.classList.contains('has-hero')) return;
        if (document.body.classList.contains('menu-open')) return;

        if (activeSnapDir !== 0) {
          if ((activeSnapDir > 0 && event.deltaY < -4) || (activeSnapDir < 0 && event.deltaY > 4)) {
            activeSnapDir = 0;
            return;
          }
          event.preventDefault();
          return;
        }

        var hero = $('.hero');
        var feed = document.getElementById('latest');
        if (!hero || !feed) return;
        if (hero.offsetHeight > window.innerHeight + 8) return;

        var y = window.pageYOffset;
        var snapOffset = parseInt(window.getComputedStyle(feed).scrollMarginTop, 10) || 96;
        var feedTop = feed.getBoundingClientRect().top + y - snapOffset;
        var target = Math.max(0, feedTop);

        if (y <= 4 && event.deltaY > 24) {
          event.preventDefault();
          activeSnapDir = 1;
          window.scrollTo({ top: target, behavior: 'smooth' });
        } else if (event.deltaY < -24 && Math.abs(y - target) < 110) {
          event.preventDefault();
          activeSnapDir = -1;
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      },
      { passive: false }
    );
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
          markLayoutMetricsDirty(true);
          updateNavPill({ instant: true });
          updateTOCIndicator(true);
        })
        .catch(function () {});
    }
  }

  function initHardReloadGuard() {
    window.addEventListener(
      'keydown',
      function (event) {
        if (!event) return;
        var key = String(event.key || '').toLowerCase();
        var isF5Hard = (event.key === 'F5' || event.keyCode === 116) && (event.ctrlKey || event.shiftKey || event.metaKey);
        var isRHard = key === 'r' && (event.ctrlKey || event.metaKey) && event.shiftKey;
        if (isF5Hard || isRHard) {
          try {
            window.sessionStorage.setItem('lume-intro-force', String(Date.now()));
          } catch (error) {
            /* ignore */
          }
        }
      },
      true
    );
  }

  function createIntroSynth() {
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    var ctx = null;
    try {
      ctx = new AudioCtx();
    } catch (error) {
      return null;
    }

    var compressor = null;
    var masterGain = null;
    var dryBus = null;
    var wetBus = null;
    var convolver = null;
    var graphReady = false;
    var played = false;
    var closed = false;
    var closeTimer = 0;

    function buildImpulseBuffer(seconds) {
      var rate = ctx.sampleRate || 44100;
      var length = Math.max(1, Math.floor(rate * seconds));
      var impulse = ctx.createBuffer(2, length, rate);
      var ch;
      var i;
      for (ch = 0; ch < 2; ch += 1) {
        var data = impulse.getChannelData(ch);
        var lp = 0;
        for (i = 0; i < length; i += 1) {
          var frac = 1 - i / length;
          var env = Math.pow(frac, 2.35);
          if (i < rate * 0.04) env *= 0.65;
          var white = Math.random() * 2 - 1;
          lp = lp * 0.76 + white * 0.24;
          data[i] = lp * env;
        }
      }
      return impulse;
    }

    function buildNoiseBuffer(seconds) {
      var rate = ctx.sampleRate || 44100;
      var length = Math.max(1, Math.floor(rate * seconds));
      var buffer = ctx.createBuffer(2, length, rate);
      var ch;
      var i;
      for (ch = 0; ch < 2; ch += 1) {
        var data = buffer.getChannelData(ch);
        for (i = 0; i < length; i += 1) {
          data[i] = Math.random() * 2 - 1;
        }
      }
      return buffer;
    }

    function ensureGraph() {
      if (graphReady || closed) return graphReady;
      try {
        compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-14, ctx.currentTime);
        compressor.knee.setValueAtTime(12, ctx.currentTime);
        compressor.ratio.setValueAtTime(4, ctx.currentTime);
        compressor.attack.setValueAtTime(0.004, ctx.currentTime);
        compressor.release.setValueAtTime(0.22, ctx.currentTime);
        compressor.connect(ctx.destination);

        masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
        masterGain.connect(compressor);

        dryBus = ctx.createGain();
        dryBus.gain.setValueAtTime(0.84, ctx.currentTime);
        dryBus.connect(masterGain);

        wetBus = ctx.createGain();
        wetBus.gain.setValueAtTime(0.36, ctx.currentTime);
        wetBus.connect(masterGain);

        convolver = ctx.createConvolver();
        convolver.buffer = buildImpulseBuffer(1.65);
        convolver.connect(wetBus);

        graphReady = true;
      } catch (error) {
        graphReady = false;
      }
      return graphReady;
    }

    function triggerTone(freqStart, freqEnd, type, startAt, dur, peak, sendWet, filterHz) {
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      var tail = osc;
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freqStart, startAt);
      if (freqEnd && freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(18, freqEnd), startAt + Math.min(dur * 0.72, 0.52));
      }
      if (filterHz) {
        var filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(filterHz, startAt);
        osc.connect(filter);
        tail = filter;
      }
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.linearRampToValueAtTime(peak, startAt + Math.min(0.022, dur * 0.2));
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
      tail.connect(gain);
      gain.connect(dryBus);
      if (sendWet && convolver) {
        var wetSend = ctx.createGain();
        wetSend.gain.setValueAtTime(sendWet, startAt);
        gain.connect(wetSend);
        wetSend.connect(convolver);
      }
      osc.start(startAt);
      osc.stop(startAt + dur + 0.04);
    }

    function triggerChordPad(t0, dur) {
      var notes = [261.63, 392.0, 493.88, 587.33, 659.25];
      var lpf = ctx.createBiquadFilter();
      var padGain = ctx.createGain();
      lpf.type = 'lowpass';
      lpf.Q.setValueAtTime(0.9, t0);
      lpf.frequency.setValueAtTime(540, t0);
      lpf.frequency.exponentialRampToValueAtTime(2200, t0 + 0.42);
      lpf.frequency.exponentialRampToValueAtTime(860, t0 + dur);

      padGain.gain.setValueAtTime(0.0001, t0);
      padGain.gain.linearRampToValueAtTime(0.14, t0 + 0.24);
      padGain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      lpf.connect(padGain);
      padGain.connect(dryBus);
      if (convolver) padGain.connect(convolver);

      var i;
      for (i = 0; i < notes.length; i += 1) {
        var oscA = ctx.createOscillator();
        var oscB = ctx.createOscillator();
        oscA.type = i < 2 ? 'triangle' : 'sine';
        oscB.type = 'sine';
        oscA.frequency.setValueAtTime(notes[i], t0);
        oscB.frequency.setValueAtTime(notes[i], t0);
        oscA.detune.setValueAtTime(-3.5, t0);
        oscB.detune.setValueAtTime(3.5, t0);
        oscA.connect(lpf);
        oscB.connect(lpf);
        oscA.start(t0);
        oscB.start(t0);
        oscA.stop(t0 + dur + 0.05);
        oscB.stop(t0 + dur + 0.05);
      }
    }

    function triggerArcWhoosh(t0) {
      var src = ctx.createBufferSource();
      var bp = ctx.createBiquadFilter();
      var gain = ctx.createGain();
      src.buffer = buildNoiseBuffer(0.68);
      bp.type = 'bandpass';
      bp.Q.setValueAtTime(3.0, t0);
      bp.frequency.setValueAtTime(260, t0);
      bp.frequency.exponentialRampToValueAtTime(2450, t0 + 0.28);
      bp.frequency.exponentialRampToValueAtTime(880, t0 + 0.62);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.13, t0 + 0.26);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.64);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(dryBus);
      if (convolver) gain.connect(convolver);
      src.start(t0);
      src.stop(t0 + 0.66);
    }

    function triggerChimes(t0) {
      var chimes = [783.99, 987.77, 1174.66, 1318.51, 1567.98];
      var i;
      for (i = 0; i < chimes.length; i += 1) {
        var noteAt = t0 + i * 0.068;
        triggerTone(chimes[i], chimes[i], 'sine', noteAt, 0.88, 0.095 - i * 0.008, 0.9, 0);
        triggerTone(chimes[i] * 2, chimes[i] * 2, 'triangle', noteAt, 0.34, 0.022, 0.7, 0);
      }
    }

    function fadeOutAndClose(immediate) {
      if (closed) return;
      closed = true;
      window.clearTimeout(closeTimer);
      try {
        var now = ctx.currentTime;
        if (masterGain && masterGain.gain) {
          masterGain.gain.cancelScheduledValues(now);
          masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value || 0.2), now);
          masterGain.gain.exponentialRampToValueAtTime(0.0001, now + (immediate ? 0.08 : 0.18));
        }
      } catch (error) {
        /* ignore */
      }
      closeTimer = window.setTimeout(function () {
        try {
          if (ctx && typeof ctx.close === 'function' && ctx.state !== 'closed') {
            ctx.close().catch(function () {});
          }
        } catch (error) {
          /* ignore */
        }
      }, immediate ? 110 : 230);
    }

    return {
      state: function () {
        return ctx ? ctx.state : 'closed';
      },
      hasPlayed: function () {
        return played;
      },
      resume: function () {
        if (!ctx || closed) return Promise.resolve('closed');
        try {
          if (ctx.state === 'running') return Promise.resolve('running');
          if (typeof ctx.resume === 'function') {
            return ctx.resume()
              .then(function () { return ctx ? ctx.state : 'closed'; })
              .catch(function () { return ctx ? ctx.state : 'closed'; });
          }
        } catch (error) {
          return Promise.resolve(ctx ? ctx.state : 'closed');
        }
        return Promise.resolve(ctx.state);
      },
      play: function (mode) {
        if (closed || played || !ctx || ctx.state !== 'running') return false;
        if (!ensureGraph()) return false;
        played = true;
        var t0 = ctx.currentTime + 0.015;
        masterGain.gain.cancelScheduledValues(t0);
        masterGain.gain.setValueAtTime(0.0001, t0);
        masterGain.gain.linearRampToValueAtTime(0.42, t0 + 0.03);

        if (mode === 'unlock') {
          triggerTone(65.41, 32.7, 'sine', t0, 1.05, 0.54, 0.14, 0);
          triggerTone(98.0, 65.41, 'triangle', t0, 0.65, 0.18, 0.25, 380);
          triggerChordPad(t0 + 0.02, 1.35);
          triggerChimes(t0 + 0.05);
          return true;
        }

        /* Beat 1: TA pulse */
        triggerTone(88, 49, 'sine', t0 + 0.02, 0.34, 0.56, 0.12, 0);
        triggerTone(130.81, 98, 'triangle', t0 + 0.02, 0.26, 0.18, 0.22, 480);

        /* Arc sweep noise */
        triggerArcWhoosh(t0 + 0.18);

        /* Beat 2: DUM cinema boom */
        triggerTone(65.41, 32.7, 'sine', t0 + 0.38, 1.18, 0.7, 0.14, 0);
        triggerTone(65.41, 65.41, 'sawtooth', t0 + 0.38, 1.05, 0.11, 0.26, 260);
        triggerTone(98.0, 98.0, 'triangle', t0 + 0.4, 0.95, 0.1, 0.24, 340);

        /* Shimmer Cmaj9 pad + Disney chime cascade */
        triggerChordPad(t0 + 0.4, 1.55);
        triggerChimes(t0 + 0.46);
        return true;
      },
      fadeOutAndClose: fadeOutAndClose
    };
  }

  function initIntro() {
    var state = window.__lumeIntro || null;
    if (
      state &&
      state.enabled &&
      !state.reduce &&
      !state.active &&
      state.seen &&
      state.navType === 'reload'
    ) {
      try {
        if (window.performance && typeof window.performance.getEntriesByType === 'function') {
          var navEntry = window.performance.getEntriesByType('navigation')[0] || null;
          if (!navEntry || Number(navEntry.responseStatus) !== 304) {
            var resList = window.performance.getEntriesByType('resource') || [];
            var cssEntry = null;
            for (var i = resList.length - 1; i >= 0; i -= 1) {
              if (resList[i] && typeof resList[i].name === 'string' && resList[i].name.indexOf('lume.css') !== -1) {
                cssEntry = resList[i];
                break;
              }
            }
            if (
              cssEntry &&
              cssEntry.encodedBodySize > 4096 &&
              cssEntry.transferSize > cssEntry.encodedBodySize &&
              Number(cssEntry.responseStatus) !== 304
            ) {
              root.classList.add('is-intro-active');
              state.active = true;
              state.reason = 'hard-reload-cache';
            }
          }
        }
      } catch (error) {
        /* ignore */
      }
    }

    var overlay = $('[data-intro-overlay]');
    if (!overlay || !state || !state.active || state.reduce || reduceMotion) {
      if (state) state.soundStatus = 'off';
      root.classList.remove('is-intro-active', 'is-intro-playing', 'is-intro-exiting');
      return;
    }

    var soundEnabled = root.getAttribute('data-intro-sound') !== 'false';
    var soundBtn = $('[data-intro-sound-btn]', overlay);
    var soundLabel = $('[data-intro-sound-label]', overlay);
    var mutedPref = false;
    try {
      mutedPref = window.localStorage.getItem('lume-intro-sound') === 'muted';
    } catch (error) {
      mutedPref = false;
    }

    var settled = false;
    var exiting = false;
    var exitTimer = 0;
    var cleanTimer = 0;
    var failSafeTimer = 0;
    var soundCheckTimer = 0;
    var onVis = null;
    var synth = null;
    var hasAudioStarted = false;

    function setSoundUI(status) {
      state.soundStatus = status;
      overlay.classList.toggle('is-sound-playing', status === 'playing');
      overlay.classList.toggle('is-sound-locked', status === 'blocked');
      overlay.classList.toggle('is-sound-muted', status === 'muted');
      if (!soundBtn) return;
      var textVal = '';
      if (status === 'playing') {
        textVal = soundBtn.getAttribute('data-label-off') || 'Mute';
      } else if (status === 'blocked') {
        textVal = soundBtn.getAttribute('data-label-unlock') || 'Tap for intro sound';
      } else {
        textVal = soundBtn.getAttribute('data-label-on') || 'Enable sound';
      }
      if (soundLabel) soundLabel.textContent = textVal;
      soundBtn.setAttribute('aria-label', textVal);
    }

    function stopIntroAudio(immediate) {
      window.clearTimeout(soundCheckTimer);
      soundCheckTimer = 0;
      if (synth) {
        synth.fadeOutAndClose(immediate);
        synth = null;
      }
    }

    function detachSkipListeners() {
      overlay.removeEventListener('click', onSkip);
      window.removeEventListener('wheel', onSkip);
      window.removeEventListener('touchstart', onSkip);
      window.removeEventListener('keydown', onKeySkip);
      if (soundBtn) soundBtn.removeEventListener('click', onSoundClick);
    }

    function finishCleanup() {
      if (settled) return;
      settled = true;
      window.clearTimeout(exitTimer);
      window.clearTimeout(cleanTimer);
      window.clearTimeout(failSafeTimer);
      stopIntroAudio(true);
      if (onVis) {
        document.removeEventListener('visibilitychange', onVis);
        onVis = null;
      }
      detachSkipListeners();
      overlay.classList.remove('is-sound-playing', 'is-sound-locked', 'is-sound-muted');
      root.classList.remove('is-intro-active', 'is-intro-playing', 'is-intro-exiting');
    }

    function startExit() {
      if (exiting || settled) return;
      exiting = true;
      window.clearTimeout(exitTimer);
      detachSkipListeners();
      stopIntroAudio(false);
      root.classList.add('is-intro-exiting');
      root.classList.remove('is-intro-active');
      cleanTimer = window.setTimeout(finishCleanup, 740);
    }

    function isSoundControlTarget(target) {
      if (!target || !soundBtn) return false;
      if (target === soundBtn) return true;
      if (typeof soundBtn.contains === 'function' && soundBtn.contains(target)) return true;
      if (typeof target.closest === 'function' && target.closest('[data-intro-sound-btn]')) return true;
      return false;
    }

    function onSkip(event) {
      if (event && isSoundControlTarget(event.target)) return;
      startExit();
    }

    function onKeySkip(event) {
      if (!event) return;
      var k = event.key;
      if (k === 'Escape') {
        startExit();
        return;
      }
      if (k === ' ' || k === 'Enter') {
        if (soundBtn && document.activeElement === soundBtn) return;
        startExit();
      }
    }

    function extendForSound() {
      if (exiting || settled) return;
      window.clearTimeout(exitTimer);
      window.clearTimeout(failSafeTimer);
      exitTimer = window.setTimeout(startExit, 1180);
      failSafeTimer = window.setTimeout(finishCleanup, 2800);
    }

    function onSoundClick(event) {
      if (event) {
        event.stopPropagation();
        event.preventDefault();
      }
      if (exiting || settled || !soundEnabled) return;

      window.clearTimeout(soundCheckTimer);
      soundCheckTimer = 0;

      if (state.soundStatus === 'playing') {
        try { window.localStorage.setItem('lume-intro-sound', 'muted'); } catch (error) {}
        stopIntroAudio(true);
        setSoundUI('muted');
        return;
      }

      try { window.localStorage.removeItem('lume-intro-sound'); } catch (error) {}
      if (synth && synth.state() !== 'running') {
        stopIntroAudio(true);
      }
      if (!synth) synth = createIntroSynth();
      if (!synth) {
        setSoundUI('off');
        return;
      }

      var mode = 'unlock';
      var promise = synth.resume();
      if (synth.state() === 'running') {
        if (synth.play(mode)) {
          hasAudioStarted = true;
          setSoundUI('playing');
          extendForSound();
        }
      } else if (promise && typeof promise.then === 'function') {
        promise.then(function () {
          if (exiting || settled || !synth) return;
          if (synth.play(mode)) {
            hasAudioStarted = true;
            setSoundUI('playing');
            extendForSound();
          }
        });
      }
    }

    function startAudioPlayback() {
      if (!soundEnabled) {
        state.soundStatus = 'off';
        return;
      }
      if (mutedPref) {
        setSoundUI('muted');
        return;
      }
      synth = createIntroSynth();
      if (!synth) {
        state.soundStatus = 'off';
        return;
      }
      var resumePromise = synth.resume();
      if (synth.state() === 'running') {
        if (synth.play('full')) {
          hasAudioStarted = true;
          setSoundUI('playing');
          return;
        }
      }
      setSoundUI('blocked');
      if (resumePromise && typeof resumePromise.then === 'function') {
        resumePromise.then(function () {
          if (exiting || settled || !synth || state.soundStatus === 'muted') return;
          if (synth.state() === 'running' && synth.play('full')) {
            hasAudioStarted = true;
            window.clearTimeout(soundCheckTimer);
            setSoundUI('playing');
          }
        });
      }
      soundCheckTimer = window.setTimeout(function () {
        if (exiting || settled || hasAudioStarted || state.soundStatus === 'muted') return;
        setSoundUI('blocked');
      }, 140);
    }

    function beginSequence() {
      if (exiting || settled) return;
      overlay.addEventListener('click', onSkip);
      window.addEventListener('wheel', onSkip, { passive: true });
      window.addEventListener('touchstart', onSkip, { passive: true });
      window.addEventListener('keydown', onKeySkip);
      if (soundBtn) soundBtn.addEventListener('click', onSoundClick);

      window.requestAnimationFrame(function () {
        if (exiting || settled) return;
        window.requestAnimationFrame(function () {
          if (exiting || settled) return;
          root.classList.add('is-intro-playing');
          startAudioPlayback();
        });
      });

      exitTimer = window.setTimeout(startExit, 1680);
      failSafeTimer = window.setTimeout(finishCleanup, 3600);
    }

    if (document.hidden) {
      onVis = function () {
        if (!document.hidden) {
          document.removeEventListener('visibilitychange', onVis);
          onVis = null;
          beginSequence();
        }
      };
      document.addEventListener('visibilitychange', onVis);
    } else {
      beginSequence();
    }
  }

  function boot() {
    initTheme();
    initHardReloadGuard();
    initIntro();
    initScroll();
    initGlobalMotionListeners();
    initPeek();
    initMenu();
    initToTop();
    initGlobalSearchTriggers();
    initSearchOverlay();
    initLightboxGlobal();
    initTocDrawer();
    initScrollBlur(document);
    initAnchorScroll();
    initHeroSnap();
    initRouter();
    if (window.LumeExtras && typeof window.LumeExtras.boot === 'function') {
      window.LumeExtras.boot();
    }
    initPage();
    scrollState.booted = true;
    checkInitialSearchQuery();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  if (typeof motionQuery.addEventListener === 'function') {
    motionQuery.addEventListener('change', function (event) {
      reduceMotion = event.matches;
      if (reduceMotion) {
        revealAll(document);
        var peek = $('[data-peek]');
        if (peek) peek.classList.remove('is-on');
      }
    });
  }

  window.Lume = {
    navigate: navigateTo,
    openSearch: openSearch,
    closeSearch: closeSearchNow,
    toast: showToast,
    introState: function () {
      return window.__lumeIntro || null;
    }
  };
})();
