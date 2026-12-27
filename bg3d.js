/* =========================================
   LEZYY — 3D space background
   Lightweight canvas-2D scene with a hand-rolled perspective camera:
   - warp starfield that reacts to pointer + scroll
   - drifting nebula clouds and soft bokeh dust
   - rotating wireframe solids (icosahedron / octahedron) with orbit rings
   - occasional shooting stars
   ========================================= */
(function () {
  "use strict";

  var canvas = document.getElementById("bg-3d");
  if (!canvas) return;
  var ctx = canvas.getContext("2d");
  if (!ctx) return;

  var TAU = Math.PI * 2;
  var reduceQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var reduced = !!(reduceQuery && reduceQuery.matches);

  var W = 0, H = 0, DPR = 1, cx = 0, cy = 0, focal = 1000, minDim = 0;
  var NEAR = 36, FAR = 1500, SPEED = 42;
  var STATIC_T = 7.5;

  var t = 0, last = 0, raf = 0, running = false;
  var pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  var scroll = { y: 0, prev: 0, p: 0, vel: 0, max: 1 };

  var stars = [];
  var dust = [];
  var meteors = [];
  var meteorIn = 3.5;

  var sprites = {};
  var softSprites = {};

  var COLORS = {
    white: "236, 233, 255",
    lavender: "196, 181, 253",
    violet: "167, 139, 250",
    pink: "240, 171, 252",
    cyan: "125, 211, 252"
  };
  var STAR_COLORS = ["white", "white", "white", "lavender", "lavender", "violet", "violet", "pink", "cyan"];
  var DUST_COLORS = ["violet", "pink", "cyan", "lavender", "violet", "pink"];

  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function pick(list) { return list[(Math.random() * list.length) | 0]; }

  /* ---------- glow sprites ---------- */

  function makeSprite(rgb) {
    var size = 64;
    var c = document.createElement("canvas");
    c.width = c.height = size;
    var g = c.getContext("2d");
    var grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.12, "rgba(" + rgb + ",1)");
    grad.addColorStop(0.3, "rgba(" + rgb + ",0.55)");
    grad.addColorStop(0.6, "rgba(" + rgb + ",0.15)");
    grad.addColorStop(1, "rgba(" + rgb + ",0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  function makeSoftSprite(rgb) {
    var size = 96;
    var c = document.createElement("canvas");
    c.width = c.height = size;
    var g = c.getContext("2d");
    var grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, "rgba(" + rgb + ",0.9)");
    grad.addColorStop(0.35, "rgba(" + rgb + ",0.45)");
    grad.addColorStop(0.7, "rgba(" + rgb + ",0.12)");
    grad.addColorStop(1, "rgba(" + rgb + ",0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  function buildSprites() {
    for (var k in COLORS) {
      if (Object.prototype.hasOwnProperty.call(COLORS, k)) {
        sprites[k] = makeSprite(COLORS[k]);
        softSprites[k] = makeSoftSprite(COLORS[k]);
      }
    }
  }

  /* ---------- scene pieces ---------- */

  function makeStars() {
    var count = Math.round(clamp((W * H) / 2200, 200, 760));
    stars = [];
    for (var i = 0; i < count; i++) {
      var z = rand(NEAR + 60, FAR + 240);
      var star = {
        dx: rand(-1, 1) * (W * 0.54 / focal),
        dy: rand(-1, 1) * (H * 0.54 / focal),
        z: z,
        x: 0, y: 0,
        size: rand(0.85, 2.15),
        color: pick(STAR_COLORS),
        alpha: rand(0.5, 1),
        tw: rand(1.1, 3.4),
        ph: rand(0, TAU)
      };
      star.x = star.dx * z;
      star.y = star.dy * z;
      stars.push(star);
    }
  }

  function respawnStar(s) {
    s.z = FAR + rand(0, 240);
    s.dx = rand(-1, 1) * (W * 0.54 / focal);
    s.dy = rand(-1, 1) * (H * 0.54 / focal);
    s.x = s.dx * s.z;
    s.y = s.dy * s.z;
  }

  function makeDust() {
    var count = W < 680 ? 9 : 17;
    dust = [];
    for (var i = 0; i < count; i++) {
      dust.push({
        dx: rand(-1, 1) * (W * 0.58 / focal),
        dy: rand(-1, 1) * (H * 0.58 / focal),
        z: rand(140, 640),
        size: rand(20, 58),
        color: pick(DUST_COLORS),
        alpha: rand(0.05, 0.12),
        ph: rand(0, TAU),
        speed: rand(0.35, 0.8)
      });
    }
  }

  var NEBULAS = [
    { x: 0.16, y: 0.2, r: 0.62, rgb: "104, 58, 232", a: 0.2, fx: 0.05, fy: 0.035, ph: 0.3, depth: 0.5 },
    { x: 0.86, y: 0.34, r: 0.52, rgb: "176, 60, 226", a: 0.14, fx: 0.06, fy: 0.04, ph: 2.1, depth: 0.75 },
    { x: 0.58, y: 0.88, r: 0.6, rgb: "52, 108, 224", a: 0.11, fx: 0.04, fy: 0.05, ph: 4.2, depth: 0.65 },
    { x: 0.08, y: 0.82, r: 0.48, rgb: "142, 70, 232", a: 0.13, fx: 0.055, fy: 0.04, ph: 1.15, depth: 0.85 }
  ];

  /* ---------- wireframe solids ---------- */

  function makeSolid(kind) {
    var verts = [], edges = [], i, j, len, d;
    if (kind === "ico") {
      var P = (1 + Math.sqrt(5)) / 2;
      verts = [
        [-1, P, 0], [1, P, 0], [-1, -P, 0], [1, -P, 0],
        [0, -1, P], [0, 1, P], [0, -1, -P], [0, 1, -P],
        [P, 0, -1], [P, 0, 1], [-P, 0, -1], [-P, 0, 1]
      ];
      for (i = 0; i < verts.length; i++) {
        len = Math.sqrt(verts[i][0] * verts[i][0] + verts[i][1] * verts[i][1] + verts[i][2] * verts[i][2]);
        verts[i] = [verts[i][0] / len, verts[i][1] / len, verts[i][2] / len];
      }
      for (i = 0; i < verts.length; i++) {
        for (j = i + 1; j < verts.length; j++) {
          d = Math.sqrt(
            Math.pow(verts[i][0] - verts[j][0], 2) +
            Math.pow(verts[i][1] - verts[j][1], 2) +
            Math.pow(verts[i][2] - verts[j][2], 2)
          );
          if (d < 1.06) edges.push([i, j]);
        }
      }
    } else {
      verts = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
      for (i = 0; i < verts.length; i++) {
        for (j = i + 1; j < verts.length; j++) {
          if (verts[i][0] * verts[j][0] + verts[i][1] * verts[j][1] + verts[i][2] * verts[j][2] === 0) {
            edges.push([i, j]);
          }
        }
      }
    }
    return { verts: verts, edges: edges };
  }

  var RING = (function () {
    var pts = [], n = 80, tx = 1.08, tz = 0.32;
    var cxt = Math.cos(tx), sxt = Math.sin(tx), czt = Math.cos(tz), szt = Math.sin(tz);
    for (var i = 0; i <= n; i++) {
      var a = (i / n) * TAU;
      var x = Math.cos(a) * 1.5, y = Math.sin(a) * 1.5, z = 0;
      var y1 = y * cxt - z * sxt;
      var z1 = y * sxt + z * cxt;
      var x2 = x * czt - y1 * szt;
      var y2 = x * szt + y1 * czt;
      pts.push([x2, y2, z1]);
    }
    return pts;
  })();

  var SOLIDS = [
    {
      shape: makeSolid("ico"), x: 0.815, y: 0.3, r: 0.185, depth: 0.55,
      sp: [0.16, 0.22, 0.05], tilt: 0.55, color: "violet", glow: "lavender",
      alpha: 0.34, ring: true, ringColor: "cyan", move: 0.34, ph: 0.6, mobile: true
    },
    {
      shape: makeSolid("octa"), x: 0.1, y: 0.8, r: 0.1, depth: 0.85,
      sp: [0.2, 0.28, -0.08], tilt: 0.25, color: "cyan", glow: "cyan",
      alpha: 0.3, ring: true, ringColor: "pink", move: 0.5, ph: 2.3, mobile: true
    },
    {
      shape: makeSolid("ico"), x: 0.24, y: 0.13, r: 0.055, depth: 1.05,
      sp: [-0.24, 0.3, 0.1], tilt: 0.9, color: "pink", glow: "pink",
      alpha: 0.24, ring: false, ringColor: "lavender", move: 0.62, ph: 4.1, mobile: false
    }
  ];

  function makeRot(rx, ry, rz) {
    return {
      cx: Math.cos(rx), sx: Math.sin(rx),
      cy: Math.cos(ry), sy: Math.sin(ry),
      cz: Math.cos(rz), sz: Math.sin(rz)
    };
  }

  function rotXYZ(x, y, z, r) {
    var y1 = y * r.cx - z * r.sx;
    var z1 = y * r.sx + z * r.cx;
    var x2 = x * r.cy + z1 * r.sy;
    var z2 = -x * r.sy + z1 * r.cy;
    var x3 = x2 * r.cz - y1 * r.sz;
    var y3 = x2 * r.sz + y1 * r.cz;
    return [x3, y3, z2];
  }

  /* ---------- sizing ---------- */

  function resize() {
    W = Math.max(320, window.innerWidth || document.documentElement.clientWidth || 1);
    H = Math.max(320, window.innerHeight || document.documentElement.clientHeight || 1);
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    cx = W / 2;
    cy = H / 2;
    minDim = Math.min(W, H);
    focal = Math.max(W * 0.85, H * 0.72);
    scroll.max = Math.max(1, document.documentElement.scrollHeight - H);
    scroll.y = window.scrollY || window.pageYOffset || 0;
    scroll.prev = scroll.y;
    scroll.p = clamp(scroll.y / scroll.max, 0, 1);
    makeStars();
    makeDust();
    if (reduced) drawStatic();
  }

  /* ---------- update ---------- */

  function update(dt) {
    t += dt;

    // Pointer: user input plus a slow idle drift so the camera never dies.
    var idleX = Math.sin(t * 0.17) * 0.12 + Math.sin(t * 0.068) * 0.06;
    var idleY = Math.cos(t * 0.13) * 0.085;
    var fx = clamp(pointer.tx + idleX, -1.25, 1.25);
    var fy = clamp(pointer.ty + idleY, -1.25, 1.25);
    var ease = Math.min(1, dt * 2.6);
    pointer.x += (fx - pointer.x) * ease;
    pointer.y += (fy - pointer.y) * ease;

    // Scroll progress + velocity (drives warp speed and parallax).
    var targetP = clamp(scroll.y / scroll.max, 0, 1);
    scroll.p += (targetP - scroll.p) * Math.min(1, dt * 4);
    var rawV = dt > 0 ? (scroll.y - scroll.prev) / dt : 0;
    scroll.prev = scroll.y;
    scroll.vel += (rawV - scroll.vel) * Math.min(1, dt * 6.5);
    if (Math.abs(scroll.vel) < 1.5) scroll.vel = 0;

    var boost = clamp(Math.abs(scroll.vel) / 1500, 0, 2);
    var zSpeed = SPEED * (1 + boost * 4.6);

    // Stars drift toward the camera.
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      s.z -= zSpeed * dt;
      if (s.z < NEAR) respawnStar(s);
    }

    // Dust drifts slowly toward the camera.
    for (var d = 0; d < dust.length; d++) {
      var p = dust[d];
      p.z -= (10 + boost * 70) * p.speed * dt;
      if (p.z < 90) {
        p.z = rand(520, 700);
        p.dx = rand(-1, 1) * (W * 0.58 / focal);
        p.dy = rand(-1, 1) * (H * 0.58 / focal);
      }
    }

    // Shooting stars (paused while warping).
    if (boost < 0.6) {
      meteorIn -= dt;
      if (meteorIn <= 0) {
        spawnMeteor();
        meteorIn = rand(5.5, 11);
      }
    }
    for (var m = meteors.length - 1; m >= 0; m--) {
      var mt = meteors[m];
      mt.x += mt.vx * dt;
      mt.y += mt.vy * dt;
      mt.life -= dt / mt.max;
      if (mt.life <= 0 || mt.x > W + 260 || mt.y > H + 260) meteors.splice(m, 1);
    }
  }

  function spawnMeteor() {
    var ang = rand(0.42, 0.7);
    var speed = rand(520, 820);
    meteors.push({
      x: rand(-0.05, 0.8) * W,
      y: rand(-0.08, 0.32) * H,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      head: rand(150, 250),
      life: 1,
      max: rand(0.9, 1.45),
      w: rand(1.1, 2.1),
      rgb: Math.random() < 0.5 ? "196, 181, 253" : "240, 171, 252"
    });
  }

  /* ---------- drawing ---------- */

  function camera(yaw, pitch) {
    return {
      cyaw: Math.cos(yaw), syaw: Math.sin(yaw),
      cp: Math.cos(pitch), sp: Math.sin(pitch)
    };
  }

  function drawNebula() {
    ctx.globalCompositeOperation = "lighter";
    var base = Math.max(W, H);
    for (var i = 0; i < NEBULAS.length; i++) {
      var n = NEBULAS[i];
      var nx = n.x * W + Math.sin(t * n.fx * TAU + n.ph) * W * 0.06 - pointer.x * 42 * n.depth;
      var ny = n.y * H + Math.cos(t * n.fy * TAU + n.ph) * H * 0.05 - pointer.y * 30 * n.depth + (scroll.p - 0.5) * H * 0.34 * n.depth;
      var nr = n.r * base * 0.62;
      var grad = ctx.createRadialGradient(nx, ny, 0, nx, ny, nr);
      grad.addColorStop(0, "rgba(" + n.rgb + ", " + n.a + ")");
      grad.addColorStop(0.45, "rgba(" + n.rgb + ", " + (n.a * 0.5) + ")");
      grad.addColorStop(1, "rgba(" + n.rgb + ", 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(nx - nr, ny - nr, nr * 2, nr * 2);
    }
  }

  function drawSolids() {
    ctx.globalCompositeOperation = "lighter";
    for (var i = 0; i < SOLIDS.length; i++) {
      var s = SOLIDS[i];
      if (!s.mobile && W < 680) continue;

      var R = s.r * minDim;
      var ox = s.x * W - pointer.x * 54 * s.depth + Math.sin(t * 0.12 + s.ph) * W * 0.012;
      var oy = s.y * H - pointer.y * 42 * s.depth + Math.cos(t * 0.1 + s.ph) * H * 0.014 + (scroll.p - 0.5) * H * s.move;
      var spin = t + scroll.p * 2.4;
      var rot = makeRot(s.tilt + spin * s.sp[0], spin * s.sp[1], spin * s.sp[2] + s.ph);
      var persp = R * 4.4;
      var rgb = COLORS[s.color];
      var verts = s.shape.verts, edges = s.shape.edges;
      var proj = [];

      for (var v = 0; v < verts.length; v++) {
        var p = rotXYZ(verts[v][0] * R, verts[v][1] * R, verts[v][2] * R, rot);
        var k = persp / (persp + p[2]);
        proj.push({
          x: ox + p[0] * k,
          y: oy + p[1] * k,
          d: clamp(0.5 - p[2] / (2 * R), 0, 1)
        });
      }

      // Edges: soft wide pass + crisp line pass.
      for (var pass = 0; pass < 2; pass++) {
        for (var e = 0; e < edges.length; e++) {
          var a = proj[edges[e][0]];
          var b = proj[edges[e][1]];
          var depth = (a.d + b.d) / 2;
          var alpha = s.alpha * (0.24 + 0.76 * depth);
          if (pass === 0) {
            ctx.strokeStyle = "rgba(" + rgb + ", " + (alpha * 0.16) + ")";
            ctx.lineWidth = 5;
          } else {
            ctx.strokeStyle = "rgba(" + rgb + ", " + alpha + ")";
            ctx.lineWidth = 0.75 + depth;
          }
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }

      // Vertex sparks.
      var glow = sprites[s.glow];
      for (var vv = 0; vv < proj.length; vv++) {
        var pv = proj[vv];
        var dd = 4 + pv.d * 7;
        ctx.globalAlpha = 0.2 + pv.d * 0.6;
        ctx.drawImage(glow, pv.x - dd / 2, pv.y - dd / 2, dd, dd);
      }
      ctx.globalAlpha = 1;

      // Orbit ring.
      if (s.ring) {
        var ringRot = makeRot(s.tilt * 0.4, -spin * (s.sp[1] + 0.07), s.ph * 0.5);
        var ringRgb = COLORS[s.ringColor];
        var ringR = R * 1.06;
        var rp = [];
        for (var rIdx = 0; rIdx < RING.length; rIdx++) {
          var rpnt = rotXYZ(RING[rIdx][0] * ringR, RING[rIdx][1] * ringR, RING[rIdx][2] * ringR, ringRot);
          var rk = persp / (persp + rpnt[2]);
          rp.push({
            x: ox + rpnt[0] * rk,
            y: oy + rpnt[1] * rk,
            d: clamp(0.5 - rpnt[2] / (2.2 * ringR), 0, 1)
          });
        }
        for (var r2 = 0; r2 < rp.length - 1; r2++) {
          var ra = rp[r2], rb = rp[r2 + 1];
          var rd = (ra.d + rb.d) / 2;
          ctx.strokeStyle = "rgba(" + ringRgb + ", " + (s.alpha * 0.5 * (0.16 + 0.84 * rd)) + ")";
          ctx.lineWidth = 0.7 + rd * 0.6;
          ctx.beginPath();
          ctx.moveTo(ra.x, ra.y);
          ctx.lineTo(rb.x, rb.y);
          ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawStars(camP, boost, zSpeed, dt) {
    var cyaw = camP.cyaw, syaw = camP.syaw, cp = camP.cp, sp = camP.sp;
    var tail = Math.min(260, zSpeed * dt * 12 * boost);

    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var x = s.x, y = s.y, z = s.z;

      var x1 = x * cyaw - z * syaw;
      var z1 = x * syaw + z * cyaw;
      var y1 = y * cp - z1 * sp;
      var z2 = y * sp + z1 * cp;
      if (z2 < 14) continue;

      var k = focal / z2;
      var px = cx + x1 * k;
      var py = cy + y1 * k;
      if (px < -90 || px > W + 90 || py < -90 || py > H + 90) continue;

      var nearFade = clamp((z2 - NEAR) / 130, 0, 1);
      var farFade = clamp((FAR + 260 - z2) / 520, 0, 1);
      var tw = 0.74 + 0.26 * Math.sin(t * s.tw + s.ph);
      var alpha = s.alpha * nearFade * farFade * tw;
      if (alpha < 0.015) continue;

      var d = Math.min(96, s.size * k * 6.2);
      var rgb = COLORS[s.color];

      // Motion streak when the page is scrolling fast.
      if (tail > 2) {
        var zp = z + tail;
        var ratio = zp / z;
        var tx = x * ratio, ty = y * ratio;
        var tx1 = tx * cyaw - zp * syaw;
        var tz1 = tx * syaw + zp * cyaw;
        var ty1 = ty * cp - tz1 * sp;
        var tz2 = ty * sp + tz1 * cp;
        if (tz2 > 14) {
          var tk = focal / tz2;
          ctx.globalAlpha = alpha * 0.5;
          ctx.strokeStyle = "rgba(" + rgb + ", 1)";
          ctx.lineWidth = Math.max(0.6, Math.min(2.4, d * 0.16));
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(cx + tx1 * tk, cy + ty1 * tk);
          ctx.stroke();
        }
      }

      ctx.globalAlpha = alpha;
      ctx.drawImage(sprites[s.color], px - d / 2, py - d / 2, d, d);
    }
    ctx.globalAlpha = 1;
  }

  function drawDust(camP) {
    var cyaw = camP.cyaw, syaw = camP.syaw, cp = camP.cp, sp = camP.sp;
    for (var i = 0; i < dust.length; i++) {
      var p = dust[i];
      var x = p.dx * p.z, y = p.dy * p.z, z = p.z;
      var x1 = x * cyaw - z * syaw;
      var z1 = x * syaw + z * cyaw;
      var y1 = y * cp - z1 * sp;
      var z2 = y * sp + z1 * cp;
      if (z2 < 24) continue;
      var k = focal / z2;
      var px = cx + x1 * k;
      var py = cy + y1 * k;
      var dd = clamp(p.size * k * 0.55, 10, 190);
      if (px < -200 || px > W + 200 || py < -200 || py > H + 200) continue;
      var fade = clamp((z2 - 60) / 180, 0, 1) * clamp((760 - z2) / 240, 0, 1);
      var a = p.alpha * fade * (0.72 + 0.28 * Math.sin(t * 0.5 + p.ph));
      if (a < 0.005) continue;
      ctx.globalAlpha = a;
      ctx.drawImage(softSprites[p.color], px - dd / 2, py - dd / 2, dd, dd);
    }
    ctx.globalAlpha = 1;
  }

  function drawMeteors() {
    for (var i = 0; i < meteors.length; i++) {
      var m = meteors[i];
      var speed = Math.sqrt(m.vx * m.vx + m.vy * m.vy) || 1;
      var tx = m.x - (m.vx / speed) * m.head;
      var ty = m.y - (m.vy / speed) * m.head;
      var grad = ctx.createLinearGradient(tx, ty, m.x, m.y);
      var a = Math.pow(clamp(m.life, 0, 1), 1.3);
      grad.addColorStop(0, "rgba(" + m.rgb + ", 0)");
      grad.addColorStop(0.65, "rgba(" + m.rgb + ", " + (a * 0.45) + ")");
      grad.addColorStop(1, "rgba(255, 255, 255, " + (a * 0.95) + ")");
      ctx.strokeStyle = grad;
      ctx.lineWidth = m.w;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();
      var hd = 14 + m.w * 6;
      ctx.globalAlpha = a * 0.85;
      ctx.drawImage(sprites.white, m.x - hd / 2, m.y - hd / 2, hd, hd);
      ctx.globalAlpha = 1;
    }
  }

  function draw(dt) {
    var boost = clamp(Math.abs(scroll.vel) / 1500, 0, 2);
    var zSpeed = SPEED * (1 + boost * 4.6);
    var yaw = pointer.x * 0.115 + Math.sin(t * 0.05) * 0.02 + (scroll.p - 0.5) * -0.05;
    var pitch = pointer.y * 0.085 + (scroll.p - 0.5) * 0.15 + Math.cos(t * 0.04) * 0.015;
    var camP = camera(yaw, pitch);

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);

    drawNebula();
    drawSolids();
    drawStars(camP, boost, zSpeed, dt);
    drawDust(camP);
    drawMeteors();

    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  function drawStatic() {
    t = STATIC_T;
    pointer.x = 0.22;
    pointer.y = -0.08;
    scroll.vel = 0;
    scroll.p = clamp(scroll.y / scroll.max, 0, 1);
    draw(0);
    t = 0;
  }

  /* ---------- loop & events ---------- */

  function frame(now) {
    if (!running) return;
    var dt = (now - last) / 1000;
    last = now;
    if (!(dt > 0)) dt = 1 / 60;
    if (dt > 0.05) dt = 0.05;
    update(dt);
    draw(dt);
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (running || reduced) return;
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  window.addEventListener("pointermove", function (e) {
    if (e.pointerType === "touch") return;
    pointer.tx = (e.clientX / W) * 2 - 1;
    pointer.ty = (e.clientY / H) * 2 - 1;
  }, { passive: true });
  window.addEventListener("blur", function () {
    pointer.tx = 0;
    pointer.ty = 0;
  });
  document.addEventListener("mouseleave", function () {
    pointer.tx = 0;
    pointer.ty = 0;
  });

  window.addEventListener("scroll", function () {
    scroll.y = window.scrollY || window.pageYOffset || 0;
    scroll.max = Math.max(1, document.documentElement.scrollHeight - H);
  }, { passive: true });

  var resizeTimer = 0;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 140);
  });

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) stop();
    else start();
  });

  function onReduceChange() {
    reduced = reduceQuery.matches;
    if (reduced) {
      stop();
      drawStatic();
    } else {
      start();
    }
  }
  if (reduceQuery) {
    if (reduceQuery.addEventListener) reduceQuery.addEventListener("change", onReduceChange);
    else if (reduceQuery.addListener) reduceQuery.addListener(onReduceChange);
  }

  buildSprites();
  resize();
  if (reduced) drawStatic();
  else start();
})();
