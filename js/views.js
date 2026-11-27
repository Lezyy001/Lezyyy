/* ==========================================================================
   Page view counter — global total, one count per device.

   Quality features:
     • atomic-ish per-device claim so simultaneous tabs cannot double count
     • BroadcastChannel + storage events keep every open tab in sync
     • request timeout, retries with backoff, and cached offline display
     • live refresh on focus / visibility / interval
     • animated count-up that respects reduced motion

   Configure under SITE_CONFIG.views in js/config.js.
   ========================================================================== */

(() => {
  "use strict";

  const config = window.SITE_CONFIG?.views ?? {};
  if (config.enabled === false) return;

  const label = document.getElementById("viewCount");
  if (!label) return;
  const pill = document.getElementById("viewPill");

  /* ---------------------------------------------------------------- config */
  const prefix = String(config.storageKey || "lzyyy:views");
  const keys = {
    value: `${prefix}:value`,
    counted: `${prefix}:counted`,
    pending: `${prefix}:pending`,
    claim: `${prefix}:claim`,
  };
  const tabId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  const start = Math.max(0, Math.floor(Number(config.startAt) || 0));
  const claimTtl = clamp(config.claimTtlMs, 30_000, 180_000, 90_000);
  const refreshMs = clamp(config.refreshSeconds, 10, 3600, 45) * 1000;
  const timeoutMs = clamp(config.timeoutMs, 1000, 30_000, 6000);
  const retries = clamp(config.maxRetries, 0, 5, 2);
  const base = String(config.api || "https://countapi.mileshilliard.com/api/v1")
    .replace(/\/+$/, "");
  const counterKey = encodeURIComponent(
    String(config.key || "lezyyy-iranort-site-views")
  );
  const globalMode = config.mode !== "local";
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const animate = config.animate !== false && !reducedMotion?.matches;
  const formatter = new Intl.NumberFormat();

  function clamp(value, min, max, fallback) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
  }

  /* --------------------------------------------------------------- storage */
  const store = {
    get(key) {
      try { return window.localStorage.getItem(key); } catch { return null; }
    },
    set(key, value) {
      try {
        if (window.localStorage.getItem(key) !== value) {
          window.localStorage.setItem(key, value);
        }
      } catch { /* storage disabled (private mode / blocked cookies) */ }
    },
    remove(key) {
      try { window.localStorage.removeItem(key); } catch { /* ignore */ }
    },
  };

  const readNumber = (key, fallback) => {
    const number = Number(store.get(key));
    return Number.isFinite(number) && number >= 0 ? Math.floor(number) : fallback;
  };
  const readClaim = () => {
    try { return JSON.parse(store.get(keys.claim) || "null"); } catch { return null; }
  };
  const ownsClaim = () => readClaim()?.id === tabId;

  /* ----------------------------------------------------------------- state */
  let current = readNumber(keys.value, start);
  let displayed = current;
  let counted = store.get(keys.counted) === "1";
  let pending = store.get(keys.pending) === "1";
  let waiting = false;
  let inFlight = false;
  let frame = 0;

  /* -------------------------------------------------------------- rendering */
  const format = (value) => `${formatter.format(value)} ${value === 1 ? "view" : "views"}`;

  const setState = (state) => pill?.setAttribute("data-state", state);

  const bump = () => {
    if (!pill || !animate) return;
    pill.classList.remove("is-bumping");
    void pill.offsetWidth; // restart the animation
    pill.classList.add("is-bumping");
  };

  const paint = (value) => {
    displayed = value;
    const text = format(value);
    label.textContent = text;
    label.setAttribute("aria-label", text);
  };

  function animateTo(target) {
    if (frame) cancelAnimationFrame(frame);
    if (!animate || document.hidden || target === displayed) {
      paint(target);
      return;
    }
    const from = displayed;
    const began = performance.now();
    const duration = Math.min(1200, 500 + Math.abs(target - from) * 45);
    const tick = (now) => {
      const progress = Math.min(1, (now - began) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      paint(Math.round(from + (target - from) * eased));
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        frame = 0;
        paint(target);
      }
    };
    frame = requestAnimationFrame(tick);
  }

  const adopt = (value, { counted: wasCounted = counted, state = "live" } = {}) => {
    const safe = Math.max(0, Math.floor(Number(value) || 0));
    current = Math.max(current, safe);
    store.set(keys.value, String(current));
    counted = wasCounted || counted;
    if (counted) {
      pending = false;
      store.remove(keys.pending);
      store.set(keys.counted, "1");
    }
    setState(state);
    if (safe > displayed) bump();
    animateTo(current);
  };

  /* -------------------------------------------------------------- messaging */
  let channel = null;
  try { channel = new BroadcastChannel(`${prefix}:channel`); } catch { /* unsupported */ }
  const broadcast = (message) => {
    try { channel?.postMessage({ ...message, from: tabId }); } catch { /* ignore */ }
  };

  const releaseClaim = () => {
    if (!ownsClaim()) return;
    store.remove(keys.claim);
    broadcast({ type: "release" });
  };

  const takeClaim = () => {
    store.set(keys.claim, JSON.stringify({ id: tabId, ts: Date.now() }));
    broadcast({ type: "claim" });
  };

  const claimIsFresh = () => {
    const claim = readClaim();
    return !!claim && claim.id !== tabId && Date.now() - Number(claim.ts || 0) < claimTtl;
  };

  /* -------------------------------------------------------------- networking */
  const request = async (action) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`${base}/${action}/${counterKey}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const value = Number(data?.value);
      if (!Number.isFinite(value) || value < 0) throw new Error("Invalid response");
      return Math.floor(value);
    } finally {
      clearTimeout(timer);
    }
  };

  const requestWithRetry = async (action) => {
    let lastError;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try { return await request(action); } catch (error) {
        lastError = error;
        if (attempt < retries) {
          await new Promise((resolve) => setTimeout(resolve, 600 * 2 ** attempt));
        }
      }
    }
    throw lastError;
  };

  /* -------------------------------------------------------------- integrity */
  const finishCount = (value) => {
    counted = true;
    pending = false;
    store.remove(keys.pending);
    store.set(keys.counted, "1");
    releaseClaim();
    adopt(value, { counted: true, state: "live" });
    broadcast({ type: "value", value: current, counted: true });
  };

  const sync = async (hint) => {
    if (!globalMode || inFlight) return;
    inFlight = true;
    try {
      let action = hint || (counted ? "get" : "hit");

      if (!counted && pending && ownsClaim()) {
        // A previous hit may have reached the server without returning a
        // response. Verify before hitting again so a retry cannot double count.
        try {
          const check = await request("get");
          if (check > current) {
            finishCount(check);
            return;
          }
        } catch { /* fall through and retry the hit */ }
        action = "hit";
      }

      const value = action === "hit"
        ? await request("hit")
        : await requestWithRetry("get");

      if (action === "hit") {
        finishCount(value);
      } else {
        // A higher total means another tab on this device already counted.
        if (!counted && value > current) {
          counted = true;
          pending = false;
          store.remove(keys.pending);
          store.set(keys.counted, "1");
          releaseClaim();
        }
        adopt(value, { state: "live" });
        broadcast({ type: "value", value: current, counted });
      }
    } catch {
      // Offline / API down: keep the cached total and try again later.
      setState("cached");
      if (!counted) {
        pending = true;
        store.set(keys.pending, "1");
      }
    } finally {
      inFlight = false;
    }
  };

  /* ------------------------------------------------------------ cross tabs */
  channel?.addEventListener("message", (event) => {
    const message = event.data || {};
    if (message.from === tabId) return;
    if (message.type === "value") {
      adopt(message.value, { counted: message.counted === true });
    } else if (message.type === "claim") {
      waiting = true;
      setState("syncing");
      // If the owning tab disappears, verify with /get and take over.
      setTimeout(() => { if (waiting) sync("get"); }, 1500);
    } else if (message.type === "release" && waiting) {
      waiting = false;
      sync();
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key === keys.value && event.newValue != null) {
      adopt(Number(event.newValue));
    } else if (event.key === keys.counted && event.newValue === "1") {
      counted = true;
      pending = false;
      waiting = false;
      store.remove(keys.pending);
    } else if (event.key === keys.claim && !event.newValue && waiting) {
      waiting = false;
      sync();
    }
  });

  /* ---------------------------------------------------------------- startup */
  paint(current);                       // instant display, no loading flash
  setState(globalMode ? "loading" : "live");

  if (!globalMode) {
    // Legacy per-browser mode: one increment on every page load.
    current += 1;
    store.set(keys.value, String(current));
    paint(current);
    return;
  }

  if (counted) {
    sync("get");                        // refresh an already-counted device
  } else if (claimIsFresh()) {
    // Another tab on this device is handling the hit; wait for its broadcast.
    waiting = true;
    setState("syncing");
    setTimeout(() => { if (waiting) sync("get"); }, 1500);
  } else {
    takeClaim();
    sync();
  }

  /* ------------------------------------------------------------- lifecycle */
  window.setInterval(() => { if (!document.hidden) sync(); }, refreshMs);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(); });
  window.addEventListener("focus", () => sync());
  window.addEventListener("pageshow", (event) => { if (event.persisted) sync(); });
  window.addEventListener("pagehide", releaseClaim);
})();
