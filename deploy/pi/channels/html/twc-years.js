/* 2026-12-13years: original release-year markers "(YY)" for real Weather Channel tracks on the :8095 switcher.
   Filename-keyed lookup (playlist name as channels.js uses it, e.g. "holiday/06 - Kostia - The Song of the Evergreen.mp3").
   No MP3 is renamed or edited. Only the 41 real TWC tracks (24 year-round from the 1989-1999 archive + 17 holiday-list
   tracks) are listed; album-mates, stock, royalty-free and generated tracks are absent and stay unmarked.
   Years are ORIGINAL album release years (not compilation / digital-reissue dates):
     Chester & Bruce -> 90 (Tom Scott, Them Changes, 1990; the 2006 date is a "Very Best of" compilation)
     Against the Grain -> 88 (Shadowfax, Folksongs for a Nuclear Village, 1988; Apple's 1987 is a copyright year)
     Something Beautiful -> 89 (Christopher Mason, Optimism OPCD-3218, 1989; the YouTube/Apple 2011 is the Red's Blues reissue)
     Gadd Gang tracks -> 86 (The Gadd Gang, 1986; Apple/Qobuz 1987 is a later release date)
     Fly With The Wings Of Love -> 78 (Joe Sample, Rainbow Seeker, 1978; the 1991 date is the "Joe Sample: Collection" compilation)
   Loaded after season.js and channels.js. It watches #np-menu and appends the suffix after any rewrite by either
   script (ID3 title or file-name fallback), so it works for holiday/ and year-round names. Idempotent: an existing
   trailing " (YY)" for that track is removed before re-adding, so "(92) (92)" can never appear.
   Exposed as window.wsTwcYears for testing. Revert: delete the twc-years.js <script> line from index.html. */
(function (root) {
  'use strict';
  var YEARS = {
    // ---- Year-round: Top 25 list ----
    "01 Watching the River Flow.mp3": "86",
    "02 - Jungle Funk.mp3": "87",
    "02. Seguaro.mp3": "87",
    "03 - Chester & Bruce.mp3": "90",
    "03. Kei's Song.mp3": "87",
    "04 Sunset Over Broadway.mp3": "87",
    "04. So You Say.mp3": "86",
    "05. Fly With The Wings Of Love.mp3": "78",
    "07 Against the Grain.mp3": "88",
    "08 - Just For The Moment.mp3": "87",
    "13 Milagro - Dave Grusin.mp3": "89",
    "Coulda', Woulda', Shoulda' [ejhqOdrQ6v0].mp3": "88",
    "Dark Passage [T5umkDLypsw].mp3": "90",
    "Something Beautiful [AVrUFFZhYTA].mp3": "89",
    "Weather Channel - Searchin or Runnin by Emiel van Egdom.mp3": "89",
    // ---- Year-round: 1989-1999 archive (802 list), not Top 25 ----
    "01 - Feelin' Happy.mp3": "87",
    "02 Southwest Passage - Dave Grusin.mp3": "89",
    "02. In All My Wildest Dreams.mp3": "78",
    "03 Way Back Home.mp3": "86",
    "03. Desert Rain.mp3": "87",
    "04 - Distant Thoughts.mp3": "87",
    "04 Morning Love.mp3": "86",
    "05 - Northern Nights.mp3": "87",
    "06 Old Bones - Dave Grusin.mp3": "89",
    // ---- Holiday list ----
    "holiday/02. Spencer Brewer - Ukranian Carol.mp3": "88",
    "holiday/03. Peter Buffett - What Child is This.mp3": "88",
    "holiday/04. Eric Tingstad, Nancy Rumbel - It Came Upon a Midnight Clear.mp3": "88",
    "holiday/06 - Kostia - The Song of the Evergreen.mp3": "92",
    "holiday/06. David Lanz & Paul Speer - O Holy Night.mp3": "88",
    "holiday/07 - David Lanz & Paul Speer - Rock the Herald Angels.mp3": "92",
    "holiday/07. Nancy Rumbel - Patapan - Noel Nouvelet.mp3": "88",
    "holiday/08. William Ellwood - Return of the Magi.mp3": "88",
    "holiday/09. John Doan - God Rest Ye Merry Gentleman.mp3": "88",
    "holiday/11. David Arkenstone - I Saw Three Ships.mp3": "88",
    "holiday/Away in a Manger [rfdKSece4BA].mp3": "91",
    "holiday/Good King Wenceslas [X-_8N5-jAKk].mp3": "85",
    "holiday/It Came Upon a Midnight Clear [42feNrbNtCw].mp3": "91",
    "holiday/Jesu, Joy Of Man's Desiring [88UwGq1oZQk].mp3": "85",
    "holiday/Jingle Bells [3bZBRb8qruM].mp3": "85",
    "holiday/O Come, O Come Emmanuel [AQsA-XCPR9E].mp3": "85",
    "holiday/O Holy Night \u29F8 Little Drummer Boy [mVITPA30N30].mp3": "83"
  };

  function norm(name) {
    var n = String(name == null ? '' : name);
    try { n = decodeURIComponent(n); } catch (e) {}
    return n.replace(/^\/+/, '').replace(/^music\//, '').replace(/\u29F8/g, '/');
  }
  // Look-ups are slash-insensitive for the "O Holy Night / Little Drummer Boy" name.
  var INDEX = {};
  Object.keys(YEARS).forEach(function (k) { INDEX[norm(k)] = YEARS[k]; });
  function yearFor(name) {
    var y = INDEX[norm(name)];
    return y && /^\d{2}$/.test(y) ? y : '';
  }
  // Title text for a track: appends " (YY)" for listed tracks only; never doubles an existing suffix.
  function formatTitle(title, name) {
    var t = String(title == null ? '' : title);
    var y = yearFor(name);
    if (!y) return t;
    var suffix = ' (' + y + ')';
    while (t.length > suffix.length && t.slice(-suffix.length) === suffix) t = t.slice(0, -suffix.length);
    t = t.replace(/\s+$/, '');
    return t + suffix;
  }
  root.wsTwcYears = { years: YEARS, yearFor: yearFor, formatTitle: formatTitle, count: Object.keys(YEARS).length };

  if (typeof document === 'undefined') return;   // node test harness

  function apply() {
    var np = document.getElementById('np-menu');
    if (!np) return;
    var cur = root.wsStats && root.wsStats.current;
    if (!cur) return;
    var txt = np.textContent;
    var m = /^(\s*Now playing:\s*)([\s\S]*)$/.exec(txt);
    if (!m || !m[2].trim()) return;
    var want = m[1] + formatTitle(m[2], cur);
    if (want !== txt) np.textContent = want;
  }
  function start() {
    var np = document.getElementById('np-menu');
    if (!np) return;
    if (root.MutationObserver) new MutationObserver(apply).observe(np, { childList: true, characterData: true, subtree: true });
    apply();
    // Fallback for engines without MutationObserver, and a cheap safety net for late async ID3 updates.
    setInterval(apply, 1000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : globalThis);
