/* Côté client : point rouge sur « Conseiller » (barre du bas) quand le conseiller
   a écrit un message que le client n'a pas encore lu.
   Lu = le client a ouvert la conversation (chats.client_seen_at, mis à jour par chat_seen).
   Vérification au démarrage, toutes les 20 secondes quand l'appli est à l'écran,
   au retour sur l'appli, et quand une alerte du téléphone arrive.
   Sonnerie si un nouveau message arrive alors que le client est ailleurs dans le site
   (dans la conversation ouverte, chat.js sonne déjà). */
const PointClient = (() => {
  let prev = null, timer = null, running = false;

  async function nonLus() {
    const me = Store.s.user;
    if (!me) return 0;
    const { data: chats } = await sb.from("chats").select("id, client_seen_at").eq("client", me);
    if (!chats?.length) return 0;
    const { data: msgs } = await sb.from("chat_messages").select("chat_id, created_at")
      .in("chat_id", chats.map(c => c.id)).eq("from_staff", true)
      .order("created_at", { ascending: false }).limit(200);
    const vu = Object.fromEntries(chats.map(c => [c.id, c.client_seen_at]));
    const enAttente = new Set();
    for (const m of msgs || []) if (!vu[m.chat_id] || new Date(m.created_at) > new Date(vu[m.chat_id])) enAttente.add(m.chat_id);
    return enAttente.size;
  }

  async function refresh(opts = {}) {
    if (running || (typeof ESPACE !== "undefined" && ESPACE === "conseiller")) return;
    running = true;
    try {
      const n = await nonLus();
      document.querySelectorAll("[data-point-client]").forEach(el => {
        el.textContent = n > 9 ? "9+" : n ? String(n) : "";
        el.hidden = !n;
        el.setAttribute("aria-label", n ? (n > 1 ? `${n} conversations avec un nouveau message` : "Nouveau message de votre conseiller") : "");
      });
      const ailleurs = !/^#\/chat\/./.test(location.hash);
      if (prev !== null && n > prev && ailleurs && !opts.silent && typeof Alertes !== "undefined") Alertes.ding("message");
      prev = n;
    } catch (e) { console.error(e); }
    finally { running = false; }
  }

  function start() {
    if (timer) return;
    refresh({ silent: true });
    timer = setInterval(() => { if (!document.hidden) refresh(); }, 20000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh({ silent: true }); });
    window.addEventListener("hashchange", () => setTimeout(() => refresh({ silent: true }), 1500));
    document.addEventListener("store:change", () => refresh({ silent: true }));
    // L'alerte du téléphone a déjà sonné : on met juste le point à jour
    if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", (e) => {
      if (e.data?.type === "alerte") setTimeout(() => refresh({ silent: true }), 1500);
    });
  }
  return { refresh, start };
})();
