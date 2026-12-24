/* =========================================================
   Conseiller choisi par le client, avec un QR code affiché en boutique.
   - Client : #/avec/<code> → « Votre conseillère : Nadia » ; ses demandes vont à cette personne.
   - Équipe : chaque conseiller imprime son affiche ; gérants et administrateur, celle de tous.
   La base (supabase/conseiller-choisi.sql) décide qui voit la demande, et l'ouvre à tous
   si elle reste sans réponse ou si le client demande un autre conseiller.
   ========================================================= */
const Choix = (() => {
  const CLE = "pd_avec", CODE = /^[0-9a-f]{12}$/;
  const lire = () => { try { const o = JSON.parse(localStorage.getItem(CLE)); return o && CODE.test(o.code) && Date.now() - o.t < 180 * 864e5 ? o : null; } catch { return null; } };
  const garder = (o) => { try { o ? localStorage.setItem(CLE, JSON.stringify(o)) : localStorage.removeItem(CLE); } catch { /* navigation privée */ } };
  const icones = () => window.lucide && lucide.createIcons();

  /* ---------- Client ---------- */
  async function page(el, code) {
    const cadre = (h) => { el.innerHTML = `<div class="page-body" style="padding-top:24px"><div class="card chat-gate">${h}</div></div>`; icones(); }, ici = location.hash;
    const absent = () => cadre(`<span class="tile-ico">${ico("users-round")}</span><h1>Ce conseiller n'est pas disponible</h1><p>Un autre conseiller peut vous aider.</p><div class="btn-row"><a class="btn btn-primary" href="#/chat/nouveau">${ico("message-circle")} Écrire à un conseiller</a></div>`);
    if (!CODE.test(code || "")) return absent();
    cadre(`<p class="muted">Chargement…</p>`);
    const { data, error } = await sb.rpc("conseiller_par_code", { p_code: code });
    if (location.hash !== ici) return;
    if (error) { cadre(`<h1>Connexion impossible</h1><p>Vérifiez votre réseau, puis réessayez.</p><button type="button" class="btn btn-primary">Réessayer</button>`); el.querySelector("button").onclick = () => page(el, code); return; }
    if (!data) { if (lire()?.code === code) garder(null); return absent(); }
    garder({ code, nom: data.nom, t: Date.now(), neuf: 1 });
    cadre(`<span class="tile-ico">${ico("user-round-check")}</span><p class="muted" style="margin:0">${data.femme ? "Votre conseillère" : "Votre conseiller"}</p><h1 translate="no">${esc(data.nom)}</h1>
      <p>Votre demande arrivera directement à cette personne. Vous pourrez demander un autre conseiller à tout moment.</p>
      <div class="btn-row"><a class="btn btn-primary" href="#/chat/nouveau">${ico("message-circle")} Écrire ma demande</a></div>`);
  }
  // Rappel au-dessus d'une nouvelle demande (et de la connexion)
  const rappel = () => { const o = lire(); return o ? `<div class="notice choix-rappel">${ico("user-round-check")}<p><span>Votre conseiller :</span> <strong translate="no">${esc(o.nom)}</strong><br><button type="button" class="linklike" data-choix-non>Je préfère n'importe quel conseiller</button></p></div>` : ""; };
  const brancherRappel = (el) => el.querySelectorAll("[data-choix-non]").forEach(b => b.onclick = () => { garder(null); b.closest(".choix-rappel").remove(); });
  // Vient d'arriver par le QR code : on ouvre une nouvelle demande plutôt que l'ancienne conversation
  const vientDuCode = () => { const o = lire(); if (!o?.neuf) return false; delete o.neuf; garder(o); return true; };

  /* ---------- Équipe : les affiches ---------- */
  async function affiches() {
    const g = Store.isGerant(), moi = Store.s.user, { fenetre } = Traduction.outils;
    let gens = [{ id: moi, first_name: Store.me().first, active: true }];
    if (g) { // relu à chaque ouverture : un conseiller qui vient d'être ajouté y est déjà
      const [eq, tests] = await Promise.all([sb.rpc("staff_directory"), Store.me()?.test ? { data: [] } : sb.from("profiles").select("id").eq("test", true).in("role", ["conseiller", "gerant"])]);
      if (eq.error || tests.error) return toast("La liste n'a pas pu être chargée : réessayez");
      const faux = new Set((tests.data || []).map(t => t.id)); // comptes de test : jamais dans la vraie liste
      gens = (eq.data || []).filter(p => !faux.has(p.id)).sort((a, b) => (b.id === moi) - (a.id === moi) || b.active - a.active || (a.first_name || "").localeCompare(b.first_name || ""));
    }
    const f = fenetre(`<div class="stack"><h3>${g ? "QR code de chaque conseiller" : "Mon QR code"}</h3>
      <p style="margin:0">Le client qui le scanne écrit directement à ce conseiller. Les autres conseillers ne voient pas sa demande.</p>
      <ul class="dv-liste choix-liste">${gens.map(p => `<li><strong>${esc(p.first_name || "Conseiller")}${g && p.id === moi ? " (vous)" : ""}</strong>${p.active ? `<button type="button" class="btn btn-primary btn-sm" data-affiche="${esc(p.id)}">${ico("printer")} Voir et imprimer</button>` : `<span class="small muted">Compte désactivé : à réactiver dans « Équipe »</span>`}</li>`).join("") || `<li>Aucun conseiller.</li>`}</ul>
      <p class="small muted" style="margin:0">S'il ne répond pas pendant 24 heures, ou si le client le demande, les autres conseillers peuvent prendre la demande.</p>
      <div class="btn-row"><button type="button" class="btn btn-ghost" data-x>Fermer</button></div></div>`);
    f.d.querySelectorAll("[data-affiche]").forEach(b => b.onclick = async () => {
      const w = window.open("", "_blank"); b.disabled = true;
      const { data, error } = await sb.rpc("conseiller_lien", { p_qui: b.dataset.affiche }); b.disabled = false;
      if (error || !data?.code) { w?.close(); return toast(error?.code === "P0001" ? error.message : "QR code impossible pour le moment : réessayez"); }
      const u = new URL("../depot/conseiller.html#" + data.code, location.origin + location.pathname).href;
      if (w) w.location.href = u; else location.href = u;
    });
  }
  return { page, lire, rappel, brancherRappel, vientDuCode, affiches, oublier: () => garder(null) };
})();
