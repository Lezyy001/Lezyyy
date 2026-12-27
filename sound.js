/**
 * Lezyy — synced soundscape
 * A generative Web Audio soundtrack + UI sound effects that follow the site:
 *   - spacey pad chords, sub bass, shimmer arpeggio, soft pulse and reverb
 *   - the chord progression, arpeggio and brightness change per section
 *   - scrolling speeds up a warp wind and opens the filters (pairs with bg3d.js)
 *   - the pointer gently pans the mix
 *   - hover ticks, click chimes, section transitions and a welcome arpeggio
 * No audio files, no libraries. Volume + mute are remembered in localStorage.
 */
(() => {
  "use strict";

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  // ---------- DOM hooks ----------
  const soundWrap = document.getElementById("soundWrap");
  const soundBtn = document.getElementById("soundBtn");
  const volumeRange = document.getElementById("volumeRange");
  const volumeValue = document.getElementById("volumeValue");
  const volumeMute = document.getElementById("volumeMute");

  // ---------- Small helpers ----------
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // ---------- Preferences ----------
  const STORE_KEY = "lezyy-sound-v1";
  const prefs = { volume: 0.65, muted: false };
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORE_KEY) || "null");
    if (saved && typeof saved === "object") {
      if (typeof saved.volume === "number" && isFinite(saved.volume)) prefs.volume = clamp(saved.volume, 0, 1);
      if (typeof saved.muted === "boolean") prefs.muted = saved.muted;
    }
  } catch (err) { /* storage blocked */ }

  let saveTimer = 0;
  const savePrefs = () => {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      try { window.localStorage.setItem(STORE_KEY, JSON.stringify(prefs)); } catch (err) { /* ignore */ }
    }, 180);
  };

  // ---------- Musical constants ----------
  const BPM = 84;
  const BEAT = 60 / BPM;
  const STEP = BEAT / 2;          // eighth note
  const BAR = BEAT * 4;           // one bar (~2.86s)
  const CHORD_LEN = BAR * 2;      // each chord lasts two bars (~5.7s)
  const MASTER_SCALE = 1.55;

  // Each chord: root = sub bass MIDI note, notes = pad voicing (low to high)
  const CHORD_DEFS = {
    dm9:    { root: 38, notes: [50, 53, 57, 60, 64] },
    bbmaj7: { root: 34, notes: [46, 53, 57, 62, 65] },
    fmaj9:  { root: 41, notes: [53, 57, 60, 64, 67] },
    cadd9:  { root: 36, notes: [48, 55, 62, 64, 67] },
    am7:    { root: 33, notes: [45, 52, 55, 60, 64] },
  };
  // Shimmer pool for the arpeggio: chord tones an octave + two octaves up
  Object.keys(CHORD_DEFS).forEach((key) => {
    const c = CHORD_DEFS[key];
    c.name = key;
    c.pool = c.notes.map((n) => n + 12).concat([c.notes[2] + 24, c.notes[4] + 24]);
  });

  // One progression per section: chord changes follow what is on screen
  const PROGS = {
    hero:      [CHORD_DEFS.dm9, CHORD_DEFS.bbmaj7, CHORD_DEFS.fmaj9, CHORD_DEFS.cadd9],
    method:    [CHORD_DEFS.dm9, CHORD_DEFS.cadd9, CHORD_DEFS.bbmaj7, CHORD_DEFS.am7],
    community: [CHORD_DEFS.fmaj9, CHORD_DEFS.cadd9, CHORD_DEFS.dm9, CHORD_DEFS.bbmaj7],
    gear:      [CHORD_DEFS.dm9, CHORD_DEFS.am7, CHORD_DEFS.bbmaj7, CHORD_DEFS.cadd9],
  };

  // Arp patterns: 8 eighth-note steps per bar, -1 = rest, index into chord.pool
  const ARPS = {
    hero: [
      [0, -1, -1, 2, -1, 4, -1, -1],
      [0, -1, 2, -1, -1, 5, -1, 3],
    ],
    method: [
      [0, -1, 2, 1, -1, 3, 2, -1],
      [0, 2, -1, 1, 3, -1, 4, 2],
    ],
    community: [
      [0, 2, 1, 3, -1, 4, 3, 2],
      [1, -1, 2, 4, 3, -1, 5, 3],
    ],
    gear: [
      [0, 1, -1, 2, 3, -1, 2, 4],
      [0, 2, 1, -1, 3, 4, -1, 2],
    ],
  };

  const SECTION_MODES = { aboutme: "hero", method: "method", community: "community", mygear: "gear" };
  const MODE_CUTOFF = { hero: 880, method: 760, community: 1020, gear: 900 };
  const SECTION_CHIME = { hero: [74, 81], method: [74, 76], community: [77, 84], gear: [74, 81, 86] };

  // ---------- Runtime state ----------
  let ctx = null;
  const S = {
    started: false,
    mode: "hero",
    volume: prefs.volume,
    muted: prefs.muted,
    timer: 0,
    nextBar: 0,
    songBar: 0,
    lastY: 0,
    lastT: 0,
    warp: 0,
    vel: 0,
    panX: 0,
    lastHoverEl: null,
    hoverAt: 0,
    introReady: false,
    welcomePlayed: false,
    mutedAt: 0,
  };
  let lastVolume = S.volume > 0.02 ? S.volume : 0.62;

  // Web Audio nodes (created on first start)
  let master, musicBus, scenePan, sfxBus, analyser, levelData;
  let padFilter, padOut, padVerb, arpBus, arpDelay, arpVerb;
  let delayL, delayR, fbA, fbB, delayInput, delayOut, delayVerb;
  let reverb, reverbOut;
  let windSrc, windFilter, windGain, windVerb;
  let sfxDelay, sfxVerb;

  // ---------- Gain helpers ----------
  const targetGain = () => (S.muted ? 0 : Math.pow(S.volume, 1.45) * MASTER_SCALE);
  const audible = () => S.started && !!ctx && ctx.state === "running" && !S.muted && S.volume > 0.001;

  const ensureContext = () => {
    if (ctx) return true;
    try {
      ctx = new AudioCtx({ latencyHint: "playback" });
    } catch (err) {
      try { ctx = new AudioCtx(); } catch (err2) { return false; }
    }
    return true;
  };

  const panNode = (node, value) => {
    if (!ctx.createStereoPanner) return node;
    const p = ctx.createStereoPanner();
    p.pan.value = value;
    node.connect(p);
    return p;
  };

  // ---------- Reverb impulse (decaying stereo noise) ----------
  const makeImpulse = (seconds, decay) => {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const fadeIn = 1 - Math.exp(-i / (rate * 0.012));
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * fadeIn;
      }
    }
    return buf;
  };

  // ---------- Audio graph ----------
  const buildGraph = () => {
    master = ctx.createGain();
    master.gain.value = 0;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 20;
    comp.ratio.value = 3;
    comp.attack.value = 0.008;
    comp.release.value = 0.3;
    master.connect(comp);

    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    levelData = new Uint8Array(analyser.fftSize);
    comp.connect(analyser);
    analyser.connect(ctx.destination);

    // Sound effects
    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.9;
    sfxBus.connect(master);

    // Music bus with gentle pointer panning
    musicBus = ctx.createGain();
    musicBus.gain.value = 0.9;
    scenePan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (scenePan) {
      scenePan.pan.value = 0;
      musicBus.connect(scenePan);
      scenePan.connect(master);
    } else {
      musicBus.connect(master);
    }

    // Reverb
    reverb = ctx.createConvolver();
    reverb.buffer = makeImpulse(3.6, 2.7);
    reverbOut = ctx.createGain();
    reverbOut.gain.value = 0.55;
    reverb.connect(reverbOut);
    reverbOut.connect(musicBus);

    // Pad chain
    padFilter = ctx.createBiquadFilter();
    padFilter.type = "lowpass";
    padFilter.frequency.value = MODE_CUTOFF.hero;
    padFilter.Q.value = 0.6;
    padOut = ctx.createGain();
    padOut.gain.value = 0.85;
    padFilter.connect(padOut);
    padOut.connect(musicBus);
    padVerb = ctx.createGain();
    padVerb.gain.value = 0.5;
    padOut.connect(padVerb);
    padVerb.connect(reverb);

    // Arp chain
    arpBus = ctx.createGain();
    arpBus.gain.value = 0.8;
    arpBus.connect(musicBus);
    arpVerb = ctx.createGain();
    arpVerb.gain.value = 0.55;
    arpBus.connect(arpVerb);
    arpVerb.connect(reverb);

    // Ping-pong delay (dotted eighth / eighth)
    delayInput = ctx.createGain();
    delayL = ctx.createDelay(1.5);
    delayR = ctx.createDelay(1.5);
    delayL.delayTime.value = BEAT * 0.75;
    delayR.delayTime.value = BEAT * 0.5;
    fbA = ctx.createGain();
    fbB = ctx.createGain();
    fbA.gain.value = 0.34;
    fbB.gain.value = 0.32;
    delayOut = ctx.createGain();
    delayOut.gain.value = 0.5;
    delayInput.connect(delayL);
    panNode(delayL, -0.55).connect(delayOut);
    delayL.connect(fbA);
    fbA.connect(delayR);
    panNode(delayR, 0.55).connect(delayOut);
    delayR.connect(fbB);
    fbB.connect(delayL);
    delayOut.connect(musicBus);
    delayVerb = ctx.createGain();
    delayVerb.gain.value = 0.25;
    delayOut.connect(delayVerb);
    delayVerb.connect(reverb);

    arpDelay = ctx.createGain();
    arpDelay.gain.value = 0.4;
    arpBus.connect(arpDelay);
    arpDelay.connect(delayInput);

    // SFX sends
    sfxDelay = ctx.createGain();
    sfxDelay.gain.value = 0.3;
    sfxDelay.connect(delayInput);
    sfxVerb = ctx.createGain();
    sfxVerb.gain.value = 0.35;
    sfxVerb.connect(reverb);

    // Space wind: layered pink-ish noise, gain + pitch follow scroll speed
    const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < nd.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      nd[i] = (b0 + b1 + b2 + w * 0.1848) * 0.3;
    }
    windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 560;
    windFilter.Q.value = 0.65;
    windGain = ctx.createGain();
    windGain.gain.value = 0.06;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(musicBus);
    windVerb = ctx.createGain();
    windVerb.gain.value = 0.45;
    windGain.connect(windVerb);
    windVerb.connect(reverb);
    windSrc.start();
  };

  // ---------- Voices ----------
  function schedulePad(chord, t0) {
    const attack = 2.2;
    const holdEnd = t0 + CHORD_LEN - 1.0;
    const end = t0 + CHORD_LEN + 1.2;
    const pans = [-0.38, 0.3, -0.14, 0.42, 0.08];
    chord.notes.forEach((note, i) => {
      const freq = midiToFreq(note);
      const g = ctx.createGain();
      const peak = i === 0 ? 0.036 : 0.03;
      const rise = t0 + attack + i * 0.12;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, rise);
      g.gain.setValueAtTime(peak, Math.max(rise, holdEnd));
      g.gain.linearRampToValueAtTime(0.0001, end);

      const o1 = ctx.createOscillator();
      o1.type = "sawtooth";
      o1.frequency.value = freq;
      o1.detune.value = -6;
      const o2 = ctx.createOscillator();
      o2.type = "triangle";
      o2.frequency.value = freq;
      o2.detune.value = 6;
      const g2 = ctx.createGain();
      g2.gain.value = 0.6;
      o1.connect(g);
      o2.connect(g2);
      g2.connect(g);

      panNode(g, pans[i % pans.length]).connect(padFilter);
      o1.start(t0);
      o2.start(t0);
      o1.stop(end + 0.05);
      o2.stop(end + 0.05);
    });
  }

  function scheduleSub(root, t0) {
    const freq = midiToFreq(root);
    const end = t0 + CHORD_LEN + 0.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.075, t0 + 1.1);
    g.gain.setValueAtTime(0.075, t0 + CHORD_LEN - 0.5);
    g.gain.linearRampToValueAtTime(0.0001, end);

    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = freq;
    const o2 = ctx.createOscillator();
    o2.type = "triangle";
    o2.frequency.value = freq * 2;
    const g2 = ctx.createGain();
    g2.gain.value = 0.16;
    o.connect(g);
    o2.connect(g2);
    g2.connect(g);
    g.connect(musicBus);
    o.start(t0);
    o2.start(t0);
    o.stop(end + 0.05);
    o2.stop(end + 0.05);
  }

  function scheduleArp(midi, time, mode) {
    const freq = midiToFreq(midi);
    const decay = mode === "hero" ? 1.15 : 0.9;
    const peak = (mode === "hero" ? 0.048 : 0.056) * rand(0.86, 1.06);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(peak, time + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, time + decay);

    const o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.value = freq;
    const o2 = ctx.createOscillator();
    o2.type = "sine";
    o2.frequency.value = freq * 2;
    o2.detune.value = 4;
    const g2 = ctx.createGain();
    g2.gain.value = 0.22;
    o.connect(g);
    o2.connect(g2);
    g2.connect(g);

    panNode(g, clamp((midi - 74) / 22, -0.55, 0.55)).connect(arpBus);
    o.start(time);
    o2.start(time);
    o.stop(time + decay + 0.05);
    o2.stop(time + decay + 0.05);
  }

  function schedulePulse(time, strength) {
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(74, time);
    o.frequency.exponentialRampToValueAtTime(42, time + 0.3);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.065 * strength, time + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.58);
    o.connect(g);
    g.connect(musicBus);
    o.start(time);
    o.stop(time + 0.63);
  }

  function scheduleBar(bar, t) {
    const mode = S.mode;
    const prog = PROGS[mode] || PROGS.hero;
    const chord = prog[Math.floor(bar / 2) % prog.length];
    if (bar % 2 === 0) {
      schedulePad(chord, t);
      scheduleSub(chord.root, t);
    }
    const patterns = ARPS[mode] || ARPS.hero;
    const pattern = patterns[bar % 2];
    for (let step = 0; step < pattern.length; step++) {
      const idx = pattern[step];
      if (idx < 0) continue;
      // hero: leave a little extra air in the second bar
      if (mode === "hero" && bar % 2 === 1 && step === 5) continue;
      scheduleArp(chord.pool[Math.min(idx, chord.pool.length - 1)], t + step * STEP, mode);
    }
    if (mode === "hero") {
      schedulePulse(t, 0.5);
    } else {
      schedulePulse(t, 1);
      schedulePulse(t + STEP * 4, 0.7);
    }
  }

  // ---------- SFX voices ----------
  function chime(freq, time, gain, dur, type, send) {
    if (!ctx) return;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(gain, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    const o = ctx.createOscillator();
    o.type = type || "sine";
    o.frequency.value = freq;
    o.connect(g);
    const out = panNode(g, clamp(Math.log2(freq / 880) * 0.3, -0.4, 0.4));
    out.connect(sfxBus);
    if (send && send > 0) {
      if (sfxDelay) {
        const sd = ctx.createGain();
        sd.gain.value = send;
        out.connect(sd);
        sd.connect(sfxDelay);
      }
      if (sfxVerb) {
        const sv = ctx.createGain();
        sv.gain.value = send;
        out.connect(sv);
        sv.connect(sfxVerb);
      }
    }
    o.start(time);
    o.stop(time + dur + 0.05);
  }

  const HOVER_NOTES = [1174.66, 1318.51, 1567.98, 1760.0, 2093.0]; // D6 E6 G6 A6 C7

  function hoverTick() {
    if (!audible()) return;
    chime(pick(HOVER_NOTES), ctx.currentTime + 0.005, 0.02, 0.09, "sine", 0.12);
  }

  function playClick(el) {
    if (!audible()) return;
    const t = ctx.currentTime + 0.008;
    const cls = el.classList || { contains: () => false };
    if (cls.contains("community-card__cta") || cls.contains("btn")) {
      [74, 81, 86].forEach((m, i) => chime(midiToFreq(m), t + i * 0.055, 0.052 - i * 0.007, 0.55, "sine", 0.5));
    } else if (cls.contains("nav__link")) {
      chime(midiToFreq(76), t, 0.045, 0.32, "triangle", 0.35);
      chime(midiToFreq(83), t + 0.045, 0.035, 0.42, "sine", 0.35);
    } else if (el.id === "back-to-top") {
      chime(midiToFreq(81), t, 0.04, 0.3, "sine", 0.4);
      chime(midiToFreq(74), t + 0.06, 0.045, 0.36, "sine", 0.4);
    } else if (cls.contains("sound") || cls.contains("volume-pop__mute")) {
      // handled by the sound controls themselves
    } else {
      chime(midiToFreq(81), t, 0.045, 0.28, "triangle", 0.3);
      chime(midiToFreq(86), t + 0.05, 0.036, 0.36, "sine", 0.3);
    }
  }

  function playToggleOn() {
    if (!audible()) return;
    const t = ctx.currentTime + 0.01;
    chime(midiToFreq(74), t, 0.045, 0.3, "sine", 0.4);
    chime(midiToFreq(81), t + 0.07, 0.04, 0.45, "sine", 0.4);
  }

  function playVolumeTick(v) {
    if (!ctx || !S.started || S.muted) return;
    chime(520 + v * 900, ctx.currentTime + 0.004, 0.02, 0.06, "sine", 0);
  }

  function playWelcome() {
    if (!audible() || S.welcomePlayed) return;
    S.welcomePlayed = true;
    const t = ctx.currentTime + 0.1;
    const notes = [62, 69, 74, 76, 81, 86]; // D4 A4 D5 E5 A5 D6
    notes.forEach((m, i) => {
      chime(midiToFreq(m), t + i * 0.085, 0.052 - i * 0.004, 1.4, i % 2 ? "sine" : "triangle", 0.55);
    });
  }

  function playSectionChime(mode) {
    if (!audible()) return;
    const t = ctx.currentTime + 0.04;
    const notes = SECTION_CHIME[mode] || SECTION_CHIME.hero;
    notes.forEach((m, i) => chime(midiToFreq(m), t + i * 0.075, 0.03, 1.6, "sine", 0.6));
  }

  // ---------- Scheduler + synced mix ----------
  function tick() {
    if (!ctx || !S.started) return;
    if (document.hidden || ctx.state !== "running") return;
    const now = ctx.currentTime;

    // Look-ahead bar scheduling
    let guard = 0;
    while (S.nextBar < now + 0.55 && guard < 8) {
      scheduleBar(S.songBar, S.nextBar);
      S.songBar += 1;
      S.nextBar += BAR;
      guard += 1;
    }

    // Scroll → warp (mirrors the 3D starfield boost)
    const tNow = performance.now();
    const dt = Math.max(0.016, (tNow - S.lastT) / 1000);
    S.lastT = tNow;
    const y = window.scrollY || window.pageYOffset || 0;
    const rawV = (y - S.lastY) / dt;
    S.lastY = y;
    S.vel += (rawV - S.vel) * Math.min(1, dt * 8);
    const targetWarp = clamp(Math.abs(S.vel) / 2000, 0, 1.4);
    S.warp += (targetWarp - S.warp) * Math.min(1, dt * 6);
    if (S.warp < 0.001) S.warp = 0;

    const cutoff = (MODE_CUTOFF[S.mode] || MODE_CUTOFF.hero) + S.warp * 950 + Math.sin(now * 0.19) * 120;
    padFilter.frequency.setTargetAtTime(cutoff, now, 0.18);
    windFilter.frequency.setTargetAtTime(560 + S.warp * 2100, now, 0.14);
    windGain.gain.setTargetAtTime(0.06 + S.warp * 0.22, now, 0.16);
    if (scenePan) scenePan.pan.setTargetAtTime(S.panX * 0.22, now, 0.3);
  }

  // ---------- Start / controls ----------
  const setPopOpen = (open) => {
    if (soundWrap) soundWrap.classList.toggle("open", open);
    if (soundBtn) soundBtn.setAttribute("aria-expanded", String(open));
  };

  function updateUI() {
    const pct = Math.round(S.volume * 100);
    if (soundBtn) {
      const on = audible();
      soundBtn.classList.toggle("is-off", !on);
      soundBtn.setAttribute("aria-pressed", String(on));
      soundBtn.setAttribute("aria-label", S.muted ? "Unmute sound" : "Sound volume");
    }
    if (volumeRange) {
      if (document.activeElement !== volumeRange) volumeRange.value = String(S.volume);
      volumeRange.style.setProperty("--vol", `${pct}%`);
      volumeRange.setAttribute("aria-valuenow", String(S.volume));
      volumeRange.setAttribute("aria-valuetext", `${pct}%`);
    }
    if (volumeValue) volumeValue.textContent = `${pct}%`;
    if (volumeMute) {
      const off = S.muted || S.volume === 0;
      volumeMute.classList.toggle("is-muted", off);
      volumeMute.setAttribute("aria-pressed", String(off));
      volumeMute.setAttribute("aria-label", off ? "Unmute" : "Mute");
    }
  }

  function start() {
    if (!ensureContext()) return;
    if (!S.started) {
      buildGraph();
      S.started = true;
      S.lastY = window.scrollY || window.pageYOffset || 0;
      S.lastT = performance.now();
      S.nextBar = ctx.currentTime + 0.12;
      S.songBar = 0;
      const now = ctx.currentTime;
      master.gain.setValueAtTime(0.0001, now);
      master.gain.linearRampToValueAtTime(targetGain(), now + 2.4);
      S.timer = window.setInterval(tick, 100);
      tick();
      disarmUnlock();
      maybeWelcome();
    }
    if (ctx.state === "suspended" && !document.hidden) {
      ctx.resume().then(updateUI).catch(() => {});
    } else {
      updateUI();
    }
    window.setTimeout(updateUI, 60);
  }

  function setMuted(next) {
    S.muted = !!next;
    prefs.muted = S.muted;
    savePrefs();
    if (ctx && S.started) {
      if (!S.muted && ctx.state === "suspended" && !document.hidden) ctx.resume().then(updateUI).catch(() => {});
      master.gain.setTargetAtTime(targetGain(), ctx.currentTime, 0.06);
    }
    updateUI();
  }

  function setVolume(v) {
    S.volume = clamp(Number(v) || 0, 0, 1);
    if (S.volume > 0.02) lastVolume = S.volume;
    prefs.volume = S.volume;
    if (S.volume > 0.001 && S.muted) {
      S.muted = false;
      prefs.muted = false;
    }
    savePrefs();
    if (ctx && S.started) {
      if (ctx.state === "suspended" && !document.hidden) ctx.resume().then(updateUI).catch(() => {});
      master.gain.setTargetAtTime(targetGain(), ctx.currentTime, 0.05);
    }
    updateUI();
  }

  // First gesture unlocks audio and fades the soundscape in
  function disarmUnlock() {
    UNLOCK_EVENTS.forEach((evt) => document.removeEventListener(evt, unlock));
  }
  function unlock() {
    start();
  }
  const UNLOCK_EVENTS = ["pointerdown", "keydown", "touchstart", "wheel"];
  const armUnlock = () => {
    if (!S.started) UNLOCK_EVENTS.forEach((evt) => document.addEventListener(evt, unlock, { passive: true }));
  };

  // ---------- Header controls ----------
  if (soundBtn) {
    soundBtn.addEventListener("click", () => {
      const isOpen = !!(soundWrap && soundWrap.classList.contains("open"));
      if (!S.started) start();
      if (S.volume < 0.001) setVolume(lastVolume);
      if (S.muted) {
        setMuted(false);
        playToggleOn();
      }
      if (ctx && ctx.state === "suspended" && !document.hidden) ctx.resume().then(updateUI).catch(() => {});
      setPopOpen(!isOpen);
      updateUI();
    });
  }

  if (volumeRange) {
    volumeRange.addEventListener("input", () => {
      if (!S.started) start();
      setVolume(volumeRange.value);
      const now = performance.now();
      if (now - S.hoverAt > 50) {
        S.hoverAt = now;
        playVolumeTick(S.volume);
      }
    });
  }

  if (volumeMute) {
    volumeMute.addEventListener("click", () => {
      if (!S.started) start();
      const off = S.muted || S.volume < 0.001;
      if (off) {
        if (S.volume < 0.001) setVolume(lastVolume);
        setMuted(false);
        playToggleOn();
      } else {
        setMuted(true);
      }
    });
  }

  document.addEventListener("click", (e) => {
    if (soundWrap && soundWrap.classList.contains("open") && !soundWrap.contains(e.target)) setPopOpen(false);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && soundWrap && soundWrap.classList.contains("open")) {
      setPopOpen(false);
      if (soundBtn) soundBtn.focus();
    }
  });

  // ---------- UI sound effects (delegated) ----------
  const HOVER_SEL = "a, button, .gear-card, .gear-item, .community-card";

  document.addEventListener("pointerover", (e) => {
    if (e.pointerType === "touch") return;
    const el = e.target && e.target.closest ? e.target.closest(HOVER_SEL) : null;
    if (!el || el === S.lastHoverEl) return;
    if (e.relatedTarget && el.contains(e.relatedTarget)) return;
    S.lastHoverEl = el;
    if (soundWrap && soundWrap.contains(el)) return;
    if (performance.now() - S.hoverAt < 55) return;
    S.hoverAt = performance.now();
    hoverTick();
  }, { passive: true });

  document.addEventListener("pointerout", (e) => {
    if (S.lastHoverEl && !(e.relatedTarget && S.lastHoverEl.contains(e.relatedTarget))) S.lastHoverEl = null;
  }, { passive: true });

  document.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (!S.started) return;
    const el = e.target && e.target.closest ? e.target.closest("a, button") : null;
    if (!el) return;
    if (soundWrap && soundWrap.contains(el)) return;
    playClick(el);
  }, { passive: true });

  // Pointer pans the music a little (mirrors bg3d camera parallax)
  window.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    S.panX = clamp((e.clientX / Math.max(1, window.innerWidth)) * 2 - 1, -1, 1);
  }, { passive: true });

  // Pause when hidden, resume when back
  document.addEventListener("visibilitychange", () => {
    if (!ctx || !S.started) return;
    if (document.hidden) {
      ctx.suspend().catch(() => {});
    } else {
      if (!S.muted) ctx.resume().then(updateUI).catch(() => {});
      S.lastY = window.scrollY || window.pageYOffset || 0;
      S.lastT = performance.now();
      S.vel = 0;
      S.warp = 0;
      updateUI();
    }
  });

  // ---------- Section sync ----------
  let sectionsBound = false;
  const bindSections = () => {
    if (sectionsBound || !("IntersectionObserver" in window)) return;
    const targets = Object.keys(SECTION_MODES).map((id) => document.getElementById(id)).filter(Boolean);
    if (!targets.length) return;
    sectionsBound = true;
    let initial = true;
    window.setTimeout(() => { initial = false; }, 900);
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const mode = SECTION_MODES[entry.target.id];
        if (!mode || mode === S.mode) return;
        S.mode = mode;
        if (padFilter && ctx && S.started) {
          padFilter.frequency.setTargetAtTime(MODE_CUTOFF[mode] || 880, ctx.currentTime, 0.5);
        }
        if (!initial) playSectionChime(mode);
      });
    }, { rootMargin: "-42% 0px -52% 0px", threshold: 0 });
    targets.forEach((t) => io.observe(t));
  };

  // ---------- Intro sync (welcome arpeggio on first start / after intro) ----------
  const rootEl = document.documentElement;
  const introFinished = () => !rootEl.classList.contains("intro-pending") || rootEl.classList.contains("intro-ready");
  S.introReady = introFinished();

  function maybeWelcome() {
    if (!S.started || !S.introReady) return;
    if (ctx && ctx.state === "running") playWelcome();
    else window.setTimeout(() => { if (audible()) playWelcome(); }, 280);
  }

  const introObserver = new MutationObserver(() => {
    if (S.introReady) return;
    if (introFinished()) {
      S.introReady = true;
      maybeWelcome();
    }
  });
  introObserver.observe(rootEl, { attributes: true, attributeFilter: ["class"] });
  if (!S.introReady) {
    window.setTimeout(() => {
      if (!S.introReady && introFinished()) {
        S.introReady = true;
        maybeWelcome();
      }
    }, 3800);
  }

  // ---------- Public API ----------
  window.LezyySound = {
    start,
    setVolume,
    setMuted,
    getLevel() {
      if (!analyser || !S.started) return 0;
      analyser.getByteTimeDomainData(levelData);
      let sum = 0;
      for (let i = 0; i < levelData.length; i++) {
        const v = (levelData[i] - 128) / 128;
        sum += v * v;
      }
      return Math.sqrt(sum / levelData.length);
    },
    get state() {
      return {
        started: S.started,
        muted: S.muted,
        volume: S.volume,
        mode: S.mode,
        context: ctx ? ctx.state : "none",
        warp: S.warp,
      };
    },
  };

  // ---------- Boot ----------
  updateUI();
  armUnlock();
  bindSections();
})();

