/* Dépôt en boutique : le client scanne l'affiche A4, donne son prénom et envoie
   photos ou PDF au conseiller, sans compte. Tout passe par la fonction « depot ». */
(() => {
  const MAX = 30, MAX_SIZE = 10 * 1024 * 1024;
  const OK = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf"];
  const $ = (s) => document.querySelector(s);
  const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
  const icons = () => window.lucide && lucide.createIcons();
  if (typeof window.ico === "undefined") window.ico = (name) => `<i data-lucide="${name}" aria-hidden="true"></i>`;
  new MutationObserver(() => { if (document.querySelector(".scan-overlay i[data-lucide]")) icons(); }).observe(document.body, { childList: true, subtree: true });
  let files = []; // { file, url } — fichiers originaux

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const showErr = (id, msg) => { const e = $(id); e.textContent = msg || ""; e.hidden = !msg; };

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
      // Photo originale, telle quelle : aucun recadrage, aucune compression ici.
      // Le conseiller recadrera ensuite depuis son espace, l'original reste conservé.
      const f = type === raw.type ? raw : new File([raw], raw.name, { type });
      if (f.size > MAX_SIZE) { showErr("#errFiles", `« ${raw.name} » dépasse 10 Mo.`); continue; }
      files.push({ file: f, url: f.type.startsWith("image/") ? URL.createObjectURL(f) : "" });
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
      let doneN = 0, next = 0;
      const worker = async () => {
        while (next < s.uploads.length) {
          const i = next++, u = s.uploads[i], f = files[i].file;
          const { error } = await sb.storage.from("depots").uploadToSignedUrl(u.path, u.token, f, { contentType: f.type });
          if (error) throw new Error("Un document n'a pas pu partir. Vérifiez votre connexion et réessayez.");
          names[u.path] = f.name;
          label.textContent = `Envoi ${++doneN} sur ${s.uploads.length}…`;
        }
      };
      await Promise.all(Array.from({ length: Math.min(4, s.uploads.length) }, worker));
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
        <p>Avec votre espace, vous retrouvez vos documents, vous discutez avec votre conseiller et vous recevez ses réponses.</p>
        <a class="btn btn-primary" href="../#/compte"><i data-lucide="mail"></i> Entrer dans mon espace</a>
        <p class="small muted">C'est facultatif : vos documents sont déjà envoyés.</p>
      </div></div>`;
    $("#dAgain").onclick = () => location.reload();
    icons();
  }
  icons();
})();
