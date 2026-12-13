/* WeatherStar Channels: one launcher, two channels, one never-interrupted music player. */
(function () {
  'use strict';
  var qs = new URLSearchParams(location.search);

  // ---- Channel definitions -------------------------------------------------
  var FL = 'ws-fl/index.html?kiosk=true&viewMode=wide-enhanced&units=us&mediaPlaying=false&scanLines=false';
  var BA = 'ws-ba/index.html?settings-kiosk-checkbox=true&settings-wide-checkbox=true' +
           '&settings-hideWebamp-checkbox=true&settings-scanLines-checkbox=false';
  // 2026-12-11es: Spanish Buenos Aires edition (weatherstar-ba-es container, proxied at /ws-es/)
  var BAES = 'ws-es/index.html?settings-kiosk-checkbox=true&settings-wide-checkbox=true' +
           '&settings-hideWebamp-checkbox=true&settings-scanLines-checkbox=false';
  var CHANNELS = {
    tampa: {
      base: FL,
      fixedDwell: Number(qs.get('dwell')) || 0,   // optional: force N seconds per city
      dwell: 300,                                 // safety cap; normally we switch after one full loop (~2.5 min)
      loopSwitch: true,
      cities: [
        { name: 'Palm Harbor',     q: 'Palm Harbor, FL, USA',     lat: 28.0781, lon: -82.7637 },
        { name: 'Clearwater',      q: 'Clearwater, FL, USA',      lat: 27.9659, lon: -82.8001 },
        { name: 'Oldsmar',         q: 'Oldsmar, FL, USA',         lat: 28.0342, lon: -82.6651 },
        { name: 'Tampa',           q: 'Tampa, FL, USA',           lat: 27.9506, lon: -82.4572 },
        { name: 'St. Petersburg',  q: 'St. Petersburg, FL, USA',  lat: 27.7676, lon: -82.6403 }
      ]
    },
    ba: {
      base: BA,
      dwell: 3 * 3600,                              // single city: just a gentle refresh every 3 h
      cities: [{ name: 'Buenos Aires', q: 'Buenos Aires, ARG', lat: -34.6131, lon: -58.3772 }]
    },
    baes: {
      base: BAES,
      dwell: 3 * 3600,
      cities: [{ name: 'Buenos Aires', q: 'Buenos Aires, ARG', lat: -34.6131, lon: -58.3772 }]
    }
  };
  var SETTLE_MS = Number(qs.get('settle')) || 6000;  // let the hidden frame finish its loading screen
  var REVEAL_FALLBACK_MS = Number(qs.get('reveal')) || 4500;  // 2026-12-08bk: reveal the incoming frame anyway if its load event never fires
  var CAPTIONS = qs.get('caption') !== '0';

  // ---- Elements ------------------------------------------------------------
  var $ = function (id) { return document.getElementById(id); };
  var menu = $('menu'), channel = $('channel'), audio = $('music');
  var slots = [$('slotA'), $('slotB')], active = 0;
  var startBox = $('start'), startBtn = $('startBtn'), caption = $('caption'), npMenu = $('np-menu');
  var npBar = $('npbar'), skipBackBtn = $('skip-back'), skipNextBtn = $('skip-next');

  // Test hooks (read by the headless check; harmless otherwise)
  var stats = window.wsStats = { tracksStarted: 0, citySwitches: 0, audioElement: audio,
    cityLog: [], trackLog: [], playlistSize: 0 };

  // ---- Music: shared playlist, shuffled, loops forever ----------------------
  var playlist = [], wantMusic = false;
  // 2026-12-10shuffle: playback state. curName = track now loaded; hist = tracks played this session
  // (hpos = position of the current one); queue/qi = the shuffled order still to be drawn.
  var curName = null, hist = [], hpos = -1, queue = [], qi = 0;
  var primed = false;        // audio.src points at a real playlist track, loaded ahead of time
  var gestureUnlocked = false; // play() on this <audio> has succeeded inside a user gesture
  // 2026-12-10shuffle: randomness from crypto.getRandomValues (OS CSPRNG, fed by the device's hardware
  // entropy), made unbiased with rejection sampling; Math.random only if the browser has no Web Crypto.
  var WC = window.crypto || window.msCrypto, RB = (WC && WC.getRandomValues && window.Uint32Array) ? new Uint32Array(1) : null;
  function rnd(n) {            // uniform integer in [0, n)
    if (n <= 1) return 0;
    if (RB) {
      var lim = 4294967296 - (4294967296 % n);
      do { WC.getRandomValues(RB); } while (RB[0] >= lim);
      return RB[0] % n;
    }
    return Math.floor(Math.random() * n);
  }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }  // Fisher-Yates
  // The title that played FIRST in the previous session is remembered (localStorage + cookie) so the new
  // session never opens with it again. channels.js clears localStorage on every city load, so that one key
  // is preserved there (see loadCity); the cookie is a second copy.
  var LF_KEY = 'ws.lastFirst';
  function getLastFirst() {
    var v = null;
    try { v = localStorage.getItem(LF_KEY); } catch (e) {}
    if (!v) { var m = /(?:^|;\s*)wslf=([^;]*)/.exec(document.cookie || ''); if (m) { try { v = decodeURIComponent(m[1]); } catch (e) {} } }
    return v || null;
  }
  function setLastFirst(v) {
    try { localStorage.setItem(LF_KEY, v); } catch (e) {}
    try { document.cookie = 'wslf=' + encodeURIComponent(v) + '; max-age=31536000; path=/; SameSite=Lax'; } catch (e) {}
  }
  // Clean display title from a file name: no folder, extension, leading track number or [youtube-id].
  function nice(n) {
    var t; try { t = decodeURIComponent(n); } catch (e) { t = n; }
    t = t.replace(/^.*\//, '').replace(/\.(mp3|flac|m4a|ogg|opus|wav)$/i, '')
         .replace(/\s*\[[A-Za-z0-9_-]{11}\]\s*$/, '')
         .replace(/^\s*\d{1,3}\s*[.)-]?\s+/, '')
         .replace(/_/g, "'").replace(/\s+/g, ' ').trim();
    return t;
  }
  // Song title from the file's ID3 title tag (first 128 KB via a Range request), cached per file.
  var id3Titles = {};
  function id3Title(buf) {
    var b = new Uint8Array(buf);
    if (b.length < 10 || b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return '';
    var ver = b[3], pos = 10, end = Math.min(b.length, 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]));
    function ss(o) { return (b[o] << 21) | (b[o + 1] << 14) | (b[o + 2] << 7) | b[o + 3]; }
    if (ver >= 3 && (b[5] & 0x40)) { pos += 4 + (ver === 4 ? ss(10) - 4 : ((b[10] << 24) | (b[11] << 16) | (b[12] << 8) | b[13])); }
    var idLen = ver === 2 ? 3 : 4, hdr = ver === 2 ? 6 : 10;
    while (pos + hdr <= end) {
      var id = String.fromCharCode.apply(null, b.subarray(pos, pos + idLen));
      if (!/^[A-Z0-9]+$/.test(id)) break;
      var size = ver === 2 ? ((b[pos + 3] << 16) | (b[pos + 4] << 8) | b[pos + 5]) : ver === 4 ? ss(pos + 4) : ((b[pos + 4] << 24) | (b[pos + 5] << 16) | (b[pos + 6] << 8) | b[pos + 7]);
      var start = pos + hdr; if (size < 0 || start + size > b.length) break;
      if (id === 'TIT2' || id === 'TT2') {
        var enc = b[start], d = b.subarray(start + 1, start + size), label = enc === 1 ? 'utf-16' : enc === 2 ? 'utf-16be' : enc === 3 ? 'utf-8' : 'iso-8859-1';
        var txt = ''; try { txt = new TextDecoder(label).decode(d); } catch (e) {}
        txt = txt.replace(/\u0000+$/, '').replace(/\u0000.*$/, '').replace(/^\uFEFF/, '').trim();
        // "Album Part 2:  Song by Artist" -> "Song"  (only when both a "label:" prefix and a trailing " by Artist" are present)
        var m = /^[^:]{3,}:\s+(.+?)\s+by\s+[^:]+$/i.exec(txt); if (m) txt = m[1].trim();
        return txt;
      }
      pos = start + size;
    }
    return '';
  }
  function trackUrl(name) { return 'music/' + encodeURIComponent(name); }
  function uniqueCount(a) { var o = {}, n = 0; a.forEach(function (x) { if (!o[x]) { o[x] = 1; n++; } }); return n; }
  // Fresh Fisher-Yates order of the whole playlist. The first entry is re-rolled while it equals `avoid`
  // (the previous session's first song at session start; the song just played at a reshuffle).
  function refill(avoid) {
    queue = shuffle(playlist.slice()); qi = 0;
    if (avoid && queue.length > 1 && uniqueCount(queue) > 1) {
      while (queue[0] === avoid) { var j = rnd(queue.length), t = queue[0]; queue[0] = queue[j]; queue[j] = t; }
    }
  }
  function draw() {
    if (qi >= queue.length) refill(curName);
    // holiday mix repeats titles: never play the same title twice in a row
    if (queue[qi] === curName && uniqueCount(queue.slice(qi)) > 1) {
      var j = qi + 1 + rnd(queue.length - qi - 1);
      while (queue[j] === curName) j = qi + 1 + rnd(queue.length - qi - 1);
      var t = queue[qi]; queue[qi] = queue[j]; queue[j] = t;
    }
    return queue[qi++];
  }
  function setCurrent(name) { curName = name; stats.current = name; }
  // Forward: replay along the history first (after skipping back), then draw new shuffled tracks.
  function pickNext() {
    if (hpos < hist.length - 1) { hpos++; setCurrent(hist[hpos]); return; }
    var first = !hist.length;
    if (first) {
      var lf = getLastFirst(); refill(lf);                 // random start; never the previous session's opener
      stats.lastFirstBefore = lf;
    }
    var name = draw();
    hist.push(name); hpos = hist.length - 1;
    if (hist.length > 300) { hist.shift(); hpos--; }
    setCurrent(name);
    if (first) { setLastFirst(name); stats.firstTrack = name; }
  }
  // Back: previous song in the history; at the very start, restart the current one.
  function pickPrev() {
    if (hpos > 0) { hpos--; setCurrent(hist[hpos]); return true; }
    return false;
  }
  // Load the first track into the element without playing it, so a later gesture can call play()
  // synchronously (iPhone Safari only allows play() in the same turn as the tap).
  function prime() {
    if (primed || !playlist.length) return;
    pickNext();
    audio.preload = 'auto';
    audio.src = trackUrl(curName);
    primed = true;
  }
  var playlistReady = fetch('music/', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (list) {
    playlist = list.filter(function (f) { return f.type === 'file' && /\.mp3$/i.test(f.name); })
      .map(function (f) { return f.name; });
    stats.playlistSize = playlist.length;
    prime();
    // The gesture came before the playlist arrived: if that gesture unlocked the element, play now.
    if (wantMusic && gestureUnlocked && audio.paused) startMusic();
  }).catch(function (e) { console.warn('playlist failed', e); });

  function showNowPlaying() {
    stats.tracksStarted++; stats.trackLog.push(curName);
    var cur = curName;
    if (npBar) npBar.hidden = false;   // skip buttons appear once a song is playing
    npMenu.textContent = 'Now playing: ' + (id3Titles[cur] || nice(cur));
    if (id3Titles[cur] === undefined && window.fetch && window.TextDecoder) {
      id3Titles[cur] = '';
      fetch('music/' + encodeURIComponent(cur), { headers: { Range: 'bytes=0-131071' }, cache: 'force-cache' })
        .then(function (r) { return r.status === 206 ? r.arrayBuffer() : null; })
        .then(function (buf) {
          if (!buf) { delete id3Titles[cur]; return; }   // request failed/not ranged: try again next time
          var t = id3Title(buf);
          if (t) { id3Titles[cur] = t; if (curName === cur) npMenu.textContent = 'Now playing: ' + t; }
        }).catch(function () { delete id3Titles[cur]; });
    }
  }
  function nextTrack() {
    if (!playlist.length) return;
    pickNext();
    audio.src = trackUrl(curName);
    primed = true;
    showNowPlaying();
    return audio.play();
  }
  // Skip buttons on the menu (dir +1 = next, -1 = previous). Runs inside the OK / click gesture.
  function skip(dir) {
    if (!playlist.length) return;
    wantMusic = true;
    if (!primed) prime();
    var restart = false;
    if (dir > 0) pickNext(); else restart = !pickPrev();
    if (restart) { try { audio.currentTime = 0; } catch (e) {} }
    else { audio.src = trackUrl(curName); audio.preload = 'auto'; }
    primed = true;
    showNowPlaying();
    var p = audio.play();
    if (p && p.then) p.then(function () { gestureUnlocked = true; updateStartBox(); }, function (e) { stats.playBlocked = String(e && e.name || e); updateStartBox(); });
    stats.skips = (stats.skips || 0) + 1;
  }
  audio.addEventListener('ended', nextTrack);
  audio.addEventListener('error', function () { if (primed) setTimeout(nextTrack, 1000); });
  audio.addEventListener('playing', updateStartBox);
  audio.addEventListener('pause', updateStartBox);
  audio.volume = Math.min(1, Math.max(0, Number(qs.get('volume') || 0.8)));

  // The fallback overlay is shown only while a channel is open and the music is not playing.
  function updateStartBox() {
    var blocked = channel.classList.contains('active') && audio.paused;
    startBox.hidden = !blocked;
    if (blocked && document.activeElement !== startBtn) { try { startBtn.focus(); } catch (e) {} }
  }

  // Start (or resume) music. Call it synchronously from a user gesture (click, tap, remote key).
  function startMusic() {
    wantMusic = true;
    prime();
    if (!primed) { updateStartBox(); return Promise.resolve(); }   // playlist not loaded yet: see playlistReady
    if (stats.tracksStarted === 0) showNowPlaying();
    var p = audio.paused ? audio.play() : Promise.resolve();
    return Promise.resolve(p).then(function () { gestureUnlocked = true; updateStartBox(); },
      function (e) {
        stats.playBlocked = String(e && e.name || e);
        if (gestureUnlocked) {   // unlocked earlier by a gesture: retry is allowed
          return audio.play().then(updateStartBox, updateStartBox);
        }
        updateStartBox();
      });
  }

  // ---- Keep WeatherStar's own music silent: the parent page owns the soundtrack --
  function silenceFrame(f) {
    try {
      var w = f.contentWindow, d = f.contentDocument; if (!w || !d) return;
      var M = w.HTMLMediaElement && w.HTMLMediaElement.prototype;
      if (M && !M.__wsPatched) {
        var orig = M.play; M.__wsPatched = true;
        M.play = function () { this.muted = true; this.volume = 0; try { this.pause(); } catch (e) {} return Promise.resolve(); };
        M.__origPlay = orig;
      }
      Array.prototype.forEach.call(d.querySelectorAll('audio, video'), function (m) {
        m.muted = true; if (!m.paused) m.pause();
      });
      // ws4kp-international's Webamp keeps its own AudioContext
      if (w.webamp && typeof w.webamp.pause === 'function') w.webamp.pause();
    } catch (e) {}
  }
  setInterval(function () { slots.forEach(silenceFrame); }, 2000);

  // ---- Channel playback ------------------------------------------------------
  var current = null, cityIdx = 0, timer = null;
  // Navigate a frame WITHOUT adding browser-history entries, so the TV's Back key returns to the menu.
  function setFrame(f, url) {
    try { f.contentWindow.location.replace(url); } catch (e) { f.src = url; }
  }
  function cityUrl(ch, c) {
    return ch.base + '&latLonQuery=' + encodeURIComponent(c.q) +
      '&latLon=' + encodeURIComponent(JSON.stringify({ lat: c.lat, lon: c.lon }));
  }
  function showCaption(text) {
    if (!CAPTIONS) return;
    caption.textContent = text; caption.classList.add('show');
    clearTimeout(showCaption.t); showCaption.t = setTimeout(function () { caption.classList.remove('show'); }, 5000);
  }
  function loadCity(i, immediate) {
    var ch = CHANNELS[current]; if (!ch) return;
    cityIdx = (i + ch.cities.length) % ch.cities.length;
    var c = ch.cities[cityIdx], incoming = slots[1 - active], outgoing = slots[active];
    var token = loadCity.token = (loadCity.token || 0) + 1;
    // 2026-12-08bk: the slot used to be revealed only by the frame's load event, which waits for every
    // subresource (Buenos Aires pulls Leaflet/Webamp from the internet). If that stalled, the slot stayed
    // invisible over the black background. Now: ignore about:blank load events, reveal early once the
    // frame's document is parsed (readyState poll), and fall back to revealing after REVEAL_FALLBACK_MS.
    clearTimeout(loadCity.fallbackT); clearInterval(loadCity.pollT);
    var scheduled = false;
    function frameIsBlank(f) {
      try { var u = f.contentWindow.location.href; return !u || u.indexOf('about:blank') === 0; } catch (e) { return false; }
    }
    function reveal(delay) {
      if (scheduled || token !== loadCity.token) return;
      scheduled = true;
      clearTimeout(loadCity.fallbackT); clearInterval(loadCity.pollT);
      silenceFrame(incoming);
      try { incoming.contentWindow.addEventListener('keydown', onKey, true); } catch (e) {}
      try { window.focus(); } catch (e) {}
      setTimeout(function () {
        if (token !== loadCity.token) return;
        incoming.classList.add('on'); outgoing.classList.remove('on');
        active = 1 - active;
        stats.citySwitches++; stats.cityLog.push(c.name + ' @ ' + new Date().toISOString());
        if (ch.cities.length > 1) showCaption(c.name);
        setTimeout(function () { if (token === loadCity.token) setFrame(outgoing, 'about:blank'); }, 1500);
      }, delay);
    }
    var settle = immediate ? 1500 : SETTLE_MS;
    incoming.onload = function () {
      if (frameIsBlank(incoming)) return;   // late load event from the about:blank reset in openChannel/showMenu
      reveal(settle);
    };
    loadCity.pollT = setInterval(function () {
      if (token !== loadCity.token) { clearInterval(loadCity.pollT); return; }
      if (frameIsBlank(incoming)) return;
      var rs = ''; try { rs = incoming.contentDocument.readyState; } catch (e) { return; }
      if (rs === 'interactive' || rs === 'complete') reveal(settle);
    }, 250);
    loadCity.fallbackT = setTimeout(function () {
      if (token !== loadCity.token || scheduled) return;
      if (frameIsBlank(incoming)) return;
      reveal(0);
    }, REVEAL_FALLBACK_MS);
    // Both WeatherStar builds share this origin's localStorage; start each load clean so the
    // US build's saved stations/units never leak into Buenos Aires (and vice versa).
    // (2026-12-10shuffle: keep the "last first song" key, it must survive this)
    try { var keepLF = localStorage.getItem(LF_KEY); localStorage.clear(); if (keepLF) localStorage.setItem(LF_KEY, keepLF); } catch (e) {}
    setFrame(incoming, cityUrl(ch, c));
    loop.seen = {}; loop.first = null; loop.prev = null; loop.since = Date.now();
    clearTimeout(timer);
    timer = setTimeout(function () { loadCity(cityIdx + 1); }, (ch.fixedDwell || ch.dwell) * 1000);
  }

  // One full loop per city: watch which WeatherStar display is showing in the visible frame
  // and move on when it wraps back to the first one.
  var loop = { seen: {}, first: null, prev: null, since: 0 };
  setInterval(function () {
    var ch = CHANNELS[current];
    if (!ch || !ch.loopSwitch || ch.fixedDwell || ch.cities.length < 2) return;
    if (Date.now() - loop.since < 20000) return;
    var d; try { d = slots[active].contentDocument; } catch (e) { return; }
    if (!d) return;
    var vis = Array.prototype.filter.call(d.querySelectorAll('.weather-display'), function (e) {
      return e.id !== 'progress-html' && e.offsetHeight > 0 && d.defaultView.getComputedStyle(e).display !== 'none';
    });
    if (!vis.length) return;
    var id = vis[0].id;
    if (id === loop.prev) return;
    if (!loop.first) loop.first = id;
    else if (id === loop.first && Object.keys(loop.seen).length >= 3) { stats.loops = (stats.loops || 0) + 1; loadCity(cityIdx + 1); return; }
    loop.seen[id] = 1; loop.prev = id;
  }, 1000);
  function openChannel(name) {
    if (!CHANNELS[name]) { return showMenu(); }
    if (current === name && channel.classList.contains('active')) return;
    current = name; menu.classList.remove('active'); channel.classList.add('active');
    slots.forEach(function (s) { s.classList.remove('on'); setFrame(s, 'about:blank'); });
    loadCity(0, true);
    if (!wantMusic) startMusic(); // direct link: try autoplay, else show the "press OK" overlay
    updateStartBox();             // play() may have been rejected before the channel became active
    if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(function () {});
  }
  function showMenu() {
    clearTimeout(timer); loadCity.token = (loadCity.token || 0) + 1; current = null;
    slots.forEach(function (s) { s.classList.remove('on'); setFrame(s, 'about:blank'); });
    startBox.hidden = true; channel.classList.remove('active'); menu.classList.add('active');
    (document.querySelector('.pick[data-ch="' + (showMenu.last || 'tampa') + '"]') || document.querySelector('.pick')).focus();
  }
  function route() { var h = location.hash.replace('#', ''); if (h) { showMenu.last = h; openChannel(h); } else showMenu(); }

  function goFullscreen() {
    var el = document.documentElement, f = el.requestFullscreen || el.webkitRequestFullscreen;
    if (f && !document.fullscreenElement && !document.webkitFullscreenElement && qs.get('fs') !== '0') {
      try { var p = f.call(el); if (p && p.catch) p.catch(function () {}); } catch (e) {}
    }
  }

  // ---- Input: mouse, keyboard, TV remotes -----------------------------------
  function menuPicks() { return Array.prototype.slice.call(document.querySelectorAll('.pick')); }
  function choose(b) {
    startMusic(); goFullscreen();          // inside the gesture = allowed to play sound
    if (location.hash === '#' + b.dataset.ch) openChannel(b.dataset.ch);
    else location.hash = b.dataset.ch;
  }
  menuPicks().forEach(function (b) {
    b.addEventListener('click', function () { choose(b); });
    // Mouse users: the highlight follows the pointer, so only one option is highlighted at a time
    b.addEventListener('mouseenter', function () { if (document.activeElement !== b) b.focus({ preventScroll: true }); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('.links .lnk'), function (a) {
    a.addEventListener('mouseenter', function () { if (document.activeElement !== a) a.focus({ preventScroll: true }); });
  });
  startBtn.addEventListener('click', function () { startMusic(); goFullscreen(); });
  [[skipBackBtn, -1], [skipNextBtn, 1]].forEach(function (p) {
    p[0].addEventListener('click', function () { skip(p[1]); });
    p[0].addEventListener('mouseenter', function () { if (document.activeElement !== p[0]) p[0].focus({ preventScroll: true }); });
  });

  // Follow a menu link. Mempool has target="_blank" (new tab); window.open can be blocked on TV
  // browsers, so fall back to navigating in the same window. Added 2026-12-08mp.
  function openLink(a) {
    if (a.target === '_blank') {
      var w = null;
      // no 'noopener' feature here: with it window.open() always returns null, so we couldn't tell
      try { w = window.open(a.href, '_blank'); } catch (e) {}
      if (w) { try { w.opener = null; } catch (e) {} return; }
    }
    location.href = a.href;
  }
  var BACK = [27, 8, 461, 10009, 4]; // Esc, Backspace, LG webOS Back, Tizen Back, Android Back
  var OK = [13, 23];                  // Enter, Android / Fire TV DPAD_CENTER
  function keyCodeOf(e) {
    var k = e.keyCode || e.which;
    if (!k && (e.key === 'Enter' || e.key === 'Select')) k = 13;
    return k;
  }
  function onKey(e) {
    var k = keyCodeOf(e);
    var inMenu = menu.classList.contains('active');
    if (inMenu) {
      // D-pad order: region 1 -> region 2 -> Status / Recipes links (LEFT/RIGHT between the links)
      var picks = menuPicks();
      var links = Array.prototype.slice.call(document.querySelectorAll('.links .lnk'));
      var i = picks.indexOf(document.activeElement);
      // 2026-12-10shuffle: skip row (prev / next song) sits under the Status / Recipes links
      var skips = (npBar && !npBar.hidden) ? [skipBackBtn, skipNextBtn] : [];
      var si = skips.indexOf(document.activeElement);
      if (si >= 0) {
        var kd = (k === 40), ku = (k === 38), kr = (k === 39), kl = (k === 37);
        if (kr) skips[1].focus(); else if (kl) skips[0].focus();
        else if (kd) picks[0].focus();
        else if (ku) (links[0] || picks[picks.length - 1]).focus();
        else if (OK.indexOf(k) >= 0) { e.preventDefault(); skip(si === 0 ? -1 : 1); return; }
        if (kd || ku || kr || kl) e.preventDefault();
        if (BACK.indexOf(k) >= 0 && window.PalmSystem) { e.preventDefault(); window.close(); }
        return;
      }
      var li = links.indexOf(document.activeElement);
      var down = (k === 40), up = (k === 38), right = (k === 39), left = (k === 37);
      if (li >= 0) {
        if (down) (skips[1] || picks[0]).focus();
        else if (up) picks[picks.length - 1].focus();
        else if (right || left) links[(li + (right ? 1 : links.length - 1)) % links.length].focus();
        else if (OK.indexOf(k) >= 0) { e.preventDefault(); openLink(links[li]); return; }
        if (down || up || right || left) e.preventDefault();
      } else {
        if (i < 0) i = 0;
        if (down && i === picks.length - 1 && links.length) links[0].focus();
        else if (up && i === 0 && links.length) links[0].focus();
        else if (down || right) picks[(i + 1) % picks.length].focus();
        else if (up || left) picks[(i - 1 + picks.length) % picks.length].focus();
        else if (OK.indexOf(k) >= 0) {
          e.preventDefault();                  // we select ourselves; avoids a second native click
          choose(picks[i]);                    // OK / Enter picks the highlighted region and starts music
          return;
        }
        if (down || up || right || left) e.preventDefault();
      }
      if (BACK.indexOf(k) >= 0 && window.PalmSystem) { e.preventDefault(); window.close(); } // exit the LG app
      return;
    }
    // In a channel: any key counts as the gesture that unlocks audio (Fire TV remote included)
    if (audio.paused) startMusic();
    if (BACK.indexOf(k) >= 0) { e.preventDefault(); location.hash = ''; }
    else if (k === 39) { loadCity(cityIdx + 1, true); }   // ► next city
    else if (k === 37) { loadCity(cityIdx - 1, true); }   // ◄ previous city
    else if (OK.indexOf(k) >= 0 && !startBox.hidden) { e.preventDefault(); startMusic(); goFullscreen(); }
  }
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', route);
  route();

  // ---- Status / Recipes links: pick Tailscale or LAN URLs from the host the page was opened on ----
  // Tailscale (https://<TAILSCALE_HOSTNAME>/weatherstar/) -> Tailscale URLs (the HTML fallback).
  // LAN / anything else (e.g. Fully Kiosk on the TV at http://<PI_LAN_IP>:8095) -> same host, recipes :8081, status :8082.
  (function () {
    var onTailnet = /\.ts\.net$/i.test(location.hostname);
    // 2026-12-12firestick: mDNS .local names only on hosts that opened us via .local; by IP / any other host use host:port (Fire Stick / Silk can't resolve .local)
    var onLocalHost = /\.local$/i.test(location.hostname);
    function lan(name, port) { return onLocalHost ? 'http://' + name + '.local/' : 'http://' + location.hostname + ':' + port + '/'; }
    // LAN (2026-12-11vanity): vanity .local names, each served on port 80 by nginx on the Pi.
    var statusUrl = onTailnet ? 'https://<TAILSCALE_HOSTNAME>/status'
                              : lan('status', 8082);
    var recipesUrl = onTailnet ? 'https://<TAILSCALE_HOSTNAME>/'
                               : lan('recipes', 8081);
    // Mempool (local mempool.space web UI, compose port 8080:8080). Added 2026-12-08mp. Opens in a new tab.
    // No Tailscale serve path for it, so over Tailscale use the same host on port 8080.
    var mempoolUrl = onTailnet ? 'http://<TAILSCALE_HOSTNAME>:8080/'
                               : lan('mempool', 8080);
    var s = document.querySelector('.lnk-status'), r = document.querySelector('.lnk-recipes');
    var m = document.querySelector('.lnk-mempool');
    if (s) s.href = statusUrl;
    if (r) r.href = recipesUrl;
    if (m) m.href = mempoolUrl;
    // Broadcast (2026-12-11broadcast): the YouTube-edition stream's browser HLS player page (/ on :8098,
    // NOT /stream.m3u8). Same window; BACK returns to this chooser.
    // On a vanity .local name -> http://broadcast.local/ (nginx port 80 -> 127.0.0.1:8098).
    // Over Tailscale (*.ts.net) or by IP -> same host on port 8098.
    var onLocal = /\.local$/i.test(location.hostname);
    var broadcastUrl = onLocal ? 'http://broadcast.local/'
                               : 'http://' + location.hostname + ':8098/';
    var b = document.querySelector('.lnk-broadcast');
    if (b) b.href = broadcastUrl;
  })();
})();
