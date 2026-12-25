/*
 * Lume friends module (lazy-loaded on /link/)
 */
(function () {
  'use strict';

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

  function formatDate(value) {
    if (!value) return '';
    var date = new Date(value);
    if (isNaN(date.getTime())) return '';
    var month = date.getMonth() + 1;
    var day = date.getDate();
    return date.getFullYear() + '-' + (month < 10 ? '0' : '') + month + '-' + (day < 10 ? '0' : '') + day;
  }

  var friendCache = { url: '', data: null, promise: null };

  function safeHttpUrl(raw, opts) {
    if (!raw || typeof raw !== 'string') return '';
    var trimmed = raw.trim();
    if (!trimmed) return '';
    try {
      var parsed = new URL(trimmed, window.location.href);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
      if (opts && opts.forImage && window.location.protocol === 'https:' && parsed.protocol === 'http:') {
        return '';
      }
      return parsed.href;
    } catch (error) {
      return '';
    }
  }

  function friendFeedUrl(element) {
    var base = (element.getAttribute('data-api') || '').trim();
    if (!base) return '';
    if (/\.json(\?|$)/i.test(base)) return base;
    return base.replace(/\/+$/, '') + '/all.json';
  }

  function loadFriendArticles(element, force) {
    var url = friendFeedUrl(element);
    if (!url) return Promise.resolve([]);

    if (!force) {
      if (friendCache.url === url && friendCache.data) return Promise.resolve(friendCache.data);
      if (friendCache.url === url && friendCache.promise) return friendCache.promise;
    }

    friendCache.url = url;

    var promise = fetch(url, { credentials: 'omit' })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (json) {
        var raw = json && (json.article_data || json.data || json.articles || json);
        var list = (Array.isArray(raw) ? raw : [])
          .map(function (item) {
            return {
              title: item.title || '',
              link: safeHttpUrl(item.link || item.url || ''),
              author: item.author || item.name || item.site || '',
              avatar: safeHttpUrl(item.avatar || '', { forImage: true }),
              created: item.created || item.date || item.pubDate || item.published || ''
            };
          })
          .filter(function (item) {
            return !!item.link;
          });
        friendCache.data = list;
        friendCache.promise = null;
        return list;
      })
      .catch(function (error) {
        friendCache.promise = null;
        throw error;
      });

    friendCache.promise = promise;
    return promise;
  }

  function shuffle(list) {
    var copy = list.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var temp = copy[i];
      copy[i] = copy[j];
      copy[j] = temp;
    }
    return copy;
  }

  function initFishing() {
    var box = $('[data-fishing]');
    if (!box || box.hasAttribute('data-fishing-ready')) return;
    box.setAttribute('data-fishing-ready', '1');

    var cast = $('[data-fishing-cast]', box);
    var result = $('[data-fishing-result]', box);
    if (!cast || !result) return;

    var tips = (box.getAttribute('data-tips') || '')
      .split('|')
      .map(function (tip) {
        return tip.trim();
      })
      .filter(Boolean);
    var castLabel = box.getAttribute('data-label-cast') || cast.textContent;
    var castingLabel = box.getAttribute('data-label-casting') || 'Casting\u2026';
    var gotLabel = box.getAttribute('data-label-got') || 'Found for you';
    var emptyLabel = box.getAttribute('data-label-empty') || 'No new posts found right now';
    var resizeToken = 0;
    var resizeTimer = 0;
    var resizeEndHandler = null;

    function cancelResize() {
      if (resizeTimer) {
        window.clearTimeout(resizeTimer);
        resizeTimer = 0;
      }
      if (resizeEndHandler) {
        result.removeEventListener('transitionend', resizeEndHandler);
        resizeEndHandler = null;
      }
    }

    function updateResult(renderFn) {
      if (reducedMotion()) {
        resizeToken += 1;
        cancelResize();
        result.classList.remove('is-resizing');
        result.style.height = '';
        result.style.transition = '';
        renderFn();
        return;
      }

      var token = ++resizeToken;
      cancelResize();

      var startHeight = result.getBoundingClientRect().height;

      result.classList.remove('is-resizing');
      result.style.transition = 'none';
      result.style.height = 'auto';
      renderFn();
      var endHeight = result.getBoundingClientRect().height;

      if (Math.abs(endHeight - startHeight) < 1) {
        result.style.height = '';
        result.style.transition = '';
        return;
      }

      result.style.height = startHeight + 'px';
      result.classList.add('is-resizing');
      void result.offsetHeight;
      result.style.transition = '';

      function settle() {
        if (token !== resizeToken) return;
        cancelResize();
        result.classList.remove('is-resizing');
        result.style.height = '';
      }

      resizeEndHandler = function (event) {
        if (event.target === result && event.propertyName === 'height') settle();
      };
      result.addEventListener('transitionend', resizeEndHandler);
      resizeTimer = window.setTimeout(settle, 700);

      window.requestAnimationFrame(function () {
        if (token !== resizeToken) return;
        result.style.height = endHeight + 'px';
      });
    }

    cast.addEventListener('click', function () {
      if (cast.disabled) return;
      cast.disabled = true;
      cast.textContent = castingLabel;
      box.classList.add('is-casting');

      loadFriendArticles(box, false)
        .then(function (list) {
          box.classList.remove('is-casting');
          cast.disabled = false;
          cast.textContent = castLabel;

          if (!list.length) {
            updateResult(function () {
              result.textContent = emptyLabel;
            });
            return;
          }

          var article = list[Math.floor(Math.random() * list.length)];
          var prefix = tips.length ? tips[Math.floor(Math.random() * tips.length)] : gotLabel;

          var win = document.createElement('span');
          win.className = 'fishing__win';
          if (prefix) {
            var labelEl = document.createElement('span');
            labelEl.className = 'fishing__win-label';
            labelEl.textContent = prefix;
            win.appendChild(labelEl);
          }

          var safeLink = safeHttpUrl(article.link);
          if (!safeLink) {
            updateResult(function () {
              result.textContent = emptyLabel;
            });
            return;
          }

          var link = document.createElement('a');
          link.href = safeLink;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = article.title || safeLink;
          win.appendChild(link);

          if (article.author) {
            var authorEl = document.createElement('span');
            authorEl.className = 'fishing__win-author';
            authorEl.textContent = '\u00b7 ' + article.author;
            win.appendChild(authorEl);
          }

          updateResult(function () {
            result.innerHTML = '';
            result.appendChild(win);
          });
        })
        .catch(function () {
          box.classList.remove('is-casting');
          cast.disabled = false;
          cast.textContent = castLabel;
          updateResult(function () {
            result.textContent = emptyLabel;
          });
        });
    });
  }

  function delayPromise(ms) {
    return new Promise(function (resolve) {
      window.setTimeout(resolve, ms);
    });
  }

  function pickFeedBatch(list, pageSize, prevLinks, preferFresh) {
    if (!preferFresh || !prevLinks || !prevLinks.length || list.length <= pageSize) {
      return shuffle(list).slice(0, pageSize);
    }
    var fresh = [];
    var seen = [];
    list.forEach(function (item) {
      if (prevLinks.indexOf(item.link) === -1) fresh.push(item);
      else seen.push(item);
    });
    return shuffle(fresh).concat(shuffle(seen)).slice(0, pageSize);
  }

  function isLocalImgSrc(raw) {
    if (!raw || typeof raw !== 'string') return false;
    var trimmed = raw.trim();
    if (!trimmed) return false;
    if (/^\/(?!\/)/.test(trimmed)) return true;
    try {
      var parsed = new URL(trimmed, window.location.href);
      return parsed.origin === window.location.origin;
    } catch (error) {
      return false;
    }
  }

  function hostKey(rawUrl) {
    try {
      return new URL(rawUrl, window.location.href).hostname.toLowerCase();
    } catch (error) {
      return '';
    }
  }

  function buildLocalAvatarMap() {
    var byHost = {};
    var byName = {};
    $$('.friend-card').forEach(function (card) {
      var img = $('.friend-card__avatar img', card);
      if (!img) return;
      var src = (img.getAttribute('src') || '').trim();
      if (!isLocalImgSrc(src)) return;
      var href = card.getAttribute('href') || '';
      var host = hostKey(href);
      if (host) {
        byHost[host] = src;
        var bare = host.replace(/^www\./, '');
        if (bare) byHost[bare] = src;
      }
      var nameEl = $('.friend-card__name', card);
      var name = nameEl && nameEl.textContent ? nameEl.textContent.trim().toLowerCase() : '';
      if (name) byName[name] = src;
    });
    return { byHost: byHost, byName: byName };
  }

  function resolveLocalFeedAvatar(article, avatarMap) {
    if (!article || !avatarMap) return '';
    var host = hostKey(article.link || '');
    if (host) {
      if (avatarMap.byHost[host]) return avatarMap.byHost[host];
      var bare = host.replace(/^www\./, '');
      if (bare && avatarMap.byHost[bare]) return avatarMap.byHost[bare];
    }
    var author = (article.author || '').trim().toLowerCase();
    if (author && avatarMap.byName[author]) return avatarMap.byName[author];
    return '';
  }

  function cancelFeedResize(feed, listElement) {
    if (feed._resizeTimer) {
      window.clearTimeout(feed._resizeTimer);
      feed._resizeTimer = 0;
    }
    if (feed._resizeEndHandler && listElement) {
      listElement.removeEventListener('transitionend', feed._resizeEndHandler);
    }
    feed._resizeEndHandler = null;
  }

  function clearFeedResizeStyles(feed, listElement) {
    cancelFeedResize(feed, listElement);
    listElement.classList.remove('is-resizing');
    listElement.style.height = '';
    listElement.style.transition = '';
  }

  function renderFeed(feed, force, isUserRefresh) {
    var listElement = $('[data-friends-list]', feed);
    var status = $('[data-friends-status]', feed);
    if (!listElement) return;

    var seq = (feed._feedSeq = (feed._feedSeq || 0) + 1);
    var pageSize = parseInt(feed.getAttribute('data-page-size'), 10) || 12;
    var loadingLabel = feed.getAttribute('data-label-loading') || 'Loading recent posts\u2026';
    var emptyLabel = feed.getAttribute('data-label-empty') || 'No new posts found right now';
    var existingCards = $$('.feed-post', listElement);
    var hasCards = existingCards.length > 0;
    var shouldAnimateOut = !!(isUserRefresh && hasCards && !reducedMotion());
    var startHeight = 0;

    cancelFeedResize(feed, listElement);
    window.clearTimeout(feed._enterTimer);
    if (isUserRefresh && hasCards && !reducedMotion()) {
      startHeight = listElement.getBoundingClientRect().height;
      listElement.style.transition = 'none';
      listElement.style.height = startHeight + 'px';
      listElement.classList.add('is-resizing');
    }

    if (status && !(isUserRefresh && hasCards)) {
      status.hidden = false;
      status.textContent = loadingLabel;
    }

    var exitWait = Promise.resolve();
    if (shouldAnimateOut) {
      existingCards.forEach(function (card, idx) {
        card.style.setProperty('--i', String(Math.min(idx, 5)));
        card.classList.remove('is-entering');
        card.classList.add('is-exiting');
      });
      exitWait = delayPromise(150);
    }

    return Promise.all([loadFriendArticles(feed, force), exitWait])
      .then(function (results) {
        if (feed._feedSeq !== seq) return;
        var list = results[0] || [];
        listElement.querySelectorAll('.feed-post').forEach(function (node) {
          node.remove();
        });

        if (!list.length) {
          clearFeedResizeStyles(feed, listElement);
          if (status) {
            status.hidden = false;
            status.textContent = emptyLabel;
          }
          return;
        }

        if (status) status.hidden = true;

        var chosen = pickFeedBatch(list, pageSize, feed._lastFeedLinks, isUserRefresh);
        feed._lastFeedLinks = chosen.map(function (item) {
          return item.link;
        });

        var fragment = document.createDocumentFragment();
        var animateEnter = !reducedMotion();
        var avatarMap = buildLocalAvatarMap();
        chosen.forEach(function (article, idx) {
          var safeLink = safeHttpUrl(article.link);
          if (!safeLink) return;
          var link = document.createElement('a');
          link.className = 'feed-post' + (animateEnter ? ' is-entering' : '');
          if (animateEnter) link.style.setProperty('--i', String(idx));
          link.href = safeLink;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';

          var title = document.createElement('strong');
          title.textContent = article.title || safeLink;
          link.appendChild(title);

          var meta = document.createElement('span');
          meta.className = 'feed-post__meta';

          var localAvatar = resolveLocalFeedAvatar({ link: safeLink, author: article.author }, avatarMap);
          if (localAvatar) {
            var avatar = document.createElement('img');
            avatar.src = localAvatar;
            avatar.alt = '';
            avatar.loading = 'lazy';
            avatar.decoding = 'async';
            avatar.width = 18;
            avatar.height = 18;
            avatar.addEventListener('error', function () {
              avatar.remove();
            }, { once: true });
            meta.appendChild(avatar);
          } else {
            var badge = document.createElement('i');
            badge.className = 'feed-post__avatar-badge';
            badge.setAttribute('aria-hidden', 'true');
            badge.textContent = ((article.author || '').trim().charAt(0) || '?').toUpperCase();
            meta.appendChild(badge);
          }

          var author = document.createElement('span');
          author.textContent = article.author || '';
          meta.appendChild(author);

          var created = formatDate(article.created);
          if (created) {
            var time = document.createElement('time');
            time.textContent = created.slice(5);
            if (article.created) time.dateTime = article.created;
            meta.appendChild(time);
          }

          link.appendChild(meta);
          fragment.appendChild(link);
        });

        listElement.appendChild(fragment);
        if (animateEnter) {
          feed._enterTimer = window.setTimeout(function () {
            if (feed._feedSeq !== seq) return;
            $$('.feed-post.is-entering', listElement).forEach(function (card) {
              card.classList.remove('is-entering');
            });
          }, 920);
        }

        if (isUserRefresh && startHeight > 0 && !reducedMotion()) {
          listElement.style.transition = 'none';
          listElement.style.height = 'auto';
          var endHeight = listElement.getBoundingClientRect().height;
          if (Math.abs(endHeight - startHeight) < 1) {
            clearFeedResizeStyles(feed, listElement);
          } else {
            listElement.style.height = startHeight + 'px';
            listElement.classList.add('is-resizing');
            void listElement.offsetHeight;
            listElement.style.transition = '';

            var settle = function () {
              if (feed._feedSeq !== seq) return;
              clearFeedResizeStyles(feed, listElement);
            };
            feed._resizeEndHandler = function (event) {
              if (event.target === listElement && event.propertyName === 'height') settle();
            };
            listElement.addEventListener('transitionend', feed._resizeEndHandler);
            feed._resizeTimer = window.setTimeout(settle, 500);

            window.requestAnimationFrame(function () {
              if (feed._feedSeq !== seq) return;
              listElement.style.height = endHeight + 'px';
            });
          }
        } else {
          clearFeedResizeStyles(feed, listElement);
        }
      })
      .catch(function () {
        if (feed._feedSeq !== seq) return;
        clearFeedResizeStyles(feed, listElement);
        if (status) {
          status.hidden = false;
          status.textContent = emptyLabel;
        }
      });
  }

  function initFriendsFeed() {
    var feed = $('[data-friends-feed]');
    if (!feed || feed.hasAttribute('data-feed-ready')) return;
    feed.setAttribute('data-feed-ready', '1');

    renderFeed(feed, false, false);

    var refresh = $('[data-friends-refresh]', feed);
    if (refresh) {
      refresh.addEventListener('click', function () {
        if (refresh.disabled) return;
        var F = fluid();
        if (F) F.haptic('tap');
        refresh.disabled = true;
        refresh.classList.remove('is-spinning');
        void refresh.offsetWidth;
        if (!reducedMotion()) refresh.classList.add('is-spinning');

        var pageSize = parseInt(feed.getAttribute('data-page-size'), 10) || 12;
        var needNetwork = !(friendCache.data && friendCache.data.length > pageSize);
        var enable = function () {
          refresh.disabled = false;
          window.setTimeout(function () {
            refresh.classList.remove('is-spinning');
          }, 360);
        };
        Promise.resolve(renderFeed(feed, needNetwork, true)).then(enable, enable);
      });
    }
  }

  function initSiteshots() {
    var canHover = window.matchMedia && window.matchMedia('(hover: hover)').matches;
    if (!canHover) return;
    $$('[data-siteshot]').forEach(function (card) {
      if (card.hasAttribute('data-siteshot-bound')) return;
      var shot = card.getAttribute('data-siteshot');
      if (!shot) return;
      card.setAttribute('data-siteshot-bound', '1');
      var apply = function () {
        if (card.style.getPropertyValue('--shot')) return;
        card.style.setProperty('--shot', 'url("' + shot.replace(/"/g, '%22') + '")');
      };
      card.addEventListener('pointerenter', apply, { once: true });
      card.addEventListener('focusin', apply, { once: true });
    });
  }

  function initFriendAvatars() {
    $$('.friend-card__avatar img').forEach(function (img) {
      if (img.hasAttribute('data-avatar-bound')) return;
      img.setAttribute('data-avatar-bound', '1');
      var fallback = function () {
        var wrap = img.parentElement;
        if (!wrap) return;
        var card = wrap.closest ? wrap.closest('.friend-card') : null;
        var nameEl = card ? $('.friend-card__name', card) : null;
        var ch = (nameEl && nameEl.textContent ? nameEl.textContent.trim().charAt(0) : '') || '?';
        img.remove();
        if (!wrap.querySelector('i')) {
          var badge = document.createElement('i');
          badge.textContent = ch;
          wrap.appendChild(badge);
        }
      };
      if (img.getAttribute('src') && img.complete && img.naturalWidth === 0) {
        fallback();
      } else {
        img.addEventListener('error', fallback, { once: true });
      }
    });
  }

  window.LumeFriends = {
    init: function () {
      initFishing();
      initFriendsFeed();
      initSiteshots();
      initFriendAvatars();
    }
  };
})();
