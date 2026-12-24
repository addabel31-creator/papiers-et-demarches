/* Espace des traducteurs partenaires : invitation, connexion, demandes, dépôt.
   Aucune lecture directe de la base : tout passe par la fonction « traducteur »,
   qui ne rend que les demandes de la personne connectée (jamais le prix du client). */
(() => {
  const box = document.querySelector("#tr"), MAX = 10 * 1024 * 1024;
  const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { storageKey: "pd-auth-traducteur" } });
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ico = (n) => `<i data-lucide="${n}" aria-hidden="true"></i>`;
  const euros = (c) => (c / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  const quand = (iso) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const $ = (s, r = box) => r.querySelector(s), $$ = (s, r = box) => [...r.querySelectorAll(s)];
  const mettre = (html) => { box.innerHTML = html; if (window.lucide) lucide.createIcons(); };
  const ERR = `<p class="dv-msg err" role="alert" data-err hidden></p>`;
  const dire = (r, t) => { const e = $("[data-err]", r); if (!e) return; e.textContent = t; e.hidden = !t; if (t) e.scrollIntoView({ block: "nearest" }); };

  async function appel(action, plus = {}) {
    let r;
    try { r = await sb.functions.invoke("traducteur", { body: { action, ...plus } }); }
    catch { throw new Error("Connexion impossible : vérifiez votre réseau, puis réessayez."); }
    if (r.error) {
      const ctx = r.error.context, j = await ctx?.json?.().catch(() => null);
      throw Object.assign(new Error(j?.erreur || "Connexion impossible : vérifiez votre réseau, puis réessayez."), { code: ctx?.status });
    }
    return r.data;
  }
  // Un formulaire = un seul envoi à la fois, l'erreur s'écrit juste à côté
  const envoi = (r, f) => async (e) => {
    e?.preventDefault?.();
    const bs = $$("button", r); if (bs.some(b => b.disabled)) return;
    dire(r, ""); bs.forEach(b => b.disabled = true);
    try { await f(); } catch (x) { dire(r, x.message); } finally { bs.forEach(b => b.disabled = false); }
  };
  const motDePasse = (nouveau) => `<div class="field"><label for="mot">${nouveau ? "Choisissez un mot de passe" : "Mot de passe"}</label><input id="mot" type="password" autocomplete="${nouveau ? "new-password" : "current-password"}" maxlength="72" ${nouveau ? `aria-describedby="motA"` : ""}>${nouveau ? `<p class="small muted" id="motA" style="margin:4px 0 0">10 caractères au moins.</p>` : ""}</div>
    <label class="check small"><input type="checkbox" data-voir> <span>Afficher le mot de passe</span></label>`;
  const voir = (r) => { $("[data-voir]", r).onchange = (e) => { $("#mot", r).type = e.target.checked ? "text" : "password"; }; };

  /* ---------- Lien reçu par e-mail ---------- */
  const CONDITIONS = [
    "Vous êtes traducteur ou traductrice assermenté(e), inscrit(e) sur la liste d'une cour d'appel, et vous nous prévenez si cela change.",
    "Vous fixez librement votre prix et votre délai pour chaque demande. Vous pouvez refuser une demande.",
    "Vous commencez seulement quand la demande affiche « Payée : vous pouvez commencer ».",
    "L'agence vous paie par virement, sur votre facture, une fois la traduction rendue. Elle facture au client votre prix, augmenté de sa commission.",
    "Les documents sont confidentiels. Vous les utilisez seulement pour cette traduction, vous ne les transmettez à personne et vous supprimez vos copies une fois le travail terminé, sauf obligation légale.",
    "Vous échangez avec l'agence, pas directement avec le client. L'original tamponné, s'il est demandé, est envoyé à l'agence.",
    "Chacun peut arrêter le partenariat à tout moment. Les traductions déjà payées par le client sont terminées et réglées.",
  ];
  async function lien(jeton) {
    let p;
    try { p = await appel("invitation", { jeton }); }
    catch (e) {
      mettre(`<div class="depot-card stack"><h1>${e.code === 410 ? "Lien expiré" : "Connexion impossible"}</h1><p>${esc(e.message)}</p><button type="button" class="btn btn-ghost">${e.code === 410 ? "J'ai déjà un compte" : "Réessayer"}</button></div>`);
      $("button").onclick = () => { if (e.code === 410) { history.replaceState(null, "", location.pathname); connexion(); } else lien(jeton); };
      return;
    }
    mettre(`<form class="depot-card stack" novalidate><h1>${p.nouveau ? "Devenir partenaire" : "Nouveau mot de passe"}</h1>
      <p>Bonjour <strong>${esc(p.nom)}</strong>.${p.nouveau ? ` L'agence Papiers &amp; Démarches vous propose de traduire des documents pour ses clients (français – ${esc(p.langue.toLowerCase())}).` : ""}</p>
      ${p.nouveau ? `<h2>Les conditions</h2><ul class="tr-cond">${CONDITIONS.map(c => `<li>${esc(c)}</li>`).join("")}</ul>
      <label class="check"><input type="checkbox" id="ok"> <span>J'ai lu ces conditions et je les accepte</span></label>` : ""}
      <p>Votre identifiant : <strong>${esc(p.email)}</strong></p>${motDePasse(true)}${ERR}
      <button class="btn btn-primary depot-send">${ico("check")} ${p.nouveau ? "Accepter et créer mon espace" : "Enregistrer"}</button></form>`);
    const f = $("form"); voir(f);
    f.onsubmit = envoi(f, async () => {
      const mot = $("#mot").value;
      if (p.nouveau && !$("#ok").checked) throw new Error("Cochez la case pour accepter les conditions.");
      if (mot.length < 10) throw new Error("Le mot de passe doit faire au moins 10 caractères.");
      const r = await appel("accepter", { jeton, mot, conditions: !!$("#ok")?.checked });
      history.replaceState(null, "", location.pathname);
      const { error } = await sb.auth.signInWithPassword({ email: r.email, password: mot });
      if (error) return connexion("Votre espace est prêt : connectez-vous.");
      await espace();
    });
  }

  /* ---------- Connexion ---------- */
  function connexion(info = "") {
    mettre(`<form class="depot-card stack" novalidate><h1>Espace traducteur</h1>${info ? `<p class="dv-msg ok" role="status">${esc(info)}</p>` : ""}
      <div class="field"><label for="mail">E-mail</label><input id="mail" type="email" inputmode="email" autocapitalize="none" autocomplete="username"></div>${motDePasse(false)}${ERR}
      <button class="btn btn-primary depot-send">${ico("log-in")} Se connecter</button>
      <button type="button" class="btn btn-ghost depot-send" data-oubli>Mot de passe oublié</button></form>`);
    const f = $("form"); voir(f);
    const mail = () => { const m = $("#mail").value.trim(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) throw new Error("Écrivez votre adresse e-mail."); return m; };
    f.onsubmit = envoi(f, async () => {
      const { error } = await sb.auth.signInWithPassword({ email: mail(), password: $("#mot").value });
      if (error) throw new Error(/invalid/i.test(error.message) ? "E-mail ou mot de passe incorrect." : "Connexion impossible : réessayez dans un instant.");
      await espace();
    });
    $("[data-oubli]").onclick = envoi(f, async () => { await appel("oubli", { email: mail() }); connexion("Si cette adresse est celle d'un partenaire, un e-mail vient de partir. Pensez à regarder les indésirables."); });
  }

  /* ---------- Les demandes ---------- */
  const ETATS = {
    "à chiffrer": ["warn", "tag", "Prix à donner"], "chiffrée": ["warn", "hourglass", "Prix envoyé, en attente du client"],
    "commandée": ["ok", "circle-check", "Payée : vous pouvez commencer"], "en cours": ["ok", "pen-line", "En cours"],
    "faite": ["ok", "file-check", "Déposée, relue par l'agence"], "terminée": ["ok", "circle-check", "Terminée"],
    "annulée": ["muted", "circle-x", "Annulée"], "refusée": ["muted", "circle-x", "Vous avez refusé"],
  };
  const ouverts = new Set();
  function fiche(t) {
    const [cls, icone, texte] = ETATS[t.statut] || ["muted", "info", t.statut], id = esc(t.id);
    const travail = ["commandée", "en cours"].includes(t.statut), ferme = ["annulée", "refusée"].includes(t.statut);
    return `<article class="card tr-dem" id="d-${id}" data-id="${id}">
      <div><h3>Demande n° ${esc(t.numero)}</h3><span class="small muted">Français – ${esc(t.langue.toLowerCase())} · reçue le ${esc(quand(t.created_at))} · suivie par ${esc(t.contact)}</span></div>
      <span class="pay-state ${cls}">${ico(icone)} ${esc(texte)}</span>
      ${t.precisions ? `<p style="margin:0"><strong>Précisions :</strong> ${esc(t.precisions)}</p>` : ""}
      ${t.prix_cents ? `<p style="margin:0">Votre prix : <strong>${euros(t.prix_cents)}</strong> · délai : ${esc(t.delai)}${t.paye_at ? ` · <strong>réglé le ${esc(quand(t.paye_at))}</strong>` : ""}</p>` : ""}
      ${t.documents.length ? `<ul class="tr-docs">${t.documents.map((d, n) => `<li><span>${ico("file-text")} ${esc(d.name)}${d.pages ? ` <span class="small muted">(${esc(d.pages)} page${d.pages > 1 ? "s" : ""})</span>` : ""}</span><span class="btn-row"><button type="button" class="btn btn-ghost btn-sm" data-doc="${n}">${ico("eye")} Voir</button>${travail || t.statut === "faite" ? `<button type="button" class="btn btn-ghost btn-sm" data-tel="${n}">${ico("download")} Télécharger</button>` : ""}</span></li>`).join("")}</ul>` : ""}
      ${t.statut === "à chiffrer" ? `<form class="tr-form" data-prix novalidate><div class="field"><label for="p-${id}">Votre prix en euros, taxes comprises</label><input id="p-${id}" inputmode="decimal" autocomplete="off" placeholder="Ex. : 40"></div>
        <div class="field"><label for="l-${id}">Votre délai après le paiement</label><input id="l-${id}" maxlength="120" autocomplete="off" placeholder="Ex. : 3 jours ouvrés"></div>
        <div class="btn-row"><button class="btn btn-primary">${ico("send")} Envoyer mon prix</button><button type="button" class="btn btn-ghost" data-refus>Je ne suis pas disponible</button></div></form>` : ""}
      ${t.statut === "commandée" ? `<button type="button" class="btn btn-ghost" data-commencer>${ico("pen-line")} Je commence</button>` : ""}
      ${travail ? `<label class="btn btn-primary" for="f-${id}">${ico("upload")} Déposer la traduction (PDF)</label><input type="file" id="f-${id}" accept="application/pdf,.pdf" data-fichier hidden>` : ""}
      ${ERR}
      ${ferme && !t.messages.length ? "" : `<details class="trad-disc" ${ouverts.has(t.id) ? "open" : ""}><summary>${ico("messages-square")} Discussion avec l'agence${t.messages.length ? ` (${t.messages.length})` : ""}</summary>
        <ul class="trad-msgs">${t.messages.map(m => `<li class="${m.moi ? "moi" : ""}"><span class="small muted">${esc(m.qui)} · ${esc(quand(m.at))}</span><span dir="auto">${esc(m.body).replace(/\n/g, "<br>")}</span></li>`).join("") || `<li class="small muted">Aucun message.</li>`}</ul>
        ${ferme ? "" : `<form class="trad-ecrire" data-ecrire novalidate><label class="sr-only" for="m-${id}">Votre message</label><textarea id="m-${id}" rows="2" maxlength="2000" placeholder="Écrire à l'agence…"></textarea><button class="btn btn-ghost btn-sm">${ico("send")} Envoyer</button></form>`}</details>`}</article>`;
  }
  const RANG = { "commandée": 0, "en cours": 0, "à chiffrer": 0, "chiffrée": 1, "faite": 1 };
  let charge = null; // dernière liste reçue, pour ne redessiner que si quelque chose a changé
  function dessiner(d) {
    const g = (n) => d.demandes.filter(t => (RANG[t.statut] ?? 2) === n);
    const partie = (titre, xs) => xs.length ? `<h2>${titre} (${xs.length})</h2><div class="tr-liste">${xs.map(fiche).join("")}</div>` : "";
    mettre(`<div class="tr-tete"><h1>Bonjour ${esc(d.nom)}</h1><button type="button" class="btn btn-ghost btn-sm" data-sortir>${ico("log-out")} Se déconnecter</button></div>
      ${d.demandes.length ? partie("À faire", g(0)) + partie("En attente", g(1)) + partie("Terminées", g(2)) : `<div class="depot-card"><p style="margin:0"><strong>Aucune demande pour l'instant.</strong><br>Vous recevrez un e-mail dès qu'un document vous attend.</p></div>`}`);
    $("[data-sortir]").onclick = async () => { await sb.auth.signOut({ scope: "local" }); charge = null; connexion(); };
    $$(".tr-dem").forEach(brancher);
  }
  function brancher(r) {
    const id = r.dataset.id, val = (p) => $(`#${p}-${CSS.escape(id)}`, r);
    const fait = (action, plus) => async () => { await appel(action, { id, ...(plus ? plus() : {}) }); await espace(true); };
    $("details", r)?.addEventListener("toggle", (e) => e.target.open ? ouverts.add(id) : ouverts.delete(id));
    // La fenêtre s'ouvre dès l'appui (sinon l'iPhone la bloque), puis reçoit l'adresse du document
    $$("[data-doc]", r).forEach(b => b.onclick = () => {
      const w = window.open("", "_blank");
      envoi(r, async () => { try { const { url } = await appel("doc", { id, n: +b.dataset.doc }); if (w) w.location.replace(url); else location.href = url; } catch (e) { w?.close(); throw e; } })();
    });
    $$("[data-tel]", r).forEach(b => b.onclick = envoi(r, async () => { const { url } = await appel("doc", { id, n: +b.dataset.tel, telecharger: true }); location.href = url; }));
    const fp = $("[data-prix]", r);
    if (fp) {
      fp.onsubmit = envoi(r, async () => {
        const v = val("p").value.replace(/\s|€/g, "").replace(",", "."), cents = Math.round(parseFloat(v) * 100), delai = val("l").value.trim();
        if (!/^\d+(\.\d{1,2})?$/.test(v) || cents < 100 || cents > 500000) throw new Error("Écrivez un prix entre 1 € et 5 000 €.");
        if (!delai) throw new Error("Indiquez votre délai.");
        if (!confirm(`Envoyer ce prix : ${euros(cents)}, délai : ${delai} ? Il ne pourra plus être modifié.`)) return;
        await fait("prix", () => ({ cents, delai }))();
      });
      $("[data-refus]", r).onclick = envoi(r, async () => { if (confirm("Refuser cette demande ?")) await fait("refuser")(); });
    }
    const c = $("[data-commencer]", r); if (c) c.onclick = envoi(r, fait("commencer"));
    const fe = $("[data-ecrire]", r); if (fe) fe.onsubmit = envoi(r, async () => { const body = val("m").value.trim(); if (!body) throw new Error("Écrivez votre message."); await fait("ecrire", () => ({ body }))(); });
    const fi = $("[data-fichier]", r);
    if (fi) fi.onchange = envoi(r, async () => {
      const f = fi.files[0]; fi.value = ""; if (!f) return;
      if (f.type !== "application/pdf" && !/\.pdf$/i.test(f.name)) throw new Error("Choisissez un fichier PDF.");
      if (f.size > MAX) throw new Error("Ce fichier est trop lourd : 10 Mo au maximum.");
      if (!confirm(`Déposer « ${f.name} » comme traduction terminée ?`)) return;
      const lab = $(`label[for="f-${CSS.escape(id)}"]`, r), avant = lab.innerHTML; lab.textContent = "Envoi en cours…";
      try {
        const u = await appel("place", { id });
        const { error } = await sb.storage.from("chat").uploadToSignedUrl(u.path, u.token, f, { contentType: "application/pdf" });
        if (error) throw new Error("Le fichier n'est pas parti : vérifiez votre réseau, puis réessayez.");
        await fait("deposer", () => ({ path: u.path }))();
      } finally { if (lab.isConnected) { lab.innerHTML = avant; } }
    });
  }

  async function espace(force) {
    let d;
    try { d = await appel("liste"); }
    catch (e) {
      if (e.code === 401) { await sb.auth.signOut({ scope: "local" }); return connexion(); }
      if (e.code === 400) { await sb.auth.signOut({ scope: "local" }); return connexion("Ce compte n'a pas d'espace traducteur, ou le partenariat est arrêté."); }
      if (charge) { if (force) throw new Error("C'est bien parti, mais la page n'a pas pu se mettre à jour. Rechargez-la."); return; } // on garde ce qui est affiché
      mettre(`<div class="depot-card stack"><h1>Connexion impossible</h1><p>${esc(e.message)}</p><button type="button" class="btn btn-primary">Réessayer</button></div>`);
      $("button").onclick = () => espace(); return;
    }
    const s = JSON.stringify(d); if (!force && s === charge) return;
    const premier = !charge; charge = s; dessiner(d);
    if (premier && /^#[0-9a-f-]{36}$/.test(location.hash)) document.getElementById("d-" + location.hash.slice(1))?.scrollIntoView();
  }
  // Mise à jour toute seule, sauf si quelque chose est en train d'être écrit ou envoyé
  const occupe = () => !charge || document.hidden || $$("input:not([type=file]), textarea").some(x => x.value || x === document.activeElement) || $$("button").some(b => b.disabled);
  const rafraichir = () => { if (!occupe()) espace(); };
  setInterval(rafraichir, 60000);
  document.addEventListener("visibilitychange", rafraichir);

  async function demarrer() {
    const j = location.hash.match(/^#jeton=([0-9a-f]{64})$/);
    if (j) return lien(j[1]);
    const { data } = await sb.auth.getSession();
    if (data?.session) await espace(); else connexion();
  }
  window.addEventListener("hashchange", () => { if (/^#jeton=/.test(location.hash)) demarrer(); });
  demarrer();
})();
