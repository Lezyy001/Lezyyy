/* ==========================================================================
   lzyyy — interactions
   ========================================================================== */

(() => {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;

  if (window.SITE_CONFIG?.glitchName === false) root.classList.add("no-glitch");

  /* Icon tooltips. The visible text lives in aria-hidden spans so screen
     readers announce only each control's real label, not a duplicate. */
  const setTip = (host, text) => {
    if (!host) return;
    host.setAttribute("data-tip", text);
    const tip = host.querySelector(".tip");
    if (tip) tip.textContent = text;
  };

  document.querySelectorAll("[data-tip]").forEach((host) => {
    const tip = document.createElement("span");
    tip.className = "tip";
    tip.setAttribute("aria-hidden", "true");
    tip.textContent = host.getAttribute("data-tip") || "";
    host.appendChild(tip);
  });

  /* "More info" slides the gear panel in over the main stage — no new tab. */
  const moreBtn = document.getElementById("moreBtn");
  const moreSlide = document.getElementById("moreSlide");
  const moreBack = document.getElementById("moreBack");

  const setMoreOpen = (open) => {
    document.body.classList.toggle("more-open", open);
    moreBtn?.setAttribute("aria-expanded", String(open));
    moreSlide?.setAttribute("aria-hidden", String(!open));
    (open ? moreBack : moreBtn)?.focus({ preventScroll: true });
  };

  moreBtn?.addEventListener("click", () => setMoreOpen(true));
  moreBack?.addEventListener("click", () => setMoreOpen(false));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && document.body.classList.contains("more-open")) setMoreOpen(false);
  });

  const glitchTargets = document.querySelectorAll(".name, .intro__label, .intro__avatar");
  if (glitchTargets.length && window.SITE_CONFIG?.glitchName !== false) {
    const glitchFrames = ["1", "2", "3"];
    let glitchStep = 0;
    let glitchActive = false;

    const glitchBurst = (element) => {
      if (glitchActive || document.hidden) return;
      if (element.closest(".intro")?.classList.contains("is-hidden")) return;
      glitchActive = true;
      let frame = 0;
      const count = 3 + Math.floor(Math.random() * 3);

      const showFrame = () => {
        element.dataset.glitch = glitchFrames[(glitchStep + frame) % glitchFrames.length];
        frame += 1;
        if (frame < count) {
          window.setTimeout(showFrame, 55);
        } else {
          window.setTimeout(() => {
            delete element.dataset.glitch;
            glitchActive = false;
          }, 80);
        }
      };

      glitchStep += 1;
      showFrame();
    };

    const scheduleGlitch = (element, quick) => {
      window.setTimeout(() => {
        glitchBurst(element);
        scheduleGlitch(element, quick);
      }, quick ? 900 + Math.random() * 1100 : 1800 + Math.random() * 2200);
    };

    glitchTargets.forEach((element) => scheduleGlitch(element, !!element.closest(".intro")));
  }

  /* Keep the intro's chromatic ghost layers on the same image as the real
     avatar, including when Discord swaps in the live CDN URL. */
  const introAvatar = document.getElementById("introAvatar");
  if (introAvatar) {
    const syncAvatarVar = () => {
      const src = introAvatar.currentSrc || introAvatar.src;
      introAvatar.parentElement?.style.setProperty("--avatar", `url("${src}")`);
    };
    introAvatar.addEventListener("load", syncAvatarVar);
    syncAvatarVar();
  }

  /* ------------------------------------------------------------------------
     Entry gate — unlocks audio playback on click
     ------------------------------------------------------------------------ */
  const intro = document.getElementById("intro");
  const enterBtn = document.getElementById("enterBtn");
  const introConfig = window.SITE_CONFIG?.intro ?? {};

  if (intro) {
    if (introConfig.enabled === false) intro.classList.add("is-hidden");

    const enter = () => {
      if (intro.classList.contains("is-hidden") || intro.classList.contains("is-entering")) return;
      intro.classList.add("is-entering");
      intro.setAttribute("aria-hidden", "true");
      document.dispatchEvent(new CustomEvent("site:enter"));

      if (reduceMotion) {
        intro.classList.add("is-hidden");
      } else {
        window.setTimeout(() => intro.classList.add("is-hidden"), 520);
      }
    };

    intro.addEventListener("click", enter);
    enterBtn?.addEventListener("click", (event) => {
      event.stopPropagation();
      enter();
    });

    window.addEventListener("keydown", (event) => {
      if (intro.classList.contains("is-hidden") || intro.classList.contains("is-entering")) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        enter();
      }
    });
  }

  /* ------------------------------------------------------------------------
     Snow / sparkle particles
     ------------------------------------------------------------------------ */
  const canvas = document.getElementById("snow");

  if (canvas && !reduceMotion) {
    const ctx = canvas.getContext("2d");
    let width = 0;
    let height = 0;
    let dpr = 1;
    let flakes = [];
    let last = 0;
    let raf = 0;

    const rand = (min, max) => min + Math.random() * (max - min);

    const makeFlake = (initial = false) => ({
      x: rand(0, width),
      y: initial ? rand(0, height) : rand(-40, -8),
      r: rand(1, 3.1),
      vy: rand(10, 34),
      vx: rand(-6, 6),
      sway: rand(4, 20),
      phase: rand(0, Math.PI * 2),
      alpha: rand(0.32, 0.9),
      star: Math.random() < 0.3,
    });

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.max(34, Math.min(110, Math.round(width / 14)));
      flakes = Array.from({ length: count }, () => makeFlake(true));
    };

    const drawStar = (x, y, size, alpha) => {
      const s = size * 2.3;
      ctx.beginPath();
      ctx.moveTo(x, y - s);
      ctx.quadraticCurveTo(x, y, x + s, y);
      ctx.quadraticCurveTo(x, y, x, y + s);
      ctx.quadraticCurveTo(x, y, x - s, y);
      ctx.quadraticCurveTo(x, y, x, y - s);
      ctx.closePath();
      ctx.fillStyle = `rgba(235, 248, 255, ${alpha})`;
      ctx.fill();
    };

    const tick = (now) => {
      if (!last) last = now;
      const dt = Math.min((now - last) / 1000, 0.06);
      const t = now / 1000;
      last = now;

      ctx.clearRect(0, 0, width, height);

      for (const f of flakes) {
        f.y += f.vy * dt;
        f.x += (f.vx + Math.sin(t * 0.55 + f.phase) * f.sway) * dt;

        if (f.y - 12 > height) {
          Object.assign(f, makeFlake(false));
          f.y = rand(-30, -6);
        }
        if (f.x < -20) f.x = width + 15;
        if (f.x > width + 20) f.x = -15;

        if (f.star) {
          drawStar(f.x, f.y, f.r * 1.5, f.alpha * 0.75);
        } else {
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
          ctx.shadowColor = "rgba(190, 228, 255, 0.9)";
          ctx.shadowBlur = f.r * 4;
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }

      raf = window.requestAnimationFrame(tick);
    };

    const start = () => {
      if (!raf) {
        last = 0;
        raf = window.requestAnimationFrame(tick);
      }
    };
    const stop = () => {
      window.cancelAnimationFrame(raf);
      raf = 0;
    };

    resize();
    start();

    let resizeTimer = 0;
    window.addEventListener("resize", () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(resize, 160);
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stop();
      else start();
    });
  }

  /* ------------------------------------------------------------------------
     Subtle parallax on the background
     ------------------------------------------------------------------------ */
  if (!reduceMotion && window.matchMedia("(pointer: fine)").matches) {
    let targetX = 0;
    let targetY = 0;
    let pending = 0;

    const apply = () => {
      pending = 0;
      root.style.setProperty("--mx", targetX.toFixed(3));
      root.style.setProperty("--my", targetY.toFixed(3));
    };

    window.addEventListener(
      "pointermove",
      (event) => {
        targetX = (event.clientX / window.innerWidth - 0.5) * 2;
        targetY = (event.clientY / window.innerHeight - 0.5) * 2;
        if (!pending) pending = window.requestAnimationFrame(apply);
      },
      { passive: true }
    );
  }

  /* ------------------------------------------------------------------------
     Replaceable background video
     ------------------------------------------------------------------------ */
  const video = document.getElementById("bgVideo");
  const videoConfig = window.SITE_CONFIG?.video ?? {};

  if (video && videoConfig.enabled !== false) {
    const bg = document.querySelector(".bg");
    const videoOff = reduceMotion && videoConfig.respectReducedMotion !== false;
    bg?.classList.toggle("video-off", videoOff);

    video.loop = videoConfig.loop !== false;
    video.muted = true; // required for autoplay on iOS Safari
    video.setAttribute("playsinline", "");
    if (videoConfig.poster) video.poster = videoConfig.poster;

    if (videoConfig.src) {
      const source = video.querySelector("source");
      if (source) {
        source.src = videoConfig.src;
        source.type = videoConfig.type || "video/mp4";
        video.load();
      }
    }

    const reveal = () => {
      video.classList.add("is-ready");
      bg?.classList.add("has-video");
    };

    video.addEventListener("playing", reveal);

    // Autoplay may start before this script runs, so the "playing" event can
    // already be gone. Reveal once a real frame is available either way.
    const maybeReveal = () => {
      if (!video.paused && video.readyState >= 3 && video.currentTime > 0) reveal();
    };
    video.addEventListener("timeupdate", maybeReveal);
    video.addEventListener("loadeddata", maybeReveal);

    video.addEventListener("ended", () => {
      if (videoOff || !video.loop) return;
      video.currentTime = 0;
      video.play().catch(() => {});
    });

    const startPlayback = () => {
      if (!videoOff && video.paused) video.play().catch(() => {});
    };

    video.addEventListener("canplay", startPlayback);

    const handleVideoError = () => {
      video.classList.remove("is-ready");
      bg?.classList.remove("has-video");
    };
    video.addEventListener("error", handleVideoError);
    video.querySelector("source")?.addEventListener("error", handleVideoError);

    if (videoOff) {
      video.pause();
      video.removeAttribute("autoplay");
    } else {
      startPlayback();

      // iOS Safari may reject autoplay until the first tap. Retry on the
      // entry-gate tap (and any first interaction), then stop listening.
      const gestures = ["pointerdown", "touchstart", "click"];
      gestures.forEach((type) => {
        document.addEventListener(type, startPlayback, { passive: true });
      });
      video.addEventListener(
        "playing",
        () => {
          gestures.forEach((type) => {
            document.removeEventListener(type, startPlayback);
          });
        },
        { once: true }
      );
    }

    document.addEventListener("visibilitychange", () => {
      if (videoOff) return;
      if (document.hidden) video.pause();
      else startPlayback();
    });

    maybeReveal();
  }

  /* ------------------------------------------------------------------------
     Music player (visual demo — no audio file required)
     ------------------------------------------------------------------------ */
  const player = document.getElementById("player");
  const playBtn = document.getElementById("playBtn");
  const prevBtn = document.getElementById("prevBtn");
  const nextBtn = document.getElementById("nextBtn");
  const soundBtn = document.getElementById("soundBtn");
  const bar = document.getElementById("bar");
  const fill = document.getElementById("fill");
  const thumb = document.getElementById("thumb");
  const volumeRange = document.getElementById("volumeRange");
  const volumeValue = document.getElementById("volumeValue");
  const muteBtn = document.getElementById("muteBtn");
  const titleEl = document.getElementById("trackTitle");
  const curEl = document.getElementById("curTime");
  const durEl = document.getElementById("durTime");

  if (player && playBtn && bar && fill && thumb && titleEl) {
    const audioEl = document.getElementById("audioEl");
    const audioConfig = window.SITE_CONFIG?.audio ?? {};
    const demoTracks = [
      { title: "I KEEP LEAVING", duration: 35 },
      { title: "STILLLOST", duration: 42 },
      { title: "BLUE HOUR", duration: 51 },
    ];

    let useAudio =
      !!audioEl &&
      audioConfig.enabled !== false &&
      Array.isArray(audioConfig.tracks) &&
      audioConfig.tracks.length > 0;

    let tracks = useAudio
      ? audioConfig.tracks.map((item) => ({
          title: item.title || "Untitled",
          src: item.src || "",
          duration: Number(item.duration) || 0,
        }))
      : demoTracks;

    let index = 0;
    let current = useAudio ? Math.max(0, Number(audioConfig.startAt) || 0) : 7;
    let pendingStart = current;
    let playing = false;
    let lastTs = 0;
    let rafId = 0;
    let dragging = false;
    const failedSrcs = new Set();

    if (useAudio) {
      audioEl.volume = Math.min(1, Math.max(0, Number(audioConfig.volume ?? 0.8)));
      audioEl.preload = "metadata";
      audioEl.loop = audioConfig.loop !== false;
    }

    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

    let currentVolume = useAudio
      ? audioEl.volume
      : clamp(Number(audioConfig.volume ?? 0.8), 0, 1);
    let lastVolume = currentVolume || 0.8;

    const applyVolume = (value) => {
      const next = clamp(Number(value) || 0, 0, 1);
      const pct = Math.round(next * 100);
      currentVolume = next;
      if (next > 0) lastVolume = next;
      if (useAudio) audioEl.volume = next;

      if (volumeRange) {
        volumeRange.value = String(next);
        volumeRange.style.setProperty("--vol", `${pct}%`);
        volumeRange.setAttribute("aria-valuenow", String(next));
        volumeRange.setAttribute("aria-valuetext", `${pct}%`);
      }
      if (volumeValue) volumeValue.textContent = `${pct}%`;

      const muted = next === 0;
      if (muteBtn) {
        muteBtn.classList.toggle("is-muted", muted);
        muteBtn.setAttribute("aria-pressed", String(muted));
        muteBtn.setAttribute("aria-label", muted ? "Unmute" : "Mute");
        setTip(muteBtn, muted ? "Unmute" : "Mute");
      }
    };

    applyVolume(currentVolume);

    const formatTime = (seconds) => {
      const total = Math.max(0, Math.floor(seconds));
      return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
    };

    const track = () => tracks[index];

    const durationOf = () => {
      if (useAudio && Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
        return audioEl.duration;
      }
      return track().duration || 0;
    };

    const render = () => {
      const { title } = track();
      const duration = durationOf();
      const pct = clamp(current / (duration || 1), 0, 1);

      titleEl.textContent = title;
      curEl.textContent = formatTime(current);
      durEl.textContent = formatTime(duration);

      fill.style.width = `${pct * 100}%`;
      thumb.style.left = `${pct * 100}%`;

      bar.setAttribute("aria-valuemax", String(duration || 0));
      bar.setAttribute("aria-valuenow", String(Math.round(current)));
      bar.setAttribute("aria-valuetext", `${formatTime(current)} of ${formatTime(duration)}`);

      player.classList.toggle("is-playing", playing);
      playBtn.setAttribute("aria-pressed", String(playing));
      playBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
      setTip(playBtn, playing ? "Pause" : "Play");

      if (soundBtn) {
        soundBtn.classList.toggle("is-on", playing);
        soundBtn.classList.toggle("is-off", !playing);
        soundBtn.setAttribute("aria-pressed", String(playing));
        soundBtn.setAttribute("aria-label", playing ? "Pause music" : "Play music");
        setTip(soundBtn, playing ? "Pause music" : "Play music");
      }
    };

    const tick = (now) => {
      if (!playing) return;
      if (!lastTs) lastTs = now;

      const dt = Math.min((now - lastTs) / 1000, 0.4);
      lastTs = now;
      current += dt;

      if (useAudio) {
        current = audioEl.currentTime || current;
      } else {
        current += dt;
        if (current >= track().duration) {
          index = (index + 1) % tracks.length;
          current = 0;
        }
      }

      render();
      rafId = window.requestAnimationFrame(tick);
    };

    const setPlaying = (value) => {
      if (value === playing) return;
      playing = value;
      render();

      if (playing) {
        lastTs = 0;
        rafId = window.requestAnimationFrame(tick);
        if (useAudio) {
          audioEl.play().catch(() => {
            playing = false;
            window.cancelAnimationFrame(rafId);
            rafId = 0;
            render();
          });
        }
      } else {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
        if (useAudio) audioEl.pause();
      }
    };

    const toggle = () => setPlaying(!playing);

    const load = (nextIndex) => {
      index = (nextIndex + tracks.length) % tracks.length;
      current = 0;
      pendingStart = 0;
      if (useAudio) {
        const src = track().src;
        if (audioEl.getAttribute("src") !== src) {
          audioEl.src = src;
          audioEl.load();
        }
        try {
          audioEl.currentTime = 0;
        } catch {
          /* metadata may not be ready yet */
        }
      }
      render();
    };

    const setCurrent = (value) => {
      const duration = durationOf();
      current = clamp(value, 0, duration || 0);
      if (useAudio) {
        try {
          audioEl.currentTime = current;
        } catch {
          /* metadata may not be ready yet */
        }
      }
      render();
    };

    const seekTo = (clientX) => {
      const rect = bar.getBoundingClientRect();
      if (!rect.width) return;
      const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
      setCurrent(ratio * durationOf());
    };

    playBtn.addEventListener("click", toggle);
    if (soundBtn) soundBtn.addEventListener("click", toggle);

    volumeRange?.addEventListener("input", () => applyVolume(volumeRange.value));
    muteBtn?.addEventListener("click", () => applyVolume(currentVolume > 0 ? 0 : lastVolume));

    prevBtn?.addEventListener("click", () => {
      if (current > 3) setCurrent(0);
      else load(index - 1);
    });

    nextBtn?.addEventListener("click", () => load(index + 1));

    bar.addEventListener("pointerdown", (event) => {
      dragging = true;
      bar.setPointerCapture?.(event.pointerId);
      seekTo(event.clientX);
    });

    bar.addEventListener("pointermove", (event) => {
      if (dragging) seekTo(event.clientX);
    });

    const endDrag = (event) => {
      if (!dragging) return;
      dragging = false;
      if (bar.hasPointerCapture?.(event.pointerId)) {
        bar.releasePointerCapture(event.pointerId);
      }
    };

    bar.addEventListener("pointerup", endDrag);
    bar.addEventListener("pointercancel", endDrag);

    bar.addEventListener("keydown", (event) => {
      const step = 5;
      if (event.key === "ArrowRight") {
        setCurrent(current + step);
      } else if (event.key === "ArrowLeft") {
        setCurrent(current - step);
      } else if (event.key === "Home") {
        setCurrent(0);
      } else if (event.key === "End") {
        setCurrent(Math.max(0, durationOf() - 0.5));
      } else {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
    });

    window.addEventListener("keydown", (event) => {
      const tag = (event.target.tagName || "").toLowerCase();
      const interactive =
        ["input", "textarea", "select", "button", "a"].includes(tag) ||
        event.target.isContentEditable;

      if (interactive) return;

      if (event.code === "Space") {
        event.preventDefault();
        toggle();
      } else if (event.key === "ArrowRight") {
        setCurrent(current + 5);
      } else if (event.key === "ArrowLeft") {
        setCurrent(current - 5);
      }
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) lastTs = 0;
    });

    if (useAudio) {
      audioEl.addEventListener("loadedmetadata", () => {
        if (pendingStart > 0 && audioEl.currentTime < 1) {
          const at = Math.min(pendingStart, Math.max(0, (audioEl.duration || pendingStart) - 0.5));
          try {
            audioEl.currentTime = at;
          } catch {
            /* ignore */
          }
          current = at;
          pendingStart = 0;
        } else {
          current = audioEl.currentTime || current;
        }
        render();
      });

      audioEl.addEventListener("timeupdate", () => {
        if (dragging) return;
        current = audioEl.currentTime || 0;
        render();
      });

      audioEl.addEventListener("ended", () => {
        if (audioEl.loop) {
          current = 0;
          if (playing) audioEl.play().catch(() => {});
          render();
          return;
        }
        load(index + 1);
        if (playing) audioEl.play().catch(() => {});
      });

      audioEl.addEventListener("error", () => {
        const badSrc = audioEl.getAttribute("src");
        if (badSrc) failedSrcs.add(badSrc);

        const next = tracks.findIndex((item, i) => i > index && !failedSrcs.has(item.src));
        const fallback = next === -1
          ? tracks.findIndex((item) => !failedSrcs.has(item.src))
          : next;

        if (fallback === -1) {
          useAudio = false;
          tracks = demoTracks;
          index = 0;
          current = 7;
          pendingStart = 0;
          playing = false;
          audioEl.pause();
          audioEl.loop = false;
          window.cancelAnimationFrame(rafId);
          rafId = 0;
          console.info("[player] All audio files unavailable — using the visual demo.");
          render();
          return;
        }

        console.info("[player] Skipping unavailable audio file:", badSrc);
        load(fallback);
        if (playing) audioEl.play().catch(() => {});
      });

      audioEl.src = track().src;
      audioEl.load();
    }

    if (introConfig.autoplayAudio !== false) {
      document.addEventListener("site:enter", () => setPlaying(true));
    }

    render();
  }

  /* ------------------------------------------------------------------------
     Avatar fallback (if the artwork cannot be loaded)
     ------------------------------------------------------------------------ */
  document.querySelectorAll(".avatar img").forEach((img) => {
    img.addEventListener("error", () => {
      const fallback = "assets/avatar.svg";
      const failed = img.getAttribute("src");
      if (failed && failed !== fallback) {
        img.dataset.avatarFailed = failed;
        img.src = fallback;
        img.alt = "lzyyy avatar";
      } else {
        img.closest(".avatar")?.classList.add("is-empty");
      }
    });
  });

  document.querySelectorAll(".presence__avatar img").forEach((img) => {
    img.addEventListener("error", () => {
      img.style.display = "none";
    });
  });
})();
