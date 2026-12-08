/* Lumai Return, flight-story renderer (three.js r128, vendored).
 * Body: OML sections from lumai-lifting-body (rfd.geometry.section_at, 41 sections).
 * Fins, rudders, split body flaps, nozzle, parafoil and payload cassette: indicative concept geometry.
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

    (function () { // studio reflections
      var env = new T.Scene(), sg = new T.SphereGeometry(10, 32, 16), cols = [], pos = sg.attributes.position;
      for (var i = 0; i < pos.count; i++) { var y = pos.getY(i) / 10, c = y > 0 ? 0.05 + 0.45 * Math.pow(y, 1.6) : 0.02; cols.push(c, c, c * 1.03); }
      sg.setAttribute("color", new T.Float32BufferAttribute(cols, 3));
      env.add(new T.Mesh(sg, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
      function box(w, h, x, y, z, k) { var m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(k, k, k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); }
      box(5, 2.4, -4, 6, 5, 2.2); box(2.5, 8, 7, 2, -4, 1.8); box(8, 1, 0, -3, 7, 0.35);
      var pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, 0.035).texture; pm.dispose();
    })();
    var key = new T.DirectionalLight(0xffffff, 0.9); key.position.set(-2.5, 4, 3); scene.add(key);
    var rim = new T.DirectionalLight(0xdfe8ff, 1.3); rim.position.set(3, 1.6, -3.5); scene.add(rim);
    var warm = new T.PointLight(0xff7a33, 0, 3); warm.position.set(-0.3, -0.5, 0.2); scene.add(warm);
    scene.add(new T.HemisphereLight(0xffffff, 0x101012, 0.25));

    var rig = new T.Group(); scene.add(rig);           // flight attitude
    var veh = new T.Group(); rig.add(veh);
    var S = G.sections, n = S.length;
    function grid(j0, j1, colorFn) {
      var pos = [], col = [], idx = [], w = j1 - j0 + 1;
      for (var i = 0; i < n; i++) for (var j = j0; j <= j1; j++) { var p = S[i][j], v = P(p[0], p[1], p[2]); pos.push(v.x, v.y, v.z); var c = colorFn(p[0]); col.push(c, c, c); }
      for (i = 0; i < n - 1; i++) for (j = 0; j < w - 1; j++) { var a = i * w + j, b = (i + 1) * w + j; idx.push(a, b, b + 1, a, b + 1, a + 1); }
      var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
    }
    function orient(g, probe, wantY) { if (Math.sign(g.attributes.normal.getY(probe)) !== wantY) { var ix = g.index.array; for (var k = 0; k < ix.length; k += 3) { var t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } g.index.needsUpdate = true; g.computeVertexNormals(); } return g; }
    var gUp = orient(grid(0, 20, function (x) { return x < 0.06 ? 0.05 : x < 0.11 ? 0.05 + 0.95 * (x - 0.06) / 0.05 : 1; }), 20 * 21 + 10, 1);
    var gLo = orient(grid(20, 32, function () { return 1; }), 20 * 13 + 6, -1);
    var mWhite = new T.MeshPhysicalMaterial({ color: 0xe4e5e8, vertexColors: true, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.3 });
    var mFin = new T.MeshPhysicalMaterial({ color: 0xe4e5e8, roughness: 0.5, clearcoat: 0.25, side: T.DoubleSide });
    var mRud = new T.MeshPhysicalMaterial({ color: 0xc9cbd0, roughness: 0.5, clearcoat: 0.2, side: T.DoubleSide });
    var mTps = new T.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.88 });
    var mDark = new T.MeshStandardMaterial({ color: 0x050506, roughness: 1, side: T.DoubleSide });
    var mFlap = new T.MeshStandardMaterial({ color: 0x121214, roughness: 0.75, side: T.DoubleSide });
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
      var grp = new T.Group(); grp.position.copy(a); grp.add(new T.Mesh(slabGeo(loc, thick), mat));
      grp.userData.axis = new T.Vector3().subVectors(b, a).normalize(); return grp;
    }
    var rudders = [], flaps = [];
    [1, -1].forEach(function (s) {
      var y0 = 0.235 * s, cant = 22 * Math.PI / 180, span = 0.24, sw = Math.tan(46 * Math.PI / 180);
      function rp(x) { return [x, y0, upperZ(secAt(G, x), y0) - 0.006]; }
      var r0 = rp(0.80);
      function tp(x) { return [x, r0[1] + s * Math.sin(cant) * span, r0[2] + Math.cos(cant) * span]; }
      veh.add(new T.Mesh(slabGeo([rp(0.80), rp(1.10), tp(1.135), tp(0.80 + span * sw)].map(function (p) { return P(p[0], p[1], p[2]); }), 0.008), mFin));
      var rud = hinged([rp(1.10), rp(1.20), tp(1.215), tp(1.135)], rp(1.10), tp(1.135), 0.007, mRud); veh.add(rud); rudders.push(rud);
    });
    var hx = 1.19, ch = 0.085, hs = S[n - 1];
    [1, -1].forEach(function (s) {
      var ya = 0.03 * s, yb = 0.27 * s, za = lowerZ(hs, ya) + 0.004, zb = lowerZ(hs, yb) + 0.004, zm = lowerZ(hs, 0.15 * s) + 0.004;
      var fl = hinged([[hx, ya, za], [hx, yb, zb], [hx + ch, yb, zb], [hx + ch, ya, za]], [hx, ya, (za + zm) / 2], [hx, yb, (zb + zm) / 2], 0.008, mFlap);
      veh.add(fl); flaps.push(fl);
    });
    var prof = [[0.016, 0], [0.019, 0.008], [0.026, 0.025], [0.034, 0.045], [0.04, 0.066]].map(function (q) { return new T.Vector2(q[0], q[1]); });
    var noz = new T.Mesh(new T.LatheGeometry(prof, 40), mMetal); noz.rotation.z = -Math.PI / 2; noz.position.copy(P(1.2, 0, 0)); veh.add(noz);

    // engine plume (additive)
    function gradTex(stops) { var c = document.createElement("canvas"); c.width = 8; c.height = 256; var x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 0, 256); stops.forEach(function (s) { g.addColorStop(s[0], s[1]); }); x.fillStyle = g; x.fillRect(0, 0, 8, 256); var t = new T.CanvasTexture(c); return t; }
    // In vacuum a small engine's plume is faint and wide: a hot nozzle exit and a pale, fast-expanding cone.
    var plumeMat = new T.MeshBasicMaterial({ map: gradTex([[0, "rgba(255,248,240,1)"], [0.08, "rgba(210,226,255,0.7)"], [0.35, "rgba(165,195,255,0.22)"], [1, "rgba(130,165,255,0)"]]), transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, opacity: 0 });
    var plume = new T.Mesh(new T.CylinderGeometry(0.04, 0.27, 0.44, 32, 1, true), plumeMat); plume.rotation.z = Math.PI / 2; plume.position.copy(P(1.262 + 0.22, 0, 0)); veh.add(plume);
    var exitTex = (function () { var c = document.createElement("canvas"); c.width = c.height = 64; var x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,236,210,1)"); g.addColorStop(0.35, "rgba(255,170,110,0.45)"); g.addColorStop(1, "rgba(255,120,60,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
    var exitGlow = new T.Sprite(new T.SpriteMaterial({ map: exitTex, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0 })); exitGlow.scale.set(0.16, 0.16, 1); exitGlow.position.copy(P(1.266, 0, 0)); veh.add(exitGlow);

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

    // payload cassette rising from the crown
    var cas = new T.Group();
    var casBody = new T.Mesh(new T.BoxGeometry(0.26, 0.09, 0.16), new T.MeshPhysicalMaterial({ color: 0x1c1d20, roughness: 0.35, metalness: 0.4, clearcoat: 0.6 }));
    var casEdge = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(0.262, 0.092, 0.162)), new T.LineBasicMaterial({ color: 0x6ee7f9, transparent: true, opacity: 0.9 }));
    var casLight = new T.Mesh(new T.PlaneGeometry(0.2, 0.012), new T.MeshBasicMaterial({ color: 0x6ee7f9 })); casLight.position.set(0, 0, 0.0815);
    cas.add(casBody); cas.add(casEdge); cas.add(casLight); cas.visible = false; veh.add(cas);
    var casBase = P(0.62, 0, upperZ(secAt(G, 0.62), 0) - 0.05);

    // guided parafoil (concept)
    var chute = new T.Group(); rig.add(chute); chute.visible = false;
    (function () {
      var span = 1.5, chord = 0.5, nu = 24, nv = 6, pos = [], idx = [];
      for (var i = 0; i <= nu; i++) for (var j = 0; j <= nv; j++) {
        var u = i / nu - 0.5, v = j / nv, ang = u * 1.6, R = 0.95;
        var x = (v - 0.45) * chord, y = R * Math.cos(ang) - R + 0.05 * Math.sin(Math.PI * v), z = R * Math.sin(ang) * (span / (2 * R * Math.sin(0.8)));
        pos.push(x, y, z);
      }
      for (i = 0; i < nu; i++) for (j = 0; j < nv; j++) { var a = i * (nv + 1) + j, b = (i + 1) * (nv + 1) + j; idx.push(a, b, b + 1, a, b + 1, a + 1); }
      var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      var wing = new T.Mesh(g, new T.MeshPhysicalMaterial({ color: 0xf2f3f5, roughness: 0.7, side: T.DoubleSide, transparent: true, opacity: 0.96 }));
      chute.add(wing);
      var ribs = [], lines = [];
      for (i = 0; i <= nu; i += 3) { for (j = 0; j < nv; j++) { var p1 = pos.slice((i * (nv + 1) + j) * 3, (i * (nv + 1) + j) * 3 + 3), p2 = pos.slice((i * (nv + 1) + j + 1) * 3, (i * (nv + 1) + j + 1) * 3 + 3); ribs.push.apply(ribs, p1.concat(p2)); } }
      chute.add(new T.LineSegments(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(ribs, 3)), new T.LineBasicMaterial({ color: 0x9fa3ab })));
      for (i = 0; i <= nu; i += 4) { var k = (i * (nv + 1) + 2) * 3; lines.push(pos[k], pos[k + 1], pos[k + 2], 0, -0.82, pos[k + 2] > 0 ? 0.08 : -0.08); }
      chute.add(new T.LineSegments(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(lines, 3)), new T.LineBasicMaterial({ color: 0xb8bcc4, transparent: true, opacity: 0.8 })));
      chute.userData.wing = wing;
    })();

    // state
    var st = { camYaw: 30, camPitch: 14, camDist: 1, lookY: 0, shiftY: 0, roll: 0, alpha: 0, heading: 0, flap: 0, rudder: 0, glow: 0, flame: 0, chute: 0, cassette: 0, lift: 0, t: 0 };
    var cur = Object.assign({}, st), visible = true;
    function apply(dt) {
      var k = 1 - Math.exp(-dt * 6);
      Object.keys(st).forEach(function (q) { cur[q] = lerp(cur[q], st[q], k); });
      rig.rotation.set(0, 0, 0);
      rig.rotateY(cur.heading * Math.PI / 180); rig.rotateX(cur.roll * Math.PI / 180); rig.rotateZ(-cur.alpha * Math.PI / 180);
      rig.position.y = cur.lift;
      flaps.forEach(function (f) { f.setRotationFromAxisAngle(f.userData.axis, -cur.flap * Math.PI / 180 * (f.userData.axis.z > 0 ? 1 : -1)); });
      rudders.forEach(function (r) { r.setRotationFromAxisAngle(r.userData.axis, cur.rudder * Math.PI / 180); });
      plumeMat.opacity = 0.85 * Math.min(1, cur.flame) * (0.96 + 0.04 * Math.sin(cur.t * 40)); plume.visible = cur.flame > 0.01; plume.scale.set(1, 0.85 + 0.15 * cur.flame, 1); exitGlow.material.opacity = 0.9 * Math.min(1, cur.flame); exitGlow.visible = cur.flame > 0.01;
      sheathMat.uniforms.uI.value = cur.glow; sheathMat.uniforms.uT.value = cur.t; sheath.visible = cur.glow > 0.01;
      shock.material.opacity = Math.min(1, cur.glow); shock.position.set(-0.5, -0.16, 0); warm.intensity = cur.glow * 3;
      wake.material.opacity = Math.min(0.9, cur.glow * 0.8); wake.visible = cur.glow > 0.01; wake.quaternion.copy(cam.quaternion); wake.rotation.z = 0; var wd = new T.Vector3(1, 0.36, 0).normalize(); wake.position.set(0.25 + 1.3 * wd.x, -0.05 + 1.3 * wd.y * 0.2, 0);
      chute.visible = cur.chute > 0.01; var c = Math.max(0.001, cur.chute); chute.scale.set(c, Math.max(0.05, c), c); chute.position.set(0, 0.15 + 0.82 * c, 0);
      cas.visible = cur.cassette > 0.01; cas.position.set(casBase.x, casBase.y + 0.11 * cur.cassette, casBase.z);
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
          var tgtY = cur.lift + (opts.offsetY || 0) + cur.chute * 0.35 + cur.lookY;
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
