# lzyyy — bio page

A single-page personal bio site with a dark, snowy, blue-hour mood: glitch name,
bio, location, live Discord presence, social links, view counter, music player
UI, optional full-screen video, and snow. No build step, no frameworks, no
external JS libraries.

## Run it

Open `index.html` in a browser, or serve the folder:

```powershell
python -m http.server 8123
# http://127.0.0.1:8123
```

Use a local server (not `file://`) if you want the background video to autoplay
reliably and Discord presence to update.

## View counter

A small **live views** pill sits next to the location pill and shows the shared
**global** view count. The rule is **one device = one count**:

- On a device's first visit, the counter calls `/hit/<key>` once and shows the
  new global total. If you are the first visitor ever, that is **1 view**.
- On later visits from the same device, it only calls `/get/<key>` to refresh
  the displayed total, so refresh/reopen does **not** add another count.
- Open tabs share the work through `BroadcastChannel` and `localStorage` events,
  with a short-lived claim so two tabs cannot both submit the one hit.
- A retry is verified with a read first, so a lost response can never double
  count. Requests have a timeout and reads retry with backoff.

The pill shows a soft pulsing live dot while synced, a slower blue dot while
syncing, and an amber dot when the API is unreachable. New totals animate with a
count-up (automatically disabled for reduced-motion visitors). The total also
refreshes when the tab regains focus, becomes visible, returns from the
back/forward cache, and on a timer.

The counter lives at [CountAPI](https://countapi.mileshilliard.com) — a free,
no-signup counting service. If that service is unreachable, the last known total
is shown and the device is not marked as counted, so it can contribute later.

Configure it under `views` in `js/config.js`:

- `enabled` — set `false` to hide the counter.
- `mode` — `"global"` (default, shared count) or `"local"` (old per-browser count).
- `api` — CountAPI base URL.
- `key` — your public counter key. Change it to start a fresh global count.
- `storageKey` — localStorage prefix for the device flag and cached total.
- `startAt` — fallback shown before the API responds.
- `refreshSeconds` — live refresh interval (10–3600, default 45).
- `timeoutMs` / `maxRetries` — request timeout and read retries.
- `claimTtlMs` — how long a tab owns the first-hit claim.
- `animate` — turn the count-up animation off.

The counter key is public: anyone who knows it can read or bump the number. Keep
it unique, and don't use it for anything sensitive.

## Files

```
index.html            page markup
more.html             "More info" page opened by the More info pill
assets/mouse-black.png transparent black ATTACK SHARK R3 mouse (no battery) on more.html
assets/keyboard-black.png transparent black AULA WIN68 HE keyboard on more.html
vercel.json           Vercel static-hosting config (no build step)
css/style.css         layout, glass UI, glitch + animations, video layers
js/config.js          Discord ID + video/audio/cursor settings <- start here
js/views.js           global page view counter (one count per device)
js/discord.js         Lanyard fetch/cache/render
js/main.js            snow canvas, parallax, video, player, glitch, avatar fallback
js/cursor.js          spring-based cursor trail canvas
assets/background.svg full-screen fallback artwork / poster
assets/background.mp4 demo looping background video (replace with your own)
assets/audio/         put your MP3 files here (01.mp3, 02.mp3, ...)
assets/avatar.svg     fallback avatar artwork
assets/favicon.svg    favicon
```

## Deploy to Vercel

The repo is ready for Vercel — `vercel.json` sets the framework preset to
**Other**, the output directory to the repository root, and skips the build
step. Import `Lezyy001/Lezyyy` in Vercel and accept the defaults; every push to
`main` creates a new deployment.

If you configure the project manually instead, use:

- Framework Preset: **Other**
- Build Command: **empty** (override enabled, leave blank)
- Output Directory: **`.`** (the repository root)
- Root Directory: **leave empty**

There is no `package.json`, install step, or build command. The video and audio
are served as static files with range requests supported by Vercel's CDN.

## Make it yours

- **Name** — in `index.html`, change the `<h1>` text, its `data-text` (the glitch
  layers) and `aria-label` to match. The chromatic glitch fires periodically via
  JS; set `glitchName: false` in `js/config.js` to turn it off.
- **Quote** — edit the `.bio` paragraph. The `<br class="bio__br">` is hidden on
  phones, so the text reflows on small screens.
- **Location** — the `.pill` text (default: Cambodia).
- **Socials** — replace the `href` on each `.social` link. Add or remove links by
  copying a block; `data-brand` picks the hover colour
  (`tiktok`, `discord`, `instagram`, `facebook`, `telegram`). The **More info** pill
  below the icons slides the gear panel in over the main stage inside the same
  page (no new tab), with a glitching **MY GAMING GEAR** heading, a **Back**
  button / `Esc` to return. `more.html` is kept only as a standalone fallback.
- **Gear info** — `more.html` shows the black ATTACK SHARK R3 (left) and the
  black AULA WIN68 HE keyboard (right), each with its own `.specs` list. Edit
  the `<li>` items to change either spec list. It reuses tab 1's
  `assets/background.mp4` background layers.
- **Tooltips** — hover or keyboard-focus any social icon, the sound/player
  controls, or the `Cambodia` and views pills to see its name in a small glass
  tooltip (`Location`, `View people`, etc.). The text comes from `data-tip` in
  `index.html`; play, mute, and sound tips update with their state in
  `js/main.js`. Tooltip spans are `aria-hidden`, so screen readers announce only
  the real label once.
- **Music player** — drop MP3s in `assets/audio/` (e.g. `01.mp3`, `02.mp3`,
  `03.mp3`) and list them under `audio.tracks` in `js/config.js`. Each entry
  takes `title` and `src`; `duration` is only a fallback before metadata loads.
  The `src` must match your filename exactly — for names with spaces, use `%20`
  (the included track uses `assets/audio/01.mp3`). Play/pause, seeking, time,
  volume, and looping all use the real audio element — the current track repeats
  forever by default. Set `audio.loop: false` to advance through tracks instead.
  Use the speaker button and slider in the player to mute or change volume;
  `audio.volume` sets the starting level (0–1). A missing file is skipped, and
  the player only falls back to the silent demo if every track fails. Set
  `audio.enabled: false` to force the demo.
- **Artwork** — the player art uses `assets/photo1.jpg` and the avatar falls back
  to `assets/avatar.svg`. Replace either file directly; no separate background
  image is needed. The background falls back to a dark CSS gradient.

## Background video

A ~28-second loop is already included at `assets/background.mp4`: 1920×1080,
30 fps, H.264 (8-bit `yuv420p`), no audio, ~7.5 MB, with the MP4 index at the
front so it starts streaming quickly. These settings also play on phones
(iOS Safari included).

To replace it:

1. Save your video as `assets/background.mp4` using the same settings — H.264
   MP4 (not HEVC/H.265 or 10-bit), 1080p30, muted/no audio — or give it any name
   and set `video.src` in `js/config.js`. HEVC/10-bit videos often play on a PC
   but fail on mobile Safari, leaving only the dark fallback background.
2. Keep `video.enabled: true` and `video.loop: true` so it restarts forever.
   Set `enabled: false` to show only the dark gradient.
3. Reload. The video fades in over the dark CSS gradient. A scrim keeps text
   readable.

If a file is missing or cannot play, the page silently falls back to that
gradient — it never shows a broken video box. The video plays even when the OS requests
reduced motion; set `video.respectReducedMotion: true` in `js/config.js` if you
want it hidden instead.

## Live Discord presence

The card is wired to [Lanyard](https://lanyard.rest) — read-only, so there is no
bot token and nothing secret in the page.

Setup:

1. Join the Lanyard Discord server: **https://discord.gg/lanyard**
2. In Discord, enable **Settings → Privacy & Safety → Activity Status**.
3. Your ID (`851394080130203678`) is already set in `js/config.js` under
   `discord.userId`. To use another account, enable Developer Mode and
   right-click your name → Copy User ID, then paste it there.
4. Reload. The card now shows your real avatar, display name, online status dot,
   custom status / activity / Spotify track, public badges, and primary guild tag.

Data refreshes instantly over the Lanyard WebSocket (`discord.liveSync`)
whenever your Discord presence or server tag changes. A REST poll every 15
seconds (`discord.pollSeconds`, with a cache-busting query) is the fallback if
WebSockets are blocked, and the last successful result is cached in
`localStorage`, so the card still shows something while offline. The server tag
is **not hardcoded**: the HTML chip starts empty and hidden, and the text comes
straight from Lanyard's `discord_user.primary_guild.tag` whenever
`identity_enabled: true`. If you change, remove or disable the tag in Discord,
the site follows within one live update (or one REST poll) — no stale
placeholder. Partial WebSocket updates that omit `primary_guild` keep the last
known real tag rather than blanking it. The live tag is shown beside your name
in the presence card as `MRIX` with Discord's real guild-tag badge icon loaded
from the `guild-tag-badges` CDN (lightning icon fallback). The tag is not shown
on the avatar. Before you join Lanyard the API returns `user_not_monitored`;
the console prints the fix.

All three avatars (intro gate, big profile one and the presence card) now sync to your
Discord avatar, link to `https://discord.com/users/851394080130203678`, and show
your equipped decoration. The animated decoration is loaded from Discord's
collectibles CDN with a static PNG fallback; `assets/avatar.svg` is used if the
Discord avatar cannot load or presence is unavailable. Set
`discord.showAvatarDecoration: false` in `js/config.js` if you prefer no ring.

Other card options in `js/config.js`: `liveSync` (set `false` for REST-only),
`showFlags` (currently `false`; set `true` and re-add a flags element to show
public badges), `showGuildBadge` (real CDN badge icon beside the tag),
`preferPrimaryGuildTag` (`true` syncs your real server tag and hides it when
Discord hides it — currently `MRIX`; set `false` to pin the `MRX` chip from the
original design), `customBadge` (only used in pinned mode), and `fallbackStatus`.

## Entry gate

On load, a cinematic full-screen gate covers the page: a black iris vignette with
your **live Discord avatar**, a small moon glyph, and a glitching **Click To
Enter** label. Both the avatar and the text get occasional RGB-split jitter and
chromatic slices (the same bursts as the name, but more frequent). Clicking
anywhere (or pressing `Enter`/`Space`) blurs the avatar into black, opens the iris,
reveals the site and starts the music automatically — the click is the user
gesture browsers require for audio. Reduced-motion visitors skip the animation.
Set `intro.enabled: false` in `js/config.js` to remove the gate, or
`intro.autoplayAudio: false` to keep the gate but leave music paused until you
press play.

## Cursor trail

A desktop-only cursor trail overlays the page: 20 spring-driven white ribbons
follow the mouse pointer. It's synced with the canvas cursor on raiden48.xyz
(the "Canvas" cursor effect from frail.lol), with immediate start and resize
handling. Touch phones/tablets skip it entirely. The normal system cursor stays
visible, and the trail is `pointer-events: none`, so nothing on the page becomes
harder to click.

Tune it under `cursor` in `js/config.js`:

- `enabled` — turn the whole effect on/off.
- `color` — ribbon colour (default `#ffffff`).
- `trails` — ribbon count; higher means a denser glow.
- `size` — nodes per ribbon; higher means a longer tail.
- `friction`, `dampening`, `tension` — spring feel.
- `respectReducedMotion` — set `true` to disable it for visitors who prefer
  reduced motion.

It pauses while the tab is hidden or the window loses focus and resumes on
return.

## Details

- Responsive down to ~360px wide; the player compacts and the bio reflows.
- Cards, pills, social icons, and the player use one transparent white gradient
  glass style — tune `--glass`, `--glass-border`, and `--glass-blur` in
  `css/style.css`.
- Keyboard: `Space` play/pause, `←` / `→` seek 5s, `Home` / `End` jump to the
  start/end of the track when the progress bar is focused.
- `prefers-reduced-motion` disables snow, parallax, and entrance motion; the
  name/entry glitch and video keep playing unless `video.respectReducedMotion`
  is enabled.
- Everything is local except Google Fonts (Inter, Rubik Glitch, JetBrains Mono)
  and the Discord requests to Lanyard / Discord's avatar CDN. Fonts fall back to
  system fonts offline.
