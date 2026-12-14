/* =========================================================
   Formulaire CV.
   1. Le conseiller l'envoie dans la conversation (CvForm.request).
   2. Le client voit « Remplir mon CV » et remplit la page #/cv/<id>.
   3. Le conseiller voit « Créer le CV » : l'outil CV se remplit tout seul.
   Base : supabase/cv.sql (table cv_forms, fonctions cv_request et cv_submit).
   ========================================================= */
const CvForm = (() => {
  const MAX = { court: 120, moyen: 300, long: 1500 };
  const vide = () => ({ nom: "", tel: "", mail: "", ville: "", poste: "", profil: "",
    exp: [{}, {}], forma: [{}], langues: "", competences: "", permis: "", loisirs: "", autre: "" });

  async function request(chatId) {
    const { error } = await sb.rpc("cv_request", { p_chat: chatId });
    if (error) throw new Error(error.message || "Formulaire non envoyé");
  }
  async function load(id) {
    const { data, error } = await sb.from("cv_forms").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error("Formulaire introuvable");
    return data;
  }

  /* ---------- Carte dans la conversation ---------- */
  function card(f, staff) {
    const rempli = f.status === "rempli";
    const quand = f.filled_at ? new Date(f.filled_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : "";
    let etat, acts;
    if (staff) {
      etat = rempli ? `<span class="pay-state ok">${ico("circle-check")} Rempli par le client le ${esc(quand)}</span>`
        : `<span class="pay-state warn">${ico("clock")} En attente : le client ne l'a pas encore rempli</span>`;
      acts = rempli ? `<a class="btn btn-primary btn-sm" href="#/admin/outils/cv?form=${esc(f.id)}">${ico("file-user")} Créer le CV</a>` : "";
    } else {
      etat = rempli ? `<span class="pay-state ok">${ico("circle-check")} Envoyé le ${esc(quand)}. Merci !</span>` : "";
      acts = `<a class="btn ${rempli ? "btn-ghost" : "btn-primary"} btn-sm" href="#/cv/${esc(f.id)}">${ico(rempli ? "pencil" : "file-user")} ${rempli ? "Modifier mes réponses" : "Remplir mon CV"}</a>`;
    }
    return `<div class="pay-card cv-card ${rempli ? "paid" : ""}">
      <span class="pay-kind small">${ico("file-user")} Formulaire CV</span>
      <span class="small pay-label">${staff ? "Formulaire envoyé au client pour préparer son CV." : "Remplissez ce formulaire : votre conseiller s'en sert pour créer votre CV."}</span>
      ${etat}${acts ? `<div class="pay-acts">${acts}</div>` : ""}</div>`;
  }

  /* ---------- Page du client : #/cv/<id> ---------- */
  const champ = (id, label, val, opts = {}) => {
    const { type = "text", ph = "", aide = "", max = MAX.court, area = false, auto = "" } = opts;
    const input = area
      ? `<textarea id="${id}" name="${id}" maxlength="${max}" placeholder="${esc(ph)}">${esc(val || "")}</textarea>`
      : `<input id="${id}" name="${id}" type="${type}" maxlength="${max}" placeholder="${esc(ph)}" value="${esc(val || "")}"${auto ? ` autocomplete="${auto}"` : ""}>`;
    return `<div class="field"><label for="${id}">${esc(label)}</label>${aide ? `<p class="small muted cvf-aide">${esc(aide)}</p>` : ""}${input}</div>`;
  };
  const blocExp = (e, i) => `<fieldset class="cvf-bloc" data-exp="${i}"><legend>Expérience ${i + 1}</legend>
    ${champ(`exp${i}poste`, "Poste (métier)", e.poste, { ph: "Ex. : Agent d'entretien" })}
    ${champ(`exp${i}ent`, "Entreprise et ville", e.ent, { ph: "Ex. : Société Net Pro, Lyon" })}
    ${champ(`exp${i}dates`, "Dates (de… à…)", e.dates, { ph: "Ex. : mars 2022 à juin 2024" })}
    ${champ(`exp${i}missions`, "Ce que vous faisiez", e.missions, { area: true, max: MAX.moyen, ph: "Ex. : nettoyage des bureaux, gestion des produits, travail en équipe" })}
    ${i > 0 ? `<button type="button" class="linklike small" data-del-exp="${i}">${ico("trash-2")} Retirer cette expérience</button>` : ""}</fieldset>`;
  const blocForma = (e, i) => `<fieldset class="cvf-bloc" data-forma="${i}"><legend>Diplôme ou formation ${i + 1}</legend>
    ${champ(`fo${i}nom`, "Diplôme ou formation", e.nom, { ph: "Ex. : CAP Cuisine, Bac, formation sécurité (SSIAP)" })}
    ${champ(`fo${i}lieu`, "École ou organisme, ville ou pays", e.lieu, { ph: "Ex. : Lycée Jean Moulin, Marseille" })}
    ${champ(`fo${i}annee`, "Année", e.annee, { ph: "Ex. : 2019", max: 20 })}
    ${i > 0 ? `<button type="button" class="linklike small" data-del-forma="${i}">${ico("trash-2")} Retirer ce diplôme</button>` : ""}</fieldset>`;

  async function page(el, id) {
    const shell = (inner) => pageHead({ title: "Mon CV", sub: "Écrivez le plus de choses possible : votre conseiller s'en sert pour créer votre CV." }) + `<div class="page-body"><div class="cvf">${inner}</div></div>`;
    if (!Store.me()) {
      el.innerHTML = shell(`<div class="card chat-gate"><span class="tile-ico">${ico("file-user")}</span><h2>Votre formulaire CV</h2>
        <p>Connectez-vous pour remplir le formulaire envoyé par votre conseiller.</p>
        <div class="btn-row"><a class="btn btn-primary" href="#/compte?next=cv/${encodeURIComponent(id || "")}">${ico("log-in")} Me connecter</a></div></div>`);
      if (window.lucide) lucide.createIcons(); return;
    }
    el.innerHTML = shell(`<p class="muted">Chargement…</p>`);
    let f = null;
    try { if (/^[0-9a-f-]{36}$/i.test(id || "")) f = await load(id); } catch {}
    if (!f) { el.innerHTML = shell(`<div class="card"><p>Ce formulaire n'existe pas ou n'est plus disponible.</p><a class="btn" href="#/chat">${ico("arrow-left")} Mes conversations</a></div>`); if (window.lucide) lucide.createIcons(); return; }

    const KEY = "pd_cv_" + f.id;
    const me = Store.me() || {};
    let d;
    try { d = JSON.parse(localStorage.getItem(KEY)); } catch {}
    d = d || (f.status === "rempli" ? f.data : null) || { ...vide(), nom: me.name || "", tel: me.phone || "", mail: me.email || "" };
    d.exp = (d.exp && d.exp.length ? d.exp : [{}]).slice(0, 8);
    d.forma = (d.forma && d.forma.length ? d.forma : [{}]).slice(0, 6);

    const draw = () => {
      el.innerHTML = shell(`<form class="card cvf-form" novalidate>
        <a class="small" href="#/chat/${esc(f.chat_id)}">${ico("arrow-left")} Revenir à la conversation</a>
        <p class="cvf-intro">${ico("info")} Pas besoin de bien écrire ni de tout savoir : notez ce qui vous vient. Votre conseiller corrige et met en forme. Vos réponses sont gardées sur ce téléphone tant que vous n'avez pas envoyé.</p>
        <h2 class="cvf-h">${ico("user")} Vous</h2>
        ${champ("nom", "Prénom et nom", d.nom, { auto: "name" })}
        ${champ("tel", "Téléphone", d.tel, { type: "tel", auto: "tel" })}
        ${champ("mail", "E-mail", d.mail, { type: "email", auto: "email" })}
        ${champ("ville", "Ville où vous habitez", d.ville, { ph: "Ex. : Toulouse", auto: "address-level2" })}
        <h2 class="cvf-h">${ico("target")} Le travail que vous cherchez</h2>
        ${champ("poste", "Quel travail cherchez-vous ?", d.poste, { ph: "Ex. : vendeuse, chauffeur-livreur, aide à domicile" })}
        ${champ("profil", "Parlez de vous en quelques mots", d.profil, { area: true, max: MAX.moyen, aide: "Vos qualités, ce que vous aimez faire, pourquoi ce travail.", ph: "Ex. : sérieux, ponctuel, j'aime le contact avec les clients" })}
        <h2 class="cvf-h">${ico("briefcase")} Vos expériences</h2>
        <p class="small muted cvf-aide">Emplois, stages, intérim, bénévolat, travail à l'étranger : tout compte. Commencez par le plus récent.</p>
        ${d.exp.map(blocExp).join("")}
        ${d.exp.length < 8 ? `<button type="button" class="btn btn-ghost btn-sm" data-add-exp>${ico("plus")} Ajouter une expérience</button>` : ""}
        <h2 class="cvf-h">${ico("graduation-cap")} Vos diplômes et formations</h2>
        <p class="small muted cvf-aide">En France ou dans un autre pays. Même sans diplôme, notez vos formations.</p>
        ${d.forma.map(blocForma).join("")}
        ${d.forma.length < 6 ? `<button type="button" class="btn btn-ghost btn-sm" data-add-forma>${ico("plus")} Ajouter un diplôme</button>` : ""}
        <h2 class="cvf-h">${ico("sparkles")} Le reste</h2>
        ${champ("langues", "Langues que vous parlez", d.langues, { ph: "Ex. : français (bien), arabe (langue maternelle), anglais (un peu)" })}
        ${champ("competences", "Ce que vous savez faire", d.competences, { area: true, max: MAX.moyen, ph: "Ex. : caisse, informatique, cuisine, conduite d'engins, bricolage" })}
        ${champ("permis", "Permis de conduire et véhicule", d.permis, { ph: "Ex. : permis B, voiture personnelle" })}
        ${champ("loisirs", "Loisirs et centres d'intérêt", d.loisirs, { ph: "Ex. : football, cuisine, associations" })}
        ${champ("autre", "Autre chose à dire à votre conseiller ?", d.autre, { area: true, max: MAX.moyen, ph: "Ex. : disponible tout de suite, je cherche à temps partiel" })}
        <div class="cvf-send"><button type="submit" class="btn btn-primary btn-lg">${ico("send")} ${f.status === "rempli" ? "Envoyer mes corrections" : "Envoyer à mon conseiller"}</button></div>
      </form>`);
      wire();
      if (window.lucide) lucide.createIcons();
    };
    const read = () => {
      const g = (k) => (el.querySelector("#" + k)?.value || "").trim();
      d = { nom: g("nom"), tel: g("tel"), mail: g("mail"), ville: g("ville"), poste: g("poste"), profil: g("profil"),
        exp: d.exp.map((_, i) => ({ poste: g(`exp${i}poste`), ent: g(`exp${i}ent`), dates: g(`exp${i}dates`), missions: g(`exp${i}missions`) })),
        forma: d.forma.map((_, i) => ({ nom: g(`fo${i}nom`), lieu: g(`fo${i}lieu`), annee: g(`fo${i}annee`) })),
        langues: g("langues"), competences: g("competences"), permis: g("permis"), loisirs: g("loisirs"), autre: g("autre") };
      return d;
    };
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(read())); } catch {} };
    const wire = () => {
      const form = el.querySelector("form");
      form.addEventListener("input", save);
      form.querySelector("[data-add-exp]")?.addEventListener("click", () => { read(); d.exp.push({}); save(); draw(); el.querySelector(`#exp${d.exp.length - 1}poste`)?.focus(); });
      form.querySelector("[data-add-forma]")?.addEventListener("click", () => { read(); d.forma.push({}); save(); draw(); el.querySelector(`#fo${d.forma.length - 1}nom`)?.focus(); });
      form.querySelectorAll("[data-del-exp]").forEach(b => b.onclick = () => { read(); d.exp.splice(+b.dataset.delExp, 1); save(); draw(); });
      form.querySelectorAll("[data-del-forma]").forEach(b => b.onclick = () => { read(); d.forma.splice(+b.dataset.delForma, 1); save(); draw(); });
      form.onsubmit = async (e) => {
        e.preventDefault();
        read();
        const plein = (o) => Object.values(o).some(v => v);
        const data = { ...d, exp: d.exp.filter(plein), forma: d.forma.filter(plein) };
        if (!data.nom || !data.poste) {
          toast(!data.nom ? "Écrivez votre prénom et votre nom" : "Écrivez le travail que vous cherchez");
          el.querySelector(!data.nom ? "#nom" : "#poste")?.focus(); return;
        }
        const b = form.querySelector("[type=submit]"); b.disabled = true;
        const { error } = await sb.rpc("cv_submit", { p_form: f.id, p_data: data });
        if (error) { b.disabled = false; toast(error.message || "Envoi impossible, réessayez"); return; }
        try { localStorage.removeItem(KEY); } catch {}
        toast("Merci ! Votre conseiller a reçu vos réponses");
        location.hash = "#/chat/" + f.chat_id;
      };
    };
    draw();
  }

  /* ---------- Pour l'outil CV du conseiller : réponses -> cases de l'outil ---------- */
  function toCV(data) {
    const x = data || {};
    const exp = (x.exp || []).map(e => [e.dates, e.poste, e.ent].filter(Boolean).join(" – ") + (e.missions ? " : " + e.missions : "")).filter(Boolean).join("\n");
    const edu = (x.forma || []).map(e => [e.annee, e.nom, e.lieu].filter(Boolean).join(" – ")).filter(Boolean).join("\n");
    return { cvName: x.nom, cvTitle: x.poste, cvPhone: x.tel, cvMail: x.mail, cvCity: x.ville, cvProfile: x.profil,
      cvExp: exp, cvEdu: edu, cvSkills: x.competences, cvLang: x.langues, cvPermis: x.permis, cvLoisirs: x.loisirs, autre: x.autre };
  }

  /* Aperçu des questions (pour le conseiller, avant d'envoyer le formulaire) */
  function apercu() {
    const parties = [
      ["user", "Vous", ["Prénom et nom", "Téléphone", "E-mail", "Ville où vous habitez"]],
      ["target", "Le travail que vous cherchez", ["Quel travail cherchez-vous ?", "Parlez de vous en quelques mots"]],
      ["briefcase", "Vos expériences (jusqu'à 8)", ["Poste", "Entreprise et ville", "Dates", "Ce que vous faisiez"]],
      ["graduation-cap", "Vos diplômes et formations (jusqu'à 6)", ["Diplôme ou formation", "École ou organisme", "Année"]],
      ["sparkles", "Le reste", ["Langues", "Ce que vous savez faire", "Permis de conduire et véhicule", "Loisirs", "Autre chose à dire à votre conseiller"]],
    ];
    return `<div class="cvf-apercu"><p class="small"><strong>Le formulaire « Mon CV » :</strong></p>${parties.map(([i, t, qs]) =>
      `<p class="cvf-apercu-h">${ico(i)} ${esc(t)}</p><ul>${qs.map(q => `<li>${esc(q)}</li>`).join("")}</ul>`).join("")}</div>`;
  }

  return { request, load, card, page, toCV, apercu };
})();
