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
  const DBG = {}; // pour les tests uniquement
  const WORK = 2000;   // taille max de travail (côté long, en pixels)
  const OUT = 2400;    // taille max du document final (côté long ≈ A4 à 200 dpi : net et lisible)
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

  // plus grande zone d'un seul tenant d'un masque 0/1, trous bouchés
  // central = true : on préfère la zone proche du centre de la photo (là où on vise le document)
  function largest(m, w, h, central) {
    const n = w * h, lab = new Int32Array(n).fill(-1), st = new Int32Array(n); let bestId = -1, bestSize = 0, bestScore = 0;
    const diag = Math.hypot(w, h);
    for (let i = 0, id = 0; i < n; i++) {
      if (lab[i] !== -1 || !m[i]) continue;
      let top = 0, size = 0, sx = 0, sy = 0; st[top++] = i; lab[i] = id;
      while (top) { const p = st[--top]; size++; const px = p % w; sx += px; sy += (p - px) / w;
        if (px > 0 && lab[p - 1] === -1 && m[p - 1]) { lab[p - 1] = id; st[top++] = p - 1; }
        if (px < w - 1 && lab[p + 1] === -1 && m[p + 1]) { lab[p + 1] = id; st[top++] = p + 1; }
        if (p >= w && lab[p - w] === -1 && m[p - w]) { lab[p - w] = id; st[top++] = p - w; }
        if (p < n - w && lab[p + w] === -1 && m[p + w]) { lab[p + w] = id; st[top++] = p + w; } }
      const off = Math.hypot(sx / size - w / 2, sy / size - h / 2) / diag;
      const score = central ? size * Math.max(.05, 1 - 2.2 * off) : size;
      if (score > bestScore) { bestScore = score; bestSize = size; bestId = id; }
      id++;
    }
    if (bestId < 0) return null;
    const inS = new Uint8Array(n); for (let i = 0; i < n; i++) inS[i] = lab[i] === bestId ? 1 : 0;
    const out = new Uint8Array(n); let top = 0;
    const push = (p) => { if (!inS[p] && !out[p]) { out[p] = 1; st[top++] = p; } };
    for (let x = 0; x < w; x++) { push(x); push(n - w + x); } for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    while (top) { const p = st[--top], px = p % w;
      if (px > 0) push(p - 1); if (px < w - 1) push(p + 1); if (p >= w) push(p - w); if (p < n - w) push(p + w); }
    let size = 0; for (let i = 0; i < n; i++) { inS[i] = out[i] ? 0 : 1; size += inS[i]; }
    return { mask: inS, size };
  }
  function border(mask, w, h) {
    const B = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!mask[i]) continue;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || !mask[i - 1] || !mask[i + 1] || !mask[i - w] || !mask[i + w]) B.push([x, y]); }
    return B;
  }
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const area = (q) => Math.abs(cross(q[0], q[1], q[2]) + cross(q[0], q[2], q[3])) / 2;
  // ordre : haut-gauche, haut-droit, bas-droit, bas-gauche
  function order(q) {
    const ccx = q.reduce((s, p) => s + p[0], 0) / 4, ccy = q.reduce((s, p) => s + p[1], 0) / 4;
    q = q.slice().sort((a, b) => Math.atan2(a[1] - ccy, a[0] - ccx) - Math.atan2(b[1] - ccy, b[0] - ccx));
    let s0 = 0; q.forEach((p, i) => { if (p[0] + p[1] < q[s0][0] + q[s0][1]) s0 = i; });
    return q.slice(s0).concat(q.slice(0, s0));
  }
  const anglesOk = (q) => q.every((p, i) => { const a = q[(i + 3) % 4], b = q[(i + 1) % 4];
    const v1 = [a[0] - p[0], a[1] - p[1]], v2 = [b[0] - p[0], b[1] - p[1]];
    return Math.abs((v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2) || 1)) < .6; });
  // quadrilatère de plus grande surface inscrit dans l'enveloppe convexe des points
  function quadOf(B) {
    if (B.length < 20) return null;
    const P = B.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), lo = [], hi = [];
    for (const p of P) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
    let hull = lo.slice(0, -1).concat(hi.slice(0, -1));
    if (hull.length < 4) return null;
    const step = Math.ceil(hull.length / 40); if (step > 1) hull = hull.filter((_, i) => i % step === 0);
    let best = null, bestA = -1; const N = hull.length;
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) for (let l = j + 1; l < N; l++) for (let o = l + 1; o < N; o++) {
      const A = area([hull[i], hull[j], hull[l], hull[o]]); if (A > bestA) { bestA = A; best = [hull[i], hull[j], hull[l], hull[o]]; } }
    return best && order(best);
  }

  /* Méthode principale : repérer le CONTENU de la feuille (texte, cadres, tableaux :
     beaucoup de contours serrés), puis chercher le BORD du papier juste autour,
     côté par côté. Marche aussi pour une feuille blanche sur une table blanche. */
  function detectByContent(src) {
    const k = 480 / Math.max(src.width, src.height);
    const w = Math.max(16, Math.round(src.width * k)), h = Math.max(16, Math.round(src.height * k)), n = w * h;
    const cx = canvasOf(w, h).getContext("2d", { willReadFrequently: true });
    cx.drawImage(src, 0, 0, w, h);
    const d = cx.getImageData(0, 0, w, h).data;
    let g = new Float32Array(n);
    // canal le plus sombre : voit à la fois les écarts de lumière et les couleurs (cadre orange sur papier blanc)
    for (let i = 0; i < n; i++) g[i] = Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
    g = boxBlur(g, w, h, 1);
    // contours (Sobel)
    const gx = new Float32Array(n), gy = new Float32Array(n), mag = new Float32Array(n);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const a = g[i - w - 1], b = g[i - w], c = g[i - w + 1], e = g[i - 1], f = g[i + 1], p = g[i + w - 1], q = g[i + w], r = g[i + w + 1];
      gx[i] = (c + 2 * f + r - a - 2 * e - p) / 4; gy[i] = (p + 2 * q + r - a - 2 * b - c) / 4; mag[i] = Math.hypot(gx[i], gy[i]);
    }
    // le contenu : la zone centrale où il y a beaucoup de traits rapprochés (le texte)
    let m = new Float32Array(n); for (let i = 0; i < n; i++) m[i] = mag[i] > 14 ? 1 : 0;
    const dens = boxBlur(m, w, h, 6);
    for (let i = 0; i < n; i++) m[i] = dens[i] > .14 ? 1 : 0;
    m = morph(morph(m, w, h, 5, true), w, h, 5, false);
    m = morph(morph(m, w, h, 9, false), w, h, 9, true);   // ouverture large : détache les objets voisins
    let comp = largest(m, w, h, true);
    if (comp && comp.size < n * .06) comp = null;
    // a) les longs traits droits qui forment un rectangle autour de ce contenu (bords, cadres)
    const hq = houghQuad(gx, gy, mag, w, h);
    let qc = hq && hq.q;
    // b) sinon : le contour du contenu lui-même
    if (!qc && comp) qc = quadOf(border(comp.mask, w, h));
    if (DBG.on) Object.assign(DBG, { w, h, mag, comp, hq });
    if (!qc) return null;
    const ccx = qc.reduce((s, p) => s + p[0], 0) / 4, ccy = qc.reduce((s, p) => s + p[1], 0) / 4;
    // pour chaque côté : on s'éloigne du contenu et on cherche le premier trait long et droit (le bord du papier)
    const side = (a, b) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      let nx = -uy, ny = ux; if (nx * (mx - ccx) + ny * (my - ccy) < 0) { nx = -nx; ny = -ny; }
      const dmax = Math.round(Math.min(w, h) * .22), rows = [];
      for (let dd = 3; dd <= dmax; dd++) {
        let best = { s: 0 };
        for (let th = -.1; th <= .1001; th += .025) {
          const c = Math.cos(th), s = Math.sin(th), vx = ux * c - uy * s, vy = ux * s + uy * c;
          let lx = -vy, ly = vx; if (lx * nx + ly * ny < 0) { lx = -lx; ly = -ly; }
          const px = mx + nx * dd, py = my + ny * dd;
          let sum = 0, hit = 0, cnt = 0;
          for (let t = -.42; t <= .42; t += .02) {
            const X = Math.round(px + vx * t * L), Y = Math.round(py + vy * t * L);
            if (X < 1 || Y < 1 || X >= w - 1 || Y >= h - 1) continue;
            // bord du papier : en sortant de la feuille, ça devient plus sombre (ombre, table),
            // jamais plus clair (sinon c'est le bord d'un cadre imprimé)
            const i = Y * w + X, pr = Math.max(0, -(gx[i] * lx + gy[i] * ly));
            sum += pr; if (pr > 4) hit++; cnt++;
          }
          if (cnt < 12) continue;
          const frac = hit / cnt, mean = sum / cnt, sc = mean * frac;
          if (sc > best.s) best = { s: sc, frac, mean, th, p: [px, py], d: [vx, vy] };
        }
        rows.push(best);
      }
      // premier pic net : un vrai bord continu (pas une ligne de texte)
      for (let i = 1; i < rows.length - 1; i++) {
        const r = rows[i];
        if (r.s && r.frac > .6 && r.mean > 6 && r.s >= rows[i - 1].s && r.s >= rows[i + 1].s) return { p: r.p, d: r.d, found: true };
      }
      return { p: [mx + nx * 4, my + ny * 4], d: [ux, uy], found: false };
    };
    const lines = qc.map((a, i) => side(a, qc[(i + 1) % 4]));
    const found = lines.filter(l => l.found).length;
    const meetL = (L1, L2, guess) => {
      const den = L1.d[0] * L2.d[1] - L1.d[1] * L2.d[0]; if (Math.abs(den) < 1e-6) return guess;
      const tt = ((L2.p[0] - L1.p[0]) * L2.d[1] - (L2.p[1] - L1.p[1]) * L2.d[0]) / den;
      return [L1.p[0] + tt * L1.d[0], L1.p[1] + tt * L1.d[1]];
    };
    let q = qc.map((g0, i) => meetL(lines[(i + 3) % 4], lines[i], g0)).map(([x, y]) => [Math.min(w, Math.max(0, x)), Math.min(h, Math.max(0, y))]);
    q = order(q);
    const qa = area(q), angOk = anglesOk(q);
    const ok = angOk && qa / n > .1 && qa / n < .97 && qa >= area(qc) * .95 && (hq ? hq.score > .55 : found >= 3);
    return { q: q.map(([x, y]) => [x / k, y / k]), ok, found, content: qc.map(([x, y]) => [x / k, y / k]) };
  }

  /* Transformée de Hough : on fait « voter » chaque contour pour la droite qui le porte,
     on garde les droites les plus longues, et on cherche 4 d'entre elles qui forment
     un quadrilatère autour du centre de la photo, bien marqué sur ses 4 côtés. */
  function houghQuad(gx, gy, mag, w, h) {
    const NT = 180, diag = Math.ceil(Math.hypot(w, h)), NR = 2 * diag + 1, acc = new Float32Array(NT * NR);
    const cs = new Float32Array(NT), sn = new Float32Array(NT);
    for (let t = 0; t < NT; t++) { cs[t] = Math.cos(t * Math.PI / NT); sn[t] = Math.sin(t * Math.PI / NT); }
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
      const i = y * w + x; if (mag[i] < 16) continue;
      let a = Math.atan2(gy[i], gx[i]); if (a < 0) a += Math.PI;
      const t0 = Math.round(a / Math.PI * NT);
      for (let dt = -3; dt <= 3; dt++) { const t = (t0 + dt + NT) % NT; acc[t * NR + Math.round(x * cs[t] + y * sn[t]) + diag] += 1; }
    }
    const minV = Math.min(w, h) * .16, peaks = [];
    for (let t = 0; t < NT; t++) for (let r = 4; r < NR - 4; r++) {
      const v = acc[t * NR + r]; if (v < minV) continue;
      let isMax = true;
      for (let dt = -2; dt <= 2 && isMax; dt++) { const tt = (t + dt + NT) % NT; for (let dr = -4; dr <= 4; dr++) if (acc[tt * NR + r + dr] > v) { isMax = false; break; } }
      if (isMax) peaks.push({ t, r: r - diag, v });
    }
    peaks.sort((a, b) => b.v - a.v);
    const L = [];
    for (const p of peaks) {
      if (L.some(q => { const dt = Math.abs(p.t - q.t), wrap = dt > NT / 2; return (wrap ? NT - dt : dt) < 4 && Math.abs(p.r - (wrap ? -q.r : q.r)) < 8; })) continue;
      L.push({ ...p, c: cs[p.t], s: sn[p.t] }); if (L.length >= 36) break;
    }
    const cx = w / 2, cy = h / 2, md = Math.min(w, h);
    // paires de droites presque parallèles, de part et d'autre du centre
    const pairs = [];
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const A = L[i], B = L[j], dt0 = Math.abs(A.t - B.t), wrap = dt0 > NT / 2, dt = wrap ? NT - dt0 : dt0;
      if (dt > 30) continue;
      const da = A.c * cx + A.s * cy - A.r, db = (B.c * cx + B.s * cy - B.r) * (wrap ? -1 : 1);
      if (da * db >= 0 || Math.abs(da) < md * .12 || Math.abs(db) < md * .12) continue;
      pairs.push([A, B, (A.t + (wrap ? (B.t < A.t ? B.t + NT : B.t - NT) : B.t)) / 2]);
    }
    const meet = (A, B) => { const det = A.c * B.s - A.s * B.c; if (Math.abs(det) < 1e-6) return null; return [(A.r * B.s - A.s * B.r) / det, (A.c * B.r - A.r * B.c) / det]; };
    const support = (p, q) => {
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / len, ny = (q[0] - p[0]) / len; let hit = 0;
      for (let k = 0; k < 40; k++) {
        const t = .06 + .88 * k / 39, X = p[0] + (q[0] - p[0]) * t, Y = p[1] + (q[1] - p[1]) * t;
        for (let o = -1; o <= 1; o++) {
          const xi = Math.round(X + nx * o), yi = Math.round(Y + ny * o);
          if (xi < 1 || yi < 1 || xi >= w - 1 || yi >= h - 1) continue;
          const i = yi * w + xi; if (Math.abs(gx[i] * nx + gy[i] * ny) > 10) { hit++; break; }
        }
      }
      return hit / 40;
    };
    let best = null;
    for (let i = 0; i < pairs.length; i++) for (let j = i + 1; j < pairs.length; j++) {
      const [A, B, ta] = pairs[i], [C, D, tc] = pairs[j];
      let dd = Math.abs(((ta % NT) + NT) % NT - ((tc % NT) + NT) % NT); dd = Math.min(dd, NT - dd);
      if (dd < 45) continue;
      const pts = [meet(A, C), meet(C, B), meet(B, D), meet(D, A)];
      if (pts.some(p => !p || p[0] < -w * .08 || p[0] > w * 1.08 || p[1] < -h * .08 || p[1] > h * 1.08)) continue;
      const q = order(pts), fr = area(q) / (w * h);
      if (fr < .12 || fr > .97 || !anglesOk(q)) continue;
      const sup = q.map((p, k) => support(p, q[(k + 1) % 4]));
      if (Math.min(...sup) < .35) continue;
      const mean = sup.reduce((s, v) => s + v, 0) / 4, score = mean * (.75 + .25 * Math.sqrt(fr));
      if (!best || score > best.rank) best = { q, score: mean, rank: score };
    }
    return best;
  }

  function detect(src) {
    const r = detectByContent(src);
    if (r && r.ok) return r;
    const r2 = detectByPaper(src);
    if (r2.ok || !r) return r2;
    return r;
  }

  function detectByPaper(src) {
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

  /* ---- 4. Effet scan : fond blanc, ombres effacées, couleurs gardées ----
     a) Éclairage : sur une copie réduite, on « bouche » le texte (fermeture : max puis min
        des voisins) ; il reste la lumière qui tombe sur le papier, ombres nettes comprises
        (main, téléphone), sans les plaques des anciens gros carrés.
     b) La couleur de la lumière (jaune, bleue) est corrigée une fois pour toute la feuille,
        d'après le papier blanc s'il y en a : les tampons et logos gardent leur vraie couleur.
     c) Courbe douce : papier blanc, encre noire, mais les gris et traits fins restent.
     d) Fond coloré (carte d'identité, passeport, feuille de couleur) : ce n'est pas une ombre,
        on le laisse tel quel, à peine éclairci. */
  function runFilter(a, w, h, r, isMax) {
    const tmp = new Float32Array(a.length), out = new Float32Array(a.length);
    const pass = (src, dst, n, m, stride, step) => {
      const q = new Int32Array(n), val = new Float32Array(n);
      for (let j = 0; j < m; j++) {
        const base = j * stride; let hd = 0, tl = 0;
        for (let i = 0; i < n + r; i++) {
          if (i < n) { const v = src[base + i * step];
            while (tl > hd && (isMax ? val[tl - 1] <= v : val[tl - 1] >= v)) tl--;
            q[tl] = i; val[tl] = v; tl++; }
          const c = i - r; if (c < 0) continue;
          while (q[hd] < c - r) hd++;
          dst[base + c * step] = val[hd];
        }
      }
    };
    pass(a, tmp, w, h, w, 1);   // lignes
    pass(tmp, out, h, w, 1, w); // colonnes
    return out;
  }
  function enhance(flat, mode) {
    const W = flat.width, H = flat.height, out = canvasOf(W, H), x = out.getContext("2d");
    x.drawImage(flat, 0, 0);
    if (mode === "original") return out;
    const im = x.getImageData(0, 0, W, H), d = im.data, N = W * H;
    const L = new Float32Array(N);
    for (let i = 0; i < N; i++) L[i] = d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114;
    // a) éclairage, sur une copie ~4 fois plus petite
    const s = Math.max(1, Math.round(Math.max(W, H) / 600)), sw = Math.ceil(W / s), sh = Math.ceil(H / s);
    const small = new Float32Array(sw * sh);
    for (let y = 0; y < sh; y++) for (let xx = 0; xx < sw; xx++) {
      let m = 0; // le plus clair du petit carré : ignore déjà les traits fins
      for (let dy = 0; dy < s; dy++) { const yy = y * s + dy; if (yy >= H) break;
        for (let dx = 0; dx < s; dx++) { const xq = xx * s + dx; if (xq >= W) break; const v = L[yy * W + xq]; if (v > m) m = v; } }
      small[y * sw + xx] = m;
    }
    // Rayon large (≈ 1/12 de la feuille) : efface texte, bandeaux et photos d'identité, mais
    // une vraie ombre, plus grande, garde son bord net (la fermeture ne déplace pas les bords).
    const r = Math.max(4, Math.round(Math.max(sw, sh) / 12));
    let bg = runFilter(runFilter(small, sw, sh, r, true), sw, sh, r, false);
    bg = boxBlur(bg, sw, sh, 1);
    // niveau du papier bien éclairé (sert de référence et de garde-fou)
    const sorted = Float32Array.from(bg).sort(), paper = Math.max(60, sorted[Math.floor(sorted.length * .9)]);
    for (let i = 0; i < bg.length; i++) bg[i] = Math.max(bg[i], paper * .4); // une grande photo sombre n'est pas une ombre
    const bgAt = (bg, xx, y) => {
      const fx = Math.min(sw - 1, Math.max(0, (xx + .5) / s - .5)), fy = Math.min(sh - 1, Math.max(0, (y + .5) / s - .5));
      const x0 = fx | 0, y0 = fy | 0, x1 = Math.min(sw - 1, x0 + 1), y1 = Math.min(sh - 1, y0 + 1), ax = fx - x0, ay = fy - y0;
      return (bg[y0 * sw + x0] * (1 - ax) + bg[y0 * sw + x1] * ax) * (1 - ay) + (bg[y1 * sw + x0] * (1 - ax) + bg[y1 * sw + x1] * ax) * ay;
    };
    // netteté : léger « masque flou » sur la luminosité
    const Lb = boxBlur(L, W, H, Math.max(1, Math.round(Math.max(W, H) / 1400)));
    if (mode === "nb") {
      // courbe douce : au-dessus de 0,90 du papier → blanc ; noir à 0,08 ; un peu de densité à l'encre
      for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
        const p = y * W + xx, i = p * 4, n = Math.max(0, L[p] + (L[p] - Lb[p]) * .7) / bgAt(bg, xx, y);
        d[i] = d[i + 1] = d[i + 2] = 255 * Math.pow(Math.min(1, Math.max(0, (n - .08) / .82)), 1.25);
      }
      x.putImageData(im, 0, 0);
      return out;
    }
    // b) couleur de la lumière, d'après le papier blanc : clair, et teinté seulement comme une lampe
    //    (du jaune, le vert entre le rouge et le bleu) ou comme l'ombre du jour (bleu très léger)
    const blanc = (R, G, B) => { const M = Math.max(R, G, B), c = (M - Math.min(R, G, B)) / (M || 1);
      return c < .06 || (R >= G && G >= B && G - B >= .4 * (R - B) && c < .36) || (B >= G && G >= R && c < .11); };
    let cr = 0, cg = 0, cb = 0, cn = 0, vus = 0;
    for (let i = 0; i < N; i += 7) { const p = i * 4; if (L[i] < paper * .8) continue; vus++;
      if (blanc(d[p], d[p + 1], d[p + 2])) { cr += d[p]; cg += d[p + 1]; cb += d[p + 2]; cn++; } }
    const cl = (cr * .299 + cg * .587 + cb * .114) || 1, sur = cn > vus * .35; // assez de papier blanc pour en être sûr
    const kr = sur ? cr / cl : 1, kg = sur ? cg / cl : 1, kb = sur ? cb / cl : 1;
    // d) où le fond est-il du papier blanc (1) ou une vraie couleur (0) ?
    const nS = sw * sh, wt = new Float32Array(nS), fr = new Float32Array(nS), fg = new Float32Array(nS), fb = new Float32Array(nS);
    for (let y = 0; y < sh; y++) for (let xx = 0; xx < sw; xx++) { // couleur moyenne des pixels de fond de chaque petit carré
      const c = y * sw + xx; let a0 = 0, a1 = 0, a2 = 0, m = 0;
      for (let dy = 0; dy < s; dy++) { const yy = y * s + dy; if (yy >= H) break;
        for (let dx = 0; dx < s; dx++) { const xq = xx * s + dx; if (xq >= W) break; const p = yy * W + xq;
          if (L[p] > bg[c] * .85) { a0 += d[p * 4]; a1 += d[p * 4 + 1]; a2 += d[p * 4 + 2]; m++; } } }
      wt[c] = m; fr[c] = a0; fg[c] = a1; fb[c] = a2;
    }
    const rc = Math.max(2, r >> 1), bw = boxBlur(wt, sw, sh, rc), b0 = boxBlur(fr, sw, sh, rc), b1 = boxBlur(fg, sw, sh, rc), b2 = boxBlur(fb, sw, sh, rc);
    let pap = new Float32Array(nS), teints = 0;
    for (let c = 0; c < nS; c++) { const q = bw[c] || 1, R = b0[c] / q / kr, G = b1[c] / q / kg, B = b2[c] / q / kb, M = Math.max(R, G, B) || 1;
      const te = (M - Math.min(R, G, B)) / M, t = Math.min(1, Math.max(0, (te - .06) / .07)); if (te > .09) teints++; pap[c] = 1 - t * t * (3 - 2 * t); }
    // document surtout coloré : une seule règle pour toute la page, sinon le fond ferait des plaques
    pap = teints > nS * .35 ? new Float32Array(nS) : boxBlur(pap, sw, sh, 2);
    // fond coloré : le même éclaircissement partout, limité, et réglé sur la couleur la plus vive (pas de fond « brûlé »)
    const vif = []; for (let i = 0; i < N; i += 97) vif.push(Math.max(d[i * 4] / kr, d[i * 4 + 1] / kg, d[i * 4 + 2] / kb));
    vif.sort((m, n) => m - n);
    const doux = Math.min(.97 / Math.max(60, vif[Math.floor(vif.length * .95)]), 1.3 / 255);
    // e) éclairage égal d'un bord à l'autre, comme sous un scanner : pente générale de la lumière sur le fond
    //    (un plan ajusté sur les zones de fond, sans les photos ni les dessins), corrigée sans jamais dépasser +45 %
    const med = sorted[sorted.length >> 1], S = [0, 0, 0, 0, 0, 0, 0, 0, 0]; // n, x, y, xx, yy, xy, v, xv, yv
    for (let y = 0; y < sh; y++) for (let xx = 0; xx < sw; xx++) { const v = bg[y * sw + xx]; if (v < med * .65 || v > med * 1.4) continue;
      const a = xx / sw - .5, b = y / sh - .5; [1, a, b, a * a, b * b, a * b, v, a * v, b * v].forEach((q, j) => { S[j] += q; }); }
    const nn = S[0] || 1, mx = S[1] / nn, my = S[2] / nn, mv = S[6] / nn, vx = S[3] / nn - mx * mx, vy = S[4] / nn - my * my, vxy = S[5] / nn - mx * my,
      cx = S[7] / nn - mx * mv, cy = S[8] / nn - my * mv, det = vx * vy - vxy * vxy;
    const px = det > 1e-6 ? (cx * vy - cy * vxy) / det : 0, py = det > 1e-6 ? (cy * vx - cx * vxy) / det : 0;
    const plan = (a, b) => mv + px * (a - mx) + py * (b - my), clairMax = Math.max(plan(-.5, -.5), plan(.5, -.5), plan(-.5, .5), plan(.5, .5));
    const egal = (xx, y) => Math.min(1.45, Math.max(1, clairMax / Math.max(1, plan(xx / W - .5, y / H - .5))));
    // f) encre bien noire : le noir de la page est son 1 % le plus sombre (dans des limites raisonnables)
    const lum = (p, xx, y, w) => w / bgAt(bg, xx, y) + (1 - w) * doux * egal(xx, y), ech = [];
    for (let y = 0; y < H; y += 9) for (let xx = 0; xx < W; xx += 9) { const p = y * W + xx; ech.push(L[p] * lum(p, xx, y, bgAt(pap, xx, y))); }
    ech.sort((m, n) => m - n);
    const noir0 = Math.min(.2, Math.max(.04, ech[Math.floor(ech.length * .01)] || 0));
    for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
      const p = y * W + xx, i = p * 4, w = bgAt(pap, xx, y);
      const n = Math.max(0, L[p] + (L[p] - Lb[p]) * .5) * lum(p, xx, y, w);
      // même éclaircissement pour les trois couleurs : la teinte ne change pas
      const R = d[i] / kr, G = d[i + 1] / kg, B = d[i + 2] / kb, M = Math.max(R, G, B) || 1;
      // le noir renforcé ne vaut que pour l'encre : un tampon rouge ou bleu reste vif
      const vive = Math.min(1, Math.max(0, ((M - Math.min(R, G, B)) / M - .25) / .3)), noir = noir0 + (.02 - noir0) * vive;
      const encre = Math.pow(Math.min(1, Math.max(0, (n - noir) / (.93 - noir))), 1.12);
      // fond coloré : seuls les tons sombres descendent vers le noir, les couleurs moyennes et claires restent justes
      const nc = Math.min(1, n), fonce = Math.max(0, nc - noir * Math.max(0, 1 - nc / .5));
      const mL = 255 * (w * encre + (1 - w) * fonce);
      const f = mL / (R * .299 + G * .587 + B * .114 || 1);
      let e0 = (R * f - mL) * 1.05, e1 = (G * f - mL) * 1.05, e2 = (B * f - mL) * 1.05;
      const haut = Math.max(e0, e1, e2), k = mL + haut > 255 ? (255 - mL) / haut : 1; // jamais de couleur « brûlée »
      d[i] = mL + e0 * k; d[i + 1] = mL + e1 * k; d[i + 2] = mL + e2 * k;
    }
    x.putImageData(im, 0, 0);
    return out;
  }

  /* ---- 5. En PDF : une page, l'image du document en pleine page ---- */
  const jpegOf = (cv, q) => new Promise(ok => cv.toBlob(ok, "image/jpeg", q));
  async function toPdf(cv, quality) {
    const jpg = new Uint8Array(await (await jpegOf(cv, quality)).arrayBuffer());
    const W = cv.width, H = cv.height;
    return pdfDe(jpg, W, H);
  }
  // Assemble le PDF d'une page autour de la photo (toujours les mêmes octets pour la même photo)
  function pdfDe(jpg, W, H) {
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
  /* La photo contenue dans un de nos scans (PDF d'une page fait par toPdf) ; null si ce PDF vient d'ailleurs */
  async function photoDuScan(blob) {
    const octets = new Uint8Array(await blob.arrayBuffer());
    const debut = new TextDecoder("latin1").decode(octets.subarray(0, 2000));
    const m = /\/Filter \/DCTDecode \/Length (\d+) >>\nstream\n/.exec(debut);
    if (!m) return null;
    const a = m.index + m[0].length, z = a + Number(m[1]);
    return z <= octets.length && octets[a] === 0xff && octets[a + 1] === 0xd8 ? new Blob([octets.subarray(a, z)], { type: "image/jpeg" }) : null;
  }
  /* Est-ce exactement un de nos scans ? On le refait à partir de sa photo et on compare tout, octet par octet :
     un PDF piégé ne peut donc pas montrer un aperçu différent de son vrai contenu. */
  async function estNotreScan(blob, photo, W, H) {
    const refait = pdfDe(new Uint8Array(await photo.arrayBuffer()), W, H);
    if (refait.size !== blob.size) return false;
    const [a, b] = (await Promise.all([refait.arrayBuffer(), blob.arrayBuffer()])).map(x => new Uint8Array(x));
    return a.every((v, k) => v === b[k]);
  }
  function thumbOf(cv) { const k = 360 / cv.width, t = canvasOf(360, Math.round(cv.height * k)); t.getContext("2d").drawImage(cv, 0, 0, t.width, t.height); return jpegOf(t, .7); }

  /* Aperçu d'un PDF en image (première page) : beaucoup de téléphones n'affichent pas un PDF dans une page.
     Nos scans : la photo est déjà dedans. Autres PDF : dessinés sur l'appareil par PDF.js (chargé seulement
     à ce moment-là, le document n'est envoyé nulle part). Renvoie { image, thumb, pages } ou null. */
  const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/";
  let pdfjs = null;
  const chargerPdfjs = () => pdfjs || (pdfjs = import(PDFJS + "legacy/build/pdf.min.mjs").then(m => { m.GlobalWorkerOptions.workerSrc = PDFJS + "legacy/build/pdf.worker.min.mjs"; return m; })
    .catch(e => { pdfjs = null; throw e; }));
  const apercus = new WeakMap(); // un même fichier n'est préparé qu'une fois
  function apercuPdf(blob) {
    if (!apercus.has(blob)) apercus.set(blob, Promise.race([dessinerPdf(blob), new Promise(ok => setTimeout(ok, 15000, null))]).catch(e => { console.warn("aperçu PDF", e); return null; }));
    return apercus.get(blob);
  }
  async function dessinerPdf(blob) {
    const photo = await photoDuScan(blob);
    const img = photo && await loadImage(photo).catch(() => null);
    if (img && await estNotreScan(blob, photo, img.naturalWidth, img.naturalHeight)) {
      const cv = canvasOf(img.naturalWidth, img.naturalHeight);
      cv.getContext("2d").drawImage(img, 0, 0);
      return { image: photo, thumb: await thumbOf(cv), pages: 1, scan: true };
    }
    const lib = await chargerPdfjs();
    const tache = lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false,
      cMapUrl: PDFJS + "cmaps/", cMapPacked: true, standardFontDataUrl: PDFJS + "standard_fonts/" });
    try {
      const doc = await tache.promise, page = await doc.getPage(1), v = page.getViewport({ scale: 1 });
      const vue = page.getViewport({ scale: Math.min(3, 1200 / Math.max(v.width, v.height)) });
      const cv = canvasOf(Math.max(1, Math.round(vue.width)), Math.max(1, Math.round(vue.height))), x = cv.getContext("2d");
      x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height);
      await page.render({ canvasContext: x, viewport: vue }).promise;
      return { image: await jpegOf(cv, .88), thumb: await thumbOf(cv), pages: doc.numPages, scan: false };
    } finally { tache.destroy(); }
  }

  /* Redresse la feuille à partir de la photo d'origine (texte bien net). On ne dessine que le morceau de photo
     où se trouve la feuille, jamais plus de 12 millions de points : au-delà, l'iPhone peut rendre une image vide
     (ses photos récentes en font 24 ou 48). q : les 4 coins dans la copie de travail, k : son échelle. */
  function redresser(img, q, k) {
    const xs = q.map(p => p[0] / k), ys = q.map(p => p[1] / k), bord = 8;
    const x0 = Math.max(0, Math.floor(Math.min(...xs) - bord)), y0 = Math.max(0, Math.floor(Math.min(...ys) - bord));
    const w = Math.max(1, Math.min(img.naturalWidth, Math.ceil(Math.max(...xs) + bord)) - x0), h = Math.max(1, Math.min(img.naturalHeight, Math.ceil(Math.max(...ys) + bord)) - y0);
    const docLong = Math.max(dist(q[0], q[1]), dist(q[3], q[2]), dist(q[0], q[3]), dist(q[1], q[2])) / k; // en pixels d'origine
    const kh = Math.min(1, OUT * 1.1 / docLong, Math.sqrt(12e6 / (w * h)));
    const hi = canvasOf(Math.max(1, Math.round(w * kh)), Math.max(1, Math.round(h * kh))), hx = hi.getContext("2d");
    hx.imageSmoothingEnabled = true; hx.imageSmoothingQuality = "high"; hx.drawImage(img, x0, y0, w, h, 0, 0, hi.width, hi.height);
    const plat = warp(hi, q.map(([a, b]) => [(a / k - x0) * kh, (b / k - y0) * kh]));
    if (plat !== hi) hi.width = hi.height = 0; // rend la mémoire tout de suite (elle est comptée sur iPhone)
    return plat;
  }

  /* La photo entière, avant recadrage : gardée à côté du scan pour que l'équipe puisse refaire le cadrage.
     Allégée (3000 points au plus) et sans les informations cachées de l'appareil (lieu, date…). */
  async function photoEntiere(file) {
    const img = await loadImage(file), k = Math.min(1, 3000 / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = canvasOf(Math.round(img.naturalWidth * k), Math.round(img.naturalHeight * k)), x = cv.getContext("2d");
    x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, cv.width, cv.height);
    return jpegOf(cv, .88);
  }

  /* ---- 2. Écran : ajuster les coins, choisir le rendu, envoyer ---- */
  async function open(file, opts = {}) {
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
    let q = found.q, mode = opts.mode || "couleur", flat = null, auto = found.ok;
    const warpHi = () => redresser(img, q, k);

    return new Promise(async (resolve) => {
      // La photo prend exactement la place libre, même quand les barres de Safari apparaissent ou disparaissent
      const mesurer = () => { const st = ov.querySelector(".scan-stage"); if (st) ov.style.setProperty("--scan-h", Math.max(120, st.clientHeight - 16) + "px"); };
      const suivi = "ResizeObserver" in window ? new ResizeObserver(mesurer) : null;
      window.addEventListener("resize", mesurer);
      const close = (v) => { window.removeEventListener("resize", mesurer); suivi?.disconnect(); ov.remove(); document.body.classList.remove("no-scroll"); resolve(v); };

      function stepCorners() {
        ov.innerHTML = `<div class="scan-bar"><button type="button" class="btn btn-ghost btn-sm" data-x>${ico("x")} Annuler</button><strong>Ajustez les 4 coins</strong><span></span></div>
          <div class="scan-stage"><div class="scan-frame"><canvas></canvas><svg class="scan-quad" preserveAspectRatio="none"><polygon/></svg>
            ${[0, 1, 2, 3].map(i => `<span class="scan-dot" data-i="${i}" aria-hidden="true"></span>`).join("")}</div></div>
          <p class="scan-help">${auto ? "Faites glisser les ronds sur les coins de la feuille." : "Nous n'avons pas bien vu la feuille : placez les ronds sur ses 4 coins."}</p>
          <div class="scan-foot"><button type="button" class="btn btn-primary btn-lg" data-ok>${ico("scan-line")} Redresser</button></div>`;
        mesurer(); suivi?.disconnect(); suivi?.observe(ov.querySelector(".scan-stage"));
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
          later(() => { flat = warpHi(); cache = {}; }).then(stepResult);
        };
      }

      function stepResult() {
        const modes = [["couleur", "Couleur"], ["nb", "Noir et blanc"], ["original", "Photo"]];
        ov.innerHTML = `<div class="scan-bar"><button type="button" class="btn btn-ghost btn-sm" data-x>${ico("x")} Annuler</button><strong>Votre document</strong><span></span></div>
          <div class="scan-stage"><div class="scan-result"></div></div>
          <div class="scan-modes" role="radiogroup" aria-label="Rendu">${modes.map(([k, l]) => `<button type="button" role="radio" aria-checked="${k === mode}" data-mode="${k}">${l}</button>`).join("")}</div>
          <div class="scan-foot"><button type="button" class="btn btn-ghost" data-back>${ico("crop")} Ajuster le cadrage</button><button type="button" class="btn btn-primary btn-lg" data-send>${ico(opts.icon || "send")} ${opts.label || "Envoyer"}</button></div>`;
        mesurer(); suivi?.disconnect(); suivi?.observe(ov.querySelector(".scan-stage"));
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
          later(async () => ({ pdf: await toPdf(out, .9), thumb: await thumbOf(out), jpg: await jpegOf(out, .9), width: out.width, height: out.height })).then(close);
        };
      }
      let cache = {};
      // Feuille trouvée avec certitude : on cadre tout seul et on montre directement le résultat
      if (auto) { wait("Redressement de la feuille…"); await later(() => { flat = warpHi(); }); stepResult(); }
      else stepCorners();
    });
  }

  /* Cadrage automatique sans écran : seulement si la feuille est repérée avec
     certitude. Sinon { ok: false } et l'appelant propose de rectifier à la main
     avec open(). La photo d'origine n'est jamais modifiée. */
  async function autoCrop(file) {
    let img;
    try { img = await loadImage(file); } catch { return { ok: false }; }
    const k = Math.min(1, WORK / Math.max(img.naturalWidth, img.naturalHeight));
    const src = canvasOf(Math.round(img.naturalWidth * k), Math.round(img.naturalHeight * k));
    const found = await later(() => { src.getContext("2d").drawImage(img, 0, 0, src.width, src.height); return detect(src); });
    if (!found.ok) return { ok: false };
    const q = found.q;
    const out = await later(() => enhance(redresser(img, q, k), "couleur"));
    return { ok: true, jpg: await jpegOf(out, .9), thumb: await thumbOf(out), width: out.width, height: out.height };
  }

  return { open, apercuPdf, photoEntiere, photoDuScan, autoCrop, detect, warp, enhance, toPdf, DBG };
})();
