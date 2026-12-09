/* =========================================================
   Alertes : son quand un message arrive (appli ouverte), et
   alertes sur le téléphone même appli fermée (Web Push).
   La personne active les alertes une fois, d'un bouton ;
   ensuite l'appareil reste abonné tant qu'elle est connectée.
   ========================================================= */
const Alertes = (() => {
  const ok = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && typeof VAPID_PUBLIC_KEY === "string";
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const KEY_LATER = "pd_alertes_plus_tard_" + ESPACE;

  const appKey = () => {
    const s = VAPID_PUBLIC_KEY.replace(/-/g, "+").replace(/_/g, "/");
    const raw = atob(s + "=".repeat((4 - s.length % 4) % 4));
    return Uint8Array.from(raw, c => c.charCodeAt(0));
  };

  async function subscribe() {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appKey() });
    const j = sub.toJSON();
    const { error } = await sb.rpc("save_push", { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_espace: ESPACE });
    if (error) throw error;
  }

  /* état : "absent" (appareil incompatible), "installer" (iPhone : installer l'appli d'abord),
     "default" (pas encore demandé), "granted", "denied" */
  const state = () => !ok ? (ios && !standalone ? "installer" : "absent") : Notification.permission;

  async function enable() {
    const p = await Notification.requestPermission();
    if (p !== "granted") return false;
    await subscribe(); ding(); return true;
  }
  // Déjà autorisé : on (ré)enregistre cet appareil pour la personne connectée
  let synced = null;
  async function sync() {
    if (!ok || !Store.s.user || Notification.permission !== "granted" || synced === Store.s.user) return;
    synced = Store.s.user;
    try { await subscribe(); } catch (e) { console.error(e); synced = null; }
  }
  // À la déconnexion : cet appareil ne reçoit plus les alertes de ce compte.
  // (On garde l'abonnement du téléphone : il est partagé avec l'autre appli, client ou conseiller.)
  async function off() {
    synced = null;
    if (!ok) return;
    try {
      const reg = await navigator.serviceWorker.getRegistration(ROOT || "./");
      const sub = reg && await reg.pushManager.getSubscription();
      if (sub) await sb.rpc("remove_push", { p_endpoint: sub.endpoint });
    } catch (e) { console.error(e); }
  }

  /* ---- Petit son « ding » (sans fichier) ---- */
  let ac = null;
  const unlock = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); } catch {} };
  ["pointerdown", "keydown"].forEach(t => document.addEventListener(t, unlock, { passive: true }));
  let last = 0;
  function ding() {
    if (Date.now() - last < 3000) return; // un seul son si l'alerte arrive par deux chemins
    last = Date.now();
    try {
      unlock(); if (!ac) return;
      const t = ac.currentTime;
      [[880, 0], [1320, .12]].forEach(([f, d]) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(.18, t + d + .02); g.gain.exponentialRampToValueAtTime(.0001, t + d + .45);
        o.connect(g).connect(ac.destination); o.start(t + d); o.stop(t + d + .5);
      });
      if (navigator.vibrate) navigator.vibrate(80);
    } catch {}
  }

  // Message du service : appli ouverte → son + bandeau ; clic sur une alerte → ouvrir la page
  if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", (e) => {
    const d = e.data || {};
    if (d.type === "alerte") { ding(); toast(d.title + (d.body ? " — " + d.body : "")); }
    if (d.type === "ouvrir" && d.url) location.href = d.url;
  });
  document.addEventListener("store:change", sync);

  /* ---- Bandeau « Activer les alertes » ---- */
  function card() {
    const s = state();
    if (s === "granted" || s === "absent") return "";
    if (s === "denied") return `<div class="alert-card muted-card">${ico("bell-off")}<p class="small"><strong>Alertes bloquées sur cet appareil.</strong> Pour les recevoir, autorisez les notifications pour cette appli dans les réglages du téléphone.</p></div>`;
    if (localStorage.getItem(KEY_LATER) && Date.now() - +localStorage.getItem(KEY_LATER) < 7 * 864e5) return "";
    if (s === "installer") return `<div class="alert-card">${ico("bell")}<p class="small"><strong>Pour être prévenu des réponses sur iPhone</strong>, installez d'abord l'appli : bouton Partager, puis « Sur l'écran d'accueil ».</p></div>`;
    const txt = ESPACE === "conseiller"
      ? "Recevez une alerte sur ce téléphone à chaque nouvelle demande et à chaque message d'un client."
      : "Soyez prévenu sur votre téléphone dès que votre conseiller vous répond.";
    return `<div class="alert-card" data-alertes>${ico("bell-ring")}<p class="small"><strong>Activer les alertes</strong><br>${txt}</p>
      <div class="alert-card-btns"><button type="button" class="btn btn-primary btn-sm" data-alertes-on>Activer</button><button type="button" class="btn btn-ghost btn-sm" data-alertes-later>Plus tard</button></div></div>`;
  }
  function wire(root) {
    const box = root.querySelector("[data-alertes]"); if (!box) return;
    box.querySelector("[data-alertes-later]").onclick = () => { localStorage.setItem(KEY_LATER, Date.now()); box.remove(); };
    box.querySelector("[data-alertes-on]").onclick = async (e) => {
      e.currentTarget.disabled = true;
      try {
        const done = await enable();
        if (done) { box.outerHTML = `<div class="alert-card ok-card">${ico("bell-ring")}<p class="small"><strong>C'est fait.</strong> Vous serez prévenu sur cet appareil.</p></div>`; if (window.lucide) lucide.createIcons(); }
        else { box.outerHTML = card(); if (window.lucide) lucide.createIcons(); }
      } catch (err) { console.error(err); toast("Impossible d'activer les alertes sur cet appareil"); e.currentTarget.disabled = false; }
    };
  }

  return { ok, state, enable, sync, off, ding, card, wire };
})();
