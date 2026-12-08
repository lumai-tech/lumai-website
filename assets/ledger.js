/* MissionOS custody ledger primitives: SHA-256 (sync, FIPS 180-4), canonical JSON,
 * hash chaining, ECDSA P-256 signing and bundle verification (WebCrypto). */
(function (root) {
  "use strict";
  var K = [
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  function utf8(str) { return new TextEncoder().encode(str); }
  function sha256hex(str) {
    var msg = utf8(str), l = msg.length, bitLen = l * 8;
    var n = ((l + 9 + 63) >> 6) << 6, buf = new Uint8Array(n);
    buf.set(msg); buf[l] = 0x80;
    var dv = new DataView(buf.buffer);
    dv.setUint32(n - 4, bitLen >>> 0); dv.setUint32(n - 8, Math.floor(bitLen / 4294967296));
    var H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    var W = new Uint32Array(64);
    for (var off = 0; off < n; off += 64) {
      for (var i = 0; i < 16; i++) W[i] = dv.getUint32(off + i * 4);
      for (i = 16; i < 64; i++) {
        var a = W[i - 15], b = W[i - 2];
        var s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
        var s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
      }
      var A = H[0], B = H[1], C = H[2], D = H[3], E = H[4], F = H[5], G = H[6], Hh = H[7];
      for (i = 0; i < 64; i++) {
        var S1 = ((E >>> 6) | (E << 26)) ^ ((E >>> 11) | (E << 21)) ^ ((E >>> 25) | (E << 7));
        var ch = (E & F) ^ (~E & G);
        var t1 = (Hh + S1 + ch + K[i] + W[i]) >>> 0;
        var S0 = ((A >>> 2) | (A << 30)) ^ ((A >>> 13) | (A << 19)) ^ ((A >>> 22) | (A << 10));
        var mj = (A & B) ^ (A & C) ^ (B & C);
        var t2 = (S0 + mj) >>> 0;
        Hh = G; G = F; F = E; E = (D + t1) >>> 0; D = C; C = B; B = A; A = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + A) >>> 0; H[1] = (H[1] + B) >>> 0; H[2] = (H[2] + C) >>> 0; H[3] = (H[3] + D) >>> 0;
      H[4] = (H[4] + E) >>> 0; H[5] = (H[5] + F) >>> 0; H[6] = (H[6] + G) >>> 0; H[7] = (H[7] + Hh) >>> 0;
    }
    return H.map(function (h) { return ("00000000" + h.toString(16)).slice(-8); }).join("");
  }
  function canon(o) {
    if (o === null || typeof o !== "object") return JSON.stringify(o);
    if (Array.isArray(o)) return "[" + o.map(canon).join(",") + "]";
    return "{" + Object.keys(o).sort().filter(function (k) { return o[k] !== undefined; })
      .map(function (k) { return JSON.stringify(k) + ":" + canon(o[k]); }).join(",") + "}";
  }
  var ZERO = new Array(65).join("0");
  function entryHash(e) {
    var c = {}; Object.keys(e).forEach(function (k) { if (k !== "hash") c[k] = e[k]; });
    return sha256hex(canon(c));
  }
  function verifyChain(entries) {
    var prev = ZERO;
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (e.seq !== i) return { ok: false, at: i, reason: "sequence gap" };
      if (e.prev !== prev) return { ok: false, at: i, reason: "broken link to previous entry" };
      var h = entryHash(e);
      if (h !== e.hash) return { ok: false, at: i, reason: "content does not match its hash" };
      prev = h;
    }
    return { ok: true, head: prev, n: entries.length };
  }
  var subtle = (root.crypto && root.crypto.subtle) || null;
  function b64(buf) { var s = "", b = new Uint8Array(buf); for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); }
  function unb64(s) { var bin = atob(s), b = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; }
  var ALG = { name: "ECDSA", namedCurve: "P-256" }, SIG = { name: "ECDSA", hash: "SHA-256" };
  function genKey() { if (!subtle) return Promise.resolve(null); return subtle.generateKey(ALG, true, ["sign", "verify"]).catch(function () { return null; }); }
  function sign(key, text) {
    if (!subtle || !key) return Promise.resolve(null);
    return Promise.all([subtle.sign(SIG, key.privateKey, utf8(text)), subtle.exportKey("jwk", key.publicKey)])
      .then(function (r) { return { value_b64: b64(r[0]), public_key_jwk: r[1] }; }).catch(function () { return null; });
  }
  function verifySig(jwk, text, sigB64) {
    if (!subtle || !jwk || !sigB64) return Promise.resolve(null);
    return subtle.importKey("jwk", jwk, ALG, false, ["verify"])
      .then(function (k) { return subtle.verify(SIG, k, unb64(sigB64), utf8(text)); }).catch(function () { return false; });
  }
  function fingerprint(jwk) { return jwk ? sha256hex(canon({ crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y })).slice(0, 16) : null; }
  function verifyBundle(b) {
    var chain = verifyChain((b && b.ledger && b.ledger.entries) || []);
    var headOk = chain.ok && chain.head === (b.ledger && b.ledger.head);
    var s = b && b.signature;
    return verifySig(s && s.public_key_jwk, b.ledger && b.ledger.head, s && s.value_b64).then(function (sigOk) {
      return { chain: chain, headOk: headOk, sigOk: sigOk, ok: chain.ok && headOk && sigOk !== false };
    });
  }
  root.MissionLedger = { sha256hex: sha256hex, canon: canon, ZERO: ZERO, entryHash: entryHash, verifyChain: verifyChain,
    genKey: genKey, sign: sign, verifySig: verifySig, verifyBundle: verifyBundle, fingerprint: fingerprint, hasSubtle: !!subtle };
})(typeof window !== "undefined" ? window : globalThis);
