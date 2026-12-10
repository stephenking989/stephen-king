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
  // on the Workflow slide the bottom arrows step through the stages first, like the arrow keys
  function step(d) {
    if (slides[cur].dataset.title === 'Workflow' && wfStep(d)) return;
    go(cur + d);
    // arriving on Workflow: start at stage 1 going forward, at the last stage going back
    if (slides[cur].dataset.title === 'Workflow') { wf = d > 0 ? 0 : WF.length - 1; renderWf(); }
  }
  $('prev').onclick = function () { step(-1); };
  $('next').onclick = function () { step(1); };
  $('fs').onclick = toggleFs;
  // after a dropdown or slider is used, hand the arrow keys back to the slides
  document.addEventListener('change', function (e) { if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') e.target.blur(); });
  document.addEventListener('pointerup', function (e) { if (e.target.tagName === 'INPUT' && e.target.type === 'range') e.target.blur(); });
  function toggleFs() { if (!document.fullscreenElement) document.documentElement.requestFullscreen(); else document.exitFullscreen(); }
  document.addEventListener('keydown', function (e) {
    if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
    var k = e.key;
    if (k === 'ArrowRight' || k === 'PageDown' || k === ' ') { e.preventDefault(); step(1); }
    else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); step(-1); }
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

  // ---------- 9 contours ----------
  var KC = window.HAMPTON_CONTOURS, NSV = 'http://www.w3.org/2000/svg';
  function sv(tag, attrs, parent) { var e = document.createElementNS(NSV, tag); for (var a in attrs) e.setAttribute(a, attrs[a]); if (parent) parent.appendChild(e); return e; }
  function tipOn(node, fn) {
    node.addEventListener('pointerenter', function (e) { HC.tip(fn(), e.clientX, e.clientY); });
    node.addEventListener('pointermove', function (e) { HC.tip(fn(), e.clientX, e.clientY); });
    node.addEventListener('pointerleave', function () { HC.tip(null); });
  }
  // DTM minus GNSS at the checkpoints: RealityScan DTM v2 (checkpoints.js) and Global Mapper DTM (contours.js)
  function dtmStats(k, src, grp) {
    var z = HC.data.points.filter(function (p) { return p.t === grp && (grp === 'VVA' || p.use); }).map(function (p) {
      return src === 'GM' ? (KC.gm[p.id] ? KC.gm[p.id][k] : null) : (p.dtm ? p.dtm[k] : null);
    }).filter(function (v) { return v != null; });
    var a = z.map(Math.abs).sort(function (x, y) { return x - y; });
    return { n: z.length, rmse: HC.rms(z), mean: HC.mean(z), p95: a[Math.max(0, Math.ceil(0.95 * a.length) - 1)] };
  }
  function scm0(v) { var t = HC.scm(v); return /^[−-]?0\.0$/.test(t) ? '0.0' : t; }
  var kst = { models: ['A', 'B'], lines: 'all', bg: 'B_ortho', hl: null };
  function KMap(host) {
    var W = HC.ext[2] - HC.ext[0], H = HC.ext[3] - HC.ext[1], self = this;
    this.W = W; this.H = H; this.vb = [0, 0, W, H];
    var svg = this.svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'kmap', role: 'img', 'aria-label': '0.5 m contours for Model A and Model B' }, host);
    this.img = sv('image', { x: 0, y: 0, width: W, height: H, preserveAspectRatio: 'none' }, svg);
    this.g = {}; this.paths = [];
    ['A', 'B'].forEach(function (k) {
      var g = self.g[k] = sv('g', {}, svg);
      KC.lines[k].forEach(function (L) {
        var f = L[2], d = 'M' + f[0] + ',' + f[1];
        for (var i = 2; i < f.length; i += 2) d += 'L' + f[i] + ',' + f[i + 1];
        var idx = L[0] % 2.5 === 0; // index lines every 2.5 m
        var p = sv('path', { d: d, class: 'kl', stroke: 'var(--m-' + k + ')', 'stroke-width': idx ? 2.8 : 1.4 }, g);
        var h = sv('path', { d: d, class: 'kh' }, g);
        var len = 0; for (var j = 2; j < f.length; j += 2) len += Math.hypot(f[j] - f[j - 2], f[j + 1] - f[j - 1]);
        var rec = { k: k, z: L[0], idx: idx, p: p, h: h, f: f, len: len };
        self.paths.push(rec);
        h.addEventListener('pointerenter', function () { kHover(rec); });
        h.addEventListener('pointerleave', function () { kHover(null); });
      });
    });
    this.gLab = sv('g', {}, svg); this.gScale = sv('g', {}, svg);
    this._bind();
  }
  KMap.prototype.setVb = function (vb) {
    var W = this.W, H = this.H;
    vb[2] = Math.max(8, Math.min(W, vb[2])); vb[3] = vb[2] * H / W;
    vb[0] = Math.max(-W * 0.1, Math.min(W * 1.1 - vb[2], vb[0])); vb[1] = Math.max(-H * 0.1, Math.min(H * 1.1 - vb[3], vb[1]));
    this.vb = vb; this.svg.setAttribute('viewBox', vb.join(' ')); this.draw();
  };
  KMap.prototype.draw = function () {
    var self = this, vb = this.vb, fs = vb[2] / 42;
    this.img.style.display = kst.bg === 'none' ? 'none' : '';
    if (kst.bg !== 'none') this.img.setAttribute('href', 'img/' + kst.bg + '.webp');
    this.paths.forEach(function (r) {
      var on = kst.models.indexOf(r.k) >= 0 && (kst.lines === 'all' || r.idx);
      r.p.style.display = r.h.style.display = on ? '' : 'none';
      r.p.classList.toggle('hl', kst.hl != null && r.z === kst.hl);
    });
    while (this.gLab.firstChild) this.gLab.removeChild(this.gLab.firstChild);
    // label index lines of the last model shown, at the vertex nearest the line middle
    var lk = kst.models[kst.models.length - 1], placed = [];
    this.paths.forEach(function (r) {
      if (r.k !== lk || !r.idx || r.len < 25 || kst.models.indexOf(r.k) < 0) return;
      var m = Math.floor(r.f.length / 4) * 2, x = r.f[m], y = r.f[m + 1];
      if (x < vb[0] || x > vb[0] + vb[2] || y < vb[1] || y > vb[1] + vb[3]) return;
      if (placed.some(function (q) { return Math.hypot(q[0] - x, q[1] - y) < fs * 5; })) return;
      placed.push([x, y]);
      var t = sv('text', { x: x, y: y, class: 'klab', fill: '#fff', 'font-size': fs, 'text-anchor': 'middle', 'dominant-baseline': 'middle' }, self.gLab);
      t.textContent = r.z.toFixed(1);
    });
    while (this.gScale.firstChild) this.gScale.removeChild(this.gScale.firstChild);
    var len = vb[2] > 60 ? 20 : (vb[2] > 25 ? 10 : 5), x0 = vb[0] + vb[2] * 0.04, y0 = vb[1] + vb[3] * 0.95, th = vb[3] / 150;
    sv('rect', { x: x0, y: y0 - th, width: len, height: th, fill: '#fff' }, this.gScale);
    sv('text', { x: x0, y: y0 - th * 2.2, class: 'klab', fill: '#fff', 'font-size': vb[3] / 34 }, this.gScale).textContent = len + ' m';
    sv('text', { x: vb[0] + vb[2] * 0.95, y: vb[1] + vb[3] * 0.08, class: 'klab', fill: '#fff', 'text-anchor': 'end', 'font-size': vb[3] / 26 }, this.gScale).textContent = 'N ↑';
  };
  KMap.prototype.reset = function () { this.setVb([10, 8, this.W - 16, this.H - 16]); };
  KMap.prototype._bind = function () {
    var self = this, svg = this.svg, pts = new Map(), pinch = null;
    svg.style.touchAction = 'none';
    function toSvg(cx, cy) { var r = svg.getBoundingClientRect(), vb = self.vb; return [vb[0] + (cx - r.left) / r.width * vb[2], vb[1] + (cy - r.top) / r.height * vb[3]]; }
    function zoomAt(cx, cy, f) { var p = toSvg(cx, cy), vb = self.vb.slice(), nw = Math.max(8, Math.min(self.W, vb[2] * f)), k = nw / vb[2]; self.setVb([p[0] - (p[0] - vb[0]) * k, p[1] - (p[1] - vb[1]) * k, nw, nw]); }
    svg.addEventListener('wheel', function (e) { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(e.deltaY * 0.0015)); }, { passive: false });
    svg.addEventListener('pointerdown', function (e) { svg.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch = null; });
    svg.addEventListener('pointermove', function (e) {
      if (!pts.has(e.pointerId)) return;
      var p = pts.get(e.pointerId), dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 1) { var r = svg.getBoundingClientRect(), vb = self.vb.slice(); vb[0] -= dx / r.width * vb[2]; vb[1] -= dy / r.height * vb[3]; self.setVb(vb); }
      else if (pts.size === 2) { var a = Array.from(pts.values()), d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); if (pinch) zoomAt((a[0].x + a[1].x) / 2, (a[0].y + a[1].y) / 2, pinch / d); pinch = d; }
    });
    function up(e) { pts.delete(e.pointerId); pinch = null; }
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    svg.addEventListener('dblclick', function () { self.reset(); });
  };
  var kmap;
  function kHoverIdle() {
    return '<h3>Reading the map</h3><div class="legend3d" style="flex-wrap:wrap;gap:.4em 1.2em">' +
      HC.MODELS.map(function (m) { return '<span><i class="lkey" style="border-color:var(--m-' + m.key + ')"></i>' + m.name + '</span>'; }).join('') +
      '<span><i class="lkey" style="border-color:var(--muted)"></i>index line, every 2.5 m</span><span><i class="lkey thin" style="border-color:var(--muted)"></i>0.5 m</span></div>' +
      '<p class="muted" style="margin:.4em 0 0">Hover a line to light up that elevation in both models.</p>';
  }
  function kHover(r) {
    kst.hl = r ? r.z : null; kmap.draw();
    if (!r) { $('k-hover').innerHTML = kHoverIdle(); return; }
    var other = r.k === 'A' ? 'B' : 'A', has = KC.lines[other].some(function (L) { return L[0] === r.z; });
    $('k-hover').innerHTML = '<h3><span class="swatch" style="background:var(--m-' + r.k + ')"></span>' + r.z.toFixed(1) + ' m contour · ' + HC.model(r.k).name + '</h3>' +
      '<p class="muted" style="margin:0">' + (r.idx ? 'Index line (every 2.5 m)' : 'Minor line (0.5 m)') + '. ' +
      (has ? 'Shown in white in both models. Where the white lines split, the surfaces differ slightly.' : HC.model(other).name + ' has no ' + r.z.toFixed(1) + ' m line: Model A reaches about 6 m further east along the road.') + '</p>';
  }
  INIT['Contours'] = function () {
    var A = KC.stats.A, B = KC.stats.B, ag = KC.agree;
    $('k-models').innerHTML = HC.MODELS.map(function (m) { return '<button class="chip" data-k="' + m.key + '" aria-pressed="true"><span class="swatch" style="background:var(--m-' + m.key + ')"></span>' + m.name + '</button>'; }).join('');
    $('k-models').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var k = b.dataset.k, i = kst.models.indexOf(k);
      if (i >= 0 && kst.models.length > 1) kst.models.splice(i, 1); else if (i < 0) kst.models.push(k);
      kst.models.sort();
      Array.prototype.forEach.call(this.children, function (c) { c.setAttribute('aria-pressed', String(kst.models.indexOf(c.dataset.k) >= 0)); });
      kmap.draw();
    });
    seg('k-lines', function (v) { kst.lines = v; kmap.draw(); });
    seg('k-bg', function (v) { kst.bg = v; kmap.draw(); });
    $('k-reset').onclick = function () { kmap.reset(); };
    var gA = dtmStats('A', 'GM', 'NVA'), gB = dtmStats('B', 'GM', 'NVA'), vA = dtmStats('A', 'GM', 'VVA'), vB = dtmStats('B', 'GM', 'VVA');
    function head(k) { return '<th><span class="colhead"><span class="swatch" style="background:var(--m-' + k + ')"></span>' + HC.model(k).name + '</span></th>'; }
    var R = [
      ['Contour lines', A.lines, B.lines],
      ['Levels', A.min.toFixed(1) + '–' + A.max.toFixed(1) + ' m (' + A.levels + ')', B.min.toFixed(1) + '–' + B.max.toFixed(1) + ' m (' + B.levels + ')'],
      ['Minor / 2.5 m / 5 m', A.minor + ' / ' + A.inter + ' / ' + A.major, B.minor + ' / ' + B.inter + ' / ' + B.major],
      ['Points kept as ground', (KC.meta.A.ground * 100).toFixed(1) + ' %', (KC.meta.B.ground * 100).toFixed(1) + ' %'],
      ['DTM vs NVA, RMSE', HC.cm(gA.rmse) + ' cm', HC.cm(gB.rmse) + ' cm'],
      ['DTM vs VVA, mean ΔZ', HC.scm(vA.mean) + ' cm', HC.scm(vB.mean) + ' cm']
    ];
    $('k-stats').innerHTML = '<table class="cmp" style="font-size:.85em"><thead><tr><th></th>' + head('A') + head('B') + '</tr></thead><tbody>' + R.map(function (r) { return '<tr><th scope="row">' + r[0] + '</th><td class="num">' + r[1] + '</td><td class="num">' + r[2] + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<p class="tiny muted" style="margin:.5em 0 0">Global Mapper Pro: Grid MCC ground filter, TIN DTM at 0.1 m, contours smoothed, loops under 2 m dropped. Same settings for both models.</p>';
    $('k-agree').innerHTML = '<h3>How well the two sets agree</h3><div class="kbig">' +
      '<div><b>' + Math.round(ag.cmed * 100) + ' cm</b><span>median gap between matching contours</span></div>' +
      '<div><b>' + Math.round(ag.c25 * 100) + ' %</b><span>of contour length within 25 cm of the other model</span></div>' +
      '<div><b>' + Math.round(ag.w5 * 100) + ' %</b><span>of DTM cells within 5 cm (' + ag.area.toLocaleString('en-CA') + ' m² overlap)</span></div></div>' +
      '<p class="tiny muted" style="margin:.6em 0 0">On a gentle slope 1 cm of height moves a contour several centimetres sideways, so the lines split most on the flat field. Under the southern shrub band both DTMs sit about ' + HC.cm((vA.mean + vB.mean) / 2, 0) + ' cm high (brush kept as ground), so contours there are approximate.</p>';
    $('k-hover').innerHTML = kHoverIdle();
    kmap = new KMap($('k-map'));
    kmap.reset();
  };

  // ---------- 10 surface comparison ----------
  INIT['Surface comparison'] = function () {
    var S = [
      { k: 'A', src: 'RS', name: 'A · RealityScan DTM v2', short: 'A RS v2' },
      { k: 'B', src: 'RS', name: 'B · RealityScan DTM v2', short: 'B RS v2' },
      { k: 'A', src: 'GM', name: 'A · Global Mapper', short: 'A GM' },
      { k: 'B', src: 'GM', name: 'B · Global Mapper', short: 'B GM' }
    ];
    S.forEach(function (s) { s.nva = dtmStats(s.k, s.src, 'NVA'); s.vva = dtmStats(s.k, s.src, 'VVA'); });
    var host = $('s-chart'), W = 640, Hh = 330, L = 40, Rr = 12, T = 28, Bm = 66, pw = W - L - Rr, ph = Hh - T - Bm, max = 0.35;
    var svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + Hh, class: 'chart', role: 'img', 'aria-label': 'DTM vertical RMSE against checkpoints for four surfaces' }, host);
    svg.style.height = '100%';
    sv('text', { x: L, y: 16, class: 'ctitle' }, svg).textContent = 'Bare-earth DTM vertical RMSE against the GNSS checkpoints';
    var y = function (v) { return T + ph - v / max * ph; };
    for (var g = 0; g <= max + 1e-9; g += 0.05) {
      sv('line', { x1: L, x2: W - Rr, y1: y(g), y2: y(g), class: g === 0 ? 'axis' : 'grid' }, svg);
      sv('text', { x: L - 6, y: y(g) + 4, class: 'tick', 'text-anchor': 'end' }, svg).textContent = Math.round(g * 100);
    }
    sv('text', { x: 10, y: T + ph / 2, class: 'tick', transform: 'rotate(-90 10 ' + (T + ph / 2) + ')', 'text-anchor': 'middle' }, svg).textContent = 'cm';
    var groups = [{ g: 'nva', label: 'NVA · open ground (n ' + S[0].nva.n + '–' + S[1].nva.n + ')' }, { g: 'vva', label: 'VVA · grass and brush (n ' + S[0].vva.n + ')' }];
    var gw = pw / 2, bw = Math.min(44, gw / 6);
    groups.forEach(function (G, gi) {
      var gx = L + gw * gi;
      sv('text', { x: gx + gw / 2, y: Hh - 10, class: 'tick', 'text-anchor': 'middle' }, svg).textContent = G.label;
      S.forEach(function (s, i) {
        var st = s[G.g], cx = gx + gw / 2 + (i - 1.5) * (bw + 8), top = y(Math.min(st.rmse, max));
        var gmSrc = s.src === 'GM';
        sv('path', { d: 'M' + (cx - bw / 2) + ',' + y(0) + ' V' + (top + 4) + ' q0,-4 4,-4 H' + (cx + bw / 2 - 4) + ' q4,0 4,4 V' + y(0) + ' z', fill: 'var(--m-' + s.k + ')', 'fill-opacity': gmSrc ? 0.45 : 1, stroke: 'var(--m-' + s.k + ')', 'stroke-width': gmSrc ? 1.5 : 0 }, svg);
        sv('text', { x: cx, y: top - 6, class: 'vlabel', 'text-anchor': 'middle' }, svg).textContent = HC.cm(st.rmse);
        sv('text', { x: cx, y: y(0) + 15, class: 'tick', 'text-anchor': 'middle' }, svg).textContent = s.k;
        if (i % 2 === 0) sv('text', { x: cx + (bw + 8) / 2, y: y(0) + 32, class: 'tick', 'text-anchor': 'middle', 'font-size': 10 }, svg).textContent = s.src === 'GM' ? 'Global Mapper' : 'RealityScan v2';
        var hit = sv('rect', { x: cx - bw / 2 - 4, y: T, width: bw + 8, height: ph, class: 'hitbox' }, svg);
        tipOn(hit, function () { return '<strong>' + s.name + '</strong><br>' + G.label.split(' (')[0] + '<br>RMSE <b>' + HC.cm(st.rmse, 1) + ' cm</b> · mean ΔZ ' + scm0(st.mean) + ' cm<br>95th pct |ΔZ| ' + HC.cm(st.p95) + ' cm · n = ' + st.n; });
      });
    });
    var ty = y(HC.TARGET.V);
    sv('line', { x1: L, x2: L + gw - 6, y1: ty, y2: ty, class: 'target' }, svg);
    sv('text', { x: L + gw - 6, y: ty - 5, class: 'tlabel', 'text-anchor': 'end' }, svg).textContent = 'NVA target ' + Math.round(HC.TARGET.V * 100) + ' cm';
    var rows = S.map(function (s) {
      return '<tr><th scope="row"><span class="swatch" style="background:var(--m-' + s.k + ');opacity:' + (s.src === 'GM' ? .5 : 1) + '"></span>' + s.name + '</th><td class="num">' + HC.cm(s.nva.rmse) + '</td><td class="num">' + scm0(s.nva.mean) + '</td><td class="num">' + HC.cm(s.vva.rmse) + '</td><td class="num">' + HC.scm(s.vva.mean) + '</td><td class="num">' + HC.cm(s.vva.p95) + '</td></tr>';
    }).join('');
    $('s-table').innerHTML = '<table class="cmp"><thead><tr><th>DTM (cm)</th><th>NVA RMSE</th><th>NVA mean</th><th>VVA RMSE</th><th>VVA mean</th><th>VVA 95 %</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<p class="tiny muted" style="margin:.5em 0 0">ΔZ = DTM − GNSS, bilinear at each checkpoint, mark 15 excluded. Survey error not added (raw DTM check). RealityScan DTM v2 used the aggressive vegetation pass; Global Mapper used its standard ground filter, which keeps brush as ground. The contours come from the Global Mapper DTMs.</p>';
    var ag = KC.agree;
    $('s-agree').innerHTML = '<div class="kbig"><div><b>' + HC.scm(ag.median) + ' cm</b><span>median A − B</span></div><div><b>' + Math.round(ag.w10 * 100) + ' %</b><span>of cells within 10 cm</span></div><div><b>' + HC.cm(ag.p95, 0) + ' cm</b><span>95th pct |A − B|</span></div></div>' +
      '<p class="tiny muted" style="margin:.6em 0 0">Open ground is grey: the two aircraft agree there. The colour sits in the shrub band, ditches and data edges, where each TIN interpolated differently.</p>';
  };

  // ---------- 11 comparison ----------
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
      ['0.5 m contours (Global Mapper)', KC.stats.A.lines + ' lines, ' + KC.stats.A.min.toFixed(0) + '–' + KC.stats.A.max.toFixed(0) + ' m', KC.stats.B.lines + ' lines, ' + KC.stats.B.min.toFixed(0) + '–' + KC.stats.B.max.toFixed(0) + ' m'],
      ['Result', '<span class="pass">MEETS BOTH</span>', '<span class="pass">MEETS BOTH</span>']
    ];
    $('cmp').innerHTML = '<thead><tr><th></th>' + head('A') + head('B') + '</tr></thead><tbody>' + R.map(function (r) { return '<tr><th scope="row">' + r[0] + '</th><td>' + r[1] + '</td><td>' + r[2] + '</td></tr>'; }).join('') + '</tbody>' +
      '<tfoot><tr><td colspan="3" class="tiny muted">Accuracy rows: the same 30-point stratified random sample for both models, checkpoint survey error included. Mark 15 excluded from both; mark 8 fell outside Model B.</td></tr></tfoot>';
  };

  // ---------- 12 conclusions ----------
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
