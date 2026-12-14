/*
 * Lume extras
 * Music capsule + music page, friend-link fishing, friend circle feed,
 * random post, cover colour API, site screenshots and click confetti.
 *
 * Everything here is progressive enhancement: the site stays usable when
 * APIs are unreachable or scripting is unavailable.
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

  function text(element, value) {
    if (element) element.textContent = value;
  }

  function rootLabel(name, fallback) {
    var value = root.getAttribute('data-label-' + name);
    return value || fallback;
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

  function formatDate(value) {
    if (!value) return '';
    var date = new Date(value);
    if (isNaN(date.getTime())) return '';
    var month = date.getMonth() + 1;
    var day = date.getDate();
    return date.getFullYear() + '-' + (month < 10 ? '0' : '') + month + '-' + (day < 10 ? '0' : '') + day;
  }

  /* =============================================================
     Music
  ============================================================= */
  var music = {
    audio: null,
    bound: false,
    list: [],
    index: 0,
    loaded: false,
    loading: false,
    fromCache: false,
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
      loading: 'Loading playlist…',
      error: 'Playlist is unavailable right now.',
      retry: 'Reload',
      capsule: 'Play something',
      subtitle: 'Music',
      tracks: 'tracks',
      lyricsLoading: 'Loading lyrics…',
      lyricsEmpty: 'No lyrics available'
    }
  };

  function musicSource() {
    return $('[data-music-capsule]') || $('[data-music-page]');
  }

  function musicConfig() {
    var element = musicSource();
    if (!element) return null;
    return {
      api: element.getAttribute('data-api') || '',
      fallbackApi: element.getAttribute('data-fallback-api') || '',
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

  function syncCapsuleVisibility() {
    var capsule = $('[data-music-capsule]');
    if (!capsule) return;
    var isMusicPage = !!$('[data-music-page]');
    if (isMusicPage && capsule.classList.contains('is-open')) {
      toggleCapsule(false);
    }
    capsule.classList.toggle('is-studio-page', isMusicPage);
    if (isMusicPage) {
      capsule.setAttribute('aria-hidden', 'true');
    } else {
      capsule.removeAttribute('aria-hidden');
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
          url: item.url || '',
          pic: item.pic || item.cover || '',
          lrc: item.lrc || '',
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

  function loadPlaylist(force) {
    if (music.loading && !force) return music.loadingPromise;
    if (music.loaded && !force && !music.fromCache) return Promise.resolve(music.list);

    if (!music.loaded) {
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
        if (!force && Date.now() - cached.at < 10 * 60 * 1000) {
          return Promise.resolve(music.list);
        }
      }
    }

    var conf = musicConfig();
    if (!conf || !conf.api || !conf.id) {
      music.error = true;
      renderMusicList();
      return Promise.resolve([]);
    }

    var bases = [conf.api];
    if (conf.fallbackApi && conf.fallbackApi !== conf.api) bases.push(conf.fallbackApi);

    music.loading = true;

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

    music.loadingPromise = attempt
      .then(function (list) {
        music.list = list;
        music.loaded = true;
        music.fromCache = false;
        music.error = false;
        music.loading = false;

        var stored = parseInt(readStore('lume-music-index', '0'), 10);
        if (isNaN(stored) || stored < 0 || stored >= music.list.length) stored = 0;
        music.index = stored;
        applyTrackMeta(false);
        savePlaylistCache(music.list);

        renderMusicList();
        return music.list;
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
      img.addEventListener('error', function () {
        img.removeAttribute('src');
        if (wrap) wrap.classList.remove('has-cover');
      });
    }
    if (pic) {
      img.src = pic;
      img.classList.remove('is-empty');
      if (wrap) wrap.classList.add('has-cover');
    } else {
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

    $$('[data-music-cover]').forEach(function (img) {
      syncCoverElement(img, song.pic);
    });
    $$('[data-page-music-cover]').forEach(function (img) {
      syncCoverElement(img, song.pic);
    });
    $$('[data-music-disc]').forEach(function (img) {
      syncCoverElement(img, song.pic);
    });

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
    loadLyricsForSong(song);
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
            prev.trans = entry.trans ? (entry.text + ' · ' + entry.trans) : entry.text;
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
      if (toggle) {
        toggle.setAttribute('aria-expanded', 'true');
        text($('[data-music-list-toggle-label]', toggle), toggle.getAttribute('data-label-collapse') || 'Hide playlist');
      }
    }

    if (nextTab === 'lyrics') {
      clearLyricsBrowseMode($('[data-music-lyrics]', page));
      syncLyrics((music.audio && music.audio.currentTime) || 0, true, true);
      if (justOpened && stage) {
        scheduleStageExpandSync(stage);
      }
    }

    updateLyricLoop();
  }

  function playAudio() {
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

  function syncListCurrent() {
    $$('.music-list__item').forEach(function (item) {
      var active = item.getAttribute('data-index') === String(music.index);
      item.classList.toggle('is-current', active);
      var btn = $('[data-track]', item);
      if (btn) {
        if (active) btn.setAttribute('aria-current', 'true');
        else btn.removeAttribute('aria-current');
      }
    });
  }

  function renderMusicList() {
    var page = $('[data-music-page]');
    if (!page) return;

    var listElement = $('[data-music-list]', page);
    if (!listElement) return;

    listElement.innerHTML = '';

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
        text(count, '—');
      });
      return;
    }

    var fragment = document.createDocumentFragment();

    music.list.forEach(function (song, index) {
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
      var eqSpan = document.createElement('span');
      eqSpan.className = 'music-list__eq';
      eqSpan.setAttribute('aria-hidden', 'true');
      eqSpan.appendChild(document.createElement('i'));
      eqSpan.appendChild(document.createElement('i'));
      eqSpan.appendChild(document.createElement('i'));
      number.appendChild(idxSpan);
      number.appendChild(eqSpan);

      var cover;
      if (song.pic) {
        cover = document.createElement('img');
        cover.className = 'music-list__cover';
        cover.src = song.pic;
        cover.alt = '';
        cover.width = 44;
        cover.height = 44;
        cover.loading = 'lazy';
        cover.decoding = 'async';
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
      fragment.appendChild(item);
    });

    listElement.appendChild(fragment);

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
    if (panel) panel.setAttribute('aria-hidden', open ? 'false' : 'true');
    var toggle = $('[data-music-toggle]', capsule);
    if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open && !music.loaded && !music.loading) loadPlaylist();
  }

  function commitCapsuleClosed(capsule, panel) {
    if (!capsule || !panel) return;
    /* Freeze transitions before hiding so removing inline styles never ghosts or bounces back. */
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

  function bootMusic() {
    readMusicLabels();
    if (!musicSource()) return;

    var audio = ensureAudio();
    syncPlaying(!audio.paused);
    syncVolumeUI();
    syncCapsuleVisibility();

    if (!$('[data-music-page]')) {
      var cached = readPlaylistCache();
      if (cached) {
        loadPlaylist();
      } else {
        var deferLoad = function () {
          if (!music.loaded && !music.loading) loadPlaylist();
        };
        if (typeof window.requestIdleCallback === 'function') {
          window.requestIdleCallback(deferLoad, { timeout: 3500 });
        } else {
          window.setTimeout(deferLoad, 1500);
        }
      }
    }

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
        capDrag = null;
        if (!committed) return;

        /* Keep .is-dragging active throughout the spring flight so CSS transition does not fight rAF frames. */
        var v = capTracker.get();
        var panelH = Math.max(180, capPanel.offsetHeight || 220);
        var curY = capsuleSpring.getValue();
        var projected = curY + F.project(v.vy, 0.99);
        if (projected > panelH * 0.34) {
          F.haptic('snap');
          capsuleDismissing = true;
          capsuleSpring.setTarget(Math.max(panelH * 0.72, curY + 72), {
            damping: 1.0,
            response: 0.2,
            velocity: Math.max(v.vy, 220)
          });
        } else {
          capsuleDismissing = false;
          capsuleSpring.setTarget(0, { damping: 0.82, response: 0.3, velocity: v.vy });
        }
      };

      capPanel.addEventListener('pointerup', endCapDrag);
      capPanel.addEventListener('pointercancel', endCapDrag);
    }
  }

  /* =============================================================
     Cover colour API
  ============================================================= */
  var colorCache = {};

  function applyTone(element, color) {
    if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color)) return;
    element.style.setProperty('--accent', color);
    element.style.setProperty('--page-accent', color);
    element.setAttribute('data-tone', color);

    // 文章主色来自封面，明暗不可控；按亮度算一个可读的文字色，避免按钮文字与底色融在一起。
    var hex = color.slice(1);
    if (hex.length === 3) {
      hex = hex.split('').map(function (char) { return char + char; }).join('');
    }
    var r = parseInt(hex.slice(0, 2), 16);
    var g = parseInt(hex.slice(2, 4), 16);
    var b = parseInt(hex.slice(4, 6), 16);
    var luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    element.style.setProperty('--on-accent', luminance > 0.62 ? '#1b1329' : '#fffdf8');
  }

  function initColorTone() {
    var post = $('[data-color-enabled]');
    if (!post || post.hasAttribute('data-tone-ready')) return;
    if (post.getAttribute('data-color-enabled') === 'false') return;
    post.setAttribute('data-tone-ready', '1');

    var preset = post.getAttribute('data-main-color') || '';
    if (preset) {
      applyTone(post, preset);
      return;
    }

    var api = post.getAttribute('data-color-api') || '';
    var image = post.getAttribute('data-color-img') || '';
    if (!api || !image) return;
    if (post.getAttribute('data-cover-change') === 'false') return;

    if (!/^https?:/i.test(image)) {
      try {
        image = new URL(image, window.location.href).href;
      } catch (error) {
        return;
      }
    }

    if (colorCache[image]) {
      applyTone(post, colorCache[image]);
      return;
    }

    fetch(api + encodeURIComponent(image), { credentials: 'omit' })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (data) {
        var value = data && (data.RGB || data.rgb || data.color);
        if (typeof value !== 'string') return;
        value = value.trim();
        if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) {
          if (/^[0-9a-f]{6}$/i.test(value)) value = '#' + value;
          else return;
        }
        colorCache[image] = value;
        applyTone(post, value);
      })
      .catch(function () {
        /* keep the default accent */
      });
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
     Friend circle + fishing
  ============================================================= */
  var friendCache = { url: '', data: null, promise: null };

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
              link: item.link || item.url || '',
              author: item.author || item.name || item.site || '',
              avatar: item.avatar || '',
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
    var castingLabel = box.getAttribute('data-label-casting') || 'Casting…';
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

          var link = document.createElement('a');
          link.href = article.link;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = article.title || article.link;
          win.appendChild(link);

          if (article.author) {
            var authorEl = document.createElement('span');
            authorEl.className = 'fishing__win-author';
            authorEl.textContent = '· ' + article.author;
            win.appendChild(authorEl);
          }

          updateResult(function () {
            result.innerHTML = '';
            result.appendChild(win);
          });
          celebrate(cast);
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

  function renderFeed(feed, force, isUserRefresh) {
    var listElement = $('[data-friends-list]', feed);
    var status = $('[data-friends-status]', feed);
    if (!listElement) return;

    var seq = (feed._feedSeq = (feed._feedSeq || 0) + 1);
    var pageSize = parseInt(feed.getAttribute('data-page-size'), 10) || 12;
    var loadingLabel = feed.getAttribute('data-label-loading') || 'Loading recent posts…';
    var emptyLabel = feed.getAttribute('data-label-empty') || 'No new posts found right now';
    var existingCards = $$('.feed-post', listElement);
    var hasCards = existingCards.length > 0;
    var shouldAnimateOut = !!(isUserRefresh && hasCards && !reducedMotion());

    window.clearTimeout(feed._minHeightTimer);
    window.clearTimeout(feed._enterTimer);
    if (hasCards) {
      listElement.style.minHeight = Math.round(listElement.getBoundingClientRect().height) + 'px';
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
          listElement.style.minHeight = '';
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
        chosen.forEach(function (article, idx) {
          var link = document.createElement('a');
          link.className = 'feed-post' + (animateEnter ? ' is-entering' : '');
          if (animateEnter) link.style.setProperty('--i', String(idx));
          link.href = article.link;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';

          var title = document.createElement('strong');
          title.textContent = article.title || article.link;
          link.appendChild(title);

          var meta = document.createElement('span');
          meta.className = 'feed-post__meta';

          if (article.avatar) {
            var avatar = document.createElement('img');
            avatar.src = article.avatar;
            avatar.alt = '';
            avatar.loading = 'lazy';
            avatar.width = 18;
            avatar.height = 18;
            meta.appendChild(avatar);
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
          void listElement.offsetHeight;
          feed._enterTimer = window.setTimeout(function () {
            if (feed._feedSeq !== seq) return;
            $$('.feed-post.is-entering', listElement).forEach(function (card) {
              card.classList.remove('is-entering');
            });
          }, 920);
        }
        feed._minHeightTimer = window.setTimeout(function () {
          if (feed._feedSeq === seq) listElement.style.minHeight = '';
        }, 520);
      })
      .catch(function () {
        if (feed._feedSeq !== seq) return;
        listElement.style.minHeight = '';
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
    $$('[data-siteshot]').forEach(function (card) {
      var shot = card.getAttribute('data-siteshot');
      if (!shot) return;
      card.style.setProperty('--shot', 'url("' + shot.replace(/"/g, '%22') + '")');
    });
  }

  /* =============================================================
     Confetti
  ============================================================= */
  var confettiBooted = false;
  var palette = ['#f5822a', '#ffd166', '#ff8fab', '#7ee0c0', '#8ec5ff', '#c9a7ff'];

  function confettiScope() {
    if (root.getAttribute('data-confetti') === 'false') return 'off';
    return root.getAttribute('data-confetti-scope') || 'celebrate';
  }

  function confettiBurst(x, y) {
    for (var i = 0; i < 8; i++) {
      var bit = document.createElement('span');
      bit.className = 'confetti-bit';
      bit.setAttribute('aria-hidden', 'true');
      bit.style.left = x + 'px';
      bit.style.top = y + 'px';
      bit.style.background = palette[i % palette.length];

      var angle = (Math.PI * 2 * i) / 8 + Math.random() * 0.6;
      var distance = 26 + Math.random() * 48;
      bit.style.setProperty('--dx', Math.cos(angle) * distance + 'px');
      bit.style.setProperty('--dy', Math.sin(angle) * distance + 'px');
      bit.style.setProperty('--rot', Math.round(Math.random() * 720 - 360) + 'deg');

      document.body.appendChild(bit);
      window.setTimeout(function (node) {
        return function () {
          if (node.parentNode) node.parentNode.removeChild(node);
        };
      }(bit), 950);
    }
  }

  function celebrate(targetOrX, y) {
    if (reducedMotion() || confettiScope() === 'off') return;
    if (typeof targetOrX === 'number' && typeof y === 'number') {
      confettiBurst(targetOrX, y);
      return;
    }
    if (targetOrX && typeof targetOrX.getBoundingClientRect === 'function') {
      var rect = targetOrX.getBoundingClientRect();
      confettiBurst(rect.left + rect.width / 2, rect.top + rect.height / 2);
    }
  }

  function bootConfetti() {
    if (confettiBooted) return;
    confettiBooted = true;
    if (confettiScope() !== 'all') return;

    document.addEventListener('click', function (event) {
      if (reducedMotion()) return;
      var target = event.target;
      if (!target || !target.closest) return;
      if (target.closest('pre, code, input, textarea, select')) return;
      if (target.closest('[data-reward-modal]')) return;
      if (!target.closest('a, button')) return;
      confettiBurst(event.clientX, event.clientY);
    });
  }

  /* =============================================================
     正文 <details>：给展开 / 收起加高度动画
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
     打赏弹层：支付方式切换 / 收款码展示，仅展示，不发起支付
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
    /* 文章容器带有 reveal 的 transform，挂载到 body 并由原生 <dialog> 管理 Top Layer 与焦点陷阱。 */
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
      celebrate(openBtn);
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
    methods.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-reward-method');
        if (btn.classList.contains('is-active')) return;

        var token = ++panelToken;
        window.clearTimeout(panelTimer);
        var startHeight = panelsWrap && !reducedMotion() ? panelsWrap.getBoundingClientRect().height : 0;

        methods.forEach(function (other) {
          var active = other === btn;
          other.classList.toggle('is-active', active);
          other.setAttribute('aria-selected', active ? 'true' : 'false');
        });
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
      });
    });
  }

  /* =============================================================
     自定义悬浮提示：接管原生 title，统一成站点气泡
  ============================================================= */
  function initTooltips() {
    $$('[title]').forEach(function (element) {
      var tag = element.tagName;
      if (tag === 'IFRAME' || tag === 'ABBR' || tag === 'INPUT' || tag === 'TEXTAREA') return;
      var tip = element.getAttribute('title');
      if (!tip || element.hasAttribute('data-tip')) return;
      element.setAttribute('data-tip', tip);
      element.removeAttribute('title');
      element.classList.add('has-tip');
    });
  }

  /* =============================================================
     自定义右键菜单
  ============================================================= */
  var ctxMenu = null;
  var ctxOpen = false;
  var ctxHideTimer = 0;

  function copyValue(value) {
    return new Promise(function (resolve) {
      function fallback() {
        var area = document.createElement('textarea');
        area.value = value;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.top = '-1000px';
        document.body.appendChild(area);
        area.select();
        var ok = false;
        try {
          ok = document.execCommand('copy');
        } catch (error) {
          ok = false;
        }
        document.body.removeChild(area);
        resolve(ok);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(value).then(function () {
          resolve(true);
        }, fallback);
      } else {
        fallback();
      }
    });
  }

  function closeContextMenu() {
    window.clearTimeout(ctxHideTimer);
    ctxHideTimer = 0;
    if (!ctxMenu || !ctxOpen) return;
    ctxOpen = false;
    ctxMenu.classList.remove('is-open');
    ctxHideTimer = window.setTimeout(function () {
      ctxHideTimer = 0;
      if (!ctxOpen && ctxMenu) ctxMenu.hidden = true;
    }, 210);
  }

  function menuItem(label, icon, hint, run) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'lume-menu__item';
    button.setAttribute('role', 'menuitem');
    button.innerHTML =
      '<span class="lume-menu__icon" aria-hidden="true">' + icon + '</span><span>' + label + '</span>' +
      (hint ? '<span class="lume-menu__hint">' + hint + '</span>' : '');
    button.addEventListener('click', function (event) {
      event.preventDefault();
      run(button);
    });
    return button;
  }

  function openContextMenu(x, y, target) {
    var copiedText = rootLabel('copied', 'Copied');
    if (!ctxMenu) {
      ctxMenu = document.createElement('div');
      ctxMenu.className = 'lume-menu';
      ctxMenu.setAttribute('role', 'menu');
      ctxMenu.setAttribute('aria-label', rootLabel('ctx-label', 'Quick menu'));
      ctxMenu.hidden = true;
      document.body.appendChild(ctxMenu);
    }

    ctxMenu.innerHTML = '';
    var head = document.createElement('div');
    head.className = 'lume-menu__head';
    head.textContent = rootLabel('ctx-head', 'Quick actions');
    ctxMenu.appendChild(head);

    var selection = (window.getSelection ? window.getSelection().toString() : '').trim();
    var link = target.closest ? target.closest('a[href]') : null;
    var image = target.closest ? target.closest('img') : null;
    var items = [];

    if (link) {
      var href = link.href;
      items.push(
        menuItem(rootLabel('ctx-open-tab', 'Open in new tab'), '↗', '', function () {
          window.open(href, '_blank', 'noopener');
        }),
        menuItem(rootLabel('ctx-copy-link', 'Copy link address'), '⧉', '', function (button) {
          copyValue(href).then(function () {
            if (button) button.querySelector('span:nth-child(2)').textContent = copiedText;
          });
        })
      );
    }

    if (selection) {
      items.push(
        menuItem(
          rootLabel('ctx-copy-selection', 'Copy selection'),
          '“”',
          selection.length + ' ' + rootLabel('ctx-chars', 'chars'),
          function (button) {
            copyValue(selection).then(function (ok) {
              if (ok && button) button.querySelector('span:nth-child(2)').textContent = copiedText;
            });
          }
        )
      );
    }

    if (!link && image && image.src) {
      items.push(
        menuItem(rootLabel('ctx-open-image', 'Open image in new tab'), '⊞', '', function () {
          window.open(image.src, '_blank', 'noopener');
        }),
        menuItem(rootLabel('ctx-copy-image', 'Copy image address'), '⧉', '', function (button) {
          copyValue(image.src).then(function () {
            if (button) button.querySelector('span:nth-child(2)').textContent = copiedText;
          });
        })
      );
    }

    items.push(
      menuItem(rootLabel('ctx-copy-page', 'Copy page link'), '⧉', '', function (button) {
        copyValue(window.location.href).then(function () {
          if (button) button.querySelector('span:nth-child(2)').textContent = copiedText;
        });
      }),
      menuItem(rootLabel('to-top', 'Back to top'), '↑', '', function () {
        window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
      })
    );

    var dividerAt = items.length - 2;
    items.forEach(function (item, index) {
      if (dividerAt > 0 && index === dividerAt) {
        var line = document.createElement('div');
        line.className = 'lume-menu__divider';
        ctxMenu.appendChild(line);
      }
      ctxMenu.appendChild(item);
    });

    window.clearTimeout(ctxHideTimer);
    ctxHideTimer = 0;
    ctxMenu.hidden = false;
    ctxMenu.classList.remove('is-open');
    var width = ctxMenu.offsetWidth;
    var height = ctxMenu.offsetHeight;
    var left = clamp(x, 8, window.innerWidth - width - 8);
    var top = clamp(y, 8, window.innerHeight - height - 8);
    var ox = clamp(Math.round(x - left), 0, width);
    var oy = clamp(Math.round(y - top), 0, height);
    ctxMenu.style.left = left + 'px';
    ctxMenu.style.top = top + 'px';
    ctxMenu.style.transformOrigin = ox + 'px ' + oy + 'px';
    ctxOpen = true;
    var first = ctxMenu.querySelector('.lume-menu__item');
    window.requestAnimationFrame(function () {
      if (!ctxOpen) return;
      ctxMenu.classList.add('is-open');
      if (first) {
        try {
          first.focus({ preventScroll: true });
        } catch (error) {
          first.focus();
        }
      }
    });
  }

  function bindContextMenu() {
    if (root.getAttribute('data-context-menu') !== 'true') return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    if (document.documentElement.hasAttribute('data-ctx-menu')) return;
    document.documentElement.setAttribute('data-ctx-menu', '1');

    document.addEventListener('contextmenu', function (event) {
      if (event.shiftKey) return;
      var target = event.target;
      if (!target || !target.closest) return;
      if (target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return;
      event.preventDefault();
      openContextMenu(event.clientX, event.clientY, target);
    });

    document.addEventListener('pointerdown', function (event) {
      if (!ctxOpen) return;
      if (ctxMenu && ctxMenu.contains(event.target)) return;
      closeContextMenu();
    });

    window.addEventListener('scroll', closeContextMenu, { passive: true });
    window.addEventListener('resize', closeContextMenu, { passive: true });
    window.addEventListener('blur', closeContextMenu);
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') closeContextMenu();
    });
  }

  /* =============================================================
     Music list collapse (mobile)
  ============================================================= */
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
      if (open && music.activeTab === 'lyrics') {
        scheduleStageExpandSync(stage);
      }
    });
  }

  /* =============================================================
     Public hooks (called by app.js)
  ============================================================= */
  window.LumeExtras = {
    celebrate: celebrate,

    boot: function () {
      bootMusic();
      bootConfetti();
      bindContextMenu();

      document.addEventListener('click', function (event) {
        var target = event.target;
        if (!target || !target.closest) return;
        if (!target.closest('[data-random-post]')) return;
        event.preventDefault();
        randomPost();
      });
    },

    init: function () {
      closeContextMenu();
      initTooltips();
      initMusicPage();
      initColorTone();
      initFishing();
      initFriendsFeed();
      initSiteshots();
      initDetails();
      initMusicListToggle();
      initReward();
    }
  };
})();
