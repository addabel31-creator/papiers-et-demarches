/* =========================================================
   Fiche client interne (équipe seulement, jamais le client).
   S'ouvre en cliquant sur les initiales d'un client (liste ou dossier).
   Infos du compte + numéros utiles (sécu, CAF, impôts) + naissance,
   adresse actuelle + commentaires de l'équipe.
   La base contrôle les droits (client_fiches, client_notes).
   ========================================================= */
const FicheClient = (() => {
  const CHAMPS = [
    ["nir", "N° de sécurité sociale", "15 chiffres, ex. 1 85 05 31 555 123 45", 30],
    ["caf", "N° allocataire CAF", "", 30],
    ["fiscal", "N° fiscal", "13 chiffres, en haut de l'avis d'impôt", 30],
    ["impots_ref", "Référence de l'avis d'impôt", "", 40],
  ];
  let ov = null;
  const fermer = () => { if (!ov) return; ov.remove(); ov = null; document.body.classList.remove("no-scroll"); document.removeEventListener("keydown", echap); };
  const echap = (e) => { if (e.key === "Escape") fermer(); };
  const quand = (iso) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const prenom = (uid) => { const u = Store.s.users.find(x => x.id === uid); return uid === Store.me()?.id ? "Vous" : (u?.first || u?.name || "Un conseiller"); };
  const adrTxt = (a) => [a?.street, a?.extra, [a?.zip, a?.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");

  async function open(cid) {
    if (!Store.isStaff() || !cid) return;
    fermer();
    const p = Store.s.users.find(u => u.id === cid) || {};
    const nom = p.name || [p.first, p.last].filter(Boolean).join(" ") || "Client";
    const ini = (nom.split(/\s+/).map(w => w[0] || "").join("").slice(0, 2) || "?").toUpperCase();
    const moi = ov = document.createElement("div"); // ce panneau-ci (un autre peut l'avoir remplacé entre-temps)
    ov.className = "fiche-ov";
    ov.innerHTML = `<div class="fiche-fond" data-x></div>
      <aside class="fiche-pan" role="dialog" aria-modal="true" aria-labelledby="ficheT">
        <header class="fiche-pan-head"><span class="avatar lg" aria-hidden="true">${esc(ini)}</span>
          <div><h2 id="ficheT">${esc(nom)}</h2><span class="small muted">Fiche client · interne à l'équipe</span></div>
          <button type="button" class="btn btn-ghost btn-sm" data-x aria-label="Fermer la fiche">${ico("x")}</button></header>
        <div class="fiche-pan-body"><p class="muted">Chargement…</p></div></aside>`;
    document.body.appendChild(ov); document.body.classList.add("no-scroll");
    ov.querySelectorAll("[data-x]").forEach(b => b.onclick = fermer);
    document.addEventListener("keydown", echap);
    ov.querySelector(".fiche-pan-head [data-x]").focus();

    const [rf, rn, rd] = await Promise.all([
      sb.from("client_fiches").select("*").eq("client", cid).maybeSingle(),
      sb.from("client_notes").select("*").eq("client", cid).order("created_at", { ascending: false }),
      sb.from("chats").select("id,topic,status,created_at").eq("client", cid).order("created_at", { ascending: false }),
    ]);
    if (ov !== moi) return;
    const body = moi.querySelector(".fiche-pan-body");
    // Lecture ratée : on n'affiche pas un formulaire vide qui écraserait la vraie fiche
    if (rf.error || rn.error) { body.innerHTML = `<p class="notice">${ico("triangle-alert")}<span>La fiche n'a pas pu être chargée. Fermez-la et réessayez.</span></p>`; return; }
    const f = rf.data, notes = rn.data, dem = rd.data, fi = f || {};
    const v = (k) => esc(fi[k] ?? "");
    body.innerHTML = `
      <p class="notice fiche-interne">${ico("lock")}<span>Interne : le client ne voit jamais cette fiche. N'y notez que ce qui sert à ses démarches.</span></p>
      <section class="fiche-sec"><h3>${ico("user-round")} Son compte</h3>
        <dl class="fiche-dl">
          <dt>E-mail</dt><dd>${p.email ? `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : "—"}</dd>
          <dt>Téléphone</dt><dd>${p.phone ? `<a href="tel:${esc(p.phone)}">${esc(p.phone)}</a>` : "—"}</dd>
          <dt>Langue</dt><dd>${esc(p.lang || "Français")}</dd>
          <dt>Demandes</dt><dd>${(dem || []).length ? (dem || []).map(d => `<a href="#/admin/chat/${esc(d.id)}" data-x-go>${esc(d.topic)}</a>`).join(", ") : "—"}</dd>
        </dl></section>
      <form class="fiche-sec stack" id="ficheF" novalidate><h3>${ico("id-card")} Informations administratives</h3>
        <div class="fiche-grid">
          ${CHAMPS.map(([k, l, h, max]) => `<div class="field"><label for="ff_${k}">${l}</label><input id="ff_${k}" data-k="${k}" value="${v(k)}" maxlength="${max}" autocomplete="off" spellcheck="false" inputmode="${k === "impots_ref" ? "text" : "numeric"}">${h ? `<span class="small muted">${esc(h)}</span>` : ""}</div>`).join("")}
          <div class="field"><label for="ff_birth_date">Date de naissance</label><input id="ff_birth_date" data-k="birth_date" type="date" value="${esc(fi.birth_date || p.birth || "")}"></div>
          <div class="field"><label for="ff_birth_city">Ville de naissance</label><input id="ff_birth_city" data-k="birth_city" value="${v("birth_city")}" maxlength="100" autocomplete="off"></div>
          <div class="field"><label for="ff_birth_country">Pays de naissance</label><input id="ff_birth_country" data-k="birth_country" value="${v("birth_country")}" maxlength="100" autocomplete="off"></div>
          <div class="field fiche-wide"><label for="ff_address">Adresse actuelle</label><textarea id="ff_address" data-k="address" rows="2" maxlength="300">${esc(fi.address ?? adrTxt(p.address))}</textarea></div>
        </div>
        <div class="btn-row"><button class="btn btn-primary">${ico("save")} Enregistrer la fiche</button>
          <span class="small muted" id="ficheMaj">${fi.updated_at ? `Modifiée par ${esc(prenom(fi.updated_by))}, le ${esc(quand(fi.updated_at))}` : "Pas encore remplie."}</span></div>
      </form>
      <section class="fiche-sec"><h3>${ico("alarm-clock")} Documents à renouveler</h3><p class="small muted" style="margin:0 0 10px">Le client voit ces rappels sur son compte.</p><div data-rn-fiche></div></section>
      <section class="fiche-sec stack"><h3>${ico("message-square-text")} Commentaires de l'équipe</h3>
        <form id="ficheN" class="fiche-note-add"><label for="fnBody" class="sr-only">Nouveau commentaire</label>
          <textarea id="fnBody" rows="2" maxlength="4000" placeholder="Ex. : rendez-vous CAF le 12, attend son avis d'imposition"></textarea>
          <button class="btn btn-primary btn-sm">${ico("plus")} Ajouter</button></form>
        <ul class="fiche-notes">${(notes || []).map(n => `<li><div class="small muted"><strong>${esc(prenom(n.author))}</strong> · ${esc(quand(n.created_at))}</div>
          <p>${esc(n.body)}</p>${n.author === Store.me()?.id || Store.isGerant() ? `<button type="button" class="btn btn-ghost btn-sm" data-del-note="${esc(n.id)}">${ico("trash-2")} Effacer</button>` : ""}</li>`).join("") || `<li class="muted small">Aucun commentaire.</li>`}</ul>
      </section>`;
    Renouv.fiche(body.querySelector("[data-rn-fiche]"), cid);
    body.querySelectorAll("[data-x-go]").forEach(a => a.addEventListener("click", fermer));
    if (typeof Adresse !== "undefined") Adresse.brancher(body.querySelector("#ff_address"), (a) => { body.querySelector("#ff_address").value = a.libelle; });
    body.querySelector("#ficheF").onsubmit = async (e) => {
      e.preventDefault();
      // On n'envoie que ce qui a changé, et on vérifie qu'un collègue n'a pas modifié la fiche entre-temps
      const row = {};
      body.querySelectorAll("#ficheF [data-k]").forEach(i => { const nv = i.value.trim() || null; if (nv !== (fi[i.dataset.k] ?? null)) row[i.dataset.k] = nv; });
      if (!Object.keys(row).length) { toast("Rien à enregistrer"); return; }
      if (row.nir && !/^[12378][0-9]{2}[0-1][0-9](2A|2B|[0-9]{2})[0-9]{6}([0-9]{2})?$/i.test(row.nir.replace(/\s/g, ""))) {
        if (!confirm("Le n° de sécurité sociale ne ressemble pas au format habituel (13 ou 15 caractères). L'enregistrer quand même ?")) return;
      }
      const b = e.submitter || body.querySelector("#ficheF button"); b.disabled = true;
      let res;
      if (!f) res = await sb.from("client_fiches").insert({ client: cid, ...row }).select("updated_at").maybeSingle();
      else res = await sb.from("client_fiches").update(row).eq("client", cid).eq("updated_at", f.updated_at).select("updated_at").maybeSingle();
      b.disabled = false;
      if (res.error?.code === "23505" || (!res.error && !res.data)) {
        toast("Un collègue vient de modifier cette fiche : elle est rechargée, refaites votre modification."); open(cid); return;
      }
      if (res.error) { toast("Enregistrement impossible : " + res.error.message); return; }
      toast("Fiche enregistrée"); open(cid);
    };
    body.querySelector("#ficheN").onsubmit = async (e) => {
      e.preventDefault();
      const t = body.querySelector("#fnBody").value.trim(); if (!t) return;
      const { error } = await sb.from("client_notes").insert({ client: cid, body: t });
      if (error) { toast("Ajout impossible : " + error.message); return; }
      toast("Commentaire ajouté"); open(cid);
    };
    body.querySelectorAll("[data-del-note]").forEach(b => b.onclick = async () => {
      if (!confirm("Effacer ce commentaire ?")) return;
      const { data, error } = await sb.from("client_notes").delete().eq("id", b.dataset.delNote).select("id");
      if (error || !data?.length) { toast("Effacement refusé"); return; }
      toast("Commentaire effacé"); open(cid);
    });
  }

  // Un clic sur les initiales d'un client (liste ou dossier) ouvre sa fiche
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-fiche]"); if (!t) return;
    e.preventDefault(); e.stopPropagation(); open(t.dataset.fiche);
  }, true);

  return { open, fermer };
})();
