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

  async function refresh(opts = {}) {
    if (running || typeof Store === "undefined" || !Store.isStaff || !Store.isStaff()) return;
    running = true;
    try {
      const { data } = await sb.rpc("staff_counts");
      if (!data) return;
      let messages = 0;
      try { if (typeof Equipe !== "undefined") messages = await Equipe.unreadTotal(); } catch {}
      // Pastille Clients : seulement les clients ayant envoyé un premier message
      // (une demande existe) et dont la fiche n'a pas encore été ouverte.
      // Un compte créé sans message ne compte pas.
      let clients = 0;
      try {
        const [{ data: chats }, { data: vus }] = await Promise.all([
          sb.from("chats").select("client"),
          sb.from("clients_vus").select("client"),
        ]);
        const vu = new Set((vus || []).map(v => v.client));
        clients = new Set((chats || []).map(x => x.client).filter(id => id && !vu.has(id))).size;
      } catch {}
      const c = { ...data, messages, clients };
      document.querySelectorAll("[data-count]").forEach(el => {
        const n = +c[el.dataset.count] || 0;
        el.textContent = n > 99 ? "99+" : n ? String(n) : "";
        el.hidden = !n;
      });
      if (prev && !opts.silent) {
        const plus = Object.keys(NOMS).filter(k => (+c[k] || 0) > (+prev[k] || 0)).map(k => NOMS[k](c[k] - prev[k]));
        const alerte = (+c.alertes || 0) > (+prev.alertes || 0);
        if (plus.length || alerte) {
          const TYPE = { demandes: "demande", boutique: "boutique", messages: "equipe" };
          const k = Object.keys(TYPE).find(k => (+c[k] || 0) > (+prev[k] || 0));
          if (typeof Alertes !== "undefined") Alertes.ding(k ? TYPE[k] : "autre");
          toast(plus.length ? "Nouveau : " + plus.join(", ") : "Nouvelle alerte");
        }
      }
      prev = c;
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
