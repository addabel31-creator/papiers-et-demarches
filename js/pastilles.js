/* Espace conseiller : points rouges sur les menus (ce qui reste à voir ou à traiter)
   et sonnerie quand quelque chose de nouveau arrive pendant que l'espace est ouvert.
   Un seul appel à la base (staff_counts) toutes les 20 secondes. */
const Pastilles = (() => {
  let prev = null, timer = null, running = false;
  // Pas d'alerte « nouveau client » à la création du compte : l'ouverture commence
  // au premier message envoyé, déjà signalé par la pastille Demandes.
  const NOMS = {
    demandes: (n) => `${n} demande${n > 1 ? "s" : ""}`,
    boutique: (n) => `${n} dépôt${n > 1 ? "s" : ""} en boutique`,
    messages: (n) => `${n} message${n > 1 ? "s" : ""} de l'équipe`,
  };

  let prevAudible = null;
  async function refresh(opts = {}) {
    if (running || typeof Store === "undefined" || !Store.isStaff || !Store.isStaff()) return;
    running = true;
    try {
      if (Store.isAdmin()) { // administrateur : aucun point rouge pour les clients, ni sonnerie
        const [{ count }, messages, { count: tarifs }] = await Promise.all([
          sb.from("admin_sujets").select("id", { count: "exact", head: true }).in("statut", ["reçu", "en cours"]),
          typeof Equipe !== "undefined" ? Equipe.unreadTotal().catch(() => 0) : 0,
          // demande de prix : seulement quand aucun gérant n'est là pour répondre
          sb.from("notifications").select("id", { count: "exact", head: true }).eq("read", false).eq("title", "Demande de tarif").eq("recipient", Store.s.user)]);
        const c = { support: (count || 0) + (tarifs || 0), messages };
        document.querySelectorAll("[data-count]").forEach(el => {
          const n = +c[el.dataset.count] || 0;
          el.textContent = n > 99 ? "99+" : n ? String(n) : ""; el.hidden = !n;
        });
        prevAudible = null;
        return;
      }
      const { data } = await sb.rpc("staff_counts");
      if (!data) return;
      let messages = 0;
      try { if (typeof Equipe !== "undefined") messages = await Equipe.unreadTotal(); } catch {}
      /* Client pris en charge : pastilles et sonnerie seulement pour le
         conseiller responsable (et alertes communes sans responsable).
         Le gérant voit les compteurs de toute l'activité (supervision),
         mais ne sonne que pour ses dossiers et les sans-responsable. */
      const me = Store.s.user, gerant = Store.isGerant();
      let clients = 0, local = null;
      try {
        const [{ data: chats }, { data: vus }, { data: notifs }] = await Promise.all([
          sb.from("chats").select("id,client,owner,status"),
          sb.from("clients_vus").select("client"),
          sb.from("notifications").select("id,recipient,taken_by,link,read,kind,title").eq("read", false).limit(400),
        ]);
        const owners = Object.fromEntries((chats || []).map(c => [c.id, c.owner]));
        const chatOf = (n) => (String(n.link || "").match(/#\/admin\/chat\/([\w-]+)/) || [])[1];
        const audibleN = (n) => n.kind !== "client" && !/nouveau client/i.test(n.title || "")
          && (!n.recipient || n.recipient === me) && (!n.taken_by || n.taken_by === me)
          && (!owners[chatOf(n)] || owners[chatOf(n)] === me);
        const vis = (chats || []).filter(c => !c.owner || c.owner === me);
        const vu = new Set((vus || []).map(v => v.client));
        clients = new Set(vis.map(x => x.client).filter(id => id && !vu.has(id))).size;
        let demandes = new Set(vis.filter(c => c.status === "demande").map(c => c.client)).size;
        const ouverts = vis.filter(c => c.status === "ouvert");
        if (ouverts.length) {
          const { data: msgs } = await sb.from("chat_messages").select("chat_id,from_staff,created_at")
            .in("chat_id", ouverts.map(c => c.id)).order("created_at", { ascending: false }).limit(1000);
          const last = {}; (msgs || []).forEach(m => { if (!last[m.chat_id]) last[m.chat_id] = m; });
          demandes += new Set(ouverts.filter(c => last[c.id] && !last[c.id].from_staff).map(c => c.client)).size;
        }
        local = { demandes, alertes: (notifs || []).filter(audibleN).length, clients };
      } catch {}
      // Affichage : gérant = toute l'activité ; conseiller = seulement les siens
      const c = gerant || !local ? { ...data, messages, clients: gerant ? clients : (local?.clients ?? clients) }
        : { ...data, messages, demandes: local.demandes, alertes: local.alertes, clients: local.clients };
      const audible = local ? { ...local, boutique: data.boutique, messages } : c;
      document.querySelectorAll("[data-count]").forEach(el => {
        const n = +c[el.dataset.count] || 0;
        el.textContent = n > 99 ? "99+" : n ? String(n) : "";
        el.hidden = !n;
      });
      if (prevAudible && !opts.silent && !aLaPlace()) {
        const plus = Object.keys(NOMS).filter(k => (+audible[k] || 0) > (+prevAudible[k] || 0)).map(k => NOMS[k](audible[k] - prevAudible[k]));
        const alerte = (+audible.alertes || 0) > (+prevAudible.alertes || 0);
        if (plus.length || alerte) {
          const TYPE = { demandes: "demande", boutique: "boutique", messages: "equipe" };
          const k = Object.keys(TYPE).find(k => (+audible[k] || 0) > (+prevAudible[k] || 0));
          if (typeof Alertes !== "undefined") Alertes.ding(k ? TYPE[k] : "autre");
          toast(plus.length ? "Nouveau : " + plus.join(", ") : "Nouvelle alerte");
        }
      }
      prev = c; prevAudible = audible;
    } catch (e) { console.error(e); }
    finally { running = false; }
  }

  function start() {
    if (timer) return;
    refresh({ silent: true });
    timer = setInterval(() => { if (!document.hidden) refresh(); }, 20000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
    // Une alerte du téléphone vient déjà de sonner : on met les points à jour sans sonner une 2e fois
    if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", (e) => {
      if (e.data?.type === "alerte") setTimeout(() => refresh({ silent: true }), 1500);
    });
  }
  return { refresh, start };
})();
