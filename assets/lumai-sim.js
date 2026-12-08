/* Lumai entry + deorbit engineering model (browser, no dependencies).
 * Planar point-mass entry over a spherical, non-rotating Earth.
 * Atmosphere: piecewise exponential (Vallado, 0-120 km).
 * Heating: Sutton-Graves stagnation-point convective proxy.
 * Engineering-level illustration only. Not a design load or flight prediction.
 */
(function (root) {
  "use strict";
  var MU = 3.986004418e14, RE = 6371000, G0 = 9.80665;

  // base altitude km, base density kg/m3, scale height km
  var ATM = [
    [0, 1.225, 7.249], [25, 3.899e-2, 6.349], [30, 1.774e-2, 6.682],
    [40, 3.972e-3, 7.554], [50, 1.057e-3, 8.382], [60, 3.206e-4, 7.714],
    [70, 8.770e-5, 6.549], [80, 1.905e-5, 5.799], [90, 3.396e-6, 5.382],
    [100, 5.297e-7, 5.877], [110, 9.661e-8, 7.263], [120, 2.438e-8, 9.473],
    [130, 8.484e-9, 12.636], [140, 3.845e-9, 16.149], [150, 2.070e-9, 22.523]
  ];
  function density(h) {
    var km = Math.max(0, h / 1000), row = ATM[0];
    for (var i = 0; i < ATM.length; i++) if (km >= ATM[i][0]) row = ATM[i];
    return row[1] * Math.exp(-(km - row[0]) / row[2]);
  }

  // Mass, nose radius, reference area and entry state from lumai-lifting-body/configs/entry.json.
  // Aerodynamics from the lumai-lifting-body pipeline (rfd.mission_cli database, reference grid):
  // alpha 20 deg, hypersonic: CL 0.137, CD 0.109 on Sref 0.78 m2, L/D 1.26.
  var BASELINE = {
    mass_kg: 120, ref_area_m2: 0.78, nose_radius_m: 0.12, cd: 0.109, ld_alpha20: 1.26,
    h0_m: 80000, v0_ms: 7500, gamma0_deg: -1.5,
    terminal_v_ms: 500, terminal_h_m: 10000
  };

  function simulateEntry(opts) {
    var o = Object.assign({}, BASELINE, opts || {});
    var LD = o.ld || 0, m = o.mass_kg, S = o.ref_area_m2, cd = o.cd, rn = o.nose_radius_m;
    var h = o.h0_m, v = o.v0_ms, gam = o.gamma0_deg * Math.PI / 180, s = 0, t = 0;
    var dt = 0.5, kp = 0.035, gamRef = -0.0015;
    var out = { t: [], h: [], v: [], g: [], q: [], bank: [], s: [] };
    var peakG = 0, peakQ = 0, heatLoad = 0, tPeakG = 0, skipped = false, maxAlt = h;

    function deriv(st) {
      var hh = st[0], vv = st[1], gg = st[2];
      var r = RE + hh, g = MU / (r * r), rho = density(hh);
      var D = 0.5 * rho * vv * vv * cd * S, L = LD * D, cosB = 1;
      if (LD > 0) {
        // equilibrium-glide guidance with flight-path-angle damping
        var need = m * (g - vv * vv / r) + m * vv * kp * (gamRef - gg) * 0.6;
        cosB = L > 1e-6 ? Math.max(-0.5, Math.min(1, need / L)) : 1;
      }
      return {
        d: [vv * Math.sin(gg), -D / m - g * Math.sin(gg),
            (L * cosB) / (m * vv) - (g / vv - vv / r) * Math.cos(gg),
            vv * Math.cos(gg) * RE / r],
        D: D, L: L, rho: rho, cosB: cosB
      };
    }

    var st = [h, v, gam, s], guard = 0;
    while (guard++ < 40000) {
      var k1 = deriv(st);
      var rho = k1.rho, vv = st[1];
      var gl = Math.sqrt(k1.L * k1.L + k1.D * k1.D) / (m * G0);
      var q = 1.7415e-4 * Math.sqrt(rho / rn) * Math.pow(vv, 3) / 1e4; // W/cm2
      if (guard % 4 === 1) {
        out.t.push(t); out.h.push(st[0]); out.v.push(vv); out.g.push(gl);
        out.q.push(q); out.bank.push(Math.acos(k1.cosB) * 180 / Math.PI); out.s.push(st[3]);
      }
      if (gl > peakG) { peakG = gl; tPeakG = t; }
      if (q > peakQ) peakQ = q;
      heatLoad += q * dt;
      maxAlt = Math.max(maxAlt, st[0]);
      if (st[0] > o.h0_m + 20000) { skipped = true; break; }
      if (st[1] <= o.terminal_v_ms || st[0] <= o.terminal_h_m) break;
      var a = st.map(function (x, i) { return x + 0.5 * dt * k1.d[i]; });
      var k2 = deriv(a).d;
      var b = st.map(function (x, i) { return x + 0.5 * dt * k2[i]; });
      var k3 = deriv(b).d;
      var c = st.map(function (x, i) { return x + dt * k3[i]; });
      var k4 = deriv(c).d;
      st = st.map(function (x, i) { return x + dt / 6 * (k1.d[i] + 2 * k2[i] + 2 * k3[i] + k4[i]); });
      t += dt;
    }
    return {
      series: out, peak_g: peakG, t_peak_g_s: tPeakG, peak_heat_w_cm2: peakQ,
      heat_load_j_cm2: heatLoad, duration_s: t, downrange_km: st[3] / 1000,
      final_v_ms: st[1], final_h_m: st[0], skipped: skipped, ld: LD, inputs: o
    };
  }

  // Deorbit burn from a circular orbit to a target perigee (Hohmann-type first burn)
  function deorbit(opts) {
    var o = Object.assign({ orbit_km: 400, perigee_km: 50, mass_kg: 120, thrust_n: 400, isp_s: 220 }, opts || {});
    var r1 = RE + o.orbit_km * 1000, rp = RE + o.perigee_km * 1000;
    var vc = Math.sqrt(MU / r1), a = (r1 + rp) / 2, va = Math.sqrt(MU * (2 / r1 - 1 / a));
    var dv = vc - va, prop = o.mass_kg * (1 - Math.exp(-dv / (o.isp_s * G0)));
    var burn = prop * o.isp_s * G0 / o.thrust_n;
    return { dv_ms: dv, propellant_kg: prop, burn_s: burn, inputs: o };
  }

  // Comparison: blunt ballistic capsule of the same mass, 0.65 m diameter, Cd 1.05, nose radius 0.33 m
  var CAPSULE = { ld: 0, cd: 1.05, ref_area_m2: Math.PI * 0.325 * 0.325, nose_radius_m: 0.33 };
  root.LumaiSim = { simulateEntry: simulateEntry, deorbit: deorbit, density: density, BASELINE: BASELINE, CAPSULE: CAPSULE };
})(typeof window !== "undefined" ? window : globalThis);
