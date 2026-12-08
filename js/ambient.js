/**
 * PLANOVA - Ambient Background
 * Soft floating particles + drifting orbs + flowing ribbons.
 * Elegant, visible motion. Respects prefers-reduced-motion.
 */
(function () {
  'use strict';

  var canvas = document.getElementById('ambientCanvas');
  if (!canvas) return;

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduce.matches) return; // keep static CSS orbs only

  var ctx = canvas.getContext('2d');
  var particles = [];
  var blobs = [];
  var ribbons = [];
  var w = 0, h = 0, dpr = 1, raf = null;
  var t0 = 0;
  var mouse = { x: 0, y: 0, tx: 0, ty: 0 };

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function rand(min, max) { return Math.random() * (max - min) + min; }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function createParticles() {
    particles = [];
    var count = Math.min(90, Math.floor((w * h) / 14000));
    count = Math.max(36, count);
    var colors = [
      'rgba(232, 216, 195,',
      'rgba(214, 196, 173,',
      'rgba(255, 251, 245,',
      'rgba(201, 176, 149,',
      'rgba(184, 149, 106,'
    ];
    for (var i = 0; i < count; i++) {
      particles.push({
        x: rand(0, w),
        y: rand(0, h),
        r: rand(1.4, 4.2),
        vx: rand(-0.28, 0.28),
        vy: rand(-0.18, 0.18),
        baseA: rand(0.10, 0.30),
        pulse: rand(0, Math.PI * 2),
        pulseSpeed: rand(0.004, 0.012),
        color: pick(colors),
        drift: rand(0.4, 1.4)
      });
    }
  }

  function createBlobs() {
    blobs = [];
    var specs = [
      { x: 0.15, y: 0.2,  r: 220, color: 'rgba(232, 216, 195,', a: 0.22, dx: 0.18, dy: 0.12, sp: 0.00022 },
      { x: 0.82, y: 0.18, r: 260, color: 'rgba(214, 196, 173,', a: 0.18, dx: 0.14, dy: 0.16, sp: 0.00018 },
      { x: 0.75, y: 0.72, r: 280, color: 'rgba(201, 176, 149,', a: 0.14, dx: 0.16, dy: 0.10, sp: 0.00016 },
      { x: 0.2,  y: 0.78, r: 240, color: 'rgba(240, 228, 210,', a: 0.20, dx: 0.12, dy: 0.14, sp: 0.00020 },
      { x: 0.5,  y: 0.45, r: 180, color: 'rgba(184, 149, 106,', a: 0.07, dx: 0.20, dy: 0.18, sp: 0.00014 }
    ];
    specs.forEach(function(s, i) {
      blobs.push({
        bx: s.x * w, by: s.y * h, r: s.r + rand(-20, 20),
        color: s.color, baseA: s.a,
        dx: s.dx * w * 0.18, dy: s.dy * h * 0.18,
        speed: s.sp * rand(0.8, 1.2),
        phase: rand(0, Math.PI * 2),
        phase2: rand(0, Math.PI * 2),
        stretch: rand(0.85, 1.15)
      });
    });
  }

  function createRibbons() {
    ribbons = [];
    for (var i = 0; i < 4; i++) {
      ribbons.push({
        yBase: (0.2 + i * 0.2) * h,
        amp: rand(28, 70),
        amp2: rand(12, 34),
        len: rand(0.7, 1.2),
        speed: rand(0.00018, 0.00032) * (i % 2 === 0 ? 1 : -1),
        phase: rand(0, Math.PI * 2),
        thick: rand(0.6, 1.4),
        alpha: rand(0.06, 0.13),
        color: i % 2 === 0 ? '184,149,106' : '201,176,149',
        xOff: rand(0, Math.PI * 2)
      });
    }
  }

  function drawBlob(b, time) {
    var cx = b.bx + Math.sin(time * b.speed + b.phase) * b.dx + Math.cos(time * b.speed * 0.7 + b.phase2) * b.dx * 0.35;
    var cy = b.by + Math.cos(time * b.speed * 0.9 + b.phase) * b.dy + Math.sin(time * b.speed * 0.6 + b.phase2) * b.dy * 0.35;
    var r = b.r + Math.sin(time * b.speed * 1.3 + b.phase) * 18;

    var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, b.color + (b.baseA).toFixed(3) + ')');
    g.addColorStop(0.45, b.color + (b.baseA * 0.55).toFixed(3) + ')');
    g.addColorStop(1, b.color + '0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * b.stretch, r / b.stretch, Math.sin(time * b.speed * 0.5 + b.phase) * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawRibbon(rb, time) {
    ctx.save();
    ctx.beginPath();
    var startX = -w * 0.1;
    var endX = w * 1.1;
    var step = 26;
    var t = time * rb.speed;
    for (var x = startX; x <= endX; x += step) {
      var nx = x / w;
      var y = rb.yBase
        + Math.sin(nx * Math.PI * 2 * rb.len + t + rb.phase) * rb.amp
        + Math.sin(nx * Math.PI * 3.2 * rb.len - t * 0.7 + rb.xOff) * rb.amp2;
      if (x === startX) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(' + rb.color + ',' + rb.alpha.toFixed(3) + ')';
    ctx.lineWidth = rb.thick;
    ctx.stroke();

    // soft glow pass
    ctx.strokeStyle = 'rgba(' + rb.color + ',' + (rb.alpha * 0.35).toFixed(3) + ')';
    ctx.lineWidth = rb.thick + 6;
    ctx.stroke();
    ctx.restore();
  }

  function draw(time) {
    ctx.clearRect(0, 0, w, h);

    // soft warm wash
    var g = ctx.createRadialGradient(w * 0.72, h * 0.28, 0, w * 0.72, h * 0.28, Math.max(w, h) * 0.6);
    g.addColorStop(0, 'rgba(244, 234, 220, 0.60)');
    g.addColorStop(0.5, 'rgba(245, 240, 232, 0.14)');
    g.addColorStop(1, 'rgba(245, 240, 232, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    var g2 = ctx.createRadialGradient(w * 0.2, h * 0.75, 0, w * 0.2, h * 0.75, Math.max(w, h) * 0.45);
    g2.addColorStop(0, 'rgba(235, 224, 208, 0.50)');
    g2.addColorStop(1, 'rgba(245, 240, 232, 0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);

    // drifting blobs (the visible "something moving")
    for (var b = 0; b < blobs.length; b++) {
      drawBlob(blobs[b], time);
    }

    // flowing ribbons
    for (var r = 0; r < ribbons.length; r++) {
      drawRibbon(ribbons[r], time);
    }

    // parallax easing
    mouse.x += (mouse.tx - mouse.x) * 0.025;
    mouse.y += (mouse.ty - mouse.y) * 0.025;

    // particles
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      p.pulse += p.pulseSpeed;
      p.x += p.vx + Math.sin(time * 0.00025 + p.pulse) * 0.12 * p.drift;
      p.y += p.vy + Math.cos(time * 0.00022 + p.pulse) * 0.10 * p.drift;

      // wrap
      if (p.x < -14) p.x = w + 14;
      if (p.x > w + 14) p.x = -14;
      if (p.y < -14) p.y = h + 14;
      if (p.y > h + 14) p.y = -14;

      var a = p.baseA + Math.sin(p.pulse) * 0.07;
      if (a < 0.03) a = 0.03;
      var px = p.x + mouse.x * (p.r * 0.8);
      var py = p.y + mouse.y * (p.r * 0.8);

      ctx.beginPath();
      ctx.fillStyle = p.color + a.toFixed(3) + ')';
      ctx.arc(px, py, p.r, 0, Math.PI * 2);
      ctx.fill();

      // glow for larger particles
      if (p.r > 2.6) {
        ctx.beginPath();
        ctx.fillStyle = p.color + (a * 0.28).toFixed(3) + ')';
        ctx.arc(px, py, p.r * 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // a few slow floating sparkles (bigger, clearly moving)
    var sparkleCount = 6;
    for (var s = 0; s < sparkleCount; s++) {
      var sx = (w * (0.1 + s * 0.15) + Math.sin(time * 0.00018 + s * 1.3) * w * 0.08) % (w + 40);
      var sy = (h * (0.15 + (s % 3) * 0.28) + Math.cos(time * 0.00015 + s * 0.9) * h * 0.07);
      if (sx < -20) sx += w + 40;
      var sa = 0.10 + (Math.sin(time * 0.0012 + s) * 0.5 + 0.5) * 0.16;
      var sr = 2.2 + (Math.sin(time * 0.001 + s * 0.7) * 0.5 + 0.5) * 2.2;
      ctx.beginPath();
      ctx.fillStyle = 'rgba(184,149,106,' + sa.toFixed(3) + ')';
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.fillStyle = 'rgba(232,216,195,' + (sa * 0.35).toFixed(3) + ')';
      ctx.arc(sx, sy, sr * 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    raf = window.requestAnimationFrame(draw);
  }

  function onMouse(e) {
    var nx = (e.clientX / w - 0.5);
    var ny = (e.clientY / h - 0.5);
    mouse.tx = nx * 14;
    mouse.ty = ny * 14;
  }

  function onVisibility() {
    if (document.hidden) {
      if (raf) { window.cancelAnimationFrame(raf); raf = null; }
    } else if (!raf) {
      raf = window.requestAnimationFrame(draw);
    }
  }

  function handleResize() {
    resize();
    createParticles();
    createBlobs();
    createRibbons();
  }

  function init() {
    resize();
    createParticles();
    createBlobs();
    createRibbons();
    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('mousemove', onMouse, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    raf = window.requestAnimationFrame(draw);
  }

  // Re-init if reduced-motion preference changes
  try {
    reduce.addEventListener('change', function (e) {
      if (e.matches) {
        if (raf) { window.cancelAnimationFrame(raf); raf = null; }
        ctx.clearRect(0, 0, w, h);
      } else {
        if (!raf) init();
      }
    });
  } catch (err) {
    // older browsers
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
