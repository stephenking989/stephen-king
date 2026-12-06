/* Shared pieces for the Hampton deck and the audience page:
   model list, accuracy statistics, the site map, the checkpoint panel and the charts.
   All numbers come from window.HAMPTON (checkpoints) and are computed here, never typed in. */
(function () {
  'use strict';
  var HC = {};
  var NS = 'http://www.w3.org/2000/svg';

  HC.MODELS = [
    { key: 'A', name: 'Model A', craft: 'DJI Mavic Mini', how: 'Litchi grid, GCPs tagged by hand' },
    { key: 'B', name: 'Model B', craft: 'DJI Mini 4 Pro', how: 'manual flight, GCPs tagged by hand' }
  ];
  HC.STRATA = { GR: 'short grass', GV: 'gravel driveway / road', ST: 'within 3 m of a structure', BS: 'bare soil' };
  HC.TARGET = { H: 0.05, V: 0.10 };
  HC.model = function (k) { return HC.MODELS.filter(function (m) { return m.key === k; })[0]; };
  HC.color = function (k) { return getComputedStyle(document.documentElement).getPropertyValue('--m-' + k).trim() || '#888'; };

  HC.data = null;
  HC.init = function (data) {
    HC.data = data;
    HC.E0 = data.origin[0]; HC.N0 = data.origin[1]; HC.Z0 = data.origin[2];
    HC.ext = data.extent; // [Emin, Nmin, Emax, Nmax]
    HC.nva = data.points.filter(function (p) { return p.t === 'NVA'; });
    HC.vva = data.points.filter(function (p) { return p.t === 'VVA'; });
    HC.byId = {};
    data.points.forEach(function (p) { HC.byId[p.id] = p; });
  };

  // residuals for one point and model. Horizontal and NVA vertical: the checkpoint picks.
  HC.res = function (p, m) {
    var r = p[m] || {};
    var o = { dE: r.dE, dN: r.dN, dZ: r.dZ };
    if (p.t === 'VVA') o = { dE: null, dN: null, dZ: p.dtm ? p.dtm[m] : null };
    if (o.dE != null && o.dN != null) o.dH = Math.hypot(o.dE, o.dN);
    return o;
  };
  HC.inSet = function (p, set) {
    if (p.t !== 'NVA' || !p.use) return false;
    return set === 'sample' ? p.smp === 1 : true;
  };
  function rms(a) { return a.length ? Math.sqrt(a.reduce(function (s, x) { return s + x * x; }, 0) / a.length) : NaN; }
  function mean(a) { return a.length ? a.reduce(function (s, x) { return s + x; }, 0) / a.length : NaN; }
  HC.rms = rms; HC.mean = mean;
  HC.stats = function (m, set) {
    var se = HC.data.surveyError, dE = [], dN = [], dZ = [], dH = [];
    HC.nva.forEach(function (p) {
      if (!HC.inSet(p, set)) return;
      var r = HC.res(p, m);
      if (r.dE != null && r.dN != null) { dE.push(r.dE); dN.push(r.dN); dH.push(r.dH); }
      if (r.dZ != null) dZ.push(r.dZ);
    });
    var h = Math.hypot(rms(dE), rms(dN)), v = rms(dZ);
    return {
      nH: dE.length, nV: dZ.length,
      rmseE: rms(dE), rmseN: rms(dN), rmseH: h, rmseV: v,
      repH: Math.hypot(h, se.H), repV: Math.hypot(v, se.V),
      meanE: mean(dE), meanN: mean(dN), meanZ: mean(dZ),
      maxH: Math.max.apply(null, dH), maxZ: Math.max.apply(null, dZ.map(Math.abs))
    };
  };
  HC.vvaStats = function (m) {
    var z = HC.vva.map(function (p) { return p.dtm ? p.dtm[m] : null; }).filter(function (v) { return v != null; });
    var a = z.map(Math.abs).sort(function (x, y) { return x - y; });
    var k = Math.ceil(0.95 * a.length) - 1;
    return { n: z.length, rmse: rms(z), mean: mean(z), p95: a[Math.max(0, k)] };
  };
  HC.cm = function (v, d) { return (v == null || isNaN(v)) ? '–' : (v * 100).toFixed(d == null ? 1 : d); };
  HC.scm = function (v, d) { if (v == null || isNaN(v)) return '–'; var s = (v * 100).toFixed(d == null ? 1 : d); return (v > 0 ? '+' : (v < 0 ? '−' : '')) + s.replace('-', ''); };

  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  HC.svgEl = el;

  /* ---------- site map: an image layer with checkpoint markers ---------- */
  HC.SiteMap = function (container, opts) {
    var self = this;
    this.opts = opts || {};
    this.c = container;
    this.model = this.opts.model || 'B';
    this.set = this.opts.set || 'sample';
    this.exag = this.opts.exag || 250;
    this.selected = null;
    var W = HC.ext[2] - HC.ext[0], H = HC.ext[3] - HC.ext[1];
    this.W = W; this.H = H;
    this.vb = [0, 0, W, H];
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'sitemap', role: 'img', 'aria-label': 'Site map with GCPs and checkpoints' }, container);
    this.svg = svg;
    var defs = el('defs', {}, svg);
    var mk = el('marker', { id: 'arrowhead-' + (HC._mapN = (HC._mapN || 0) + 1), viewBox: '0 0 10 10', refX: '7', refY: '5', markerWidth: '4', markerHeight: '4', orient: 'auto-start-reverse' }, defs);
    el('path', { d: 'M0,0 L10,5 L0,10 z', fill: 'context-stroke' }, mk);
    this.arrowId = mk.id;
    this.img = el('image', { x: 0, y: 0, width: W, height: H, preserveAspectRatio: 'none' }, svg);
    this.gScale = el('g', {}, svg);
    this.gVec = el('g', { class: 'vectors' }, svg);
    this.gPts = el('g', { class: 'pts' }, svg);
    this.setLayer(this.opts.layer || this.model + '_ortho');
    this._draw();
    this._bindZoom();
  };
  HC.SiteMap.prototype.xy = function (E, N) { return [E - HC.ext[0], HC.ext[3] - N]; };
  HC.SiteMap.prototype.setLayer = function (name) {
    this.layer = name;
    this.img.setAttribute('href', (this.opts.imgBase || 'img/') + name + '.webp');
  };
  HC.SiteMap.prototype.setModel = function (m) { this.model = m; this._draw(); };
  HC.SiteMap.prototype.setSet = function (s) { this.set = s; this._draw(); };
  HC.SiteMap.prototype.select = function (id) { this.selected = id; this._draw(); };
  HC.SiteMap.prototype._r = function () { return Math.max(0.45, 1.05 * this.vb[2] / this.W); };
  HC.SiteMap.prototype._draw = function () {
    var self = this, g = this.gPts, gv = this.gVec, r = this._r();
    while (g.firstChild) g.removeChild(g.firstChild);
    while (gv.firstChild) gv.removeChild(gv.firstChild);
    var col = HC.color(this.model);
    // GCPs
    HC.data.gcp.forEach(function (c) {
      var p = self.xy(c.E, c.N), s = r * 1.5;
      var t = el('polygon', { points: [p[0], p[1] - s, p[0] + s * 0.9, p[1] + s * 0.7, p[0] - s * 0.9, p[1] + s * 0.7].join(' '), class: 'gcp', 'stroke-width': r * 0.35 }, g);
      el('title', {}, t).textContent = 'GCP ' + c.id + ' (control, not a checkpoint)';
    });
    var showVva = this.opts.showVva !== false;
    HC.data.points.forEach(function (p) {
      if (p.t === 'VVA' && !showVva) return;
      var q = self.xy(p.E, p.N), res = HC.res(p, self.model);
      var inS = p.t === 'NVA' && HC.inSet(p, self.set);
      if (p.t === 'NVA' && res.dE != null && inS) {
        el('line', { x1: q[0], y1: q[1], x2: q[0] + res.dE * self.exag, y2: q[1] - res.dN * self.exag, stroke: col, 'stroke-width': r * 0.45, 'marker-end': 'url(#' + self.arrowId + ')', 'stroke-linecap': 'round' }, gv);
      }
      if (res.dZ != null && inS) {
        var len = res.dZ * self.exag * 0.4;
        el('line', { x1: q[0] + r * 1.4, y1: q[1], x2: q[0] + r * 1.4, y2: q[1] - len, stroke: col, 'stroke-width': r * 0.7, 'stroke-linecap': 'butt', opacity: 0.95 }, gv);
      }
      var cls = 'cp ' + p.t.toLowerCase() + (inS ? ' in' : ' out') + (p.use === 0 && p.t === 'NVA' ? ' excl' : '') + (self.selected === p.id ? ' sel' : '');
      var c = el(p.t === 'VVA' ? 'rect' : 'circle', p.t === 'VVA' ? { x: q[0] - r * 0.75, y: q[1] - r * 0.75, width: r * 1.5, height: r * 1.5, class: cls, 'stroke-width': r * 0.3 } : { cx: q[0], cy: q[1], r: r * (inS ? 0.95 : 0.7), class: cls, 'stroke-width': r * 0.3 }, g);
      el('title', {}, c).textContent = p.t + ' ' + p.id;
      var hit = el('circle', { cx: q[0], cy: q[1], r: r * 2.4, class: 'hit', 'data-id': p.id }, g);
      hit.addEventListener('click', function (e) { e.stopPropagation(); self.select(p.id); if (self.opts.onSelect) self.opts.onSelect(p.id); });
      el('title', {}, hit).textContent = p.t + ' ' + p.id + (p.mark ? ' (mark ' + p.mark + ')' : '');
    });
    // scale bar: 10 m
    while (this.gScale.firstChild) this.gScale.removeChild(this.gScale.firstChild);
    var vb = this.vb, len = vb[2] > 60 ? 20 : (vb[2] > 25 ? 10 : 5), x0 = vb[0] + vb[2] * 0.04, y0 = vb[1] + vb[3] * 0.95, th = vb[3] / 150;
    el('rect', { x: x0, y: y0 - th, width: len, height: th, class: 'scalebar' }, this.gScale);
    var t = el('text', { x: x0, y: y0 - th * 2.2, class: 'scaletext', 'font-size': vb[3] / 34 }, this.gScale);
    t.textContent = len + ' m';
    var n = el('text', { x: vb[0] + vb[2] * 0.95, y: vb[1] + vb[3] * 0.08, class: 'scaletext', 'text-anchor': 'end', 'font-size': vb[3] / 26 }, this.gScale);
    n.textContent = 'N ↑';
  };
  HC.SiteMap.prototype._setVb = function (vb) {
    var W = this.W, H = this.H;
    vb[2] = Math.max(8, Math.min(W, vb[2])); vb[3] = vb[2] * H / W;
    vb[0] = Math.max(-W * 0.1, Math.min(W * 1.1 - vb[2], vb[0]));
    vb[1] = Math.max(-H * 0.1, Math.min(H * 1.1 - vb[3], vb[1]));
    this.vb = vb; this.svg.setAttribute('viewBox', vb.join(' '));
    this._draw();
  };
  HC.SiteMap.prototype.reset = function () { this._setVb([0, 0, this.W, this.H]); };
  HC.SiteMap.prototype.zoomTo = function (E, N, span) {
    var q = this.xy(E, N); span = span || 24;
    this._setVb([q[0] - span / 2, q[1] - span / 2, span, span]);
  };
  HC.SiteMap.prototype._bindZoom = function () {
    var self = this, svg = this.svg, pts = new Map(), pinch = null;
    svg.style.touchAction = 'none';
    function toSvg(cx, cy) {
      var r = svg.getBoundingClientRect(), vb = self.vb;
      return [vb[0] + (cx - r.left) / r.width * vb[2], vb[1] + (cy - r.top) / r.height * vb[3]];
    }
    function zoomAt(cx, cy, f) {
      var p = toSvg(cx, cy), vb = self.vb.slice(), nw = Math.max(8, Math.min(self.W, vb[2] * f));
      var k = nw / vb[2];
      self._setVb([p[0] - (p[0] - vb[0]) * k, p[1] - (p[1] - vb[1]) * k, nw, nw]);
    }
    svg.addEventListener('wheel', function (e) { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(e.deltaY * 0.0015)); }, { passive: false });
    svg.addEventListener('pointerdown', function (e) {
      if (e.target.classList && e.target.classList.contains('hit')) return;
      svg.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch = null;
    });
    svg.addEventListener('pointermove', function (e) {
      if (!pts.has(e.pointerId)) return;
      var p = pts.get(e.pointerId), dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 1) {
        var r = svg.getBoundingClientRect(), vb = self.vb.slice();
        vb[0] -= dx / r.width * vb[2]; vb[1] -= dy / r.height * vb[3]; self._setVb(vb);
      } else if (pts.size === 2) {
        var a = Array.from(pts.values()), d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), mx = (a[0].x + a[1].x) / 2, my = (a[0].y + a[1].y) / 2;
        if (pinch) zoomAt(mx, my, pinch / d);
        pinch = d;
      }
    });
    function up(e) { pts.delete(e.pointerId); pinch = null; }
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    svg.addEventListener('dblclick', function () { self.reset(); });
  };

  /* ---------- checkpoint detail panel ---------- */
  HC.pointPanel = function (el, id, models) {
    var p = HC.byId[id];
    if (!p) { el.innerHTML = '<p class="muted">Tap a checkpoint on the map.</p>'; return; }
    models = models || HC.MODELS.map(function (m) { return m.key; });
    var head = '<div class="pp-head"><strong>' + p.t + ' ' + p.id + '</strong>' + (p.mark ? ' <span class="muted">mark ' + p.mark + '</span>' : '') + '</div>';
    var meta = [];
    if (p.st) meta.push(HC.STRATA[p.st] || p.st);
    if (p.gcp != null) meta.push(p.gcp.toFixed(1) + ' m to nearest GCP');
    if (p.t === 'NVA') meta.push(p.smp === 1 ? 'in the 30-point random sample' : (p.use === 0 ? 'excluded from all checks' : 'not drawn for the sample'));
    if (p.t === 'VVA') meta.push('vegetated ground, tested on the bare-earth DTM');
    var rows = models.map(function (k) {
      var r = HC.res(p, k), m = HC.model(k);
      return '<tr><th scope="row"><span class="swatch" style="background:var(--m-' + k + ')"></span>' + m.name + '</th>' +
        '<td>' + HC.scm(r.dE) + '</td><td>' + HC.scm(r.dN) + '</td><td>' + HC.cm(r.dH) + '</td><td>' + HC.scm(r.dZ) + '</td></tr>';
    }).join('');
    var bars = HC._zBars(p, models);
    el.innerHTML = head + '<p class="pp-meta">' + meta.join(' · ') + '</p>' +
      '<table class="pp-table"><thead><tr><th></th><th>ΔE</th><th>ΔN</th><th>ΔH</th><th>ΔZ</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<p class="pp-unit muted">Centimetres, model minus GNSS. GNSS: E ' + p.E.toFixed(3) + ' N ' + p.N.toFixed(3) + ' H ' + p.Z.toFixed(3) + ' m.</p>' + bars +
      (p.note ? '<p class="pp-note">' + p.note + '</p>' : '');
  };
  HC._zBars = function (p, models) {
    var W = 260, rowH = 20, H = models.length * rowH + 22, mid = W / 2, sc = (W / 2 - 20) / 0.10;
    var s = '<svg class="zbars" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Vertical error per model">';
    s += '<line x1="' + mid + '" y1="2" x2="' + mid + '" y2="' + (H - 16) + '" class="axis"/>';
    [-0.1, -0.05, 0.05, 0.1].forEach(function (v) { s += '<line x1="' + (mid + v * sc) + '" y1="2" x2="' + (mid + v * sc) + '" y2="' + (H - 16) + '" class="grid"/><text x="' + (mid + v * sc) + '" y="' + (H - 4) + '" class="tick" text-anchor="middle">' + (v * 100) + '</text>'; });
    s += '<text x="' + mid + '" y="' + (H - 4) + '" class="tick" text-anchor="middle">0 cm</text>';
    models.forEach(function (k, i) {
      var z = HC.res(p, k).dZ; if (z == null) return;
      var zc = Math.max(-0.1, Math.min(0.1, z)), x = Math.min(mid, mid + zc * sc), w = Math.max(2, Math.abs(zc * sc));
      s += '<rect x="' + x + '" y="' + (4 + i * rowH) + '" width="' + w + '" height="' + (rowH - 8) + '" rx="2" fill="var(--m-' + k + ')"/>';
    });
    return s + '</svg>';
  };

  /* ---------- tooltip ---------- */
  var tip;
  HC.tip = function (html, x, y) {
    if (!tip) { tip = document.createElement('div'); tip.className = 'tip'; document.body.appendChild(tip); }
    if (html == null) { tip.style.display = 'none'; return; }
    tip.innerHTML = html; tip.style.display = 'block';
    var w = tip.offsetWidth, h = tip.offsetHeight;
    var px = Math.min(window.innerWidth - w - 8, x + 14), py = y - h - 12;
    if (py < 8) py = y + 16;
    tip.style.left = px + 'px'; tip.style.top = py + 'px';
  };
  function bindTip(node, fn) {
    node.addEventListener('pointerenter', function (e) { HC.tip(fn(), e.clientX, e.clientY); });
    node.addEventListener('pointermove', function (e) { HC.tip(fn(), e.clientX, e.clientY); });
    node.addEventListener('pointerleave', function () { HC.tip(null); });
    node.addEventListener('click', function (e) { HC.tip(fn(), e.clientX, e.clientY); });
  }
  HC.bindTip = bindTip;

  /* ---------- chart 1: RMSE reported vs target (grouped bars, two panels) ---------- */
  HC.rmseChart = function (host, models, set) {
    host.innerHTML = '';
    var panels = [{ k: 'H', title: 'Horizontal RMSE', target: HC.TARGET.H, max: 0.06 }, { k: 'V', title: 'Vertical RMSE (NVA)', target: HC.TARGET.V, max: 0.12 }];
    panels.forEach(function (pn) {
      var W = 340, H = 230, L = 40, R = 12, T = 26, B = 30, ph = H - T - B, pw = W - L - R;
      var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'chart', role: 'img', 'aria-label': pn.title + ' by model against the target' }, host);
      el('text', { x: L, y: 16, class: 'ctitle' }, svg).textContent = pn.title;
      var y = function (v) { return T + ph - v / pn.max * ph; };
      for (var g = 0; g <= pn.max + 1e-9; g += (pn.k === 'H' ? 0.01 : 0.02)) {
        el('line', { x1: L, x2: W - R, y1: y(g), y2: y(g), class: g === 0 ? 'axis' : 'grid' }, svg);
        el('text', { x: L - 6, y: y(g) + 4, class: 'tick', 'text-anchor': 'end' }, svg).textContent = Math.round(g * 100);
      }
      el('text', { x: 10, y: T + ph / 2, class: 'tick', transform: 'rotate(-90 10 ' + (T + ph / 2) + ')', 'text-anchor': 'middle' }, svg).textContent = 'cm';
      var slot = pw / HC.MODELS.length, bw = Math.min(46, slot * 0.5);
      HC.MODELS.forEach(function (m, i) {
        var on = models.indexOf(m.key) >= 0, st = HC.stats(m.key, set);
        var v = pn.k === 'H' ? st.repH : st.repV, raw = pn.k === 'H' ? st.rmseH : st.rmseV, n = pn.k === 'H' ? st.nH : st.nV;
        var cx = L + slot * i + slot / 2;
        el('text', { x: cx, y: H - 10, class: 'tick', 'text-anchor': 'middle' }, svg).textContent = m.name.replace('Model ', '');
        if (!on) return;
        var top = y(v), b = el('path', { d: 'M' + (cx - bw / 2) + ',' + y(0) + ' V' + (top + 4) + ' q0,-4 4,-4 H' + (cx + bw / 2 - 4) + ' q4,0 4,4 V' + y(0) + ' z', fill: 'var(--m-' + m.key + ')' }, svg);
        el('text', { x: cx, y: top - 6, class: 'vlabel', 'text-anchor': 'middle' }, svg).textContent = HC.cm(v);
        var hit = el('rect', { x: cx - slot / 2 + 2, y: T, width: slot - 4, height: ph, class: 'hitbox' }, svg);
        bindTip(hit, function () {
          return '<strong>' + m.name + '</strong> · ' + m.craft + '<br>' + pn.title + ' reported: <b>' + HC.cm(v, 2) + ' cm</b><br>' +
            'model only ' + HC.cm(raw, 2) + ' cm, checkpoint survey ' + HC.cm(pn.k === 'H' ? HC.data.surveyError.H : HC.data.surveyError.V, 1) + ' cm<br>n = ' + n + ' checkpoints · target ≤ ' + HC.cm(pn.target, 0) + ' cm';
        });
      });
      var ty = y(pn.target);
      el('line', { x1: L, x2: W - R, y1: ty, y2: ty, class: 'target' }, svg);
      el('text', { x: W - R, y: ty - 5, class: 'tlabel', 'text-anchor': 'end' }, svg).textContent = 'target ' + Math.round(pn.target * 100) + ' cm';
    });
  };

  /* ---------- chart 2: ΔZ per checkpoint (dot strip) ---------- */
  HC.dzChart = function (host, models, set) {
    host.innerHTML = '';
    var pts = HC.nva.filter(function (p) { return HC.inSet(p, set); }).sort(function (a, b) { return (a.mark || 0) - (b.mark || 0); });
    var W = 700, H = 250, L = 40, R = 14, T = 26, B = 34, pw = W - L - R, ph = H - T - B, lim = 0.10;
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'chart', role: 'img', 'aria-label': 'Vertical error at each checkpoint, by model' }, host);
    el('text', { x: L, y: 16, class: 'ctitle' }, svg).textContent = 'ΔZ at each checkpoint (model − GNSS)';
    var y = function (v) { return T + ph / 2 - v / lim * (ph / 2); };
    [-0.1, -0.05, 0, 0.05, 0.1].forEach(function (g) {
      el('line', { x1: L, x2: W - R, y1: y(g), y2: y(g), class: g === 0 ? 'axis' : 'grid' }, svg);
      el('text', { x: L - 6, y: y(g) + 4, class: 'tick', 'text-anchor': 'end' }, svg).textContent = Math.round(g * 100);
    });
    el('text', { x: L, y: H - 6, class: 'tick' }, svg).textContent = 'checkpoints, by mark number →';
    el('text', { x: 10, y: T + ph / 2, class: 'tick', transform: 'rotate(-90 10 ' + (T + ph / 2) + ')', 'text-anchor': 'middle' }, svg).textContent = 'cm';
    var step = pw / Math.max(1, pts.length), off = { A: -0.18, B: 0.18 };
    models.forEach(function (k) {
      var st = HC.stats(k, set);
      el('line', { x1: L, x2: W - R, y1: y(st.meanZ), y2: y(st.meanZ), stroke: 'var(--m-' + k + ')', 'stroke-width': 1.5, 'stroke-dasharray': '5 4', opacity: 0.9 }, svg);
    });
    pts.forEach(function (p, i) {
      var cx = L + step * i + step / 2;
      models.forEach(function (k) {
        var z = HC.res(p, k).dZ; if (z == null) return;
        var c = el('circle', { cx: cx + off[k] * step, cy: y(Math.max(-lim, Math.min(lim, z))), r: 4.2, fill: 'var(--m-' + k + ')', class: 'dot' }, svg);
      });
      var hit = el('rect', { x: cx - step / 2, y: T, width: step, height: ph, class: 'hitbox' }, svg);
      bindTip(hit, function () {
        return '<strong>NVA ' + p.id + '</strong>' + (p.mark ? ' · mark ' + p.mark : '') + '<br>' + (HC.STRATA[p.st] || '') + '<br>' + models.map(function (k) {
          return '<span class="swatch" style="background:var(--m-' + k + ')"></span>' + HC.model(k).name + ': ΔZ ' + HC.scm(HC.res(p, k).dZ) + ' cm';
        }).join('<br>');
      });
    });
    var lg = el('text', { x: W - R, y: 16, class: 'tick', 'text-anchor': 'end' }, svg);
    lg.textContent = 'dashed line = mean ΔZ (bias)';
  };

  /* ---------- chart 3: horizontal error scatter ---------- */
  HC.hScatter = function (host, models, set) {
    host.innerHTML = '';
    var W = 300, H = 300, L = 30, T = 26, S = 250, lim = 0.05;
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'chart', role: 'img', 'aria-label': 'Horizontal error scatter, east against north' }, host);
    el('text', { x: L, y: 16, class: 'ctitle' }, svg).textContent = 'ΔE vs ΔN (cm)';
    var cx0 = L + S / 2, cy0 = T + S / 2, k = (S / 2) / lim;
    [0.01, 0.02, 0.03, 0.04, 0.05].forEach(function (r) { el('circle', { cx: cx0, cy: cy0, r: r * k, class: r === 0.05 ? 'target' : 'grid', fill: 'none' }, svg); });
    el('line', { x1: L, x2: L + S, y1: cy0, y2: cy0, class: 'axis' }, svg);
    el('line', { x1: cx0, x2: cx0, y1: T, y2: T + S, class: 'axis' }, svg);
    el('text', { x: cx0 + 0.05 * k - 2, y: cy0 - 4, class: 'tlabel', 'text-anchor': 'end' }, svg).textContent = '5 cm';
    el('text', { x: L + S, y: cy0 + 14, class: 'tick', 'text-anchor': 'end' }, svg).textContent = 'E →';
    el('text', { x: cx0 + 4, y: T + 10, class: 'tick' }, svg).textContent = 'N ↑';
    models.forEach(function (m) {
      HC.nva.forEach(function (p) {
        if (!HC.inSet(p, set)) return;
        var r = HC.res(p, m); if (r.dE == null) return;
        var c = el('circle', { cx: cx0 + Math.max(-lim, Math.min(lim, r.dE)) * k, cy: cy0 - Math.max(-lim, Math.min(lim, r.dN)) * k, r: 4, fill: 'var(--m-' + m + ')', class: 'dot' }, svg);
        bindTip(c, function () { return '<strong>NVA ' + p.id + '</strong> · ' + HC.model(m).name + '<br>ΔE ' + HC.scm(r.dE) + ' cm, ΔN ' + HC.scm(r.dN) + ' cm<br>ΔH ' + HC.cm(r.dH) + ' cm'; });
      });
      var st = HC.stats(m, set);
      el('circle', { cx: cx0, cy: cy0, r: st.rmseH * k, fill: 'none', stroke: 'var(--m-' + m + ')', 'stroke-width': 2 }, svg);
    });
  };

  window.HC = HC;
})();
