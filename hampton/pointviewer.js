/* Hampton point cloud viewer: plain WebGL 1, no libraries.
   Cloud files: [u32 header length][JSON header][u16 x,y,z][u8 r,g,b][u8 class]
   Local coordinates: x = E - 315860, y = N - 4975345, z = H - 50 (EPSG:2961, CGVD2013). */
(function () {
  'use strict';

  function parseCloud(buf) {
    var dv = new DataView(buf);
    var hl = dv.getUint32(0, true);
    var header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
    var n = header.n, off = 4 + hl;
    return {
      header: header, n: n, min: header.min, scale: header.scale,
      pos: new Uint16Array(buf, off, n * 3),
      rgb: new Uint8Array(buf, off + n * 6, n * 3),
      cls: new Uint8Array(buf, off + n * 9, n)
    };
  }
  function base64ToBuffer(b64) {
    var bin = atob(b64), len = bin.length, out = new Uint8Array(len);
    for (var i = 0; i < len; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
  }
  function fetchCloud(url, onProgress) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status + ' for ' + url);
      var total = +r.headers.get('Content-Length') || 0;
      if (!r.body || !r.body.getReader) return r.arrayBuffer();
      var reader = r.body.getReader(), chunks = [], got = 0;
      function pump() {
        return reader.read().then(function (res) {
          if (res.done) {
            var out = new Uint8Array(got), o = 0;
            chunks.forEach(function (c) { out.set(c, o); o += c.length; });
            return out.buffer;
          }
          chunks.push(res.value); got += res.value.length;
          if (onProgress) onProgress(total ? got / total : 0, got);
          return pump();
        });
      }
      return pump();
    }).then(parseCloud);
  }

  // --- small matrix helpers (column-major) ---
  function perspective(fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
  }
  function lookAt(e, c, u) {
    var zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2], l = Math.hypot(zx, zy, zz);
    zx /= l; zy /= l; zz /= l;
    var xx = u[1] * zz - u[2] * zy, xy = u[2] * zx - u[0] * zz, xz = u[0] * zy - u[1] * zx;
    l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
    var yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return [xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
      -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1];
  }
  function mul(a, b) {
    var o = new Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  }

  var VS = [
    'attribute vec3 aQ; attribute vec3 aC; attribute float aK;',
    'uniform vec3 uMin; uniform vec3 uScale; uniform mat4 uMVP;',
    'uniform float uSize; uniform float uProj; uniform float uMode; uniform float uGround;',
    'varying vec3 vC;',
    'vec3 ramp(float t){',
    '  t=clamp(t,0.0,1.0);',
    '  vec3 c0=vec3(38.,70.,140.)/255., c1=vec3(40.,140.,170.)/255., c2=vec3(90.,180.,110.)/255.;',
    '  vec3 c3=vec3(220.,210.,110.)/255., c4=vec3(200.,120.,60.)/255., c5=vec3(245.,245.,245.)/255.;',
    '  if(t<0.18) return mix(c0,c1,t/0.18);',
    '  if(t<0.35) return mix(c1,c2,(t-0.18)/0.17);',
    '  if(t<0.55) return mix(c2,c3,(t-0.35)/0.20);',
    '  if(t<0.75) return mix(c3,c4,(t-0.55)/0.20);',
    '  return mix(c4,c5,(t-0.75)/0.25);',
    '}',
    'void main(){',
    '  vec3 p=uMin+aQ*uScale;',
    '  gl_Position=uMVP*vec4(p,1.0);',
    '  if(uGround>0.5 && aK!=2.0){ gl_Position=vec4(2.0,2.0,2.0,1.0); }',
    '  gl_PointSize=clamp(uSize*uProj/gl_Position.w,1.0,14.0);',
    '  if(uMode<0.5) vC=aC;',
    '  else if(uMode<1.5) vC=ramp(p.z/12.0);',
    '  else vC=(aK==2.0)?vec3(0.78,0.66,0.45):vec3(0.25,0.58,0.36);',
    '}'].join('\n');
  var FS = 'precision mediump float; varying vec3 vC; void main(){ gl_FragColor=vec4(vC,1.0); }';
  var MVS = [
    'attribute vec3 aP; attribute vec3 aC; uniform mat4 uMVP; uniform float uPx; varying vec3 vC;',
    'void main(){ gl_Position=uMVP*vec4(aP,1.0); gl_PointSize=uPx; vC=aC; }'].join('\n');
  var MFS = [
    'precision mediump float; varying vec3 vC;',
    'void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d); if(r>0.5) discard;',
    ' vec3 c = r>0.36 ? vec3(1.0) : vC; gl_FragColor=vec4(c,1.0); }'].join('\n');

  function compile(gl, vs, fs) {
    function sh(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    var p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }

  function PointViewer(canvas, opts) {
    opts = opts || {};
    this.canvas = canvas;
    this.panes = opts.panes || 1;
    this.maxDpr = opts.maxDpr || 2;
    this.bg = opts.bg || [0.067, 0.094, 0.086];
    var gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL is not available in this browser.');
    this.gl = gl;
    this.prog = compile(gl, VS, FS);
    this.mprog = compile(gl, MVS, MFS);
    this.clouds = [];
    this.markers = null;
    this.mode = 0; this.ground = false; this.size = opts.pointSize || 0.12;
    this.markerPx = opts.markerPx || 7;
    this.home = opts.home || { target: [5, 2, 3], yaw: -2.1, pitch: 0.62, dist: 115 };
    this.resetView(true);
    this.onPick = null;
    this._dirty = true;
    this._bind();
    var self = this;
    if (window.ResizeObserver) new ResizeObserver(function () { self.requestRender(); }).observe(canvas);
    window.addEventListener('resize', function () { self.requestRender(); });
    this.requestRender();
  }
  PointViewer.parseCloud = parseCloud;
  PointViewer.fetchCloud = fetchCloud;
  PointViewer.fromBase64 = function (b64) { return parseCloud(base64ToBuffer(b64)); };

  PointViewer.prototype.resetView = function (silent) {
    var h = this.home;
    this.target = h.target.slice(); this.yaw = h.yaw; this.pitch = h.pitch; this.dist = h.dist;
    if (!silent) this.requestRender();
  };
  PointViewer.prototype.setView = function (v) {
    if (v.target) this.target = v.target.slice();
    if (v.yaw != null) this.yaw = v.yaw;
    if (v.pitch != null) this.pitch = v.pitch;
    if (v.dist != null) this.dist = v.dist;
    this.requestRender();
  };
  PointViewer.prototype.setPanes = function (n) { this.panes = n; this.requestRender(); };
  PointViewer.prototype.setCloud = function (i, cloud) {
    var gl = this.gl, old = this.clouds[i];
    if (old) { gl.deleteBuffer(old.bq); gl.deleteBuffer(old.bc); gl.deleteBuffer(old.bk); }
    if (!cloud) { this.clouds[i] = null; this.requestRender(); return; }
    var c = { cloud: cloud, n: cloud.n };
    c.bq = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, c.bq); gl.bufferData(gl.ARRAY_BUFFER, cloud.pos, gl.STATIC_DRAW);
    c.bc = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, c.bc); gl.bufferData(gl.ARRAY_BUFFER, cloud.rgb, gl.STATIC_DRAW);
    c.bk = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, c.bk); gl.bufferData(gl.ARRAY_BUFFER, cloud.cls, gl.STATIC_DRAW);
    this.clouds[i] = c;
    this.requestRender();
  };
  /* markers: [{x,y,z,color:[r,g,b] 0-1, data}] in local coordinates */
  PointViewer.prototype.setMarkers = function (list) {
    var gl = this.gl;
    this.markerList = list || [];
    if (!list || !list.length) { this.markers = null; this.requestRender(); return; }
    var p = new Float32Array(list.length * 3), c = new Float32Array(list.length * 3);
    list.forEach(function (m, i) { p[i * 3] = m.x; p[i * 3 + 1] = m.y; p[i * 3 + 2] = m.z; c[i * 3] = m.color[0]; c[i * 3 + 1] = m.color[1]; c[i * 3 + 2] = m.color[2]; });
    if (!this.markers) this.markers = { bp: gl.createBuffer(), bc: gl.createBuffer() };
    gl.bindBuffer(gl.ARRAY_BUFFER, this.markers.bp); gl.bufferData(gl.ARRAY_BUFFER, p, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.markers.bc); gl.bufferData(gl.ARRAY_BUFFER, c, gl.STATIC_DRAW);
    this.markers.n = list.length;
    this.requestRender();
  };
  PointViewer.prototype.set = function (k, v) { this[k] = v; this.requestRender(); };
  PointViewer.prototype.requestRender = function () {
    var self = this;
    if (this._raf) return;
    this._raf = requestAnimationFrame(function () { self._raf = 0; self.render(); });
  };

  PointViewer.prototype._eye = function () {
    var cp = Math.cos(this.pitch);
    return [this.target[0] + this.dist * cp * Math.cos(this.yaw), this.target[1] + this.dist * cp * Math.sin(this.yaw), this.target[2] + this.dist * Math.sin(this.pitch)];
  };
  PointViewer.prototype._paneRect = function (i) {
    var W = this.canvas.width, H = this.canvas.height, n = this.panes;
    var w = Math.floor(W / n);
    return [i * w, 0, (i === n - 1) ? W - i * w : w, H];
  };
  PointViewer.prototype._mvp = function (aspect) {
    // widen the vertical field of view for narrow panes so the whole site still fits
    this._fov = 0.75 * Math.max(1, Math.min(1.9, 1.15 / aspect));
    var proj = perspective(this._fov, aspect, Math.max(0.2, this.dist / 200), this.dist * 6 + 300);
    return mul(proj, lookAt(this._eye(), this.target, [0, 0, 1]));
  };
  PointViewer.prototype.render = function () {
    var gl = this.gl, cv = this.canvas;
    var dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);
    var w = Math.max(1, Math.round(cv.clientWidth * dpr)), h = Math.max(1, Math.round(cv.clientHeight * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.disable(gl.SCISSOR_TEST);
    gl.viewport(0, 0, w, h);
    gl.clearColor(this.bg[0], this.bg[1], this.bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.SCISSOR_TEST);
    for (var i = 0; i < this.panes; i++) {
      var r = this._paneRect(i);
      gl.viewport(r[0], r[1], r[2], r[3]); gl.scissor(r[0], r[1], r[2], r[3]);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      var mvp = this._mvp(r[2] / r[3]);
      var projScale = r[3] / (2 * Math.tan(this._fov / 2));
      var c = this.clouds[i];
      gl.enable(gl.DEPTH_TEST);
      if (c) {
        var p = this.prog; gl.useProgram(p);
        var cl = c.cloud;
        gl.uniform3f(gl.getUniformLocation(p, 'uMin'), cl.min[0], cl.min[1], cl.min[2]);
        gl.uniform3f(gl.getUniformLocation(p, 'uScale'), cl.scale[0], cl.scale[1], cl.scale[2]);
        gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uMVP'), false, mvp);
        gl.uniform1f(gl.getUniformLocation(p, 'uSize'), this.size);
        gl.uniform1f(gl.getUniformLocation(p, 'uProj'), projScale);
        gl.uniform1f(gl.getUniformLocation(p, 'uMode'), this.mode);
        gl.uniform1f(gl.getUniformLocation(p, 'uGround'), this.ground ? 1 : 0);
        var aQ = gl.getAttribLocation(p, 'aQ'), aC = gl.getAttribLocation(p, 'aC'), aK = gl.getAttribLocation(p, 'aK');
        gl.bindBuffer(gl.ARRAY_BUFFER, c.bq); gl.enableVertexAttribArray(aQ); gl.vertexAttribPointer(aQ, 3, gl.UNSIGNED_SHORT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, c.bc); gl.enableVertexAttribArray(aC); gl.vertexAttribPointer(aC, 3, gl.UNSIGNED_BYTE, true, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, c.bk); gl.enableVertexAttribArray(aK); gl.vertexAttribPointer(aK, 1, gl.UNSIGNED_BYTE, false, 0, 0);
        gl.drawArrays(gl.POINTS, 0, c.n);
        gl.disableVertexAttribArray(aQ); gl.disableVertexAttribArray(aC); gl.disableVertexAttribArray(aK);
      }
      if (this.markers && this.showMarkers !== false) {
        var m = this.mprog; gl.useProgram(m); gl.disable(gl.DEPTH_TEST);
        gl.uniformMatrix4fv(gl.getUniformLocation(m, 'uMVP'), false, mvp);
        gl.uniform1f(gl.getUniformLocation(m, 'uPx'), this.markerPx * dpr);
        var aP = gl.getAttribLocation(m, 'aP'), aMC = gl.getAttribLocation(m, 'aC');
        gl.bindBuffer(gl.ARRAY_BUFFER, this.markers.bp); gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.markers.bc); gl.enableVertexAttribArray(aMC); gl.vertexAttribPointer(aMC, 3, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.POINTS, 0, this.markers.n);
        gl.disableVertexAttribArray(aP); gl.disableVertexAttribArray(aMC);
      }
    }
    if (this.onRender) this.onRender();
  };

  // screen position (CSS px, relative to canvas) of a local point in pane i
  PointViewer.prototype.project = function (x, y, z, i) {
    var cv = this.canvas, n = this.panes, cw = cv.clientWidth / n, ch = cv.clientHeight;
    var m = this._mvp(cw / ch);
    var X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], Wc = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (Wc <= 0) return null;
    return [(i || 0) * cw + (X / Wc * 0.5 + 0.5) * cw, (1 - (Y / Wc * 0.5 + 0.5)) * ch];
  };
  PointViewer.prototype._pick = function (cx, cy) {
    if (!this.markerList || !this.markerList.length || this.showMarkers === false) return null;
    var n = this.panes, cw = this.canvas.clientWidth / n, pane = Math.min(n - 1, Math.floor(cx / cw));
    var best = null, bd = 18;
    for (var k = 0; k < this.markerList.length; k++) {
      var mk = this.markerList[k], s = this.project(mk.x, mk.y, mk.z, pane);
      if (!s) continue;
      var d = Math.hypot(s[0] - cx, s[1] - cy);
      if (d < bd) { bd = d; best = mk; }
    }
    return best;
  };

  PointViewer.prototype._bind = function () {
    var self = this, cv = this.canvas, pts = new Map(), last = null, moved = 0, pinch = null;
    cv.style.touchAction = 'none';
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    cv.addEventListener('pointerdown', function (e) {
      cv.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button, shift: e.shiftKey });
      moved = 0; last = null; pinch = null;
    });
    cv.addEventListener('pointermove', function (e) {
      if (!pts.has(e.pointerId)) return;
      var p = pts.get(e.pointerId), dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      if (pts.size === 1) {
        if (p.b === 2 || p.b === 1 || p.shift) self._pan(dx, dy);
        else { self.yaw -= dx * 0.006; self.pitch = Math.max(0.05, Math.min(1.55, self.pitch + dy * 0.005)); }
        self.requestRender();
      } else if (pts.size === 2) {
        var a = Array.from(pts.values()), d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), mx = (a[0].x + a[1].x) / 2, my = (a[0].y + a[1].y) / 2;
        if (pinch) {
          self.dist = Math.max(4, Math.min(400, self.dist * pinch.d / d));
          self._pan(mx - pinch.mx, my - pinch.my);
          self.requestRender();
        }
        pinch = { d: d, mx: mx, my: my };
      }
    });
    function up(e) {
      if (!pts.has(e.pointerId)) return;
      var p = pts.get(e.pointerId);
      pts.delete(e.pointerId); pinch = null;
      if (moved < 6 && pts.size === 0 && self.onPick) {
        var r = cv.getBoundingClientRect(), hit = self._pick(p.x - r.left, p.y - r.top);
        self.onPick(hit);
      }
    }
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', function (e) {
      e.preventDefault();
      self.dist = Math.max(4, Math.min(400, self.dist * Math.exp(e.deltaY * 0.0012)));
      self.requestRender();
    }, { passive: false });
    cv.addEventListener('dblclick', function () { self.resetView(); });
  };
  PointViewer.prototype._pan = function (dx, dy) {
    var s = this.dist * 0.0016 * (900 / Math.max(300, this.canvas.clientHeight));
    var cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    // screen right r = (-sin yaw, cos yaw); forward f = (-cos yaw, -sin yaw). target -= r*dx, target += f*dy
    this.target[0] += (dx * sy - dy * cy) * s;
    this.target[1] += (-dx * cy - dy * sy) * s;
    this.target[0] = Math.max(-80, Math.min(80, this.target[0]));
    this.target[1] = Math.max(-80, Math.min(80, this.target[1]));
  };

  window.PointViewer = PointViewer;
})();
