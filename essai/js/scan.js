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
  const WORK = 2400;   // taille max de travail (côté long, en pixels)
  const OUT = 2200;    // taille max du document final

  const loadImage = (file) => new Promise((ok, ko) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error("Cette image ne peut pas être ouverte")); };
    img.src = url;
  });
  const canvasOf = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };

  /* ---- 1. Repérer la feuille ---- */
  function detect(src) {
    const k = 360 / Math.max(src.width, src.height);
    const w = Math.max(8, Math.round(src.width * k)), h = Math.max(8, Math.round(src.height * k));
    const c = canvasOf(w, h), x = c.getContext("2d", { willReadFrequently: true });
    x.drawImage(src, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, n = w * h;
    let g = new Float32Array(n);
    for (let i = 0; i < n; i++) g[i] = d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114;
    // léger flou pour ignorer le texte
    const b = new Float32Array(n);
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
      let s = 0, m = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const yy = y + dy, xq = xx + dx; if (yy < 0 || yy >= h || xq < 0 || xq >= w) continue; s += g[yy * w + xq]; m++;
      }
      b[y * w + xx] = s / m;
    }
    g = b;
    // seuil automatique (Otsu)
    const hist = new Array(256).fill(0); for (let i = 0; i < n; i++) hist[g[i] | 0]++;
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
    let sB = 0, wB = 0, best = 0, t = 128;
    for (let i = 0; i < 256; i++) {
      wB += hist[i]; if (!wB) continue; const wF = n - wB; if (!wF) break;
      sB += i * hist[i]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2;
      if (v > best) { best = v; t = i; }
    }
    // plus grande zone claire d'un seul tenant
    const lab = new Int32Array(n).fill(-1); let bestLab = -1, bestSize = 0;
    const stack = new Int32Array(n);
    for (let i = 0, id = 0; i < n; i++) {
      if (lab[i] !== -1 || g[i] <= t) continue;
      let top = 0, size = 0; stack[top++] = i; lab[i] = id;
      while (top) {
        const p = stack[--top]; size++;
        const px = p % w, py = (p / w) | 0;
        if (px > 0 && lab[p - 1] === -1 && g[p - 1] > t) { lab[p - 1] = id; stack[top++] = p - 1; }
        if (px < w - 1 && lab[p + 1] === -1 && g[p + 1] > t) { lab[p + 1] = id; stack[top++] = p + 1; }
        if (py > 0 && lab[p - w] === -1 && g[p - w] > t) { lab[p - w] = id; stack[top++] = p - w; }
        if (py < h - 1 && lab[p + w] === -1 && g[p + w] > t) { lab[p + w] = id; stack[top++] = p + w; }
      }
      if (size > bestSize) { bestSize = size; bestLab = id; }
      id++;
    }
    const inset = () => [[.06, .06], [.94, .06], [.94, .94], [.06, .94]].map(([a, bb]) => [a * src.width, bb * src.height]);
    if (bestLab < 0 || bestSize < n * .12 || bestSize > n * .97) return inset();
    // coins : les points extrêmes de la zone
    let tl = [0, 0, Infinity], br = [0, 0, -Infinity], tr = [0, 0, -Infinity], bl = [0, 0, Infinity];
    for (let i = 0; i < n; i++) {
      if (lab[i] !== bestLab) continue;
      const px = i % w, py = (i / w) | 0, s = px + py, df = px - py;
      if (s < tl[2]) tl = [px, py, s]; if (s > br[2]) br = [px, py, s];
      if (df > tr[2]) tr = [px, py, df]; if (df < bl[2]) bl = [px, py, df];
    }
    const pts = [tl, tr, br, bl].map(([px, py]) => [(px + .5) / k, (py + .5) / k]);
    // feuille trop petite ou déformée : on propose un cadre simple
    const area = Math.abs(pts.reduce((a, p, i) => { const q = pts[(i + 1) % 4]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    return area < src.width * src.height * .1 ? inset() : pts;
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

  /* ---- 2. Écran : ajuster les coins, choisir le rendu, envoyer ---- */
  async function open(file) {
    const img = await loadImage(file);
    const k = Math.min(1, WORK / Math.max(img.naturalWidth, img.naturalHeight));
    const src = canvasOf(Math.round(img.naturalWidth * k), Math.round(img.naturalHeight * k));
    src.getContext("2d").drawImage(img, 0, 0, src.width, src.height);
    let q = detect(src), mode = "nb", flat = null;

    return new Promise((resolve) => {
      const ov = document.createElement("div");
      ov.className = "scan-overlay"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Scanner le document");
      document.body.appendChild(ov); document.body.classList.add("no-scroll");
      const close = (v) => { ov.remove(); document.body.classList.remove("no-scroll"); resolve(v); };

      function stepCorners() {
        ov.innerHTML = `<div class="scan-bar"><button type="button" class="btn btn-ghost btn-sm" data-x>${ico("x")} Annuler</button><strong>Ajustez les 4 coins</strong><span></span></div>
          <div class="scan-stage"><div class="scan-frame"><canvas></canvas><svg class="scan-quad" preserveAspectRatio="none"><polygon/></svg>
            ${[0, 1, 2, 3].map(i => `<span class="scan-dot" data-i="${i}" aria-hidden="true"></span>`).join("")}</div></div>
          <p class="scan-help">Faites glisser les ronds sur les coins de la feuille.</p>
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
          e.currentTarget.disabled = true; e.currentTarget.innerHTML = "Un instant…";
          setTimeout(() => { flat = warp(src, q); stepResult(); }, 30);
        };
      }

      function stepResult() {
        const modes = [["nb", "Noir et blanc"], ["couleur", "Couleur"], ["original", "Photo"]];
        ov.innerHTML = `<div class="scan-bar"><button type="button" class="btn btn-ghost btn-sm" data-back>${ico("arrow-left")} Coins</button><strong>Votre document</strong><span></span></div>
          <div class="scan-stage"><div class="scan-result"></div></div>
          <div class="scan-modes" role="radiogroup" aria-label="Rendu">${modes.map(([k, l]) => `<button type="button" role="radio" aria-checked="${k === mode}" data-mode="${k}">${l}</button>`).join("")}</div>
          <div class="scan-foot"><button type="button" class="btn btn-primary btn-lg" data-send>${ico("send")} Envoyer</button></div>`;
        let out;
        const show = () => {
          out = enhance(flat, mode);
          const box = ov.querySelector(".scan-result"); box.innerHTML = ""; box.appendChild(out);
          ov.querySelectorAll("[data-mode]").forEach(b => b.setAttribute("aria-checked", b.dataset.mode === mode));
        };
        show();
        ov.querySelectorAll("[data-mode]").forEach(b => b.onclick = () => { mode = b.dataset.mode; show(); });
        ov.querySelector("[data-back]").onclick = stepCorners;
        ov.querySelector("[data-send]").onclick = (e) => {
          e.currentTarget.disabled = true;
          out.toBlob((blob) => close(blob), "image/jpeg", mode === "nb" ? .8 : .85);
        };
      }
      stepCorners();
    });
  }

  return { open, detect, warp, enhance };
})();
