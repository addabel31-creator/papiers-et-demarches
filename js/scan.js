/* =========================================================
   Scanner de documents, entièrement dans le navigateur.
   1. La personne prend une photo (n'importe quel angle).
   2. On repère la feuille (zone claire la plus grande) et on
      propose ses 4 coins ; on peut les déplacer au doigt.
   3. On redresse la feuille à plat (transformation perspective).
   4. Effet « scan » : on efface les ombres et le fond devient blanc.
   Aucune photo ne part ailleurs que dans la conversation.
   ========================================================= */
const Scan = (() => {
  const WORK = 2000;   // taille max de travail (côté long, en pixels)
  const OUT = 1800;    // taille max du document final (lisible, et léger à envoyer)
  const later = (fn) => new Promise(ok => requestAnimationFrame(() => setTimeout(() => ok(fn()), 20))); // laisse l'écran s'afficher avant un calcul

  const loadImage = (file) => new Promise((ok, ko) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error("Cette image ne peut pas être ouverte")); };
    img.src = url;
  });
  const canvasOf = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };

  /* ---- 1. Repérer la feuille ----
     Comme les applis de scan : on cherche la zone « papier » (claire et peu colorée),
     on bouche les trous du texte, on prend son contour, on ajuste une droite sur
     chacun des 4 bords et les coins sont leurs croisements.
     Renvoie { q: 4 coins (haut-gauche, haut-droit, bas-droit, bas-gauche), ok: sûr de soi ? } */
  function boxBlur(a, w, h, r) {
    const t = new Float32Array(a.length), o = new Float32Array(a.length);
    for (let y = 0; y < h; y++) { let s = 0, m = 0; const row = y * w;
      for (let x = -r; x < w + r; x++) {
        if (x + r < w && x + r >= 0) { s += a[row + x + r]; m++; }
        if (x - r - 1 >= 0 && x - r - 1 < w) { s -= a[row + x - r - 1]; m--; }
        if (x >= 0 && x < w) t[row + x] = s / m;
      } }
    for (let x = 0; x < w; x++) { let s = 0, m = 0;
      for (let y = -r; y < h + r; y++) {
        if (y + r < h && y + r >= 0) { s += t[(y + r) * w + x]; m++; }
        if (y - r - 1 >= 0 && y - r - 1 < h) { s -= t[(y - r - 1) * w + x]; m--; }
        if (y >= 0 && y < h) o[y * w + x] = s / m;
      } }
    return o;
  }
  function otsu(v) {
    const hist = new Float64Array(256), n = v.length; for (let i = 0; i < n; i++) hist[Math.max(0, Math.min(255, v[i] | 0))]++;
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
    let sB = 0, wB = 0, best = -1, t = 128;
    for (let i = 0; i < 256; i++) { wB += hist[i]; if (!wB) continue; const wF = n - wB; if (!wF) break;
      sB += i * hist[i]; const d = sB / wB - (sum - sB) / wF, s = wB * wF * d * d; if (s > best) { best = s; t = i; } }
    return t;
  }
  // dilatation / érosion carrées (masque 0/1), via flou + seuil
  const morph = (m, w, h, r, grow) => { const b = boxBlur(m, w, h, r), o = new Float32Array(m.length);
    for (let i = 0; i < m.length; i++) o[i] = grow ? (b[i] > 0.001 ? 1 : 0) : (b[i] > 0.999 ? 1 : 0); return o; };

  function detect(src) {
    const k = 420 / Math.max(src.width, src.height);
    const w = Math.max(16, Math.round(src.width * k)), h = Math.max(16, Math.round(src.height * k)), n = w * h;
    const cx = canvasOf(w, h).getContext("2d", { willReadFrequently: true });
    cx.drawImage(src, 0, 0, w, h);
    const d = cx.getImageData(0, 0, w, h).data;
    const fallback = { q: [[.06, .06], [.94, .06], [.94, .94], [.06, .94]].map(([a, b]) => [a * src.width, b * src.height]), ok: false };
    // « papier » : clair et peu coloré
    let sc = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], L = .299 * r + .587 * g + .114 * b;
      sc[i] = L - 1.3 * (Math.max(r, g, b) - Math.min(r, g, b));
    }
    sc = boxBlur(sc, w, h, 2);
    const t = otsu(sc);
    let m = new Float32Array(n); for (let i = 0; i < n; i++) m[i] = sc[i] > t ? 1 : 0;
    m = morph(morph(m, w, h, 3, true), w, h, 3, false);   // fermeture : bouche le texte
    m = morph(morph(m, w, h, 2, false), w, h, 2, true);   // ouverture : coupe les petits ponts
    // plus grande zone d'un seul tenant
    const lab = new Int32Array(n).fill(-1), st = new Int32Array(n); let bestId = -1, bestSize = 0;
    for (let i = 0, id = 0; i < n; i++) {
      if (lab[i] !== -1 || !m[i]) continue;
      let top = 0, size = 0; st[top++] = i; lab[i] = id;
      while (top) { const p = st[--top]; size++; const px = p % w;
        if (px > 0 && lab[p - 1] === -1 && m[p - 1]) { lab[p - 1] = id; st[top++] = p - 1; }
        if (px < w - 1 && lab[p + 1] === -1 && m[p + 1]) { lab[p + 1] = id; st[top++] = p + 1; }
        if (p >= w && lab[p - w] === -1 && m[p - w]) { lab[p - w] = id; st[top++] = p - w; }
        if (p < n - w && lab[p + w] === -1 && m[p + w]) { lab[p + w] = id; st[top++] = p + w; } }
      if (size > bestSize) { bestSize = size; bestId = id; }
      id++;
    }
    if (bestId < 0 || bestSize < n * .08) return fallback;
    // on bouche les trous à l'intérieur de la feuille
    const inS = new Uint8Array(n); for (let i = 0; i < n; i++) inS[i] = lab[i] === bestId ? 1 : 0;
    const out = new Uint8Array(n); let top = 0;
    const push = (p) => { if (!inS[p] && !out[p]) { out[p] = 1; st[top++] = p; } };
    for (let x = 0; x < w; x++) { push(x); push(n - w + x); } for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    while (top) { const p = st[--top], px = p % w;
      if (px > 0) push(p - 1); if (px < w - 1) push(p + 1); if (p >= w) push(p - w); if (p < n - w) push(p + w); }
    let size = 0; for (let i = 0; i < n; i++) { inS[i] = out[i] ? 0 : 1; size += inS[i]; }
    // contour
    const B = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!inS[i]) continue;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || !inS[i - 1] || !inS[i + 1] || !inS[i - w] || !inS[i + w]) B.push([x, y]); }
    if (B.length < 20) return fallback;
    // enveloppe convexe
    const P = B.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], hi = [];
    for (const p of P) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
    const hull = lo.slice(0, -1).concat(hi.slice(0, -1));
    if (hull.length < 4) return fallback;
    // le quadrilatère de plus grande surface parmi les points de l'enveloppe (allégée)
    let cand = hull; const step = Math.ceil(hull.length / 40); if (step > 1) cand = hull.filter((_, i) => i % step === 0);
    const area4 = (a, b, c, e) => Math.abs(cross(a, b, c) + cross(a, c, e)) / 2;
    let best = null, bestA = -1; const N = cand.length;
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) for (let l = j + 1; l < N; l++) for (let o = l + 1; o < N; o++) {
      const A = area4(cand[i], cand[j], cand[l], cand[o]); if (A > bestA) { bestA = A; best = [cand[i], cand[j], cand[l], cand[o]]; } }
    // affinage : une droite ajustée sur chaque bord, coins = croisements
    const fit = (a, b) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
      let sx = 0, sy = 0, c = 0; const pts = [];
      for (const p of B) { const vx = p[0] - a[0], vy = p[1] - a[1], tt = (vx * ux + vy * uy) / len, dd = Math.abs(vx * uy - vy * ux);
        if (tt > .12 && tt < .88 && dd < Math.max(3, len * .03)) { pts.push(p); sx += p[0]; sy += p[1]; c++; } }
      if (c < 8) return { p: a, d: [ux, uy] };
      const mx = sx / c, my = sy / c; let xx = 0, xy = 0, yy = 0;
      for (const p of pts) { const X = p[0] - mx, Y = p[1] - my; xx += X * X; xy += X * Y; yy += Y * Y; }
      const ang = Math.atan2(2 * xy, xx - yy) / 2; return { p: [mx, my], d: [Math.cos(ang), Math.sin(ang)] };
    };
    const meet = (L1, L2, guess) => {
      const den = L1.d[0] * L2.d[1] - L1.d[1] * L2.d[0]; if (Math.abs(den) < 1e-6) return guess;
      const tt = ((L2.p[0] - L1.p[0]) * L2.d[1] - (L2.p[1] - L1.p[1]) * L2.d[0]) / den;
      const p = [L1.p[0] + tt * L1.d[0], L1.p[1] + tt * L1.d[1]];
      return Math.hypot(p[0] - guess[0], p[1] - guess[1]) > Math.max(w, h) * .08 ? guess : p;
    };
    const lines = best.map((a, i) => fit(a, best[(i + 1) % 4]));
    let q = best.map((g, i) => meet(lines[(i + 3) % 4], lines[i], g)).map(([x, y]) => [Math.min(w, Math.max(0, x)), Math.min(h, Math.max(0, y))]);
    // ordre : haut-gauche, haut-droit, bas-droit, bas-gauche
    const ccx = q.reduce((s, p) => s + p[0], 0) / 4, ccy = q.reduce((s, p) => s + p[1], 0) / 4;
    q.sort((a, b) => Math.atan2(a[1] - ccy, a[0] - ccx) - Math.atan2(b[1] - ccy, b[0] - ccx));
    let s0 = 0; q.forEach((p, i) => { if (p[0] + p[1] < q[s0][0] + q[s0][1]) s0 = i; }); q = q.slice(s0).concat(q.slice(0, s0));
    // confiance : vraie forme de feuille, bien remplie, ni minuscule ni tout l'écran
    const qa = area4(q[0], q[1], q[2], q[3]);
    const angOk = q.every((p, i) => { const a = q[(i + 3) % 4], b = q[(i + 1) % 4];
      const v1 = [a[0] - p[0], a[1] - p[1]], v2 = [b[0] - p[0], b[1] - p[1]];
      const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2) || 1); return Math.abs(cos) < .6; });
    const fill = size / (qa || 1), frac = qa / n;
    const ok = angOk && fill > .88 && fill < 1.08 && frac > .12 && frac < .985;
    return { q: q.map(([x, y]) => [x / k, y / k]), ok };
  }

  /* ---- 3. Redresser : homographie du rectangle final vers les 4 coins ---- */
  function homography(from, to) {
    const A = [], B = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = from[i], [u, v] = to[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); B.push(v);
    }
    // élimination de Gauss
    for (let c = 0; c < 8; c++) {
      let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]]; [B[c], B[p]] = [B[p], B[c]];
      for (let r = 0; r < 8; r++) {
        if (r === c) continue; const f = A[r][c] / A[c][c];
        for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k]; B[r] -= f * B[c];
      }
    }
    const h = B.map((v, i) => v / A[i][i]); h.push(1); return h;
  }
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  function warp(src, q) {
    let W = (dist(q[0], q[1]) + dist(q[3], q[2])) / 2, H = (dist(q[0], q[3]) + dist(q[1], q[2])) / 2;
    const s = Math.min(1, OUT / Math.max(W, H)); W = Math.round(W * s); H = Math.round(H * s);
    const sc = canvasOf(src.width, src.height).getContext("2d", { willReadFrequently: true });
    sc.drawImage(src, 0, 0);
    const sd = sc.getImageData(0, 0, src.width, src.height).data, sw = src.width, sh = src.height;
    const h = homography([[0, 0], [W, 0], [W, H], [0, H]], q);
    const out = canvasOf(W, H), ox = out.getContext("2d"), od = ox.createImageData(W, H), o = od.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const z = h[6] * x + h[7] * y + 1, u = (h[0] * x + h[1] * y + h[2]) / z, v = (h[3] * x + h[4] * y + h[5]) / z;
      const x0 = Math.min(sw - 2, Math.max(0, u | 0)), y0 = Math.min(sh - 2, Math.max(0, v | 0)), fx = Math.min(1, Math.max(0, u - x0)), fy = Math.min(1, Math.max(0, v - y0));
      const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4, j = (y * W + x) * 4;
      for (let c = 0; c < 3; c++) o[j + c] = (sd[i00 + c] * (1 - fx) + sd[i10 + c] * fx) * (1 - fy) + (sd[i01 + c] * (1 - fx) + sd[i11 + c] * fx) * fy;
      o[j + 3] = 255;
    }
    ox.putImageData(od, 0, 0);
    return out;
  }

  /* ---- 4. Effet scan : fond blanc, ombres effacées ---- */
  function enhance(flat, mode) {
    const W = flat.width, H = flat.height, out = canvasOf(W, H), x = out.getContext("2d");
    x.drawImage(flat, 0, 0);
    if (mode === "original") return out;
    const im = x.getImageData(0, 0, W, H), d = im.data;
    // éclairage du papier : maximum par blocs, puis lissé
    const B = 24, bw = Math.ceil(W / B), bh = Math.ceil(H / B), bg = new Float32Array(bw * bh);
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
      const v = [];
      for (let y = by * B; y < Math.min(H, by * B + B); y += 3) for (let xx = bx * B; xx < Math.min(W, bx * B + B); xx += 3) {
        const i = (y * W + xx) * 4; v.push(d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114);
      }
      v.sort((a, b) => a - b); bg[by * bw + bx] = v[Math.floor(v.length * .9)] || 255; // 90e centile : le papier
    }
    const sm = new Float32Array(bw * bh);
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
      let s = 0, m = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const yy = by + dy, xq = bx + dx; if (yy < 0 || yy >= bh || xq < 0 || xq >= bw) continue; s += bg[yy * bw + xq]; m++; }
      sm[by * bw + bx] = Math.max(40, s / m);
    }
    const bgAt = (xx, y) => {
      const fx = Math.min(bw - 1, Math.max(0, xx / B - .5)), fy = Math.min(bh - 1, Math.max(0, y / B - .5));
      const x0 = fx | 0, y0 = fy | 0, x1 = Math.min(bw - 1, x0 + 1), y1 = Math.min(bh - 1, y0 + 1), ax = fx - x0, ay = fy - y0;
      return (sm[y0 * bw + x0] * (1 - ax) + sm[y0 * bw + x1] * ax) * (1 - ay) + (sm[y1 * bw + x0] * (1 - ax) + sm[y1 * bw + x1] * ax) * ay;
    };
    const curve = (n) => { const t = Math.min(1, Math.max(0, (n - .42) / .48)); return t * t * (3 - 2 * t); };
    for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
      const i = (y * W + xx) * 4, b = bgAt(xx, y);
      if (mode === "nb") {
        const L = d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114, v = 255 * curve(L / b);
        d[i] = d[i + 1] = d[i + 2] = v;
      } else {
        for (let c = 0; c < 3; c++) d[i + c] = 255 * Math.min(1, Math.max(0, (d[i + c] / b - .12) / .82));
      }
    }
    x.putImageData(im, 0, 0);
    return out;
  }

  /* ---- 5. En PDF : une page, l'image du document en pleine page ---- */
  const jpegOf = (cv, q) => new Promise(ok => cv.toBlob(ok, "image/jpeg", q));
  async function toPdf(cv, quality) {
    const jpg = new Uint8Array(await (await jpegOf(cv, quality)).arrayBuffer());
    const W = cv.width, H = cv.height;
    // largeur A4 (595 pt) ; hauteur selon la feuille (A4 si proche)
    const pw = 595.28, ratio = H / W, ph = Math.abs(ratio - 1.4142) < .08 ? 841.89 : +(pw * ratio).toFixed(2);
    const NL = "\n", enc = new TextEncoder(), parts = [], offs = [];
    let len = 0; const add = (x) => { const b = typeof x === "string" ? enc.encode(x) : x; parts.push(b); len += b.length; };
    const content = "q " + pw + " 0 0 " + ph + " 0 0 cm /Im0 Do Q";
    add("%PDF-1.4" + NL);
    const obj = (n, body) => { offs[n] = len; add(n + " 0 obj" + NL); body(); add(NL + "endobj" + NL); };
    obj(1, () => add("<< /Type /Catalog /Pages 2 0 R >>"));
    obj(2, () => add("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"));
    obj(3, () => add("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + pw + " " + ph + "] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>"));
    obj(4, () => { add("<< /Type /XObject /Subtype /Image /Width " + W + " /Height " + H + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + jpg.length + " >>" + NL + "stream" + NL); add(jpg); add(NL + "endstream"); });
    obj(5, () => add("<< /Length " + content.length + " >>" + NL + "stream" + NL + content + NL + "endstream"));
    const xref = len;
    add("xref" + NL + "0 6" + NL + "0000000000 65535 f " + NL + [1, 2, 3, 4, 5].map(i => String(offs[i]).padStart(10, "0") + " 00000 n " + NL).join("")
      + "trailer" + NL + "<< /Size 6 /Root 1 0 R >>" + NL + "startxref" + NL + xref + NL + "%%EOF");
    return new Blob(parts, { type: "application/pdf" });
  }
  function thumbOf(cv) { const k = 360 / cv.width, t = canvasOf(360, Math.round(cv.height * k)); t.getContext("2d").drawImage(cv, 0, 0, t.width, t.height); return jpegOf(t, .7); }

  /* ---- 2. Écran : ajuster les coins, choisir le rendu, envoyer ---- */
  async function open(file) {
    // L'écran s'ouvre tout de suite ; les calculs viennent ensuite
    const ov = document.createElement("div");
    ov.className = "scan-overlay"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Scanner le document");
    const wait = (msg) => { ov.innerHTML = `<div class="scan-wait"><span class="scan-spin" aria-hidden="true"></span><p>${msg}</p></div>`; };
    wait("Recherche de la feuille…");
    document.body.appendChild(ov); document.body.classList.add("no-scroll");
    let img;
    try { img = await loadImage(file); } catch (e) { ov.remove(); document.body.classList.remove("no-scroll"); throw e; }
    const k = Math.min(1, WORK / Math.max(img.naturalWidth, img.naturalHeight));
    const src = canvasOf(Math.round(img.naturalWidth * k), Math.round(img.naturalHeight * k));
    const found = await later(() => { src.getContext("2d").drawImage(img, 0, 0, src.width, src.height); return detect(src); });
    let q = found.q, mode = "nb", flat = null, auto = found.ok;

    return new Promise(async (resolve) => {
      const close = (v) => { ov.remove(); document.body.classList.remove("no-scroll"); resolve(v); };

      function stepCorners() {
        ov.innerHTML = `<div class="scan-bar"><button type="button" class="btn btn-ghost btn-sm" data-x>${ico("x")} Annuler</button><strong>Ajustez les 4 coins</strong><span></span></div>
          <div class="scan-stage"><div class="scan-frame"><canvas></canvas><svg class="scan-quad" preserveAspectRatio="none"><polygon/></svg>
            ${[0, 1, 2, 3].map(i => `<span class="scan-dot" data-i="${i}" aria-hidden="true"></span>`).join("")}</div></div>
          <p class="scan-help">${auto ? "Faites glisser les ronds sur les coins de la feuille." : "Nous n'avons pas bien vu la feuille : placez les ronds sur ses 4 coins."}</p>
          <div class="scan-foot"><button type="button" class="btn btn-primary btn-lg" data-ok>${ico("scan-line")} Redresser</button></div>`;
        const cv = ov.querySelector("canvas"), frame = ov.querySelector(".scan-frame"), svg = ov.querySelector("svg"), poly = svg.querySelector("polygon");
        cv.width = src.width; cv.height = src.height; cv.getContext("2d").drawImage(src, 0, 0);
        svg.setAttribute("viewBox", `0 0 ${src.width} ${src.height}`);
        const dots = [...ov.querySelectorAll(".scan-dot")];
        const place = () => {
          dots.forEach((d, i) => { d.style.left = (q[i][0] / src.width * 100) + "%"; d.style.top = (q[i][1] / src.height * 100) + "%"; });
          poly.setAttribute("points", q.map(p => p.join(",")).join(" "));
        };
        place();
        let drag = -1;
        const toImg = (e) => { const r = frame.getBoundingClientRect(); return [Math.min(src.width, Math.max(0, (e.clientX - r.left) / r.width * src.width)), Math.min(src.height, Math.max(0, (e.clientY - r.top) / r.height * src.height))]; };
        frame.onpointerdown = (e) => {
          const p = toImg(e), r = frame.getBoundingClientRect(), px = src.width / r.width;
          let best = -1, bd = 48 * px; // on attrape le coin le plus proche
          q.forEach((c, i) => { const dd = dist(c, p); if (dd < bd) { bd = dd; best = i; } });
          if (best < 0) return;
          drag = best; frame.setPointerCapture(e.pointerId); e.preventDefault();
          dots[drag].classList.add("on");
        };
        frame.onpointermove = (e) => { if (drag < 0) return; q[drag] = toImg(e); place(); };
        frame.onpointerup = frame.onpointercancel = () => { if (drag >= 0) dots[drag].classList.remove("on"); drag = -1; };
        ov.querySelector("[data-x]").onclick = () => close(null);
        ov.querySelector("[data-ok]").onclick = (e) => {
          wait("Redressement de la feuille…");
          later(() => { flat = warp(src, q); cache = {}; }).then(stepResult);
        };
      }

      function stepResult() {
        const modes = [["nb", "Noir et blanc"], ["couleur", "Couleur"], ["original", "Photo"]];
        ov.innerHTML = `<div class="scan-bar"><button type="button" class="btn btn-ghost btn-sm" data-x>${ico("x")} Annuler</button><strong>Votre document</strong><span></span></div>
          <div class="scan-stage"><div class="scan-result"></div></div>
          <div class="scan-modes" role="radiogroup" aria-label="Rendu">${modes.map(([k, l]) => `<button type="button" role="radio" aria-checked="${k === mode}" data-mode="${k}">${l}</button>`).join("")}</div>
          <div class="scan-foot"><button type="button" class="btn btn-ghost" data-back>${ico("crop")} Ajuster le cadrage</button><button type="button" class="btn btn-primary btn-lg" data-send>${ico("send")} Envoyer</button></div>`;
        let out;
        const show = () => {
          out = cache[mode] || (cache[mode] = enhance(flat, mode));
          const box = ov.querySelector(".scan-result"); box.innerHTML = ""; box.appendChild(out);
          ov.querySelectorAll("[data-mode]").forEach(b => b.setAttribute("aria-checked", b.dataset.mode === mode));
        };
        show();
        ov.querySelectorAll("[data-mode]").forEach(b => b.onclick = () => { mode = b.dataset.mode; show(); });
        ov.querySelector("[data-back]").onclick = stepCorners;
        ov.querySelector("[data-x]").onclick = () => close(null);
        ov.querySelector("[data-send]").onclick = (e) => {
          e.currentTarget.disabled = true; wait("Création du PDF…");
          later(async () => ({ pdf: await toPdf(out, mode === "nb" ? .8 : .85), thumb: await thumbOf(out) })).then(close);
        };
      }
      let cache = {};
      // Feuille trouvée avec certitude : on cadre tout seul et on montre directement le résultat
      if (auto) { wait("Redressement de la feuille…"); await later(() => { flat = warp(src, q); }); stepResult(); }
      else stepCorners();
    });
  }

  return { open, detect, warp, enhance, toPdf };
})();
