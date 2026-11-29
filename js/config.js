/* ==========================================================================
   Site configuration
   ========================================================================== */

window.SITE_CONFIG = {
  glitchName: true,           // chromatic glitch on the <h1> name and entry text (works with reduced motion)

  /**
   * Page view counter — one count per device, shared globally.
   * Powered by CountAPI (https://countapi.mileshilliard.com), no key/signup.
   * Change `key` to start a fresh global counter.
   */
  views: {
    enabled: true,            // set false to hide the view counter
    mode: "global",           // "global" = shared count, "local" = this browser only
    api: "https://countapi.mileshilliard.com/api/v1",
    key: "lezyyy-iranort-site-views", // unique public counter key
    storageKey: "lzyyy:views", // localStorage prefix used for the device flag + cache
    startAt: 0,               // fallback shown before the API responds
    refreshSeconds: 45,       // refresh the live total this often (10–3600)
    timeoutMs: 6000,          // abort a slow request after this long
    maxRetries: 2,            // retries for read requests (the hit is never blindly retried)
    claimTtlMs: 90000,        // how long another tab owns the one-time hit
    animate: true,            // animated count-up (auto-disabled for reduced motion)
  },

  /**
   * Cursor trail — spring-based ribbons that follow the pointer.
   */
  cursor: {
    enabled: true,            // show the trail on desktop/mouse pointers only
    color: "#ffffff",         // ribbon colour
    trails: 20,               // number of ribbons (more = denser glow)
    size: 50,                 // nodes per ribbon (higher = longer tail)
    friction: 0.5,            // how quickly a ribbon settles
    dampening: 0.25,          // how strongly nodes pull on each other
    tension: 0.98,            // spring falloff along a ribbon
    respectReducedMotion: false, // true disables the trail for reduced-motion users
  },

  intro: {
    enabled: true,            // show the ENTER gate on load
    autoplayAudio: true,      // start music when ENTER is clicked
  },

  /**
   * Live Discord presence — powered by Lanyard (https://lanyard.rest).
   * No bot or token needed, and no client secret is exposed.
   *
   * Setup:
   *   1. Join the Lanyard Discord server: https://discord.gg/lanyard
   *   2. Enable "Activity Status" in Discord → Settings → Privacy & Safety.
   *   3. Copy your Discord user ID
   *      (Settings → Advanced → Developer Mode, then right-click your name → Copy User ID).
   *   4. Paste it into `userId` below and reload.
   *
   * While the ID is empty the card keeps the static placeholder content from index.html.
   */
  discord: {
    enabled: true,
    userId: "851394080130203678", // e.g. "94490510688792576"
    liveSync: true,             // Lanyard WebSocket: instant tag/status sync (REST poll is fallback)
    pollSeconds: 15,            // REST fallback interval when WebSocket is unavailable (minimum 15s)
    showFlags: false,           // show real Discord badges from public_flags (icons beside the tag)
    showAvatarDecoration: true, // show your real animated avatar decoration when equipped
    preferPrimaryGuildTag: true, // sync real server tag; hides when Discord hides it; false pins customBadge
    showGuildBadge: true,       // show the real guild-tag badge icon next to the tag
    customBadge: "MRX",         // only used when preferPrimaryGuildTag is false ("" hides it)
    fallbackStatus: "Something doesn't feel right.",
  },

  /**
   * Full-screen background video.
   * Drop your own file at assets/background.mp4 — it is picked up automatically.
   * Keep it muted, looping and reasonably small (H.264 MP4, 1080p or less).
   * A dark CSS gradient sits underneath as the fallback — no extra image needed.
   *
   * If your file has another name or format, set `src` and `type` below.
   */
  video: {
    enabled: true,
    loop: true,                 // restart automatically when the video ends
    src: "",                    // leave empty to use assets/background.mp4
    type: "video/mp4",
    poster: "",                 // no static poster; dark CSS fallback only
    respectReducedMotion: false, // true hides/pauses video for reduced-motion users
  },

  /**
   * Music player. Drop your files in assets/audio/ and list them below.
   * If a file is missing, the player falls back to the silent visual demo.
   */
  audio: {
    enabled: true,
    loop: true,                 // repeat the current track instead of advancing
    volume: 0.8,                 // starting volume (0–1); slider changes it live
    startAt: 0,                 // seconds to start the first track at
    tracks: [
      { title: "U KEEP LEAVING", src: "assets/audio/01.mp3", duration: 35 },
      // Add more tracks here, e.g.:
      // { title: "STILLLOST", src: "assets/audio/stilllost.mp3", duration: 42 },
    ],
  },
};
