/* =========================================================
   Rendez-vous téléphonique (dans la conversation)
   - Le conseiller propose 1 à 5 disponibilités (jour + plage d'heures).
   - Le client choisit un créneau de 30 min et confirme son numéro.
   - Le conseiller l'appelle en numéro masqué (#31#).
   Heures toujours à l'heure de Paris.
   ========================================================= */
const Appel = (() => {
  const TZ = "Europe/Paris";
  const T = (s) => (typeof I18n !== "undefined" ? I18n.t(s) : s);
  const loc = () => (typeof LOC === "function" ? LOC() : "fr-FR");
  const pad = (n) => String(n).padStart(2, "0");

  /* Instant (ms) correspondant à « jour + heure » à Paris */
  function parisTs(day, t) {
    const [y, mo, d] = day.split("-").map(Number), [h, mi] = t.split(":").map(Number);
    const utc = Date.UTC(y, mo - 1, d, h, mi);
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(new Date(utc)).map(x => [x.type, x.value]));
    const vu = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
    return utc - (vu - utc);
  }
  /* Créneaux de 30 min d'une plage : {from:"10:00", to:"12:00"} → 10:00, 10:30, 11:00, 11:30 */
  function slots30(s) {
    const out = [];
    let [h, m] = s.from.split(":").map(Number);
    const [eh, em] = s.to.split(":").map(Number);
    while (h * 60 + m < eh * 60 + em) { out.push(pad(h) + ":" + pad(m)); m += 30; if (m >= 60) { h++; m -= 60; } }
    return out;
  }
  const libJour = (day) => new Date(parisTs(day, "12:00")).toLocaleDateString(loc(), { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
  const libHeure = (t) => new Date(parisTs("2026-01-15", t)).toLocaleTimeString(loc(), { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
  const libQuand = (iso) => {
    const d = new Date(iso);
    return { jour: d.toLocaleDateString(loc(), { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }), heure: d.toLocaleTimeString(loc(), { timeZone: TZ, hour: "2-digit", minute: "2-digit" }) };
  };
  const propre = (p) => String(p || "").replace(/[^\d+]/g, "");
  const telLink = (p) => "tel:%2331%23" + propre(p); // #31# = numéro masqué
  const telAffiche = (p) => { const x = propre(p); return /^0\d{9}$/.test(x) ? x.replace(/(\d{2})(?=\d)/g, "$1 ") : x; };
  const futur = (day, t) => parisTs(day, t) > Date.now() + 15 * 60e3;

  // État de l'écran du client (créneau touché, changement en cours), par proposition
  const ui = new Map();

  /* ---------- La carte ---------- */
  function card(o, staff) {
    if (!o) return "";
    const titre = `<span class="pay-kind small">${ico("phone")} ${staff ? "Rendez-vous téléphonique" : esc(T("Rendez-vous téléphonique"))}</span>`;
    if (o.status === "annulé")
      return `<div class="pay-card call-card" data-call="${esc(o.id)}">${titre}<span class="pay-state muted">${ico("circle-x")} ${staff ? "Rendez-vous annulé" : esc(T("Rendez-vous annulé"))}</span></div>`;
    const q = o.call_at ? libQuand(o.call_at) : null;
    const passe = o.call_at && new Date(o.call_at) < Date.now() - 30 * 60e3;

    if (staff) {
      let corps;
      if (o.status === "choisi") {
        corps = `<span class="pay-state ok">${ico("calendar-check")} Appel prévu le ${esc(q.jour)} à ${esc(q.heure)}</span>
          <span class="small">Numéro du client : <strong dir="ltr">${esc(telAffiche(o.phone))}</strong></span>
          <div class="pay-acts"><a class="btn btn-primary btn-sm" href="${telLink(o.phone)}">${ico("phone-outgoing")} Appeler (numéro masqué)</a>
          ${passe ? "" : `<button type="button" class="btn btn-ghost btn-sm danger" data-call-cancel="${esc(o.id)}">${ico("x")} Annuler</button>`}</div>
          <span class="small muted">Sur ordinateur : composez #31# puis le numéro depuis votre téléphone.</span>`;
      } else {
        corps = `<span class="small pay-label">Disponibilités proposées :</span>
          <ul class="call-dispo small">${o.slots.map(s => `<li>${esc(libJour(s.day))}, ${esc(libHeure(s.from))} – ${esc(libHeure(s.to))}</li>`).join("")}</ul>
          <span class="pay-state warn">${ico("clock")} En attente : le client n'a pas encore choisi</span>
          <div class="pay-acts"><button type="button" class="btn btn-ghost btn-sm danger" data-call-cancel="${esc(o.id)}">${ico("x")} Annuler la proposition</button></div>`;
      }
      return `<div class="pay-card call-card${o.status === "choisi" ? " paid" : ""}" data-call="${esc(o.id)}">${titre}${corps}</div>`;
    }

    // ----- Client -----
    const st = ui.get(o.id) || {};
    let corps;
    if (o.status === "choisi" && !st.change) {
      corps = `<span class="pay-state ok">${ico("calendar-check")} ${esc(T("Votre conseiller vous appellera le {jour} à {heure}.").replace("{jour}", q.jour).replace("{heure}", q.heure))}</span>
        <span class="small">${esc(T("L'appel arrivera en numéro masqué."))}</span>
        ${passe ? "" : `<div class="pay-acts"><button type="button" class="btn btn-ghost btn-sm" data-call-change="${esc(o.id)}">${ico("calendar-clock")} ${esc(T("Changer de créneau"))}</button></div>`}`;
    } else if (st.pick) {
      const [day, t] = st.pick;
      const me = (typeof Store !== "undefined" && Store.me()) || {};
      corps = `<span class="pay-state ok">${ico("calendar")} ${esc(libJour(day))}, ${esc(libHeure(t))}</span>
        <label class="field call-tel"><span>${esc(T("Votre numéro de téléphone"))}</span>
          <input type="tel" inputmode="tel" autocomplete="tel" dir="ltr" maxlength="20" data-call-tel value="${esc(o.phone || me.phone || "")}"></label>
        <span class="small muted">${esc(T("Votre conseiller appellera ce numéro. L'appel arrivera en numéro masqué."))}</span>
        <div class="pay-acts"><button type="button" class="btn btn-primary btn-sm" data-call-ok="${esc(o.id)}">${ico("check")} ${esc(T("Confirmer"))}</button>
        <button type="button" class="btn btn-ghost btn-sm" data-call-back="${esc(o.id)}">${esc(T("Retour"))}</button></div>`;
    } else {
      const jours = o.slots.map(s => ({ s, h: slots30(s).filter(t => futur(s.day, t)) })).filter(x => x.h.length);
      corps = jours.length
        ? `<span class="small pay-label">${esc(T("Choisissez le jour et l'heure qui vous arrangent : votre conseiller vous appellera."))}</span>
          ${jours.map(({ s, h }) => `<div class="call-jour"><strong class="small">${esc(libJour(s.day))}</strong>
            <div class="call-heures">${h.map(t => `<button type="button" class="call-h" data-call-pick="${esc(o.id)}|${esc(s.day)}|${esc(t)}">${esc(libHeure(t))}</button>`).join("")}</div></div>`).join("")}
          ${st.change ? `<div class="pay-acts"><button type="button" class="btn btn-ghost btn-sm" data-call-back="${esc(o.id)}">${esc(T("Retour"))}</button></div>` : ""}`
        : `<span class="pay-state muted">${ico("clock")} ${esc(T("Ces disponibilités sont passées. Écrivez à votre conseiller pour en avoir d'autres."))}</span>`;
    }
    return `<div class="pay-card call-card call-client${o.status === "choisi" && !st.change ? " paid" : ""}" data-call="${esc(o.id)}" translate="no">${titre}${corps}</div>`;
  }

  /* ---------- Actions sur les cartes ---------- */
  function wire(root, c, reload) {
    const redraw = (id) => {
      const el = root.querySelector(`[data-call="${CSS.escape(id)}"]`);
      if (el) { el.outerHTML = card(c.callOffers[id], false); wire(root, c, reload); }
    };
    root.querySelectorAll("[data-call-pick]").forEach(b => b.onclick = () => {
      const [id, day, t] = b.dataset.callPick.split("|");
      ui.set(id, { ...(ui.get(id) || {}), pick: [day, t] }); redraw(id);
      root.querySelector(`[data-call="${CSS.escape(id)}"] [data-call-tel]`)?.focus();
    });
    root.querySelectorAll("[data-call-back]").forEach(b => b.onclick = () => {
      const id = b.dataset.callBack, st = ui.get(id) || {};
      ui.set(id, st.pick ? { change: st.change } : {}); redraw(id);
    });
    root.querySelectorAll("[data-call-change]").forEach(b => b.onclick = () => { ui.set(b.dataset.callChange, { change: true }); redraw(b.dataset.callChange); });
    root.querySelectorAll("[data-call-ok]").forEach(b => b.onclick = async () => {
      const id = b.dataset.callOk, st = ui.get(id) || {};
      const tel = propre(b.closest("[data-call]").querySelector("[data-call-tel]").value);
      if (!/^\+?\d{9,15}$/.test(tel)) { toast(T("Indiquez un numéro de téléphone valide")); return; }
      b.disabled = true;
      const { error } = await sb.rpc("call_choose", { p_offer: id, p_day: st.pick[0], p_time: st.pick[1], p_phone: tel });
      if (error) { console.error(error); toast(T(error.message.length < 120 ? error.message : "Choix impossible pour le moment, réessayez")); b.disabled = false; return; }
      ui.delete(id); toast(T("C'est noté : votre conseiller vous appellera.")); reload(true);
    });
    root.querySelectorAll("[data-call-cancel]").forEach(b => b.onclick = async () => {
      if (!confirm("Annuler ce rendez-vous téléphonique ? Le client sera prévenu dans la conversation.")) return;
      b.disabled = true;
      const { error } = await sb.rpc("call_cancel", { p_offer: b.dataset.callCancel });
      if (error) { toast(error.message.length < 120 ? error.message : "Annulation impossible pour le moment"); b.disabled = false; return; }
      toast("Rendez-vous annulé : le client est prévenu"); reload(true);
    });
  }

  /* ---------- Panneau du conseiller : proposer des disponibilités ---------- */
  const auj = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const heures = () => { const o = []; for (let h = 7; h <= 21; h++) { o.push(pad(h) + ":00"); if (h < 21) o.push(pad(h) + ":30"); } return o; };
  const ligne = (i, v = {}) => `<div class="call-ligne" data-call-row>
      <label class="field"><span>Jour</span><input type="date" data-call-day min="${auj()}" value="${esc(v.day || "")}"></label>
      <label class="field"><span>De</span><select data-call-from>${heures().map(h => `<option${h === (v.from || "10:00") ? " selected" : ""}>${h}</option>`).join("")}</select></label>
      <label class="field"><span>À</span><select data-call-to>${heures().map(h => `<option${h === (v.to || "12:00") ? " selected" : ""}>${h}</option>`).join("")}</select></label>
      ${i ? `<button type="button" class="btn btn-ghost btn-sm" data-call-del aria-label="Retirer ce jour">${ico("trash-2")}</button>` : `<span class="call-vide"></span>`}</div>`;
  const panel = () => `<button type="button" class="btn btn-ghost chat-photo" data-call-open aria-label="Proposer un rendez-vous téléphonique" aria-expanded="false" aria-controls="callPanel" title="Proposer un appel">${ico("phone")}</button>
    <div class="tpl-panel call-panel" id="callPanel" role="dialog" aria-label="Proposer un rendez-vous téléphonique" hidden>
      <div class="tpl-head"><strong>Proposer un appel</strong><button type="button" class="btn btn-ghost btn-sm" data-call-x aria-label="Fermer">${ico("x")}</button></div>
      <p class="small muted">Indiquez vos disponibilités (5 jours au plus). Le client choisira un créneau de 30 minutes, puis vous l'appellerez en numéro masqué. Vous recevrez un rappel 12 h, 1 h et 15 min avant.</p>
      <div data-call-rows>${ligne(0)}</div>
      <button type="button" class="btn btn-ghost btn-sm" data-call-add>${ico("plus")} Ajouter un jour</button>
      <button type="button" class="btn btn-primary" data-call-send>${ico("send")} Voir l'aperçu et envoyer</button>
    </div>`;

  function wirePanel(f, c, reload, apercu) {
    const btn = f.querySelector("[data-call-open]"), p = f.querySelector(".call-panel");
    if (!btn || !p) return;
    const open = (on) => { p.hidden = !on; btn.setAttribute("aria-expanded", on); if (on) p.querySelector("[data-call-day]")?.focus(); };
    btn.onclick = () => { f.querySelectorAll(".tpl-panel").forEach(x => { if (x !== p) x.hidden = true; }); open(p.hidden); };
    p.querySelector("[data-call-x]").onclick = () => { open(false); btn.focus(); };
    p.onkeydown = (e) => { if (e.key === "Escape") { open(false); btn.focus(); } };
    const rows = p.querySelector("[data-call-rows]");
    const wireDel = () => rows.querySelectorAll("[data-call-del]").forEach(b => b.onclick = () => { b.closest("[data-call-row]").remove(); p.querySelector("[data-call-add]").hidden = false; });
    p.querySelector("[data-call-add]").onclick = (e) => {
      const n = rows.children.length; if (n >= 5) return;
      rows.insertAdjacentHTML("beforeend", ligne(n)); wireDel();
      if (n + 1 >= 5) e.currentTarget.hidden = true;
      rows.lastElementChild.querySelector("[data-call-day]").focus();
    };
    p.querySelector("[data-call-send]").onclick = async (e) => {
      const b = e.currentTarget;
      const slots = [...rows.querySelectorAll("[data-call-row]")].map(r => ({ day: r.querySelector("[data-call-day]").value, from: r.querySelector("[data-call-from]").value, to: r.querySelector("[data-call-to]").value }));
      if (slots.some(s => !s.day)) { toast("Choisissez le jour de chaque disponibilité"); return; }
      if (slots.some(s => s.from >= s.to)) { toast("L'heure de fin doit être après l'heure de début"); return; }
      if (slots.some(s => !slots30(s).some(t => futur(s.day, t)))) { toast("Une des disponibilités est déjà passée"); return; }
      slots.sort((a, b2) => (a.day + a.from).localeCompare(b2.day + b2.from));
      const fake = { id: "apercu", status: "proposé", slots };
      const ok = await apercu({ titre: "Aperçu du rendez-vous téléphonique", intro: "Voici ce que le client va voir : il touche le créneau qui l'arrange, puis confirme son numéro.",
        html: card(fake, false).replace(/data-call-pick=/g, "disabled data-x="), ok: "Envoyer la proposition" });
      if (!ok) return;
      b.disabled = true;
      const { error } = await sb.rpc("call_offer", { p_chat: c.id, p_slots: slots });
      b.disabled = false;
      if (error) { console.error(error); toast(error.message.length < 120 ? error.message : "Proposition non envoyée"); return; }
      open(false); toast("Proposition d'appel envoyée au client"); reload(true);
    };
  }

  /* ---------- Messages liés (choix du client, annulation) ---------- */
  function note(m, staff) {
    if (staff) return null; // le conseiller lit le message tel quel
    return m.from_staff ? T("Le rendez-vous téléphonique est annulé.") : T("Vous avez choisi votre créneau d'appel.");
  }

  return { card, wire, panel, wirePanel, note, slots30, telLink, parisTs, libQuand };
})();
