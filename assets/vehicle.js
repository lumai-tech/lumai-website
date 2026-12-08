/* Lumai Return: shaded 3D view of the OML baseline plus indicative control surfaces.
 * Body = 41 parametric sections from lumai-lifting-body. Fins, rudders, split body flaps
 * and the 400 N nozzle are indicative concept geometry (sizing in progress). */
(function (root) {
  "use strict";
  var MAT = {
    white:  [233, 234, 237, 0.30, 26],   // r,g,b, specular, shininess
    rudder: [206, 208, 213, 0.30, 26],
    tps:    [30, 30, 33, 0.22, 18],
    nose:   [44, 44, 47, 0.35, 30],
    flap:   [38, 38, 41, 0.25, 18],
    base:   [16, 16, 18, 0.05, 8],
    nozzle: [150, 152, 158, 0.75, 40],
    throat: [8, 8, 9, 0.0, 4]
  };
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function lerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

  function upperZ(sec, y) { // walk right shoulder -> deck crown (indices 0..10), y decreasing
    y = Math.abs(y);
    for (var j = 0; j < 10; j++) {
      var a = sec[j], b = sec[j + 1];
      if ((a[1] >= y && b[1] <= y)) { var t = (a[1] - y) / ((a[1] - b[1]) || 1e-9); return a[2] + (b[2] - a[2]) * t; }
    }
    return sec[10][2];
  }
  function lowerZ(sec, y) { // lower hull indices 20..32 run y from -hw to +hw
    for (var j = 20; j < 32; j++) {
      var a = sec[j], b = sec[j + 1];
      if ((a[1] <= y && b[1] >= y)) { var t = (y - a[1]) / ((b[1] - a[1]) || 1e-9); return a[2] + (b[2] - a[2]) * t; }
    }
    return sec[26][2];
  }
  function secAt(G, x) { var n = G.sections.length, i = Math.round(x / G.length_m * (n - 1)); return G.sections[Math.max(0, Math.min(n - 1, i))]; }

  function buildMesh(G) {
    var S = G.sections, n = S.length, m = S[0].length - 1, polys = [];
    var zc = 0.04;
    function add(pts, mat, twoSided) { polys.push({ p: pts, m: mat, two: !!twoSided }); }
    for (var i = 0; i < n - 1; i++) {
      for (var j = 0; j < m; j++) {
        var q = [S[i][j], S[i + 1][j], S[i + 1][j + 1], S[i][j + 1]];
        var xm = (S[i][0][0] + S[i + 1][0][0]) / 2;
        var mat = (j >= 20) ? "tps" : "white";
        if (xm < 0.075) mat = "nose";
        if (i === 0) q = [S[0][0], S[1][j], S[1][j + 1]];
        add(q, mat);
      }
    }
    // aft base cap
    var last = S[n - 1], c = [last[0][0], 0, zc];
    for (j = 0; j < m; j++) add([c, last[j + 1], last[j]], "base");
    // twin canted fins with rudders (indicative)
    [1, -1].forEach(function (s) {
      var y0 = 0.235 * s, cant = 24 * Math.PI / 180, span = 0.21, sweep = Math.tan(50 * Math.PI / 180);
      var d = [0, s * Math.sin(cant), Math.cos(cant)];
      function rootPt(x) { return [x, y0, upperZ(secAt(G, x), y0) - 0.004]; }
      function tipPt(x) { var r = rootPt(0.86); return [x, r[1] + d[1] * span, r[2] + d[2] * span]; }
      var rLE = rootPt(0.86), rH = rootPt(1.12), rTE = rootPt(1.20);
      var tLE = tipPt(0.86 + span * sweep), tH = tipPt(1.165), tTE = tipPt(1.215);
      var steps = 6;
      for (var k = 0; k < steps; k++) {
        var a = k / steps, b = (k + 1) / steps;
        add([lerp(rLE, tLE, a), lerp(rLE, tLE, b), lerp(rH, tH, b), lerp(rH, tH, a)], "white", true);
        add([lerp(rH, tH, a), lerp(rH, tH, b), lerp(rTE, tTE, b), lerp(rTE, tTE, a)], "rudder", true);
      }
    });
    // split body flaps on the aft lower surface, deflected 10 deg (indicative)
    var hx = 1.115, chord = 0.105, dl = 10 * Math.PI / 180, hs = secAt(G, hx);
    [1, -1].forEach(function (s) {
      var ys = [0.03, 0.07, 0.11, 0.15, 0.19, 0.23, 0.26];
      for (var k = 0; k < ys.length - 1; k++) {
        var ya = ys[k] * s, yb = ys[k + 1] * s;
        var ha = [hx, ya, lowerZ(hs, ya) - 0.002], hb = [hx, yb, lowerZ(hs, yb) - 0.002];
        var ta = [hx + chord * Math.cos(dl), ya, ha[2] - chord * Math.sin(dl)], tb = [hx + chord * Math.cos(dl), yb, hb[2] - chord * Math.sin(dl)];
        add([ha, hb, tb, ta], "flap", true);
      }
    });
    // 400 N nozzle on the base
    var nz = [1.2, 0, 0.0], seg = 18;
    for (var k2 = 0; k2 < seg; k2++) {
      var a0 = 2 * Math.PI * k2 / seg, a1 = 2 * Math.PI * (k2 + 1) / seg;
      function ring(r, x, a) { return [x, r * Math.cos(a), nz[2] + r * Math.sin(a)]; }
      add([ring(0.02, 1.2, a0), ring(0.042, 1.262, a0), ring(0.042, 1.262, a1), ring(0.02, 1.2, a1)], "nozzle", true);
      add([[1.262, 0, nz[2]], ring(0.04, 1.262, a0), ring(0.04, 1.262, a1)], "throat", true);
    }
    // outward normals for the closed body
    polys.forEach(function (P) {
      var p = P.p, nn = norm(cross(sub(p[1], p[0]), sub(p[p.length - 1], p[0])));
      if (p.length === 3 && P.m !== "base") nn = norm(cross(sub(p[1], p[0]), sub(p[2], p[0])));
      var ctr = [0, 0, 0]; p.forEach(function (v) { ctr[0] += v[0]; ctr[1] += v[1]; ctr[2] += v[2]; });
      ctr = [ctr[0] / p.length, ctr[1] / p.length, ctr[2] / p.length]; P.c = ctr;
      if (!P.two) {
        var out = P.m === "base" ? [1, 0, 0] : sub(ctr, [Math.min(Math.max(ctr[0], 0.15), 1.1), 0, zc]);
        if (nn[0] * out[0] + nn[1] * out[1] + nn[2] * out[2] < 0) nn = [-nn[0], -nn[1], -nn[2]];
      }
      P.n = nn;
    });
    return polys;
  }

  function VehicleView(canvas, G, opts) {
    opts = opts || {};
    var ctx = canvas.getContext("2d"), polys = buildMesh(G), dpr = Math.min(window.devicePixelRatio || 1, 2);
    var self = { yaw: opts.yaw != null ? opts.yaw : -38, pitch: opts.pitch != null ? opts.pitch : 18, mode: "solid", W: 0, H: 0, auto: opts.auto !== false };
    var cx = G.length_m / 2 + 0.03, cz = 0.04, L = norm([-0.35, 0.75, 0.6]), V = [0, 0, 1];
    var Hh = norm([L[0] + V[0], L[1] + V[1], L[2] + V[2]]);
    function size() { var r = canvas.getBoundingClientRect(); self.W = r.width; self.H = r.height; canvas.width = r.width * dpr; canvas.height = r.height * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    function rot(v, cy, sy, cp, sp, isN) {
      var x = isN ? v[0] : v[0] - cx, y = v[1], z = isN ? v[2] : v[2] - cz;
      var x1 = x * cy - y * sy, y1 = x * sy + y * cy;
      var y2 = y1 * cp - z * sp, z2 = y1 * sp + z * cp;
      return [x1, z2, -y2]; // u right, v up, w toward viewer
    }
    self.draw = function () {
      var W = self.W, H = self.H; ctx.clearRect(0, 0, W, H);
      var ry = self.yaw * Math.PI / 180, rp = self.pitch * Math.PI / 180, cy = Math.cos(ry), sy = Math.sin(ry), cp = Math.cos(rp), sp = Math.sin(rp);
      var sc = Math.min(W * (opts.fill || 0.7) / 1.3, H * 0.95 / 0.62), camD = 3.2;
      // soft ground shadow
      var g = ctx.createRadialGradient(W / 2, H * 0.80, 4, W / 2, H * 0.80, sc * 0.62);
      g.addColorStop(0, "rgba(255,255,255,.07)"); g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(W / 2, H * 0.80, sc * 0.62, sc * 0.1, 0, 0, Math.PI * 2); ctx.fill();
      var list = [];
      for (var i = 0; i < polys.length; i++) {
        var P = polys[i], n = rot(P.n, cy, sy, cp, sp, true);
        if (self.mode === "solid" && !P.two && n[2] < -0.02) continue;
        if (P.two && n[2] < 0) n = [-n[0], -n[1], -n[2]];
        var pts = [], depth = 0;
        for (var k = 0; k < P.p.length; k++) {
          var r = rot(P.p[k], cy, sy, cp, sp, false), f = camD / (camD - r[2]);
          pts.push([W / 2 + r[0] * sc * f, H * 0.47 - r[1] * sc * f]); depth += r[2];
        }
        list.push({ pts: pts, d: depth / P.p.length, n: n, m: P.m });
      }
      list.sort(function (a, b) { return a.d - b.d; });
      for (i = 0; i < list.length; i++) {
        var it = list[i], M = MAT[it.m], pp = it.pts;
        ctx.beginPath(); ctx.moveTo(pp[0][0], pp[0][1]);
        for (k = 1; k < pp.length; k++) ctx.lineTo(pp[k][0], pp[k][1]);
        ctx.closePath();
        if (self.mode === "solid") {
          var lam = Math.max(0, it.n[0] * L[0] + it.n[1] * L[1] + it.n[2] * L[2]);
          var spec = Math.pow(Math.max(0, it.n[0] * Hh[0] + it.n[1] * Hh[1] + it.n[2] * Hh[2]), M[4]) * M[3] * 255;
          var rim = Math.pow(1 - Math.max(0, it.n[2]), 3) * 40;
          var sh = 0.30 + 0.70 * lam;
          var col = "rgb(" + Math.min(255, Math.round(M[0] * sh + spec + rim * (M[0] < 100 ? 1 : 0.2))) + "," + Math.min(255, Math.round(M[1] * sh + spec + rim * (M[0] < 100 ? 1 : 0.2))) + "," + Math.min(255, Math.round(M[2] * sh + spec + rim * (M[0] < 100 ? 1.1 : 0.2))) + ")";
          ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 0.7; ctx.stroke();
        } else {
          ctx.strokeStyle = it.m === "white" || it.m === "tps" || it.m === "nose" ? "rgba(245,245,247,.22)" : "rgba(92,242,180,.75)";
          ctx.lineWidth = 0.8; ctx.stroke();
        }
      }
    };
    var drag = false, lx = 0, ly = 0, idle = 0;
    canvas.addEventListener("pointerdown", function (e) { drag = true; lx = e.clientX; ly = e.clientY; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} });
    canvas.addEventListener("pointermove", function (e) { if (!drag) return; self.yaw += (e.clientX - lx) * 0.4; self.pitch = Math.max(-75, Math.min(75, self.pitch + (e.clientY - ly) * 0.3)); lx = e.clientX; ly = e.clientY; idle = performance.now(); if (opts.onMove) opts.onMove(self); });
    ["pointerup", "pointercancel"].forEach(function (ev) { canvas.addEventListener(ev, function () { drag = false; idle = performance.now(); }); });
    window.addEventListener("resize", function () { size(); self.draw(); });
    size();
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches, lastT = 0;
    function loop(t) {
      if (self.auto && !drag && !reduce && t - idle > 2500) { self.yaw += Math.min(0.5, (t - lastT) * 0.004); if (opts.onMove) opts.onMove(self); }
      lastT = t; self.draw(); requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
    return self;
  }
  root.LumaiVehicle = { VehicleView: VehicleView, buildMesh: buildMesh };
})(typeof window !== "undefined" ? window : globalThis);
