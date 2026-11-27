/* ==========================================================================
   Live Discord presence via Lanyard (https://lanyard.rest)
   Read-only, no bot/token required. Configure the user ID in js/config.js.
   ========================================================================== */

(() => {
  "use strict";

  const config = window.SITE_CONFIG?.discord ?? {};
  const card = document.getElementById("presenceCard");
  if (!card) return;

  const el = {
    avatar: document.getElementById("dcAvatar"),
    mainAvatar: document.getElementById("avatarImg"),
    introAvatar: document.getElementById("introAvatar"),
    name: document.getElementById("dcName"),
    status: document.getElementById("dcStatus"),
    statusIcon: document.getElementById("dcStatusIcon"),
    dot: document.getElementById("dcDot"),
    badge: document.getElementById("dcBadge"),
    badgeImg: document.getElementById("dcBadgeImg"),
    badgeIcon: document.querySelector("#dcBadge .badge__icon"),
    badgeText: document.getElementById("dcBadgeText"),
    avatarLink: document.getElementById("avatarLink"),
    presenceAvatarLink: document.getElementById("dcAvatarLink"),
    avatarDeco: document.getElementById("avatarDeco"),
    presenceDeco: document.getElementById("dcDecoration"),
  };

  const FALLBACK_AVATAR = "assets/avatar.svg";
  const FALLBACK_STATUS = config.fallbackStatus || "Offline";

  const STATUS = {
    online: { label: "Online" },
    idle: { label: "Idle" },
    dnd: { label: "Do not disturb" },
    offline: { label: "Offline" },
  };

  const ACTIVITY_VERBS = {
    0: "Playing",
    1: "Streaming",
    2: "Listening to",
    3: "Watching",
    5: "Competing in",
  };

  const ICONS = {
    bolt: '<path d="M13 2 4.5 13.5H11L9.5 22 19 9.5h-6.8L13 2Z"/>',
    star: '<path d="m12 2.6 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9 2.9-6Z"/>',
    shield: '<path d="M12 2.2 4.5 5.2v6.1c0 4.8 3.2 8.9 7.5 10.5 4.3-1.6 7.5-5.7 7.5-10.5V5.2L12 2.2Z"/>',
    bug: '<path d="M12 3a4 4 0 0 0-4 4v1h8V7a4 4 0 0 0-4-4Zm-6 6v2H3v2h3v1c0 3.3 2.7 6 6 6s6-2.7 6-6v-1h3v-2h-3V9H6Zm-3 8h2.2c.6 1.6 1.9 2.8 3.8 3.4V21H7v-2Zm12.8 0H21v2h-5v-.6c1.9-.6 3.2-1.8 3.8-3.4Z"/>',
    heart: '<path d="M12 21s-8.5-5.1-8.5-11A4.7 4.7 0 0 1 12 6.6 4.7 4.7 0 0 1 20.5 10c0 5.9-8.5 11-8.5 11Z"/>',
    sparkle: '<path d="M12 2.5 14.4 9.6 21.5 12l-7.1 2.4L12 21.5 9.6 14.4 2.5 12l7.1-2.4L12 2.5Z"/>',
    code: '<path d="M8.5 7 3 12l5.5 5 1.5-1.5L5.5 12 10 8.5 8.5 7Zm7 0L14 8.5 18.5 12 14 15.5l1.5 1.5L21 12l-5.5-5Z"/>',
  };

  const FLAGS = [
    { bit: 1 << 0, name: "Discord Staff", icon: "shield", color: "#5865f2" },
    { bit: 1 << 1, name: "Partner", icon: "heart", color: "#ff7ac3" },
    { bit: 1 << 2, name: "HypeSquad Events", icon: "sparkle", color: "#f47fff" },
    { bit: 1 << 3, name: "Bug Hunter", icon: "bug", color: "#3ba55d" },
    { bit: 1 << 6, name: "HypeSquad Bravery", icon: "sparkle", color: "#9b84ec" },
    { bit: 1 << 7, name: "HypeSquad Brilliance", icon: "sparkle", color: "#f47fff" },
    { bit: 1 << 8, name: "HypeSquad Balance", icon: "sparkle", color: "#45ddc0" },
    { bit: 1 << 9, name: "Early Supporter", icon: "star", color: "#faa61a" },
    { bit: 1 << 14, name: "Golden Bug Hunter", icon: "bug", color: "#f0b232" },
    { bit: 1 << 17, name: "Early Verified Bot Developer", icon: "code", color: "#5865f2" },
    { bit: 1 << 18, name: "Certified Moderator", icon: "shield", color: "#5865f2" },
    { bit: 1 << 22, name: "Active Developer", icon: "bolt", color: "#3ba55d" },
  ];

  const userId = String(config.userId || "").trim();
  const enabled = config.enabled !== false && /^\d{17,20}$/.test(userId);

  if (!enabled) {
    card.dataset.state = "static";
    return;
  }

  const profileUrl = `https://discord.com/users/${encodeURIComponent(userId)}`;
  for (const link of [el.avatarLink, el.presenceAvatarLink]) {
    if (link) link.href = profileUrl;
  }

  /* ---------------------------------------------------------------------- */

  const decorationTargets = [el.avatarDeco, el.presenceDeco].filter(Boolean);
  let decorationToken = 0;

  const hideDecorations = () => {
    decorationToken += 1;
    for (const node of decorationTargets) {
      node.classList.remove("is-visible");
      node.style.backgroundImage = "";
    }
  };

  const showDecoration = (user) => {
    const data = user?.avatar_decoration_data;
    if (config.showAvatarDecoration === false || !data?.asset || !decorationTargets.length) {
      hideDecorations();
      return;
    }

    const candidates = [];
    if (data.sku_id) {
      const sku = encodeURIComponent(data.sku_id);
      candidates.push(`https://cdn.discordapp.com/media/v1/collectibles-shop/${sku}/animated`);
      candidates.push(`https://cdn.discordapp.com/media/v1/collectibles-shop/${sku}/static`);
    }
    candidates.push(
      `https://cdn.discordapp.com/avatar-decoration-presets/${encodeURIComponent(data.asset)}.png`
    );

    const token = ++decorationToken;
    let index = 0;

    const tryNext = () => {
      if (token !== decorationToken || index >= candidates.length) return;
      const url = candidates[index++];
      const probe = new Image();
      probe.onload = () => {
        if (token !== decorationToken) return;
        for (const node of decorationTargets) {
          node.style.backgroundImage = `url("${url}")`;
          node.classList.add("is-visible");
        }
      };
      probe.onerror = tryNext;
      probe.src = url;
    };

    tryNext();
  };

  const avatarUrl = (user, size = 128) => {
    if (user.avatar) {
      const ext = user.avatar.startsWith("a_") ? "gif" : "png";
      return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${ext}?size=${size}`;
    }
    let index = 0;
    try {
      index = Number(BigInt(user.id) >> 22n) % 6;
    } catch {
      index = 0;
    }
    return `https://cdn.discordapp.com/embed/avatars/${index}.png`;
  };

  const displayName = (user) =>
    user.global_name || user.display_name || user.username || "unknown";

  const statusText = (data) => {
    const activities = Array.isArray(data.activities) ? data.activities : [];

    const custom = activities.find((activity) => activity.type === 4);
    if (custom?.state) {
      const emoji = custom.emoji && !custom.emoji.id && custom.emoji.name
        ? `${custom.emoji.name} `
        : "";
      return { text: `${emoji}${custom.state}`, spotify: false };
    }

    if (data.listening_to_spotify && data.spotify) {
      return {
        text: `Listening to ${data.spotify.song} — ${data.spotify.artist}`,
        spotify: true,
      };
    }

    const activity = activities.find((item) => ACTIVITY_VERBS[item.type]);
    if (activity) {
      return { text: `${ACTIVITY_VERBS[activity.type]} ${activity.name}`, spotify: false };
    }

    return {
      text: STATUS[data.discord_status]?.label || FALLBACK_STATUS,
      spotify: false,
    };
  };

  // Lanyard occasionally sends partial presence updates that omit primary_guild.
  // Keep the last real guild so the tag does not flicker away on those updates;
  // an explicit null / identity_enabled:false still hides it immediately.
  let lastGuild = null;

  const liveGuild = (user) => {
    const guild = user?.primary_guild;
    if (guild === undefined) return lastGuild; // field absent — partial update
    lastGuild = guild && typeof guild === "object" ? guild : null;
    return lastGuild;
  };

  const serverTag = (user) => {
    // In sync mode the tag always comes from Discord's real primary_guild data.
    // customBadge is only used when pinned mode is explicitly requested.
    if (config.preferPrimaryGuildTag === false) return config.customBadge || "";
    const guild = liveGuild(user);
    return guild?.identity_enabled === true && typeof guild.tag === "string"
      ? guild.tag.trim()
      : "";
  };

  const renderGuildBadge = (user) => {
    if (!el.badgeImg || !el.badgeIcon) return;
    const guild = liveGuild(user);
    const canShow = config.showGuildBadge !== false && guild?.identity_enabled === true &&
      guild.identity_guild_id && guild.badge;

    if (canShow) {
      const src = `https://cdn.discordapp.com/guild-tag-badges/${encodeURIComponent(guild.identity_guild_id)}/${encodeURIComponent(guild.badge)}.png?size=16`;
      if (el.badgeImg.dataset.badgeFailed !== src && el.badgeImg.getAttribute("src") !== src) {
        el.badgeImg.src = src;
        delete el.badgeImg.dataset.badgeFailed;
      }
      el.badgeImg.hidden = false;
      el.badgeIcon.hidden = true;
    } else {
      el.badgeImg.hidden = true;
      el.badgeIcon.hidden = false;
    }
  };

  const renderFlags = (publicFlags) => {
    if (!el.flags) return;
    el.flags.textContent = "";
    if (config.showFlags === false || !publicFlags) return;

    const flags = FLAGS.filter((flag) => publicFlags & flag.bit).slice(0, 4);
    for (const flag of flags) {
      const item = document.createElement("span");
      item.className = "flag";
      item.title = flag.name;
      item.setAttribute("role", "img");
      item.setAttribute("aria-label", flag.name);
      item.style.setProperty("--flag", flag.color);
      item.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICONS[flag.icon]}</svg>`;
      el.flags.appendChild(item);
    }
  };

  const render = (data) => {
    if (!data?.discord_user) return;

    const user = data.discord_user;
    const status = STATUS[data.discord_status] ? data.discord_status : "offline";
    const name = displayName(user);

    if (el.name) el.name.textContent = name;

    if (el.dot) {
      el.dot.dataset.status = status;
      el.dot.title = STATUS[status].label;
      el.dot.setAttribute("aria-label", STATUS[status].label);
    }

    const text = statusText(data);
    if (el.status) el.status.textContent = text.text;
    if (el.statusIcon) el.statusIcon.hidden = !text.spotify;

    const tag = serverTag(user);
    if (el.badge) {
      el.badge.hidden = !tag;
      if (el.badgeText) el.badgeText.textContent = tag;
      renderGuildBadge(user);
    }

    renderFlags(Number(user.public_flags) || 0);

    if (el.avatar) {
      const src = avatarUrl(user);
      if (el.avatar.dataset.avatarFailed !== src && el.avatar.getAttribute("src") !== src) {
        el.avatar.src = src;
        el.avatar.alt = "";
      }
    }

    if (el.mainAvatar) {
      const src = avatarUrl(user, 256);
      if (el.mainAvatar.dataset.avatarFailed !== src && el.mainAvatar.getAttribute("src") !== src) {
        el.mainAvatar.src = src;
      }
      el.mainAvatar.alt = `${name} avatar`;
    }

    if (el.introAvatar) {
      const src = avatarUrl(user, 256);
      if (el.introAvatar.dataset.avatarFailed !== src && el.introAvatar.getAttribute("src") !== src) {
        el.introAvatar.src = src;
      }
    }

    showDecoration(user);

    card.dataset.state = "live";
    card.title = `Live Discord presence — ${STATUS[status].label}`;
  };

  /* ---------------------------------------------------------------------- */

  for (const img of [el.avatar, el.introAvatar]) {
    img?.addEventListener("error", () => {
      if (!img.src.endsWith(FALLBACK_AVATAR)) {
        img.dataset.avatarFailed = img.getAttribute("src") || "";
        img.src = FALLBACK_AVATAR;
      }
    });
  }

  el.badgeImg?.addEventListener("error", () => {
    el.badgeImg.dataset.badgeFailed = el.badgeImg.getAttribute("src") || "";
    el.badgeImg.hidden = true;
    if (el.badgeIcon) el.badgeIcon.hidden = false;
  });

  const API = `https://api.lanyard.rest/v1/users/${encodeURIComponent(userId)}`;
  const apiUrl = () => `${API}?_=${Date.now()}`; // bypass stale intermediary caches
  const CACHE_KEY = `lzyyy:presence:${userId}`;
  const CACHE_FRESH = 20_000;
  const CACHE_MAX_AGE = 10 * 60_000;
  const MIN_POLL = 15_000;

  let lastFetch = 0;
  let inFlight = false;
  let timer = 0;

  const readCache = () => {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const entry = JSON.parse(raw);
      if (!entry?.data || Date.now() - entry.time > CACHE_MAX_AGE) return null;
      return entry;
    } catch {
      return null;
    }
  };

  const writeCache = (data) => {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ time: Date.now(), data }));
    } catch {
      /* storage can be unavailable — not a problem */
    }
  };

  const fetchPresence = async () => {
    if (inFlight) return;
    inFlight = true;
    lastFetch = Date.now();

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);

    try {
      const response = await fetch(apiUrl(), {
        signal: controller.signal,
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      const json = await response.json().catch(() => null);

      if (!response.ok || !json?.success || !json.data) {
        const failure = new Error(json?.error?.message || `HTTP ${response.status}`);
        failure.code = json?.error?.code || "";
        throw failure;
      }

      render(json.data);
      writeCache(json.data);
    } catch (error) {
      card.dataset.state = "error";
      const notMonitored = error.code === "user_not_monitored";
      const hint = notMonitored
        ? "Join https://discord.gg/lanyard and enable Activity Status in Discord, then reload."
        : "Check the user ID in js/config.js and your connection, then reload.";
      card.title = "Live Discord presence unavailable — " + hint;
      console.info("[presence] " + hint, error.message);
    } finally {
      window.clearTimeout(timeout);
      inFlight = false;
    }
  };

  /* Lanyard WebSocket — pushes tag/presence changes instantly. REST stays as fallback. */
  let socket = null;
  let heartbeatTimer = 0;
  let reconnectTimer = 0;
  let socketGeneration = 0;
  let reconnectDelay = 5000;

  const clearSocketTimers = () => {
    window.clearInterval(heartbeatTimer);
    heartbeatTimer = 0;
    window.clearTimeout(reconnectTimer);
    reconnectTimer = 0;
  };

  const handleSocketData = (data) => {
    if (!data?.discord_user) return;
    render(data);
    writeCache(data);
    card.dataset.state = "live";
    card.title = `Live Discord presence — ${STATUS[data.discord_status]?.label || "Offline"}`;
  };

  const connectSocket = () => {
    if (config.liveSync === false || typeof WebSocket === "undefined") return;
    const generation = ++socketGeneration;
    clearSocketTimers();

    try {
      socket = new WebSocket("wss://api.lanyard.rest/socket");
    } catch {
      return;
    }

    socket.addEventListener("open", () => {
      if (generation === socketGeneration) reconnectDelay = 5000;
    });

    socket.addEventListener("message", (event) => {
      if (generation !== socketGeneration) return;
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }

      if (msg.op === 1) {
        window.clearInterval(heartbeatTimer);
        const interval = Math.max(1000, Number(msg.d?.heartbeat_interval) || 30000);
        const sendHeartbeat = () => {
          try {
            if (socket?.readyState === WebSocket.OPEN) {
              socket.send(JSON.stringify({ op: 3 }));
            }
          } catch {
            /* socket closed between check and send — close handler reconnects */
          }
        };
        sendHeartbeat();
        heartbeatTimer = window.setInterval(sendHeartbeat, interval);
        try {
          socket.send(JSON.stringify({ op: 2, d: { subscribe_to_id: userId } }));
        } catch {
          /* close handler reconnects */
        }
        return;
      }

      if (msg.op === 0 && (msg.t === "INIT_STATE" || msg.t === "PRESENCE_UPDATE")) {
        const data = msg.d?.discord_user ? msg.d : msg.d?.[userId];
        handleSocketData(data);
      }
    });

    socket.addEventListener("close", () => {
      if (generation !== socketGeneration) return;
      window.clearInterval(heartbeatTimer);
      heartbeatTimer = 0;
      reconnectTimer = window.setTimeout(() => connectSocket(), reconnectDelay);
      reconnectDelay = Math.min(reconnectDelay * 2, 60000);
    });

    socket.addEventListener("error", () => {
      // Let close handle reconnecting; stay quiet on blocked/offline networks.
      if (socket?.readyState === WebSocket.OPEN) socket.close();
    });
  };

  const cached = readCache();
  if (cached?.data) render(cached.data);

  fetchPresence();
  connectSocket();

  const pollMs = Math.max(MIN_POLL, (Number(config.pollSeconds) || 30) * 1000);
  timer = window.setInterval(() => {
    if (!document.hidden) fetchPresence();
  }, pollMs);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && Date.now() - lastFetch > 10_000) fetchPresence();
  });

  window.addEventListener("beforeunload", () => {
    window.clearInterval(timer);
    clearSocketTimers();
    socketGeneration += 1;
    if (socket && socket.readyState === WebSocket.OPEN) socket.close();
  });
})();
