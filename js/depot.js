/* Dépôt en boutique : le client scanne l'affiche A4, donne son prénom et envoie
   photos ou PDF au conseiller, sans compte. Tout passe par la fonction « depot ».
   Chaque photo est cadrée automatiquement (feuille repérée, redressée) ; le client
   peut rectifier le cadrage photo par photo. La photo originale part toujours
   telle quelle, et les pages recadrées partent en plus dans un seul PDF. */
(() => {
  const MAX = 19, MAX_SIZE = 10 * 1024 * 1024;
  const OK = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf"];
  const $ = (s) => document.querySelector(s);
  const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
  const icons = () => window.lucide && lucide.createIcons();
  if (typeof window.ico === "undefined") window.ico = (name) => `<i data-lucide="${name}" aria-hidden="true"></i>`;
  new MutationObserver(() => { if (document.querySelector(".scan-overlay i[data-lucide]")) icons(); }).observe(document.body, { childList: true, subtree: true });
  // 19 : la fonction serveur accepte 20 fichiers, et le PDF des pages recadrées compte pour un.
  // { file, url, state, cropped } — file = original intact ;
  // state : "pdf" | "cadrage" (en cours) | "bien" (cadrée) | "verifier" (à rectifier)
  // cropped : { jpg, width, height, thumbUrl } page recadrée, ou null
  let files = [];
  let cropping = 0; // cadrages automatiques en cours

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const showErr = (id, msg) => { const e = $(id); e.textContent = msg || ""; e.hidden = !msg; };
  const isImg = (x) => x.file.type.startsWith("image/");

  const statusOf = (x) => x.state === "bien" ? `<span class="depot-status ok"><i data-lucide="circle-check"></i> Bien cadré</span>`
    : x.state === "cadrage" ? `<span class="depot-status"><i data-lucide="loader-circle"></i> Cadrage automatique…</span>`
    : x.state === "verifier" ? `<span class="depot-status warn"><i data-lucide="triangle-alert"></i> Cadrage à vérifier</span>` : "";

  function draw() {
    $("#dList").innerHTML = files.map((x, i) => `<li>
      ${x.file.type === "application/pdf" && !x.url ? `<span class="depot-thumb pdf"><i data-lucide="file-text"></i>PDF</span>`
        : `<img class="depot-thumb" src="${x.cropped?.thumbUrl || x.url}" alt="">`}
      <span class="depot-main"><span class="depot-name">${esc(x.file.name)}</span>${statusOf(x)}
      ${isImg(x) && x.state !== "cadrage" ? `<button type="button" class="btn btn-ghost btn-sm depot-rectify" data-rectify="${i}"><i data-lucide="crop"></i> ${x.state === "bien" ? "Rectifier le cadrage" : "Cadrer"}</button>` : ""}</span>
      <button type="button" class="btn btn-ghost btn-sm" data-rm="${i}" aria-label="Retirer ${esc(x.file.name)}"><i data-lucide="x"></i></button></li>`).join("");
    const n = files.length;
    const btn = $("#dSend");
    btn.disabled = cropping > 0;
    btn.querySelector("span").textContent = cropping > 0 ? "Cadrage automatique…"
      : n ? `Envoyer ${n} document${n > 1 ? "s" : ""}` : "Envoyer";
    $("#dList").querySelectorAll("[data-rm]").forEach((b) => b.onclick = () => {
      const [x] = files.splice(+b.dataset.rm, 1);
      if (x.url) URL.revokeObjectURL(x.url);
      if (x.cropped?.thumbUrl) URL.revokeObjectURL(x.cropped.thumbUrl);
      draw(); if (!files.length) more(false);
    });
    $("#dList").querySelectorAll("[data-rectify]").forEach((b) => b.onclick = () => rectify(files[+b.dataset.rectify]));
    icons();
  }

  // Rectification à la main : coins déplaçables au doigt, aperçu avant validation.
  async function rectify(x) {
    if (!x || typeof Scan === "undefined") { showErr("#errFiles", "Le cadrage n'est pas possible sur ce téléphone : envoyez la photo telle quelle, votre conseiller la recadrera."); return; }
    showErr("#errFiles");
    let r;
    try { r = await Scan.open(x.file, { label: "Valider le cadrage", icon: "check" }); }
    catch { showErr("#errFiles", `« ${x.file.name} » ne s'ouvre pas ici : elle partira telle quelle, votre conseiller la recadrera.`); return; }
    if (!r) return; // annulé : on garde le cadrage précédent
    if (x.cropped?.thumbUrl) URL.revokeObjectURL(x.cropped.thumbUrl);
    x.cropped = { jpg: r.jpg, width: r.width, height: r.height, thumbUrl: r.thumb ? URL.createObjectURL(r.thumb) : "" };
    x.state = "bien";
    draw();
  }

  // Cadrage automatique, une photo après l'autre pour ne pas saturer le téléphone.
  async function autoCropAll(list) {
    for (const x of list) {
      if (!files.includes(x)) { cropping = Math.max(0, cropping - 1); continue; }
      if (typeof Scan === "undefined") { x.state = "verifier"; cropping = Math.max(0, cropping - 1); draw(); continue; }
      try {
        const r = await Scan.autoCrop(x.file);
        if (r.ok) {
          x.cropped = { jpg: r.jpg, width: r.width, height: r.height, thumbUrl: r.thumb ? URL.createObjectURL(r.thumb) : "" };
          x.state = "bien";
        } else x.state = "verifier";
      } catch { x.state = "verifier"; }
      cropping = Math.max(0, cropping - 1);
      draw();
    }
    draw();
  }

  // Après chaque ajout : « Voulez-vous ajouter un autre document ? »
  function more(show) {
    const n = files.length, box = $("#dMore"), on = show && n > 0 && n < MAX;
    box.hidden = !on;
    document.querySelector(".depot-card > .depot-pick").hidden = on;
    if (on) {
      box.querySelector("strong").textContent = n > 1 ? `${n} documents ajoutés.` : "Document ajouté.";
      box.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }
  $("#dFini").onclick = () => { more(false); $("#dSend").scrollIntoView({ block: "center", behavior: "smooth" }); $("#dSend").focus({ preventScroll: true }); };

  async function add(list) {
    showErr("#errFiles");
    const avant = files.length, added = [];
    for (const raw of list) {
      if (files.length >= MAX) { showErr("#errFiles", `${MAX} documents au maximum : envoyez ceux-ci, puis recommencez.`); break; }
      const type = raw.type || (/\.pdf$/i.test(raw.name) ? "application/pdf" : /\.hei[cf]$/i.test(raw.name) ? "image/heic" : "");
      if (!OK.includes(type)) { showErr("#errFiles", `« ${raw.name} » n'est ni une photo ni un PDF.`); continue; }
      // Photo originale conservée telle quelle ; le cadrage automatique s'ajoute
      // à côté (page recadrée), il ne remplace jamais l'original.
      const f = type === raw.type ? raw : new File([raw], raw.name, { type });
      if (f.size > MAX_SIZE) { showErr("#errFiles", `« ${raw.name} » dépasse 10 Mo.`); continue; }
      const x = { file: f, url: f.type.startsWith("image/") ? URL.createObjectURL(f) : "",
        state: f.type.startsWith("image/") ? "cadrage" : "pdf", cropped: null };
      files.push(x); added.push(x);
      draw();
    }
    draw();
    more(files.length > avant);
    // PDF choisi : sa première page en petite image, pour vérifier avant d'envoyer
    if (typeof Scan !== "undefined") added.filter((x) => x.state === "pdf").forEach((x) => Scan.apercuPdf(x.file).then((ap) => { if (ap && files.includes(x)) { x.url = URL.createObjectURL(ap.thumb); draw(); } }));
    const imgs = added.filter(isImg);
    if (imgs.length) { cropping += imgs.length; draw(); autoCropAll(imgs); }
  }
  $("#dCam").onchange = (e) => { add([...e.target.files]); e.target.value = ""; };
  $("#dFiles").onchange = (e) => { add([...e.target.files]); e.target.value = ""; };
  $("#dFirst").oninput = () => showErr("#errFirst");

  /* PDF multi-pages des pages recadrées (une page par photo bien cadrée),
     construit dans le navigateur, sans bibliothèque. */
  async function croppedPdf(pages) {
    const enc = new TextEncoder(), parts = [], offs = [];
    let len = 0; const addB = (x) => { const b = typeof x === "string" ? enc.encode(x) : x; parts.push(b); len += b.length; };
    const NL = "\n", n = pages.length;
    // objets : 1 catalogue, 2 pages, puis par page : page, image, contenu
    const pageObj = (i) => 3 + i * 3, imgObj = (i) => 4 + i * 3, contObj = (i) => 5 + i * 3;
    const total = 2 + n * 3;
    addB("%PDF-1.4" + NL);
    const obj = (num, body) => { offs[num] = len; addB(num + " 0 obj" + NL); body(); addB(NL + "endobj" + NL); };
    obj(1, () => addB("<< /Type /Catalog /Pages 2 0 R >>"));
    obj(2, () => addB(`<< /Type /Pages /Kids [${pages.map((_, i) => pageObj(i) + " 0 R").join(" ")}] /Count ${n} >>`));
    for (let i = 0; i < n; i++) {
      const p = pages[i], jpg = new Uint8Array(await p.jpg.arrayBuffer());
      const pw = 595.28, ratio = p.height / p.width, ph = Math.abs(ratio - 1.4142) < .08 ? 841.89 : +(pw * ratio).toFixed(2);
      const content = `q ${pw} 0 0 ${ph} 0 0 cm /Im${i} Do Q`;
      obj(pageObj(i), () => addB(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im${i} ${imgObj(i)} 0 R >> >> /Contents ${contObj(i)} 0 R >>`));
      obj(imgObj(i), () => { addB(`<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>` + NL + "stream" + NL); addB(jpg); addB(NL + "endstream"); });
      obj(contObj(i), () => addB(`<< /Length ${content.length} >>` + NL + "stream" + NL + content + NL + "endstream"));
    }
    const xref = len;
    addB("xref" + NL + `0 ${total + 1}` + NL + "0000000000 65535 f " + NL
      + Array.from({ length: total }, (_, i) => String(offs[i + 1]).padStart(10, "0") + " 00000 n " + NL).join("")
      + "trailer" + NL + `<< /Size ${total + 1} /Root 1 0 R >>` + NL + "startxref" + NL + xref + NL + "%%EOF");
    return new Blob(parts, { type: "application/pdf" });
  }

  async function call(body) {
    const r = await fetch(SUPABASE_URL + "/functions/v1/depot", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY }, body: JSON.stringify(body),
    });
    let d = {}; try { d = await r.json(); } catch { /* réponse vide */ }
    if (!r.ok || d.erreur) throw new Error(d.erreur || "Envoi impossible pour le moment. Réessayez.");
    return d;
  }

  $("#depotForm").onsubmit = async (e) => {
    e.preventDefault();
    const first = $("#dFirst").value.trim(), last = $("#dLast").value.trim();
    if (!first) { showErr("#errFirst", "Indiquez votre prénom"); $("#dFirst").focus(); return; }
    if (!files.length) { showErr("#errFiles", "Ajoutez au moins un document : « Prendre en photo » ou « Mes fichiers »."); return; }
    if (cropping > 0) { showErr("#errFiles", "Cadrage automatique en cours, patientez quelques secondes…"); return; }
    more(false);
    const btn = $("#dSend"), label = btn.querySelector("span"); btn.disabled = true;
    try {
      label.textContent = "Envoi en cours…";
      // Originaux d'abord, puis le PDF des pages recadrées s'il y en a.
      const send = files.map((x) => x.file);
      const pages = files.filter((x) => x.cropped).map((x) => x.cropped);
      if (pages.length) {
        const pdf = await croppedPdf(pages);
        send.push(new File([pdf], "Documents recadrés.pdf", { type: "application/pdf" }));
      }
      const s = await call({ action: "start", first_name: first, last_name: last, files: send.map((f) => ({ name: f.name, mime: f.type, size: f.size })) });
      const names = {};
      let doneN = 0, next = 0;
      const worker = async () => {
        while (next < s.uploads.length) {
          const i = next++, u = s.uploads[i], f = send[i];
          const { error } = await sb.storage.from("depots").uploadToSignedUrl(u.path, u.token, f, { contentType: f.type });
          if (error) throw new Error("Un document n'a pas pu partir. Vérifiez votre connexion et réessayez.");
          names[u.path] = f.name;
          label.textContent = `Envoi ${++doneN} sur ${s.uploads.length}…`;
        }
      };
      await Promise.all(Array.from({ length: Math.min(4, s.uploads.length) }, worker));
      const d = await call({ action: "done", id: s.id, key: s.key, names });
      done(first, files.length);
    } catch (err) {
      showErr("#errFiles", err.message); btn.disabled = false; draw();
    }
  };

  function done(first, n) {
    files.forEach((x) => { if (x.url) URL.revokeObjectURL(x.url); if (x.cropped?.thumbUrl) URL.revokeObjectURL(x.cropped.thumbUrl); });
    files = [];
    $("#depot").innerHTML = `<div class="depot-card depot-ok">
      <span class="depot-ok-ico"><i data-lucide="circle-check"></i></span>
      <h1>Merci ${esc(first)}</h1>
      <p>Vos ${n > 1 ? n + " documents sont bien arrivés" : "document est bien arrivé"} chez votre conseiller.</p>
      <button type="button" class="btn btn-ghost" id="dAgain"><i data-lucide="plus"></i> Envoyer d'autres documents</button>
      <div class="depot-account">
        <h2>Suivre votre dossier depuis chez vous ?</h2>
        <p>Avec votre espace, vous retrouvez vos documents, vous discutez avec votre conseiller et vous recevez ses réponses.</p>
        <a class="btn btn-primary" href="../#/compte"><i data-lucide="mail"></i> Entrer dans mon espace</a>
        <p class="small muted">C'est facultatif : vos documents sont déjà envoyés.</p>
      </div></div>`;
    $("#dAgain").onclick = () => location.reload();
    icons();
  }
  icons();
})();
