/* Lumai Return, flight-story renderer (three.js r128, vendored).
 * Body: OML sections from lumai-lifting-body (rfd.geometry.section_at, 41 sections).
 * Fins, rudders, split body flaps, engine, RCS, bay door, parafoil and payload cassette: indicative concept geometry.
 * Engine scaled from Lumai Engine 1 (42.7 mm chamber, 82.7 mm impinging-doublet injector). Cassette styled on the Lumai demonstrator.
 * Articulated: flaps and rudders deflect, plasma sheath, engine plume, parafoil deploy, cassette lift. */
(function (root) {
  "use strict";
  function upperZ(sec, y) { y = Math.abs(y); for (var j = 0; j < 10; j++) { var a = sec[j], b = sec[j + 1]; if (a[1] >= y && b[1] <= y) { var t = (a[1] - y) / ((a[1] - b[1]) || 1e-9); return a[2] + (b[2] - a[2]) * t; } } return sec[10][2]; }
  function lowerZ(sec, y) { for (var j = 20; j < 32; j++) { var a = sec[j], b = sec[j + 1]; if (a[1] <= y && b[1] >= y) { var t = (y - a[1]) / ((b[1] - a[1]) || 1e-9); return a[2] + (b[2] - a[2]) * t; } } return sec[26][2]; }
  function secAt(G, x) { var n = G.sections.length, i = Math.round(x / G.length_m * (n - 1)); return G.sections[Math.max(0, Math.min(n - 1, i))]; }
  var lerp = function (a, b, t) { return a + (b - a) * t; };

  function mount(host, G, opts) {
    opts = opts || {};
    var T = root.THREE, renderer;
    try { renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" }); } catch (e) { return null; }
    var CX = G.length_m / 2 + 0.03, CZ = 0.03;
    function P(x, y, z) { return new T.Vector3(x - CX, z - CZ, y); }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = T.sRGBEncoding; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.8;
    var el = renderer.domElement; el.style.cssText = "width:100%;height:100%;display:block"; host.appendChild(el);
    var scene = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, 0.05, 80);

    // Reflections and light follow the backdrop: 0 = orbit (black sky, blue Earth below, bright limb), 1 = daytime sky, 2 = studio.
    function envFrom(fn, patches) {
      var env = new T.Scene(), sg = new T.SphereGeometry(10, 48, 24), cols = [], pos = sg.attributes.position;
      for (var i = 0; i < pos.count; i++) { var c = fn(pos.getY(i) / 10); cols.push(c[0], c[1], c[2]); }
      sg.setAttribute("color", new T.Float32BufferAttribute(cols, 3));
      env.add(new T.Mesh(sg, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
      patches.forEach(function (q) { var m = new T.Mesh(new T.PlaneGeometry(q[0], q[1]), new T.MeshBasicMaterial({ color: new T.Color(q[5], q[5], q[5]), side: T.DoubleSide })); m.position.set(q[2], q[3], q[4]); m.lookAt(0, 0, 0); env.add(m); });
      var pm = new T.PMREMGenerator(renderer), tex = pm.fromScene(env, 0.035).texture; pm.dispose(); return tex;
    }
    var ENV = [
      envFrom(function (y) { if (y > 0.06) return [0.004, 0.004, 0.006]; if (y > -0.04) { var b = 1 - Math.abs(y - 0.01) / 0.05; return [0.25 + 0.5 * b, 0.36 + 0.55 * b, 0.55 + 0.45 * b]; } var d = Math.min(1, -y * 1.6); return [0.05 - 0.03 * d, 0.09 - 0.05 * d, 0.17 - 0.08 * d]; }, [[1.4, 1.4, -4, 6, 5, 9]]),
      envFrom(function (y) { if (y > 0) { var t = Math.pow(y, 0.6); return [0.62 - 0.32 * t, 0.7 - 0.28 * t, 0.82 - 0.18 * t]; } return [0.16, 0.15, 0.13]; }, [[1.8, 1.8, -4, 6, 5, 6]]),
      envFrom(function (y) { var c = y > 0 ? 0.05 + 0.45 * Math.pow(y, 1.6) : 0.02; return [c, c, c * 1.03]; }, [[5, 2.4, -4, 6, 5, 2.2], [2.5, 8, 7, 2, -4, 1.8], [8, 1, 0, -3, 7, 0.35]])
    ];
    scene.environment = ENV[0];
    var key = new T.DirectionalLight(0xffffff, 1.6); key.position.set(-2.5, 4, 3); scene.add(key);
    var rim = new T.DirectionalLight(0xdfe8ff, 1.3); rim.position.set(3, 1.6, -3.5); scene.add(rim);
    var warm = new T.PointLight(0xff7a33, 0, 3); warm.position.set(-0.3, -0.5, 0.2); scene.add(warm);
    var hemi = new T.HemisphereLight(0xffffff, 0x101012, 0.12); scene.add(hemi);
    // [key colour, key, rim colour, rim, rim y, hemi sky, hemi ground, hemi, exposure]
    var PRE = [
      [0xfff0de, 2.4, 0x8fb4ff, 0.75, -1.4, 0x020305, 0x2f5598, 0.5, 0.82],
      [0xfff6ec, 1.9, 0xe4ecff, 0.9, 1.6, 0xbccadf, 0x4d463a, 0.45, 0.8],
      [0xffffff, 1.6, 0xdfe8ff, 1.3, 1.6, 0xffffff, 0x101012, 0.12, 0.8]
    ].map(function (q) { return { kc: new T.Color(q[0]), k: q[1], rc: new T.Color(q[2]), r: q[3], ry: q[4], hs: new T.Color(q[5]), hg: new T.Color(q[6]), h: q[7], ex: q[8] }; });
    var envIdx = 0;
    function lights(e) {
      var i = Math.max(0, Math.min(1, Math.floor(e))), t = Math.max(0, Math.min(1, e - i)), A = PRE[i], B = PRE[i + 1];
      key.color.copy(A.kc).lerp(B.kc, t); key.intensity = lerp(A.k, B.k, t);
      rim.color.copy(A.rc).lerp(B.rc, t); rim.intensity = lerp(A.r, B.r, t); rim.position.set(3, lerp(A.ry, B.ry, t), -3.5);
      hemi.color.copy(A.hs).lerp(B.hs, t); hemi.groundColor.copy(A.hg).lerp(B.hg, t); hemi.intensity = lerp(A.h, B.h, t);
      renderer.toneMappingExposure = lerp(A.ex, B.ex, t);
      var want = e < 0.5 ? 0 : e < 1.5 ? 1 : 2; if (want !== envIdx) { envIdx = want; scene.environment = ENV[want]; }
    }

    var rig = new T.Group(); scene.add(rig);           // flight attitude
    var veh = new T.Group(); rig.add(veh);
    var S = G.sections, n = S.length;
    function grid(j0, j1, colorFn) {
      var pos = [], col = [], uv = [], idx = [], w = j1 - j0 + 1;
      for (var i = 0; i < n; i++) for (var j = j0; j <= j1; j++) { var p = S[i][j], v = P(p[0], p[1], p[2]); pos.push(v.x, v.y, v.z); var c = colorFn(p[0]); col.push(c, c, c); uv.push(p[0] / G.length_m, (j - j0) / (j1 - j0)); }
      for (i = 0; i < n - 1; i++) for (j = 0; j < w - 1; j++) { var a = i * w + j, b = (i + 1) * w + j; idx.push(a, b, b + 1, a, b + 1, a + 1); }
      var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new T.Float32BufferAttribute(col, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
    }
    function orient(g, probe, wantY) { if (Math.sign(g.attributes.normal.getY(probe)) !== wantY) { var ix = g.index.array; for (var k = 0; k < ix.length; k += 3) { var t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } g.index.needsUpdate = true; g.computeVertexNormals(); } return g; }
    var gUp = orient(grid(0, 20, function () { return 1; }), 20 * 21 + 10, 1);
    function canvasTex(w, h, draw) { var c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; }
    var FONT = '600 {s}px "Inter Variable", Inter, "Helvetica Neue", Arial, sans-serif';
    function spaced(x, text, cx, cy, size, track) { x.font = FONT.replace("{s}", size); var ws = text.split("").map(function (ch) { return x.measureText(ch).width; }), tot = ws.reduce(function (a, b) { return a + b; }, 0) + track * (text.length - 1), px = cx - tot / 2; text.split("").forEach(function (ch, i) { x.fillText(ch, px, cy); px += ws[i] + track; }); }
    function flag(x, w, h, plain) { // Union flag centred on the origin, official 1:2 construction with the counterchanged saltire
      var u = h / 30, d = Math.sqrt(w * w + h * h), nx = h / d, ny = w / d;
      x.save(); x.translate(-w / 2, -h / 2); x.beginPath(); x.rect(0, 0, w, h); x.clip();
      x.fillStyle = "#012169"; x.fillRect(0, 0, w, h);
      x.strokeStyle = "#fff"; x.lineWidth = 6 * u; x.beginPath(); x.moveTo(0, 0); x.lineTo(w, h); x.moveTo(w, 0); x.lineTo(0, h); x.stroke();
      [[0, 0, 0, 0, w, h, -nx, ny], [w / 2, 0, w, 0, 0, h, -nx, -ny], [w / 2, h / 2, 0, 0, w, h, nx, -ny], [0, h / 2, w, 0, 0, h, nx, ny]].forEach(function (q) {
        x.save(); x.beginPath(); x.rect(q[0], q[1], w / 2, h / 2); x.clip();
        x.strokeStyle = "#C8102E"; x.lineWidth = 2 * u; x.beginPath(); x.moveTo(q[2] + q[6] * u, q[3] + q[7] * u); x.lineTo(q[4] + q[6] * u, q[5] + q[7] * u); x.stroke(); x.restore(); });
      x.fillStyle = "#fff"; x.fillRect(w / 2 - 5 * u, 0, 10 * u, h); x.fillRect(0, h / 2 - 5 * u, w, 10 * u);
      x.fillStyle = "#C8102E"; x.fillRect(w / 2 - 3 * u, 0, 6 * u, h); x.fillRect(0, h / 2 - 3 * u, w, 6 * u);
      x.restore(); if (!plain) { x.strokeStyle = "rgba(0,0,0,.25)"; x.lineWidth = 1; x.strokeRect(-w / 2, -h / 2, w, h); }
    }
    function drawHull(x, W, H, logo) {
      x.fillStyle = "#dcdde0"; x.fillRect(0, 0, W, H);
      var U = function (m) { return m / G.length_m * W; }, V = function (j) { return H * (1 - j / 20); };
      x.strokeStyle = "rgba(0,0,0,.05)"; x.lineWidth = 1.5;                                                                          // quilted blankets
      for (var qx = 0.26; qx < G.length_m; qx += 0.052) { x.beginPath(); x.moveTo(U(qx), V(0.4)); x.lineTo(U(qx), V(19.6)); x.stroke(); }
      for (var qj = 1.4; qj < 19; qj += 1.45) { x.beginPath(); x.moveTo(U(0.26), V(qj)); x.lineTo(W, V(qj)); x.stroke(); }
      x.fillStyle = "rgba(255,255,255,.35)"; x.fillRect(0, 0, U(0.255), H);                                                          // smooth nose cap
      x.strokeStyle = "rgba(0,0,0,.16)"; x.lineWidth = 2;
      [0.23, 0.48, 0.80, 1.04].forEach(function (m) { x.beginPath(); x.moveTo(U(m), 0); x.lineTo(U(m), H); x.stroke(); });           // panel seams
      [3.5, 16.5].forEach(function (j) { x.beginPath(); x.moveTo(U(0.23), V(j)); x.lineTo(W, V(j)); x.stroke(); });                  // deck chines
      x.fillStyle = "rgba(0,0,0,.2)"; [0.23, 0.48, 0.80, 1.04].forEach(function (m) { for (var yy = 8; yy < H; yy += 22) { x.beginPath(); x.arc(U(m) + 7, yy, 2.1, 0, 7); x.fill(); x.beginPath(); x.arc(U(m) - 7, yy + 11, 2.1, 0, 7); x.fill(); } }); // fasteners
      x.strokeStyle = "rgba(0,0,0,.28)"; x.lineWidth = 2.5; x.strokeRect(U(0.50), V(12.6), U(0.28), V(7.4) - V(12.6));               // payload bay door
      [[0.2, 10, 30], [1.14, 7.6, 22], [1.14, 12.4, 22]].forEach(function (q) { x.fillStyle = "rgba(0,0,0,.035)"; x.fillRect(U(q[0]) - q[2] / 2, V(q[1]) - q[2] / 2, q[2], q[2]); x.strokeStyle = "rgba(0,0,0,.18)"; x.lineWidth = 1.5; x.strokeRect(U(q[0]) - q[2] / 2, V(q[1]) - q[2] / 2, q[2], q[2]); }); // flush antenna windows
      x.lineWidth = 2; x.strokeStyle = "rgba(0,0,0,.24)"; (function () { var x0 = U(0.86), x1 = U(1.1), y0 = V(12.4), y1 = V(7.6), r = 18; x.beginPath(); x.moveTo(x0 + r, y0); x.arcTo(x1, y0, x1, y1, r); x.arcTo(x1, y1, x0, y1, r); x.arcTo(x0, y1, x0, y0, r); x.arcTo(x0, y0, x1, y0, r); x.closePath(); x.stroke(); })(); // parafoil hatch
      x.fillStyle = "rgba(0,0,0,.5)"; [[V(0.6)], [V(19.4)]].forEach(function (q) { x.fillRect(U(0.86), q[0] - 3, U(0.32), 6); });                // array slots at the chine
      x.fillStyle = "rgba(0,0,0,.35)"; [0.53, 0.75].forEach(function (m) { x.fillRect(U(m) - 6, V(12.6) - 3, 12, 6); });
      var k = (W / G.length_m) / ((V(4) - V(6)) / 0.11);                                                                            // aspect correction for the unwrap
      [[V(5), 0], [V(15), 1]].forEach(function (q) { x.fillStyle = "#dcdde0"; x.fillRect(U(0.29), q[0] - 92, U(0.43), 150); });   // clean painted panel for the livery
      [[V(5.4), 0], [V(14.6), 1]].forEach(function (q) {
        x.save(); x.translate(U(0.50), q[0]); if (q[1]) x.rotate(Math.PI); x.scale(k, 1);
        if (logo) { var lh = 80, lw = lh * logo.naturalWidth / logo.naturalHeight || lh * 3.7210; x.drawImage(logo, -lw / 2, -lh / 2, lw, lh); }
        else { x.fillStyle = "#121214"; x.textBaseline = "middle"; spaced(x, "Lumai", 0, 2, 72, 7); }
        x.restore(); });
    }
    var hullTex = canvasTex(2048, 1024, function (x, W, H) { drawHull(x, W, H, null); });
    (function () { var img = new Image(); img.onload = function () { drawHull(hullTex.image.getContext("2d"), hullTex.image.width, hullTex.image.height, img); hullTex.needsUpdate = true; }; img.src = opts.logoUrl || "assets/logo-black.svg"; })();
    var tileTex = canvasTex(1024, 512, function (x, W, H) {
      x.fillStyle = "#0d0d0e"; x.fillRect(0, 0, W, H); var r = 7;
      for (var a = 0; a < 48; a++) for (var b = 0; b < 24; b++) { r = (r * 16807) % 2147483647; var k = 11 + (r % 9); x.fillStyle = "rgb(" + k + "," + k + "," + (k + 1) + ")"; x.fillRect(a * W / 48 + 1, b * H / 24 + 1, W / 48 - 2, H / 24 - 2); }
    });
    var gLo = orient(grid(20, 32, function () { return 1; }), 20 * 13 + 6, -1);
    var mWhite = new T.MeshPhysicalMaterial({ color: 0xffffff, map: hullTex, roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.25, envMapIntensity: 0.55 });
    var mFin = new T.MeshPhysicalMaterial({ color: 0xd8d9dc, roughness: 0.5, clearcoat: 0.25, side: T.DoubleSide });
    var mRud = new T.MeshPhysicalMaterial({ color: 0xc9cbd0, roughness: 0.5, clearcoat: 0.2, side: T.DoubleSide, emissive: 0xff4a00, emissiveIntensity: 0 });
    var mTps = new T.MeshStandardMaterial({ color: 0xffffff, map: tileTex, roughness: 0.86 });
    var mDark = new T.MeshStandardMaterial({ color: 0x050506, roughness: 1, side: T.DoubleSide });
    var mFlap = new T.MeshStandardMaterial({ color: 0x0d0d0f, roughness: 0.75, side: T.DoubleSide, emissive: 0xff5a14, emissiveIntensity: 0 });
    var mEdge = new T.LineBasicMaterial({ color: 0x8a8d94, transparent: true, opacity: 0.85 }), mEdgeD = new T.LineBasicMaterial({ color: 0x3a3c40 });
    var mHinge = new T.MeshStandardMaterial({ color: 0x55575c, roughness: 0.35, metalness: 0.85 });
    var mMetal = new T.MeshStandardMaterial({ color: 0xa8aab0, roughness: 0.28, metalness: 0.9, side: T.DoubleSide });
    veh.add(new T.Mesh(gUp, mWhite)); veh.add(new T.Mesh(gLo, mTps));
    var last = S[n - 1], shp = new T.Shape(); last.forEach(function (p, k) { if (k === 0) shp.moveTo(p[1], p[2] - CZ); else shp.lineTo(p[1], p[2] - CZ); });
    var base = new T.Mesh(new T.ShapeGeometry(shp), mDark); base.rotation.y = Math.PI / 2; base.position.x = last[0][0] - CX - 0.001; veh.add(base);

    function slabGeo(v, thick) { // v: 4 three.js points (already local)
      var nrm = new T.Vector3().subVectors(v[1], v[0]).cross(new T.Vector3().subVectors(v[3], v[0])).normalize().multiplyScalar(thick / 2);
      var A = v.map(function (q) { return q.clone().add(nrm); }), B = v.map(function (q) { return q.clone().sub(nrm); }), tri = [];
      [[A[0], A[1], A[2], A[3]], [B[3], B[2], B[1], B[0]], [A[0], B[0], B[1], A[1]], [A[1], B[1], B[2], A[2]], [A[2], B[2], B[3], A[3]], [A[3], B[3], B[0], A[0]]]
        .forEach(function (q) { [q[0], q[1], q[2], q[0], q[2], q[3]].forEach(function (p) { tri.push(p.x, p.y, p.z); }); });
      var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(tri, 3)); g.computeVertexNormals(); return g;
    }
    function hinged(ptsOML, axisA, axisB, thick, mat) { // returns group pivoting on axis A->B
      var a = P(axisA[0], axisA[1], axisA[2]), b = P(axisB[0], axisB[1], axisB[2]);
      var loc = ptsOML.map(function (p) { return P(p[0], p[1], p[2]).sub(a); });
      var grp = new T.Group(), sg = slabGeo(loc, thick); grp.position.copy(a); grp.add(new T.Mesh(sg, mat)); grp.add(new T.LineSegments(new T.EdgesGeometry(sg, 25), mat === mFlap ? mEdge : mEdgeD));
      grp.userData.axis = new T.Vector3().subVectors(b, a).normalize(); return grp;
    }
    function finLivery(mirror) { return canvasTex(1024, 724, function (x, W, H) {                                              // 0.34 m of chord by 0.24 m of span
        var M = function (m) { return (m - 0.80) / 0.34 * W; }, Hh = function (h) { return H - h / 0.24 * H; };
        var k = 0.115 / 0.34 * W / 64;                                                                                            // Lumai mark, airline style, 115 mm
        x.save(); x.translate(M(1.03), Hh(0.10)); if (mirror) x.scale(-1, 1); x.scale(k, k); x.translate(-32, -32);
        x.strokeStyle = x.fillStyle = "#121214"; x.lineWidth = 6.4; x.lineCap = "round"; x.lineJoin = "round"; x.stroke(new Path2D("M15.23 11.10 L15.23 31.70 L15.23 31.77 L15.23 31.84 L15.23 31.91 L15.23 31.97 L15.23 32.04 L15.23 32.11 L15.23 32.18 L15.23 32.25 L15.23 32.31 L15.23 32.38 L15.23 32.45 L15.23 32.52 L15.23 32.58 L15.23 32.65 L15.23 32.72 L15.23 32.79 L15.23 32.86 L15.23 32.92 L15.23 32.99 L15.23 33.06 L15.23 33.13 L15.23 33.20 L15.23 33.26 L15.23 33.33 L15.23 33.40 L15.23 33.47 L15.23 33.54 L15.23 33.60 L15.23 33.67 L15.24 33.74 L15.24 33.81 L15.24 33.87 L15.24 33.94 L15.24 34.01 L15.24 34.08 L15.24 34.15 L15.24 34.21 L15.24 34.28 L15.25 34.35 L15.25 34.42 L15.25 34.49 L15.25 34.55 L15.25 34.62 L15.25 34.69 L15.26 34.76 L15.26 34.83 L15.26 34.89 L15.26 34.96 L15.26 35.03 L15.27 35.10 L15.27 35.16 L15.27 35.23 L15.27 35.30 L15.28 35.37 L15.28 35.44 L15.28 35.50 L15.28 35.57 L15.29 35.64 L15.29 35.71 L15.29 35.77 L15.30 35.84 L15.30 35.91 L15.30 35.98 L15.31 36.05 L15.31 36.11 L15.32 36.18 L15.32 36.25 L15.32 36.32 L15.33 36.38 L15.33 36.45 L15.34 36.52 L15.34 36.59 L15.35 36.66 L15.35 36.72 L15.36 36.79 L15.36 36.86 L15.37 36.93 L15.37 36.99 L15.38 37.06 L15.38 37.13 L15.39 37.20 L15.40 37.26 L15.40 37.33 L15.41 37.40 L15.42 37.47 L15.42 37.53 L15.43 37.60 L15.44 37.67 L15.44 37.74 L15.45 37.80 L15.46 37.87 L15.47 37.94 L15.47 38.01 L15.48 38.07 L15.49 38.14 L15.50 38.21 L15.51 38.28 L15.52 38.34 L15.53 38.41 L15.54 38.48 L15.54 38.55 L15.55 38.61 L15.56 38.68 L15.57 38.75 L15.58 38.81 L15.59 38.88 L15.60 38.95 L15.61 39.02 L15.63 39.08 L15.64 39.15 L15.65 39.22 L15.66 39.28 L15.67 39.35 L15.68 39.42 L15.70 39.48 L15.71 39.55 L15.72 39.62 L15.73 39.68 L15.75 39.75 L15.76 39.82 L15.77 39.88 L15.79 39.95 L15.80 40.02 L15.81 40.08 L15.83 40.15 L15.84 40.22 L15.86 40.28 L15.87 40.35 L15.89 40.41 L15.90 40.48 L15.92 40.55 L15.93 40.61 L15.95 40.68 L15.97 40.75 L15.98 40.81 L16.00 40.88 L16.02 40.94 L16.03 41.01 L16.05 41.07 L16.07 41.14 L16.09 41.20 L16.11 41.27 L16.12 41.34 L16.14 41.40 L16.16 41.47 L16.18 41.53 L16.20 41.60 L16.22 41.66 L16.24 41.73 L16.26 41.79 L16.28 41.85 L16.30 41.92 L16.32 41.98 L16.35 42.05 L16.37 42.11 L16.39 42.18 L16.41 42.24 L16.43 42.31 L16.46 42.37 L16.48 42.43 L16.50 42.50 L16.53 42.56 L16.55 42.62 L16.57 42.69 L16.60 42.75 L16.62 42.81 L16.65 42.88 L16.67 42.94 L16.70 43.00 L16.73 43.07 L16.75 43.13 L16.78 43.19 L16.81 43.25 L16.83 43.32 L16.86 43.38 L16.89 43.44 L16.92 43.50 L16.94 43.56 L16.97 43.62 L17.00 43.69 L17.03 43.75 L17.06 43.81 L17.09 43.87 L17.12 43.93 L17.15 43.99 L17.18 44.05 L17.21 44.11 L17.24 44.17 L17.28 44.23 L17.31 44.29 L17.34 44.35 L17.37 44.41 L17.40 44.47 L17.44 44.53 L17.47 44.59 L17.51 44.65 L17.54 44.71 L17.57 44.77 L17.61 44.82 L17.64 44.88 L17.68 44.94 L17.71 45.00 L17.75 45.05 L17.79 45.11 L17.82 45.17 L17.86 45.23 L17.90 45.28 L17.94 45.34 L17.97 45.40 L18.01 45.45 L18.05 45.51 L18.09 45.56 L18.13 45.62 L18.17 45.67 L18.21 45.73 L18.25 45.78 L18.29 45.84 L18.33 45.89 L18.37 45.95 L18.41 46.00 L18.45 46.05 L18.50 46.11 L18.54 46.16 L18.58 46.21 L18.62 46.27 L18.67 46.32 L18.71 46.37 L18.75 46.42 L18.80 46.47 L18.84 46.52 L18.89 46.57 L18.93 46.62 L18.98 46.68 L19.03 46.73 L19.07 46.77 L19.12 46.82 L19.17 46.87 L19.21 46.92 L19.26 46.97 L19.31 47.02 L19.36 47.07 L19.40 47.11 L19.45 47.16 L19.50 47.21 L19.55 47.25 L19.60 47.30 L19.65 47.35 L19.70 47.39 L19.75 47.44 L19.80 47.48 L19.85 47.53 L19.91 47.57 L19.96 47.62 L20.01 47.66 L20.06 47.70 L20.11 47.75 L20.17 47.79 L20.22 47.83 L20.27 47.87 L20.33 47.92 L20.38 47.96 L20.43 48.00 L20.49 48.04 L20.54 48.08 L20.60 48.12 L20.65 48.16 L20.71 48.20 L20.76 48.24 L20.82 48.28 L20.88 48.32 L20.93 48.35 L20.99 48.39 L21.04 48.43 L21.10 48.47 L21.16 48.50 L21.21 48.54 L21.27 48.58 L21.33 48.61 L21.39 48.65 L21.45 48.68 L21.50 48.72 L21.56 48.75 L21.62 48.79 L21.68 48.82 L21.74 48.86 L21.80 48.89 L21.86 48.92 L21.92 48.96 L21.98 48.99 L22.03 49.02 L22.09 49.05 L22.15 49.08 L22.22 49.11 L22.28 49.15 L22.34 49.18 L22.40 49.21 L22.46 49.24 L22.52 49.27 L22.58 49.30 L22.64 49.33 L22.70 49.35 L22.76 49.38 L22.83 49.41 L22.89 49.44 L22.95 49.47 L23.01 49.49 L23.07 49.52 L23.14 49.55 L23.20 49.57 L23.26 49.60 L23.32 49.63 L23.39 49.65 L23.45 49.68 L23.51 49.70 L23.58 49.73 L23.64 49.75 L23.70 49.78 L23.77 49.80 L23.83 49.82 L23.89 49.85 L23.96 49.87 L24.02 49.89 L24.09 49.92 L24.15 49.94 L24.21 49.96 L24.28 49.98 L24.34 50.00 L24.41 50.02 L24.47 50.04 L24.54 50.07 L24.60 50.09 L24.67 50.11 L24.73 50.13 L24.80 50.15 L24.86 50.16 L24.93 50.18 L24.99 50.20 L25.06 50.22 L25.12 50.24 L25.19 50.26 L25.25 50.28 L25.32 50.29 L25.38 50.31 L25.45 50.33 L25.52 50.34 L25.58 50.36 L25.65 50.38 L25.71 50.39 L25.78 50.41 L25.85 50.42 L25.91 50.44 L25.98 50.46 L26.04 50.47 L26.11 50.48 L26.18 50.50 L26.24 50.51 L26.31 50.53 L26.38 50.54 L26.44 50.55 L26.51 50.57 L26.58 50.58 L26.64 50.59 L26.71 50.61 L26.78 50.62 L26.84 50.63 L26.91 50.64 L26.98 50.66 L27.04 50.67 L27.11 50.68 L27.18 50.69 L27.24 50.70 L27.31 50.71 L27.38 50.72 L27.45 50.73 L27.51 50.74 L27.58 50.75 L27.65 50.76 L27.71 50.77 L27.78 50.78 L27.85 50.79 L27.92 50.80 L27.98 50.81 L28.05 50.82 L28.12 50.83 L28.18 50.84 L28.25 50.84 L28.32 50.85 L28.39 50.86 L28.45 50.87 L28.52 50.88 L28.59 50.88 L28.66 50.89 L28.72 50.90 L28.79 50.90 L28.86 50.91 L28.93 50.92 L28.99 50.92 L29.06 50.93 L29.13 50.94 L29.20 50.94 L29.27 50.95 L29.33 50.95 L29.40 50.96 L29.47 50.96 L29.54 50.97 L29.60 50.98 L29.67 50.98 L29.74 50.98 L29.81 50.99 L29.87 50.99 L29.94 51.00 L30.01 51.00 L30.08 51.01 L30.15 51.01 L30.21 51.02 L30.28 51.02 L30.35 51.02 L30.42 51.03 L30.48 51.03 L30.55 51.03 L30.62 51.04 L30.69 51.04 L30.76 51.04 L30.82 51.05 L30.89 51.05 L30.96 51.05 L31.03 51.05 L31.09 51.06 L31.16 51.06 L31.23 51.06 L31.30 51.06 L31.37 51.07 L31.43 51.07 L31.50 51.07 L31.57 51.07 L31.64 51.07 L31.71 51.08 L31.77 51.08 L31.84 51.08 L31.91 51.08 L31.98 51.08 L32.04 51.08 L32.11 51.08 L32.18 51.09 L32.25 51.09 L32.32 51.09 L32.38 51.09 L32.45 51.09 L32.52 51.09 L32.59 51.09 L32.66 51.09 L32.72 51.09 L32.79 51.09 L32.86 51.09 L32.93 51.10 L33.00 51.10 L33.06 51.10 L33.13 51.10 L33.20 51.10 L33.27 51.10 L33.33 51.10 L33.40 51.10 L33.47 51.10 L33.54 51.10 L33.61 51.10 L33.67 51.10 L33.74 51.10 L33.81 51.10 L33.88 51.10 L33.95 51.10 L34.01 51.10 L34.08 51.10 L34.15 51.10 L34.22 51.10 L34.29 51.10 L34.35 51.10 L34.42 51.10 L34.49 51.10 L34.56 51.10 L34.62 51.10 L36.57 51.10"));
        x.beginPath(); x.arc(46.97, 51.1, 5.0, 0, 7); x.fill(); x.restore();
        x.save(); x.translate(M(1.0), Hh(0.03)); if (mirror) x.scale(-1, 1); x.fillStyle = "#18181b"; x.textBaseline = "middle"; spaced(x, "LR-1", 0, 3, 96, 10); x.restore(); }); }
    var finTexA = finLivery(false), finTexB = finLivery(true);
    var mFinA = new T.MeshStandardMaterial({ map: finTexA, transparent: true, roughness: 0.5, side: T.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    var mFinB = mFinA.clone(); mFinB.map = finTexB;
    var rudders = [], flaps = [];
    [1, -1].forEach(function (s) {
      var y0 = 0.235 * s, cant = 22 * Math.PI / 180, span = 0.24, sw = Math.tan(46 * Math.PI / 180);
      function rp(x) { return [x, y0, upperZ(secAt(G, x), y0) - 0.006]; }
      var r0 = rp(0.80);
      function tp(x) { return [x, r0[1] + s * Math.sin(cant) * span, r0[2] + Math.cos(cant) * span]; }
      var fg = slabGeo([rp(0.80), rp(1.10), tp(1.135), tp(0.80 + span * sw)].map(function (p) { return P(p[0], p[1], p[2]); }), 0.008);
      veh.add(new T.Mesh(fg, mFin)); veh.add(new T.LineSegments(new T.EdgesGeometry(fg, 25), mEdgeD));
      var le = slabGeo([rp(0.80), rp(0.835), tp(0.80 + span * sw + 0.03), tp(0.80 + span * sw)].map(function (p) { return P(p[0], p[1], p[2]); }), 0.0095); veh.add(new T.Mesh(le, mTps)); // leading-edge heat shield
      var rud = hinged([rp(1.10), rp(1.20), tp(1.215), tp(1.135)], rp(1.10), tp(1.135), 0.007, mRud); veh.add(rud); rudders.push(rud);
      var fq = [rp(0.835), rp(1.10), tp(1.135), tp(0.83 + span * sw)].map(function (p) { return P(p[0], p[1], p[2]); });
      var fuv = [[0.835, 0], [1.10, 0], [1.135, 1], [0.83 + span * sw, 1]].map(function (q) { return [(q[0] - 0.80) / 0.34, q[1]]; });
      var fn = fq[1].clone().sub(fq[0]).cross(fq[3].clone().sub(fq[0])).normalize();
      [1, -1].forEach(function (face) { var off = fn.clone().multiplyScalar(face * 0.0043), fp = [], fu = [];
        [0, 1, 2, 0, 2, 3].forEach(function (i) { var v = fq[i].clone().add(off); fp.push(v.x, v.y, v.z); fu.push(fuv[i][0], fuv[i][1]); });
        var fgeo = new T.BufferGeometry(); fgeo.setAttribute("position", new T.Float32BufferAttribute(fp, 3)); fgeo.setAttribute("uv", new T.Float32BufferAttribute(fu, 2)); fgeo.computeVertexNormals();
        veh.add(new T.Mesh(fgeo, fn.z * face > 0 ? mFinA : mFinB)); });
    });
    var hx = 1.185, ch = 0.11, hs = S[n - 1];
    [1, -1].forEach(function (s) {
      var ya = 0.03 * s, yb = 0.27 * s, za = lowerZ(hs, ya) + 0.004, zb = lowerZ(hs, yb) + 0.004, zm = lowerZ(hs, 0.15 * s) + 0.004;
      var fl = hinged([[hx, ya, za], [hx, yb, zb], [hx + ch, yb, zb], [hx + ch, ya, za]], [hx, ya, (za + zm) / 2], [hx, yb, (zb + zm) / 2], 0.012, mFlap);
      veh.add(fl); flaps.push(fl);
      var h0 = P(hx, ya, (za + zm) / 2), h1 = P(hx, yb, (zb + zm) / 2), rod = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, h0.distanceTo(h1), 12), mHinge);
      rod.position.copy(h0).add(h1).multiplyScalar(0.5); rod.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3().subVectors(h1, h0).normalize()); veh.add(rod);
      [0.09, 0.2].forEach(function (yy) { var f = new T.Mesh(new T.BoxGeometry(0.05, 0.014, 0.022), mHinge); f.position.copy(P(hx - 0.02, yy * s, lowerZ(hs, yy * s) + 0.012)); veh.add(f); }); // actuator fairings
    });
    // Engine: 82.7 mm injector flange with 8 bolts, short chamber stub, bell nozzle with heat tint.
    var mFlange = new T.MeshStandardMaterial({ color: 0x2c2d31, roughness: 0.45, metalness: 0.8 });
    var flange = new T.Mesh(new T.CylinderGeometry(0.0414, 0.0414, 0.01, 40), mFlange); flange.rotation.z = Math.PI / 2; flange.position.copy(P(1.203, 0, 0)); veh.add(flange);
    for (var b8 = 0; b8 < 8; b8++) { var an = b8 / 8 * Math.PI * 2, bolt = new T.Mesh(new T.CylinderGeometry(0.0032, 0.0032, 0.006, 8), mMetal); bolt.rotation.z = Math.PI / 2; bolt.position.copy(P(1.209, 0.034 * Math.cos(an), 0.034 * Math.sin(an))); veh.add(bolt); }
    var chamber = new T.Mesh(new T.CylinderGeometry(0.0214, 0.0214, 0.03, 32), mFlange); chamber.rotation.z = Math.PI / 2; chamber.position.copy(P(1.222, 0, 0)); veh.add(chamber);
    var prof = [[0.0214, 0], [0.0186, 0.006], [0.0098, 0.014], [0.0078, 0.018], [0.0102, 0.024], [0.0158, 0.036], [0.0215, 0.05], [0.026, 0.064], [0.0272, 0.068]].map(function (q) { return new T.Vector2(q[0], q[1]); });
    var ng = new T.LatheGeometry(prof, 48), ncol = [], npos = ng.attributes.position;
    for (var q8 = 0; q8 < npos.count; q8++) { var yy = npos.getY(q8) / 0.068, tint = Math.exp(-Math.pow((yy - 0.3) / 0.18, 2)); ncol.push(0.42 + 0.35 * tint, 0.42 + 0.2 * tint, 0.46 - 0.12 * tint); }
    ng.setAttribute("color", new T.Float32BufferAttribute(ncol, 3));
    var noz = new T.Mesh(ng, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.85, side: T.DoubleSide })); noz.rotation.z = -Math.PI / 2; noz.position.copy(P(1.237, 0, 0)); veh.add(noz);
    [[0.19, 0.06], [-0.19, 0.06], [0.2, -0.05], [-0.2, -0.05]].forEach(function (r4) { var c4 = new T.Mesh(new T.CylinderGeometry(0.0025, 0.0065, 0.014, 12, 1, true), mMetal); var dir = new T.Vector3(0.6, r4[1] > 0 ? 0.55 : -0.55, r4[0] > 0 ? 0.6 : -0.6).normalize(); c4.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir); c4.position.copy(P(1.196, r4[0], r4[1])); veh.add(c4); }); // RCS

    // engine plume (additive)
    function gradTex(stops) { var c = document.createElement("canvas"); c.width = 8; c.height = 256; var x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 0, 256); stops.forEach(function (s) { g.addColorStop(s[0], s[1]); }); x.fillStyle = g; x.fillRect(0, 0, 8, 256); var t = new T.CanvasTexture(c); return t; }
    // In vacuum a small engine's plume is faint and wide: a hot nozzle exit and a pale, fast-expanding cone.
    var plumeMat = new T.MeshBasicMaterial({ map: gradTex([[0, "rgba(255,248,240,1)"], [0.08, "rgba(210,226,255,0.7)"], [0.35, "rgba(165,195,255,0.22)"], [1, "rgba(130,165,255,0)"]]), transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, opacity: 0 });
    var plume = new T.Mesh(new T.CylinderGeometry(0.04, 0.27, 0.44, 32, 1, true), plumeMat); plume.rotation.z = Math.PI / 2; plume.position.copy(P(1.305 + 0.22, 0, 0)); veh.add(plume);
    var exitTex = (function () { var c = document.createElement("canvas"); c.width = c.height = 64; var x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,236,210,1)"); g.addColorStop(0.35, "rgba(255,170,110,0.45)"); g.addColorStop(1, "rgba(255,120,60,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
    var exitGlow = new T.Sprite(new T.SpriteMaterial({ map: exitTex, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0 })); exitGlow.scale.set(0.16, 0.16, 1); exitGlow.position.copy(P(1.302, 0, 0)); veh.add(exitGlow);

    // plasma sheath: windward-weighted fresnel shell
    var sheathMat = new T.ShaderMaterial({
      uniforms: { uI: { value: 0 }, uFlow: { value: new T.Vector3(1, 0.36, 0).normalize() }, uT: { value: 0 } },
      vertexShader: "varying vec3 vN; varying vec3 vV; varying vec3 vON; void main(){ vON = normal; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }",
      fragmentShader: "uniform float uI; uniform vec3 uFlow; uniform float uT; varying vec3 vN; varying vec3 vV; varying vec3 vON; void main(){ float w = max(0.0, -dot(normalize(vON), uFlow)); float f = pow(1.0-max(0.0,dot(vN,vV)),1.6); float k = (0.35*f + pow(w,1.2)*(0.8+0.2*sin(uT*9.0+vON.x*20.0))) * uI * 1.6; vec3 c = mix(vec3(1.0,0.32,0.08), vec3(1.0,0.82,0.62), clamp(w*1.2,0.0,1.0)); gl_FragColor = vec4(c*k, k); }",
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.FrontSide
    });
    var sheath = new T.Group(); [gUp, gLo].forEach(function (g) { var m = new T.Mesh(g, sheathMat); sheath.add(m); }); sheath.scale.set(1.04, 1.07, 1.05); veh.add(sheath);
    var glowTex = (function () { var c = document.createElement("canvas"); c.width = c.height = 128; var x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,190,140,1)"); g.addColorStop(0.35, "rgba(255,110,50,.45)"); g.addColorStop(1, "rgba(255,60,20,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();
    var shock = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 })); shock.scale.set(1.5, 1.0, 1); rig.add(shock);
    var wakeTex = (function () { var c = document.createElement("canvas"); c.width = 256; c.height = 64; var x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, "rgba(255,170,110,.9)"); g.addColorStop(0.35, "rgba(255,110,60,.35)"); g.addColorStop(1, "rgba(255,60,20,0)"); x.fillStyle = g; x.fillRect(0, 0, 256, 64); var v = x.createLinearGradient(0, 0, 0, 64); v.addColorStop(0, "rgba(0,0,0,1)"); v.addColorStop(0.5, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,1)"); x.globalCompositeOperation = "destination-out"; x.fillStyle = v; x.fillRect(0, 0, 256, 64); return new T.CanvasTexture(c); })();
    var wake = new T.Mesh(new T.PlaneGeometry(2.6, 0.42), new T.MeshBasicMaterial({ map: wakeTex, blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, side: T.DoubleSide })); wake.position.set(1.55, -0.02, 0); scene.add(wake);

    // Solar arrays: two roll-out blankets (about 0.5 m2 in total) from slots at the aft chines, on rollable booms like ROSA.
    // In orbit they unroll; before the deorbit burn they roll back into the body, so nothing sticks out for entry.
    var AR = { x0: 0.86, x1: 1.18, L: 0.74 };
    var panelTex = canvasTex(2048, 512, function (x, W, H) {
      x.fillStyle = "#c8a24a"; x.fillRect(0, 0, W, H);                                    // kapton at the root
      x.fillStyle = "#aeb3bd"; x.fillRect(W * 0.03, 0, W * 0.94, H);                     // silver interconnects show between cells
      var nu = 24, nv = 6, x0 = W * 0.03, cw = W * 0.94 / nu, chh = H / nv, r = 11;
      for (var a = 0; a < nu; a++) for (var b = 0; b < nv; b++) {
        r = (r * 16807) % 2147483647; var k = r % 7, cx = x0 + a * cw + 2.5, cy = b * chh + 3, w = cw - 5, h = chh - 6;
        var g = x.createLinearGradient(cx, cy, cx + w, cy + h); g.addColorStop(0, "rgb(" + (24 + k) + "," + (30 + k) + "," + (74 + k * 2) + ")"); g.addColorStop(1, "rgb(" + (14 + k) + "," + (18 + k) + "," + (48 + k * 2) + ")");
        x.fillStyle = g; x.fillRect(cx, cy, w, h);
        x.fillStyle = "rgba(170,178,196,.55)"; x.fillRect(cx, cy + h * 0.33, w, 1.2); x.fillRect(cx, cy + h * 0.66, w, 1.2);   // busbars
        x.fillStyle = "#c9ccd2"; x.fillRect(cx, cy, 3, 3); x.fillRect(cx + w - 3, cy, 3, 3); x.fillRect(cx, cy + h - 3, 3, 3); x.fillRect(cx + w - 3, cy + h - 3, 3, 3); // cropped cell corners
      }
      x.fillStyle = "#e9eaee"; x.fillRect(W * 0.97, 0, W * 0.03, H);                       // tip margin
    });
    var mPanel = new T.MeshPhysicalMaterial({ color: 0xffffff, map: panelTex, roughness: 0.25, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, side: T.DoubleSide });
    var mBoom = new T.MeshStandardMaterial({ color: 0xb9bcc3, roughness: 0.35, metalness: 0.7 });
    var panels = [];
    [1, -1].forEach(function (s) {
      var root = new T.Group(); veh.add(root);
      var span = new T.Group(); root.add(span);
      var yr = function (xx) { return secAt(G, xx)[0][1] + 0.004; }, pos = [], uv = [], idx = [], nx = 8, nz = 1;
      for (var i = 0; i <= nx; i++) for (var j = 0; j <= nz; j++) { var xx = AR.x0 + (AR.x1 - AR.x0) * i / nx, v = P(xx, s * (yr(xx) + AR.L * j), 0.004); pos.push(v.x, v.y, v.z); uv.push(j, i / nx); }
      for (i = 0; i < nx; i++) { var q = i * 2; idx.push(q, q + 2, q + 3, q, q + 3, q + 1); }
      var bg = new T.BufferGeometry(); bg.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); bg.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); bg.setIndex(idx); bg.computeVertexNormals();
      span.add(new T.Mesh(bg, mPanel));
      [AR.x0 + 0.006, AR.x1 - 0.006].forEach(function (xx) { var c = new T.Mesh(new T.CylinderGeometry(0.004, 0.004, AR.L, 8), mBoom); c.rotation.x = Math.PI / 2; c.position.copy(P(xx, s * (yr(xx) + AR.L / 2), 0.006)); span.add(c); });
      var tip = new T.Mesh(new T.BoxGeometry(AR.x1 - AR.x0 + 0.02, 0.012, 0.014), mBoom); root.add(tip);
      root.userData = { span: span, tip: tip, s: s, base: P(0, s * yr((AR.x0 + AR.x1) / 2), 0).z, xm: P((AR.x0 + AR.x1) / 2, 0, 0.006) };
      panels.push(root);
    });
    function setArrays(f) {
      panelTex.repeat.set(Math.max(0.001, f), 1); panelTex.offset.set(1 - f, 0);
      panels.forEach(function (r) { var u = r.userData, on = f > 0.004; r.visible = on; if (!on) return;
        u.span.scale.set(1, 1, Math.max(0.001, f)); u.span.position.z = u.base * (1 - Math.max(0.001, f));
        u.tip.position.set(u.xm.x, u.xm.y, u.base + u.s * AR.L * f + u.s * 0.006); });
    }

    // bay door on the crown (opens away from the viewer), dark cavity beneath
    function patch(x0, x1, j0, j1, lift) { var pos = [], idx = [], nx = 10, nj = j1 - j0;
      for (var a = 0; a <= nx; a++) { var xx = x0 + (x1 - x0) * a / nx, sc = secAt(G, xx); for (var jj = j0; jj <= j1; jj++) { var pp = sc[jj], vv = P(xx, pp[1], pp[2] + lift); pos.push(vv.x, vv.y, vv.z); } }
      for (a = 0; a < nx; a++) for (var c = 0; c < nj; c++) { var i0 = a * (nj + 1) + c, i1 = (a + 1) * (nj + 1) + c; idx.push(i0, i1, i1 + 1, i0, i1 + 1, i0 + 1); }
      var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
    var cavity = new T.Mesh(patch(0.505, 0.775, 8, 12, 0.0008), new T.MeshBasicMaterial({ color: 0x050506, side: T.DoubleSide })); cavity.visible = false; veh.add(cavity);
    var hingeA = P(0.5, -0.06, upperZ(secAt(G, 0.64), -0.06) + 0.0015), door = new T.Group(); door.position.copy(hingeA); veh.add(door);
    var dg = patch(0.505, 0.775, 8, 12, 0.0018); dg.translate(-hingeA.x, -hingeA.y, -hingeA.z);
    door.add(new T.Mesh(dg, new T.MeshPhysicalMaterial({ color: 0xdcdde0, roughness: 0.48, clearcoat: 0.3, side: T.DoubleSide }))); door.add(new T.LineSegments(new T.EdgesGeometry(dg, 30), mEdgeD));
    // cassette: dark slotted body with the white Lumai wordmark on a white frame, like the demonstrator
    function drawCas(x, W, H, logo) {
      x.fillStyle = "#1e1e22"; x.fillRect(0, 0, W, H);
      for (var c = 0; c < 9; c++) { var sx = 70 + c * (W - 140) / 8; x.fillStyle = "#0a0a0b"; x.fillRect(sx - 10, 34, 20, 110); x.fillRect(sx - 10, H - 144, 20, 110); x.fillStyle = "#3a3a40"; x.fillRect(sx + 8, 34, 3, 110); x.fillRect(sx + 8, H - 144, 3, 110); }
      if (logo) { var lh = 120, lw = lh * logo.naturalWidth / logo.naturalHeight || lh * 3.72; x.drawImage(logo, W / 2 - lw / 2, H / 2 - lh / 2, lw, lh); }
    }
    var slotTex = canvasTex(1024, 512, function (x, W, H) { drawCas(x, W, H, null); });
    (function () { var img = new Image(); img.onload = function () { drawCas(slotTex.image.getContext("2d"), slotTex.image.width, slotTex.image.height, img); slotTex.needsUpdate = true; }; img.src = (opts.logoUrl || "assets/logo-black.svg").replace("logo-black", "logo-white"); })();
    var mCas = new T.MeshPhysicalMaterial({ color: 0xffffff, map: slotTex, roughness: 0.55, metalness: 0.1, clearcoat: 0.2 }), mCasPlain = new T.MeshPhysicalMaterial({ color: 0x1e1e22, roughness: 0.55 });
    var cas = new T.Group(), casBody = new T.Mesh(new T.BoxGeometry(0.2, 0.1, 0.13), [mCasPlain, mCasPlain, mCasPlain, mCasPlain, mCas, mCas]);
    var mFrame = new T.MeshPhysicalMaterial({ color: 0xf4f4f6, roughness: 0.4, clearcoat: 0.4 });
    var casFrame = new T.Mesh(new T.BoxGeometry(0.21, 0.018, 0.14), mFrame); casFrame.position.y = -0.058;
    [-1, 1].forEach(function (e) { var h = new T.Mesh(new T.BoxGeometry(0.012, 0.016, 0.07), mFrame); h.position.set(0.075 * e, 0.058, 0); cas.add(h); }); var bar = new T.Mesh(new T.BoxGeometry(0.162, 0.01, 0.012), mFrame); bar.position.y = 0.066; cas.add(bar);
    cas.add(casBody); cas.add(casFrame); cas.visible = false; veh.add(cas);
    var casBase = P(0.64, 0, upperZ(secAt(G, 0.64), 0) - 0.075);

    var hatchA = P(0.86, 0, upperZ(secAt(G, 0.86), 0) + 0.0015), hatch = new T.Group(); hatch.position.copy(hatchA); veh.add(hatch);
    var hg = patch(0.862, 1.098, 8, 12, 0.002); hg.translate(-hatchA.x, -hatchA.y, -hatchA.z);
    hatch.add(new T.Mesh(hg, new T.MeshPhysicalMaterial({ color: 0xdcdde0, roughness: 0.48, clearcoat: 0.3, side: T.DoubleSide }))); hatch.add(new T.LineSegments(new T.EdgesGeometry(hg, 30), mEdgeD));
    var hatchCav = new T.Mesh(patch(0.862, 1.098, 8, 12, 0.0012), new T.MeshBasicMaterial({ color: 0x050506, side: T.DoubleSide })); hatchCav.visible = false; veh.add(hatchCav);
    // Guided ram-air parafoil (indicative): 9 cells with billowed top skin and open leading-edge mouths; A, B, C and D line rows on each
    // loaded rib run to front and rear risers on a four-point harness, and brake lines run from the outer trailing edge to the rear risers.
    var chute = new T.Group(); rig.add(chute); chute.visible = false;
    var att = [[0.45, 1], [0.45, -1], [0.98, 1], [0.98, -1]].map(function (q) { return P(q[0], 0.10 * q[1], upperZ(secAt(G, q[0]), 0.10) + 0.004); });
    var chO = P(0.80, 0, upperZ(secAt(G, 0.80), 0) + 0.004);                                                              // single riser fitting on the crown, near the centre of mass
    (function () {
      var b = 4.2, c0 = 1.45, Hc = 2.75, Ra = 3.0, th = (b / 2) / Ra, NC = 9, ns = NC * 8, nc = 16, xo = -0.05;
      function chord(s) { return c0 * (1 - 0.22 * s * s); }
      function yt(xi) { return 0.75 * (0.2969 * Math.sqrt(xi) - 0.126 * xi - 0.3516 * xi * xi + 0.2843 * xi * xi * xi - 0.1015 * xi * xi * xi * xi); }
      function cp(s, xi, surf) {
        var a = s * th, c = chord(s), up = new T.Vector3(0, Math.cos(a), Math.sin(a));
        var p = new T.Vector3(xo - 0.4 * c + xi * c, Hc - Ra * (1 - Math.cos(a)), Ra * Math.sin(a));
        var cell = (s + 1) / 2 * NC, bil = Math.sin(Math.PI * (cell - Math.floor(cell))), lo = 0.03 * c * Math.sin(Math.PI * xi);
        var off = surf > 0 ? lo + 2 * yt(xi) * c + 0.02 * c * bil * Math.sin(Math.PI * Math.min(1, xi * 1.25)) : lo - 0.01 * c * bil * Math.sin(Math.PI * xi);
        return p.add(up.multiplyScalar(off));
      }
      var pos = [], col = [], idx = [];
      function grid(surf, shade) { var base = pos.length / 3;
        for (var i = 0; i <= ns; i++) { var s = -1 + 2 * i / ns, cell = Math.min(NC - 1, Math.floor((s + 1) / 2 * NC));
          for (var j = 0; j <= nc; j++) { var xi = (1 - Math.cos(Math.PI * j / nc)) / 2, v = cp(s, xi, surf); pos.push(v.x, v.y, v.z);
            var bl = Math.sin(Math.PI * (((s + 1) / 2 * NC) % 1)), k = surf > 0 ? (cell % 2 ? 0.8 : 0.93) * (0.84 + 0.16 * bl) : (xi < 0.07 ? 0.22 : 0.74); k *= shade; col.push(k, k, k * 1.01); } }
        for (i = 0; i < ns; i++) for (j = 0; j < nc; j++) { var a0 = base + i * (nc + 1) + j, b0 = base + (i + 1) * (nc + 1) + j; idx.push(a0, b0, b0 + 1, a0, b0 + 1, a0 + 1); } }
      grid(1, 1); grid(-1, 1);
      for (var r = 0; r <= NC; r++) { var s = -1 + 2 * r / NC, base = pos.length / 3;
        for (var j = 0; j <= nc; j++) { var xi = (1 - Math.cos(Math.PI * j / nc)) / 2, t = cp(s, xi, 1), u = cp(s, xi, -1); pos.push(t.x, t.y, t.z, u.x, u.y, u.z); col.push(0.8, 0.8, 0.81, 0.8, 0.8, 0.81); }
        for (j = 0; j < nc; j++) { var q = base + j * 2; idx.push(q, q + 2, q + 3, q, q + 3, q + 1); } }
      var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
      var wing = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: T.DoubleSide })); chute.add(wing);
      var L = function (p) { return p.clone().sub(chO); };
      var hF = [], hR = [], C0 = new T.Vector3(0, 0.5, 0), cF = [C0, C0], cR = [C0, C0];
      [1, -1].forEach(function (sd, n) { hF[n] = L(att[n]); hR[n] = L(att[2 + n]); });
      var lines = [], brakes = [], seg = function (arr, a, b2) { arr.push(a.x, a.y, a.z, b2.x, b2.y, b2.z); };
      [0, 2, 4, 5, 7, 9].forEach(function (r) { var s = -1 + 2 * r / NC, n = s > 0 ? 0 : 1;
        [[0.04, 0.3, cF], [0.55, 0.8, cR]].forEach(function (q) { var a1 = cp(s, q[0], -1), a2 = cp(s, q[1], -1), m = a1.clone().add(a2).multiplyScalar(0.5), k = m.clone().lerp(q[2][n], 0.42);
          seg(lines, a1, k); seg(lines, a2, k); seg(lines, k, q[2][n]); }); });
      [1, -1].forEach(function (sd, n) { var tips = [0, 1, 2].map(function (r) { return cp(sd * (-1 + 2 * r / NC), 1, -1); }), m = tips[0].clone().add(tips[1]).add(tips[2]).multiplyScalar(1 / 3), k = m.clone().lerp(cR[n], 0.4);
        tips.forEach(function (t) { seg(brakes, t, k); }); seg(brakes, k, C0); });
      chute.add(new T.LineSegments(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(lines, 3)), new T.LineBasicMaterial({ color: 0xd2d5db, transparent: true, opacity: 0.75 })));
      chute.add(new T.LineSegments(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(brakes, 3)), new T.LineBasicMaterial({ color: 0x9aa0aa, transparent: true, opacity: 0.6 })));
      var mRiser = new T.MeshStandardMaterial({ color: 0x3a3c42, roughness: 0.7 });
      function rod(a, b2, rr) { var d = b2.clone().sub(a), m = new T.Mesh(new T.CylinderGeometry(rr, rr, d.length(), 6), mRiser); m.position.copy(a).add(b2).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); chute.add(m); }
      rod(new T.Vector3(0, 0, 0), C0, 0.009);                                                                                  // one riser from the fitting up to the ring
      var fit = new T.Mesh(new T.CylinderGeometry(0.02, 0.026, 0.016, 20), new T.MeshStandardMaterial({ color: 0x55575c, metalness: 0.85, roughness: 0.35 })); fit.position.set(0, 0.006, 0); chute.add(fit);
      var ring = new T.Mesh(new T.TorusGeometry(0.022, 0.007, 8, 20), new T.MeshStandardMaterial({ color: 0x9a9ca2, metalness: 0.8, roughness: 0.3 })); ring.position.copy(C0); chute.add(ring);
      // Lumai wordmark on the upper skin of each side of the canopy, reading along the chord as you look at that side
      var lt = canvasTex(1024, 836, function () {}), limg = new Image();
      limg.onload = function () { var x = lt.image.getContext("2d"), W = lt.image.width, H = lt.image.height, w = W * 0.86, h = w / (limg.naturalWidth / limg.naturalHeight || 3.72); x.clearRect(0, 0, W, H); x.drawImage(limg, (W - w) / 2, (H - h) / 2, w, h); lt.needsUpdate = true; };
      limg.src = opts.logoUrl || "assets/logo-black.svg";
      var mLogo = new T.MeshStandardMaterial({ map: lt, transparent: true, roughness: 0.85, side: T.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      [[0.48, 0.86, false], [-0.48, -0.86, true]].forEach(function (q) { var P2 = [], U2 = [], I2 = [], NS = 14, NX = 16, x0 = 0.1, x1 = 0.9;
        for (var a = 0; a <= NS; a++) for (var b2 = 0; b2 <= NX; b2++) { var ss = q[0] + (q[1] - q[0]) * a / NS, xi = x0 + (x1 - x0) * b2 / NX, v = cp(ss, xi, 1), ang = ss * th;
          v.add(new T.Vector3(0, Math.cos(ang), Math.sin(ang)).multiplyScalar(0.006)); P2.push(v.x, v.y, v.z); U2.push(q[2] ? 1 - b2 / NX : b2 / NX, 1 - a / NS); }
        for (a = 0; a < NS; a++) for (b2 = 0; b2 < NX; b2++) { var q0 = a * (NX + 1) + b2, q1 = q0 + NX + 1; I2.push(q0, q1, q1 + 1, q0, q1 + 1, q0 + 1); }
        var lg = new T.BufferGeometry(); lg.setAttribute("position", new T.Float32BufferAttribute(P2, 3)); lg.setAttribute("uv", new T.Float32BufferAttribute(U2, 2)); lg.setIndex(I2); lg.computeVertexNormals();
        chute.add(new T.Mesh(lg, mLogo)); });
      chute.userData.wing = wing;
    })();

    var GT = 30;                                                                                                                  // ground tile, metres
    var groundTex = canvasTex(2048, 2048, function (x, W, H) {                                                                  // red sand, gibber and low saltbush, about 68 px per metre
      var r = 5, rnd = function () { r = (r * 16807) % 2147483647; return r / 2147483647; };
      function wrap(px, py, rad, fn) { for (var ox = -1; ox <= 1; ox++) for (var oy = -1; oy <= 1; oy++) { var X = px + ox * W, Y = py + oy * H; if (X + rad > 0 && X - rad < W && Y + rad > 0 && Y - rad < H) fn(X, Y); } }
      function blot(n, r0, r1, cols) { for (var i = 0; i < n; i++) { (function () { var px = rnd() * W, py = rnd() * H, rr = r0 + rnd() * (r1 - r0), e = 0.45 + rnd() * 0.55, ro = rnd() * 3, fs = cols[Math.floor(rnd() * cols.length)];
        wrap(px, py, rr, function (X, Y) { x.fillStyle = fs; x.beginPath(); x.ellipse(X, Y, rr, rr * e, ro, 0, 7); x.fill(); }); })(); } }
      x.fillStyle = "#93593d"; x.fillRect(0, 0, W, H);
      blot(520, 90, 460, ["rgba(178,106,68,.16)", "rgba(120,64,40,.14)", "rgba(196,140,98,.10)"]);                               // broad tone
      blot(70, 30, 110, ["rgba(212,170,128,.11)", "rgba(200,152,110,.10)"]);                                                     // pale sandy patches
      for (var i = 0; i < 300000; i++) { var v2 = rnd(); x.fillStyle = v2 < 0.5 ? "rgba(84,42,24,.10)" : "rgba(222,168,120,.08)"; x.fillRect(rnd() * W, rnd() * H, 2, 2); }   // grain
      for (i = 0; i < 50000; i++) { x.fillStyle = "rgba(58,30,18," + (0.18 + rnd() * 0.3).toFixed(2) + ")"; var gs = 1 + rnd() * 1.6; x.fillRect(rnd() * W, rnd() * H, gs, gs); }   // gibber stones
      x.lineWidth = 1; for (i = 0; i < 9000; i++) { var tx = rnd() * W, ty = rnd() * H, ta = rnd() * 3, tl = 3 + rnd() * 5; x.strokeStyle = "rgba(176,150,98,.32)"; x.beginPath(); x.moveTo(tx, ty); x.lineTo(tx + Math.cos(ta) * tl, ty + Math.sin(ta) * tl); x.stroke(); }  // dry grass
    });
    groundTex.wrapS = groundTex.wrapT = T.RepeatWrapping; groundTex.repeat.set(120 / GT, 120 / GT);
    var gMat = new T.MeshStandardMaterial({ map: groundTex, roughness: 1, transparent: true, depthWrite: false });
    gMat.onBeforeCompile = function (sh) {                                                                                        // fade the ground out with distance from the vehicle
      sh.vertexShader = "varying vec3 vGW;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n  vGW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = "varying vec3 vGW;\n" + sh.fragmentShader.replace("#include <alphamap_fragment>", "#include <alphamap_fragment>\n  diffuseColor.a *= 1.0 - smoothstep(9.0, 52.0, length(vGW.xz));");
    };
    var ground = new T.Mesh(new T.PlaneGeometry(120, 120), gMat); ground.rotation.x = -Math.PI / 2; ground.visible = false; scene.add(ground);
    var gOff = 0;
    var shTex = canvasTex(256, 256, function (x, W, H) { var g = x.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2); g.addColorStop(0, "rgba(0,0,0,.55)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, W, H); });
    var shadow = new T.Mesh(new T.PlaneGeometry(1.5, 0.75), new T.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; ground.add(shadow); shadow.rotation.set(0, 0, 0); shadow.position.z = 0.01;

    // state
    var st = { env: 0, solar: 0, hl: 0, wig: 0, gnd: 0, rake: 0, camYaw: 30, camPitch: 14, camDist: 1, lookY: 0, shiftY: 0, roll: 0, alpha: 0, heading: 0, flap: 0, rudder: 0, glow: 0, flame: 0, chute: 0, cassette: 0, lift: 0, t: 0 };
    var cur = Object.assign({}, st), visible = true;
    function apply(dt) {
      var k = 1 - Math.exp(-dt * 6);
      Object.keys(st).forEach(function (q) { cur[q] = lerp(cur[q], st[q], k); });
      rig.rotation.set(0, 0, 0);
      rig.rotateY(cur.heading * Math.PI / 180); rig.rotateX(cur.roll * Math.PI / 180); rig.rotateZ(-cur.alpha * Math.PI / 180);
      rig.position.y = cur.lift;
      var wf = cur.wig * 9 * Math.sin(cur.t * 1.9), wr = cur.wig * 13 * Math.sin(cur.t * 1.9 + 1.2), pul = 0.75 + 0.25 * Math.sin(cur.t * 5);
      flaps.forEach(function (f, i) { var sgn = f.userData.axis.z > 0 ? 1 : -1; f.setRotationFromAxisAngle(f.userData.axis, -(cur.flap + wf * sgn) * Math.PI / 180 * sgn); });
      rudders.forEach(function (r) { r.setRotationFromAxisAngle(r.userData.axis, (cur.rudder + wr) * Math.PI / 180); });
      mFlap.emissiveIntensity = 2.4 * cur.hl * pul; mRud.emissiveIntensity = 0.8 * cur.hl * pul; mEdge.color.setRGB(0.54 + 0.46 * cur.hl, 0.55 + 0.05 * cur.hl, 0.58 - 0.4 * cur.hl);
      plumeMat.opacity = 0.85 * Math.min(1, cur.flame) * (0.96 + 0.04 * Math.sin(cur.t * 40)); plume.visible = cur.flame > 0.01; plume.scale.set(1, 0.85 + 0.15 * cur.flame, 1); exitGlow.material.opacity = 0.9 * Math.min(1, cur.flame); exitGlow.visible = cur.flame > 0.01;
      sheathMat.uniforms.uI.value = cur.glow; sheathMat.uniforms.uT.value = cur.t; sheath.visible = cur.glow > 0.01;
      shock.material.opacity = Math.min(1, cur.glow); shock.position.set(-0.5, -0.16, 0); warm.intensity = cur.glow * 3;
      wake.material.opacity = Math.min(0.9, cur.glow * 0.8); wake.visible = cur.glow > 0.01; wake.quaternion.copy(cam.quaternion); wake.rotation.z = 0; var wd = new T.Vector3(1, 0.36, 0).normalize(); wake.position.set(0.25 + 1.3 * wd.x, -0.05 + 1.3 * wd.y * 0.2, 0);
      chute.visible = cur.chute > 0.01; var c = Math.max(0.001, cur.chute); chute.scale.set(c, Math.max(0.05, c), c); chute.position.copy(chO);
      var hgt = 7 * Math.pow(1 - Math.min(1, cur.gnd), 1.4), air = Math.max(0, Math.min(1, (cur.chute - 0.6) * 2.5)) * Math.min(1, hgt / 0.8);
      chute.rotation.set(0.012 * Math.sin(cur.t * 0.8) * air, 0, (cur.rake + 1.2 * Math.sin(cur.t * 1.1) * air) * Math.PI / 180);
      setArrays(Math.max(0, Math.min(1, cur.solar))); lights(cur.env);
      var ho = Math.min(1, cur.chute * 4); hatch.rotation.set(0, 0, 1.95 * ho * ho * (3 - 2 * ho)); hatchCav.visible = ho > 0.01;
      ground.visible = cur.gnd > 0.01; ground.position.set(0.1, cur.lift - 0.2 - hgt, 0); ground.material.opacity = Math.min(1, cur.gnd * 3);
      gOff += dt * 2.6 * air; var gd = (gOff - 3 * hgt) / GT, hd = cur.heading * Math.PI / 180;   // glide about 3:1, the ground slides back under the nose
      groundTex.offset.set(-gd * Math.cos(hd), -gd * Math.sin(hd));
      shadow.material.opacity = Math.max(0, cur.gnd - 0.6) * 2.5;
      var cO = Math.min(1, cur.cassette / 0.4), cU = Math.max(0, (cur.cassette - 0.3) / 0.7);
      door.rotation.set(-1.9 * cO * cO * (3 - 2 * cO), 0, 0); cavity.visible = cur.cassette > 0.01;
      cas.visible = cur.cassette > 0.25; cas.position.set(casBase.x, casBase.y + 0.15 * cU * cU * (3 - 2 * cU), casBase.z);
    }
    var lastT = 0, drag = false, lx = 0, ly = 0, userYaw = 0, userPitch = 0;
    if (opts.interactive) {
      el.style.touchAction = "pan-y"; el.style.cursor = "grab";
      el.addEventListener("pointerdown", function (e) { drag = true; lx = e.clientX; ly = e.clientY; try { el.setPointerCapture(e.pointerId); } catch (x) {} });
      el.addEventListener("pointermove", function (e) { if (!drag) return; userYaw += (e.clientX - lx) * 0.35; userPitch = Math.max(-40, Math.min(40, userPitch + (e.clientY - ly) * 0.25)); lx = e.clientX; ly = e.clientY; });
      ["pointerup", "pointercancel"].forEach(function (ev) { el.addEventListener(ev, function () { drag = false; }); });
    }
    function frame(t) {
      var dt = Math.min(0.05, (t - lastT) / 1000 || 0.016); lastT = t; st.t += dt; cur.t = st.t;
      if (visible) {
        if (!drag) { userYaw *= 0.97; userPitch *= 0.97; }
        apply(dt);
        var w = host.clientWidth, h = host.clientHeight;
        if (w && h) {
          if (el.width !== Math.round(w * renderer.getPixelRatio()) || el.height !== Math.round(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); cam.aspect = w / h; }
          cam.setViewOffset(w, h, 0, -cur.shiftY * h, w, h); cam.updateProjectionMatrix();
          var vf = cam.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * cam.aspect);
          var d = cur.camDist * 1.1 * Math.max(0.8 / Math.tan(hf / 2), 0.45 / Math.tan(vf / 2));
          var yw = (cur.camYaw + userYaw) * Math.PI / 180, pt = (cur.camPitch + userPitch) * Math.PI / 180;
          var tgtY = cur.lift + (opts.offsetY || 0) + cur.chute * 1.45 + cur.lookY;
          cam.position.set(d * Math.cos(pt) * Math.sin(-yw), tgtY + d * Math.sin(pt), d * Math.cos(pt) * Math.cos(yw)); cam.lookAt(0, tgtY, 0);
          renderer.render(scene, cam);
        }
      }
      requestAnimationFrame(frame);
    }
    if ("IntersectionObserver" in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }).observe(host);
    requestAnimationFrame(frame);
    return { set: function (o) { Object.keys(o).forEach(function (k) { if (k in st) st[k] = o[k]; }); }, snap: function () { Object.assign(cur, st); }, state: st };
  }
  root.LumaiFlight = { mount: mount };
})(typeof window !== "undefined" ? window : globalThis);
