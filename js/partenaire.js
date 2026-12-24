/* =========================================================
   Fiche d'un traducteur (équipe) : partenariat, discussion avec fichiers, tarifs, coordonnées.
   Et comparaison des tarifs entre traducteurs d'une même langue.
   Le traducteur répond depuis sa page (js/traducteur.js). Le client ne voit rien de tout cela.
   ========================================================= */
const Partenaire = (() => {
  const { euros, rpc, agir, fenetre, ERR } = Traduction.outils;
  const icones = () => window.lucide && lucide.createIcons();
  const EXT = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "application/msword": "doc", "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx", "application/vnd.oasis.opendocument.text": "odt" };
  const coffre = () => sb.storage.from("partenaires");
  const brouillons = new Map(); // message en cours, gardé si la fiche est refermée
  let ov = null, direct = null;
  const fermer = () => {
    if (!ov) return;
    ov.remove(); ov = null; document.body.classList.remove("no-scroll");
    if (direct) { sb.removeChannel(direct); direct = null; }
  };

  /* ---------- Fiche ---------- */
  // p : partenaire (ou rien) ; c : contact de l'annuaire (ou rien) ; relire() met la liste à jour et rend les partenaires
  async function ouvrir(p, c, relire) {
    fermer();
    const moi = ov = document.createElement("div"), nom = p?.nom || c.nom, langue = (p?.langue || c.domaine).toLowerCase();
    ov.className = "fiche-ov";
    ov.innerHTML = `<div class="fiche-fond" data-x></div>
      <aside class="fiche-pan" role="dialog" aria-modal="true" aria-labelledby="paT">
        <header class="fiche-pan-head"><span class="avatar lg" aria-hidden="true">${ico("languages")}</span>
          <div><h2 id="paT">${esc(nom)}</h2><span class="small muted">Traducteur assermenté · français – ${esc(langue)}</span></div>
          <button type="button" class="btn btn-ghost btn-sm" data-x aria-label="Fermer la fiche">${ico("x")}</button></header>
        <div class="fiche-pan-body"></div></aside>`;
    document.body.appendChild(ov); document.body.classList.add("no-scroll");
    ov.querySelectorAll("[data-x]").forEach(b => b.onclick = fermer);
    ov.addEventListener("keydown", (e) => { if (e.key === "Escape") fermer(); });
    const corps = ov.querySelector(".fiche-pan-body");
    const refaire = async () => { const ps = await relire(); if (ov !== moi) return; p = ps.find(x => p ? x.id === p.id : x.contact_id === c.id) || p; dessiner(); };

    function dessiner() {
      const ouverte = p && ["invité", "partenaire"].includes(p.statut);
      const tel = c?.tel ? c.tel.replace(/(\d{2})(?=\d)/g, "$1 ") : "", mail = p?.email || c?.email;
      corps.innerHTML = `<section class="fiche-sec"><h3>${ico("handshake")} Partenariat</h3>
          ${p ? "" : `<p class="small muted" style="margin:0 0 8px">Il reçoit un e-mail qui présente l'agence, explique le partenariat et lui donne accès à son espace. Pas besoin de l'appeler.</p>`}${Traduction.etat(p, c)}</section>
        <section class="fiche-sec"><h3>${ico("messages-square")} Discussion</h3><div data-disc></div></section>
        ${p?.statut === "partenaire" ? `<section class="fiche-sec"><h3>${ico("tag")} Prix habituels pour le client</h3>${tarifs(p)}</section>` : ""}
        <section class="fiche-sec" data-paie hidden></section>
        <section class="fiche-sec" data-trads hidden></section>
        <section class="fiche-sec"><h3>${ico("contact")} Coordonnées</h3><dl class="fiche-dl">
          ${tel ? `<dt>Téléphone</dt><dd><a href="tel:${esc(c.tel)}">${esc(tel)}</a></dd>` : ""}
          ${mail ? `<dt>E-mail</dt><dd><a href="mailto:${esc(mail)}">${esc(mail)}</a></dd>` : ""}
          ${c?.adresse || c?.ville ? `<dt>Adresse</dt><dd>${esc([c.adresse, c.ville].filter(Boolean).join(", "))}</dd>` : ""}
          ${c?.valable ? `<dt>Assermenté</dt><dd>jusqu'en ${esc(c.valable)}</dd>` : ""}</dl></section>`;
      Traduction.brancherFiches(corps, c ? [c] : [], refaire);
      const d = corps.querySelector("[data-disc]");
      if (p && (ouverte || p.statut === "arrêté")) { discussion(d, ouverte); traductions(); paiements(); suivre(d); }
      else d.innerHTML = `<p class="small muted" style="margin:0">Elle s'ouvre dès que l'invitation est partie. Vous pourrez lui écrire et lui envoyer des fichiers.</p>`;
      icones();
    }

    /* Discussion : la liste se met à jour seule, la zone d'écriture n'est jamais effacée */
    function discussion(d, ecrit) {
      d.innerHTML = `<ul class="trad-msgs part-msgs" data-liste aria-live="polite"><li class="small muted">Chargement…</li></ul>
        ${ecrit ? `<form class="trad-ecrire" novalidate><label class="sr-only" for="paM">Message au traducteur</label><textarea id="paM" rows="2" maxlength="2000" placeholder="Écrire au traducteur…">${esc(brouillons.get(p.id) || "")}</textarea>${ERR}
          <div class="btn-row"><button class="btn btn-primary btn-sm">${ico("send")} Envoyer</button><label class="btn btn-ghost btn-sm" for="paF">${ico("paperclip")} Joindre un fichier</label></div>
          <input type="file" id="paF" accept="${Chat.files.ACCEPT_FICHIER}" hidden></form>
          <p class="small muted" style="margin:8px 0 0">${p.statut === "invité" ? "Il verra vos messages quand il aura accepté l'invitation. " : ""}${Store.isGerant() ? "" : "Vous voyez vos messages et les réponses qui vous sont adressées ; votre gérant voit toute la discussion. "}Pour obtenir un devis sur le document d'un client, ouvrez son dossier et touchez « Faire traduire ».</p>` : ""}`;
      lister(d);
      const f = d.querySelector("form"); if (!f) return;
      const z = f.querySelector("textarea"), fi = f.querySelector("#paF"), dire = (t) => { const e = f.querySelector("[data-err]"); e.textContent = t; e.hidden = !t; };
      z.oninput = () => brouillons.set(p.id, z.value);
      const b = f.querySelector("button");
      f.onsubmit = async (e) => {
        e.preventDefault(); dire(""); if (b.disabled) return;
        if (!z.value.trim()) return z.focus();
        b.disabled = true;
        try { await rpc("discussion_partenaire_ecrire", { p_id: p.id, p_body: z.value }); z.value = ""; brouillons.delete(p.id); await lister(d); }
        catch (x) { dire(x.message); } finally { b.disabled = false; }
      };
      fi.onchange = async () => {
        const brut = fi.files[0]; fi.value = ""; dire(""); if (!brut) return;
        const blob = await Chat.files.prepFile(brut);
        if (!blob || !EXT[blob.type]) return dire("Choisissez un PDF, une image ou un document Word.");
        await envoyer(p, blob, brut.name, () => lister(d));
      };
    }
    async function lister(d) {
      const { data, error } = await sb.from("partenaire_messages").select("*").eq("partenaire_id", p.id).order("created_at", { ascending: false }).limit(200);
      const ul = d.querySelector("[data-liste]"); if (!ul) return;
      if (error) { if (!ul.querySelector("[data-m]")) ul.innerHTML = `<li class="small muted">Les messages n'ont pas pu être chargés. Fermez la fiche et réessayez.</li>`; return; }
      const ms = data.reverse(), noms = Object.fromEntries((await Chat.team()).map(t => [t.id, t.first_name]));
      const chemins = ms.filter(m => m.attachment).map(m => m.attachment.path), urls = {};
      if (chemins.length) (await coffre().createSignedUrls(chemins, 3600)).data?.forEach((r, i) => { urls[chemins[i]] = r.signedUrl; });
      if (!ul.isConnected) return;
      ul.innerHTML = ms.map(m => {
        const a = m.attachment, u = a && urls[a.path], mien = m.auteur === Store.s.user;
        return `<li class="${m.du_traducteur ? "" : "moi"}" data-m><span class="small muted">${m.du_traducteur ? esc(p.nom) : mien ? "Vous" : esc(noms[m.auteur] || "Équipe")} · ${esc(Retour.quand(m.created_at))}</span>
          ${m.body ? `<span dir="auto">${esc(m.body).replace(/\n/g, "<br>")}</span>` : ""}
          ${a ? `${u && /^image\//.test(a.mime) ? `<img class="part-img" src="${esc(u)}" alt="${esc(a.name)}" loading="lazy">` : ""}<span class="part-doc">${ico("file-text")} ${esc(a.name)}${a.apercu ? " (aperçu)" : ""}</span>` : ""}
          ${u || mien || Store.isGerant() ? `<span class="btn-row">${u ? `<a class="btn btn-ghost btn-sm" href="${esc(u)}" target="_blank" rel="noopener">${ico("eye")} Ouvrir</a>` : ""}${mien || Store.isGerant() ? `<button type="button" class="linklike small" data-eff="${esc(m.id)}">Effacer</button>` : ""}</span>` : ""}</li>`;
      }).join("") || `<li class="small muted">Aucun message pour l'instant.</li>`;
      ul.querySelectorAll("[data-eff]").forEach(b => b.onclick = agir(b, async () => {
        if (!confirm("Effacer ce message ? Le traducteur ne le verra plus.")) return;
        const ch = await rpc("discussion_partenaire_effacer", { p_message: b.dataset.eff });
        if (ch) await coffre().remove([ch]);
        await lister(d);
      }));
      icones(); ul.scrollTop = ul.scrollHeight;
    }
    function suivre(d) {
      if (direct) sb.removeChannel(direct);
      direct = sb.channel("partenaire-" + p.id).on("postgres_changes", { event: "INSERT", schema: "public", table: "partenaire_messages", filter: "partenaire_id=eq." + p.id }, () => lister(d)).subscribe();
    }
    /* Factures et paiements : montants et factures pour les gérants ; un conseiller voit seulement si c'est payé, pour ses dossiers */
    async function paiements() {
      const g = Store.isGerant(), rien = { data: [] };
      const [ts, fs, ds, eq] = await Promise.all([
        sb.from("traductions").select("id, chat_id, statut, lignes, faite_at, paye_at, paye_par").eq("partenaire_id", p.id).in("statut", ["faite", "terminée"]).order("faite_at", { ascending: false }).limit(200),
        g ? sb.rpc("traducteur_factures_lire") : rien, g ? sb.rpc("traductions_dues") : rien, Chat.team()]);
      const s = corps.querySelector("[data-paie]"); if (!s) return;
      const titre = `<h3>${ico("wallet")} Factures et paiements</h3>`;
      if (ts.error || fs.error || ds.error) { s.hidden = false; s.innerHTML = titre + `<p class="small muted" style="margin:0">Les paiements n'ont pas pu être chargés. Fermez la fiche et réessayez.</p>`; icones(); return; }
      if (!ts.data.length) return;
      const fac = Object.fromEntries(fs.data.map(f => [f.traduction_id, f])), du = Object.fromEntries((ds.data || []).map(x => [x.id, x.prix_cents])), noms = Object.fromEntries(eq.map(t => [t.id, t.first_name]));
      const jour = (d) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
      const montant = (t) => fac[t.id]?.contenu.ttc ?? du[t.id], somme = (l) => euros(l.reduce((n, t) => n + (montant(t) || 0), 0));
      const payes = ts.data.filter(t => t.paye_at), dus = ts.data.filter(t => !t.paye_at);
      const ligne = (t) => {
        const f = fac[t.id];
        return `<li><span class="paie-t"><strong>${f ? "Facture " + esc(f.numero) : "Demande n° " + esc(t.id.slice(0, 6).toUpperCase())}</strong>${g && montant(t) ? `<strong>${euros(montant(t))}</strong>` : ""}</span>
          <span class="small muted">${esc(FactureTrad.detail(t.lignes) || "Traduction")} · rendue le ${esc(jour(t.faite_at))}</span>
          <span class="pay-state ${t.paye_at ? "ok" : "warn"}">${ico(t.paye_at ? "circle-check" : "clock")} ${t.paye_at ? `Payée le ${esc(jour(t.paye_at))}${noms[t.paye_par] ? " par " + esc(noms[t.paye_par]) : ""}` : g ? (f ? "À payer" : "À payer, facture pas encore reçue") : "Pas encore payée"}</span>
          ${f || t.chat_id ? `<span class="btn-row">${f ? `<button type="button" class="btn btn-ghost btn-sm" data-pf="${esc(t.id)}">${ico("file-text")} Facture</button>${t.paye_at ? `<button type="button" class="btn btn-ghost btn-sm" data-pr="${esc(t.id)}">${ico("receipt-text")} Reçu de paiement</button>` : ""}` : ""}${t.chat_id ? `<a class="btn btn-ghost btn-sm" href="#/admin/chat/${esc(t.chat_id)}">${ico("folder-open")} Dossier</a>` : ""}</span>` : ""}</li>`;
      };
      s.hidden = false;
      s.innerHTML = `${titre}<dl class="paie-tot"><div><dt>À payer</dt><dd>${g ? somme(dus) : dus.length}</dd></div><div><dt>${g ? "Déjà payé" : "Payées"}</dt><dd>${g ? somme(payes) : payes.length}</dd></div></dl>
        ${g ? "" : `<p class="small muted" style="margin:0 0 8px">Pour vos dossiers. Le paiement est fait par un gérant.</p>`}
        ${dus.length ? `<ul class="paie">${dus.map(ligne).join("")}</ul>${g ? `<p class="small muted" style="margin:8px 0 0">Pour payer : « Traducteurs à payer », en haut de la page des traducteurs.</p>` : ""}` : ""}
        ${payes.length ? `<details class="paie-plus" ${dus.length ? "" : "open"}><summary>Déjà payées (${payes.length})</summary><ul class="paie">${payes.map(ligne).join("")}</ul></details>` : ""}`;
      s.querySelectorAll("[data-pf]").forEach(b => b.onclick = () => FactureTrad.ouvrir(fac[b.dataset.pf]));
      s.querySelectorAll("[data-pr]").forEach(b => b.onclick = () => FactureTrad.ouvrir(fac[b.dataset.pr], payes.find(t => t.id === b.dataset.pr).paye_at));
      icones();
    }
    async function traductions() {
      const { data } = await sb.from("traductions").select("id, chat_id, statut, documents, created_at").eq("partenaire_id", p.id).order("created_at", { ascending: false }).limit(20);
      const s = corps.querySelector("[data-trads]"); if (!s || !data?.length) return;
      s.hidden = false;
      s.innerHTML = `<h3>${ico("languages")} Traductions demandées</h3><ul class="dv-liste">${data.map(t => `<li><span>${t.chat_id ? `<a href="#/admin/chat/${esc(t.chat_id)}">${esc(t.documents.map(x => x.name).join(", ") || "Dossier")}</a>` : "Dossier supprimé"}</span><span class="small muted">${esc(t.statut)}</span></li>`).join("")}</ul>`;
      icones();
    }
    dessiner(); ov.querySelector(".fiche-pan-head [data-x]").focus();
  }
  // Prix pour le client ; les gérants voient aussi celui du traducteur
  const prix = (p, id) => `<strong>${euros(p.tarifs[id])}</strong>${p.tarifsTrad ? ` <span class="small muted">(traducteur : ${euros(p.tarifsTrad[id])})</span>` : ""}`;
  function tarifs(p) {
    const l = TARIFS_TRAD.filter(t => p.tarifs?.[t.id]);
    return l.length ? `<ul class="dv-liste">${l.map(t => `<li><span>${esc(t.label)} <span class="small muted">(${esc(t.unite)})</span></span><span>${prix(p, t.id)}</span></li>`).join("")}</ul>
      <p class="small muted" style="margin:8px 0 0">Prix à annoncer au client. ${p.delai_habituel ? "Délai habituel : " + esc(p.delai_habituel) + ". " : ""}Il confirme son tarif pour chaque document.</p>`
      : `<p class="small muted" style="margin:0">Il ne les a pas encore indiqués.</p>`;
  }

  /* ---------- Envoyer un fichier : entier, ou l'aperçu seulement ---------- */
  async function reduire(blob) {
    const img = new Image(), u = URL.createObjectURL(blob);
    try {
      await new Promise((ok, non) => { img.onload = ok; img.onerror = non; img.src = u; });
      const k = Math.min(1, 1100 / Math.max(img.naturalWidth, img.naturalHeight)), cv = document.createElement("canvas");
      cv.width = Math.max(1, Math.round(img.naturalWidth * k)); cv.height = Math.max(1, Math.round(img.naturalHeight * k));
      const x = cv.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(img, 0, 0, cv.width, cv.height);
      return await new Promise(r => cv.toBlob(r, "image/jpeg", .8));
    } finally { URL.revokeObjectURL(u); }
  }
  async function envoyer(p, blob, nom, apres) {
    if (blob.size > 10 * 1024 * 1024) return toast("Ce fichier est trop lourd : 10 Mo au maximum");
    const image = /^image\//.test(blob.type), pdf = blob.type === "application/pdf";
    const f = fenetre(`<form class="stack" novalidate><h3>Envoyer ce fichier</h3><p style="margin:0" class="trad-mail"><strong>${esc(nom)}</strong><br><span class="small muted">pour ${esc(p.nom)}</span></p>
      ${image || pdf ? `<div class="part-vue" data-vue><span class="small muted">Préparation de l'aperçu…</span></div>
      <fieldset class="trad-choix"><legend>Ce qu'il reçoit</legend><label class="check"><input type="radio" name="q" value="tout" checked> <span>Le fichier entier</span></label>
        <label class="check"><input type="radio" name="q" value="apercu" disabled> <span>${pdf ? "L'aperçu seulement : une image de la première page" : "L'aperçu seulement : une image réduite"}</span></label></fieldset>` : ""}
      <label class="check"><input type="checkbox" id="paOk"> <span>Ce n'est pas le papier d'un client, ou bien le client est d'accord pour le montrer</span></label>${ERR}
      <div class="btn-row"><button type="button" class="btn btn-ghost" data-x>Annuler</button><button class="btn btn-primary">${ico("send")} Envoyer</button></div></form>`);
    let vue = null;
    if (image || pdf) (async () => {
      try { const src = image ? blob : (await Scan.apercuPdf(blob))?.image; vue = src && await reduire(src); } catch { /* pas d'aperçu : le fichier entier reste possible */ }
      const v = f.$("[data-vue]"); if (!v?.isConnected) return;
      if (!vue) { v.innerHTML = `<span class="small muted">Aperçu impossible pour ce fichier.</span>`; return; }
      const u = URL.createObjectURL(vue); v.innerHTML = `<img src="${u}" alt="Aperçu du fichier choisi">`; f.$("[value=apercu]").disabled = false;
    })();
    f.$("form").onsubmit = async (e) => {
      e.preventDefault(); f.dire(""); const b = f.$("button.btn-primary"); if (b.disabled) return;
      if (!f.$("#paOk").checked) return f.dire("Cochez la case pour confirmer.");
      const apercu = f.$("[name=q]:checked")?.value === "apercu", x = apercu ? vue : blob;
      const path = `${p.id}/a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}.${EXT[x.type]}`;
      b.disabled = true; b.textContent = "Envoi en cours…";
      try {
        const { error } = await coffre().upload(path, x, { contentType: x.type, upsert: false });
        if (error) throw new Error("Le fichier n'est pas parti : vérifiez votre connexion, puis réessayez.");
        try { await rpc("discussion_partenaire_ecrire", { p_id: p.id, p_body: "", p_piece: { path, name: nom, apercu, accord: true } }); }
        catch (y) { await coffre().remove([path]); throw y; }
      } catch (y) { b.disabled = false; b.innerHTML = ico("send") + " Envoyer"; icones(); return f.dire(y.message); }
      f.fermer(); toast(apercu ? "Aperçu envoyé au traducteur" : "Fichier envoyé au traducteur"); await apres();
    };
  }

  /* ---------- Comparer les tarifs ---------- */
  const comparables = (ps) => ps.filter(p => p.statut === "partenaire" && Object.keys(p.tarifs || {}).length);
  function comparer(ps, voir) {
    const tous = comparables(ps), langues = [...new Set(tous.map(p => p.langue))].sort();
    const f = fenetre(`<div class="stack"><h3>Comparer les tarifs</h3>
      <div class="field"><label for="cpL">Langue</label><select id="cpL">${langues.map(l => `<option>${esc(l)}</option>`).join("")}</select></div><div data-cp aria-live="polite"></div>
      <p class="small muted">Prix à annoncer au client, tout compris. Le prix exact est confirmé pour chaque document.</p>
      <div class="btn-row"><button type="button" class="btn btn-ghost" data-x>Fermer</button></div></div>`);
    f.d.classList.add("cp-dialog");
    const voirLangue = () => {
      const qui = tous.filter(p => p.langue === f.$("#cpL").value), gagne = {};
      const lignes = TARIFS_TRAD.map(t => {
        const l = qui.filter(p => p.tarifs[t.id]).sort((a, z) => a.tarifs[t.id] - z.tarifs[t.id]); if (!l.length) return "";
        const min = l[0].tarifs[t.id], compare = l.length > 1 && l.at(-1).tarifs[t.id] > min;
        if (compare) l.forEach(p => { if (p.tarifs[t.id] === min) gagne[p.id] = (gagne[p.id] || 0) + 1; });
        return `<section class="cp-doc"><h4>${esc(t.label)} <span class="small muted">(${esc(t.unite)})</span></h4><ul>${l.map(p => `<li class="${compare && p.tarifs[t.id] === min ? "mieux" : ""}"><span>${esc(p.nom)}${p.test ? " (essai)" : ""}${compare && p.tarifs[t.id] === min ? ` <span class="small">${ico("check")} le moins cher</span>` : ""}</span><span>${prix(p, t.id)}</span></li>`).join("")}</ul></section>`;
      }).join("");
      f.$("[data-cp]").innerHTML = `<ul class="cp-qui">${qui.sort((a, z) => (gagne[z.id] || 0) - (gagne[a.id] || 0)).map(p => { const n = gagne[p.id] || 0; return `<li><button type="button" class="linklike" data-voir="${esc(p.id)}">${esc(p.nom)}${p.test ? " (essai)" : ""}</button><span class="small muted">${n ? `Le moins cher sur ${n} document${n > 1 ? "s" : ""}. ` : ""}${p.delai_habituel ? "Délai habituel : " + esc(p.delai_habituel) : "Délai non indiqué"}</span></li>`; }).join("")}</ul>
        ${qui.length < 2 ? `<p class="small muted">Un seul traducteur a donné ses tarifs dans cette langue.</p>` : ""}${lignes}`;
      f.d.querySelectorAll("[data-voir]").forEach(b => b.onclick = () => { f.fermer(); voir(b.dataset.voir); });
      icones();
    };
    f.$("#cpL").onchange = voirLangue; voirLangue();
  }
  return { ouvrir, comparer, comparables };
})();
