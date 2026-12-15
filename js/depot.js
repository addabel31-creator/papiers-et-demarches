/* Dépôt en boutique : le client scanne l'affiche A4, donne son prénom et envoie
   photos ou PDF au conseiller, sans compte. Tout passe par la fonction « depot ». */
(() => {
  const MAX = 20, MAX_SIZE = 10 * 1024 * 1024;
  const OK = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf"];
  const $ = (s) => document.querySelector(s);
  const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
  const icons = () => window.lucide && lucide.createIcons();
  // Le scanner (scan.js) dessine ses boutons avec ico() : on le fournit ici, et on affiche ses icônes
  if (typeof window.ico === "undefined") window.ico = (name) => `<i data-lucide="${name}" aria-hidden="true"></i>`;
  new MutationObserver(() => { if (document.querySelector(".scan-overlay i[data-lucide]")) icons(); }).observe(document.body, { childList: true, subtree: true });
  let files = []; // { file, url }
  let nScan = 0;

  // Photo → scanner (cadrage automatique, scan couleur) → PDF. Annulé : null.
  // Si le téléphone ne sait pas ouvrir la photo (ex. HEIC), on l'envoie telle quelle.
  async function scanne(f) {
    if (typeof Scan === "undefined" || !/^image\/(jpeg|png|webp|heic|heif)$/.test(f.type)) return { file: await shrink(f) };
    try {
      const r = await Scan.open(f, { label: "Ajouter", icon: "check" });
      if (!r) return null;
      nScan++;
      return { file: new File([r.pdf], `Document ${nScan}.pdf`, { type: "application/pdf" }), url: URL.createObjectURL(r.thumb) };
    } catch { return { file: await shrink(f) }; }
  }

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const showErr = (id, msg) => { const e = $(id); e.textContent = msg || ""; e.hidden = !msg; };

  // Une photo trop lourde est réduite (2400 px, JPEG) : l'envoi est plus rapide et reste lisible
  async function shrink(f) {
    if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size < 1.5 * 1024 * 1024) return f;
    try {
      const img = await createImageBitmap(f);
      const k = Math.min(1, 2400 / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
      return blob && blob.size < f.size ? new File([blob], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : f;
    } catch { return f; }
  }

  function draw() {
    $("#dList").innerHTML = files.map((x, i) => `<li>
      ${x.file.type === "application/pdf" && !x.url ? `<span class="depot-thumb pdf"><i data-lucide="file-text"></i>PDF</span>` : `<img class="depot-thumb" src="${x.url}" alt="">`}
      <span class="depot-name">${esc(x.file.name)}</span>
      <button type="button" class="btn btn-ghost btn-sm" data-rm="${i}" aria-label="Retirer ${esc(x.file.name)}"><i data-lucide="x"></i></button></li>`).join("");
    const n = files.length;
    $("#dSend span").textContent = n ? `Envoyer ${n} document${n > 1 ? "s" : ""}` : "Envoyer";
    $("#dList").querySelectorAll("[data-rm]").forEach((b) => b.onclick = () => {
      const [x] = files.splice(+b.dataset.rm, 1); if (x.url) URL.revokeObjectURL(x.url); draw(); if (!files.length) more(false);
    });
    icons();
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
    const avant = files.length;
    for (const raw of list) {
      if (files.length >= MAX) { showErr("#errFiles", `${MAX} documents au maximum : envoyez ceux-ci, puis recommencez.`); break; }
      const type = raw.type || (/\.pdf$/i.test(raw.name) ? "application/pdf" : /\.hei[cf]$/i.test(raw.name) ? "image/heic" : "");
      if (!OK.includes(type)) { showErr("#errFiles", `« ${raw.name} » n'est ni une photo ni un PDF.`); continue; }
      const r = await scanne(type === raw.type ? raw : new File([raw], raw.name, { type }));
      if (!r) continue; // scanner annulé
      const f = r.file;
      if (f.size > MAX_SIZE) { showErr("#errFiles", `« ${raw.name} » dépasse 10 Mo.`); continue; }
      files.push({ file: f, url: r.url || (f.type.startsWith("image/") ? URL.createObjectURL(f) : "") });
      draw();
    }
    draw();
    more(files.length > avant);
  }
  $("#dCam").onchange = (e) => { add([...e.target.files]); e.target.value = ""; };
  $("#dFiles").onchange = (e) => { add([...e.target.files]); e.target.value = ""; };
  $("#dFirst").oninput = () => showErr("#errFirst");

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
    more(false);
    const btn = $("#dSend"), label = btn.querySelector("span"); btn.disabled = true;
    try {
      label.textContent = "Envoi en cours…";
      const s = await call({ action: "start", first_name: first, last_name: last, files: files.map((x) => ({ name: x.file.name, mime: x.file.type, size: x.file.size })) });
      const names = {};
      for (let i = 0; i < s.uploads.length; i++) {
        label.textContent = `Envoi ${i + 1} sur ${s.uploads.length}…`;
        const u = s.uploads[i], f = files[i].file;
        const { error } = await sb.storage.from("depots").uploadToSignedUrl(u.path, u.token, f, { contentType: f.type });
        if (error) throw new Error("Un document n'a pas pu partir. Vérifiez votre connexion et réessayez.");
        names[u.path] = f.name;
      }
      const d = await call({ action: "done", id: s.id, key: s.key, names });
      done(first, d.count);
    } catch (err) {
      showErr("#errFiles", err.message); btn.disabled = false; draw();
    }
  };

  function done(first, n) {
    files.forEach((x) => x.url && URL.revokeObjectURL(x.url)); files = [];
    $("#depot").innerHTML = `<div class="depot-card depot-ok">
      <span class="depot-ok-ico"><i data-lucide="circle-check"></i></span>
      <h1>Merci ${esc(first)}</h1>
      <p>Vos ${n > 1 ? n + " documents sont bien arrivés" : "document est bien arrivé"} chez votre conseiller.</p>
      <button type="button" class="btn btn-ghost" id="dAgain"><i data-lucide="plus"></i> Envoyer d'autres documents</button>
      <div class="depot-account">
        <h2>Suivre votre dossier depuis chez vous ?</h2>
        <p>Avec un compte gratuit, vous retrouvez vos documents, vous discutez avec votre conseiller et vous recevez ses réponses.</p>
        <a class="btn btn-primary" href="../#/compte/inscription"><i data-lucide="user-plus"></i> Créer mon compte</a>
        <p class="small muted">C'est facultatif : vos documents sont déjà envoyés.</p>
      </div></div>`;
    $("#dAgain").onclick = () => location.reload();
    icons();
  }
  icons();
})();
