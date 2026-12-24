/* =========================================================
   Page « Administration » : simulation complète d'une traduction.
   L'administrateur joue tour à tour le client, le conseiller, le traducteur et le gérant,
   avec les comptes de test. L'avancement est lu dans la base (test_simulation).
   Rien n'arrive chez un vrai client, un vrai collègue ou un vrai traducteur ; aucun vrai paiement.
   ========================================================= */
const Simulation = (() => {
  const { euros, rpc, agir } = Traduction.outils;
  const ROLES = { client: ["user-round", "Client"], conseiller: ["headset", "Conseiller"], traducteur: ["languages", "Traducteur"], gerant: ["shield-check", "Gérant"] };
  const RANG = ["consentement", "à chiffrer", "chiffrée", "commandée", "en cours", "faite", "terminée"];
  const acte = () => FactureTrad.exemple("Acte de naissance (essai).pdf", "Acte de naissance", "Nom : EXEMPLE\nPrénom : Camille\nNé(e) le 1er janvier 1990 à Toulouse.\n\nCe papier est inventé. Il sert seulement à essayer le site.");
  const traduite = () => FactureTrad.exemple("Traduction (essai).pdf", "Traduction assermentée", "Traduction inventée de l'acte de naissance.\n\nCe papier sert seulement à essayer le site.");

  // Qui agit, quoi faire, qui est prévenu, et comment on sait que c'est fait
  function etapes(d) {
    const n = RANG.indexOf(d.trad_statut), apres = (s) => n >= RANG.indexOf(s), dossier = d.chat ? "admin/chat/" + d.chat : "", client = d.chat ? "chat/" + d.chat : "chat?sujet=traduction";
    return [
      { qui: "traducteur", titre: "Il donne ses tarifs", quoi: "Dans « Mes tarifs habituels », mettez un prix, puis enregistrez.", prevenu: "Personne.", fait: d.traducteur },
      { qui: "client", titre: "Il demande une traduction", quoi: "Choisissez la langue et le document, ajoutez le faux papier, puis envoyez.", papier: ["Prendre un faux acte de naissance", acte], prevenu: "Toute l'équipe, ou le conseiller choisi avec son QR code.", fait: !!d.chat, vers: client },
      { qui: "conseiller", titre: "Il accepte la demande", quoi: "Touchez « Accepter la demande », puis expliquez au client que nous avons des traducteurs assermentés.", prevenu: "Le client.", fait: !!d.chat && d.statut !== "demande", vers: dossier },
      { qui: "client", titre: "Il envoie son document", quoi: "Joignez une photo ou un PDF. Si le client l'a ajouté dès sa demande, cette étape est déjà faite.", papier: ["Prendre un faux acte de naissance", acte], prevenu: "Le conseiller qui suit le dossier.", fait: d.documents > 0 || n >= 0, vers: client },
      { qui: "conseiller", titre: "Il choisit le traducteur", quoi: "Au-dessus de la zone d'écriture, touchez « Choisir le traducteur ». Tout est déjà rempli, avec le prix habituel à annoncer au client.", prevenu: "Le traducteur, par e-mail, si le client a demandé lui-même la traduction. Sinon le client, pour son accord.", fait: n >= 0, vers: dossier },
      { qui: "client", titre: "Il accepte de montrer son document", quoi: "Touchez « J'accepte de montrer ce document ».", prevenu: "Le traducteur, par e-mail.", fait: apres("à chiffrer"), vers: client },
      { qui: "traducteur", titre: "Il confirme son tarif", quoi: "Son prix est déjà rempli. Vérifiez, puis envoyez le devis.", prevenu: "Le conseiller qui suit le dossier.", fait: apres("chiffrée") },
      { qui: "conseiller", titre: "Il envoie le devis au client", quoi: "Touchez « Faire le devis », puis envoyez-le.", prevenu: "Le client.", fait: ["envoyé", "accepté"].includes(d.devis) || apres("commandée"), vers: dossier },
      { qui: "client", titre: "Il accepte et il paie", quoi: "Acceptez le devis, puis touchez « Payer (simulation) ». Aucun argent ne bouge.", prevenu: "L'équipe, et le traducteur par e-mail.", fait: apres("commandée"), vers: client },
      { qui: "traducteur", titre: "Il traduit et dépose le PDF", quoi: "Touchez « Déposer la traduction ».", papier: ["Prendre une fausse traduction", traduite], prevenu: "Le conseiller qui suit le dossier.", fait: apres("faite") },
      { qui: "conseiller", titre: "Il relit et envoie au client", quoi: "Ouvrez la traduction, puis touchez « Envoyer au client ». Un gérant ou vous-même pouvez aussi le faire.", prevenu: "Le client.", fait: apres("terminée"), vers: dossier },
      { qui: "conseiller", titre: "Il remercie le traducteur", quoi: "Un seul appui : « Remercier et demander la facture ». Allez voir aussi chez le client : sa traduction est arrivée.", prevenu: "Le traducteur, par e-mail.", fait: !!d.merci || !!d.facture, vers: dossier },
      { qui: "traducteur", titre: "Il facture en un clic", quoi: "Ses coordonnées sont déjà remplies : vérifiez-les, puis touchez « Envoyer ma facture ».", prevenu: "Les gérants.", fait: !!d.facture },
      { qui: "gerant", titre: "Il paie le traducteur", quoi: "Dans « Traducteurs à payer », ouvrez la facture, puis touchez « Noter payé ».", prevenu: "Le traducteur le voit dans son espace.", fait: !!d.regle, vers: "admin/outils/traducteurs" },
    ];
  }
  function html(d) {
    const es = etapes(d), ici = es.findIndex(e => !e.fait), finis = es.filter(e => e.fait).length;
    const ligne = (e, i) => { const [icone, role] = ROLES[e.qui]; return `<li class="${e.fait ? "fait" : i === ici ? "ici" : ""}"${i === ici ? ' aria-current="step"' : ""}>
        <span class="sim-n" aria-hidden="true">${e.fait ? ico("check") : i + 1}</span><div><p class="sim-t"><span class="sim-role ${e.qui}">${ico(icone)} ${role}</span> <strong>${e.titre}</strong>${e.fait ? `<span class="sr-only"> (fait)</span>` : ""}</p>
        ${i === ici ? `<p>${e.quoi}</p><p class="small muted">Prévenu : ${e.prevenu}</p><div class="btn-row"><button type="button" class="btn btn-primary btn-sm" data-sim="${i}">${ico("external-link")} Ouvrir comme ${role.toLowerCase()}</button>${e.papier ? `<button type="button" class="btn btn-ghost btn-sm" data-papier="${i}">${ico("download")} ${e.papier[0]}</button>` : ""}</div>` : ""}</div></li>`; };
    // Seule l'étape en cours est ouverte ; le reste est rangé
    const range = (cle, titre, garde) => { const l = es.map((e, i) => garde(e, i) ? ligne(e, i) : "").join(""); return l ? `<details class="sim-plus" data-range="${cle}"><summary>${titre}</summary><ol class="sim">${l}</ol></details>` : ""; };
    return `<p class="sim-etat" role="status"><strong>${ici < 0 ? "Simulation terminée." : `Étape ${ici + 1} sur ${es.length}`}</strong> ${ici < 0 ? "Vous avez vu tout le chemin." : `<span class="muted">${finis} faite${finis > 1 ? "s" : ""}</span>`}</p>
      ${["annulée", "refusée"].includes(d.trad_statut) ? `<p class="small">La demande a été arrêtée. Le conseiller peut choisir de nouveau un traducteur, ou touchez « Recommencer ».</p>` : ""}
      ${d.prix ? `<p class="small sim-prix">Traducteur : <strong>${euros(d.prix)}</strong> · Client : <strong>${euros(d.client)}</strong> · Pour l'agence : <strong>${euros(d.client - d.prix)}</strong></p>` : ""}
      ${ici < 0 ? "" : `<ol class="sim">${ligne(es[ici], ici)}</ol>`}
      ${range("faites", `Voir ce qui est fait (${finis})`, e => e.fait)}${range("suite", "Voir la suite", (e, i) => !e.fait && i !== ici)}
      ${d.chat ? `<div class="btn-row"><a class="btn btn-ghost btn-sm" href="#/admin/chat/${esc(d.chat)}">${ico("eye")} Regarder le dossier comme administrateur</a></div>` : ""}
      ${d.chat && d.statut === "ouvert" && d.suivi ? `<div class="sim-24"><p><strong>Et si le conseiller ne répond pas ?</strong> Le dossier est suivi par ${esc(d.suivi)}. ${d.relais ? "Un collègue peut maintenant prendre le relais : ouvrez le gérant de test, la liste « À reprendre » est en haut de ses demandes." : "Faites comme si 24 heures étaient passées : toute l'équipe de test est prévenue, avec le nom de celui qui suivait le dossier."}</p>
        ${d.relais ? `<button type="button" class="btn btn-ghost btn-sm" data-gerant>${ico("shield-check")} Ouvrir comme gérant</button>` : `<button type="button" class="btn btn-ghost btn-sm" data-24h>${ico("alarm-clock")} Passer 24 heures</button>`}</div>` : ""}`;
  }
  function ouvrir(b, e) {
    if (e.qui === "traducteur") return ControleTrad.entrer(b);
    b.dataset.test = e.qui; ouvrirTest(b, e.vers);
  }
  function afficher(box) {
    box.innerHTML = `<div class="card team-card"><h3 style="margin-top:0">${ico("flask-conical")} Simulation complète d'une traduction</h3>
      <p class="small muted" style="margin:0 0 10px">Jouez chaque personne à son tour, comme pour un vrai travail. Chacune s'ouvre dans son onglet. Revenez ici pour l'étape suivante. Vous seul voyez ces essais : ni l'équipe, ni les clients, ni les vrais traducteurs. Aucun vrai argent.</p>
      <div data-vue><p class="small muted">Chargement…</p></div>
      <h4 style="margin:22px 0 4px">Qui a été prévenu ?</h4>
      <p class="small muted" style="margin:0 0 8px">Toutes les alertes des comptes de test. En vrai, vous n'en recevez aucune : elles vont au conseiller et aux gérants.</p>
      <div id="testJournal" aria-live="polite"><p class="small muted">Chargement…</p></div>
      <details class="sim-plus"><summary>Ouvrir un compte de test sans suivre les étapes</summary><div class="btn-row">
        <button type="button" class="btn btn-ghost btn-sm" data-test="client">${ico("user-round")} Client</button><button type="button" class="btn btn-ghost btn-sm" data-test="conseiller">${ico("headset")} Conseiller</button>
        <button type="button" class="btn btn-ghost btn-sm" data-test="gerant">${ico("shield-check")} Gérant</button></div></details>
      <button type="button" class="btn btn-ghost btn-sm" data-zero style="margin-top:12px">${ico("rotate-ccw")} Recommencer la simulation</button>
      <details class="sim-plus" data-effacer><summary>Effacer mes conversations de test</summary><div data-essais><p class="small muted">Chargement…</p></div></details></div>`;
    const vue = box.querySelector("[data-vue]"); let vu = "";
    const lire = async () => {
      const d = await rpc("test_simulation"), s = JSON.stringify(d);
      if (!vue.isConnected || s === vu) return; // rien de neuf : on ne redessine pas sous le doigt
      const ouv = [...vue.querySelectorAll("[data-range][open]")].map(x => x.dataset.range);
      vu = s; vue.innerHTML = html(d); ouv.forEach(k => vue.querySelector(`[data-range="${k}"]`)?.setAttribute("open", "")); if (window.lucide) lucide.createIcons();
      const es = etapes(d);
      vue.querySelectorAll("[data-sim]").forEach(b => b.onclick = () => ouvrir(b, es[b.dataset.sim]));
      vue.querySelectorAll("[data-papier]").forEach(b => b.onclick = () => es[b.dataset.papier].papier[1]());
      const g = vue.querySelector("[data-gerant]"); if (g) g.onclick = () => ouvrir(g, { qui: "gerant", vers: "admin/chat" });
      const h = vue.querySelector("[data-24h]"); if (h) h.onclick = agir(h, async () => { await rpc("test_24h"); toast("24 heures ont passé : l'équipe de test est prévenue"); await lire(); });
    };
    box.querySelectorAll("[data-test]").forEach(b => b.onclick = () => ouvrirTest(b));
    const z = box.querySelector("[data-zero]");
    z.onclick = agir(z, async () => { if (!confirm("Recommencer ? Les dossiers de test en cours sont clôturés et la liste des alertes est vidée. Vos vrais dossiers ne changent pas.")) return; await rpc("test_recommencer"); await lire(); toast("La simulation repart de l'étape « Client »"); });
    // Effacer pour de bon : fichiers d'abord, puis la conversation. La base refuse tout ce qui n'est pas un test
    const ef = box.querySelector("[data-effacer]"), liste = ef.querySelector("[data-essais]");
    const vider = async (x) => {
      const coffre = x.id ? "chat" : "partenaires";
      if (x.fichiers.length) { const { error } = await sb.storage.from(coffre).remove(x.fichiers); if (error) throw error; }
      await rpc("test_effacer", { p_id: x.id });
    };
    const essais = async () => {
      const d = await rpc("test_conversations"), xs = d.dossiers.map(x => ({ ...x, titre: x.sujet }));
      if (d.traducteur.messages) xs.push({ ...d.traducteur, id: null, titre: "Discussion avec le traducteur de test" });
      const nb = (x) => `${x.messages} message${x.messages > 1 ? "s" : ""}${x.fichiers.length ? `, ${x.fichiers.length} fichier${x.fichiers.length > 1 ? "s" : ""}` : ""}`;
      liste.innerHTML = xs.length ? `<p class="small muted" style="margin:0">Effacées aussi chez le client, le conseiller et le traducteur de test, sans retour possible. Vos vrais dossiers ne sont jamais touchés.</p>
        <ul class="sim-essais">${xs.map((x, i) => `<li><span><strong>${esc(x.titre)}</strong><span class="small muted">${x.created_at ? new Date(x.created_at).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) + " · " : ""}${nb(x)}</span></span><button type="button" class="btn btn-ghost btn-sm" data-ef="${i}" aria-label="Effacer ${esc(x.titre)}">${ico("trash-2")} Effacer</button></li>`).join("")}</ul>
        ${xs.length > 1 ? `<button type="button" class="btn btn-ghost btn-sm" data-ef="tout">${ico("trash-2")} Tout effacer (${xs.length})</button>` : ""}` : `<p class="small muted">Aucune conversation de test.</p>`;
      if (window.lucide) lucide.createIcons();
      liste.querySelectorAll("[data-ef]").forEach(b => b.onclick = agir(b, async () => {
        const choix = b.dataset.ef === "tout" ? xs : [xs[b.dataset.ef]];
        if (!confirm(choix.length > 1 ? `Effacer définitivement ces ${choix.length} conversations de test ?` : `Effacer définitivement « ${choix[0].titre} » (test) ?`)) return;
        try { for (const x of choix) await vider(x); toast(choix.length > 1 ? "Conversations de test effacées" : "Conversation de test effacée"); }
        finally { await essais(); await lire().catch(() => {}); }
      }));
    };
    ef.addEventListener("toggle", () => { if (ef.open) essais().catch(e => { liste.innerHTML = `<p class="small">${esc(e.message)}</p>`; }); });
    lire().catch(e => { vue.innerHTML = `<p class="small">${esc(e.message)}</p>`; });
    const retour = () => { if (!box.isConnected) { clearInterval(m); document.removeEventListener("visibilitychange", retour); return; } if (!document.hidden) lire().catch(() => {}); };
    const m = setInterval(retour, 8000); document.addEventListener("visibilitychange", retour);
  }
  return { afficher };
})();
