/* =========================================================
   Ouverture du cabinet : horaires, congés, maintenance.
   - Côté client : avis « nous sommes fermés » (le client peut
     quand même écrire) ou page de maintenance.
   - Côté équipe : page « Ouverture » (gérants et administrateur ;
     la maintenance est réservée à l'administrateur).
   La base décide de tout (site_etat, set_horaires, set_maintenance).
   ========================================================= */
const Ouverture = (() => {
  const JOURS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
  let etat = null, quand = 0;
  async function lire(force) {
    if (!force && etat && Date.now() - quand < 5 * 60e3) return etat;
    try { const { data, error } = await sb.rpc("site_etat"); if (!error && data) { etat = data; quand = Date.now(); } } catch {}
    return etat;
  }
  const dateCourte = (d) => new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  const plages = (pl) => (pl || []).map(([a, b]) => a.replace(":", " h ") + " – " + b.replace(":", " h ")).join(", ");

  /* Réouverture dite simplement, à l'heure de Paris : « aujourd'hui à partir de 9 h »,
     « demain à partir de 14 h 30 », sinon « le mardi 29 décembre à partir de 9 h ».
     « À partir de » : on ne promet jamais au client qu'il sera traité à cette heure-là. */
  function repriseTexte(iso) {
    const t = new Date(iso); if (isNaN(t)) return "";
    const jourParis = (d) => d.toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
    const p = Object.fromEntries(new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(t).map(x => [x.type, x.value]));
    const heure = `à partir de ${Number(p.hour)} h${p.minute !== "00" ? " " + p.minute : ""}`;
    const maintenant = new Date(), demain = new Date(maintenant.getTime() + 864e5);
    if (jourParis(t) === jourParis(maintenant)) return `aujourd'hui ${heure}`;
    if (jourParis(t) === jourParis(demain)) return `demain ${heure}`;
    return "le " + t.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" }) + " " + heure;
  }

  /* ---- Côté client ---- */
  function avisHTML(e) {
    const cg = e.conge, auj = new Date().toISOString().slice(0, 10);
    const enConge = cg && cg.debut <= auj && cg.fin >= auj;
    const titre = enConge ? `Nous sommes en congés jusqu'au ${dateCourte(cg.fin)} inclus` : "Nous sommes fermés en ce moment";
    return `<div class="ouv-avis" role="status">${ico("moon")}<p><strong>${esc(titre)}.</strong> Vous pouvez quand même nous écrire et envoyer vos documents : rien n'est perdu.${e.reprise ? ` <strong>Nous rouvrons ${esc(repriseTexte(e.reprise))}.</strong>` : ""} <span>Nous répondons à chacun son tour : après l'ouverture, la réponse peut prendre un peu de temps.</span></p></div>`;
  }
  // Congés à venir dans les 15 jours : on prévient à l'avance
  function prochainHTML(e) {
    const cg = e.conge; if (!cg) return "";
    const auj = new Date(), deb = new Date(cg.debut + "T00:00:00");
    if (deb <= auj || deb - auj > 15 * 864e5) return "";
    return `<div class="ouv-avis ouv-futur" role="status">${ico("calendar-days")}<p><strong>Nous serons en congés du ${esc(dateCourte(cg.debut))} au ${esc(dateCourte(cg.fin))} inclus.</strong> <span>Vous pourrez nous écrire pendant ce temps. À notre retour, nous répondrons à chacun son tour.</span></p></div>`;
  }
  function pageMaintenance(app, e) {
    app.innerHTML = `<section class="ouv-maint">${ico("wrench")}<h1>Site en maintenance</h1>
      <p>${esc(e.message || "Nous améliorons le site. Revenez dans un petit moment, merci de votre patience.")}</p></section>`;
  }
  async function client() {
    const e = await lire(true); if (!e) return;
    window.PD_MAINT = !!e.maintenance && !Store.isStaff();
    const app = document.getElementById("app");
    document.querySelector(".ouv-bande")?.remove();
    if (window.PD_MAINT) { pageMaintenance(app, e); return; }
    const html = !e.ouvert ? avisHTML(e) : prochainHTML(e);
    if (html) app.insertAdjacentHTML("beforebegin", `<div class="ouv-bande wrap">${html}</div>`);
  }

  /* ---- Côté équipe : page « Ouverture » ---- */
  async function pane(el) {
    el.innerHTML = `<div class="card"><p class="muted">Chargement…</p></div>`;
    const [e, cgs] = await Promise.all([lire(true), sb.from("conges").select("*").order("debut").then(r => r.data || [])]);
    if (!e) { el.innerHTML = `<div class="card empty">Les réglages d'ouverture n'ont pas pu être chargés.</div>`; return; }
    const admin = Store.isAdmin(), auj = new Date().toISOString().slice(0, 10);
    const h = e.horaires || {};
    const ligne = (i) => { const pl = h[String(i + 1)] || [], [p1, p2] = [pl[0] || ["", ""], pl[1] || ["", ""]];
      return `<tr data-j="${i + 1}"><th scope="row">${JOURS[i]}</th>
        <td><label class="ouv-ferme"><input type="checkbox" data-ferme ${pl.length ? "" : "checked"}> Fermé</label></td>
        <td class="ouv-pl"><input type="time" data-a="0" value="${esc(p1[0])}" aria-label="${JOURS[i]}, ouverture"> à <input type="time" data-b="0" value="${esc(p1[1])}" aria-label="${JOURS[i]}, fermeture"></td>
        <td class="ouv-pl"><input type="time" data-a="1" value="${esc(p2[0])}" aria-label="${JOURS[i]}, réouverture après la pause"> à <input type="time" data-b="1" value="${esc(p2[1])}" aria-label="${JOURS[i]}, fermeture du soir"></td></tr>`; };
    el.innerHTML = `
      <div class="notice ${e.ouvert ? "ok" : ""}" style="margin-bottom:16px">${ico(e.ouvert ? "door-open" : "moon")}<span>${e.ouvert ? "<strong>Ouvert en ce moment.</strong>" : `<strong>Fermé en ce moment.</strong> Les clients voient un avis et reçoivent une réponse automatique.${e.reprise_txt ? " Réouverture : " + esc(e.reprise_txt) + "." : ""}`}
        Pendant la fermeture, les alertes ne sonnent pas ; à la réouverture, tout ce qui attend revient.</span></div>
      <form class="card stack" id="ouvH">
        <h3 style="margin:0">${ico("clock")} Horaires d'ouverture</h3>
        <p class="small muted" style="margin:0">Une ou deux plages par jour (par exemple 9 h – 12 h 30 puis 14 h – 18 h). Heure de Paris.</p>
        <div class="table-wrap"><table class="ouv-table"><thead><tr><th>Jour</th><th></th><th>Matin ou journée</th><th>Après-midi <span class="muted">(facultatif)</span></th></tr></thead>
          <tbody>${JOURS.map((_, i) => ligne(i)).join("")}</tbody></table></div>
        <div><button class="btn btn-primary">${ico("save")} Enregistrer les horaires</button></div>
      </form>
      <div class="card stack" style="margin-top:16px">
        <h3 style="margin:0">${ico("calendar-days")} Congés et fermetures exceptionnelles</h3>
        ${cgs.length ? `<ul class="ouv-conges">${cgs.map(c => `<li class="${c.fin < auj ? "passe" : ""}"><span><strong>Du ${esc(dateCourte(c.debut))} au ${esc(dateCourte(c.fin))}</strong>${c.motif ? " · " + esc(c.motif) : ""}${c.fin < auj ? ' <span class="badge">passé</span>' : ""}</span>
          <button type="button" class="btn btn-ghost btn-sm" data-del-cg="${c.id}">${ico("trash-2")} Retirer</button></li>`).join("")}</ul>` : `<p class="small muted" style="margin:0">Aucun congé noté.</p>`}
        <form class="ouv-add" id="ouvC" novalidate>
          <div class="field"><label for="cgD">Premier jour fermé</label><input type="date" id="cgD" required min="${auj}"></div>
          <div class="field"><label for="cgF">Dernier jour fermé</label><input type="date" id="cgF" required min="${auj}"></div>
          <div class="field"><label for="cgM">Motif <span class="muted">(facultatif)</span></label><input id="cgM" maxlength="120" placeholder="Congés de fin d'année"></div>
          <button class="btn btn-primary">${ico("plus")} Ajouter</button>
        </form>
        <p class="small muted" style="margin:0">Les clients sont prévenus 15 jours avant, puis voient l'avis pendant les congés.</p>
      </div>
      ${admin ? `<form class="card stack" id="ouvM" style="margin-top:16px">
        <h3 style="margin:0">${ico("wrench")} Maintenance du site <span class="badge">administrateur</span></h3>
        <p class="small muted" style="margin:0">Le site des clients est remplacé par une page « Site en maintenance ». L'espace conseiller reste ouvert.</p>
        <div class="field"><label for="mMsg">Message affiché <span class="muted">(facultatif)</span></label><input id="mMsg" maxlength="500" value="${esc(e.message || "")}" placeholder="Nous améliorons le site. Revenez dans un petit moment."></div>
        <div>${e.maintenance
          ? `<span class="badge warn">Maintenance en cours</span> <button class="btn btn-primary" data-m="0">${ico("play")} Remettre le site en ligne</button>`
          : `<button class="btn btn-ghost" data-m="1">${ico("pause")} Mettre le site en maintenance</button>`}</div>
      </form>` : ""}`;
    const $ = (s) => el.querySelector(s), reload = () => pane(el);
    el.querySelectorAll("tr[data-j]").forEach(tr => {
      const sync = () => tr.querySelectorAll("input[type=time]").forEach(i => i.disabled = tr.querySelector("[data-ferme]").checked);
      tr.querySelector("[data-ferme]").onchange = () => { sync(); const a = tr.querySelector('[data-a="0"]'), b = tr.querySelector('[data-b="0"]'); if (!a.value && !a.disabled) { a.value = "09:00"; b.value = "18:00"; } };
      sync();
    });
    $("#ouvH").onsubmit = async (ev) => {
      ev.preventDefault();
      const p = {};
      for (const tr of el.querySelectorAll("tr[data-j]")) {
        const j = tr.dataset.j, pl = [];
        if (!tr.querySelector("[data-ferme]").checked) for (const k of [0, 1]) {
          const a = tr.querySelector(`[data-a="${k}"]`).value, b = tr.querySelector(`[data-b="${k}"]`).value;
          if (!a && !b) continue;
          if (!a || !b || b <= a) { toast(`${JOURS[j - 1]} : l'heure de fermeture doit venir après l'heure d'ouverture`); return; }
          pl.push([a, b]);
        }
        if (pl.length === 2 && pl[1][0] < pl[0][1]) { toast(`${JOURS[j - 1]} : l'après-midi doit commencer après la fin du matin`); return; }
        p[j] = pl;
      }
      const { error } = await sb.rpc("set_horaires", { p });
      if (error) { toast(error.message); return; }
      toast("Horaires enregistrés"); reload();
    };
    $("#ouvC").onsubmit = async (ev) => {
      ev.preventDefault();
      const debut = $("#cgD").value, fin = $("#cgF").value, motif = $("#cgM").value.trim() || null;
      if (!debut || !fin) { toast("Indiquez le premier et le dernier jour"); return; }
      if (fin < debut) { toast("Le dernier jour doit venir après le premier"); return; }
      const { error } = await sb.from("conges").insert({ debut, fin, motif });
      if (error) { toast("Ajout impossible : " + error.message); return; }
      toast("Congés ajoutés"); reload();
    };
    el.querySelectorAll("[data-del-cg]").forEach(b => b.onclick = async () => {
      if (!confirm("Retirer ces congés ?")) return;
      const { error } = await sb.from("conges").delete().eq("id", b.dataset.delCg);
      if (error) { toast(error.message); return; }
      toast("Congés retirés"); reload();
    });
    el.querySelector("[data-m]")?.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const on = ev.currentTarget.dataset.m === "1";
      if (on && !confirm("Mettre le site des clients en maintenance ?\n\nLes clients ne pourront plus l'utiliser jusqu'à ce que vous le remettiez en ligne.")) return;
      const { error } = await sb.rpc("set_maintenance", { p_on: on, p_msg: $("#mMsg").value });
      if (error) { toast(error.message); return; }
      toast(on ? "Site en maintenance" : "Site remis en ligne"); reload();
    });
  }

  return { lire, client, pane, plages };
})();
