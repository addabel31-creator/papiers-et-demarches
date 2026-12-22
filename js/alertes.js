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
    if (enEssai()) { toast("Compte de test : pas d'alerte sur ce téléphone. Voyez « Qui a été prévenu ? » dans votre page Administration."); return false; }
    const p = await Notification.requestPermission();
    if (p !== "granted") return false;
    await subscribe(); ding(); return true;
  }
  // Déjà autorisé : on (ré)enregistre cet appareil pour la personne connectée
  let synced = null;
  async function sync() {
    if (!ok || enEssai() || !Store.s.user || Notification.permission !== "granted" || synced === Store.s.user) return;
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
  /* Sonneries au choix (fabriquées par le navigateur, aucun fichier) : [fréquence, départ, durée, forme, volume] */
  const SONS = {
    carillon: { label: "Carillon", notes: [[880, 0, .45, "sine", .18], [1320, .12, .45, "sine", .18]] },
    cloche: { label: "Cloche", notes: [[1046, 0, 1.2, "triangle", .2], [784, .25, 1.2, "triangle", .2], [659, .5, 1.4, "triangle", .2]] },
    xylophone: { label: "Xylophone", notes: [[523, 0, .3, "triangle", .22], [659, .1, .3, "triangle", .22], [784, .2, .3, "triangle", .22], [1046, .3, .5, "triangle", .22]] },
    sonnette: { label: "Sonnette", notes: [[1318, 0, .18, "sine", .16], [1046, .2, .18, "sine", .16], [1318, .4, .18, "sine", .16], [1046, .6, .3, "sine", .16]] },
    bip: { label: "Bip-bip", notes: [[1000, 0, .1, "square", .07], [1000, .18, .1, "square", .07]] },
    douce: { label: "Note douce", notes: [[523, 0, 1.3, "sine", .22]] },
    alarme: { label: "Alarme (forte)", notes: [[880, 0, .14, "sawtooth", .09], [660, .16, .14, "sawtooth", .09], [880, .32, .14, "sawtooth", .09], [660, .48, .14, "sawtooth", .09], [880, .64, .2, "sawtooth", .09]] },
    aucun: { label: "Aucun son (vibration seulement)", notes: [] },
  };
  /* Types d'alertes : chacun peut avoir sa propre sonnerie */
  const TYPES = {
    demande: { label: "Nouvelle demande ou nouveau dossier", ico: "inbox", def: "carillon" },
    message: { label: "Message d'un client", ico: "message-circle", def: "xylophone" },
    client: { label: "Nouveau client", ico: "user-plus", def: "cloche" },
    boutique: { label: "Dépôt en boutique", ico: "store", def: "sonnette" },
    equipe: { label: "Message de l'équipe", ico: "users", def: "douce" },
    autre: { label: "Autres alertes (rendez-vous, paiements, transferts…)", ico: "bell", def: "bip" },
  };
  const KEY_SON = "pd_sonnerie";
  const sonDe = (type) => {
    const t = TYPES[type] ? type : "autre", v = localStorage.getItem(KEY_SON + "_" + t);
    return SONS[v] ? v : TYPES[t].def;
  };
  // Type d'une alerte de la base (colonne kind + titre)
  function typeDe(kind, title) {
    if (kind === "chat") return /demande de conversation/i.test(title || "") ? "demande" : /message/i.test(title || "") ? "message" : "autre";
    return ({ depot: "boutique", dossier: "demande", piece: "demande", demarche: "demande", pro: "demande", abonnement: "demande", devis: "demande" })[kind] || "autre";
  }
  // Type d'une alerte du téléphone (envoyée par le serveur)
  function typePush(d) {
    const tag = d.tag || "";
    if (tag.startsWith("team-")) return "equipe";
    if (tag.startsWith("late-")) return "demande";
    if (tag.startsWith("chat-")) return /nouvelle demande/i.test(d.title || "") ? "demande" : "message";
    return "autre";
  }
  function play(id) {
    try {
      unlock();
      if (ac) {
        const t = ac.currentTime;
        (SONS[id] || SONS.carillon).notes.forEach(([f, d, dur, type, vol]) => {
          const o = ac.createOscillator(), g = ac.createGain();
          o.type = type; o.frequency.value = f;
          g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(vol, t + d + .02); g.gain.exponentialRampToValueAtTime(.0001, t + d + dur);
          o.connect(g).connect(ac.destination); o.start(t + d); o.stop(t + d + dur + .05);
        });
      }
      if (navigator.vibrate) navigator.vibrate(id === "aucun" ? [120, 80, 120] : 80);
    } catch {}
  }
  let last = 0;
  function ding(type) {
    if (aLaPlace()) return;
    if (Date.now() - last < 3000) return; // un seul son si l'alerte arrive par deux chemins
    last = Date.now();
    play(sonDe(type));
  }

  /* ---- Réglage « Mes sonneries » : un son par type d'alerte (enregistré sur cet appareil) ---- */
  function sonCard() {
    const opts = (sel) => Object.entries(SONS).map(([id, s]) => `<option value="${id}" ${id === sel ? "selected" : ""}>${s.label}</option>`).join("");
    const rows = Object.entries(TYPES).map(([t, x]) => `<li>
        <label class="son-type" for="son-${t}">${ico(x.ico)} <span>${x.label}</span></label>
        <div class="son-pick"><select id="son-${t}" data-son-type="${t}">${opts(sonDe(t))}</select>
        <button type="button" class="btn btn-ghost btn-sm" data-son-test="${t}" aria-label="Écouter : ${x.label}">${ico("play")} Écouter</button></div></li>`).join("");
    return `<div class="card son-card" data-sons><div class="card-head"><h3 style="margin:0">${ico("music")} Mes sonneries</h3></div>
      <p class="small muted" style="margin:6px 0 10px">Choisissez un son pour chaque type d'alerte, pour savoir ce qui arrive sans regarder l'écran. Choisissez « Aucun son » pour ce que vous ne voulez pas entendre. Ces choix valent pour cet appareil.</p>
      <ul class="son-list">${rows}</ul></div>`;
  }
  function wireSons(root) {
    const box = root.querySelector("[data-sons]"); if (!box) return;
    box.querySelectorAll("[data-son-test]").forEach(b => b.onclick = () => play(sonDe(b.dataset.sonTest)));
    box.querySelectorAll("[data-son-type]").forEach(s => s.onchange = () => {
      localStorage.setItem(KEY_SON + "_" + s.dataset.sonType, s.value); play(s.value);
      toast(TYPES[s.dataset.sonType].label + " : " + SONS[s.value].label);
    });
  }

  // Message du service : appli ouverte → son + bandeau ; clic sur une alerte → ouvrir la page
  if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", async (e) => {
    const d = e.data || {};
    if (d.type === "alerte" && !(typeof Store !== "undefined" && Store.isAdmin?.())) {
      // Dossier pris en charge par un collègue : ni sonnerie ni bandeau chez moi
      // (le gérant supervise dans l'appli, sans sonnerie pour les autres).
      const cid = ESPACE === "conseiller" && String(d.tag || "").match(/[0-9a-f]{8}-[0-9a-f-]{27,}/i)?.[0];
      if (cid && Store.s.user) {
        try { const { data } = await sb.from("chats").select("owner").eq("id", cid).maybeSingle();
          if (data?.owner && data.owner !== Store.s.user) return; } catch {}
      }
      ding(typePush(d)); toast(d.title + (d.body ? " — " + d.body : ""));
    }
    if (d.type === "ouvrir" && d.url) location.href = d.url;
  });
  document.addEventListener("store:change", sync);

  /* ---- Bandeau « Activer les alertes » ---- */
  function card() {
    if (ESPACE === "conseiller" && (Store.isAdmin() || aLaPlace())) return ""; // l'administrateur ne reçoit pas les alertes des clients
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

  return { ok, state, enable, sync, off, ding, typeDe, card, wire, sonCard, wireSons };
})();
