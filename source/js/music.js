/*
 * Lume music module (lazy-loaded on /music/ or when playback starts)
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

  function text(element, value) {
    if (element) element.textContent = value;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function fluid() {
    return window.LumeFluid || null;
  }

  function reducedMotion() {
    return !!(reducedMotionQuery && reducedMotionQuery.matches);
  }

  function readStore(key, fallback) {
    try {
      var value = window.localStorage.getItem(key);
      return value === null ? fallback : value;
    } catch (error) {
      return fallback;
    }
  }

  function writeStore(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (error) {
      /* ignore */
    }
  }

  function formatTime(seconds) {
    if (!isFinite(seconds) || seconds <= 0) return '0:00';
    var total = Math.floor(seconds);
    var minutes = Math.floor(total / 60);
    var rest = total % 60;
    return minutes + ':' + (rest < 10 ? '0' : '') + rest;
  }

  var music = {
    audio: null,
    booted: false,
    bound: false,
    activated: false,
    list: [],
    index: 0,
    loaded: false,
    loading: false,
    loadingPromise: null,
    fromCache: false,
    fromSeed: false,
    revalidating: false,
    error: false,
    volume: 0.7,
    scrubbingInput: null,
    activeTab: 'playlist',
    lrcCache: {},
    lrcSeq: 0,
    lrcKey: '',
    lrcLoadingKey: '',
    lrcLines: [],
    lrcTimed: false,
    lrcActiveIndex: -1,
    lrcUserScrollUntil: 0,
    lrcRaf: 0,
    lrcScrollSpring: null,
    lrcScrollTargetEl: null,
    lrcBrowseTimer: 0,
    lrcManualBrowsing: false,
    lrcOpenSyncTimer: 0,
    labels: {
      play: 'Play',
      pause: 'Pause',
      loading: 'Loading playlist\u2026',
      error: 'Playlist is unavailable right now.',
      retry: 'Reload',
      capsule: 'Play something',
      subtitle: 'Music',
      tracks: 'tracks',
      lyricsLoading: 'Loading lyrics\u2026',
      lyricsEmpty: 'No lyrics available'
    }
  };

  function musicSource() {
    return $('[data-music-capsule]') || $('[data-music-page]');
  }

  function musicConfig() {
    var element = musicSource();
    if (!element) return null;
    var pageEl = $('[data-music-page]');
    return {
      api: element.getAttribute('data-api') || '',
      fallbackApi: element.getAttribute('data-fallback-api') || '',
      seed: (pageEl && pageEl.getAttribute('data-seed')) || element.getAttribute('data-seed') || '',
      server: element.getAttribute('data-server') || 'netease',
      id: element.getAttribute('data-id') || '',
      volume: parseFloat(element.getAttribute('data-volume'))
    };
  }

  function readMusicLabels() {
    var sources = [
      $('[data-music-capsule]'),
      $('[data-music-page]')
    ];
    var keys = [
      ['play', 'play'],
      ['pause', 'pause'],
      ['loading', 'loading'],
      ['error', 'error'],
      ['retry', 'retry'],
      ['capsule', 'capsule'],
      ['subtitle', 'subtitle'],
      ['tracks', 'tracks'],
      ['lyrics-loading', 'lyricsLoading'],
      ['lyrics-empty', 'lyricsEmpty']
    ];
    sources.forEach(function (element) {
      if (!element) return;
      keys.forEach(function (pair) {
        var value = element.getAttribute('data-label-' + pair[0]);
        if (value) music.labels[pair[1]] = value;
      });
    });
  }

  function songDurationSeconds(song) {
    if (!song) return 0;
    var raw = parseFloat(song.duration);
    if (!isFinite(raw) || raw <= 0) return 0;
    return raw > 10000 ? raw / 1000 : raw;
  }

  function upgradeNeteaseUrl(raw) {
    if (!raw || typeof raw !== 'string') return '';
    var trimmed = raw.trim();
    if (!trimmed) return '';
    if (/^http:\/\/(?:[a-z0-9-]+\.)*(?:music\.126\.net|music\.163\.com)(?:\/|$)/i.test(trimmed)) {
      return 'https://' + trimmed.slice(7);
    }
    return trimmed;
  }

  function sizeNeteaseImage(raw, size) {
    var url = upgradeNeteaseUrl(raw);
    if (!url || !size) return url;
    if (!/^https?:\/\/[a-z0-9-]+\.music\.126\.net\//i.test(url)) return url;
    var param = size + 'y' + size;
    if (/[?&]param=\d+y\d+/i.test(url)) {
      return url.replace(/([?&]param=)\d+y\d+/i, '$1' + param);
    }
    return url + (url.indexOf('?') === -1 ? '?' : '&') + 'param=' + param;
  }

  function createEqElement() {
    var eqSpan = document.createElement('span');
    eqSpan.className = 'music-list__eq';
    eqSpan.setAttribute('aria-hidden', 'true');
    eqSpan.appendChild(document.createElement('i'));
    eqSpan.appendChild(document.createElement('i'));
    eqSpan.appendChild(document.createElement('i'));
    return eqSpan;
  }

  function syncCapsuleVisibility() {
    var capsule = $('[data-music-capsule]');
    if (!capsule) return;
    var isMusicPage = !!$('[data-music-page]');
    var active = !!music.activated && !isMusicPage;
    if (!active && capsule.classList.contains('is-open')) {
      toggleCapsule(false);
    }
    capsule.classList.toggle('is-dormant', !active);
    capsule.classList.toggle('is-activated', active);
    capsule.classList.toggle('is-studio-page', isMusicPage);
    if (active) {
      capsule.removeAttribute('aria-hidden');
      capsule.removeAttribute('inert');
    } else {
      capsule.setAttribute('aria-hidden', 'true');
      capsule.setAttribute('inert', '');
    }
  }

  function currentSong() {
    return music.list[music.index] || null;
  }

  function ensureAudio() {
    if (music.audio) return music.audio;

    var audio = $('audio[data-music-audio]');
    if (!audio) {
      audio = document.createElement('audio');
      audio.setAttribute('data-music-audio', '');
      audio.preload = 'none';
      document.body.appendChild(audio);
    }

    music.audio = audio;

    var storedVolume = parseFloat(readStore('lume-music-volume', ''));
    if (isNaN(storedVolume)) {
      var conf = musicConfig();
      storedVolume = conf && isFinite(conf.volume) ? conf.volume : 0.7;
    }
    music.volume = clamp(storedVolume, 0, 1);
    audio.volume = music.volume;
    syncVolumeUI();

    if (!music.bound) {
      music.bound = true;
      audio.addEventListener('timeupdate', function () {
        syncProgress(audio.currentTime, audio.duration);
      });
      audio.addEventListener('loadedmetadata', function () {
        syncProgress(audio.currentTime, audio.duration);
      });
      audio.addEventListener('play', function () {
        music.activated = true;
        var activeSong = currentSong();
        if (activeSong) {
          $$('[data-music-cover]').forEach(function (img) {
            syncCoverElement(img, sizeNeteaseImage(activeSong.pic, 80));
          });
          $$('[data-music-disc]').forEach(function (img) {
            syncCoverElement(img, sizeNeteaseImage(activeSong.pic, 80));
          });
          loadLyricsForSong(activeSong);
        }
        syncCapsuleVisibility();
        syncPlaying(true);
      });
      audio.addEventListener('pause', function () {
        syncPlaying(false);
      });
      audio.addEventListener('ended', function () {
        stepTrack(1);
      });
      audio.addEventListener('error', function () {
        if (!currentSong()) {
          music.error = true;
          var pill = $('[data-music-pill]');
          if (pill) text(pill, music.labels.error);
        }
      });
    }

    return audio;
  }

  function normalizePlaylist(data) {
    var raw = Array.isArray(data) ? data : data && Array.isArray(data.data) ? data.data : [];
    return raw
      .map(function (item, index) {
        return {
          name: item.name || item.title || 'Track ' + (index + 1),
          artist: item.artist || item.author || '',
          url: upgradeNeteaseUrl(item.url || ''),
          pic: upgradeNeteaseUrl(item.pic || item.cover || ''),
          lrc: upgradeNeteaseUrl(item.lrc || ''),
          lrcText: item.lrcText || '',
          duration: item.duration || item.dt || 0
        };
      })
      .filter(function (song) {
        return !!song.url;
      });
  }

  var PLAYLIST_CACHE_KEY = 'lume-music-playlist-v2';

  function readPlaylistCache() {
    var raw = readStore(PLAYLIST_CACHE_KEY, '');
    if (!raw) return null;
    try {
      var data = JSON.parse(raw);
      if (!data || !data.at || !Array.isArray(data.list) || !data.list.length) return null;
      return { list: data.list, at: data.at };
    } catch (error) {
      return null;
    }
  }

  function savePlaylistCache(list) {
    try {
      writeStore(PLAYLIST_CACHE_KEY, JSON.stringify({ at: Date.now(), list: list }));
    } catch (error) {
      /* ignore */
    }
  }

  function playlistEndpoint(base, conf) {
    return (
      base +
      (base.indexOf('?') === -1 ? '?' : '&') +
      'server=' +
      encodeURIComponent(conf.server) +
      '&type=playlist&id=' +
      encodeURIComponent(conf.id)
    );
  }

  function requestJson(url, timeout) {
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = controller
      ? window.setTimeout(function () {
          controller.abort();
        }, timeout)
      : 0;

    return fetch(url, {
      credentials: 'omit',
      signal: controller ? controller.signal : undefined
    }).then(
      function (response) {
        if (timer) window.clearTimeout(timer);
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      },
      function (error) {
        if (timer) window.clearTimeout(timer);
        throw error;
      }
    );
  }

  function fetchRemotePlaylist(conf) {
    var bases = [conf.api];
    if (conf.fallbackApi && conf.fallbackApi !== conf.api) bases.push(conf.fallbackApi);

    var attempt = Promise.reject(new Error('no endpoint'));
    bases.forEach(function (base, index) {
      attempt = attempt.catch(function () {
        return requestJson(playlistEndpoint(base, conf), index === 0 ? 12000 : 15000).then(function (data) {
          var list = normalizePlaylist(data);
          if (!list.length) throw new Error('empty playlist');
          return list;
        });
      });
    });
    return attempt;
  }

  function revalidateSeedInBackground() {
    if (!music.fromSeed || music.revalidating) return;
    var conf = musicConfig();
    if (!conf || !conf.api || !conf.id) return;
    music.revalidating = true;
    fetchRemotePlaylist(conf)
      .then(function (freshList) {
        music.fromSeed = false;
        music.revalidating = false;
        savePlaylistCache(freshList);
        var prevFirst = music.list.length ? music.list[0].url : '';
        var nextFirst = freshList.length ? freshList[0].url : '';
        var changed = freshList.length !== music.list.length || prevFirst !== nextFirst;
        var paused = !music.audio || music.audio.paused;
        if (changed && paused) {
          var prevSong = currentSong();
          music.list = freshList;
          if (prevSong) {
            var foundIdx = -1;
            for (var i = 0; i < freshList.length; i++) {
              if (freshList[i].url === prevSong.url) {
                foundIdx = i;
                break;
              }
            }
            music.index = foundIdx >= 0 ? foundIdx : clamp(music.index, 0, freshList.length - 1);
          } else {
            music.index = clamp(music.index, 0, freshList.length - 1);
          }
          applyTrackMeta(false);
          renderMusicList();
        }
      })
      .catch(function () {
        music.revalidating = false;
      });
  }

  function applyLoadedPlaylist(list, fromSeedFlag) {
    music.list = list;
    music.loaded = true;
    music.fromCache = false;
    music.fromSeed = !!fromSeedFlag;
    music.error = false;
    music.loading = false;

    var stored = parseInt(readStore('lume-music-index', '0'), 10);
    if (isNaN(stored) || stored < 0 || stored >= music.list.length) stored = 0;
    music.index = stored;
    applyTrackMeta(false);
    if (!fromSeedFlag) savePlaylistCache(music.list);

    renderMusicList();
    return music.list;
  }

  function loadPlaylist(force) {
    if (music.loading && !force) return music.loadingPromise;
    if (music.loaded && !force && !music.fromCache) return Promise.resolve(music.list);

    if (!music.loaded && !force) {
      var cached = readPlaylistCache();
      if (cached) {
        music.list = cached.list;
        music.loaded = true;
        music.fromCache = true;
        var cachedIndex = parseInt(readStore('lume-music-index', '0'), 10);
        if (isNaN(cachedIndex) || cachedIndex < 0 || cachedIndex >= music.list.length) cachedIndex = 0;
        music.index = cachedIndex;
        applyTrackMeta(false);
        renderMusicList();
        if (Date.now() - cached.at < 10 * 60 * 1000) {
          return Promise.resolve(music.list);
        }
      }
    }

    var conf = musicConfig();
    if (!conf || (!conf.api && !conf.seed) || !conf.id) {
      music.error = true;
      renderMusicList();
      return Promise.resolve([]);
    }

    music.loading = true;

    var attempt;
    if (!force && conf.seed && !music.loaded) {
      attempt = requestJson(conf.seed, 5000)
        .then(function (data) {
          var seedList = normalizePlaylist(data);
          if (!seedList.length) throw new Error('empty seed');
          return { list: seedList, fromSeed: true };
        })
        .catch(function () {
          if (!conf.api) throw new Error('no endpoint');
          return fetchRemotePlaylist(conf).then(function (remoteList) {
            return { list: remoteList, fromSeed: false };
          });
        });
    } else {
      attempt = fetchRemotePlaylist(conf).then(function (remoteList) {
        return { list: remoteList, fromSeed: false };
      });
    }

    music.loadingPromise = attempt
      .then(function (result) {
        return applyLoadedPlaylist(result.list, result.fromSeed);
      })
      .catch(function () {
        music.loading = false;
        if (music.list.length) {
          music.error = false;
          return music.list;
        }
        music.error = true;
        renderMusicList();
        if (music.error) {
          var pill = $('[data-music-pill]');
          if (pill && !currentSong()) text(pill, music.labels.error);
          else if (pill && currentSong()) text(pill, currentSong().name || music.labels.capsule);
        }
        return [];
      });

    return music.loadingPromise;
  }

  function syncCoverElement(img, pic) {
    if (!img) return;
    var wrap = img.parentElement;
    if (img.getAttribute('data-cover-bound') !== '1') {
      img.setAttribute('data-cover-bound', '1');
      img.addEventListener('load', function () {
        if (img.getAttribute('src')) {
          img.classList.remove('is-empty');
          if (wrap) wrap.classList.add('has-cover');
        }
      });
      img.addEventListener('error', function () {
        img.hidden = true;
        img.removeAttribute('src');
        if (wrap) wrap.classList.remove('has-cover');
      });
    }
    if (pic) {
      if (img.getAttribute('src') === pic && img.complete && img.naturalWidth > 0) {
        img.hidden = false;
        img.classList.remove('is-empty');
        if (wrap) wrap.classList.add('has-cover');
        return;
      }
      if (wrap) wrap.classList.remove('has-cover');
      img.hidden = false;
      img.src = pic;
      if (img.complete && img.naturalWidth > 0) {
        img.classList.remove('is-empty');
        if (wrap) wrap.classList.add('has-cover');
      }
    } else {
      img.hidden = true;
      img.removeAttribute('src');
      img.classList.add('is-empty');
      if (wrap) wrap.classList.remove('has-cover');
    }
  }

  function applyTrackMeta(autoplay) {
    var song = currentSong();
    if (!song) return;

    var audio = ensureAudio();
    if (audio.getAttribute('src') !== song.url) {
      audio.src = song.url;
      syncProgress(0, songDurationSeconds(song));
    }

    var pageEl = $('[data-music-page]');
    var firstCover = pageEl ? (pageEl.getAttribute('data-first-cover') || '') : '';
    var firstUrl = pageEl ? (pageEl.getAttribute('data-first-url') || '') : '';
    var useSeedPlaceholder = !!(firstCover && song.url && song.url === firstUrl);

    var needCapsuleCover = music.activated || !pageEl;
    if (needCapsuleCover) {
      $$('[data-music-cover]').forEach(function (img) {
        syncCoverElement(img, useSeedPlaceholder ? firstCover : sizeNeteaseImage(song.pic, 80));
      });
    }
    $$('[data-page-music-cover]').forEach(function (img) {
      syncCoverElement(img, useSeedPlaceholder ? '' : sizeNeteaseImage(song.pic, 400));
    });
    if (needCapsuleCover) {
      $$('[data-music-disc]').forEach(function (img) {
        syncCoverElement(img, useSeedPlaceholder ? firstCover : sizeNeteaseImage(song.pic, 80));
      });
    }

    text($('[data-music-title]'), song.name);
    text($('[data-music-artist]'), song.artist);
    text($('[data-page-music-title]'), song.name);
    text($('[data-page-music-artist]'), song.artist);
    text($('[data-music-pill]'), song.name || music.labels.capsule);
    text($('[data-music-pill-artist]'), song.artist || music.labels.subtitle);

    var countText = music.list.length + ' ' + music.labels.tracks;
    $$('[data-music-count]').forEach(function (countEl) {
      text(countEl, countText);
    });

    if (!isFinite(audio.duration) || audio.duration <= 0) {
      syncProgress(audio.currentTime || 0, songDurationSeconds(song));
    }

    syncListCurrent();
    if (autoplay || music.activeTab === 'lyrics' || (music.audio && !music.audio.paused)) {
      loadLyricsForSong(song);
    }
    writeStore('lume-music-index', String(music.index));

    if (autoplay) playAudio();
  }

  /* Lyrics parsing, fetch & time sync -------------------------- */
  function splitBilingualLyric(lineText) {
    var clean = String(lineText || '').trim();
    if (!clean) return { main: '', trans: '' };
    var match = clean.match(/^([^(\n]+?)\s*\(([^()]*[\u4e00-\u9fff][^()]*)\)$/);
    if (match && /[A-Za-z]/.test(match[1]) && !/[\u4e00-\u9fff]/.test(match[1])) {
      return { main: match[1].trim(), trans: match[2].trim() };
    }
    return { main: clean, trans: '' };
  }

  function parseLrc(raw) {
    var textRaw = String(raw || '').replace(/\r\n?/g, '\n');
    if (!textRaw.trim()) return { timed: false, lines: [] };

    var offsetSec = 0;
    var offsetMatch = textRaw.match(/\[offset\s*:\s*([+-]?\d+)\]/i);
    if (offsetMatch) {
      offsetSec = (parseInt(offsetMatch[1], 10) || 0) / 1000;
    }

    var timed = [];
    var plain = [];
    var timeRe = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
    var metaRe = /^\[(?:ti|ar|al|by|offset|re|ve)\s*:[^\]]*\]$/i;

    textRaw.split('\n').forEach(function (rawLine) {
      var trimmed = rawLine.trim();
      if (!trimmed || metaRe.test(trimmed)) return;

      var times = [];
      var m;
      timeRe.lastIndex = 0;
      while ((m = timeRe.exec(trimmed)) !== null) {
        var min = parseInt(m[1], 10) || 0;
        var sec = parseInt(m[2], 10) || 0;
        var frac = m[3] || '0';
        var ms = frac.length === 1 ? parseInt(frac, 10) * 100 : (frac.length === 2 ? parseInt(frac, 10) * 10 : parseInt(frac, 10));
        var t = Math.max(0, min * 60 + sec + ms / 1000 - offsetSec);
        times.push(t);
      }

      var bodyText = trimmed.replace(/\[[^\]]*\]/g, '').trim();
      if (!bodyText) return;

      if (times.length) {
        var split = splitBilingualLyric(bodyText);
        times.forEach(function (t) {
          timed.push({ time: t, text: split.main, trans: split.trans });
        });
      } else {
        var splitPlain = splitBilingualLyric(bodyText);
        plain.push({ time: -1, text: splitPlain.main, trans: splitPlain.trans });
      }
    });

    if (timed.length) {
      timed.sort(function (a, b) { return a.time - b.time; });
      var merged = [];
      timed.forEach(function (entry) {
        var prev = merged.length ? merged[merged.length - 1] : null;
        if (prev && Math.abs(entry.time - prev.time) < 0.05) {
          if (!prev.trans && entry.text !== prev.text) {
            prev.trans = entry.trans ? (entry.text + ' \u00b7 ' + entry.trans) : entry.text;
          }
        } else {
          merged.push(entry);
        }
      });
      return { timed: true, lines: merged };
    }

    return { timed: false, lines: plain };
  }

  function requestText(url, timeout) {
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = controller
      ? window.setTimeout(function () {
          controller.abort();
        }, timeout)
      : 0;

    return fetch(url, {
      credentials: 'omit',
      signal: controller ? controller.signal : undefined
    }).then(
      function (response) {
        if (timer) window.clearTimeout(timer);
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.text();
      },
      function (error) {
        if (timer) window.clearTimeout(timer);
        throw error;
      }
    );
  }

  function clearLyricsBrowseMode(container) {
    if (music.lrcBrowseTimer) {
      window.clearTimeout(music.lrcBrowseTimer);
      music.lrcBrowseTimer = 0;
    }
    music.lrcManualBrowsing = false;
    music.lrcUserScrollUntil = 0;
    var target = container || $('[data-music-lyrics]');
    if (target) target.classList.remove('is-browsing');
  }

  function enterLyricsBrowseMode(container) {
    var target = container || $('[data-music-lyrics]');
    if (!target) return;
    music.lrcManualBrowsing = true;
    music.lrcUserScrollUntil = Date.now() + 4000;
    if (music.lrcScrollSpring) music.lrcScrollSpring.stop();
    target.classList.add('is-browsing');
    if (music.lrcBrowseTimer) window.clearTimeout(music.lrcBrowseTimer);
    music.lrcBrowseTimer = window.setTimeout(function () {
      music.lrcBrowseTimer = 0;
      music.lrcManualBrowsing = false;
      music.lrcUserScrollUntil = 0;
      target.classList.remove('is-browsing');
      if (!target.isConnected) return;
      var panel = target.closest ? target.closest('[data-music-panel="lyrics"]') : target.parentElement;
      if (panel && panel.classList.contains('is-active') && ((music.audio && !music.audio.paused) || music.lrcActiveIndex >= 0)) {
        syncLyrics((music.audio && music.audio.currentTime) || 0, true, false);
      }
    }, 4000);
  }

  function ensureLyricScrollSpring(container) {
    if (!container) return null;
    var F = fluid();
    if (!F) return null;
    if (music.lrcScrollTargetEl !== container || !music.lrcScrollSpring) {
      if (music.lrcScrollSpring) music.lrcScrollSpring.destroy();
      music.lrcScrollTargetEl = container;
      music.lrcScrollSpring = F.createSpring({
        value: container.scrollTop || 0,
        damping: 0.94,
        response: 0.54,
        precision: 0.5,
        velPrecision: 2,
        onUpdate: function (val) {
          if (!container.isConnected || music.lrcManualBrowsing) return;
          container.scrollTop = val;
        }
      });
    }
    return music.lrcScrollSpring;
  }

  function scrollLyricsTo(container, targetTop, instant) {
    if (!container) return;
    var maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
    var clamped = clamp(targetTop, 0, maxScroll);
    var spring = ensureLyricScrollSpring(container);
    if (instant || reducedMotion() || !spring) {
      if (spring) spring.jump(clamped, false);
      else container.scrollTop = clamped;
      return;
    }
    if (!spring.isActive()) {
      spring.jump(container.scrollTop || 0, false);
    }
    spring.setTarget(clamped);
  }

  function stopLyricLoop() {
    if (music.lrcRaf) {
      window.cancelAnimationFrame(music.lrcRaf);
      music.lrcRaf = 0;
    }
  }

  function shouldRunLyricLoop() {
    return !!(
      !document.hidden &&
      music.audio &&
      !music.audio.paused &&
      $('[data-music-page]') &&
      music.activeTab === 'lyrics' &&
      music.lrcTimed &&
      music.lrcLines.length > 0
    );
  }

  function lyricLoopFrame() {
    music.lrcRaf = 0;
    if (!shouldRunLyricLoop()) return;
    syncLyrics(music.audio.currentTime, false, false);
    if (shouldRunLyricLoop()) {
      music.lrcRaf = window.requestAnimationFrame(lyricLoopFrame);
    }
  }

  function updateLyricLoop() {
    if (shouldRunLyricLoop()) {
      if (!music.lrcRaf) {
        music.lrcRaf = window.requestAnimationFrame(lyricLoopFrame);
      }
    } else {
      stopLyricLoop();
    }
  }

  function scheduleStageExpandSync(stage) {
    if (music.lrcOpenSyncTimer) {
      window.clearTimeout(music.lrcOpenSyncTimer);
      music.lrcOpenSyncTimer = 0;
    }
    var onEnd = null;
    var run = function () {
      if (stage && onEnd) {
        stage.removeEventListener('transitionend', onEnd);
        onEnd = null;
      }
      if (music.lrcOpenSyncTimer) {
        window.clearTimeout(music.lrcOpenSyncTimer);
        music.lrcOpenSyncTimer = 0;
      }
      if (music.activeTab === 'lyrics' && (!stage || stage.isConnected)) {
        clearLyricsBrowseMode($('[data-music-lyrics]'));
        syncLyrics((music.audio && music.audio.currentTime) || 0, true, true);
      }
    };
    if (stage) {
      onEnd = function (event) {
        if (event.target !== stage || event.propertyName !== 'height') return;
        run();
      };
      stage.addEventListener('transitionend', onEnd);
    }
    music.lrcOpenSyncTimer = window.setTimeout(run, 420);
  }

  function renderLyricsStatus(msg) {
    clearLyricsBrowseMode();
    if (music.lrcScrollSpring) {
      music.lrcScrollSpring.destroy();
      music.lrcScrollSpring = null;
    }
    music.lrcScrollTargetEl = null;
    var container = $('[data-music-lyrics]');
    if (container) {
      container.classList.add('is-status');
      container.classList.remove('is-plain', 'is-intro', 'is-browsing');
      container.innerHTML = '';
      container.scrollTop = 0;
      var p = document.createElement('p');
      p.className = 'music-lyrics__status';
      p.textContent = msg;
      container.appendChild(p);
    }
    stopLyricLoop();
  }

  function renderLyrics(parsed) {
    var state = parsed || { timed: false, lines: [] };
    music.lrcLines = state.lines || [];
    music.lrcTimed = !!state.timed;
    music.lrcActiveIndex = -1;

    var container = $('[data-music-lyrics]');
    if (!music.lrcLines.length) {
      renderLyricsStatus(music.labels.lyricsEmpty);
      return;
    }

    clearLyricsBrowseMode(container);
    if (container) {
      container.classList.remove('is-status', 'is-intro', 'is-browsing');
      container.classList.toggle('is-plain', !music.lrcTimed);
      container.innerHTML = '';
      var fragment = document.createDocumentFragment();
      music.lrcLines.forEach(function (line, idx) {
        var el = document.createElement(music.lrcTimed ? 'button' : 'p');
        if (music.lrcTimed) {
          el.type = 'button';
          el.className = 'music-lyric';
          el.setAttribute('data-lyric-index', String(idx));
          el.setAttribute('data-lyric-time', line.time.toFixed(3));
        } else {
          el.className = 'music-lyric music-lyric--plain';
        }
        var main = document.createElement('span');
        main.className = 'music-lyric__main';
        main.textContent = line.text;
        el.appendChild(main);
        if (line.trans) {
          var trans = document.createElement('span');
          trans.className = 'music-lyric__trans';
          trans.textContent = line.trans;
          el.appendChild(trans);
        }
        fragment.appendChild(el);
      });
      container.appendChild(fragment);
      container.scrollTop = 0;
      var spring = ensureLyricScrollSpring(container);
      if (spring) spring.jump(0, false);
    }

    var audio = ensureAudio();
    syncLyrics(audio.currentTime || 0, true, true);
    updateLyricLoop();
  }

  function syncLyrics(currentTime, forceUpdate, instantScroll) {
    var lines = music.lrcLines;
    if (!lines || !lines.length || !music.lrcTimed) return;

    var activeIdx = -1;
    var t = (isFinite(currentTime) ? currentTime : 0) + 0.18;
    for (var i = 0; i < lines.length; i++) {
      if (lines[i].time <= t) activeIdx = i;
      else break;
    }

    var changed = activeIdx !== music.lrcActiveIndex;
    if (!changed && !forceUpdate) return;
    music.lrcActiveIndex = activeIdx;

    var container = $('[data-music-lyrics]');
    if (!container) return;

    container.classList.toggle('is-intro', activeIdx < 0);
    var refIdx = activeIdx >= 0 ? activeIdx : 0;
    var items = $$('.music-lyric[data-lyric-index]', container);
    var activeEl = null;

    items.forEach(function (el, idx) {
      var isCur = idx === activeIdx;
      var distNum = Math.abs(idx - refIdx);
      var distAttr = distNum === 0 ? '0' : (distNum === 1 ? '1' : (distNum === 2 ? '2' : 'far'));
      el.classList.toggle('is-active', isCur);
      el.classList.toggle('is-past', activeIdx >= 0 && idx < activeIdx);
      el.setAttribute('data-lyric-dist', distAttr);
      if (isCur) {
        el.setAttribute('aria-current', 'true');
        activeEl = el;
      } else {
        el.removeAttribute('aria-current');
      }
    });

    var panel = container.closest ? container.closest('[data-music-panel="lyrics"]') : container.parentElement;
    var panelVisible = !!(panel && panel.classList.contains('is-active'));
    if (panelVisible && container.clientHeight > 40 && !music.lrcManualBrowsing && Date.now() > music.lrcUserScrollUntil) {
      if (activeEl) {
        var targetTop = activeEl.offsetTop - container.clientHeight * 0.34 + activeEl.offsetHeight * 0.5;
        scrollLyricsTo(container, targetTop, !!instantScroll);
      } else if (forceUpdate) {
        scrollLyricsTo(container, 0, !!instantScroll);
      }
    }
  }

  function loadLyricsForSong(song) {
    if (!song) {
      music.lrcKey = '';
      music.lrcLoadingKey = '';
      music.lrcSeq += 1;
      music.lrcLines = [];
      music.lrcTimed = false;
      music.lrcActiveIndex = -1;
      renderLyricsStatus(music.labels.lyricsEmpty);
      return;
    }

    var songKey = (song.url || '') + '|' + (song.lrc || '') + '|' + (song.lrcText || '');
    var container = $('[data-music-lyrics]');
    var hasRenderedLyrics = !!(container && $('.music-lyric', container));

    if (Object.prototype.hasOwnProperty.call(music.lrcCache, songKey)) {
      var cached = music.lrcCache[songKey];
      var sameKey = songKey === music.lrcKey;
      music.lrcKey = songKey;
      music.lrcLoadingKey = '';
      music.lrcSeq += 1;
      if (sameKey && hasRenderedLyrics && cached.lines && cached.lines.length) {
        syncLyrics((music.audio && music.audio.currentTime) || 0, true, true);
        updateLyricLoop();
      } else {
        renderLyrics(cached);
      }
      return;
    }

    if (songKey === music.lrcKey && music.lrcLoadingKey === songKey) {
      if (container && !hasRenderedLyrics) {
        renderLyricsStatus(music.labels.lyricsLoading);
      }
      return;
    }

    music.lrcKey = songKey;
    var seq = ++music.lrcSeq;
    music.lrcLines = [];
    music.lrcTimed = false;
    music.lrcActiveIndex = -1;
    music.lrcLoadingKey = '';

    if (song.lrcText) {
      var parsedInline = parseLrc(song.lrcText);
      music.lrcCache[songKey] = parsedInline;
      renderLyrics(parsedInline);
      return;
    }

    if (!song.lrc) {
      music.lrcCache[songKey] = { timed: false, lines: [] };
      renderLyrics(music.lrcCache[songKey]);
      return;
    }

    music.lrcLoadingKey = songKey;
    renderLyricsStatus(music.labels.lyricsLoading);
    requestText(song.lrc, 10000)
      .then(function (rawText) {
        if (music.lrcLoadingKey === songKey) music.lrcLoadingKey = '';
        var parsed = parseLrc(rawText);
        music.lrcCache[songKey] = parsed;
        if (seq !== music.lrcSeq) return;
        renderLyrics(parsed);
      })
      .catch(function () {
        if (music.lrcLoadingKey === songKey) music.lrcLoadingKey = '';
        if (seq !== music.lrcSeq) return;
        renderLyricsStatus(music.labels.lyricsEmpty);
      });
  }

  var musicTabPill = {
    bar: null,
    posSpring: null,
    sizeSpring: null,
    ro: null,
    placed: false
  };

  function syncMusicTabPill(instant) {
    var page = $('[data-music-page]');
    if (!page) return;
    var bar = $('[data-music-tabs]', page);
    var pill = bar ? $('[data-music-tabs-pill]', bar) : null;
    if (!bar || !pill) return;
    var active = $('.music-tabs__btn.is-active', bar);
    if (!active) return;

    var x = active.offsetLeft;
    var y = active.offsetTop;
    var w = active.offsetWidth;
    var h = active.offsetHeight;
    if (!w || !h) return;

    var F = fluid();
    if (F) {
      if (musicTabPill.bar !== bar || !musicTabPill.posSpring) {
        if (musicTabPill.posSpring) musicTabPill.posSpring.destroy();
        if (musicTabPill.sizeSpring) musicTabPill.sizeSpring.destroy();
        if (musicTabPill.ro) musicTabPill.ro.disconnect();
        musicTabPill.bar = bar;
        musicTabPill.placed = false;
        musicTabPill.posSpring = F.createSpring2D({
          x: x,
          y: y,
          damping: 0.84,
          response: 0.28,
          precision: 0.25,
          onUpdate: function (px, py) {
            bar.style.setProperty('--mtab-x', px.toFixed(1) + 'px');
            bar.style.setProperty('--mtab-y', py.toFixed(1) + 'px');
          }
        });
        musicTabPill.sizeSpring = F.createSpring2D({
          x: w,
          y: h,
          damping: 0.84,
          response: 0.28,
          precision: 0.25,
          onUpdate: function (pw, ph) {
            bar.style.setProperty('--mtab-w', pw.toFixed(1) + 'px');
            bar.style.setProperty('--mtab-h', ph.toFixed(1) + 'px');
          }
        });
        if (typeof window.ResizeObserver === 'function') {
          musicTabPill.ro = new window.ResizeObserver(function () {
            syncMusicTabPill(true);
          });
          musicTabPill.ro.observe(bar);
        }
      }
      bar.classList.add('has-pill');
      if (instant || !musicTabPill.placed || reducedMotion()) {
        musicTabPill.placed = true;
        musicTabPill.posSpring.jump(x, y, false);
        musicTabPill.sizeSpring.jump(w, h, false);
      } else {
        musicTabPill.posSpring.setTarget(x, y);
        musicTabPill.sizeSpring.setTarget(w, h);
      }
      return;
    }

    bar.style.setProperty('--mtab-x', x + 'px');
    bar.style.setProperty('--mtab-y', y + 'px');
    bar.style.setProperty('--mtab-w', w + 'px');
    bar.style.setProperty('--mtab-h', h + 'px');
    bar.classList.add('has-pill');
  }

  function setMusicTab(tabName, fromUser) {
    var nextTab = tabName === 'lyrics' ? 'lyrics' : 'playlist';
    music.activeTab = nextTab;

    var page = $('[data-music-page]');
    if (!page) return;

    $$('[data-music-tab]', page).forEach(function (btn) {
      var active = btn.getAttribute('data-music-tab') === nextTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      btn.setAttribute('tabindex', active ? '0' : '-1');
    });

    $$('[data-music-panel]', page).forEach(function (panel) {
      var show = panel.getAttribute('data-music-panel') === nextTab;
      panel.classList.toggle('is-active', show);
      panel.setAttribute('aria-hidden', show ? 'false' : 'true');
      if (show) panel.removeAttribute('inert');
      else panel.setAttribute('inert', '');
    });

    syncMusicTabPill(!fromUser);
    if (fromUser) {
      var F = fluid();
      if (F) F.haptic('tap');
    }

    var card = $('.music-list-card', page);
    var toggle = $('[data-music-list-toggle]', page);
    var stage = $('[data-music-stage]', page);
    var justOpened = false;
    if (fromUser && window.innerWidth <= 720 && card && !card.classList.contains('is-open')) {
      card.classList.add('is-open');
      justOpened = true;
      hydrateDeferredListCovers(card);
      if (musicRenderedCount < Math.min(music.list.length, MUSIC_BATCH_SIZE)) {
        appendMusicBatch($('[data-music-list]', card), MUSIC_BATCH_SIZE);
      }
      if (toggle) {
        toggle.setAttribute('aria-expanded', 'true');
        text($('[data-music-list-toggle-label]', toggle), toggle.getAttribute('data-label-collapse') || 'Hide playlist');
      }
      revalidateSeedInBackground();
    }

    if (nextTab === 'lyrics') {
      if (currentSong()) loadLyricsForSong(currentSong());
      clearLyricsBrowseMode($('[data-music-lyrics]', page));
      syncLyrics((music.audio && music.audio.currentTime) || 0, true, true);
      if (justOpened && stage) {
        scheduleStageExpandSync(stage);
      }
    }

    updateLyricLoop();
  }

  function playAudio() {
    music.activated = true;
    syncCapsuleVisibility();
    revalidateSeedInBackground();
    var audio = ensureAudio();

    if (!music.list.length) {
      loadPlaylist().then(function (list) {
        if (list.length) applyTrackMeta(true);
      });
      return;
    }

    if (!audio.getAttribute('src')) {
      applyTrackMeta(false);
    }

    var promise = audio.play();
    if (promise && typeof promise.catch === 'function') {
      promise.catch(function () {
        syncPlaying(false);
      });
    }
  }

  function togglePlay() {
    var audio = ensureAudio();
    if (!audio.paused) {
      audio.pause();
      return;
    }

    if (!music.loaded && !music.list.length) {
      loadPlaylist().then(function (list) {
        if (list.length) applyTrackMeta(true);
      });
      return;
    }

    if (!currentSong()) return;
    playAudio();
  }

  function stepTrack(direction) {
    if (!music.loaded && !music.list.length) {
      loadPlaylist().then(function (list) {
        if (!list.length) return;
        music.index = (music.index + direction + list.length) % list.length;
        applyTrackMeta(true);
      });
      return;
    }

    if (!music.list.length) return;
    music.index = (music.index + direction + music.list.length) % music.list.length;
    applyTrackMeta(true);
  }

  function playTrack(index) {
    music.activated = true;
    syncCapsuleVisibility();
    if (!music.list.length) {
      loadPlaylist().then(function (list) {
        if (!list.length) return;
        music.index = clamp(index, 0, list.length - 1);
        applyTrackMeta(true);
      });
      return;
    }
    var nextIndex = clamp(index, 0, music.list.length - 1);
    if (nextIndex === music.index && music.audio && music.audio.getAttribute('src')) {
      togglePlay();
      return;
    }
    music.index = nextIndex;
    applyTrackMeta(true);
  }

  function syncPlaying(playing) {
    var capsule = $('[data-music-capsule]');
    if (capsule) capsule.classList.toggle('is-playing', playing);
    $$('.music-now, [data-music-page]').forEach(function (element) {
      element.classList.toggle('is-playing', playing);
    });

    $$('[data-music-play]').forEach(function (button) {
      button.setAttribute('aria-label', playing ? music.labels.pause : music.labels.play);
      button.setAttribute('aria-pressed', playing ? 'true' : 'false');
    });
    updateLyricLoop();
  }

  function syncProgress(current, duration) {
    var fallbackDur = duration > 0 ? duration : songDurationSeconds(currentSong());
    var ratio = fallbackDur > 0 ? clamp(current / fallbackDur, 0, 1) : 0;
    var pct = (ratio * 100).toFixed(2) + '%';
    var val = String(Math.round(ratio * 1000));
    var curText = formatTime(current);
    var durText = formatTime(fallbackDur);
    var label = curText + ' / ' + durText;

    $$('[data-music-progress]').forEach(function (input) {
      if (input !== music.scrubbingInput) {
        input.style.setProperty('--pct', pct);
        input.style.setProperty('--attr-min', '0');
        input.style.setProperty('--attr-max', '1000');
        input.style.setProperty('--control-value', val);
        if (document.activeElement !== input) {
          input.value = val;
        }
      }
      input.setAttribute('aria-valuetext', label);
    });

    $$('[data-music-current]').forEach(function (element) {
      element.textContent = curText;
    });
    $$('[data-music-duration]').forEach(function (element) {
      element.textContent = durText;
    });
    $$('[data-music-time]').forEach(function (element) {
      element.textContent = label;
    });
    syncLyrics(current, false, false);
  }

  function syncVolumeUI() {
    var raw = Math.round(music.volume * 100);
    var pct = raw + '%';
    var val = String(raw);
    $$('[data-music-volume]').forEach(function (input) {
      input.value = val;
      input.style.setProperty('--pct', pct);
      input.style.setProperty('--attr-min', '0');
      input.style.setProperty('--attr-max', '100');
      input.style.setProperty('--control-value', val);
      input.setAttribute('aria-valuetext', pct);
    });
  }

  var MUSIC_BATCH_SIZE = 36;
  var musicRenderedCount = 0;

  function buildMusicListItem(song, index) {
    var item = document.createElement('li');
    var isCurrent = index === music.index;
    item.className = 'music-list__item' + (isCurrent ? ' is-current' : '');
    item.setAttribute('data-index', String(index));

    var button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('data-track', String(index));
    button.setAttribute('aria-label', music.labels.play + ' ' + song.name);
    if (isCurrent) button.setAttribute('aria-current', 'true');

    var number = document.createElement('span');
    number.className = 'music-list__num';
    var idxSpan = document.createElement('span');
    idxSpan.className = 'music-list__idx';
    idxSpan.textContent = String(index + 1).padStart(2, '0');
    number.appendChild(idxSpan);
    if (isCurrent) {
      number.appendChild(createEqElement());
    }

    var cover;
    if (song.pic) {
      var pageEl = $('[data-music-page]');
      var firstCover = pageEl ? (pageEl.getAttribute('data-first-cover') || '') : '';
      var firstUrl = pageEl ? (pageEl.getAttribute('data-first-url') || '') : '';
      var thumbSrc = (firstCover && song.url && song.url === firstUrl) ? firstCover : sizeNeteaseImage(song.pic, 80);
      var mobileCollapsed = window.innerWidth <= 720 && !(pageEl && $('.music-list-card.is-open', pageEl));
      if (mobileCollapsed) {
        cover = document.createElement('span');
        cover.className = 'music-list__cover';
        cover.setAttribute('aria-hidden', 'true');
        cover.setAttribute('data-defer-pic', thumbSrc);
      } else {
        cover = document.createElement('img');
        cover.className = 'music-list__cover';
        cover.src = thumbSrc;
        cover.alt = '';
        cover.width = 44;
        cover.height = 44;
        cover.loading = index < 8 ? 'eager' : 'lazy';
        cover.decoding = 'async';
      }
    } else {
      cover = document.createElement('span');
      cover.className = 'music-list__cover';
      cover.setAttribute('aria-hidden', 'true');
    }

    var meta = document.createElement('span');
    meta.className = 'music-list__meta';
    var title = document.createElement('span');
    title.className = 'music-list__title';
    title.textContent = song.name;
    var artist = document.createElement('span');
    artist.className = 'music-list__artist';
    artist.textContent = song.artist;
    meta.appendChild(title);
    meta.appendChild(artist);

    var tail = document.createElement('span');
    tail.className = 'music-list__tail';
    var duration = document.createElement('span');
    duration.className = 'music-list__dur';
    var raw = parseFloat(song.duration);
    if (isFinite(raw) && raw > 0) {
      duration.textContent = formatTime(raw > 10000 ? raw / 1000 : raw);
    } else {
      duration.textContent = '';
    }
    var playInd = document.createElement('span');
    playInd.className = 'music-list__play-ind';
    playInd.setAttribute('aria-hidden', 'true');
    tail.appendChild(duration);
    tail.appendChild(playInd);

    button.appendChild(number);
    button.appendChild(cover);
    button.appendChild(meta);
    button.appendChild(tail);
    item.appendChild(button);
    return item;
  }

  function hydrateDeferredListCovers(scope) {
    $$('span.music-list__cover[data-defer-pic]', scope || document).forEach(function (placeholder) {
      var src = placeholder.getAttribute('data-defer-pic');
      if (!src) return;
      var img = document.createElement('img');
      img.className = 'music-list__cover';
      img.src = src;
      img.alt = '';
      img.width = 44;
      img.height = 44;
      img.loading = 'lazy';
      img.decoding = 'async';
      if (placeholder.parentNode) placeholder.parentNode.replaceChild(img, placeholder);
    });
  }

  function appendMusicBatch(listElement, targetCount) {
    if (!listElement || musicRenderedCount >= music.list.length) return;
    var end = Math.min(music.list.length, Math.max(musicRenderedCount, targetCount));
    if (end <= musicRenderedCount) return;
    var fragment = document.createDocumentFragment();
    for (var i = musicRenderedCount; i < end; i++) {
      fragment.appendChild(buildMusicListItem(music.list[i], i));
    }
    musicRenderedCount = end;
    listElement.appendChild(fragment);
  }

  function syncListCurrent() {
    var listElement = $('[data-music-list]');
    if (listElement && music.index >= musicRenderedCount && music.index < music.list.length) {
      appendMusicBatch(listElement, music.index + 1);
    }
    $$('.music-list__item').forEach(function (item) {
      var active = item.getAttribute('data-index') === String(music.index);
      item.classList.toggle('is-current', active);
      var btn = $('[data-track]', item);
      if (btn) {
        if (active) btn.setAttribute('aria-current', 'true');
        else btn.removeAttribute('aria-current');
      }
      var num = $('.music-list__num', item);
      if (num) {
        var existingEq = $('.music-list__eq', num);
        if (active && !existingEq) num.appendChild(createEqElement());
        else if (!active && existingEq) existingEq.remove();
      }
    });
  }

  function renderMusicList() {
    var page = $('[data-music-page]');
    if (!page) return;

    var listElement = $('[data-music-list]', page);
    if (!listElement) return;

    listElement.innerHTML = '';
    musicRenderedCount = 0;

    if (!music.list.length) {
      var empty = document.createElement('li');
      empty.className = 'music-list__empty';
      if (music.error) {
        var message = document.createElement('span');
        message.textContent = music.labels.error;
        var retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'btn btn--ghost music-list__retry';
        retry.setAttribute('data-music-retry', '');
        retry.textContent = music.labels.retry;
        empty.appendChild(message);
        empty.appendChild(retry);
      } else {
        empty.textContent = music.labels.loading;
      }
      listElement.appendChild(empty);
      $$('[data-music-count]', page).forEach(function (count) {
        text(count, '\u2014');
      });
      return;
    }

    var mobileCollapsed = window.innerWidth <= 720 && !$('.music-list-card.is-open', page);
    var baseBatch = mobileCollapsed ? 12 : MUSIC_BATCH_SIZE;
    var initialCount = Math.max(baseBatch, music.index >= 0 ? music.index + 1 : baseBatch);
    appendMusicBatch(listElement, initialCount);

    if (!listElement.hasAttribute('data-music-batch-scroll')) {
      listElement.setAttribute('data-music-batch-scroll', '1');
      listElement.addEventListener('scroll', function () {
        if (musicRenderedCount >= music.list.length) return;
        if (listElement.scrollTop + listElement.clientHeight >= listElement.scrollHeight - 240) {
          appendMusicBatch(listElement, musicRenderedCount + MUSIC_BATCH_SIZE);
        }
      }, { passive: true });
    }

    var renderedCount = music.list.length + ' ' + music.labels.tracks;
    $$('[data-music-count]', page).forEach(function (countElement) {
      text(countElement, renderedCount);
    });
    syncMusicTabPill(true);
  }

  var capsuleDismissing = false;
  var capsuleSpring = null;

  function clearCapsuleDragStyles(panel) {
    if (!panel) return;
    panel.classList.remove('is-dragging');
    panel.style.transform = '';
    panel.style.opacity = '';
    panel.style.visibility = '';
  }

  function applyCapsuleOpenState(capsule, panel, open) {
    capsule.classList.toggle('is-open', open);
    if (panel) {
      panel.setAttribute('aria-hidden', open ? 'false' : 'true');
      if (open) panel.removeAttribute('inert');
      else panel.setAttribute('inert', '');
    }
    var toggle = $('[data-music-toggle]', capsule);
    if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open && !music.loaded && !music.loading) loadPlaylist();
  }

  function commitCapsuleClosed(capsule, panel) {
    if (!capsule || !panel) return;
    panel.classList.add('is-dragging');
    panel.style.opacity = '0';
    panel.style.visibility = 'hidden';
    applyCapsuleOpenState(capsule, panel, false);
    void panel.offsetHeight;
    panel.style.transform = '';
    panel.style.opacity = '';
    panel.style.visibility = '';
    void panel.offsetHeight;
    panel.classList.remove('is-dragging');
  }

  function toggleCapsule(force) {
    var capsule = $('[data-music-capsule]');
    if (!capsule) return;
    var panel = $('[data-music-panel]', capsule);
    var open = typeof force === 'boolean' ? force : !capsule.classList.contains('is-open');
    capsuleDismissing = false;
    if (capsuleSpring) capsuleSpring.stop();
    clearCapsuleDragStyles(panel);
    applyCapsuleOpenState(capsule, panel, open);
  }

  function initMusicPage() {
    readMusicLabels();
    syncCapsuleVisibility();
    if (music.lrcBrowseTimer) {
      window.clearTimeout(music.lrcBrowseTimer);
      music.lrcBrowseTimer = 0;
    }
    if (music.lrcOpenSyncTimer) {
      window.clearTimeout(music.lrcOpenSyncTimer);
      music.lrcOpenSyncTimer = 0;
    }
    music.lrcManualBrowsing = false;
    music.lrcUserScrollUntil = 0;
    if (music.lrcScrollTargetEl && !music.lrcScrollTargetEl.isConnected) {
      if (music.lrcScrollSpring) music.lrcScrollSpring.destroy();
      music.lrcScrollSpring = null;
      music.lrcScrollTargetEl = null;
    }

    var page = $('[data-music-page]');
    if (!page) {
      stopLyricLoop();
      return;
    }

    ensureAudio();
    setMusicTab(music.activeTab || 'playlist', false);
    if (window.innerWidth <= 720) {
      var card = $('.music-list-card', page);
      var toggle = $('[data-music-list-toggle]', page);
      if (card) card.classList.remove('is-open');
      if (toggle) {
        toggle.setAttribute('aria-expanded', 'false');
        text($('[data-music-list-toggle-label]', toggle), toggle.getAttribute('data-label-expand') || 'Show playlist');
      }
    }

    var scroller = $('[data-music-lyrics]', page);
    if (scroller && !scroller.hasAttribute('data-lyrics-scroll-bound')) {
      scroller.setAttribute('data-lyrics-scroll-bound', '1');
      var markManualScroll = function () {
        enterLyricsBrowseMode(scroller);
      };
      scroller.addEventListener('wheel', markManualScroll, { passive: true });
      scroller.addEventListener('touchstart', markManualScroll, { passive: true });
      scroller.addEventListener('pointerdown', markManualScroll, { passive: true });
    }

    if (music.loaded) {
      renderMusicList();
      if (music.list.length) applyTrackMeta(false);
      var audio = ensureAudio();
      syncPlaying(!audio.paused);
      syncProgress(audio.currentTime, audio.duration);
    } else {
      loadPlaylist();
    }
    updateLyricLoop();
  }

  function setScrubState(input, active) {
    if (!input) return;
    var wrap = input.closest ? input.closest('.music-scrubber, .music-vol') : null;
    input.classList.toggle('is-scrubbing', active);
    if (wrap) wrap.classList.toggle('is-scrubbing', active);
    if (active) {
      music.scrubbingInput = input;
    } else if (music.scrubbingInput === input) {
      music.scrubbingInput = null;
    }
  }

  function initMusicListToggle() {
    var toggle = $('[data-music-list-toggle]');
    if (!toggle || toggle.hasAttribute('data-music-list-toggle-ready')) return;
    toggle.setAttribute('data-music-list-toggle-ready', '1');
    var card = toggle.closest('.music-list-card');
    if (!card) return;
    var label = $('[data-music-list-toggle-label]', toggle);
    var expandText = toggle.getAttribute('data-label-expand') || 'Show playlist';
    var collapseText = toggle.getAttribute('data-label-collapse') || 'Hide playlist';

    var stage = $('[data-music-stage]', card);

    toggle.addEventListener('click', function () {
      var open = card.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      text(label, open ? collapseText : expandText);
      if (open) {
        hydrateDeferredListCovers(card);
        if (musicRenderedCount < Math.min(music.list.length, MUSIC_BATCH_SIZE)) {
          appendMusicBatch($('[data-music-list]', card), MUSIC_BATCH_SIZE);
        }
        revalidateSeedInBackground();
      }
      if (open && music.activeTab === 'lyrics') {
        scheduleStageExpandSync(stage);
      }
    });
  }

  function bootMusic() {
    if (music.booted) return;
    music.booted = true;
    readMusicLabels();
    if (!musicSource()) return;

    var audio = ensureAudio();
    syncPlaying(!audio.paused);
    syncVolumeUI();
    syncCapsuleVisibility();

    document.addEventListener('click', function (event) {
      var target = event.target;
      if (!target || !target.closest) return;

      var toggle = target.closest('[data-music-toggle]');
      if (toggle) {
        event.preventDefault();
        toggleCapsule();
        return;
      }

      if (target.closest('[data-music-retry]')) {
        event.preventDefault();
        music.error = false;
        renderMusicList();
        loadPlaylist(true);
        return;
      }

      if (target.closest('[data-music-play]')) {
        event.preventDefault();
        var Fp = fluid();
        if (Fp) Fp.haptic('tap');
        togglePlay();
        return;
      }

      if (target.closest('[data-music-prev]')) {
        event.preventDefault();
        var Fpr = fluid();
        if (Fpr) Fpr.haptic('tap');
        stepTrack(-1);
        return;
      }

      if (target.closest('[data-music-next]')) {
        event.preventDefault();
        var Fn = fluid();
        if (Fn) Fn.haptic('tap');
        stepTrack(1);
        return;
      }

      var track = target.closest('[data-track]');
      if (track) {
        event.preventDefault();
        playTrack(parseInt(track.getAttribute('data-track'), 10) || 0);
        return;
      }

      var tabBtn = target.closest('[data-music-tab]');
      if (tabBtn) {
        event.preventDefault();
        setMusicTab(tabBtn.getAttribute('data-music-tab'), true);
        return;
      }

      var lyricBtn = target.closest('[data-lyric-time]');
      if (lyricBtn) {
        event.preventDefault();
        var seekSec = parseFloat(lyricBtn.getAttribute('data-lyric-time'));
        if (isFinite(seekSec) && seekSec >= 0) {
          var lyricAudio = ensureAudio();
          var FhL = fluid();
          if (FhL) FhL.haptic('tap');
          clearLyricsBrowseMode($('[data-music-lyrics]'));
          try {
            if (isFinite(lyricAudio.duration) && lyricAudio.duration > 0) {
              lyricAudio.currentTime = clamp(seekSec, 0, lyricAudio.duration);
            } else {
              lyricAudio.currentTime = seekSec;
            }
          } catch (error) {
            /* ignore seek before metadata */
          }
          var dur = (isFinite(lyricAudio.duration) && lyricAudio.duration > 0)
            ? lyricAudio.duration
            : songDurationSeconds(currentSong());
          syncProgress(seekSec, dur);
          syncLyrics(seekSec, true, false);
          if (lyricAudio.paused) playAudio();
        }
        return;
      }

      var capsule = $('[data-music-capsule]');
      if (capsule && capsule.classList.contains('is-open') && !target.closest('.capsule')) {
        toggleCapsule(false);
      }
    });

    document.addEventListener('pointerdown', function (event) {
      var target = event.target;
      if (!target || !target.matches) return;
      if (target.matches('[data-music-progress], [data-music-volume]')) {
        setScrubState(target, true);
      }
    }, true);

    var endScrub = function () {
      if (!music.scrubbingInput) return;
      setScrubState(music.scrubbingInput, false);
      var Fh = fluid();
      if (Fh) Fh.haptic('tap');
    };
    document.addEventListener('pointerup', endScrub, true);
    document.addEventListener('pointercancel', endScrub, true);
    document.addEventListener('lostpointercapture', endScrub, true);
    window.addEventListener('blur', endScrub);

    document.addEventListener('change', function (event) {
      var target = event.target;
      if (!target || !target.matches) return;
      if (target === music.scrubbingInput && target.matches('[data-music-progress], [data-music-volume]')) {
        setScrubState(target, false);
      }
    });

    document.addEventListener('input', function (event) {
      var target = event.target;
      if (!target || !target.matches) return;

      if (target.matches('[data-music-progress]')) {
        var audio = ensureAudio();
        var rawVal = clamp(parseFloat(target.value) || 0, 0, 1000);
        var ratio = rawVal / 1000;
        var pct = (ratio * 100).toFixed(2) + '%';
        target.style.setProperty('--pct', pct);
        target.style.setProperty('--attr-min', '0');
        target.style.setProperty('--attr-max', '1000');
        target.style.setProperty('--control-value', String(Math.round(rawVal)));

        var effectiveDur = (isFinite(audio.duration) && audio.duration > 0)
          ? audio.duration
          : songDurationSeconds(currentSong());
        var nextTime = effectiveDur > 0 ? ratio * effectiveDur : 0;
        if (isFinite(audio.duration) && audio.duration > 0) {
          audio.currentTime = nextTime;
        }
        var wasScrub = music.scrubbingInput;
        music.scrubbingInput = target;
        syncProgress(nextTime, effectiveDur);
        music.scrubbingInput = wasScrub;
        return;
      }

      if (target.matches('[data-music-volume]')) {
        var volume = clamp(parseFloat(target.value) / 100, 0, 1);
        if (isNaN(volume)) return;
        music.volume = volume;
        ensureAudio().volume = volume;
        writeStore('lume-music-volume', String(volume));
        syncVolumeUI();
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        if ($('[data-music-capsule].is-open')) toggleCapsule(false);
        return;
      }
      var target = event.target;
      if (!target || !target.closest) return;
      var tab = target.closest('[data-music-tab]');
      if (!tab) return;
      var tablist = tab.closest('[data-music-tabs]');
      if (!tablist) return;
      var tabs = $$('[data-music-tab]', tablist);
      if (tabs.length < 2) return;
      var idx = tabs.indexOf(tab);
      if (idx === -1) return;
      var nextIdx = -1;
      if (event.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
      else if (event.key === 'Home') nextIdx = 0;
      else if (event.key === 'End') nextIdx = tabs.length - 1;
      if (nextIdx === -1) return;
      event.preventDefault();
      var nextTab = tabs[nextIdx];
      setMusicTab(nextTab.getAttribute('data-music-tab'), true);
      nextTab.focus();
    });

    document.addEventListener('visibilitychange', updateLyricLoop);
    window.addEventListener('resize', function () {
      if (window.innerWidth > 720) hydrateDeferredListCovers(document);
    }, { passive: true });

    var cap = $('[data-music-capsule]');
    var capPanel = cap ? $('[data-music-panel]', cap) : null;
    var F = fluid();
    if (cap && capPanel && F) {
      var capTracker = F.createVelocityTracker(100);
      var capDrag = null;
      var capY = 0;

      var renderCapY = function (y) {
        capY = y;
        var h = Math.max(180, capPanel.offsetHeight || 220);
        var progress = clamp(Math.max(0, y) / (h * 0.68), 0, 1);
        var scale = 1 - progress * 0.08;
        var opacity = clamp(1 - progress * 1.15, 0, 1);
        capPanel.style.transform = 'translate3d(0, ' + y.toFixed(1) + 'px, 0) scale(' + scale.toFixed(4) + ')';
        capPanel.style.opacity = opacity.toFixed(3);
      };

      capsuleSpring = F.createSpring({
        value: 0,
        damping: 0.82,
        response: 0.3,
        precision: 0.3,
        onUpdate: renderCapY,
        onRest: function () {
          if (capsuleDismissing) {
            capsuleDismissing = false;
            capY = 0;
            commitCapsuleClosed(cap, capPanel);
          } else {
            clearCapsuleDragStyles(capPanel);
            capY = 0;
          }
        }
      });

      capPanel.addEventListener('pointerdown', function (event) {
        if (reducedMotion() || event.button !== 0 || !cap.classList.contains('is-open')) return;
        if (event.target.closest && event.target.closest('input, select, textarea, button, a')) return;
        capDrag = {
          id: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          baseY: capY,
          committed: false,
          aborted: false
        };
        capTracker.reset();
        capTracker.push(event.clientX, event.clientY, window.performance ? performance.now() : Date.now());
      });

      capPanel.addEventListener('pointermove', function (event) {
        if (!capDrag || capDrag.aborted || event.pointerId !== capDrag.id) return;
        var dx = event.clientX - capDrag.startX;
        var dy = event.clientY - capDrag.startY;
        if (!capDrag.committed) {
          if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
            capDrag.aborted = true;
            return;
          }
          if (Math.abs(dy) >= 10 && Math.abs(dy) >= Math.abs(dx)) {
            capDrag.committed = true;
            capsuleDismissing = false;
            capsuleSpring.stop();
            capPanel.classList.add('is-dragging');
            try {
              capPanel.setPointerCapture(event.pointerId);
            } catch (error) {
              /* ignore */
            }
          } else {
            return;
          }
        }
        capTracker.push(event.clientX, event.clientY, window.performance ? performance.now() : Date.now());
        var panelH = Math.max(180, capPanel.offsetHeight || 220);
        var raw = capDrag.baseY + dy;
        var nextY = raw < 0 ? F.rubberband(raw, panelH, 0.25) : raw;
        capsuleSpring.jump(nextY, false);
      });

      var endCapDrag = function (event) {
        if (!capDrag) return;
        if (event && event.pointerId !== undefined && event.pointerId !== capDrag.id) return;
        var committed = capDrag.committed;
        dragEnd();

        function dragEnd() {
          capDrag = null;
          if (!committed) return;

          var v = capTracker.get();
          var curX = capsuleSpring.getValue();
          var panelH = Math.max(180, capPanel.offsetHeight || 220);
          var projected = curX + F.project(v.vy, 0.99);
          if (projected > panelH * 0.34) {
            F.haptic('snap');
            capsuleDismissing = true;
            capsuleSpring.setTarget(Math.max(panelH * 0.72, curX + 72), {
              damping: 1.0,
              response: 0.2,
              velocity: Math.max(v.vy, 220)
            });
          } else {
            capsuleDismissing = false;
            capsuleSpring.setTarget(0, { damping: 0.82, response: 0.3, velocity: v.vy });
          }
        }
      };

      capPanel.addEventListener('pointerup', endCapDrag);
      capPanel.addEventListener('pointercancel', endCapDrag);
    }
  }

  window.LumeMusic = {
    boot: bootMusic,
    init: function () {
      initMusicPage();
      initMusicListToggle();
    }
  };
})();
