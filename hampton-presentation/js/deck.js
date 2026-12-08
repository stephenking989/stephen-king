/* Deck engine and slide behaviour. Opens straight from disk (no server needed). */
(function () {
  'use strict';
  HC.init(window.HAMPTON);
  var slides = Array.prototype.slice.call(document.querySelectorAll('.slide'));
  var cur = 0, inited = {};
  var $ = function (id) { return document.getElementById(id); };

  // ---------- navigation ----------
  var dots = $('dots');
  slides.forEach(function (s, i) {
    var b = document.createElement('button');
    b.setAttribute('aria-label', 'Slide ' + (i + 1) + ': ' + s.dataset.title);
    b.onclick = function () { go(i); };
    dots.appendChild(b);
  });
  function go(i) {
    i = Math.max(0, Math.min(slides.length - 1, i));
    slides[cur].classList.remove('active');
    cur = i;
    slides[cur].classList.add('active');
    Array.prototype.forEach.call(dots.children, function (d, k) { d.classList.toggle('on', k === cur); });
    $('deck-title').textContent = slides[cur].dataset.title;
    $('deck-count').textContent = (cur + 1) + ' / ' + slides.length;
    $('progress').style.width = ((cur + 1) / slides.length * 100) + '%';
    if (location.hash !== '#' + (cur + 1)) history.replaceState(null, '', '#' + (cur + 1));
    HC.tip(null);
    var key = slides[cur].dataset.title;
    if (!inited[key] && INIT[key]) { inited[key] = true; INIT[key](); }
    if (ON[key]) ON[key]();
  }
  $('prev').onclick = function () { go(cur - 1); };
  $('next').onclick = function () { go(cur + 1); };
  $('fs').onclick = toggleFs;
  // after a dropdown or slider is used, hand the arrow keys back to the slides
  document.addEventListener('change', function (e) { if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') e.target.blur(); });
  document.addEventListener('pointerup', function (e) { if (e.target.tagName === 'INPUT' && e.target.type === 'range') e.target.blur(); });
  function toggleFs() { if (!document.fullscreenElement) document.documentElement.requestFullscreen(); else document.exitFullscreen(); }
  document.addEventListener('keydown', function (e) {
    if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
    var k = e.key;
    if (slides[cur].dataset.title === 'Workflow' && (k === 'ArrowRight' || k === 'ArrowLeft')) {
      if (wfStep(k === 'ArrowRight' ? 1 : -1)) { e.preventDefault(); return; }
    }
    if (k === 'ArrowRight' || k === 'PageDown' || k === ' ') { e.preventDefault(); go(cur + 1); }
    else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); go(cur - 1); }
    else if (k === 'Home') go(0);
    else if (k === 'End') go(slides.length - 1);
    else if (k === 'f' || k === 'F') toggleFs();
  });

  function seg(id, onPick) {
    var host = $(id);
    host.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      Array.prototype.forEach.call(host.children, function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      onPick(b.dataset.v, b);
    });
  }
  function fmtStats(k, set) {
    var s = HC.stats(k, set);
    return { h: HC.cm(s.repH), v: HC.cm(s.repV), s: s };
  }

  var INIT = {}, ON = {};

  // ---------- 2 at a glance ----------
  INIT['At a glance'] = function () {
    $('t-cp').textContent = (HC.nva.filter(function (p) { return p.use; }).length) + ' NVA + ' + HC.vva.length + ' VVA';
    var html = HC.MODELS.map(function (m) {
      var f = fmtStats(m.key, 'sample');
      return '<div class="card mcard" style="--c:var(--m-' + m.key + ')"><h3>' + m.name + '</h3><div class="muted small">' + m.craft + ' · ' + m.how + '</div>' +
        '<div class="nums"><div><b>' + f.h + ' cm</b><span>horizontal RMSE</span></div><div><b>' + f.v + ' cm</b><span>vertical RMSE (NVA)</span></div></div>' +
        '<p style="margin-top:.8em"><span class="pass">MEETS ≤ 5 cm H · ≤ 10 cm V Targets</span></p></div>';
    }).join('');
    $('glance-models').innerHTML = html;
  };

  // ---------- 3 workflow ----------
  var WF = [
    { t: 'Plan', h: 'Plan the flights', pts: [
      'Test: independent GNSS checkpoints to ASPRS Edition 2, targets ≤ 5 cm horizontal and ≤ 10 cm vertical.',
      'Model A: DJI Mavic Mini on a Litchi programmed mission with crossing grid lines and orbits.',
      'Model B: DJI Mini 4 Pro flown using manually set checkpoints the same afternoon. Attempted to mimic the previous flight as much as possible.'],
      fig: '<figure><img src="img/flightplan.webp" alt="Litchi flight plan over the property"><figcaption>Litchi mission for Model A (screenshot 2026-09-30).</figcaption></figure>' },
    { t: 'Mark', h: 'Paint the targets', pts: [
      'Nine GCP crosses and 80 NVA marks painted on the ground.',
      'On a recce flight, only the X’s were used. For this flight, circles were painted with dots in the center to distinguish between GCP and CP markings.',
      'Keeping checkpoints at least 10 m from every GCP was hard on a 0.7 ha site with nine GCPs: 13 of the 73 usable NVA marks fell within 10 m (the closest 6.2 m), leaving 60 to draw the 30-point sample from.'],
      fig: '<div class="chips2"><figure><img src="img/chip_gcp23004_B.webp" alt="GCP 23004 painted cross in the Model B ortho"><figcaption>GCP 23004 in the Model B 2 cm ortho (3.2 m square)</figcaption></figure><figure><img src="img/chip_gcp23004_A.webp" alt="The same cross in the Model A ortho"><figcaption>The same cross in Model A</figcaption></figure><figure><img src="img/chip_nva21020_B.webp" alt="Checkpoint 21020, painted ring and centre dot, in the Model B ortho"><figcaption>Checkpoint 21020 (ring and centre dot) in Model B</figcaption></figure></div>' },
    { t: 'Control', h: 'Control and Checkpoints', pts: [
      'GNSS RTK. Coordinates in NAD83(CSRS) UTM 20N (EPSG:2961) CGVD2013.',
      'Four height methods spread over 13 cm: PPP, NTRIP average, static NTRIP, and base/rover from HPN 214416 (Mount Rose). We settled on carrying the height from HPN 214416 to CPROCK and adopted a height of 55.342 m.',
      'One base session started on an estimated coordinate shift of 1.3 m. The session was moved by one constant shift; an extra field day on 2026-11-11 closed it out.'],
      fig: '<figure><img src="img/layout.webp" alt="Control and checkpoint layout"><figcaption>Validation Plan V3, Figure 1: control and checkpoint layout.</figcaption></figure>' },
    { t: 'Fly', h: 'Fly both aircraft - 21 Oct 2026', pts: [
      'Model A: about 245 images from the Mavic Mini. The mix: 184 oblique/nadir at 30 m altitude above takeoff, 44 low-angle walk-around the cabin and vehicles, 17 level.',
      'Model B: 713 images from the Mini 4 Pro. Set on a 3 second interval at approx. 30 m altitude. Attempted to set checkpoints at similar points to Model A.',
      'The DJI absolute altitudes were 60–90 m out, so camera positions were not used for georeferencing. The GCPs carried the datum.'],
      fig: '<figure><img src="img/B_ortho.webp" alt="Model B orthophoto"><figcaption>Coverage: Model B 2 cm orthophoto.</figcaption></figure>' },
    { t: 'Process', h: 'Build the models in RealityScan', pts: [
      'Align, tag the nine GCPs (23001–23009), re-align, mesh at Normal detail, texture, then export a 2 cm orthophoto, a 5 cm DSM and a classified LAS.',
      'Model B: 506 photos in the final component, mean reprojection 0.57 px, GCP residuals 0.0–1.7 cm, 79.1 M triangles, 39.6 M points.',
      'Model A: 219 photos taken into RealityScan (12 duplicates and strays and 14 level-horizon shots set aside), nine GCPs tagged by hand, 32.5 M points in the classified LAS.'],
      fig: '<figure><img src="img/B_dsm.webp" alt="Model B DSM, colour relief with hillshade"><figcaption>Model B DSM (surface), 50–62 m colour relief with hillshade.</figcaption></figure>' },
    { t: 'Bare earth', h: 'Strip the vegetation for a DTM', pts: [
      'RealityScan and PDAL ground classification both kept brush, piles and shrubs as ground.',
      'Aggressive pass on the DSM: roughness over 4.5 cm or more than 15 cm above ground, 3 iterations, TIN fill.',
      'Model B: 2,666 m² removed (42 % of the site). VVA RMSE went from 64.4 cm to 10.1 cm.'],
      fig: '<figure><img src="img/dtmreview_B.webp" alt="DTM review image"><figcaption>Model B DTM v2: removed areas and bare-earth hillshade.</figcaption></figure>' },
    { t: 'Validate', h: 'Test against the checkpoints', pts: [
      'Each model is compared with the GNSS positions afterwards using mouse over screen center points on the ortho photo and comparing the numbers in Excel.',
      'A stratified random sample of 30 NVA marks, all at least 10 m from every GCP (strata: short grass 17, gravel 6, near a structure 3, bare soil 4). Models A and B use the same 30 marks.',
      'RMSE reported = √(RMSE model² + RMSE checkpoint survey²), per ASPRS Edition 2 and Validation Plan section 6.'],
      fig: '<figure><img src="img/nvafits_B.webp" alt="Automated NVA dot fits on the ortho"><figcaption>Model B CP: Target vs Verification</figcaption></figure>' }
  ];
  var wf = 0;
  function renderWf() {
    $('wf-steps').innerHTML = WF.map(function (s, i) { return '<button role="tab" ' + (i === wf ? 'aria-current="step"' : '') + ' data-i="' + i + '"><span class="n">' + (i + 1) + '</span>' + s.t + '</button>'; }).join('');
    var s = WF[wf];
    $('wf-body').innerHTML = '<div class="card"><h3>' + s.h + '</h3><ul>' + s.pts.map(function (p) { return '<li>' + p + '</li>'; }).join('') + '</ul></div><div class="stepfig">' + s.fig + '</div>';
  }
  function wfStep(d) {
    var n = wf + d;
    if (n < 0 || n >= WF.length) return false;
    wf = n; renderWf(); return true;
  }
  INIT['Workflow'] = function () {
    $('wf-steps').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { wf = +b.dataset.i; renderWf(); } });
    renderWf();
  };

  // ---------- 4 3D ----------
  var viewer, paneModels = ['A', 'B'], clouds = {}, pending = {};
  var PRESETS = {
    home: { target: [5, 2, 3], yaw: -2.1, pitch: 0.62, dist: 115 },
    top: { target: [5, -2, 2], yaw: -Math.PI / 2, pitch: 1.55, dist: 150 },
    cabin: { target: [18, 34, 5], yaw: -2.5, pitch: 0.45, dist: 32 },
    road: { target: [12, -38, 1], yaw: -1.2, pitch: 0.35, dist: 45 }
  };
  function loadCloud(k) {
    if (clouds[k]) return Promise.resolve(clouds[k]);
    if (pending[k]) return pending[k];
    $('v-load').style.transform = 'scaleX(0.3)';
    pending[k] = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = 'data/cloud_' + k + '.js';
      s.onload = function () {
        clouds[k] = PointViewer.fromBase64(window.HAMPTON_CLOUDS[k]);
        delete window.HAMPTON_CLOUDS[k];
        $('v-load').style.transform = 'scaleX(0)';
        res(clouds[k]);
      };
      s.onerror = rej;
      document.body.appendChild(s);
    });
    return pending[k];
  }
  function markers3d() {
    var list = [];
    function c(hex) { return [parseInt(hex.substr(1, 2), 16) / 255, parseInt(hex.substr(3, 2), 16) / 255, parseInt(hex.substr(5, 2), 16) / 255]; }
    HC.data.gcp.forEach(function (g) { list.push({ x: g.E - HC.E0, y: g.N - HC.N0, z: g.Z - HC.Z0 + 0.05, color: c('#FFFFFF'), id: 'GCP ' + g.id, gcp: g }); });
    HC.data.points.forEach(function (p) { list.push({ x: p.E - HC.E0, y: p.N - HC.N0, z: p.Z - HC.Z0 + 0.05, color: c(p.t === 'VVA' ? '#59C7D9' : '#F2D04B'), id: p.id }); });
    return list;
  }
  function paneLabels() {
    var n = viewer.panes, host = $('v-labels');
    host.innerHTML = '';
    for (var i = 0; i < n; i++) {
      var d = document.createElement('div');
      var opts = HC.MODELS.map(function (m) { return '<option value="' + m.key + '"' + (m.key === paneModels[i] ? ' selected' : '') + '>' + m.name + ' · ' + m.craft + '</option>'; }).join('');
      d.innerHTML = '<span class="plabel"><span class="swatch" style="background:var(--m-' + paneModels[i] + ')"></span><select data-i="' + i + '" aria-label="Model in pane ' + (i + 1) + '">' + opts + '</select></span>';
      host.appendChild(d);
    }
    host.querySelectorAll('select').forEach(function (s) {
      s.onchange = function () { paneModels[+s.dataset.i] = s.value; fillPanes(); paneLabels(); };
    });
  }
  function fillPanes() {
    for (var i = 0; i < 2; i++) {
      (function (i) {
        if (i >= viewer.panes) { viewer.setCloud(i, null); return; }
        loadCloud(paneModels[i]).then(function (c) { viewer.setCloud(i, c); });
      })(i);
    }
  }
  INIT['3D models'] = function () {
    try {
      viewer = new PointViewer($('v-canvas'), { panes: 2, home: PRESETS.home, pointSize: 0.12 });
    } catch (err) { $('v-wrap').innerHTML = '<p class="card">3D view needs WebGL: ' + err.message + '</p>'; return; }
    viewer.setMarkers(markers3d());
    window.hamptonViewer = viewer;
    viewer.onPick = function (m) {
      if (!m) return;
      if (m.gcp) { $('v-point').innerHTML = '<div class="pp-head"><strong>GCP ' + m.gcp.id + '</strong></div><p class="pp-meta">Ground control: used to georeference every model, so it is not an independent test. E ' + m.gcp.E.toFixed(3) + ' N ' + m.gcp.N.toFixed(3) + ' H ' + m.gcp.Z.toFixed(3) + ' m</p>'; return; }
      HC.pointPanel($('v-point'), m.id);
    };
    paneLabels(); fillPanes();
    seg('v-panes', function (v) { viewer.setPanes(+v); paneLabels(); fillPanes(); });
    seg('v-mode', function (v) { viewer.set('mode', +v); });
    seg('v-preset', function (v) { viewer.setView(PRESETS[v]); });
    $('v-ground').onclick = function () { var on = this.getAttribute('aria-pressed') !== 'true'; this.setAttribute('aria-pressed', on); viewer.set('ground', on); };
    $('v-marks').onclick = function () { var on = this.getAttribute('aria-pressed') !== 'true'; this.setAttribute('aria-pressed', on); viewer.set('showMarkers', on); };
    $('v-size').oninput = function () { viewer.set('size', +this.value); };
  };
  ON['3D models'] = function () { if (viewer) viewer.requestRender(); };

  // ---------- 5 compare slider ----------
  var LAYERS = [];
  HC.MODELS.forEach(function (m) {
    LAYERS.push({ v: m.key + '_ortho', l: m.name + ' · orthophoto' });
    LAYERS.push({ v: m.key + '_dsm', l: m.name + ' · DSM (surface)' });
    LAYERS.push({ v: m.key + '_dtm', l: m.name + ' · DTM (bare earth)' });
  });
  var cmp = { pos: 0.5, z: 1, x: 0, y: 0 };
  function label(v) { return LAYERS.filter(function (l) { return l.v === v; })[0].l; }
  function setCmp(l, r) {
    $('c-left').value = l; $('c-right').value = r;
    $('c-imgL').src = 'img/' + l + '.webp'; $('c-imgR').src = 'img/' + r + '.webp';
    $('c-tagL').textContent = label(l); $('c-tagR').textContent = label(r);
  }
  function applyCmp() {
    var box = $('compare'), W = box.clientWidth;
    $('c-stage').style.transform = 'translate(' + cmp.x + 'px,' + cmp.y + 'px) scale(' + cmp.z + ')';
    // clip in stage coordinates so the split stays under the handle while zoomed
    var sx = (cmp.pos * W - cmp.x) / cmp.z / W;
    $('c-imgR').style.clipPath = 'inset(0 0 0 ' + Math.max(0, Math.min(100, sx * 100)) + '%)';
    $('c-handle').style.left = (cmp.pos * 100) + '%';
    $('c-handle').setAttribute('aria-valuenow', Math.round(cmp.pos * 100));
  }
  INIT['Ortho and surfaces'] = function () {
    ['c-left', 'c-right'].forEach(function (id) { $(id).innerHTML = LAYERS.map(function (l) { return '<option value="' + l.v + '">' + l.l + '</option>'; }).join(''); });
    $('c-left').onchange = $('c-right').onchange = function () { setCmp($('c-left').value, $('c-right').value); };
    seg('c-preset', function (v, b) { setCmp(b.dataset.l, b.dataset.r); });
    setCmp('B_ortho', 'B_dsm');
    var box = $('compare'), h = $('c-handle'), drag = null, pts = new Map(), pinch = null, moved = 0;
    function splitTo(x) { var r = box.getBoundingClientRect(); cmp.pos = Math.max(0, Math.min(1, (x - r.left) / r.width)); applyCmp(); }
    function endAll(e) { if (e && e.pointerId != null) pts.delete(e.pointerId); else pts.clear(); if (!pts.size) drag = null; pinch = null; }
    function zoomAt(cx, cy, f) {
      var r = box.getBoundingClientRect(), px = cx - r.left, py = cy - r.top, nz = Math.max(1, Math.min(12, cmp.z * f)), k = nz / cmp.z;
      cmp.x = px - (px - cmp.x) * k; cmp.y = py - (py - cmp.y) * k; cmp.z = nz;
      if (nz === 1) { cmp.x = 0; cmp.y = 0; }
      applyCmp();
    }
    box.addEventListener('wheel', function (e) { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    box.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      try { box.setPointerCapture(e.pointerId); } catch (err) {}
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch = null; moved = 0;
      var hr = h.getBoundingClientRect();
      drag = pts.size === 1 && (e.target.closest('#c-handle') || cmp.z === 1 || (e.clientX > hr.left - 10 && e.clientX < hr.right + 10)) ? true : null;
      if (drag) splitTo(e.clientX);
    });
    box.addEventListener('pointermove', function (e) {
      if (!pts.has(e.pointerId)) return;
      if (e.pointerType === 'mouse' && e.buttons === 0) { endAll(e); return; }
      var p = pts.get(e.pointerId), dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      if (pts.size === 1 && drag) splitTo(e.clientX);
      else if (pts.size === 1 && cmp.z > 1) { cmp.x += dx; cmp.y += dy; applyCmp(); }
      else if (pts.size === 2) { drag = null; var a = Array.from(pts.values()), d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); if (pinch) zoomAt((a[0].x + a[1].x) / 2, (a[0].y + a[1].y) / 2, d / pinch); pinch = d; }
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) { box.addEventListener(t, endAll); });
    window.addEventListener('blur', function () { endAll(); });
    $('c-reset').onclick = function () { cmp.z = 1; cmp.x = 0; cmp.y = 0; applyCmp(); };
    window.addEventListener('resize', applyCmp);
    applyCmp();
  };

  // ---------- 6 site map ----------
  var map, mapState = { model: 'B', set: 'sample', bg: 'ortho', sel: null };
  function mapStats() {
    var s = HC.stats(mapState.model, mapState.set);
    $('m-stats').innerHTML = HC.model(mapState.model).name + ', ' + (mapState.set === 'sample' ? '30-point sample' : 'all NVA') + ': horizontal RMSE reported ' + HC.cm(s.repH) + ' cm (n ' + s.nH + '), vertical ' + HC.cm(s.repV) + ' cm (n ' + s.nV + '), mean ΔZ ' + HC.scm(s.meanZ) + ' cm. Click a VVA square for its bare-earth ΔZ.';
  }
  INIT['Checkpoint map'] = function () {
    $('m-model').innerHTML = HC.MODELS.map(function (m) { return '<button data-v="' + m.key + '" aria-pressed="' + (m.key === 'B') + '"><span class="swatch" style="background:var(--m-' + m.key + ')"></span>' + m.name.replace('Model ', '') + '</button>'; }).join('');
    map = new HC.SiteMap($('m-map'), { model: 'B', set: 'sample', layer: 'B_ortho', onSelect: function (id) { mapState.sel = id; HC.pointPanel($('m-point'), id); } });
    seg('m-model', function (v) { mapState.model = v; map.setLayer(v + '_' + mapState.bg); map.setModel(v); mapStats(); });
    seg('m-set', function (v) { mapState.set = v; map.setSet(v); mapStats(); });
    seg('m-bg', function (v) { mapState.bg = v; map.setLayer(mapState.model + '_' + v); });
    $('m-ex').oninput = function () { map.exag = +this.value; $('m-exag').textContent = this.value; $('m-exagv').textContent = Math.round(this.value * 0.4); map._draw(); };
    HC.pointPanel($('m-point'), '21037');
    map.select('21037');
    map.zoomTo(315862, 4975362, 92);
    mapStats();
  };

  // ---------- 7 accuracy ----------
  var acc = { models: ['A', 'B'], set: 'sample' };
  function drawAcc() {
    HC.rmseChart($('a-rmse'), acc.models, acc.set);
    HC.hScatter($('a-scatter'), acc.models, acc.set);
    HC.dzChart($('a-dz'), acc.models, acc.set);
    var rows = HC.MODELS.filter(function (m) { return acc.models.indexOf(m.key) >= 0; }).map(function (m) {
      var s = HC.stats(m.key, acc.set);
      return '<tr><th scope="row"><span class="swatch" style="background:var(--m-' + m.key + ')"></span>' + m.name.replace('Model ', '') + '</th><td class="num">' + HC.cm(s.repH) + '</td><td class="num">' + HC.cm(s.repV) + '</td><td class="num">' + HC.scm(s.meanZ) + '</td><td class="num">' + HC.cm(s.maxZ) + '</td><td class="num">' + s.nH + '/' + s.nV + '</td></tr>';
    }).join('');
    $('a-table').innerHTML = '<h3>Table view (cm)</h3><table class="cmp"><thead><tr><th></th><th>RMSE H</th><th>RMSE V</th><th>Mean ΔZ</th><th>Max |ΔZ|</th><th>n H/V</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<p class="tiny muted" style="margin-top:.6em">A and B: centre dots picked in the RealityScan ortho window. Targets: ≤ 5 cm H, ≤ 10 cm V.</p>';
  }
  INIT['Accuracy'] = function () {
    $('a-models').innerHTML = HC.MODELS.map(function (m) { return '<button class="chip" data-k="' + m.key + '" aria-pressed="true"><span class="swatch" style="background:var(--m-' + m.key + ')"></span>' + m.name + '</button>'; }).join('');
    $('a-models').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var k = b.dataset.k, i = acc.models.indexOf(k);
      if (i >= 0 && acc.models.length > 1) acc.models.splice(i, 1); else if (i < 0) acc.models.push(k);
      acc.models.sort(function (a, b2) { return HC.MODELS.findIndex(function (m) { return m.key === a; }) - HC.MODELS.findIndex(function (m) { return m.key === b2; }); });
      Array.prototype.forEach.call(this.children, function (c) { c.setAttribute('aria-pressed', String(acc.models.indexOf(c.dataset.k) >= 0)); });
      drawAcc();
    });
    seg('a-set', function (v) { acc.set = v; drawAcc(); });
    drawAcc();
  };

  // ---------- 8 vegetation ----------
  INIT['Vegetation and bare earth'] = function () {
    var rows = HC.MODELS.map(function (m) {
      var v = HC.vvaStats(m.key), n = HC.stats(m.key, 'all');
      return '<tr><th scope="row"><span class="swatch" style="background:var(--m-' + m.key + ')"></span>' + m.name + '</th><td class="num">' + v.n + '</td><td class="num">' + HC.cm(v.rmse) + '</td><td class="num">' + HC.scm(v.mean) + '</td><td class="num">' + HC.cm(v.p95) + '</td></tr>';
    }).join('');
    $('vva-table').innerHTML = '<h3>VVA on the DTM (cm)</h3><table class="cmp"><thead><tr><th></th><th>n</th><th>RMSE</th><th>Mean ΔZ</th><th>95th pct |ΔZ|</th></tr></thead><tbody>' + rows + '</tbody></table><p class="tiny muted" style="margin-top:.5em">All 29 VVA shots are used (fewer than 30, so no draw). VVA is reported, not pass/fail. Every VVA point falls in a TIN-filled area.</p>';
  };

  // ---------- 9 comparison ----------
  INIT['Model comparison'] = function () {
    var s = {}; HC.MODELS.forEach(function (m) { s[m.key] = { a: HC.stats(m.key, 'sample'), all: HC.stats(m.key, 'all'), v: HC.vvaStats(m.key) }; });
    function head(k) { var m = HC.model(k); return '<th><span class="colhead"><span class="swatch" style="background:var(--m-' + k + ')"></span>' + m.name + '</span></th>'; }
    var R = [
      ['Aircraft / camera', 'DJI Mavic Mini', 'DJI Mini 4 Pro'],
      ['Flight', 'Litchi mission - 21 Oct 2026', 'manual checkpoint - 21 Oct 2026'],
      ['Images', '~ 245 captured', '713 captured - 506 used'],
      ['GCP tagging', '9 GCPs', '9 GCPs'],
      ['Mesh / LAS', '32.5 M points', '39.6 M points'],
      ['Horizontal RMSE reported', HC.cm(s.A.a.repH) + ' cm', HC.cm(s.B.a.repH) + ' cm'],
      ['Vertical RMSE reported (NVA)', HC.cm(s.A.a.repV) + ' cm', HC.cm(s.B.a.repV) + ' cm'],
      ['Mean ΔZ (bias)', HC.scm(s.A.a.meanZ) + ' cm', HC.scm(s.B.a.meanZ) + ' cm'],
      ['Largest |ΔZ|', HC.cm(s.A.a.maxZ) + ' cm', HC.cm(s.B.a.maxZ) + ' cm'],
      ['All usable NVA (RMSE H / V)', HC.cm(s.A.all.repH) + ' / ' + HC.cm(s.A.all.repV) + ' cm (' + s.A.all.nV + ')', HC.cm(s.B.all.repH) + ' / ' + HC.cm(s.B.all.repV) + ' cm (' + s.B.all.nV + ')'],
      ['VVA RMSE (DTM v2)', HC.cm(s.A.v.rmse) + ' cm', HC.cm(s.B.v.rmse) + ' cm'],
      ['Result', '<span class="pass">MEETS BOTH</span>', '<span class="pass">MEETS BOTH</span>']
    ];
    $('cmp').innerHTML = '<thead><tr><th></th>' + head('A') + head('B') + '</tr></thead><tbody>' + R.map(function (r) { return '<tr><th scope="row">' + r[0] + '</th><td>' + r[1] + '</td><td>' + r[2] + '</td></tr>'; }).join('') + '</tbody>' +
      '<tfoot><tr><td colspan="3" class="tiny muted">Accuracy rows: the same 30-point stratified random sample for both models, checkpoint survey error included. Mark 15 excluded from both; mark 8 fell outside Model B.</td></tr></tfoot>';
  };

  // ---------- 10 conclusions ----------
  INIT['Conclusions'] = function () {
    var a = HC.stats('A', 'sample'), b = HC.stats('B', 'sample'), vb = HC.vvaStats('B');
    $('concl').innerHTML = [
      'Both aircraft were capable of beating the ASPRS targets by a wide margin: horizontal ' + HC.cm(a.repH) + ' cm (A) and ' + HC.cm(b.repH) + ' cm (B) against 5 cm; vertical ' + HC.cm(a.repV) + ' cm and ' + HC.cm(b.repV) + ' cm against 10 cm.',
      'The older Mavic Mini did slightly better than the Mini 4 Pro on this site for accuracy, but the Mini 4 Pro produced a brighter, more vibrant model. Model B sits ' + HC.scm(b.meanZ) + ' cm high on average; Model A ' + HC.scm(a.meanZ) + ' cm.',
      'Vegetation is the limit. Under grass and brush the bare-earth DTM is about ' + HC.cm(vb.rmse, 0) + ' cm RMSE in every model, and only after an aggressive filter.',
      'Control was challenging to establish this far out of town. Cell phone reception (NTRIP) issues, forgotten equipment, weather, and the hilly distance from site to control monument all played a part.'
    ].map(function (t) { return '<li>' + t + '</li>'; }).join('');
  };

  // ---------- start ----------
  function fromHash() { var n = parseInt((location.hash || '').replace('#', ''), 10); return isNaN(n) ? 0 : n - 1; }
  window.addEventListener('hashchange', function () { var n = fromHash(); if (n !== cur) go(n); });
  go(fromHash());
})();
