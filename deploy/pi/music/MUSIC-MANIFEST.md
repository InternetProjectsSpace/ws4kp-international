# WeatherStar music manifest (generated 2026-12-13 from the Pi)

No MP3 is stored in this repository. This manifest lists every distinct track on Matt's Pi (159 distinct recordings, 223 files once duplicate copies and hard links across the LAN, broadcast and deprecated folders are merged by checksum).

## Counts by category

| Category | Tracks | In repo as MP3? | Rule |
|---|---|---|---|
| licensed_commercial | 81 | no | manifest entry only: track, artist, album, year. Bring your own legal copies. |
| cc_by (CC BY 3.0/4.0) | 69 | no | fetch from source link below; credit the artist (see ATTRIBUTION.txt) |
| cc0 | 3 | no | fetch from source link below; credit optional |
| restricted_noncommercial | 4 | no | Suno-owned, non-commercial only ("Current Conditions" bundle). LAN use only; never on a monetized stream |
| custom_generated | 2 | no | Matt's own arrangements, not included and not downloadable; substitute your own |

Open-source / CC tracks (cc_by + cc0): 72. **Every one has a verified definite source link; none is missing a stable link.** How links were verified (2026-12-13):
- Kevin MacLeod (35): HTTP 200 on `https://incompetech.com/music/royalty-free/mp3-royaltyfree/<Title>.mp3`.
- Jason Shaw / Audionautix (8): HTTP 200 `audio/mpeg` on `https://audionautix.com/Music/<TitleNoSpaces>.mp3`.
- ws4kp-music (netbymatt) (25): every file confirmed to exist via the GitHub API and pinned to commit `881b937a5d0c37d060fcf01eacc5325a40f9bdb6`, so the link cannot rot if files are later renamed.
- OpenGameArt (Matthew Pablo CC BY 3.0, Spring, Zane Little, isaiah658; 4): license text confirmed by fetching each page. These are landing pages, not direct file links (OpenGameArt blocks scripted HEAD requests), so `fetch_music.py` lists them for manual download.

Caveat on metadata marked "web lookup (verify)": 20 commercial tracks had no usable ID3 tags (YouTube rips or untagged files). Their artist came from the YouTube channel or filename and album/year from a web lookup; confirm before relying on them. The Eric Tingstad & Nancy Rumbel "The Gift" year is shown as 1985 (first release); some catalogues list 1988 (reissue).

## Where each track plays on the Pi

- `broadcast-normal` / `broadcast-holiday`: `<WEATHERSTAR_DIR>/stream-test/music/{normal,holiday}/`, used by the YouTube broadcast (stream.sh) via playlist-normal.txt (48 files) and playlist-holiday.txt (11 files). Season switch: Nov 26 - Dec 31 = holiday and normal alternating, otherwise normal only (select_playlist/gen_mix inside stream.sh).
- `lan-shared`: `<WEATHERSTAR_DIR>/music/shared/`, the whole library served to the :8095 channel chooser (nginx `/music/` JSON autoindex). Holiday files only play Nov 26 - Dec 31 (season.js).
- `deprecated`: retired tracks parked in `<WEATHERSTAR_DIR>/music/deprecated/` so they can be restored.
- `upstream-default-bundle`: the 4 tracks bundled with netbymatt/ws4kp (`music/default`).
- Tier tags come from the curation lists in this folder: permanent-rotation.txt, holiday-second-rate.txt, holiday-deprecation-candidates.txt. (A LAN holiday permanent-rotation list is mentioned in Matt's notes, but no such file exists on the Pi as of 2026-12-13.)

Counts by Pi location and category: `{"lan-shared":{"licensed_commercial":81,"cc_by":56,"cc0":1,"restricted_noncommercial":4,"custom_generated":2},"deprecated":{"cc_by":13,"cc0":2},"broadcast-normal":{"cc_by":46,"cc0":1,"custom_generated":1},"broadcast-holiday":{"cc_by":11},"upstream-default-bundle":{"restricted_noncommercial":4}}`

## Fetching the free tracks

`python3 fetch_music.py --dest <WEATHERSTAR_DIR> [--dry-run]` downloads the direct-link CC BY/CC0 tracks into the folders the Pi used, with the original file names so the playlists match. Landing-page-only tracks are printed as manual downloads.

## CC BY tracks (69)

Fetch from source; credit is mandatory (text in ATTRIBUTION.txt).

| Track | Artist | Album | Year | License | Source | Where / tier |
|---|---|---|---|---|---|---|
| Closer To Jazz | Jason Shaw (Audionautix) | (Audionautix library) | unknown | CC BY 4.0 | https://audionautix.com/Music/CloserToJazz.mp3 | deprecated |
| Code Blue | Jason Shaw (Audionautix) | (Audionautix library) | unknown | CC BY 4.0 | https://audionautix.com/Music/CodeBlue.mp3 | deprecated |
| Cop A Feel | Jason Shaw (Audionautix) | (Audionautix library) | unknown | CC BY 4.0 | https://audionautix.com/Music/CopAFeel.mp3 | deprecated |
| Dat Groove | Jason Shaw (Audionautix) | (Audionautix library) | 2013 | CC BY 4.0 | https://audionautix.com/Music/DatGroove.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Sideways Samba | Jason Shaw (Audionautix) | (Audionautix library) | unknown | CC BY 4.0 | https://audionautix.com/Music/SidewaysSamba.mp3 | lan-shared, broadcast-normal [permanent-rotation; in playlist-normal] |
| Smooth Sailing | Jason Shaw (Audionautix) | (Audionautix library) | 2011 | CC BY 4.0 | https://audionautix.com/Music/SmoothSailing.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Standard Jazz Bars | Jason Shaw (Audionautix) | (Audionautix library) | 2015 | CC BY 4.0 | https://audionautix.com/Music/StandardJazzBars.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Summer Sidewalk | Jason Shaw (Audionautix) | (Audionautix library) | unknown | CC BY 4.0 | https://audionautix.com/Music/SummerSidewalk.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Airport Lounge | Kevin MacLeod | Royalty Free | 2011 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Airport%20Lounge.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Awesome Call | Kevin MacLeod | Jazz | 2006 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Awesome%20Call.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Backbay Lounge | Kevin MacLeod | Teh Jazzes | 2017 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Backbay%20Lounge.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Bossa Antigua | Kevin MacLeod | Teh Jazzes | 2017 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Bossa%20Antigua.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Clean Soul | Kevin MacLeod | Royalty Free | 2013 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Clean%20Soul.mp3 | deprecated |
| Cool Vibes | Kevin MacLeod | Royalty Free | 2011 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Cool%20Vibes.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Daybreak | Kevin MacLeod | Disco and Lounge | 2005 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Daybreak.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Flutey Funk | Kevin MacLeod | Funk and Blues | 2008 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Flutey%20Funk.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Funkorama | Kevin MacLeod | Funk and Blues | 2008 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Funkorama.mp3 | deprecated |
| Funky Chunk | Kevin MacLeod | Royalty Free | 2015 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Funky%20Chunk.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Groove Grove | Kevin MacLeod | Royalty Free | 2012 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Groove%20Grove.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Hep Cats | Kevin MacLeod | Royalty-Free | 2015 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Hep%20Cats.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Intractable | Kevin MacLeod | Jazz | 2006 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Intractable.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Jazz Brunch | Kevin MacLeod | Teh Jazzes | 2017 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Jazz%20Brunch.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Just As Soon | Kevin MacLeod | Jazz | 2005 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Just%20As%20Soon.mp3 | deprecated |
| Kool Kats | Kevin MacLeod | Disco and Lounge | 2009 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Kool%20Kats.mp3 | deprecated |
| Late Night Radio | Kevin MacLeod | Now That's Now! | 2021 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Late%20Night%20Radio.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Light Thought var 1 | Kevin MacLeod | (untagged) | 2012 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Light%20Thought%20var%201.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Lobby Time | Kevin MacLeod | (untagged) | 2016 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Lobby%20Time.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Local Forecast | Kevin MacLeod | Royalty Free | 2013 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Local%20Forecast.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Local Forecast - Slower | Kevin MacLeod | Royalty Free | 2013 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Local%20Forecast%20-%20Slower.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Mining by Moonlight | Kevin MacLeod | Royalty Free | 2012 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Mining%20by%20Moonlight.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Modern Jazz Samba | Kevin MacLeod | Latin Sounds | 2004 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Modern%20Jazz%20Samba.mp3 | lan-shared, broadcast-normal [permanent-rotation; in playlist-normal] |
| Numinous Shine | Kevin MacLeod | Serenity | 2007 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Numinous%20Shine.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| On Hold for You | Kevin MacLeod | (untagged) | 2020 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/On%20Hold%20for%20You.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Past Sadness | Kevin MacLeod | (untagged) | 2019 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Past%20Sadness.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Pleasant Porridge | Kevin MacLeod | Now That's Now! | 2021 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Pleasant%20Porridge.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Sidewalk Shade - slower | Kevin MacLeod | Royalty Free | 2012 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Sidewalk%20Shade%20-%20slower.mp3 | deprecated |
| Smooth Lovin | Kevin MacLeod | Teh Jazzes | 2017 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Smooth%20Lovin.mp3 | deprecated |
| Soporific | Kevin MacLeod | Disco and Lounge | 2009 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Soporific.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Space 1990-B | Kevin MacLeod | Royalty Free | 2012 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Space%201990-B.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Suave Standpipe | Kevin MacLeod | Royalty-Free | 2015 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Suave%20Standpipe.mp3 | deprecated |
| Summer Day | Kevin MacLeod | Royalty Free | 2012 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Summer%20Day.mp3 | deprecated |
| Ultralounge | Kevin MacLeod | Royalty-Free | 2015 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Ultralounge.mp3 | deprecated |
| Wallpaper | Kevin MacLeod | Royalty Free | 2011 | CC BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Wallpaper.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| A Cloudy Morning (Jazz) | Matthew Pablo | (single) | 2012 | CC BY 3.0 | https://opengameart.org/content/a-cloudy-morning-jazz | lan-shared, broadcast-normal [in playlist-normal] |
| Bells on the Breeze | ws4kp-music (netbymatt), Suno-generated | Holiday Travel Forecast | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Holiday%20Travel%20Forecast/Bells%20on%20the%20Breeze.mp3 | lan-shared, broadcast-holiday [in playlist-holiday] |
| Breezy Raindrops | ws4kp-music (netbymatt), Suno-generated | Latest Observations | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Latest%20Observations/Breezy%20Raindrops.mp3 | lan-shared, broadcast-normal [permanent-rotation; in playlist-normal] |
| Deck the Halls (Overnight Outlook) | ws4kp-music (netbymatt), Suno-generated | Holiday Travel Forecast | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Holiday%20Travel%20Forecast/Deck%20the%20Halls%20(Overnight%20Outlook).mp3 | lan-shared, broadcast-holiday [in playlist-holiday] |
| Deck the Halls with Fresh Powder | ws4kp-music (netbymatt), Suno-generated | Holiday Travel Forecast | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Holiday%20Travel%20Forecast/Deck%20the%20Halls%20with%20Fresh%20Powder.mp3 | deprecated |
| First Frost | ws4kp-music (netbymatt), Suno-generated | Holiday Travel Forecast | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Holiday%20Travel%20Forecast/First%20Frost.mp3 | lan-shared, broadcast-holiday [holiday-deprecation-candidate; in playlist-holiday] |
| Graupel | ws4kp-music (netbymatt), Suno-generated | Latest Observations | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Latest%20Observations/Graupel.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Jingle Jive Jet Stream | ws4kp-music (netbymatt), Suno-generated | Holiday Travel Forecast | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Holiday%20Travel%20Forecast/Jingle%20Jive%20Jet%20Stream.mp3 | lan-shared, broadcast-holiday [holiday-deprecation-candidate; in playlist-holiday] |
| Jolly Bells in a Snow Squall | ws4kp-music (netbymatt), Suno-generated | Holiday Travel Forecast | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Holiday%20Travel%20Forecast/Jolly%20Bells%20in%20a%20Snow%20Squall.mp3 | lan-shared, broadcast-holiday [holiday-deprecation-candidate; in playlist-holiday] |
| Light Flurries, Bright Spirits | ws4kp-music (netbymatt), Suno-generated | Holiday Travel Forecast | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Holiday%20Travel%20Forecast/Light%20Flurries%2C%20Bright%20Spirits.mp3 | lan-shared, broadcast-holiday [holiday-second-rate; in playlist-holiday] |
| Melting Icicles | ws4kp-music (netbymatt), Suno-generated | Latest Observations | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Latest%20Observations/Melting%20Icicles.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Meteor Shower | ws4kp-music (netbymatt), Suno-generated | Latest Observations | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Latest%20Observations/Meteor%20Shower.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Morning Fog | ws4kp-music (netbymatt), Suno-generated | Latest Observations | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Latest%20Observations/Morning%20Fog.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Nacreous Clouds | ws4kp-music (netbymatt), Suno-generated | Latest Observations | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Latest%20Observations/Nacreous%20Clouds.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Opalescent Haze | ws4kp-music (netbymatt), Suno-generated | Latest Observations | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Latest%20Observations/Opalescent%20Haze.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Rolling Clouds | ws4kp-music (netbymatt), Suno-generated | Latest Observations | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Latest%20Observations/Rolling%20Clouds.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| September Drizzle | ws4kp-music (netbymatt), Suno-generated | Latest Observations | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Latest%20Observations/September%20Drizzle.mp3 | lan-shared, broadcast-normal [permanent-rotation; in playlist-normal] |
| Serenade for a Cold Front | ws4kp-music (netbymatt), Suno-generated | Holiday Travel Forecast | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Holiday%20Travel%20Forecast/Serenade%20for%20a%20Cold%20Front.mp3 | lan-shared, broadcast-holiday [holiday-deprecation-candidate; in playlist-holiday] |
| Silent Night, Calm Winds | ws4kp-music (netbymatt), Suno-generated | Holiday Travel Forecast | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Holiday%20Travel%20Forecast/Silent%20Night%2C%20Calm%20Winds.mp3 | lan-shared, broadcast-normal, broadcast-holiday [permanent-rotation; in playlist-normal; in playlist-holiday] |
| Sleet and Shuffle | ws4kp-music (netbymatt), Suno-generated | Holiday Travel Forecast | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Holiday%20Travel%20Forecast/Sleet%20and%20Shuffle.mp3 | lan-shared, broadcast-holiday [in playlist-holiday] |
| Sunny Afternoon | ws4kp-music (netbymatt), Suno-generated | Latest Observations | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Latest%20Observations/Sunny%20Afternoon.mp3 | lan-shared, broadcast-normal [permanent-rotation; in playlist-normal] |
| Sunshine on the Street | ws4kp-music (netbymatt), Suno-generated | Latest Observations | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Latest%20Observations/Sunshine%20on%20the%20Street.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Three Ships in Freezing Fog | ws4kp-music (netbymatt), Suno-generated | Holiday Travel Forecast | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Holiday%20Travel%20Forecast/Three%20Ships%20in%20Freezing%20Fog.mp3 | lan-shared, broadcast-holiday [holiday-deprecation-candidate; in playlist-holiday] |
| Waltz of the Falling Snow | ws4kp-music (netbymatt), Suno-generated | Holiday Travel Forecast | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Holiday%20Travel%20Forecast/Waltz%20of%20the%20Falling%20Snow.mp3 | lan-shared, broadcast-holiday [in playlist-holiday] |
| Waning Crescent | ws4kp-music (netbymatt), Suno-generated | Latest Observations | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Latest%20Observations/Waning%20Crescent.mp3 | lan-shared, broadcast-normal [in playlist-normal] |
| Warm Front | ws4kp-music (netbymatt), Suno-generated | Latest Observations | 2026 | CC BY 4.0 | https://github.com/netbymatt/ws4kp-music/blob/881b937a5d0c37d060fcf01eacc5325a40f9bdb6/Latest%20Observations/Warm%20Front.mp3 | lan-shared, broadcast-normal [permanent-rotation; in playlist-normal] |

## CC0 tracks (3)

Credit optional.

| Track | Artist | License | Source | Where / tier |
|---|---|---|---|---|
| Slow Stride | isaiah658 | CC0 1.0 | https://opengameart.org/content/slow-stride | lan-shared, broadcast-normal [in playlist-normal] |
| (Basically not) Fusion Jazz | Spring (Spring Spring) | CC0 1.0 | https://opengameart.org/content/basically-not-fusion-jazz | deprecated |
| Midnight Cruiser | Zane Little Music | CC0 1.0 | https://opengameart.org/content/midnight-cruiser | deprecated |

## Restricted: Suno-owned, non-commercial only (4)

The 4 tracks bundled with the upstream app (ws4kp-music "Current Conditions"). Not CC BY and not redistributable here.

| Track | Artist | Album | Year | Where / tier |
|---|---|---|---|---|
| Catch the Sun | ws4kp-music (netbymatt), Suno-generated | Current Conditions | 2025 | lan-shared, upstream-default-bundle |
| Crisp day | ws4kp-music (netbymatt), Suno-generated | Current Conditions | 2025 | lan-shared, upstream-default-bundle |
| Rolling Clouds | ws4kp-music (netbymatt), Suno-generated | Current Conditions | 2025 | lan-shared, upstream-default-bundle |
| Strong Breeze | ws4kp-music (netbymatt), Suno-generated | Current Conditions | 2025 | lan-shared, upstream-default-bundle |

## Custom-generated (not included) (2)

Matt's own WeatherStar-style arrangements of public-domain tango compositions, made for this stream. Not in the repo and not downloadable.

| Track | Artist | Album | Year | Where / tier |
|---|---|---|---|---|
| 9 Puntos (WeatherStar Smooth Jazz) | Francisco Canaro (WeatherStar Arrangement) | WeatherStar Originals | 2026 | lan-shared |
| 9 de Julio (WeatherStar Smooth Jazz) | José Luis Padula (WeatherStar Arrangement) | WeatherStar Originals | 2026 | lan-shared, broadcast-normal [in playlist-normal] |

## Licensed / commercial (manifest entry only) (81)

Original Weather Channel-era recordings and similar. Do not redistribute; supply your own legally obtained copies if you want them.

| Track | Artist | Album | Year | Year source | Where / tier |
|---|---|---|---|---|---|
| Joy to the World | Bruce Mitchell | Narada Christmas Collection | 1988 | id3 | lan-shared |
| Something Beautiful | Christopher Mason | Something Beautiful | 1988 | web lookup (verify) | lan-shared |
| Dark Passage | Clifford Marshall Van Buren | Discantus | 1990 | web lookup (verify) | lan-shared |
| Distant Thoughts | Dan Siegel | Northern Nights | 1987 | id3 | lan-shared |
| Feelin' Happy | Dan Siegel | Northern Nights | 1987 | id3 | lan-shared |
| Just For The Moment | Dan Siegel | Northern Nights | 1987 | id3 | lan-shared |
| Love Is The Power | Dan Siegel | Northern Nights | 1987 | id3 | lan-shared |
| Northern Nights | Dan Siegel | Northern Nights | 1987 | id3 | lan-shared |
| Milagro | Dave Grusin | Migration | 1989 | id3 | lan-shared |
| Old Bones | Dave Grusin | Migration | 1989 | id3 | lan-shared |
| Polina | Dave Grusin | Migration | 1989 | id3 | lan-shared |
| Southwest Passage | Dave Grusin | Migration | 1989 | id3 | lan-shared |
| I Saw Three Ships | David Arkenstone | Narada Christmas Collection | 1988 | id3 | lan-shared |
| Freedom at Midnight | David Benoit | Freedom at Midnight | 1987 | web lookup (verify) | lan-shared |
| Kei's Song | David Benoit | Freedom at Midnight | 1987 | web lookup (verify) | lan-shared |
| O Holy Night / Little Drummer Boy | David Benoit | Christmastime | 1983 | web lookup (verify) | lan-shared |
| Passion Walk | David Benoit | Freedom at Midnight | 1987 | web lookup (verify) | lan-shared |
| Away in a Manger | David Darling | Narada Christmas Collection | 1988 | id3 | lan-shared |
| Desert Rain | David Lanz & Paul Speer | Desert Vision | 1987 | web lookup (verify) | lan-shared |
| O Holy Night | David Lanz & Paul Speer | Narada Christmas Collection | 1988 | id3 | lan-shared |
| Rock the Herald Angels | David Lanz & Paul Speer | Narada Christmas Collection Volume 2 | 1992 | id3 | lan-shared |
| Seguaro | David Lanz & Paul Speer | Desert Vision | 1987 | web lookup (verify) | lan-shared |
| Stormlight | David Lanz & Paul Speer | Desert Vision | 1987 | web lookup (verify) | lan-shared |
| Searchin' or Runnin'? | Emiel van Egdom | This Is for You | 1988 | web lookup (verify) | lan-shared |
| Auld Lang Syne | Eric Tingstad & Nancy Rumbel | The Gift (Acoustic Offerings for the Holiday Season) | 1985 | web lookup (verify) | lan-shared |
| Good King Wenceslas | Eric Tingstad & Nancy Rumbel | The Gift (Acoustic Offerings for the Holiday Season) | 1985 | web lookup (verify) | lan-shared |
| Jesu, Joy of Man's Desiring | Eric Tingstad & Nancy Rumbel | The Gift (Acoustic Offerings for the Holiday Season) | 1985 | web lookup (verify) | lan-shared |
| Jingle Bells | Eric Tingstad & Nancy Rumbel | The Gift (Acoustic Offerings for the Holiday Season) | 1985 | web lookup (verify) | lan-shared |
| O Come, O Come Emmanuel | Eric Tingstad & Nancy Rumbel | The Gift (Acoustic Offerings for the Holiday Season) | 1985 | web lookup (verify) | lan-shared |
| It Came Upon a Midnight Clear | Eric Tingstad, Nancy Rumbel | Narada Christmas Collection | 1988 | id3 | lan-shared |
| The Man from Ceasaria | Friedemann | Narada Christmas Collection | 1988 | id3 | lan-shared |
| Fly With The Wings Of Love | Joe Sample | Rainbow Seeker | 1978 | id3 | lan-shared |
| In All My Wildest Dreams | Joe Sample | Rainbow Seeker | 1978 | id3 | lan-shared |
| God Rest Ye Merry Gentleman | John Doan | Narada Christmas Collection | 1988 | id3 | lan-shared |
| Away in a Manger | John Nilsen | A Midnight Clear: Music of Christmas | 1991 | web lookup (verify) | lan-shared |
| It Came Upon a Midnight Clear | John Nilsen | A Midnight Clear: Music of Christmas | 1991 | web lookup (verify) | lan-shared |
| So You Say | John Scofield | Blue Matter | 1986 | web lookup (verify) | lan-shared |
| Time Marches On | John Scofield | Blue Matter | 1986 | web lookup (verify) | lan-shared |
| The Song of the Evergreen | Kostia | Narada Christmas Collection Volume 2 | 1992 | id3 | lan-shared |
| Patapan - Noel Nouvelet | Nancy Rumbel | Narada Christmas Collection | 1988 | id3 | lan-shared |
| What Child is This | Peter Buffett | Narada Christmas Collection | 1988 | id3 | lan-shared |
| Sunset Over Broadway | Roy Buchanan | Hot Wires | 1987 | id3 | lan-shared |
| Against the Grain - Shadowfax, Bisharat, Charles | Shadowfax | Folksongs for a Nuclear Village | 1990 | id3 | lan-shared |
| Solar Wind - Shadowfax, Lewis, David [Shado | Shadowfax | Folksongs for a Nuclear Village | 1990 | id3 | lan-shared |
| Tsunami | Shadowfax | Too Far To Whisper | 1986 | id3 | lan-shared |
| Ukranian Carol | Spencer Brewer | Narada Christmas Collection | 1988 | id3 | lan-shared |
| Coulda', Woulda', Shoulda' | The Crusaders | Life in the Modern World | 1988 | web lookup (verify) | lan-shared |
| Morning Love | The Gadd Gang | The Gadd Gang | 1986 | id3 | lan-shared |
| Watching the River Flow | The Gadd Gang | The Gadd Gang | 1986 | id3 | lan-shared |
| Way Back Home | The Gadd Gang | The Gadd Gang | 1986 | id3 | lan-shared |
| Chester & Bruce | Tom Scott | Them Changes | 1990 | id3 | lan-shared |
| Jungle Funk | Tom Scott | Streamlines | 1987 | id3 | lan-shared |
| Serpentine Fire | Tom Scott | Them Changes | 1990 | id3 | lan-shared |
| Too Hot | Tom Scott | Them Changes | 1990 | id3 | lan-shared |
| A Little Jazz | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| A New Day | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Beach Frolic | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Brighter Days | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Care Free | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Do You Believe? | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Easy Times | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Evening | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Fair Weather | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Going Home | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Good Ole Days | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Good Times | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Jamaican Jam | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Jumpin' | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Late Nite Cafe | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Lazy Days | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Life | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Memories Of The Past | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Midnight Cruise | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Rainy Days | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Reflections In Time | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Smooth Sailing | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| The End Of The Journey | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| The Setting Sun | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Tropical Breeze | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Winter Tundra | Trammell Starks | Music For Local Forecast | 1996 | id3 | lan-shared |
| Return of the Magi | William Ellwood | Narada Christmas Collection | 1988 | id3 | lan-shared |
