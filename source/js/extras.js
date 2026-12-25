/*
 * Lume extras (core shell: random post, details spring, reward modal, tooltips,
 * and on-demand lazy loaders for music.js and friends.js).
 */
(function () {
  'use strict';

  var root = document.documentElement;
  var reducedMotionQuery = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

  function $(selector, scope) {
    return (scope || document).querySelector(selector);
  }

  function $$(selector, scope) {
    return Array.prototype.slice.call((scope || document).querySelectorAll(selector));
  }

  function fluid() {
    return window.LumeFluid || null;
  }

  function reducedMotion() {
    return !!(reducedMotionQuery && reducedMotionQuery.matches);
  }

  /* =============================================================
     Lazy module loader
  ============================================================= */
  var modulePromises = {};

  function jsBaseUrl() {
    var script = document.querySelector('script[src*="extras.js"]');
    if (script && script.src) {
      return script.src.replace(/extras\.js(?:\?.*)?$/i, '');
    }
    return '/js/';
  }

  function loadExtraModule(fileName, globalKey, cb) {
    if (window[globalKey]) {
      if (typeof cb === 'function') cb(window[globalKey]);
      return Promise.resolve(window[globalKey]);
    }
    if (!modulePromises[fileName]) {
      modulePromises[fileName] = new Promise(function (resolve, reject) {
        var existing = document.querySelector('script[src*="' + fileName + '"]');
        if (existing) {
          existing.addEventListener('load', function () {
            if (window[globalKey]) resolve(window[globalKey]);
            else reject(new Error('Missing ' + globalKey));
          }, { once: true });
          existing.addEventListener('error', function () {
            delete modulePromises[fileName];
            reject(new Error('Failed ' + fileName));
          }, { once: true });
          return;
        }
        var ver = root.getAttribute('data-asset-ver') || '';
        var src = jsBaseUrl() + fileName + (ver ? '?v=' + encodeURIComponent(ver) : '');
        var el = document.createElement('script');
        el.src = src;
        el.defer = true;
        el.onload = function () {
          if (window[globalKey]) resolve(window[globalKey]);
          else reject(new Error('Missing ' + globalKey));
        };
        el.onerror = function () {
          delete modulePromises[fileName];
          reject(new Error('Failed ' + fileName));
        };
        document.head.appendChild(el);
      });
    }
    return modulePromises[fileName]
      .then(function (api) {
        if (typeof cb === 'function') cb(api);
        return api;
      })
      .catch(function () {});
  }

  /* =============================================================
     Random post
  ============================================================= */
  var randomIndex = null;

  function postsIndexUrl() {
    return root.getAttribute('data-posts-index') || '/posts.json';
  }

  function searchIndexUrl() {
    var dialog = $('[data-search-dialog]');
    return (dialog && dialog.getAttribute('data-index')) || '/search.json';
  }

  function fetchPostList(url) {
    return fetch(url, { credentials: 'same-origin' })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (data) {
        return Array.isArray(data) ? data.filter(function (item) { return item && item.url; }) : [];
      });
  }

  function loadRandomIndex() {
    if (randomIndex) return Promise.resolve(randomIndex);
    return fetchPostList(postsIndexUrl())
      .catch(function () {
        return fetchPostList(searchIndexUrl());
      })
      .then(function (list) {
        randomIndex = list;
        return list;
      });
  }

  function randomPost() {
    loadRandomIndex()
      .then(function (list) {
        if (!list.length) {
          window.location.href = '/';
          return;
        }
        var currentPath = window.location.pathname;
        var pool = list.length > 1
          ? list.filter(function (item) {
              try {
                return new URL(item.url, window.location.origin).pathname !== currentPath;
              } catch (error) {
                return true;
              }
            })
          : list;
        var choices = pool.length ? pool : list;
        var post = choices[Math.floor(Math.random() * choices.length)];
        if (window.Lume && typeof window.Lume.navigate === 'function') {
          window.Lume.navigate(post.url);
        } else {
          window.location.href = post.url;
        }
      })
      .catch(function () {
        window.location.href = '/archives/';
      });
  }

  /* =============================================================
     Article <details> spring disclosure
  ============================================================= */
  function initDetails() {
    var F = fluid();
    $$('.post-body details').forEach(function (details) {
      if (details.hasAttribute('data-details-ready')) return;
      var summary = details.querySelector('summary');
      if (!summary) return;
      details.setAttribute('data-details-ready', '1');

      var body = document.createElement('div');
      var inner = document.createElement('div');
      body.className = 'details__body';
      inner.className = 'details__body-inner';
      var node = summary.nextSibling;
      while (node) {
        var next = node.nextSibling;
        inner.appendChild(node);
        node = next;
      }
      body.appendChild(inner);
      details.appendChild(body);
      body.style.height = details.open ? '' : '0px';

      var desiredOpen = !!details.open;
      details.classList.toggle('is-open', desiredOpen);
      var spring = null;

      if (F) {
        details.classList.add('is-spring-driven');
        spring = F.createSpring({
          value: desiredOpen ? body.scrollHeight : 0,
          damping: 0.92,
          response: 0.34,
          precision: 0.4,
          velPrecision: 2,
          onUpdate: function (h) {
            body.style.height = Math.max(0, h).toFixed(1) + 'px';
            body.style.overflow = 'hidden';
          },
          onRest: function () {
            if (desiredOpen) {
              body.style.height = '';
              body.style.overflow = '';
            } else {
              details.open = false;
              body.style.height = '0px';
              body.style.overflow = 'hidden';
            }
          }
        });
      }

      details.addEventListener('toggle', function () {
        if (spring && spring.isActive()) return;
        desiredOpen = !!details.open;
        details.classList.toggle('is-open', desiredOpen);
        body.style.height = desiredOpen ? '' : '0px';
        body.style.overflow = desiredOpen ? '' : 'hidden';
      });

      summary.addEventListener('click', function (event) {
        if (F) F.haptic('tap');
        if (reducedMotion() || !spring) {
          if (spring) spring.stop();
          desiredOpen = !details.open;
          details.classList.toggle('is-open', desiredOpen);
          if (!spring) {
            event.preventDefault();
            details.open = desiredOpen;
          }
          body.style.height = desiredOpen ? '' : '0px';
          body.style.overflow = desiredOpen ? '' : 'hidden';
          return;
        }
        event.preventDefault();
        if (!spring.isActive()) {
          var liveH = details.open ? (body.getBoundingClientRect().height || body.scrollHeight) : 0;
          spring.jump(liveH, false);
        }
        desiredOpen = !desiredOpen;
        details.classList.toggle('is-open', desiredOpen);
        if (desiredOpen) {
          details.open = true;
          var targetH = inner.getBoundingClientRect().height || body.scrollHeight;
          spring.setTarget(targetH, { damping: 0.92, response: 0.34 });
        } else {
          spring.setTarget(0, { damping: 1.0, response: 0.26 });
        }
      });
    });
  }

  /* =============================================================
     Reward dialog (QR display only)
  ============================================================= */
  function initReward() {
    var modal = $('#main [data-reward-modal]');
    var portals = $$('body > [data-reward-modal]');
    if (!modal) {
      if (portals.length && portals[0].getAttribute('data-reward-path') === window.location.pathname) return;
      portals.forEach(function (el) {
        if (el.open && typeof el.close === 'function') el.close();
        if (el.parentNode) el.parentNode.removeChild(el);
      });
      document.body.classList.remove('reward-open');
      return;
    }
    portals.forEach(function (el) {
      if (el.open && typeof el.close === 'function') el.close();
      if (el.parentNode) el.parentNode.removeChild(el);
    });
    document.body.appendChild(modal);
    modal.setAttribute('data-reward-path', window.location.pathname);
    if (modal.hasAttribute('data-reward-ready')) return;
    modal.setAttribute('data-reward-ready', '1');

    var openBtn = $('[data-reward-open]');
    var closeEls = $$('[data-reward-close]', modal);
    var methods = $$('[data-reward-method]', modal);
    var panelsWrap = $('.reward-panels', modal);
    var panels = $$('[data-reward-panel]', modal);
    var card = $('.reward-modal__card', modal);

    function openModal(event) {
      var F = fluid();
      var trigger = (event && event.currentTarget) || openBtn;
      if (F && typeof modal.showModal === 'function') {
        F.openTopLayer(modal, trigger, card, '50% 50%');
      } else if (typeof modal.showModal === 'function') {
        if (!modal.open) modal.showModal();
      } else {
        modal.setAttribute('open', '');
      }
      document.body.classList.add('reward-open');
      var closeBtn = $('.reward-modal__close', modal);
      if (closeBtn) {
        try {
          closeBtn.focus({ preventScroll: true });
        } catch (error) {
          closeBtn.focus();
        }
      }
    }

    function finalizeClose() {
      document.body.classList.remove('reward-open');
    }

    function closeModal() {
      var F = fluid();
      if (F && typeof modal.close === 'function') {
        F.closeTopLayer(modal, finalizeClose);
        return;
      }
      if (typeof modal.close === 'function') {
        if (modal.open) modal.close();
      } else {
        modal.removeAttribute('open');
      }
      finalizeClose();
    }

    if (openBtn) openBtn.addEventListener('click', openModal);
    closeEls.forEach(function (el) {
      el.addEventListener('click', closeModal);
    });
    modal.addEventListener('click', function (event) {
      if (event.target === modal) closeModal();
    });
    modal.addEventListener('cancel', function (event) {
      event.preventDefault();
      closeModal();
    });
    modal.addEventListener('close', function () {
      modal.removeAttribute('data-closing');
      document.body.classList.remove('reward-open');
    });

    var panelToken = 0;
    var panelTimer = 0;
    function activateMethod(btn, shouldFocus) {
      var key = btn.getAttribute('data-reward-method');
      if (btn.classList.contains('is-active')) {
        if (shouldFocus) btn.focus();
        return;
      }

      var token = ++panelToken;
      window.clearTimeout(panelTimer);
      var startHeight = panelsWrap && !reducedMotion() ? panelsWrap.getBoundingClientRect().height : 0;

      methods.forEach(function (other) {
        var active = other === btn;
        other.classList.toggle('is-active', active);
        other.setAttribute('aria-selected', active ? 'true' : 'false');
        other.setAttribute('tabindex', active ? '0' : '-1');
      });
      if (shouldFocus) btn.focus();

      if (panelsWrap && !reducedMotion()) {
        panelsWrap.classList.remove('is-resizing');
        panelsWrap.style.transition = 'none';
        panelsWrap.style.height = 'auto';
      }
      panels.forEach(function (panel) {
        var active = panel.getAttribute('data-reward-panel') === key;
        panel.hidden = !active;
        panel.classList.toggle('is-active', active);
      });

      if (!panelsWrap || reducedMotion()) return;
      var endHeight = panelsWrap.getBoundingClientRect().height;
      if (Math.abs(endHeight - startHeight) < 1) {
        panelsWrap.style.height = '';
        panelsWrap.style.transition = '';
        return;
      }
      panelsWrap.style.height = startHeight + 'px';
      panelsWrap.classList.add('is-resizing');
      void panelsWrap.offsetHeight;
      panelsWrap.style.transition = '';
      window.requestAnimationFrame(function () {
        if (token !== panelToken) return;
        panelsWrap.style.height = endHeight + 'px';
      });
      panelTimer = window.setTimeout(function () {
        if (token !== panelToken) return;
        panelsWrap.classList.remove('is-resizing');
        panelsWrap.style.height = '';
      }, 300);
    }

    methods.forEach(function (btn, idx) {
      btn.addEventListener('click', function () {
        activateMethod(btn, false);
      });
      btn.addEventListener('keydown', function (event) {
        var nextIdx = -1;
        if (event.key === 'ArrowRight') nextIdx = (idx + 1) % methods.length;
        else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + methods.length) % methods.length;
        else if (event.key === 'Home') nextIdx = 0;
        else if (event.key === 'End') nextIdx = methods.length - 1;
        if (nextIdx === -1) return;
        event.preventDefault();
        activateMethod(methods[nextIdx], true);
      });
    });
  }

  /* =============================================================
     Custom tooltips
  ============================================================= */
  function initTooltips() {
    $$('[title]').forEach(function (element) {
      var tag = element.tagName;
      if (tag === 'IFRAME' || tag === 'ABBR' || tag === 'INPUT' || tag === 'TEXTAREA') return;
      var tip = element.getAttribute('title');
      if (!tip || element.hasAttribute('data-tip')) return;
      var hasLabel =
        element.hasAttribute('aria-label') ||
        element.hasAttribute('aria-labelledby') ||
        !!(element.textContent && element.textContent.trim());
      if (!hasLabel) element.setAttribute('aria-label', tip);
      element.setAttribute('data-tip', tip);
      element.removeAttribute('title');
      element.classList.add('has-tip');
    });
  }

  /* =============================================================
     Public hooks (called by app.js)
  ============================================================= */
  window.LumeExtras = {
    boot: function () {
      document.addEventListener('click', function (event) {
        var target = event.target;
        if (!target || !target.closest) return;
        if (!target.closest('[data-random-post]')) return;
        event.preventDefault();
        randomPost();
      });
    },

    init: function () {
      initTooltips();
      initDetails();
      initReward();

      if (window.LumeMusic) {
        if (typeof window.LumeMusic.boot === 'function') window.LumeMusic.boot();
        window.LumeMusic.init();
      } else if ($('[data-music-page]')) {
        loadExtraModule('music.js', 'LumeMusic', function (api) {
          if (api && typeof api.boot === 'function') api.boot();
          if (api && typeof api.init === 'function') api.init();
        });
      }

      if ($('[data-fishing], [data-friends-feed], [data-siteshot], .friend-card__avatar img')) {
        if (window.LumeFriends) {
          window.LumeFriends.init();
        } else {
          loadExtraModule('friends.js', 'LumeFriends', function (api) {
            if (api && typeof api.init === 'function') api.init();
          });
        }
      }
    }
  };
})();
