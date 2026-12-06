/* Hampton audience page: light, phone-first. One point cloud loaded at a time (~1.7 MB each). */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var ready = fetch('data/checkpoints.json').then(function (r) { return r.json(); }).then(function (d) { HC.init(d); });

  function seg(id, onPick) {
    var host = $(id);
    host.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      Array.prototype.forEach.call(host.children, function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      onPick(b.dataset.v, b);
    });
  }
  function modelButtons(id, sel) {
    $(id).innerHTML = HC.MODELS.map(function (m) {
      return '<button data-v="' + m.key + '" aria-pressed="' + (m.key === sel) + '"><span class="swatch" style="background:var(--m-' + m.key + ')"></span>' + m.name.replace('Model ', '') + '</button>';
    }).join('');
  }

  // ---------- tabs ----------
  var inited = {}, INIT = {};
  var HASH = { p3d: 'model', pmap: 'checkpoints', pcmp: 'compare', pacc: 'accuracy' };
  function show(tab) {
    document.querySelectorAll('nav.tabs button').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.tab === tab)); });
    document.querySelectorAll('.panel').forEach(function (p) { p.hidden = p.id !== tab; });
    HC.tip(null);
    var hn = HASH[tab]; if (location.hash !== '#' + hn) history.replaceState(null, '', '#' + hn);
    ready.then(function () {
      if (!inited[tab] && INIT[tab]) { inited[tab] = true; INIT[tab](); }
      if (tab === 'p3d' && viewer) viewer.requestRender();
    });
  }
  document.querySelector('nav.tabs').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) show(b.dataset.tab); });

  // ---------- 3D ----------
  var viewer, clouds = {}, pending = {}, st3 = { model: 'B', second: 'A', side: false };
  function load(k) {
    if (clouds[k]) return Promise.resolve(clouds[k]);
    if (pending[k]) return pending[k];
    $('d-status').textContent = 'Loading ' + HC.model(k).name + '…'; $('d-status').hidden = false;
    pending[k] = PointViewer.fetchCloud('data/' + k + '.bin', function (f) { $('d-bar').style.width = Math.round(f * 100) + '%'; })
      .then(function (c) { clouds[k] = c; $('d-status').hidden = true; $('d-bar').style.width = '0'; return c; })
      .catch(function (err) { $('d-status').textContent = 'Could not load the point cloud (' + err.message + ').'; delete pending[k]; throw err; });
    return pending[k];
  }
  function labels() {
    var ks = st3.side ? [st3.model, st3.second] : [st3.model];
    $('d-labels').innerHTML = ks.map(function (k) { var m = HC.model(k); return '<div><span><span class="swatch" style="background:var(--m-' + k + ')"></span>' + m.name + ' · ' + m.craft + '</span></div>'; }).join('');
  }
  function fill() {
    viewer.setPanes(st3.side ? 2 : 1);
    load(st3.model).then(function (c) { viewer.setCloud(0, c); });
    if (st3.side) load(st3.second).then(function (c) { viewer.setCloud(1, c); }); else viewer.setCloud(1, null);
    labels();
  }
  INIT.p3d = function () {
    modelButtons('d-model', 'B');
    try {
      viewer = new PointViewer($('d-canvas'), { panes: 1, maxDpr: 1.5, pointSize: 0.3, markerPx: 6, home: { target: [5, 2, 3], yaw: -2.1, pitch: 0.7, dist: window.innerWidth < 600 ? 98 : 125 } });
    } catch (err) { $('d-status').textContent = 'Your browser could not start 3D (WebGL). Try the other tabs.'; return; }
    var list = [];
    function c(hex) { return [parseInt(hex.substr(1, 2), 16) / 255, parseInt(hex.substr(3, 2), 16) / 255, parseInt(hex.substr(5, 2), 16) / 255]; }
    HC.data.gcp.forEach(function (g) { list.push({ x: g.E - HC.E0, y: g.N - HC.N0, z: g.Z - HC.Z0 + 0.05, color: c('#FFFFFF'), gcp: g }); });
    HC.data.points.forEach(function (p) { list.push({ x: p.E - HC.E0, y: p.N - HC.N0, z: p.Z - HC.Z0 + 0.05, color: c(p.t === 'VVA' ? '#59C7D9' : '#F2D04B'), id: p.id }); });
    viewer.setMarkers(list);
    viewer.onPick = function (m) {
      if (!m) return;
      var box = $('d-point'); box.hidden = false;
      if (m.gcp) box.innerHTML = '<div class="pp-head"><strong>GCP ' + m.gcp.id + '</strong></div><p class="pp-meta">Ground control point. It ties every model to the survey coordinates, so it is not used to test accuracy.</p>';
      else HC.pointPanel(box, m.id);
    };
    seg('d-model', function (v) { st3.model = v; if (st3.second === v) st3.second = v === 'A' ? 'B' : 'A'; fill(); });
    seg('d-mode', function (v) { viewer.set('mode', +v); });
    $('d-marks').onclick = function () { var on = this.getAttribute('aria-pressed') !== 'true'; this.setAttribute('aria-pressed', on); viewer.set('showMarkers', on); };
    var side = $('d-side');
    function sideAvail() { side.hidden = window.innerWidth < 760; if (side.hidden && st3.side) { st3.side = false; side.setAttribute('aria-pressed', 'false'); fill(); } }
    side.onclick = function () { st3.side = !st3.side; side.setAttribute('aria-pressed', String(st3.side)); fill(); };
    window.addEventListener('resize', sideAvail); sideAvail();
    fill();
  };

  // ---------- map ----------
  var map, ms = { model: 'B', set: 'sample', bg: 'ortho' };
  function mstats() {
    var s = HC.stats(ms.model, ms.set);
    $('m-stats').textContent = HC.model(ms.model).name + ', ' + (ms.set === 'sample' ? 'random 30' : 'all NVA') + ': horizontal ' + HC.cm(s.repH) + ' cm, vertical ' + HC.cm(s.repV) + ' cm RMSE (survey error included). Arrows ×250, bars ×100.';
  }
  INIT.pmap = function () {
    modelButtons('m-model', 'B');
    map = new HC.SiteMap($('m-map'), { model: 'B', set: 'sample', layer: 'B_ortho', imgBase: 'img/', onSelect: function (id) { HC.pointPanel($('m-point'), id); } });
    map.zoomTo(315862, 4975362, 92);
    HC.pointPanel($('m-point'), null);
    seg('m-model', function (v) { ms.model = v; map.setLayer(v + '_' + ms.bg); map.setModel(v); mstats(); });
    seg('m-set', function (v) { ms.set = v; map.setSet(v); mstats(); });
    seg('m-bg', function (v) { ms.bg = v; map.setLayer(ms.model + '_' + v); });
    mstats();
  };

  // ---------- compare ----------
  var LAYERS = [];
  ['A', 'B'].forEach(function (k) {
    var n = 'Model ' + k;
    LAYERS.push({ v: k + '_ortho', l: n + ': photo' }, { v: k + '_dsm', l: n + ': surface (DSM)' }, { v: k + '_dtm', l: n + ': bare earth (DTM)' });
  });
  var cmp = { pos: 0.5, z: 1, x: 0, y: 0 };
  function lab(v) { return LAYERS.filter(function (l) { return l.v === v; })[0].l; }
  function setCmp(l, r) {
    $('c-left').value = l; $('c-right').value = r;
    $('c-imgL').src = 'img/' + l + '.webp'; $('c-imgR').src = 'img/' + r + '.webp';
    $('c-tagL').textContent = lab(l); $('c-tagR').textContent = lab(r);
  }
  function applyCmp() {
    var W = $('compare').clientWidth;
    $('c-stage').style.transform = 'translate(' + cmp.x + 'px,' + cmp.y + 'px) scale(' + cmp.z + ')';
    var sx = (cmp.pos * W - cmp.x) / cmp.z / W;
    $('c-imgR').style.clipPath = 'inset(0 0 0 ' + Math.max(0, Math.min(100, sx * 100)) + '%)';
    $('c-handle').style.left = (cmp.pos * 100) + '%';
    $('c-handle').setAttribute('aria-valuenow', Math.round(cmp.pos * 100));
  }
  INIT.pcmp = function () {
    ['c-left', 'c-right'].forEach(function (id) { $(id).innerHTML = LAYERS.map(function (l) { return '<option value="' + l.v + '">' + l.l + '</option>'; }).join(''); });
    $('c-left').onchange = $('c-right').onchange = function () { setCmp($('c-left').value, $('c-right').value); };
    seg('c-preset', function (v, b) { setCmp(b.dataset.l, b.dataset.r); });
    setCmp('B_ortho', 'B_dsm');
    var box = $('compare'), h = $('c-handle'), drag = false, pts = new Map(), pinch = null;
    function zoomAt(cx, cy, f) {
      var r = box.getBoundingClientRect(), px = cx - r.left, py = cy - r.top, nz = Math.max(1, Math.min(10, cmp.z * f)), k = nz / cmp.z;
      cmp.x = px - (px - cmp.x) * k; cmp.y = py - (py - cmp.y) * k; cmp.z = nz;
      if (nz === 1) { cmp.x = 0; cmp.y = 0; }
      applyCmp();
    }
    box.addEventListener('wheel', function (e) { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    box.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      var r = box.getBoundingClientRect(), hr = h.getBoundingClientRect();
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch = null;
      // a single tap or drag at zoom 1 moves the split line, which is easier on a phone than finding the handle
      if (pts.size === 1 && (cmp.z === 1 || (e.clientX > hr.left - 10 && e.clientX < hr.right + 10))) { cmp.pos = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); applyCmp(); drag = true; }
      try { box.setPointerCapture(e.pointerId); } catch (err) {}
    });
    box.addEventListener('pointermove', function (e) {
      if (!pts.has(e.pointerId)) return;
      if (e.pointerType === 'mouse' && e.buttons === 0) { up(e); return; }
      var p = pts.get(e.pointerId), dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 1) {
        if (drag) { var r = box.getBoundingClientRect(); cmp.pos = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); }
        else { cmp.x += dx; cmp.y += dy; }
        applyCmp();
      } else if (pts.size === 2) {
        drag = false;
        var a = Array.from(pts.values()), d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
        if (pinch) zoomAt((a[0].x + a[1].x) / 2, (a[0].y + a[1].y) / 2, d / pinch);
        pinch = d;
      }
    });
    function up(e) { pts.delete(e.pointerId); pinch = null; if (!pts.size) drag = false; }
    box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up); box.addEventListener('lostpointercapture', up);
    box.addEventListener('dblclick', function () { cmp.z = 1; cmp.x = 0; cmp.y = 0; applyCmp(); });
    window.addEventListener('resize', applyCmp);
    applyCmp();
  };

  // ---------- accuracy ----------
  var acc = { models: ['A', 'B'], set: 'sample' };
  function drawAcc() {
    HC.rmseChart($('a-rmse'), acc.models, acc.set);
    HC.dzChart($('a-dz'), acc.models, acc.set);
    $('a-table').innerHTML = '<h3>Table (cm)</h3><table class="cmp"><thead><tr><th></th><th>Horiz.</th><th>Vert.</th><th>Bias</th><th>n</th></tr></thead><tbody>' +
      HC.MODELS.filter(function (m) { return acc.models.indexOf(m.key) >= 0; }).map(function (m) {
        var s = HC.stats(m.key, acc.set);
        return '<tr><th scope="row"><span class="swatch" style="background:var(--m-' + m.key + ')"></span>' + m.name.replace('Model ', '') + '</th><td class="num">' + HC.cm(s.repH) + '</td><td class="num">' + HC.cm(s.repV) + '</td><td class="num">' + HC.scm(s.meanZ) + '</td><td class="num">' + s.nH + '/' + s.nV + '</td></tr>';
      }).join('') + '</tbody></table><p class="tiny muted" style="margin-top:8px">RMSE includes the checkpoint survey error (0.9 cm H, 1.2 cm V). "Random 30" is the stratified sample at least 10 m from every GCP.</p>';
  }
  INIT.pacc = function () {
    $('a-tiles').innerHTML = HC.MODELS.map(function (m) {
      var s = HC.stats(m.key, 'sample');
      return '<div class="card tile" style="--c:var(--m-' + m.key + ')"><span class="small muted">' + m.name + ' · ' + m.craft + '</span><b>' + HC.cm(s.repH) + ' cm / ' + HC.cm(s.repV) + ' cm</b><span class="tiny muted">horizontal / vertical RMSE</span></div>';
    }).join('');
    $('a-models').innerHTML = HC.MODELS.map(function (m) { return '<button class="chip" data-k="' + m.key + '" aria-pressed="true"><span class="swatch" style="background:var(--m-' + m.key + ')"></span>' + m.name.replace('Model ', '') + '</button>'; }).join('');
    $('a-models').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var k = b.dataset.k, i = acc.models.indexOf(k);
      if (i >= 0 && acc.models.length > 1) acc.models.splice(i, 1); else if (i < 0) acc.models.push(k);
      acc.models = HC.MODELS.map(function (m) { return m.key; }).filter(function (x) { return acc.models.indexOf(x) >= 0; });
      Array.prototype.forEach.call(this.children, function (c) { c.setAttribute('aria-pressed', String(acc.models.indexOf(c.dataset.k) >= 0)); });
      drawAcc();
    });
    seg('a-set', function (v) { acc.set = v; drawAcc(); });
    drawAcc();
  };

  var start = (location.hash || '').replace('#', ''), tabOf = {};
  Object.keys(HASH).forEach(function (k) { tabOf[HASH[k]] = k; });
  show(tabOf[start] || 'p3d');
  window.addEventListener('hashchange', function () {
    var t = tabOf[(location.hash || '').replace('#', '')]; if (t) show(t);
  });
})();
