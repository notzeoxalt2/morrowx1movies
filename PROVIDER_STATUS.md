# Provider verification status

Updated 2026-11-30. Stream discovery, valid manifests, decoded playback, and all-server coverage are different checks. These records describe the evidence actually obtained. The published manifest exposes only active providers; disabled legacy adapters remain in source control but are removed from the client list.

## November 30 duplicate provider cleanup (manifest 1.7.17)

Removed `dahmermovies-4k` from the published manifest because it queried the same DahmerMovies catalog and returned the same `DahmerMovies`-labelled candidates as `dahmermovies`, producing two identical-looking sections in Morrow. Its source file remains in the repository for reference. The enabled Dahmermovies adapter already sorts 2160p/4K candidates ahead of lower resolutions, so the duplicate listing was not needed to expose those labels. The published manifest now has 28 enabled providers.

## November 30 series matching, cleanup and recheck (manifest 1.7.16)

NetMirror 1.6.4 also disambiguates identical series names using TMDB's first-air year and original title where the catalog exposes matching metadata. If multiple same-name results remain ambiguous, it returns no stream rather than selecting a different series. Five offline identity fixtures pass. Current Morrow-runtime checks below remain the playback evidence; the identity tests do not certify any server or stream.

Castle 1.6.4 now uses season-local episode numbering only after opening that season's detail record. When only series-level episode rows are available, it uses the cumulative TMDB episode coordinate instead of accepting either the local or global number; explicit season/episode fields take priority. It also refuses an undated duplicate when other exact-title rows have conflicting years. Seven offline identity/season-coordinate fixtures pass. The selected Morrow-runtime cases below still provide the limited playback evidence.

NetMirror 1.6.3 now resolves its confirmed live API host first, requires a normalized exact show-title match, selects the requested season and episode, and accepts the player’s `ok` or `otp` status only when it includes an HTTP(S) media URL. It rejects response metadata that identifies a different title or episode. In the Morrow runtime, Breaking Bad S5E1 and The Mandalorian S3E1 decoded; Breaking Bad S1E1 returned the exact episode source but failed native decode in that sample. That decode failure is recorded separately from title matching.

Castle 1.6.3 now requires an exact normalized title match and refuses ambiguous or mismatched results. For sites that number episodes across an entire series, it also maps season-local episode numbers using TMDB season counts. The Morrow runtime selected and decoded Naruto Shippuden S20E1 at 720p; earlier exact samples decoded Breaking Bad S5E1 and The Mandalorian S3E1. Breaking Bad S1E1 timed out in one run, so these checks do not certify every title or episode.

MovieBox 1.6.11 also received a current three-title Morrow check: Fight Club decoded, Breaking Bad S5E1 returned Original Audio and Hindi Dub, and The Mandalorian S3E1 returned exact episode-labeled Hindi, Original Audio, and Spanish (Latin America) sources. The decode limit was one source for the provider, so only the movie sample was decoded in this pass.

DesiFlix and HDHub4u are removed from the published manifest while their adapter files remain in the repository. DesiFlix had 1,000/1,000 execution timeouts in the broad November 27 Morrow matrix and repeated timeouts in the follow-up batch. HDHub4u returned zero sources in three current Morrow checks. Re-enable either only after a current matching title yields a verified playable source. 4KHDHub remains enabled, as requested, because it has decoded 2160p playback evidence.


The current-main Morrow-runtime cross-check ran 8 exact series requests: Breaking Bad S1E1/S5E1, The Mandalorian S3E1, and Naruto Shippuden S20E1 against NetMirror and Castle. Castle returned four exact requested-episode selections (one decoded at 1080p; three extracted). NetMirror returned three exact requested-episode selections (one decoded, two extracted) and no result for Naruto Shippuden S20E1; no wrong-episode result was returned. Extracted-but-not-decoded rows are not a playback guarantee. The older Antigravity handoff's DesiCinemas candidate returned zero results for Jawan and timed out on Dangal, so it was not added. Removed disabled IDs from the published manifest: videasy, showbox, cineby, cinemacity, hdhub4u, moviesmod, desiflix, goated, gramcinema, vidrock, zinkmovies, rivestream, streamflix.

## November 29 MovieBox episode lookup update (MovieBox 1.6.6)

MovieBox now treats `tv`, `tv-series`, `series`, `show`, `anime`, `anime-series`, and `episodic` requests as episode lookups, preserving the selected season and episode through candidate matching and stream requests. When the exact play-info v2 response has no usable stream, it tries the legacy exact-episode play-info route; if that also yields no usable stream, resource lookup checks both season/episode-scoped routes and the unscoped series collection. Collection rows are still accepted only when their explicit season and episode exactly match the request. Movies keep their previous path. The current Morrow runtime check decoded Fight Club; the Mandalorian S1E1 attempt timed out before the provider returned, so this run does not independently certify the episode path end to end.

## November 29 MovieBox language, season-coordinate and startup update (MovieBox 1.6.10, manifest 1.7.11)

MovieBox reads dub IDs and labels from alternate API fields, and now includes a structured `language` value so Morrow can present audio variants by language. When a season-local episode lookup returns no playable source, it derives the show-wide episode number from TMDB season counts and retries that coordinate. Details and play-info requests run concurrently; the adapter keeps the last successful API mirror first for subsequent requests and shares concurrent visitor-session bootstraps. Caption lookups run concurrently after stream discovery. The mapping logic passed five cases; a prior Morrow-runtime check decoded Breaking Bad S5E1 and Supernatural S6E4, while the latest three-title concurrent recheck timed out on the first two titles and found no catalog match for The Mandalorian. Live language display and startup timing for this request path remain unconfirmed.

## November 29 availability cleanup (manifest 1.7.8)

Temporarily disabled VidEasy, ShowBox, CINEBY, CinemaCity, MoviesMod, Goated, GramCinema, VidRock, and ZinkMovies after the November 27 Morrow-runtime audit returned no playable samples. The audit attributed those failures to login/token gating, repeated `api.speedracelight.com` HTTP 523 responses, Cloudflare HTTP 403, or redirect/ad-shortener destinations. Their adapter source files remain in the repository so they can be re-enabled after a working endpoint is confirmed. This is a dated availability snapshot, not a claim that the sites are permanently gone.

Kept 4KHDHub enabled because the same Morrow runtime decoded a 2160p sample; it remains intermittent and some hosts return 403/timeouts. Kept MovieBox and DramaChi enabled because sampled real API results included correctly matched episodes and decoded media, including MovieBox multilingual variants and DramaChi Hindi/Original/English variants. A returned link or subtitle/audio label alone does not count as a playback pass.

| Provider | Evidence / remaining work |
|---|---|
| 4KHDHub | Morrow runtime rechecks, 2026-11-27: Fight Club returned nine candidates. A 2160p MKV candidate decoded with HEVC video, E-AC-3/DTS audio, and subtitle tracks. Repeated checks also saw source-host timeouts/HTTP 403 among the first three candidates, so this is an intermittent provider-side host condition; not every candidate is usable. The manifest declares MKV and the provider version is bumped to 1.6.5 to force clients to refresh. |
| UHDMovies | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| VegaMovies | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| MovieBox | Updated 2026-11-27 to match MovieBox-TUI's current API profile and start on `api6.aoneroom.com`, including visitor-login, client metadata, and exact search parameters. Morrow-runtime checks returned playable candidates for Fight Club, The Mandalorian S1E1/S3E1, Reacher S1E1/S2E1, and Breaking Bad S1E1/S5E1. The sampled direct streams passed ffprobe with HEVC video (and AAC audio where present); MovieBox TV cases returned up to ten exact-episode candidates. Version 1.6.6 also normalizes episodic media type aliases and falls back across exact play-info/resource routes plus an exact-filtered season collection lookup. These title samples do not certify every catalog entry or server. |
| DramaChi | Added 2026-11-27 from the MovieBox-TUI provider set. Morrow-runtime test for Queen of Tears (TMDB 215720), S1E16 returns three exact-episode language variants: Hindi Dub, Original, and English Dub. Hindi Dub and Original both passed ffprobe with HEVC video and AAC audio; broader title coverage is not certified. |
| VidSrc | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| VidLink | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| VidEasy | Disabled in manifest 1.7.8 after 0 playable results in the 2026-11-27 Morrow-runtime audit; upstream speedracelight API returned HTTP 523. |
| ShowBox | Disabled in manifest 1.7.8 after 0 playable results in the 2026-11-27 Morrow-runtime audit; current adapter path requires a token/login unavailable to this integration. |
| CINEBY | Disabled in manifest 1.7.8 after 0 playable results in the 2026-11-27 Morrow-runtime audit; upstream speedracelight API returned HTTP 523. |
| CinemaCity | Disabled in manifest 1.7.8 after 0 playable results in the 2026-11-27 Morrow-runtime audit; site was blocked with HTTP 403. |
| Dahmermovies | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| DAHMERMOVIES-4K | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| HDHub4u | Disabled in manifest 1.7.13 after three current Morrow checks returned zero sources; source retained for a later endpoint repair. |
| MoviesDrive | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| MoviesMod | Disabled in manifest 1.7.8 after the 2026-11-27 audit found redirect/ad-shortener destinations instead of a validated stream. |
| Movies4u | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| MoviesHunt | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| AllMovieLand | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| Kisskh | Exact identity and episode adapter changes need final live verification. |
| PlayIMDb | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| Castle | Updated in manifest 1.7.16; exact title/year matching, no first-result fallback, and mutually exclusive season-local or series-global episode coordinates. Naruto Shippuden S20E1 decoded at 720p; Breaking Bad S5E1 and The Mandalorian S3E1 decoded in the previous runtime matrix. Not all seasons/providers are certified. |
| CineFreak | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| 1Shows | Exact catalog and media checks updated; no current selected native source verified. |
| CTGMovies | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| DesiFlix | Disabled in manifest 1.7.13 after 1,000/1,000 timed-out executions in the broad Morrow matrix and repeated follow-up errors; source retained. |
| Einthustan | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| FibWatch | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| Goated | Disabled in manifest 1.7.8 after 0 playable results in the 2026-11-27 Morrow-runtime audit; upstream speedracelight API returned HTTP 523. |
| GramCinema | Disabled in manifest 1.7.8 after 0 playable results in the 2026-11-27 Morrow-runtime audit; current adapter path requires a token/login unavailable to this integration. |
| MovieBlast | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| Movix VF | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| NetMirror | Updated in manifest 1.7.16; confirmed live resolver prioritized, exact title/year selection, exact show/season/episode selection, and player title/episode checks. Breaking Bad S5E1 and The Mandalorian S3E1 decoded; Breaking Bad S1E1 returned a matching source but did not decode in one sample. |
| Purstream | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| VidFast | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| VidLove | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| VidRock | Disabled in manifest 1.7.8 after 0 playable results in the 2026-11-27 Morrow-runtime audit; upstream speedracelight API returned HTTP 523. |
| ZinkMovies | Disabled in manifest 1.7.8 after the 2026-11-27 audit found redirect/ad-shortener destinations instead of a validated stream. |
| OnlyKDrama | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| RiveStream | Disabled pending stable playback. Oct 9 selected Reacher S2E1 and Fight Club sources decoded at 720p, but Reacher S1E1 returned zero validated sources. |
| CinemaBZ | Enabled genuine public-server adapter. Oct 9 Reacher S1E1/S2E1 and Fight Club selected CookieBakers source decoded through Morrow (1080p/1920x960). Every server/title not certified. |

| StreamFlix | Candidate added then disabled on 2026-11-27: Morrow QuickJS returned 3 Fight Club links and one Mandalorian S1E1 fallback, but ffprobe got 404 for the first movie URL and DNS failures for both remaining movie URLs. No media decoded; kept disabled pending valid source endpoints. Adapted from michat88/nuvio-providers under GPL-3.0; TMDB key read from Morrow runtime. |
