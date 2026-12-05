// QOrigin live coloring engine — flood-fill coloring on Q's bilevel line art.
// Self-contained: one manifest (window.COLORING_BOOKS), works embedded or standalone.
(function () {
  var cfg = window.COLORING_CONFIG || {};
  var books = cfg.books || [];
  var state = { book: 0, page: 0, color: '#edc44f', undo: [], img: null, mask: null };

  var stage = document.getElementById('stage');
  var colorCanvas = document.getElementById('color-layer');
  var lineCanvas = document.getElementById('line-layer');
  var cctx = colorCanvas.getContext('2d', { willReadFrequently: true });
  var lctx = lineCanvas.getContext('2d', { willReadFrequently: true });
  var titleEl = document.getElementById('page-title');
  var stripEl = document.getElementById('thumbs');
  var bookSel = document.getElementById('book-switch');

  function pageList() { return books[state.book].pages; }
  function pageSrc(p) { return 'assets/coloring/' + books[state.book].id + '/' + p.file; }

  function loadPage() {
    var p = pageList()[state.page];
    state.undo = [];
    var img = new Image();
    img.onload = function () {
      state.img = img;
      [colorCanvas, lineCanvas].forEach(function (c) { c.width = img.naturalWidth; c.height = img.naturalHeight; });
      cctx.fillStyle = '#ffffff'; cctx.fillRect(0, 0, colorCanvas.width, colorCanvas.height);
      lctx.drawImage(img, 0, 0);
      var d = lctx.getImageData(0, 0, lineCanvas.width, lineCanvas.height).data;
      var mask = new Uint8Array(lineCanvas.width * lineCanvas.height);
      for (var i = 0; i < mask.length; i++) mask[i] = d[i * 4] < 128 ? 1 : 0;
      state.mask = mask;
      titleEl.textContent = books[state.book].name + ' — ' + p.title;
      markThumbs();
    };
    img.src = pageSrc(p);
  }

  function markThumbs() {
    Array.prototype.forEach.call(stripEl.children, function (el, i) {
      el.classList.toggle('active', i === state.page);
    });
  }

  function buildThumbs() {
    stripEl.innerHTML = '';
    pageList().forEach(function (p, i) {
      var b = document.createElement('button');
      b.className = 'thumb'; b.type = 'button'; b.setAttribute('aria-label', p.title);
      var im = document.createElement('img'); im.src = pageSrc(p); im.alt = p.title; im.loading = 'lazy';
      b.appendChild(im);
      b.addEventListener('click', function () { state.page = i; loadPage(); });
      stripEl.appendChild(b);
    });
  }

  function buildBooks() {
    if (!bookSel) return;
    if (books.length < 2) { bookSel.style.display = 'none'; return; }
    books.forEach(function (bk, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = bk.name; b.className = 'book-btn' + (i === 0 ? ' active' : '');
      b.addEventListener('click', function () {
        state.book = i; state.page = 0;
        Array.prototype.forEach.call(bookSel.children, function (el, j) { el.classList.toggle('active', j === i); });
        buildThumbs(); loadPage();
      });
      bookSel.appendChild(b);
    });
  }

  // Scanline flood fill on the color layer, bounded by line pixels and by
  // any color different from the tapped point's current color.
  function floodFill(sx, sy, fillRGB) {
    var w = colorCanvas.width, h = colorCanvas.height;
    if (sx < 0 || sy < 0 || sx >= w || sy >= h) return;
    if (state.mask[sy * w + sx]) return;
    var imgData = cctx.getImageData(0, 0, w, h);
    var d = imgData.data;
    var si = (sy * w + sx) * 4;
    var tr = d[si], tg = d[si + 1], tb = d[si + 2];
    if (tr === fillRGB[0] && tg === fillRGB[1] && tb === fillRGB[2]) return;
    var stack = [[sx, sy]];
    var seen = new Uint8Array(w * h);
    function isTarget(x, y) {
      var idx = y * w + x;
      if (state.mask[idx]) return false;
      var o = idx * 4;
      return d[o] === tr && d[o + 1] === tg && d[o + 2] === tb;
    }
    while (stack.length) {
      var pt = stack.pop(), x = pt[0], y = pt[1];
      if (!isTarget(x, y) || seen[y * w + x]) continue;
      var x0 = x; while (x0 > 0 && isTarget(x0 - 1, y) && !seen[y * w + x0 - 1]) x0--;
      var x1 = x; while (x1 < w - 1 && isTarget(x1 + 1, y) && !seen[y * w + x1 + 1]) x1++;
      for (var cx = x0; cx <= x1; cx++) {
        var idx2 = y * w + cx, o2 = idx2 * 4;
        d[o2] = fillRGB[0]; d[o2 + 1] = fillRGB[1]; d[o2 + 2] = fillRGB[2]; d[o2 + 3] = 255;
        seen[idx2] = 1;
        if (y > 0 && isTarget(cx, y - 1)) stack.push([cx, y - 1]);
        if (y < h - 1 && isTarget(cx, y + 1)) stack.push([cx, y + 1]);
      }
    }
    pushUndo(imgData, true);
    cctx.putImageData(imgData, 0, 0);
  }

  var pendingUndo = null;
  function pushUndo(imgData, isPost) {
    // Snapshot the state BEFORE the fill: captured by caller pattern —
    // we store the pre-fill image on pointerdown instead (see tap handler).
    if (isPost && pendingUndo) {
      state.undo.push(pendingUndo);
      if (state.undo.length > 15) state.undo.shift();
      pendingUndo = null;
    }
  }

  function hexToRgb(hex) {
    var n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function tapHandler(e) {
    if (!state.img) return;
    var rect = lineCanvas.getBoundingClientRect();
    var src = (e.touches && e.touches[0]) || e;
    var x = Math.floor((src.clientX - rect.left) * (lineCanvas.width / rect.width));
    var y = Math.floor((src.clientY - rect.top) * (lineCanvas.height / rect.height));
    if (state.mask && state.mask[y * lineCanvas.width + x]) return;
    pendingUndo = cctx.getImageData(0, 0, colorCanvas.width, colorCanvas.height);
    floodFill(x, y, hexToRgb(state.color));
    e.preventDefault();
  }
  lineCanvas.addEventListener('pointerdown', tapHandler);

  function buildPalette() {
    var pal = document.getElementById('palette');
    (cfg.palette || []).forEach(function (hex, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'swatch' + (i === 0 ? ' active' : '');
      b.style.background = hex; b.setAttribute('aria-label', 'Color ' + hex);
      b.addEventListener('click', function () {
        state.color = hex;
        Array.prototype.forEach.call(pal.querySelectorAll('.swatch'), function (s) { s.classList.remove('active'); });
        b.classList.add('active');
      });
      if (i === 0) state.color = hex;
      pal.appendChild(b);
    });
    var custom = document.getElementById('custom-color');
    if (custom) custom.addEventListener('input', function () { state.color = custom.value; });
  }

  function composite() {
    var out = document.createElement('canvas');
    out.width = colorCanvas.width; out.height = colorCanvas.height;
    var octx = out.getContext('2d');
    octx.drawImage(colorCanvas, 0, 0);
    octx.globalCompositeOperation = 'multiply';
    octx.drawImage(lineCanvas, 0, 0);
    return out;
  }

  document.getElementById('undo').addEventListener('click', function () {
    var prev = state.undo.pop();
    if (prev) cctx.putImageData(prev, 0, 0);
  });
  document.getElementById('reset').addEventListener('click', function () {
    if (!state.img) return;
    if (!window.confirm('Clear this page and start over?')) return;
    state.undo.push(cctx.getImageData(0, 0, colorCanvas.width, colorCanvas.height));
    cctx.fillStyle = '#ffffff'; cctx.fillRect(0, 0, colorCanvas.width, colorCanvas.height);
  });
  document.getElementById('save').addEventListener('click', function () {
    var out = composite();
    out.toBlob(function (blob) {
      var file = new File([blob], 'qorigin-coloring.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: 'My QOrigin coloring page' }).catch(function () {});
      } else {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = 'qorigin-coloring.png'; a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      }
    }, 'image/png');
  });
  var prevBtn = document.getElementById('prev'), nextBtn = document.getElementById('next');
  if (prevBtn) prevBtn.addEventListener('click', function () { if (state.page > 0) { state.page--; loadPage(); } });
  if (nextBtn) nextBtn.addEventListener('click', function () { if (state.page < pageList().length - 1) { state.page++; loadPage(); } });

  buildBooks(); buildPalette(); buildThumbs(); loadPage();
})();
