/* =========================================================
   Page « Administration » : contrôle des traducteurs.
   Pour l'administrateur seul : essayer comme un traducteur, et voir
   si les e-mails, invitations, discussions, prix et paiements se passent bien.
   Aucune alerte : il regarde quand il le décide.
   ========================================================= */
const ControleTrad = (() => {
  const { euros, rpc, agir } = Traduction.outils;
  const quand = (iso) => iso ? new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "";
  const GENRES = { invitation: "Invitation", demande: "Nouvelle demande", payee: "Client payé", message: "Message", facture: "Facture demandée", correction: "Correction", discussion: "Message", annulee: "Demande annulée", "mot de passe": "Mot de passe" };
  const TON = { bon: ["ok", "circle-check"], attente: ["warn", "clock"], probleme: ["err", "triangle-alert"], neutre: ["muted", "circle"] };
  const ETAPES = { "consentement": "attend l'accord du client", "à chiffrer": "attend le prix du traducteur", "chiffrée": "prix donné, devis à faire ou à accepter", "refusée": "refusée par le traducteur", "commandée": "client payé, à commencer", "en cours": "traduction en cours", "faite": "rendue, à relire", "terminée": "envoyée au client", "annulée": "annulée" };
  const fiche = (x) => "#/admin/outils/traducteurs?f=" + x.partenaire;
  const nom = (x) => esc(x.nom) + (x.test ? ` <span class="small muted">(test)</span>` : "");

  // Une rubrique : ses lignes, et l'état le plus grave en résumé
  function rubrique(icone, titre, lignes, vide) {
    const n = (t) => lignes.filter(l => l.ton === t).length, p = n("probleme"), a = n("attente");
    const [ton, resume] = p ? ["probleme", `${p} problème${p > 1 ? "s" : ""}`] : a ? ["attente", `${a} en attente`] : lignes.length ? ["bon", "Tout va bien"] : ["neutre", "Rien encore"];
    const etat = (t, texte) => `<span class="pay-state ${TON[t][0]}">${ico(TON[t][1])} ${texte}</span>`;
    return `<details class="ctl"${p ? " open" : ""}><summary>${ico(icone)}<strong>${titre}</strong>${etat(ton, resume)}</summary>
      ${lignes.length ? `<ul class="ctl-liste">${lignes.map(l => `<li>${l.lien ? `<a href="${esc(l.lien)}">${l.titre}</a>` : `<span>${l.titre}</span>`}${etat(l.ton, l.etat)}${l.detail ? `<span class="small muted">${l.detail}</span>` : ""}</li>`).join("")}</ul>` : `<p class="small muted">${vide}</p>`}</details>`;
  }
  function rubriques(d) {
    const mails = d.courriels.map(c => {
      const [ton, etat] = !c.parti ? ["probleme", "Pas parti"] : ({ "refusé": ["probleme", "Adresse refusée"], "indésirable": ["probleme", "Classé indésirable"], "retardé": ["attente", "Retardé"], "arrivé": ["bon", "Arrivé"], "ouvert": ["bon", "Ouvert"] })[c.etat] || ["attente", "Parti, arrivée à confirmer"];
      return { ton, etat, titre: `${nom(c)} : ${GENRES[c.genre] || esc(c.genre)}`, detail: quand(c.created_at), lien: fiche(c) };
    });
    if (d.attente) mails.unshift({ ton: "probleme", etat: "Bloqués", titre: `${d.attente} e-mail${d.attente > 1 ? "s" : ""} en attente d'envoi depuis plus de 15 minutes`, detail: "" });
    const invitations = d.invitations.map(p => ({ titre: `${nom(p)}, ${esc(p.langue.toLowerCase())}`, lien: fiche(p),
      ...(p.statut === "partenaire" ? { ton: "bon", etat: "Accepté", detail: quand(p.accepte_at) } : p.statut === "à valider" ? { ton: "attente", etat: "À valider par un gérant", detail: "" }
        : p.expire ? { ton: "probleme", etat: "Lien expiré", detail: "Envoyée le " + quand(p.invite_at) } : { ton: "attente", etat: "Sans réponse", detail: "Envoyée le " + quand(p.invite_at) }) }));
    const discussions = d.discussions.map(m => ({ titre: nom(m), lien: fiche(m), ton: m.du_traducteur ? "attente" : "bon", etat: m.du_traducteur ? "Attend votre équipe" : "Équipe a répondu", detail: `${esc(m.extrait || "Fichier envoyé")}<br>${quand(m.created_at)}` }));
    const dossier = (t) => t.chat_id ? "#/admin/chat/" + t.chat_id : fiche(t);
    const prix = d.demandes.map(t => ({ titre: `n° ${esc(t.numero)}, ${nom(t)}`, lien: dossier(t), ton: ["consentement", "à chiffrer", "chiffrée"].includes(t.statut) ? "attente" : ["refusée", "annulée"].includes(t.statut) ? "neutre" : "bon",
      etat: ETAPES[t.statut] || esc(t.statut), detail: t.prix_cents ? `Traducteur ${euros(t.prix_cents)}, client ${euros(t.client_cents)}, commission ${String(+t.commission_pct).replace(".", ",")} %` : "Pas encore de prix" }));
    const paiements = d.demandes.filter(t => ["commandée", "en cours", "faite", "terminée"].includes(t.statut)).map(t => ({ titre: `n° ${esc(t.numero)}, ${nom(t)}`, lien: dossier(t),
      ...(t.paye_at ? { ton: "bon", etat: "Traducteur payé" } : ["faite", "terminée"].includes(t.statut) ? { ton: "attente", etat: "Traducteur à payer" } : { ton: "bon", etat: "Client payé" }),
      detail: `Client ${euros(t.client_cents)}, traducteur ${euros(t.prix_cents)}${t.paye_at ? ", payé le " + quand(t.paye_at) : ""}` }));
    return rubrique("mail", "E-mails", mails, "Aucun e-mail envoyé pour l'instant.") + rubrique("user-check", "Invitations", invitations, "Aucun traducteur invité.")
      + rubrique("messages-square", "Discussions", discussions, "Aucune discussion.") + rubrique("tag", "Prix et demandes", prix, "Aucune demande de traduction.")
      + rubrique("wallet", "Paiements", paiements, "Aucun paiement.");
  }
  async function serveur(action) {
    const { data, error } = await sb.functions.invoke("traducteur", { body: { action } });
    if (error) { const j = await error.context?.json?.().catch(() => null); throw new Error(j?.erreur || "Le serveur ne répond pas : réessayez"); }
    return data;
  }

  // Espace du traducteur de test. Onglet ouvert tout de suite, sinon le navigateur le bloque ; toujours le même onglet
  function entrer(bouton, demande = "") {
    const w = window.open("", "pd-essai-traducteur");
    agir(bouton, async () => {
      try { const t = await serveur("test_entrer"); localStorage.setItem("pd_test_tr", t.token_hash); const u = new URL("../traducteur/?test=1&v=" + Date.now() + (demande ? "#" + demande : ""), location.href.split("#")[0]).href; if (w) w.location.href = u; else location.href = u; }
      catch (e) { if (w) w.close(); throw e; }
    })();
  }
  async function afficher(box) {
    box.innerHTML = `<div class="card team-card"><h3 style="margin-top:0">${ico("flask-conical")} Tester comme un traducteur</h3>
        <p class="small muted" style="margin:0 0 10px">Rien n'arrive chez un vrai traducteur. Les e-mails du traducteur de test arrivent dans votre boîte, avec [Test] dans l'objet.</p>
        <div class="btn-row"><button type="button" class="btn btn-primary btn-sm" data-ct="mail">${ico("mail")} M'envoyer l'invitation</button>
          <button type="button" class="btn btn-ghost btn-sm" data-ct="espace">${ico("log-in")} Ouvrir son espace</button></div>
        <p class="small muted" style="margin:10px 0 0">« M'envoyer l'invitation » fait repartir le traducteur de test de zéro.</p>
        <p class="small" data-ct-dit role="status" style="margin:8px 0 0" hidden></p></div>
      <div class="card team-card"><h3 style="margin-top:0">${ico("shield-check")} Contrôle des traducteurs</h3>
        <p class="small muted" style="margin:0 0 6px">Touchez une ligne pour l'ouvrir. Vous ne recevez aucune alerte.</p>
        <div data-ct-vue aria-live="polite"><p class="small muted">Chargement…</p></div>
        <button type="button" class="btn btn-ghost btn-sm" data-ct="maj" style="margin-top:10px">${ico("refresh-cw")} Vérifier maintenant</button></div>`;
    const vue = box.querySelector("[data-ct-vue]"), dit = box.querySelector("[data-ct-dit]");
    const dire = (t) => { dit.textContent = t; dit.hidden = !t; };
    const lire = async () => { const d = await rpc("trad_controle"); if (vue.isConnected) { vue.innerHTML = rubriques(d); if (window.lucide) lucide.createIcons(); } };
    const suivi = async () => { const r = await serveur("controle"); await lire(); return r; };
    const b = (k) => box.querySelector(`[data-ct="${k}"]`);
    b("mail").onclick = agir(b("mail"), async () => {
      if (!confirm("Le traducteur de test repart de zéro : son compte et ses tarifs d'essai sont effacés. Continuer ?")) return;
      dire(""); await serveur("test_inviter"); dire("Invitation envoyée à votre adresse e-mail. Regardez aussi dans les indésirables."); await lire();
    });
    b("espace").onclick = () => entrer(b("espace"));
    b("maj").onclick = agir(b("maj"), async () => { const r = await suivi(); toast(r.brevo ? "Contrôle à jour" : "Le service d'e-mail ne répond pas : le reste est à jour"); });
    if (window.lucide) lucide.createIcons();
    try { await lire(); } catch (e) { vue.innerHTML = `<p class="small">${esc(e.message)}</p>`; return; }
    suivi().catch(() => {}); // arrivée des e-mails : en second, sans bloquer
  }
  return { afficher, entrer };
})();
