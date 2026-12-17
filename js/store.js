/* =========================================================
   Données du site : base Supabase (en ligne, partagée entre
   tous les appareils). Seul le panier reste dans le navigateur.
   Les vues lisent un cache (Store.s) rechargé après chaque
   connexion ou modification ; les écritures passent par la base,
   protégée par ses règles (chacun ne voit que ses données).
   ========================================================= */
/* Connexion propre à chaque espace : client et conseiller ne se mélangent pas.
   Les clients déjà connectés avant la séparation gardent leur session (copie unique). */
/* Langues que le client peut choisir pour lire les réponses (nom écrit dans la langue elle-même) */
const LANGUES_CLIENT = [
  { id: "FR", nom: "Français", fr: "français" },
  { id: "AR", nom: "العربية", fr: "arabe", dir: "rtl" },
  { id: "EN", nom: "English", fr: "anglais" },
  { id: "ES", nom: "Español", fr: "espagnol" },
];
const AUTH_KEY = "pd-auth-" + ESPACE;
try {
  // Une seule fois : sinon, après « Me déconnecter », une ancienne copie (vieil onglet
  // encore ouvert) reconnecterait la personne toute seule.
  const old = "sb-" + new URL(SUPABASE_URL).hostname.split(".")[0] + "-auth-token";
  if (ESPACE === "client" && !localStorage.getItem("pd-auth-migrated")) {
    if (!localStorage.getItem(AUTH_KEY) && localStorage.getItem(old)) localStorage.setItem(AUTH_KEY, localStorage.getItem(old));
    localStorage.setItem("pd-auth-migrated", "1");
  }
  localStorage.removeItem(old);
} catch {}
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: ESPACE === "client", flowType: "implicit", storageKey: AUTH_KEY },
});

const Store = (() => {
  const CART_KEY = "pd_cart_v2";
  const blank = () => ({ user: null, me: null, users: [], orders: [], dossiers: [], rdvs: [], letters: [], notifications: [] });
  let state = { ...blank(), cart: [], prices: {}, letterPrices: {}, rdvPrices: {}, ready: false };
  try { state.cart = JSON.parse(localStorage.getItem(CART_KEY) || "[]"); } catch {}

  const emit = () => document.dispatchEvent(new CustomEvent("store:change"));
  const saveCart = () => { try { localStorage.setItem(CART_KEY, JSON.stringify(state.cart)); } catch {} emit(); };
  const uid = (p) => p + "-" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
  const fail = (error, msg) => { if (error) { console.error(error); throw new Error(msg || error.message); } };

  /* ---- Conversion des lignes de la base vers les objets utilisés par les pages ---- */
  const mapProfile = (p) => ({
    id: p.id, email: p.email, first: p.first_name, last: p.last_name,
    name: `${p.first_name || ""} ${p.last_name || ""}`.trim() || p.email,
    birth: p.birth_date, phone: p.phone || "", address: p.address || {}, type: p.account_type,
    role: p.role, gender: p.gender, homonym: p.homonym, created: p.created_at, verified: true, lang: p.lang || "FR",
  });
  const mapFile = (f) => ({ id: f.id, dossier: f.dossier_id, name: f.name, size: f.size, type: f.mime, path: f.path, seen: f.seen, date: f.created_at });
  const mapDossier = (d, files) => ({
    id: d.id, ref: d.ref, client: d.client, order: d.order_id, demarche: d.demarche, formula: d.formula, title: d.title,
    status: d.status, messages: d.messages || [], created: d.created_at, updated: d.updated_at,
    files: files.filter(f => f.dossier === d.id).sort((a, b) => a.date.localeCompare(b.date)),
  });
  const mapRdv = (r) => ({ id: r.id, client: r.client, type: "tel", dur: r.dur, advisor: r.advisor, demarche: r.demarche, date: r.day, time: r.slot, name: r.name, email: r.email, phone: r.phone, msg: r.msg, status: r.status, created: r.created_at });
  const mapOrder = (o) => ({ id: o.id, client: o.client, items: o.items || [], total: Number(o.total), payment: o.payment, status: o.status, date: o.created_at });
  const mapLetter = (l) => ({ ...l, created: l.created_at });

  /* Tarifs : clés « dem:<id>:verif », « letter:<mode> », « rdv:<durée> » */
  function applyPrices(rows) {
    state.prices = {}; state.letterPrices = {}; state.rdvPrices = {};
    for (const { key, value } of rows || []) {
      const v = value == null ? null : Number(value), [kind, a, b] = key.split(":");
      if (kind === "dem") (state.prices[a] ??= {})[b] = v;
      else if (kind === "letter") state.letterPrices[a] = v;
      else if (kind === "rdv" && v != null) state.rdvPrices[a] = v;
    }
  }

  let channel = null;
  async function load() {
    const { data: pr } = await sb.from("prices").select("key,value");
    applyPrices(pr);
    const { data: { session } } = await sb.auth.getSession();
    Object.assign(state, blank());
    if (session) {
      const uidAuth = session.user.id;
      const { data: prof } = await sb.from("profiles").select("*").eq("id", uidAuth).maybeSingle();
      // Conseiller désactivé par le gérant : on le déconnecte tout de suite, même si l'appli était déjà ouverte
      if (prof && ["conseiller", "gerant"].includes(prof.role) && prof.active === false) {
        try { await sb.auth.signOut({ scope: "local" }); } catch { /* déjà déconnecté */ }
        if (typeof toast === "function") toast("Ce compte a été désactivé : contactez l'administrateur");
        if (channel) { sb.removeChannel(channel); channel = null; } // plus aucune alerte en direct
        emit();
        return;
      }
      state.user = uidAuth;
      state.me = prof ? mapProfile(prof) : { id: uidAuth, email: session.user.email, name: session.user.email, role: "client", address: {}, verified: true };
      // Client déjà enregistré sur cet appareil : on garde son e-mail (et son prénom)
      // pour une reconnexion simple, e-mail seul, même après déconnexion.
      if (ESPACE === "client" && state.me.role === "client" && state.me.email) {
        try { localStorage.setItem("pd_known_client", JSON.stringify({ email: state.me.email, first: state.me.first || "" })); } catch {}
      }
      if (typeof I18n !== "undefined") I18n.syncCompte(state.me, prof?.lang ?? null); // même langue sur le téléphone et dans le compte
      const staff = ["conseiller", "gerant"].includes(state.me.role);
      const gerant = state.me.role === "gerant" || String(state.me.email || "").trim().toLowerCase() === "tachba@hotmail.fr";
      const [ds, fs, os, rs, ls, us, ns, chs] = await Promise.all([
        sb.from("dossiers").select("*").order("created_at"),
        sb.from("dossier_files").select("*"),
        sb.from("orders").select("*").order("created_at"),
        sb.from("rdvs").select("*").order("created_at"),
        sb.from("letters").select("*").order("created_at"),
        staff ? sb.from("profiles").select("*").order("created_at") : Promise.resolve({ data: prof ? [prof] : [] }),
        staff ? sb.from("notifications").select("*").order("created_at", { ascending: false }).limit(400) : Promise.resolve({ data: [] }),
        staff ? sb.from("chats").select("id,owner") : Promise.resolve({ data: [] }),
      ]);
      /* Client pris en charge : ses alertes ne concernent que le conseiller
         responsable. Les autres conseillers ne les voient pas et ne les
         entendent pas ; le gérant voit tout (supervision), sans sonnerie
         pour les dossiers des autres. Sans responsable : alerte commune. */
      const owners = Object.fromEntries((chs.data || []).map(c => [c.id, c.owner]));
      const chatOf = (n) => (String(n.link || "").match(/#\/admin\/chat\/([\w-]+)/) || [])[1];
      const visible = (n) => gerant || ((!n.recipient || n.recipient === uidAuth)
        && (!n.taken_by || n.taken_by === uidAuth)
        && (!owners[chatOf(n)] || owners[chatOf(n)] === uidAuth));
      const audible = (n) => visible(n) && (n.recipient === uidAuth || n.taken_by === uidAuth
        || (!n.recipient && (!owners[chatOf(n)] || owners[chatOf(n)] === uidAuth)));
      const files = (fs.data || []).map(mapFile);
      state.dossiers = (ds.data || []).map(d => mapDossier(d, files));
      state.orders = (os.data || []).map(mapOrder);
      state.rdvs = (rs.data || []).map(mapRdv);
      state.letters = (ls.data || []).map(mapLetter);
      state.users = (us.data || []).map(mapProfile);
      // Pas d'alerte à la création du compte : seule la première demande
      // (premier message envoyé) signale l'ouverture au conseiller.
      state.notifications = (ns.data || []).filter(n => n.kind !== "client" && !/nouveau client/i.test(n.title || "") && visible(n));
      if (staff && !channel) {
        // Back-office ouvert : chaque nouvelle notification arrive en direct
        channel = sb.channel("notifs").on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, async (p) => {
          // Responsable actuel du dossier : il a pu changer depuis le chargement
          const cid = chatOf(p.new);
          if (cid && !(cid in owners)) { try { const { data } = await sb.from("chats").select("owner").eq("id", cid).maybeSingle(); owners[cid] = data?.owner || null; } catch {} }
          if (p.new.kind !== "client" && !/nouveau client/i.test(p.new.title || "") && audible(p.new)) {
            toast(p.new.title + " — " + (p.new.body || ""));
            if (typeof Alertes !== "undefined") Alertes.ding(Alertes.typeDe(p.new.kind, p.new.title));
          }
          if (typeof Pastilles !== "undefined") setTimeout(() => Pastilles.refresh({ silent: true }), 1500); // points à jour, sans 2e sonnerie
          await load();
        }).subscribe();
      }
    } else if (channel) { sb.removeChannel(channel); channel = null; }
    state.ready = true;
    emit();
  }

  return {
    get s() { return state; },
    uid, load,
    save: saveCart,
    me() { return state.me; },
    isStaff() { return ["conseiller", "gerant"].includes(state.me?.role); },
    /* Gérant : rôle « gerant » en base, ou le compte du gérant Adda
       (tachba@hotmail.fr, conseiller principal) tant que son rôle en base
       n'est pas passé à « gerant ». Seul lui voit les boutons d'effacement ;
       la base Supabase garde le dernier mot sur les droits réels. */
    isGerant() { return state.me?.role === "gerant" || String(state.me?.email || "").trim().toLowerCase() === "tachba@hotmail.fr"; },

    /* ---- Tarifs ---- */
    demPrice(d, formula) { const o = state.prices[d.id]; return o && o[formula] != null ? o[formula] : d.price[formula]; },
    letterPrice(k) { return k in state.letterPrices ? state.letterPrices[k] : (LETTER_TARIFS[k]?.fee ?? null); },
    letterServicePrice() { return "service" in state.letterPrices ? state.letterPrices.service : LETTER_SERVICE.price; },
    rdvPrice(id) { return state.rdvPrices[id] ?? RDV_DURATIONS.find(x => x.id === id).price; },
    /* value : nombre, null (« à définir ») ou undefined (revenir au prix par défaut) */
    async setPrice(key, value) {
      const q = value === undefined ? sb.from("prices").delete().eq("key", key) : sb.from("prices").upsert({ key, value });
      const { error } = await q; fail(error, "Tarif non enregistré"); await load();
    },

    /* ---- Panier (navigateur) ---- */
    addToCart(item) { state.cart.push({ id: uid("L"), ...item }); saveCart(); },
    removeFromCart(id) { state.cart = state.cart.filter(i => i.id !== id); saveCart(); },
    cartTotal() { return state.cart.reduce((t, i) => t + i.price, 0); },

    /* ---- Comptes ---- */
    normPhone(s) { let d = (s || "").replace(/\D/g, ""); if (d.startsWith("33") && d.length === 11) d = "0" + d.slice(2); return d; },
    async signIn(email, pw) {
      const { error } = await sb.auth.signInWithPassword({ email, password: pw });
      if (error) return { ok: false, reason: /confirm/i.test(error.message) ? "unverified" : "bad", error };
      await load(); return { ok: true, user: state.me };
    },
    /* Mot de passe oublié (équipe) : e-mail de réinitialisation Supabase.
       Retour sur CETTE page (espace conseiller) pour choisir le nouveau mot de passe. */
    async resetPassword(email) {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
      return { ok: !error, error };
    },
    async updatePassword(pw) {
      const { error } = await sb.auth.updateUser({ password: pw });
      if (!error) await load();
      return { ok: !error, error };
    },
    knownClient() {
      try { const o = JSON.parse(localStorage.getItem("pd_known_client") || "null"); return o && o.email ? o : null; } catch { return null; }
    },
    async magicLink({ first, last, email, next }) {
      /* Destination gardée dans ce navigateur : le retour e-mail arrive à la racine,
         sans #/chat, pour que Supabase reconnaisse bien le jeton dans l'adresse. */
      try {
        localStorage.setItem("pd_magic_next", String(next || "compte"));
        localStorage.setItem("pd_magic_pending", String(Date.now()));
      } catch {}
      // Même e-mail = même compte : nom et prénom seulement la première fois.
      // En reconnexion, on n'envoie aucun nom, le compte existant est retrouvé tel quel.
      const options = { emailRedirectTo: location.origin + location.pathname };
      if (first || last) options.data = { first_name: first || "", last_name: last || "" };
      const { error } = await sb.auth.signInWithOtp({ email, options });
      if (!error) { try { localStorage.setItem("pd_known_client", JSON.stringify({ email, first: first || Store.knownClient()?.first || "" })); } catch {} }
      if (error) { try { localStorage.removeItem("pd_magic_pending"); } catch {} }
      return { ok: !error, error };
    },
    /* Déconnexion de CET espace seulement (l'autre appli reste connectée).
       Si le serveur ne répond pas, on efface quand même la session du téléphone. */
    async logout() {
      try { if (typeof Alertes !== "undefined") await Alertes.off(); } catch {}
      let r; try { r = await sb.auth.signOut({ scope: "local" }); } catch (e) { r = { error: e }; }
      if (r?.error) {
        console.error(r.error);
        try { localStorage.removeItem(AUTH_KEY); localStorage.removeItem(AUTH_KEY + "-code-verifier"); } catch {}
        location.reload(); return;
      }
      await load();
    },
    async updateMe(patch) {
      const row = {};
      if ("phone" in patch) row.phone = patch.phone;
      if ("address" in patch) row.address = patch.address;
      if ("type" in patch) row.account_type = patch.type;
      if ("lang" in patch) row.lang = ["AR", "EN", "ES"].includes(patch.lang) ? patch.lang : null;
      const { error } = await sb.from("profiles").update(row).eq("id", state.user);
      if (error && /phone_uniq|duplicate/i.test(error.message)) throw new Error("Ce numéro est déjà utilisé par un autre compte");
      fail(error, "Profil non enregistré"); await load();
    },

    /* ---- Commande : le panier devient dossiers et rendez-vous en base ---- */
    async checkout(payment) {
      const items = state.cart.slice(), total = this.cartTotal();
      const { data: order, error } = await sb.from("orders").insert({ client: state.user, items, total, payment }).select().single();
      fail(error, "La commande n'a pas pu être enregistrée");
      for (const it of items) {
        if (it.kind === "demarche") {
          const { error: e } = await sb.from("dossiers").insert({ client: state.user, order_id: order.id, demarche: it.ref, formula: it.formula, title: it.title });
          fail(e, "Dossier non créé");
        }
        if (it.kind === "rdv" && it.rdv) {
          const r = it.rdv;
          const { data: row, error: e } = await sb.from("rdvs").insert({ client: state.user, dur: r.dur, advisor: r.advisor, demarche: r.demarche || null, day: r.date, slot: r.time, name: r.name, email: r.email, phone: r.phone, msg: r.msg }).select().single();
          fail(e, "Rendez-vous non enregistré");
          await sb.from("rdvs").update({ status: "confirmé" }).eq("id", row.id); // déclenche la notification à l'équipe
        }
      }
      state.cart = []; saveCart(); await load();
      return mapOrder(order);
    },

    /* ---- Pièces jointes (stockage privé « pieces ») ---- */
    MAX_FILE: 15 * 1024 * 1024,
    async uploadFiles(dossierId, files) {
      const refused = [];
      for (const f of files) {
        if (f.size > this.MAX_FILE) { refused.push(f.name); continue; }
        const safe = f.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.\-]+/g, "_").slice(-80);
        const path = `${dossierId}/${crypto.randomUUID()}-${safe}`;
        const up = await sb.storage.from("pieces").upload(path, f, { contentType: f.type || undefined, upsert: false });
        if (up.error) { console.error(up.error); refused.push(f.name); continue; }
        const { error } = await sb.from("dossier_files").insert({ dossier_id: dossierId, name: f.name, size: f.size, mime: f.type || null, path });
        if (error) { console.error(error); refused.push(f.name); }
      }
      await load(); return refused;
    },
    async fileBlob(f) { const { data, error } = await sb.storage.from("pieces").download(f.path); if (error) { console.error(error); return null; } return data; },
    async markSeen(fileId) { await sb.from("dossier_files").update({ seen: true }).eq("id", fileId); await load(); },

    /* ---- Équipe : dossiers, rendez-vous, courriers, notifications ---- */
    async setDossierStatus(id, status) { const { error } = await sb.from("dossiers").update({ status }).eq("id", id); fail(error, "Statut non enregistré"); await load(); },
    async addMessage(id, text) {
      const d = state.dossiers.find(x => x.id === id);
      const messages = [...(d?.messages || []), { at: new Date().toISOString(), from: "conseiller", text }];
      const { error } = await sb.from("dossiers").update({ messages }).eq("id", id); fail(error, "Message non envoyé"); await load();
    },
    async setRdv(id, patch) {
      const row = {}; if ("status" in patch) row.status = patch.status; if ("advisor" in patch) row.advisor = patch.advisor;
      const { error } = await sb.from("rdvs").update(row).eq("id", id); fail(error, "Rendez-vous non modifié"); await load();
    },
    async createLetter(row) { const { error } = await sb.from("letters").insert({ ...row, client: state.user }); fail(error, "Demande non envoyée"); await load(); },
    async setLetter(id, patch) { const { error } = await sb.from("letters").update(patch).eq("id", id); fail(error, "Courrier non modifié"); await load(); },
    async markNotificationsRead() { // seulement les alertes visibles par moi (jamais celles d'un collègue)
      const ids = state.notifications.filter(n => !n.read).map(n => n.id);
      if (ids.length) await sb.from("notifications").update({ read: true }).in("id", ids).eq("read", false);
      await load(); },
    async takenSlots(from, to) { const { data } = await sb.rpc("taken_slots", { p_from: from, p_to: to }); return data || []; },
  };
})();

/* Connexion / déconnexion / lien de l'e-mail : on recharge les données */
sb.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") setTimeout(() => Store.load(), 0);
});

/* ---- Helpers globaux ---- */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const euro = (n) => n === 0 ? "Gratuit" : n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const fdate = (iso, opts) => new Date(iso).toLocaleDateString(typeof I18n !== "undefined" ? I18n.locale() : "fr-FR", opts || { day: "numeric", month: "long", year: "numeric" });
/* Langue des dates : celle choisie par le client (français dans l'espace conseiller) */
const LOC = () => typeof I18n !== "undefined" ? I18n.locale() : "fr-FR";
function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 2600);
}
const STATUS_BADGE = {
  "nouveau": "accent", "en cours": "", "pièces manquantes": "warn", "déposé": "", "terminé": "ok",
  "confirmé": "ok", "en attente de paiement": "warn", "annulé": "grey", "réalisé": "ok",
  "brouillon": "grey", "à expédier": "warn", "expédiée": "ok", "téléchargée": "ok", "payée": "ok",
  "demande de rédaction": "accent", "en rédaction": "", "envoyée par e-mail": "ok",
};
const badge = (s) => `<span class="badge ${STATUS_BADGE[s] ?? ""}">${esc(s)}</span>`;

/* Icônes Lucide : <i data-lucide> remplacé par le SVG après chaque rendu */
const ico = (name) => `<i data-lucide="${name}" aria-hidden="true"></i>`;
/* En-tête de page : fil d'Ariane, titre, sous-titre.
   (c et tab sont acceptés pour compatibilité mais ne s'affichent plus.) */
function pageHead({ title, sub = "", crumbs = "" }) {
  return `<header class="page-head">
    ${crumbs ? `<nav class="crumbs" aria-label="Fil d'Ariane">${crumbs.replaceAll(" › ", ` ${ico("chevron-right")} `)}</nav>` : ""}
    <h1>${title}</h1>${sub ? `<p>${sub}</p>` : ""}</header>`;
}

