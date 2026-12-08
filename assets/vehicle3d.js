/* Lumai Return: smooth WebGL render (three.js r128, vendored).
 * Body: 41 parametric sections of the OML baseline (lumai-lifting-body, Sep 2026).
 * Fins, rudders, split body flaps and nozzle: indicative concept geometry, sizing in progress.
 * Falls back to the canvas renderer in vehicle.js if WebGL is unavailable. */
(function (root) {
  "use strict";
  function upperZ(sec, y) { y = Math.abs(y); for (var j = 0; j < 10; j++) { var a = sec[j], b = sec[j + 1]; if (a[1] >= y && b[1] <= y) { var t = (a[1] - y) / ((a[1] - b[1]) || 1e-9); return a[2] + (b[2] - a[2]) * t; } } return sec[10][2]; }
  function lowerZ(sec, y) { for (var j = 20; j < 32; j++) { var a = sec[j], b = sec[j + 1]; if (a[1] <= y && b[1] >= y) { var t = (y - a[1]) / ((b[1] - a[1]) || 1e-9); return a[2] + (b[2] - a[2]) * t; } } return sec[26][2]; }
  function secAt(G, x) { var n = G.sections.length, i = Math.round(x / G.length_m * (n - 1)); return G.sections[Math.max(0, Math.min(n - 1, i))]; }

  function mount(host, G, opts) {
    opts = opts || {};
    var T = root.THREE, renderer = null;
    if (T) { try { renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" }); } catch (e) { renderer = null; } }
    if (!renderer) {
      var cv = document.createElement("canvas"); cv.style.cssText = "width:100%;height:100%;display:block;touch-action:pan-y;cursor:grab"; host.appendChild(cv);
      var fb = root.LumaiVehicle ? root.LumaiVehicle.VehicleView(cv, G, opts) : null;
      return { setMode: function (m) { if (fb) fb.mode = m === "sections" ? "lines" : "solid"; }, fallback: true, view: fb };
    }
    var CX = G.length_m / 2 + 0.03, CZ = 0.03;
    function P(x, y, z) { return new T.Vector3(x - CX, z - CZ, y); }        // OML (x aft, y right, z up) -> three (y up)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = T.sRGBEncoding; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.78;
    var el = renderer.domElement; el.style.cssText = "width:100%;height:100%;display:block;touch-action:pan-y;cursor:grab"; host.appendChild(el);
    var scene = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, 0.05, 60);

    // studio environment for reflections
    (function () {
      var env = new T.Scene(), sg = new T.SphereGeometry(10, 32, 16), cols = [];
      var pos = sg.attributes.position;
      for (var i = 0; i < pos.count; i++) { var y = pos.getY(i) / 10, c = y > 0 ? 0.05 + 0.5 * Math.pow(y, 1.6) : 0.02; cols.push(c, c, c * 1.02); }
      sg.setAttribute("color", new T.Float32BufferAttribute(cols, 3));
      env.add(new T.Mesh(sg, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
      function box(w, h, x, y, z, k) { var m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(k, k, k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); }
      box(5, 2.4, -4, 6, 5, 2.2); box(2.5, 8, 7, 2, -4, 1.8); box(8, 1.0, 0, -3, 7, 0.35);
      var pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, 0.035).texture; pm.dispose();
    })();
    var key = new T.DirectionalLight(0xffffff, 0.9); key.position.set(-2.5, 4, 3); scene.add(key);
    var rim = new T.DirectionalLight(0xdfe8ff, 1.3); rim.position.set(3, 1.6, -3.5); scene.add(rim);
    scene.add(new T.HemisphereLight(0xffffff, 0x101012, 0.25));

    var veh = new T.Group(); scene.add(veh);
    var S = G.sections, n = S.length;
    function grid(j0, j1, colorFn) {
      var pos = [], col = [], idx = [], w = j1 - j0 + 1;
      for (var i = 0; i < n; i++) for (var j = j0; j <= j1; j++) { var p = S[i][j]; var v = P(p[0], p[1], p[2]); pos.push(v.x, v.y, v.z); var c = colorFn(p[0], j); col.push(c, c, c); }
      for (i = 0; i < n - 1; i++) for (j = 0; j < w - 1; j++) { var a = i * w + j, b = (i + 1) * w + j; idx.push(a, b, b + 1, a, b + 1, a + 1); }
      var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
      return g;
    }
    function orient(g, probe, wantY) { // flip winding if the probe vertex normal points the wrong way
      var nn = g.attributes.normal; if (Math.sign(nn.getY(probe)) !== wantY) { var ix = g.index.array; for (var k = 0; k < ix.length; k += 3) { var t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } g.index.needsUpdate = true; g.computeVertexNormals(); }
      return g;
    }
    var noseFn = function (x) { return x < 0.06 ? 0.05 : x < 0.11 ? 0.05 + 0.95 * (x - 0.06) / 0.05 : 1.0; };
    var gUp = orient(grid(0, 20, noseFn), 20 * 21 + 10, 1);
    var gLo = orient(grid(20, 32, function () { return 1; }), 20 * 13 + 6, -1);
    var mWhite = new T.MeshPhysicalMaterial({ color: 0xe4e5e8, vertexColors: true, roughness: 0.5, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.3 });
    var mTps = new T.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.88, metalness: 0.0 });
    var mDark = new T.MeshStandardMaterial({ color: 0x050506, roughness: 1.0, metalness: 0.0, side: T.DoubleSide });
    var mRud = new T.MeshPhysicalMaterial({ color: 0xcfd0d5, roughness: 0.45, clearcoat: 0.3 });
    var mFin = new T.MeshPhysicalMaterial({ color: 0xe9e9ec, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35 });
    var mFlap = new T.MeshStandardMaterial({ color: 0x121214, roughness: 0.75 });
    var mMetal = new T.MeshStandardMaterial({ color: 0xa8aab0, roughness: 0.28, metalness: 0.9, side: T.DoubleSide });
    var body = new T.Group(); body.add(new T.Mesh(gUp, mWhite)); body.add(new T.Mesh(gLo, mTps)); veh.add(body);
    // aft base
    var last = S[n - 1], shp = new T.Shape(); last.forEach(function (p, k) { if (k === 0) shp.moveTo(p[1], p[2] - CZ); else shp.lineTo(p[1], p[2] - CZ); });
    var base = new T.Mesh(new T.ShapeGeometry(shp), mDark); base.rotation.y = Math.PI / 2; base.position.x = last[0][0] - CX - 0.001; body.add(base);

    function slab(pts, thick, mat) { // pts: 4 OML points, extruded both ways along the plate normal
      var v = pts.map(function (p) { return P(p[0], p[1], p[2]); });
      var nrm = new T.Vector3().subVectors(v[1], v[0]).cross(new T.Vector3().subVectors(v[3], v[0])).normalize().multiplyScalar(thick / 2);
      var A = v.map(function (q) { return q.clone().add(nrm); }), B = v.map(function (q) { return q.clone().sub(nrm); });
      var tri = [], quads = [[A[0], A[1], A[2], A[3]], [B[3], B[2], B[1], B[0]], [A[0], B[0], B[1], A[1]], [A[1], B[1], B[2], A[2]], [A[2], B[2], B[3], A[3]], [A[3], B[3], B[0], A[0]]];
      quads.forEach(function (q) { [q[0], q[1], q[2], q[0], q[2], q[3]].forEach(function (p) { tri.push(p.x, p.y, p.z); }); });
      var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(tri, 3)); g.computeVertexNormals();
      var m = new T.Mesh(g, mat); m.material.side = T.DoubleSide; return m;
    }
    var parts = new T.Group(); veh.add(parts);
    // twin canted fins + rudders
    [1, -1].forEach(function (s) {
      var y0 = 0.235 * s, cant = 22 * Math.PI / 180, span = 0.24, sw = Math.tan(46 * Math.PI / 180);
      function rp(x) { return [x, y0, upperZ(secAt(G, x), y0) - 0.006]; }
      var r0 = rp(0.80);
      function tp(x) { return [x, r0[1] + s * Math.sin(cant) * span, r0[2] + Math.cos(cant) * span]; }
      parts.add(slab([rp(0.80), rp(1.10), tp(1.135), tp(0.80 + span * sw)], 0.008, mFin));
      var rud = slab([rp(1.10), rp(1.20), tp(1.215), tp(1.135)], 0.007, mRud); parts.add(rud);
    });
    // split body flaps, 10 deg down
    var hx = 1.19, ch = 0.085, dl = 10 * Math.PI / 180, hs = S[n - 1];
    [1, -1].forEach(function (s) {
      var ys = [0.03, 0.08, 0.13, 0.18, 0.23, 0.27];
      for (var k = 0; k < ys.length - 1; k++) {
        var ya = ys[k] * s, yb = ys[k + 1] * s, za = lowerZ(hs, ya) + 0.004, zb = lowerZ(hs, yb) + 0.004;
        parts.add(slab([[hx, ya, za], [hx, yb, zb], [hx + ch * Math.cos(dl), yb, zb - ch * Math.sin(dl)], [hx + ch * Math.cos(dl), ya, za - ch * Math.sin(dl)]], 0.007, mFlap));
      }
    });
    // 400 N nozzle
    var prof = [[0.016, 0], [0.019, 0.008], [0.026, 0.025], [0.034, 0.045], [0.04, 0.066]].map(function (q) { return new T.Vector2(q[0], q[1]); });
    var noz = new T.Mesh(new T.LatheGeometry(prof, 40), mMetal); noz.rotation.z = -Math.PI / 2; noz.position.copy(P(1.2, 0, 0.0)); parts.add(noz);
    var thr = new T.Mesh(new T.CircleGeometry(0.038, 32), new T.MeshBasicMaterial({ color: 0x050505 })); thr.rotation.y = Math.PI / 2; thr.position.copy(P(1.262, 0, 0.0)); parts.add(thr);

    // section lines ("engineering view")
    var lp = [];
    for (var i = 0; i < n; i++) for (var j = 0; j < S[i].length - 1; j++) { var a = P(S[i][j][0], S[i][j][1], S[i][j][2]), b = P(S[i][j + 1][0], S[i][j + 1][1], S[i][j + 1][2]); lp.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    for (j = 0; j < 32; j += 2) for (i = 0; i < n - 1; i++) { a = P(S[i][j][0], S[i][j][1], S[i][j][2]); b = P(S[i + 1][j][0], S[i + 1][j][1], S[i + 1][j][2]); lp.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    var lg = new T.BufferGeometry(); lg.setAttribute("position", new T.Float32BufferAttribute(lp, 3));
    var lines = new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0x9a9aa0, transparent: true, opacity: 0.5 })); lines.visible = false; veh.add(lines);

    // stage glow
    var gc = document.createElement("canvas"); gc.width = gc.height = 256; var gx = gc.getContext("2d"), rg = gx.createRadialGradient(128, 128, 0, 128, 128, 128);
    rg.addColorStop(0, "rgba(255,255,255,0.16)"); rg.addColorStop(1, "rgba(255,255,255,0)"); gx.fillStyle = rg; gx.fillRect(0, 0, 256, 256);
    var floor = new T.Mesh(new T.PlaneGeometry(2.2, 1.2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(gc), transparent: true, depthWrite: false }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.16 - CZ - 0.11; scene.add(floor);

    var st = { yaw: opts.yaw != null ? opts.yaw : -38, pitch: opts.pitch != null ? opts.pitch : 16, auto: opts.auto !== false, mode: "render", visible: true };
    function frame() {
      var w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
      if (el.width !== Math.round(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
      var vf = cam.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * cam.aspect);
      var d = 1.1 * Math.max(0.78 / Math.tan(hf / 2) * (opts.fill ? 0.7 / opts.fill : 1), 0.42 / Math.tan(vf / 2));
      var yw = st.yaw * Math.PI / 180, pt = st.pitch * Math.PI / 180;
      cam.position.set(d * Math.cos(pt) * Math.sin(-yw), d * Math.sin(pt), d * Math.cos(pt) * Math.cos(yw)); cam.lookAt(0, -0.01, 0);
      renderer.render(scene, cam);
    }
    var drag = false, lx = 0, ly = 0, idle = 0, lastT = 0;
    el.addEventListener("pointerdown", function (e) { drag = true; lx = e.clientX; ly = e.clientY; el.style.cursor = "grabbing"; try { el.setPointerCapture(e.pointerId); } catch (x) {} });
    el.addEventListener("pointermove", function (e) { if (!drag) return; st.yaw += (e.clientX - lx) * 0.4; st.pitch = Math.max(-70, Math.min(70, st.pitch + (e.clientY - ly) * 0.3)); lx = e.clientX; ly = e.clientY; idle = performance.now(); if (opts.onMove) opts.onMove(st); });
    ["pointerup", "pointercancel"].forEach(function (ev) { el.addEventListener(ev, function () { drag = false; el.style.cursor = "grab"; idle = performance.now(); }); });
    if ("IntersectionObserver" in window) { var vio = new IntersectionObserver(function (es) { st.visible = es[0].isIntersecting; }); vio.observe(host); }
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function loop(t) {
      if (st.visible) { if (st.auto && !drag && !reduce && t - idle > 2500) { st.yaw -= Math.min(0.6, (t - lastT) * 0.006); if (opts.onMove) opts.onMove(st); } frame(); }
      lastT = t; requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
    return {
      setMode: function (m) { st.mode = m; var sec = m === "sections"; body.visible = !sec; parts.visible = !sec; lines.visible = sec; },
      state: st, fallback: false
    };
  }
  root.LumaiVehicle3D = { mount: mount };
})(typeof window !== "undefined" ? window : globalThis);
