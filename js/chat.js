/* =========================================================
   Chat entre un client (avec un compte) et l'équipe.
   Pas de service extérieur : tout passe par la base Supabase.
   - Le client demande une conversation : un domaine + sa question.
   - L'équipe est notifiée, ouvre la conversation (ou non) et peut
     la fermer à tout moment. Fermée, elle reste lisible mais le
     client ne peut plus écrire ; il peut en demander une nouvelle.
   La base vérifie elle-même qui a le droit d'écrire (supabase/chat.sql).
   ========================================================= */
const Chat = (() => {
  const STATUS = {
    demande: { label: "En attente", cls: "" },
    ouvert: { label: "Ouverte", cls: "ok" },
    "fermé": { label: "Fermée", cls: "muted" },
  };
  const hour = (iso) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const day = (iso) => {
    const d = new Date(iso), t = new Date();
    if (d.toDateString() === t.toDateString()) return "Aujourd'hui";
    t.setDate(t.getDate() - 1);
    if (d.toDateString() === t.toDateString()) return "Hier";
    return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  };
  const when = (iso) => `${day(iso)} à ${hour(iso)}`;
  const badge = (st) => `<span class="badge chat-badge ${STATUS[st]?.cls || ""}">${esc(STATUS[st]?.label || st)}</span>`;

  /* ---- Accès à la base ---- */
  const fail = (error, msg) => { if (error) { console.error(error); throw new Error(msg); } };
  async function list() {
    const { data, error } = await sb.from("chats").select("*").order("updated_at", { ascending: false });
    fail(error, "Impossible de charger les conversations"); return data || [];
  }
  async function get(id) {
    const [{ data: c, error: e1 }, { data: m, error: e2 }] = await Promise.all([
      sb.from("chats").select("*").eq("id", id).maybeSingle(),
      sb.from("chat_messages").select("*").eq("chat_id", id).order("created_at"),
    ]);
    fail(e1 || e2, "Impossible de charger la conversation"); return c ? { ...c, messages: m || [] } : null;
  }
  async function request(topic, question) {
    const { data, error } = await sb.from("chats").insert({ client: Store.s.user, topic, question }).select().single();
    fail(error, "La demande n'a pas pu être envoyée, réessayez"); return data;
  }
  async function send(chatId, body) {
    const { error } = await sb.from("chat_messages").insert({ chat_id: chatId, body });
    fail(error, "Message non envoyé : la conversation est peut-être fermée");
  }
  /* Document : rangé dans le dossier de la conversation, espace privé */
  async function sendDoc(chatId, blob, name) {
    const mime = blob.type || "image/jpeg", ext = mime === "application/pdf" ? "pdf" : mime === "image/png" ? "png" : "jpg";
    const path = `${chatId}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error: e1 } = await sb.storage.from("chat").upload(path, blob, { contentType: mime, upsert: false });
    fail(e1, "Le document n'a pas pu être envoyé (10 Mo maximum)");
    const { error: e2 } = await sb.from("chat_messages").insert({ chat_id: chatId, body: "", attachment: { path, name, mime, size: blob.size } });
    fail(e2, "Le document n'a pas pu être envoyé");
  }
  /* Liens temporaires (1 h) pour afficher les documents d'un fil */
  async function fillDocs(root) {
    const links = [...root.querySelectorAll("[data-doc]")];
    if (!links.length) return;
    const { data } = await sb.storage.from("chat").createSignedUrls(links.map(a => a.dataset.doc), 3600);
    (data || []).forEach((r, i) => {
      if (!r.signedUrl) return;
      const a = links[i]; a.href = r.signedUrl;
      const img = a.querySelector("img"); if (img) img.src = r.signedUrl;
    });
  }

  async function setStatus(id, status) {
    const { error } = await sb.from("chats").update({ status }).eq("id", id);
    fail(error, "Changement non enregistré");
  }

  /* ---- Direct : un seul abonnement, la page affichée décide quoi en faire ---- */
  let channel = null, onLive = null;
  function live(fn) {
    onLive = fn;
    if (!channel) {
      const ping = (p) => onLive && onLive(p);
      channel = sb.channel("chat-live")
        .on("postgres_changes", { event: "*", schema: "public", table: "chats" }, ping)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, ping)
        .subscribe();
    }
  }
  // En revenant sur l'onglet (téléphone en veille), on recharge
  document.addEventListener("visibilitychange", () => { if (!document.hidden && onLive) onLive({ resume: true }); });

  /* ---- Fil de messages (client et équipe) ---- */
  function thread(c, staff, clientName) {
    const me = Store.s.user;
    const first = { id: "q", from_staff: false, author: c.client, body: c.question, created_at: c.created_at };
    let lastDay = "";
    const bubbles = [first, ...c.messages].map(m => {
      const mine = staff ? m.from_staff : !m.from_staff;
      const d = day(m.created_at), sep = d !== lastDay ? `<li class="chat-day">${esc(d)}</li>` : "";
      lastDay = d;
      const who = m.from_staff ? (staff && m.author === me ? "Vous" : "Conseiller") : (staff ? esc(clientName || "Client") : "Vous");
      const att = m.attachment, doc = att ? (att.mime === "application/pdf"
        ? `<a class="msg-doc msg-pdf" data-doc="${esc(att.path)}" target="_blank" rel="noopener">${ico("file-text")} ${esc(att.name || "Document PDF")}</a>`
        : `<a class="msg-doc" data-doc="${esc(att.path)}" target="_blank" rel="noopener" aria-label="Ouvrir le document en grand"><img alt="Document envoyé" loading="lazy"></a>`) : "";
      return `${sep}<li class="msg ${mine ? "mine" : "theirs"}">${doc}${m.body ? `<div class="msg-bubble">${esc(m.body).replace(/\n/g, "<br>")}</div>` : ""}
        <span class="msg-meta">${who} · ${hour(m.created_at)}</span></li>`;
    }).join("");
    return `<ol class="chat-thread" aria-label="Messages">${bubbles}</ol>`;
  }

  function composer(c, staff) {
    if (c.status === "ouvert") return `<form class="chat-compose" data-compose>
        <label class="sr-only" for="chatInput">Votre message</label>
        ${staff ? "" : `<button type="button" class="btn btn-ghost chat-photo" data-photo aria-label="Envoyer un document (photo scannée ou PDF)">${ico("camera")}</button>
        <input type="file" accept="image/*,application/pdf" data-file hidden>`}
        <textarea id="chatInput" rows="1" maxlength="4000" placeholder="Écrire un message…" required></textarea>
        <button class="btn btn-primary" aria-label="Envoyer">${ico("send")}</button></form>
        ${staff ? "" : `<p class="chat-tip small muted">${ico("camera")} Une lettre, un papier ? Prenez-le en photo, même de travers : il sera redressé comme un scan.</p>`}`;
    if (c.status === "demande") return staff ? "" : `<div class="notice">${ico("clock")}<p><strong>Votre demande est envoyée.</strong> Un conseiller va ouvrir la conversation ; vous pourrez alors échanger ici. Vous pouvez fermer cette page, votre demande est gardée.</p></div>`;
    return staff ? "" : `<div class="notice">${ico("lock")}<p><strong>Cette conversation est fermée.</strong> Vous pouvez la relire, mais plus y écrire.</p></div>
      <a class="btn btn-primary" href="#/chat/nouveau">${ico("plus")} Nouvelle demande</a>`;
  }

  function wireCompose(root, c, reload) {
    const f = root.querySelector("[data-compose]");
    if (!f) return;
    const ta = f.querySelector("textarea");
    const grow = () => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 160) + "px"; };
    ta.oninput = grow;
    // Entrée envoie sur ordinateur ; Maj+Entrée fait un retour à la ligne
    ta.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && matchMedia("(pointer: fine)").matches) { e.preventDefault(); f.requestSubmit(); } };
    const pick = f.querySelector("[data-file]");
    if (pick) f.querySelector("[data-photo]").onclick = () => pick.click();
    if (pick) pick.onchange = async () => {
      const file = pick.files[0]; pick.value = ""; if (!file) return;
      try {
        let blob = file, name = file.name;
        if (file.type.startsWith("image/")) {
          blob = await Scan.open(file); if (!blob) return; // annulé
          name = "Document scanné " + new Date().toLocaleDateString("fr-FR") + ".jpg";
        } else if (file.type !== "application/pdf") return toast("Envoyez une photo ou un PDF");
        if (blob.size > 10 * 1024 * 1024) return toast("Document trop lourd (10 Mo maximum)");
        toast("Envoi du document…");
        await sendDoc(c.id, blob, name); toast("Document envoyé"); await reload(true);
      } catch (err) { toast(err.message); }
    };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const body = ta.value.trim(); if (!body) return;
      const btn = f.querySelector("button"); btn.disabled = true;
      try { await send(c.id, body); ta.value = ""; await reload(true); }
      catch (err) { toast(err.message); btn.disabled = false; }
    };
  }
  const toBottom = (root) => { const t = root.querySelector(".chat-thread"); if (t) t.lastElementChild?.scrollIntoView({ block: "end" }); };

  /* ---- Domaines proposés pour une nouvelle demande ---- */
  const TOPICS = () => [
    { id: "lettre", label: "Une lettre que je ne comprends pas", icon: "mail-question" },
    ...CATEGORIES.map(c => ({ id: c.id, label: c.label, icon: c.icon })),
    { id: "autre", label: "Autre chose", icon: "circle-help" },
  ];
  const topicFromQuery = (q) => {
    if (!q) return null;
    const d = typeof demOf === "function" ? demOf(q) : null;
    if (d) return d.title;
    return TOPICS().find(t => t.id === q)?.label || null;
  };

  /* =========================================================
     Côté client : #/chat, #/chat/nouveau, #/chat/:id
     ========================================================= */
  async function mount(el, id, opts = {}) {
    const me = Store.me();
    const sujet = opts.query?.get("sujet");
    const shell = (inner) => opts.embedded ? inner : pageHead({ title: "Écrire à un conseiller", sub: "Posez votre question par écrit. Un conseiller vous répond ici, dans votre espace." }) + `<div class="page-body">${inner}</div>`;

    if (!me) {
      if (sujet) sessionStorage.setItem("pd_chat_sujet", sujet);
      el.innerHTML = shell(`<div class="card chat-gate">
        <span class="tile-ico">${ico("message-circle")}</span>
        <h2>Le chat est réservé aux personnes inscrites</h2>
        <p>Créez votre compte, c'est gratuit et ça prend une minute. Vos messages restent privés : seuls vous et nos conseillers les voyez.</p>
        <div class="btn-row"><a class="btn btn-primary" href="#/compte/inscription?next=chat">${ico("user-plus")} Créer mon compte</a>
          <a class="btn btn-ghost" href="#/compte?next=chat">J'ai déjà un compte</a></div></div>`);
      return;
    }
    if (Store.isStaff() && !opts.embedded) { location.replace("#/admin/chat"); return; }

    el.innerHTML = shell(`<p class="muted">Chargement…</p>`);
    let chats;
    try { chats = await list(); } catch (e) { el.innerHTML = shell(`<div class="notice">${ico("triangle-alert")}<p>${esc(e.message)}</p></div>`); return; }
    const active = chats.find(c => c.status !== "fermé");
    const wanted = sujet || sessionStorage.getItem("pd_chat_sujet");
    sessionStorage.removeItem("pd_chat_sujet");

    // Pas de conversation choisie : la conversation en cours, sinon une nouvelle demande
    if (!id) id = active && !wanted ? active.id : "nouveau";
    if (id === "nouveau" && active) id = active.id; // une seule conversation en cours à la fois

    if (id === "nouveau") return newRequest(el, shell, chats, topicFromQuery(wanted), opts);
    return conversation(el, shell, id, chats, opts);
  }

  function pastList(chats, currentId, base) {
    const others = chats.filter(c => c.id !== currentId);
    if (!others.length) return "";
    return `<details class="chat-past"><summary>Mes autres conversations (${others.length})</summary><ul>${others.map(c => `<li><a href="${base}${c.id}">
      <span><strong>${esc(c.topic)}</strong><span class="small muted">${when(c.updated_at)}</span></span>${badge(c.status)}</a></li>`).join("")}</ul></details>`;
  }

  function newRequest(el, shell, chats, preset, opts) {
    let topic = preset;
    const draw = () => {
      el.innerHTML = shell(`<div class="card chat-new">
        ${!topic ? `<h2 class="guide-q">C'est à quel sujet ?</h2>
          <div class="tiles">${TOPICS().map(t => `<button type="button" class="tile" data-topic="${esc(t.label)}"><span class="tile-ico">${ico(t.icon)}</span><span class="tile-text"><strong>${esc(t.label)}</strong></span>${ico("chevron-right")}</button>`).join("")}</div>`
        : `<p class="chat-topic">${ico("tag")} <strong>${esc(topic)}</strong> <button type="button" class="linklike" data-change>Changer</button></p>
          <form class="stack" data-ask>
            <div class="field"><label for="chatQ">Votre question</label>
              <textarea id="chatQ" maxlength="2000" required placeholder="Expliquez votre situation en quelques phrases. Par exemple : j'ai reçu une lettre de la CAF qui me demande de rembourser 400 €, je ne comprends pas pourquoi."></textarea></div>
            <p class="small muted" style="margin:0">${ico("lock")} Ne mettez pas de mot de passe ni de numéro de carte bancaire.</p>
            <button class="btn btn-primary">${ico("send")} Envoyer ma demande</button></form>`}
      </div>${pastList(chats, null, opts.embedded ? "#/chat/" : "#/chat/")}`);
      el.querySelectorAll("[data-topic]").forEach(b => b.onclick = () => { topic = b.dataset.topic; draw(); el.querySelector("#chatQ")?.focus(); });
      el.querySelector("[data-change]")?.addEventListener("click", () => { topic = null; draw(); });
      const f = el.querySelector("[data-ask]");
      if (f) f.onsubmit = async (e) => {
        e.preventDefault();
        const q = el.querySelector("#chatQ").value.trim(); if (!q) return;
        const btn = f.querySelector("button"); btn.disabled = true;
        try { const c = await request(topic, q); toast("Demande envoyée"); location.hash = "#/chat/" + c.id; }
        catch (err) { toast(err.message); btn.disabled = false; }
      };
    };
    draw();
  }

  async function conversation(el, shell, id, chats, opts) {
    const here = location.hash;
    const render = async (scroll) => {
      let c;
      try { c = await get(id); } catch (e) { toast(e.message); return; }
      if (!c) { el.innerHTML = shell(`<div class="notice">${ico("circle-help")}<p>Conversation introuvable. <a href="#/chat">Retour</a></p></div>`); return; }
      const keep = el.querySelector("#chatInput")?.value || "";
      el.innerHTML = shell(`<div class="card chat-box">
          <div class="chat-head"><div><strong>${esc(c.topic)}</strong><span class="small muted">Commencée ${when(c.created_at).toLowerCase()}</span></div>${badge(c.status)}</div>
          ${thread(c, false)}
          ${composer(c, false)}
        </div>${pastList(chats, c.id, "#/chat/")}`);
      const ta = el.querySelector("#chatInput"); if (ta && keep) ta.value = keep;
      wireCompose(el, c, render);
      fillDocs(el);
      if (scroll) toBottom(el);
    };
    await render(true);
    live((p) => {
      if (location.hash !== here) return; // on a changé de page
      const row = p.new || {};
      if (p.resume || row.id === id || row.chat_id === id) render(true);
    });
  }

  /* =========================================================
     Côté équipe : onglet « Conversations » du back-office
     ========================================================= */
  async function admin(pane, openId) {
    const S = Store.s;
    const name = (uid) => S.users.find(u => u.id === uid)?.name || "Client";
    const here = location.hash;
    let chats = [];
    const draw = async (scroll) => {
      try { chats = await list(); } catch (e) { pane.innerHTML = `<div class="notice">${ico("triangle-alert")}<p>${esc(e.message)}</p></div>`; return; }
      const groups = [["demande", "Demandes en attente"], ["ouvert", "Conversations ouvertes"], ["fermé", "Fermées"]];
      const item = (c) => `<li><a class="chat-item ${c.id === openId ? "on" : ""}" href="#/admin/chat/${c.id}">
        <span><strong>${esc(name(c.client))}</strong><span class="small">${esc(c.topic)}</span><span class="small muted">${when(c.updated_at)}</span></span>${badge(c.status)}</a></li>`;
      const listHtml = groups.map(([st, label]) => {
        const xs = chats.filter(c => c.status === st);
        if (st === "fermé" && !xs.length) return "";
        return `<h3 class="chat-group">${label} <span class="muted">(${xs.length})</span></h3>${xs.length ? `<ul class="chat-list">${xs.slice(0, st === "fermé" ? 20 : 200).map(item).join("")}</ul>` : `<p class="small muted">Aucune.</p>`}`;
      }).join("");

      let right = `<div class="card chat-empty"><p class="muted">${ico("message-circle")} Choisissez une conversation à gauche.</p></div>`;
      let c = null;
      if (openId) {
        try { c = await get(openId); } catch (e) { toast(e.message); }
        if (c) {
          const who = S.users.find(u => u.id === c.client);
          const actions = c.status === "demande"
            ? `<button class="btn btn-primary btn-sm" data-st="ouvert">${ico("message-circle")} Ouvrir la conversation</button><button class="btn btn-ghost btn-sm" data-st="fermé">${ico("x")} Refuser</button>`
            : c.status === "ouvert" ? `<button class="btn btn-ghost btn-sm" data-st="fermé">${ico("lock")} Fermer la conversation</button>`
            : `<button class="btn btn-ghost btn-sm" data-st="ouvert">${ico("lock-open")} Rouvrir</button>`;
          right = `<div class="card chat-box">
            <div class="chat-head"><div><strong>${esc(name(c.client))}</strong><span class="small">${esc(c.topic)}</span>
              <span class="small muted">${who?.email ? esc(who.email) : ""}${who?.phone ? " · " + esc(who.phone) : ""}</span></div>${badge(c.status)}</div>
            <div class="btn-row chat-actions">${actions}</div>
            ${thread(c, true, name(c.client))}
            ${c.status === "ouvert" ? composer(c, true) : `<p class="small muted chat-hint">${c.status === "demande" ? "Le client ne peut pas encore écrire. Ouvrez la conversation pour lui répondre." : "Conversation fermée : le client peut la relire mais plus y écrire. Il peut faire une nouvelle demande."}</p>`}
          </div>`;
        }
      }
      const keep = pane.querySelector("#chatInput")?.value || "";
      pane.innerHTML = `<div class="chat-admin ${openId ? "has-open" : ""}"><div class="chat-side">${listHtml}</div><div class="chat-main">
        ${openId ? `<a class="btn btn-ghost btn-sm chat-back" href="#/admin/chat">${ico("arrow-left")} Toutes les conversations</a>` : ""}${right}</div></div>`;
      const ta = pane.querySelector("#chatInput"); if (ta && keep) ta.value = keep;
      pane.querySelectorAll("[data-st]").forEach(b => b.onclick = async () => {
        const st = b.dataset.st;
        if (st === "fermé" && !confirm(c.status === "demande" ? "Refuser cette demande ? Le client pourra en faire une nouvelle." : "Fermer la conversation ? Le client ne pourra plus y écrire.")) return;
        b.disabled = true;
        try { await setStatus(c.id, st); toast(st === "ouvert" ? "Conversation ouverte" : "Conversation fermée"); } catch (e) { toast(e.message); }
        draw(true);
      });
      if (c) { wireCompose(pane, c, draw); fillDocs(pane); }
      if (scroll) toBottom(pane);
    };
    await draw(true);
    live((p) => { if (location.hash === here) draw(true); });
  }

  return { mount, admin, STATUS };
})();

Views.chat = (el, [id], query) => Chat.mount(el, id, { query });
