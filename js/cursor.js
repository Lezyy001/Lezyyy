/* ==========================================================================
   Cursor trail
   A spring-based, multi-ribbon canvas trail that follows the pointer.
   Based on the "Canvas" cursor effect from frail.lol.
   Configure it under SITE_CONFIG.cursor in js/config.js.
   ========================================================================== */

(function () {
  "use strict";

  const defaults = {
    enabled: true,
    color: "#ffffff",
    trails: 20,          // number of ribbons (more = denser glow)
    size: 50,            // nodes per ribbon (higher = longer tail)
    friction: 0.5,       // how quickly a ribbon settles
    dampening: 0.25,     // how strongly nodes pull on each other
    tension: 0.98,       // spring falloff along a ribbon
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
  const pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const ribbons = [];
  let frame = 0;
  let started = false;

  function Node() {
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
  }

  function Ribbon(index) {
    this.spring = 0.4 + (index / count) * 0.025;
    this.friction = cfg.friction + Math.random() * 0.01 - 0.002;
    this.nodes = [];
    for (let i = 0; i < nodesPerTrail; i++) {
      const node = new Node();
      node.x = pointer.x;
      node.y = pointer.y;
      this.nodes.push(node);
    }
  }

  Ribbon.prototype.update = function () {
    const nodes = this.nodes;
    let spring = this.spring;
    const head = nodes[0];

    head.vx += (pointer.x - head.x) * spring;
    head.vy += (pointer.y - head.y) * spring;

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (i > 0) {
        const prev = nodes[i - 1];
        node.vx += (prev.x - node.x) * spring;
        node.vy += (prev.y - node.y) * spring;
        node.vx += prev.vx * cfg.dampening;
        node.vy += prev.vy * cfg.dampening;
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

    for (let i = 1, last = nodes.length - 2; i < last; i++) {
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

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function render() {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    ctx.globalCompositeOperation = "screen";
    ctx.strokeStyle = cfg.color;
    ctx.globalAlpha = 0.35;

    for (let i = 0; i < ribbons.length; i++) {
      ctx.lineWidth = 1.6 - (i / count) * 1.2;
      ribbons[i].update();
      ribbons[i].draw();
    }

    frame = window.requestAnimationFrame(render);
  }

  function setPointer(x, y) {
    pointer.x = x;
    pointer.y = y;
    if (started) return;
    started = true;
    for (let i = 0; i < count; i++) ribbons.push(new Ribbon(i));
    frame = window.requestAnimationFrame(render);
  }

  function stop() {
    if (!frame) return;
    window.cancelAnimationFrame(frame);
    frame = 0;
  }

  function start() {
    if (started && !frame && !document.hidden) {
      frame = window.requestAnimationFrame(render);
    }
  }

  window.addEventListener(
    "mousemove",
    function (event) {
      setPointer(event.clientX, event.clientY);
    },
    { passive: true }
  );

  window.addEventListener(
    "touchstart",
    function (event) {
      if (event.touches.length) {
        setPointer(event.touches[0].clientX, event.touches[0].clientY);
      }
    },
    { passive: true }
  );

  window.addEventListener(
    "touchmove",
    function (event) {
      if (event.touches.length) {
        setPointer(event.touches[0].clientX, event.touches[0].clientY);
      }
    },
    { passive: true }
  );

  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("blur", stop);
  window.addEventListener("focus", start);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) stop();
    else start();
  });

  resize();
})();
