/* ==========================================================================
   Cursor trail — synced with the canvas cursor on raiden48.xyz
   Spring-linked ribbons follow the pointer through a full-screen canvas.
   Configure it under SITE_CONFIG.cursor in js/config.js.
   ========================================================================== */

(function () {
  "use strict";

  const defaults = {
    enabled: true,
    color: "#ffffff",
    trails: 20,
    size: 50,
    friction: 0.5,
    dampening: 0.25,
    tension: 0.98,
    respectReducedMotion: false,
  };

  const cfg = Object.assign(
    {},
    defaults,
    (window.SITE_CONFIG && window.SITE_CONFIG.cursor) || {}
  );

  const canvas = document.getElementById("cursorTrail");
  if (!cfg.enabled || !canvas || !canvas.getContext) return;
  if (
    cfg.respectReducedMotion &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const count = Math.max(1, Math.floor(cfg.trails));
  const nodesPerTrail = Math.max(2, Math.floor(cfg.size));
  let width = 0;
  let height = 0;
  let dpr = 1;
  let pointerSeen = false;
  let running = false;
  let frame = 0;

  const pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const ribbons = [];

  function viewportSize() {
    return {
      width: Math.max(
        1,
        window.innerWidth ||
          document.documentElement.clientWidth ||
          window.visualViewport?.width ||
          1
      ),
      height: Math.max(
        1,
        window.innerHeight ||
          document.documentElement.clientHeight ||
          window.visualViewport?.height ||
          1
      ),
    };
  }

  function resize() {
    const next = viewportSize();
    const scaleX = width ? next.width / width : 1;
    const scaleY = height ? next.height / height : 1;

    width = next.width;
    height = next.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ribbons.forEach((ribbon) => {
      ribbon.nodes.forEach((node) => {
        node.x *= scaleX;
        node.y *= scaleY;
        node.vx *= scaleX;
        node.vy *= scaleY;
      });
    });

    if (pointerSeen) {
      pointer.x = Math.min(width, Math.max(0, pointer.x * scaleX));
      pointer.y = Math.min(height, Math.max(0, pointer.y * scaleY));
    } else {
      pointer.x = width / 2;
      pointer.y = height / 2;
    }
  }

  function makeNode() {
    return { x: pointer.x, y: pointer.y, vx: 0, vy: 0 };
  }

  function Ribbon(index) {
    this.spring = 0.4 + (index / count) * 0.025 + 0.1 * Math.random() - 0.02;
    this.friction = cfg.friction + 0.01 * Math.random() - 0.002;
    this.nodes = [];
    for (let i = 0; i < nodesPerTrail; i += 1) this.nodes.push(makeNode());
  }

  Ribbon.prototype.update = function () {
    let spring = this.spring;
    const nodes = this.nodes;
    const head = nodes[0];

    head.vx += (pointer.x - head.x) * spring;
    head.vy += (pointer.y - head.y) * spring;

    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i];
      if (i > 0) {
        const previous = nodes[i - 1];
        node.vx += (previous.x - node.x) * spring;
        node.vy += (previous.y - node.y) * spring;
        node.vx += previous.vx * cfg.dampening;
        node.vy += previous.vy * cfg.dampening;
      }
      node.vx *= this.friction;
      node.vy *= this.friction;
      node.x += node.vx;
      node.y += node.vy;
      spring *= cfg.tension;
    }
  };

  Ribbon.prototype.draw = function () {
    const nodes = this.nodes;
    ctx.beginPath();
    ctx.moveTo(nodes[0].x, nodes[0].y);

    for (let i = 1, secondLast = nodes.length - 2; i < secondLast; i += 1) {
      const node = nodes[i];
      const next = nodes[i + 1];
      ctx.quadraticCurveTo(
        node.x,
        node.y,
        (node.x + next.x) / 2,
        (node.y + next.y) / 2
      );
    }

    const a = nodes[nodes.length - 2];
    const b = nodes[nodes.length - 1];
    ctx.quadraticCurveTo(a.x, a.y, b.x, b.y);
    ctx.stroke();
    ctx.closePath();
  };

  function render() {
    if (!running) return;

    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = "screen";
    ctx.strokeStyle = cfg.color;

    for (let i = 0; i < ribbons.length; i += 1) {
      const ribbon = ribbons[i];
      ribbon.update();
      ctx.lineWidth = 1.6 - (i / count) * 1.2;
      ctx.globalAlpha = 0.35;
      ribbon.draw();
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    frame = window.requestAnimationFrame(render);
  }

  function setPointer(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    pointer.x = x;
    pointer.y = y;
    pointerSeen = true;
  }

  function setPointerEvent(event) {
    setPointer(Number(event.clientX), Number(event.clientY));
  }

  function setTouchPointer(event) {
    const touch = event.touches?.[0] || event.changedTouches?.[0];
    if (touch) setPointer(touch.clientX, touch.clientY);
  }

  function start() {
    if (!ribbons.length) {
      for (let i = 0; i < count; i += 1) ribbons.push(new Ribbon(i));
    }
    if (running) return;
    running = true;
    if (!frame) frame = window.requestAnimationFrame(render);
  }

  function pause() {
    running = false;
    if (frame) {
      window.cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  function resume() {
    if (!running && ribbons.length) start();
  }

  window.addEventListener("pointermove", setPointerEvent, { passive: true });
  window.addEventListener("pointerdown", setPointerEvent, { passive: true });
  window.addEventListener("pointerover", setPointerEvent, { passive: true });
  window.addEventListener("mousemove", setPointerEvent, { passive: true });
  window.addEventListener("touchstart", setTouchPointer, { passive: true });
  window.addEventListener("touchmove", setTouchPointer, { passive: true });

  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("orientationchange", resize, { passive: true });
  window.visualViewport?.addEventListener("resize", resize, { passive: true });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
    else resume();
  });
  window.addEventListener("focus", resume);
  window.addEventListener("blur", pause);

  resize();
  start();
})();
