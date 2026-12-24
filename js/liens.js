/* =========================================================
   Outils de l'équipe :
   - Liens : adresses https ajoutées à la main par un conseiller,
     un gérant ou l'administrateur, rangées dans une section.
   - Contacts : avocats et traducteurs assermentés.
   Tout est lu dans la base, réservée à l'équipe : rien dans les
   fichiers publics du site. Règles : supabase/outils-contacts-liens.sql
   ========================================================= */
const sansAccent = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const Liens = (() => {
  const SECTIONS = () => [...CATEGORIES.map(c => ({ id: c.id, label: c.label, icon: c.icon })), { id: "autre", label: "Autres liens utiles", icon: "link" }];
  // Section proposée d'après l'adresse et le titre (on peut toujours en choisir une autre)
  const INDICES = [
    ["identite", /ants\.gouv|permis|neph|carte.?grise|immatriculation|passeport|identite|securite-routiere/],
    ["famille", /etat.?civil|naissance|mariage|divorce|regroupement|livret/],
    ["caf", /\bcaf\b|caf\.fr|\brsa\b|\bapl\b|allocation/],
    ["impots", /impot|dgfip|fiscal|taxe/],
    ["social", /ameli|cpam|sante|retraite|assurance.?maladie|carsat|mdph|secu/],
    ["emploi", /francetravail|france.?travail|emploi|travail|\bcv\b|formation/],
    ["sejour", /etranger|immigration|ofii|sejour|naturalisation|nationalite|visa|prefecture|ofpra|\bcir\b|asile/],
  ];
  const deviner = (t) => { const n = sansAccent(t); return (INDICES.find(([, r]) => r.test(n)) || [""])[0]; };

  /* Adresse collée → adresse sûre, ou message d'erreur simple */
  function adresse(txt) {
    let t = String(txt || "").trim();
    if (!t) return { err: "Collez l'adresse du lien." };
    if (/^http:\/\//i.test(t)) return { err: "Cette adresse commence par http : elle n'est pas sécurisée. Il faut une adresse en https." };
    if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) t = "https://" + t;
    try {
      let u = new URL(t);
      // Lien copié depuis un e-mail Outlook : on garde la vraie adresse
      if (/\.safelinks\.protection\.outlook\.com$/.test(u.hostname) && u.searchParams.get("url")) u = new URL(u.searchParams.get("url"));
      if (u.protocol !== "https:" || !u.hostname.includes(".") || u.username || u.password) throw 0;
      const url = u.href.replace(/'/g, "%27");
      if (url.length > 1000) return { err: "Cette adresse est trop longue." };
      return { url };
    } catch { return { err: "Cette adresse n'est pas valable. Elle doit commencer par https://" }; }
  }

  const site = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };
  const peutModifier = (l) => Store.isGerant() || l.auteur === Store.me()?.id;

  async function charger() {
    const [{ data, error }, eq] = await Promise.all([
      sb.from("outils_liens").select("*").order("titre"),
      sb.rpc("staff_directory"),
    ]);
    if (error) throw error;
    const noms = Object.fromEntries((eq.data || []).map(p => [p.id, p.first_name]));
    return (data || []).filter(l => /^https:\/\//.test(l.url)).map(l => ({ ...l, par: noms[l.auteur] || "" }));
  }

  const ligne = (l) => `<li class="outil-lien"><div><a class="outil-src" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${ico("external-link")} <span>${esc(l.titre)}</span></a>
      ${l.note ? `<p class="small" style="margin:2px 0 0">${esc(l.note)}</p>` : ""}
      <p class="small muted" style="margin:2px 0 0">${esc(site(l.url))} · ajouté${l.par ? " par " + esc(l.par) : ""} le ${new Date(l.created_at).toLocaleDateString("fr-FR")}</p></div>
      ${peutModifier(l) ? `<button type="button" class="btn btn-ghost btn-sm" data-lien="${esc(l.id)}" aria-label="Modifier « ${esc(l.titre)} »">${ico("pencil")} Modifier</button>` : ""}</li>`;

  /* Fenêtre : ajouter, corriger ou supprimer un lien. fini(section) est appelé après l'enregistrement */
  function ouvrir(l, fini) {
    const d = document.createElement("dialog");
    d.className = "pay-dialog lien-dialog";
    d.innerHTML = `<form class="stack" novalidate><h3>${l ? "Modifier le lien" : "Ajouter un lien"}</h3>
      <p class="small muted" style="margin:0">Il sera visible par toute l'équipe, jamais par les clients. N'y mettez pas le lien personnel ou le nom d'un client.</p>
      <div class="field"><label for="liU">Adresse du lien</label><input id="liU" type="url" inputmode="url" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off" placeholder="https://…" value="${esc(l?.url || "")}"></div>
      <div class="field"><label for="liT">Titre</label><input id="liT" maxlength="120" autocomplete="off" placeholder="Ex. : Prendre rendez-vous à la préfecture" value="${esc(l?.titre || "")}"></div>
      <div class="field"><label for="liC">Section</label><select id="liC"><option value="">Choisir…</option>${SECTIONS().map(c => `<option value="${c.id}" ${l?.cat === c.id ? "selected" : ""}>${esc(c.label)}</option>`).join("")}</select></div>
      <div class="field"><label for="liN">À quoi ça sert <span class="muted">(facultatif)</span></label><textarea id="liN" rows="2" maxlength="400">${esc(l?.note || "")}</textarea></div>
      <p class="small" role="alert" data-err hidden style="margin:0;color:var(--danger, #b42318)"></p>
      <div class="btn-row">${l ? `<button type="button" class="btn btn-ghost lien-suppr" data-suppr>${ico("trash-2")} Supprimer</button>` : ""}<button type="button" class="btn btn-ghost" data-x>Annuler</button><button class="btn btn-primary">${ico(l ? "save" : "plus")} ${l ? "Enregistrer" : "Ajouter"}</button></div></form>`;
    document.body.appendChild(d); if (window.lucide) lucide.createIcons();
    const $ = (s) => d.querySelector(s), fermer = () => { if (d.open) d.close(); d.remove(); };
    const dire = (t, champ) => { const e = $("[data-err]"); e.textContent = t; e.hidden = !t; if (champ) $(champ).focus(); };
    const occupe = (o) => d.querySelectorAll("button").forEach(b => b.disabled = o);
    let choisi = !!l; $("#liC").onchange = () => { choisi = true; };
    const proposer = () => { if (!choisi) $("#liC").value = deviner($("#liT").value + " " + $("#liU").value); };
    $("#liU").oninput = $("#liT").oninput = proposer;
    $("[data-x]").onclick = fermer;
    d.addEventListener("cancel", (e) => { e.preventDefault(); fermer(); });
    $("form").onsubmit = async (e) => {
      e.preventDefault(); dire("");
      const a = adresse($("#liU").value), titre = $("#liT").value.trim(), cat = $("#liC").value;
      if (a.err) return dire(a.err, "#liU");
      if (titre.length < 3) return dire("Écrivez un titre pour que l'équipe reconnaisse le lien.", "#liT");
      if (!cat) return dire("Choisissez la section où ranger le lien.", "#liC");
      const v = { url: a.url, titre, cat, note: $("#liN").value.trim() };
      occupe(true);
      // .select() : si la base n'a rien changé (droit refusé), on ne dit pas « enregistré »
      const { data, error } = await (l ? sb.from("outils_liens").update(v).eq("id", l.id) : sb.from("outils_liens").insert(v)).select("id");
      occupe(false);
      if (error?.code === "23505") return dire("Ce lien est déjà dans les Outils.", "#liU");
      if (error || !data?.length) return dire("Le lien n'a pas été enregistré. Vérifiez votre connexion et réessayez.");
      fermer(); toast(l ? "Lien modifié" : "Lien ajouté : toute l'équipe le voit"); fini(cat);
    };
    let sur = false;
    $("[data-suppr]")?.addEventListener("click", async () => {
      const b = $("[data-suppr]");
      if (!sur) { sur = true; b.textContent = "Oui, supprimer"; return dire("Supprimer ce lien pour toute l'équipe ? Touchez « Oui, supprimer » pour confirmer."); }
      occupe(true);
      const { data, error } = await sb.from("outils_liens").delete().eq("id", l.id).select("id");
      occupe(false);
      if (error || !data?.length) return dire("Le lien n'a pas été supprimé. Réessayez.");
      fermer(); toast("Lien supprimé"); fini(l.cat);
    });
    d.showModal();
    $("#liU").focus();
  }
  return { SECTIONS, charger, ligne, ouvrir, adresse, deviner, site };
})();

/* Avocats, ou traducteurs assermentés (deux outils séparés) : une fiche par personne, appel et e-mail en un geste */
async function toolContacts(box, type, query) {
  box.innerHTML = `<p class="muted">Chargement…</p>`;
  const { data, error } = await sb.from("contacts_pro").select("*").eq("type", type).order("domaine").order("rang");
  if (error || !data?.length) { box.innerHTML = `<div class="card empty">La liste n'a pas pu être chargée. Vérifiez votre connexion et réessayez.</div>`; return; }
  const tel = (t) => t.replace(/(\d{2})(?=\d)/g, "$1 ");
  const avocat = type === "avocat";
  let dom = "", q = "";
  const releve = new Date(data[0].releve + "T12:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  // Domaines dans l'ordre de la liste (rang), langues par ordre alphabétique
  if (avocat) data.sort((a, b) => a.rang - b.rang);
  const choix = [...new Set(data.map(c => c.domaine))];
  const info = (avocat
    ? "Toulouse et villes voisines. Sources : Barreau de Toulouse et Conseil national des barreaux. « Spécialité officielle » : certificat de l'État. « Activité principale déclarée » : l'avocat l'indique lui-même. Ce ne sont pas des partenaires : vérifiez avant de les conseiller à un client."
    : "Source : annuaire 2026 des experts de la cour d'appel de Toulouse. Touchez un nom pour ouvrir sa fiche, l'inviter ou lui écrire.")
    + ` Relevé le ${releve}.`;
  box.innerHTML = `<div class="ct-filtres"><div class="field"><label for="ctD">${avocat ? "Domaine" : "Langue"}</label><select id="ctD"><option value="">${avocat ? "Tous les domaines" : "Toutes les langues"}</option>${choix.map(n => `<option>${esc(n)}</option>`).join("")}</select></div>
      <div class="field"><label for="ctQ">Nom ou ville</label><input id="ctQ" type="search" autocomplete="off" placeholder="Ex. : Colomiers"></div></div>
    <p class="small muted">${esc(info)}</p>${avocat ? "" : `<div id="ctP" class="trad-tete"></div>`}<div id="ctR" aria-live="polite"></div>`;
  const $ = (s) => box.querySelector(s);
  const carte = (c) => `<li class="card ct-carte">${avocat ? `<strong>${esc(c.nom)}</strong>` : `<button type="button" class="linklike ct-nom" data-trfiche="${esc(c.id)}">${esc(c.nom)}</button>`}
      <span class="small muted">${esc([c.adresse, c.ville].filter(Boolean).join(", "))}</span>
      <span class="small">${c.type === "traducteur" ? `Assermenté jusqu'en ${esc(c.valable)}` : esc(c.info)}</span>
      <span class="ct-liens">${c.tel ? `<a class="btn btn-ghost btn-sm" href="tel:${esc(c.tel)}">${ico("phone")} ${esc(tel(c.tel))}</a>` : ""}
      ${c.email ? `<a class="outil-src small" href="mailto:${esc(c.email)}">${ico("mail")} <span>${esc(c.email)}</span></a>` : ""}</span>${avocat ? "" : Traduction.resume(parts.find(p => p.contact_id === c.id)) + `<button type="button" class="btn btn-ghost btn-sm" data-trfiche="${esc(c.id)}">${ico("id-card")} Voir la fiche</button>`}</li>`;
  let parts = [];
  const liste = () => {
    const nq = sansAccent(q.trim());
    const vus = data.filter(c => (!dom || c.domaine === dom) && (!nq || sansAccent(c.nom + " " + c.ville + " " + c.domaine).includes(nq)));
    $("#ctR").innerHTML = [...new Set(vus.map(c => c.domaine))].map(n => `<section class="dem-group"><h3>${esc(avocat ? n : "Français – " + n.toLowerCase())}</h3>
      <ul class="ct-liste">${vus.filter(c => c.domaine === n).map(carte).join("")}</ul></section>`).join("") || `<p class="muted">Aucun contact ne correspond.</p>`;
    if (!avocat) $("#ctR").querySelectorAll("[data-trfiche]").forEach(b => b.onclick = () => ficheContact(b.dataset.trfiche));
    if (window.lucide) lucide.createIcons();
  };
  // Toucher le nom ouvre la fiche : partenariat, discussion, tarifs
  const relire = async () => { await refaire(); return parts; };
  const ficheContact = (id) => { const c = data.find(x => String(x.id) === id); Partenaire.ouvrir(parts.find(p => p.contact_id === c.id), c, relire); };
  const fichePart = (id) => { const p = parts.find(x => x.id === id); if (p) Partenaire.ouvrir(p, data.find(c => c.id === p.contact_id), relire); };
  const refaire = async () => { parts = await Traduction.partenaires(); if (!box.isConnected) return; liste(); await Traduction.entete($("#ctP"), parts, refaire, fichePart); };
  $("#ctD").onchange = (e) => { dom = e.target.value; liste(); };
  $("#ctQ").oninput = (e) => { q = e.target.value; liste(); };
  liste();
  if (!avocat) { await refaire(); if (query?.get("f")) fichePart(query.get("f")); }
}
