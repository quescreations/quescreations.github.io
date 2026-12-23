/* QOrigin Studios — LIVE PASS (2026-12-05 redesign, Q's ruling: "alive, not basic")
   The motion layer that replaced the drip: live 7:19 PM Chicago countdown,
   films that play in view and rest off screen, sections that ignite on
   scroll, count-up stats, feed-rail controls, app-bar shadow.
   No libraries, no external requests. Honors prefers-reduced-motion. */
(function () {
  'use strict';

  /* ---------- pure time math: next 7:19 PM in America/Chicago ---------- */
  var TZ = 'America/Chicago';
  function chicagoParts(ms) {
    var parts = new Intl.DateTimeFormat('en-US', {
      timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    }).formatToParts(new Date(ms));
    var o = {};
    for (var i = 0; i < parts.length; i++) o[parts[i].type] = parts[i].value;
    if (o.hour === '24') o.hour = '00';
    return o;
  }
  function nextDropMs(nowMs) {
    var p = chicagoParts(nowMs);
    var wallNow = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
    var offset = wallNow - Math.floor(nowMs / 1000) * 1000;
    var targetWall = Date.UTC(+p.year, +p.month - 1, +p.day, 19, 19, 0);
    if (wallNow >= targetWall) targetWall += 86400000;
    return targetWall - offset;
  }
  if (typeof document === 'undefined') return;

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasIO = typeof window.IntersectionObserver === 'function';

  /* ---------- live countdown (text only — runs even for reduced motion) - */
  var cdEls = document.querySelectorAll('[data-countdown]');
  if (cdEls.length) {
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var tick = function () {
      var now = Date.now();
      var diff = Math.max(0, Math.floor((nextDropMs(now) - now) / 1000));
      var txt = pad(Math.floor(diff / 3600)) + ':' +
                pad(Math.floor(diff % 3600 / 60)) + ':' + pad(diff % 60);
      for (var i = 0; i < cdEls.length; i++) {
        var t = cdEls[i].querySelector('.cd-time');
        if (t) t.textContent = txt;
      }
    };
    tick();
    window.setInterval(tick, 250);
  }

  /* ---------- app bar shadow on scroll ------------------------------------ */
  var nav = document.querySelector('.site-nav');
  if (nav) {
    var onScroll = function () { nav.classList.toggle('scrolled', window.scrollY > 12); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---------- films play in view, rest off screen --------------------------
     Rise cards (beside their pencil pages), feed cards, rail films.
     Reduced-motion visitors keep manual control. */
  var markPlaying = function (v) {
    var card = v.closest('.rise-card');
    if (!card) return;
    var sync = function () { card.classList.toggle('alive-playing', !v.paused && !v.ended); };
    v.addEventListener('play', sync);
    v.addEventListener('pause', sync);
  };
  document.querySelectorAll('.rise-card video').forEach(function (v) {
    v.loop = true;
    markPlaying(v);
    /* load the first frame only when the card nears the screen */
    if (hasIO && v.preload === 'none') {
      var vio = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) { v.preload = 'metadata'; vio.disconnect(); }
        });
      }, { rootMargin: '600px' });
      vio.observe(v);
    }
  });
  if (!reduced && hasIO) {
    var playIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var v = e.target.querySelector('video');
        if (!v) return;
        if (e.isIntersecting) { var p = v.play(); if (p) p.catch(function () {}); }
        else if (!v.paused) v.pause();
      });
    }, { threshold: 0.35 });
    document.querySelectorAll('.rise-card, .feed-card').forEach(function (c) { playIO.observe(c); });
  }

  /* ---------- sections ignite on scroll ------------------------------------ */
  if (!reduced && hasIO) {
    document.documentElement.classList.add('live-js');
    var revealEls = document.querySelectorAll(
      'main .section, main section.hero, main .doors, .zone-tile, .tier-card, .feed-card');
    var rio = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); rio.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0 });
    revealEls.forEach(function (el, i) {
      el.classList.add('rv');
      el.style.transitionDelay = (i % 4) * 60 + 'ms';
      rio.observe(el);
    });

    /* ---------- count-up stats --------------------------------------------- */
    var animateCount = function (el) {
      var target = parseInt(el.getAttribute('data-countup') || el.textContent, 10);
      if (!isFinite(target)) return;
      var start = null, dur = 1200;
      var step = function (ts) {
        if (!start) start = ts;
        var k = Math.min(1, (ts - start) / dur);
        el.textContent = String(Math.round(target * (1 - Math.pow(1 - k, 3))));
        if (k < 1) window.requestAnimationFrame(step);
      };
      window.requestAnimationFrame(step);
    };
    var cio = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { animateCount(e.target); cio.unobserve(e.target); }
      });
    }, { threshold: 0.4 });
    document.querySelectorAll('.stat strong, [data-countup]').forEach(function (el) {
      el.setAttribute('data-countup', el.getAttribute('data-countup') ||
        el.textContent.replace(/[^0-9]/g, ''));
      el.textContent = '0';
      cio.observe(el);
    });
  }

  /* ---------- feed rail controls -------------------------------------------- */
  document.querySelectorAll('[data-rail]').forEach(function (wrap) {
    var rail = wrap.querySelector('.rail');
    if (!rail) return;
    var prev = wrap.querySelector('[data-rail-prev]');
    var next = wrap.querySelector('[data-rail-next]');
    var step = function () { return Math.max(240, rail.clientWidth * 0.8); };
    if (prev) prev.addEventListener('click', function () { rail.scrollBy({ left: -step(), behavior: 'smooth' }); });
    if (next) next.addEventListener('click', function () { rail.scrollBy({ left: step(), behavior: 'smooth' }); });
  });
})();

/* ---------- molten gold lava background (Q's ruling, 2026-12-06) ----------
   A slow lava field + gold drips drifting behind every page that loads
   live.js. Transparent canvas over the black page base; sections wear
   translucent glass (live.css) so the melt glows through. Pauses when the
   tab hides; reduced motion gets one still frame. */
(function () {
  /* skip link: keyboard + screen-reader visitors jump straight to the headline */
  if (!document.querySelector('.skip-link')) {
    var h1 = document.querySelector('h1');
    if (h1) {
      h1.setAttribute('tabindex', '-1');
      var skip = document.createElement('a');
      skip.className = 'skip-link';
      skip.href = '#';
      skip.textContent = 'Skip to content';
      skip.addEventListener('click', function (e) { e.preventDefault(); h1.focus(); h1.scrollIntoView(); });
      document.body.insertBefore(skip, document.body.firstChild);
    }
  }
  if (document.getElementById('lava-bg')) return;
  var canvas = document.createElement('canvas');
  canvas.id = 'lava-bg';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(canvas, document.body.firstChild);
  var ctx = canvas.getContext('2d');
  if (!ctx) return;
  var W = 0, H = 0, blobs = [], drips = [], t0 = Date.now();
  var GOLD = ['246,201,69', '237,196,79', '255,181,46', '224,138,0', '255,217,94'];
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function size() {
    var iw = window.innerWidth || 390, ih = window.innerHeight || 844;
    canvas.width = Math.max(300, Math.floor(Math.min(iw, 880) / 2));
    canvas.height = Math.max(300, Math.floor(canvas.width * ih / iw));
    W = canvas.width; H = canvas.height;
  }
  function seed() {
    blobs = [];
    for (var i = 0; i < 9; i++) {
      blobs.push({
        x: Math.random(), y: Math.random(),
        r: 0.14 + Math.random() * 0.24,
        ph: Math.random() * 6.283, ps: 0.05 + Math.random() * 0.09,
        vy: -(0.0035 + Math.random() * 0.008),
        c: GOLD[i % GOLD.length]
      });
    }
  }
  function blob(b, t) {
    var x = (b.x + Math.sin(t * b.ps + b.ph) * 0.03) * W;
    var y = b.y * H, r = b.r * W * (1 + Math.sin(t * b.ps * 1.7 + b.ph) * 0.08);
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(' + b.c + ',0.55)');
    g.addColorStop(0.55, 'rgba(' + b.c + ',0.22)');
    g.addColorStop(1, 'rgba(' + b.c + ',0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
  }
  function drip(d) {
    var x = d.x * W, y = d.y * H, len = d.len * H, wdt = Math.max(2.5, W * 0.008);
    var g = ctx.createLinearGradient(x, y - len, x, y);
    g.addColorStop(0, 'rgba(255,217,94,0)');
    g.addColorStop(0.75, 'rgba(255,201,69,0.5)');
    g.addColorStop(1, 'rgba(255,224,130,0.95)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y - len / 2, wdt, len / 2, 0, 0, 6.2832);
    ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, wdt * 1.5, 0, 6.2832); ctx.fill();
  }
  function pool(t) {
    var y = H * 0.99, r = W * (0.75 + Math.sin(t * 0.11) * 0.05);
    var g = ctx.createRadialGradient(W / 2, y, 0, W / 2, y, r);
    g.addColorStop(0, 'rgba(255,181,46,0.34)');
    g.addColorStop(1, 'rgba(255,181,46,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(W / 2, y, r, H * 0.16, 0, 0, 6.2832); ctx.fill();
  }
  function frame() {
    var t = (Date.now() - t0) / 1000;
    ctx.clearRect(0, 0, W, H);
    var i;
    for (i = 0; i < blobs.length; i++) {
      var b = blobs[i];
      b.y += b.vy * 0.016;
      if (b.y < -0.3) { b.y = 1.3; b.x = Math.random(); }
      blob(b, t);
    }
    pool(t);
    if (Math.random() < 0.006 && drips.length < 3) {
      drips.push({ x: 0.06 + Math.random() * 0.88, y: -0.05, len: 0.10 + Math.random() * 0.10, v: 0.028 + Math.random() * 0.03 });
    }
    drips = drips.filter(function (d) { d.y += d.v * 0.016; return d.y < 1.15; });
    for (i = 0; i < drips.length; i++) drip(drips[i]);
  }
  size(); seed();
  if (reduced) { frame(); return; }
  var last = 0;
  (function loop(now) {
    requestAnimationFrame(loop);
    if (document.hidden || now - last < 33) return;
    last = now; frame();
  })(0);
  var rsz;
  window.addEventListener('resize', function () {
    clearTimeout(rsz); rsz = setTimeout(function () { size(); }, 200);
  });
})();
