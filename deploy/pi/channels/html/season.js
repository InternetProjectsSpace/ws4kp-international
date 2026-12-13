/* 2026-12-08xm: holiday-music season filter for the shared channel playlist (both channels).
   2026-12-11hol: annual holiday carve-out. In season = Nov 26 through Dec 31 inclusive (viewing device's
   local date). In season, if music/holiday/ has MP3s, the playlist is ONLY the holiday folder (100% holiday);
   if the holiday folder is empty, the year-round tracks play as a fallback. Out of season: music/holiday/ is
   ignored, and root files whose names look Christmas-y are dropped too.
   Loaded before channels.js. It wraps fetch('music/') so channels.js receives a season-aware list.
   Test/override with URL options: ?date=YYYY-MM-DD pretends today is that date; ?holiday=on | off | only
   (on = treat as in season, i.e. holiday folder only; only = holiday tracks alone; off = year-round only).
   Revert: restore season.js.bak-20261211hol, or delete the <script src="season.js"></script> line from index.html. */
(function () {
  'use strict';
  var qs = new URLSearchParams(location.search);
  var FOLDERS = ['holiday'];
  var KEYWORDS = /christmas|xmas|holiday|noel|no[eë]l|navidad|jingle|sleigh|santa|snow ?man|silent night|o holy|mistletoe|yule|nutcracker|carol|winter wonderland|let it snow|feliz|deck the|rudolph|reindeer|joy to the world|silver bells|little drummer|chestnuts|auld lang|frosty|hark/i;
  function today() {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(qs.get('date') || '');
    var n = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  }
  function inSeason(d) {
    var m = d.getMonth(), day = d.getDate();
    return (m === 10 && day >= 26) || m === 11;                              // Nov 26 .. Dec 31
  }
  var forced = (qs.get('holiday') || '').toLowerCase();
  var on = (forced === 'on' || forced === 'only') ? true : forced === 'off' ? false : inSeason(today());
  var only = forced === 'only';
  var info = window.wsSeason = { simulatedDate: qs.get('date') || null, date: today().toDateString(),
    season: 'Nov 26 - Dec 31', holidayOn: on,
    mode: !on ? 'off' : 'holiday-only', regular: 0, holiday: 0, excluded: [] };

  var realFetch = window.fetch.bind(window);
  function json(body) { return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } }); }
  function isMp3(f) { return f && f.type === 'file' && /\.mp3$/i.test(f.name); }
  function listFolder(name) {
    return realFetch('music/' + name + '/', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : []; })
      .then(function (l) { return Array.isArray(l) ? l.filter(isMp3).map(function (f) { return { name: name + '/' + f.name, type: 'file' }; }) : []; })
      .catch(function () { return []; });
  }
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    var path = url.replace(/^https?:\/\/[^/]+/, '').split('?')[0];
    if (!/(^|\/)music\/$/.test(path)) return realFetch(input, init);   // only the top-level playlist listing
    return realFetch(input, init).then(function (r) { return r.json(); }).then(function (root) {
      var stray = [];
      var regular = root.filter(function (f) {
        if (!isMp3(f)) return false;
        if (KEYWORDS.test(f.name)) { stray.push({ name: f.name, type: 'file' }); return false; }
        return true;
      });
      var dirs = FOLDERS.filter(function (n) { return root.some(function (f) { return f.type === 'directory' && f.name === n; }); });
      return Promise.all(dirs.map(listFolder)).then(function (lists) {
        var folder = [].concat.apply([], lists);
        var holiday = stray.concat(folder);
        info.regular = regular.length; info.holiday = folder.length;
        if (!on) { info.excluded = holiday.map(function (f) { return f.name; }); info.mode = 'off'; return json(regular); }
        if (folder.length) { info.mode = 'holiday-only'; return json(folder); }   // carve-out: holiday folder only
        if (only && stray.length) { info.mode = 'only'; return json(stray); }
        info.mode = 'fallback-year-round';                                        // holiday folder empty
        return json(regular.concat(stray));
      });
    });
  };
  // Now-playing clean-up (title only):
  //  - "Now playing: holiday/Jingle Bells" -> "Now playing: Jingle Bells"
  //  - until channels.js has read a track's ID3 title it shows the file-name fallback, which for the
  //    FLAC-derived holiday files is "Artist - Title"; swap that for the ID3 title straight away.
  //  - the YouTube download "O Holy Night ⧸ Little Drummer Boy" uses U+29F8 instead of "/".
  var titleMap = {};
  function fallbackOf(n) {
    var t; try { t = decodeURIComponent(n); } catch (e) { t = n; }
    return t.replace(/^.*\//, '').replace(/\.(mp3|flac|m4a|ogg|opus|wav)$/i, '')
      .replace(/\s*\[[A-Za-z0-9_-]{11}\]\s*$/, '').replace(/^\s*\d{1,3}\s*[.)-]?\s+/, '')
      .replace(/_/g, "'").replace(/\s+/g, ' ').trim();
  }
  function id3Title(buf) {
    var b = new Uint8Array(buf);
    if (b.length < 10 || b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return '';
    var ver = b[3], pos = 10, end = Math.min(b.length, 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]));
    function ss(o) { return (b[o] << 21) | (b[o + 1] << 14) | (b[o + 2] << 7) | b[o + 3]; }
    var idLen = ver === 2 ? 3 : 4, hdr = ver === 2 ? 6 : 10;
    while (pos + hdr <= end) {
      var id = String.fromCharCode.apply(null, b.subarray(pos, pos + idLen));
      if (!/^[A-Z0-9]+$/.test(id)) break;
      var size = ver === 2 ? ((b[pos + 3] << 16) | (b[pos + 4] << 8) | b[pos + 5]) : ((b[pos + 4] << 24) | (b[pos + 5] << 16) | (b[pos + 6] << 8) | b[pos + 7]);
      var start = pos + hdr; if (size < 0 || start + size > b.length) break;
      if (id === 'TIT2' || id === 'TT2') {
        var enc = b[start], d = b.subarray(start + 1, start + size), label = enc === 1 ? 'utf-16' : enc === 2 ? 'utf-16be' : enc === 3 ? 'utf-8' : 'iso-8859-1';
        var txt = ''; try { txt = new TextDecoder(label).decode(d); } catch (e) {}
        return txt.replace(/\u0000+$/, '').replace(/\u0000.*$/, '').replace(/^\uFEFF/, '').trim();
      }
      pos = start + size;
    }
    return '';
  }
  var fixNp = function () {};
  function loadTitles() {
    FOLDERS.forEach(function (folder) {
      realFetch('music/' + folder + '/', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : []; }).then(function (l) {
        (Array.isArray(l) ? l : []).filter(isMp3).forEach(function (f) {
          realFetch('music/' + folder + '/' + encodeURIComponent(f.name), { headers: { Range: 'bytes=0-8191' } })
            .then(function (r) { return (r.status === 206 || r.status === 200) ? r.arrayBuffer() : null; })
            .then(function (buf) {
              var t = buf ? id3Title(buf) : ''; if (!t) return;
              t = t.replace(/\u29F8/g, '/');
              var fb = fallbackOf(f.name);
              if (fb && fb !== t) titleMap[fb] = t;
              titleMap[t.replace(/\//g, '\u29F8')] = t;
              fixNp();
            }).catch(function () {});
        });
      }).catch(function () {});
    });
  }
  document.addEventListener('DOMContentLoaded', function () {
    var np = document.getElementById('np-menu'); if (!np || !window.MutationObserver) return;
    fixNp = function () {
      var txt = np.textContent, m = /^(\s*Now playing:\s*)([\s\S]*)$/.exec(txt);
      if (!m) return;
      var t = m[2].replace(/holiday\//g, '').trim();
      if (titleMap[t]) t = titleMap[t];
      t = t.replace(/\u29F8/g, '/');
      if (m[1] + t !== txt) np.textContent = m[1] + t;
    };
    new MutationObserver(fixNp).observe(np, { childList: true, characterData: true, subtree: true }); fixNp();
    loadTitles();
  });
})();
