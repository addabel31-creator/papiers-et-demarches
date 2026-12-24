/* =========================================================
   Messagerie d'équipe (espace conseiller) :
   - le groupe « Équipe » (tous les conseillers actifs et le gérant) ;
   - des conversations à deux, privées (même le gérant ne les lit pas) ;
   - texte, fichiers (aperçu + confirmation), liens vers un dossier client.
   Route : #/admin/messages[/<conversation>]
   ========================================================= */
const Equipe = (() => {
  const me = () => Store.s.user;
  let draft = null;          // { thread, chat_link } : préparé par « Demander l'avis »
  let channel = null, onLive = null;

  const hour = (iso) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const day = (iso) => {
    const d = new Date(iso), t = new Date(), y = new Date(Date.now() - 864e5);
    if (d.toDateString() === t.toDateString()) return "Aujourd'hui";
    if (d.toDateString() === y.toDateString()) return "Hier";
    return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  };
  const stamp = (iso) => new Date(iso).toDateString() === new Date().toDateString() ? hour(iso) : new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  const initials = (s) => (String(s || "?").split(/\s+/).map(w => w[0] || "").join("").slice(0, 2) || "?").toUpperCase();

  async function unreadMap() {
    const { data } = await sb.rpc("team_unread");
    return Object.fromEntries((data || []).map(x => [x.thread_id, x.n]));
  }
  async function unreadTotal() {
    if (aLaPlace()) return 0; // ses messages privés ne sont ni lus ni comptés
    try { return Object.values(await unreadMap()).reduce((a, n) => a + n, 0); } catch { return 0; }
  }
  function live(fn) {
    onLive = fn;
    if (!channel) channel = sb.channel("team-live")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "team_messages" }, (p) => onLive && onLive(p))
      .subscribe();
  }

  // Choisir un collègue (conversation à deux) : renvoie son id, ou null
  async function pickColleague(title, hint, essai = !!Store.me()?.test) {
    const others = (await Chat.collegues(essai)).filter(t => t.id !== me());
    if (!others.length) { toast("Aucun autre membre de l'équipe pour l'instant"); return null; }
    return new Promise((resolve) => {
      const d = document.createElement("dialog");
      d.className = "pay-dialog team-pick";
      d.innerHTML = `<h3>${esc(title)}</h3>${hint ? `<p class="small muted">${esc(hint)}</p>` : ""}
        <ul class="team-pick-list">${others.map(t => `<li><button type="button" class="inbox-item" data-id="${esc(t.id)}">
          <span class="avatar" aria-hidden="true">${esc(initials(Chat.nomComplet(t)))}</span>
          <span class="inbox-text"><strong>${esc(Chat.nomComplet(t))}</strong><span class="small muted">${Chat.statut(t)}</span></span></button></li>`).join("")}</ul>
        <div class="btn-row"><button type="button" class="btn btn-ghost" data-x>Annuler</button></div>`;
      document.body.appendChild(d); if (window.lucide) lucide.createIcons();
      const done = (v) => { d.close(); d.remove(); resolve(v); };
      d.querySelectorAll("[data-id]").forEach(b => b.onclick = () => done(b.dataset.id));
      d.querySelector("[data-x]").onclick = () => done(null);
      d.addEventListener("cancel", (e) => { e.preventDefault(); done(null); });
      d.showModal();
    });
  }
  async function openDuo(other) {
    const { data, error } = await sb.rpc("team_duo", { p_other: other });
    if (error) { toast(error.message || "Conversation impossible"); return null; }
    return data;
  }

  // « Demander l'avis d'un collègue » depuis un dossier client : le lien du dossier est déjà prêt
  async function ask(chatId, essai) {
    const who = await pickColleague("Demander l'avis de…", "Une conversation à deux s'ouvre avec le lien du dossier. Le dossier ne change pas de responsable.", essai);
    if (!who) return;
    const tid = await openDuo(who);
    if (!tid) return;
    draft = { thread: tid, chat_link: chatId };
    location.hash = "#/admin/messages/" + tid;
  }

  /* « Demander à mon gérant » (conseillers) : un prix qui manque, ou de l'aide sur le dossier.
     Le gérant reçoit un message avec le lien du dossier (son téléphone sonne). */
  const gerants = async () => (await Chat.collegues(!!Store.me()?.test)).filter(t => t.role === "gerant" && t.id !== me());
  async function ecrireDossier(uid, chatId, texte) {
    const { data: tid, error } = await sb.rpc("team_duo", { p_other: uid });
    if (error) throw error;
    const { error: e2 } = await sb.from("team_messages").insert({ thread_id: tid, body: texte, chat_link: chatId });
    if (e2) throw e2;
    return tid;
  }
  // Demande de prix : enregistrée dans le dossier, puis chaque gérant est prévenu
  async function demanderTarif(chatId, texte) {
    const { error } = await sb.rpc("tarif_demander", { p_chat: chatId, p_description: texte });
    if (error) throw error;
    if (Store.isAdmin()) return;
    await Promise.allSettled((await gerants()).map(g => ecrireDossier(g.id, chatId, "Demande de tarif : " + texte + "\nRépondez dans le dossier, au-dessus des messages.")));
  }
  async function askGerant(c, reload) {
    const gs = await gerants();
    // Ce que j'ai déjà demandé sur ce dossier : prix sans réponse, et dernière demande d'aide
    const prix = (c.demandesTarif || []).filter(x => x.statut === "en attente");
    const { data: aides } = await sb.from("team_messages").select("thread_id,body,created_at").eq("chat_link", c.id).eq("author", me()).order("created_at", { ascending: false }).limit(20);
    const aide = (aides || []).find(x => x.body && !x.body.startsWith("Demande de tarif : "));
    const d = document.createElement("dialog");
    d.className = "pay-dialog dg-dialog";
    d.innerHTML = `<form class="stack" novalidate><h3>Demander à mon gérant</h3>
      <p class="small muted" style="margin:0">${esc(c.topic || "")}. Il reçoit votre demande avec le lien du dossier. Vous restez responsable du client.</p>
      <fieldset class="dt-portee"><legend class="small">Votre demande concerne…</legend>
        <label class="check"><input type="radio" name="dg" value="tarif" checked> <span>Un prix qui manque</span></label>
        <label class="check"><input type="radio" name="dg" value="aide" ${gs.length ? "" : "disabled"}> <span>De l'aide ou un avis sur ce dossier</span></label></fieldset>
      <div data-dg-deja></div>
      ${gs.length ? "" : `<p class="small muted" style="margin:0">Aucun gérant n'est nommé pour l'instant : une demande de prix part à l'administrateur.</p>`}
      ${gs.length > 1 ? `<div class="field" data-dg-qui hidden><label for="dgQ">Quel gérant ?</label><select id="dgQ">${gs.map(g => `<option value="${esc(g.id)}">${esc(g.first_name || "Gérant")}</option>`).join("")}</select></div>` : ""}
      <div class="field"><label for="dgT">Votre demande</label><textarea id="dgT" rows="3" maxlength="500"></textarea></div>
      <p class="small" role="alert" data-dg-err hidden style="margin:0;color:var(--danger, #b42318)"></p>
      <div class="btn-row"><button type="button" class="btn btn-ghost" data-x>Annuler</button><button class="btn btn-primary">${ico("send")} Envoyer</button></div></form>`;
    document.body.appendChild(d); if (window.lucide) lucide.createIcons();
    const $ = (s) => d.querySelector(s), fermer = () => { d.close(); d.remove(); };
    const type = () => $("input[name=dg]:checked").value;
    const maj = () => {
      const q = $("[data-dg-qui]"); if (q) q.hidden = type() !== "aide";
      $("[data-dg-deja]").innerHTML = type() === "tarif"
        ? prix.map(x => `<p class="deja">${ico("hourglass")} <span><strong>Déjà envoyée, en attente de la réponse du gérant</strong><br>« ${esc(x.description)} », le ${esc(Retour.quand(x.created_at))}</span></p>`).join("")
        : aide ? `<p class="deja">${ico("check")} <span><strong>Votre dernière demande d'aide est bien envoyée</strong><br>« ${esc(aide.body.slice(0, 140))} », le ${esc(Retour.quand(aide.created_at))}. <a href="#/admin/messages/${esc(aide.thread_id)}">Voir dans Équipe</a></span></p>` : "";
      $("[data-dg-deja] a")?.addEventListener("click", () => fermer());
      $("#dgT").placeholder = type() === "tarif" ? "Ex. : traduction d'un acte de naissance pour la préfecture" : "Ex. : la CAF demande un papier que le client n'a pas, que faire ?";
    };
    d.querySelectorAll("input[name=dg]").forEach(r => r.onchange = maj); maj();
    $("[data-x]").onclick = fermer;
    d.addEventListener("cancel", (e) => { e.preventDefault(); fermer(); });
    const err = (t) => { const n = $("[data-dg-err]"); n.textContent = t; n.hidden = !t; };
    $("form").onsubmit = async (e) => {
      e.preventDefault(); err("");
      const t = $("#dgT").value.trim();
      if (t.length < 3) { err("Écrivez votre demande en quelques mots."); $("#dgT").focus(); return; }
      const tarif = type() === "tarif";
      if (tarif ? prix.some(x => Retour.pareil(x.description, t)) : aide && Retour.pareil(aide.body, t)) { err("Vous avez déjà envoyé cette demande : inutile de la renvoyer."); return; }
      const b = $(".btn-primary"); if (b.disabled) return; b.disabled = true; b.innerHTML = "Envoi en cours…";
      try {
        const qui = $("#dgQ")?.value || gs[0]?.id;
        const tid = tarif ? await demanderTarif(c.id, t) : await ecrireDossier(qui, c.id, t);
        const dest = gs.length ? "gérant" : "administrateur";
        if (tarif) Retour.confirmer(d, "Demande envoyée", gs.length ? "En attente de la réponse du gérant" : "En attente de la réponse de l'administrateur", "La réponse s'affichera dans ce dossier, au-dessus des messages. Inutile de renvoyer la demande.");
        else Retour.confirmer(d, "Demande envoyée", "En attente de la réponse du " + dest, "La réponse arrivera dans « Équipe ». Inutile de renvoyer la demande.", { href: "#/admin/messages/" + tid, label: "Voir ma demande" });
        if (reload) await reload(true);
      } catch (x) { console.error(x); err("La demande n'est pas partie. Vérifiez votre connexion, puis réessayez."); if (b.isConnected) { b.disabled = false; b.innerHTML = ico("send") + " Envoyer"; if (window.lucide) lucide.createIcons(); } }
    };
    d.showModal(); $("#dgT").focus();
  }

  async function sendFile(threadId, blob, name, thumbBlob) {
    const ext = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "application/msword": "doc",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx", "application/vnd.oasis.opendocument.text": "odt" }[blob.type] || "bin";
    const base = `equipe/${threadId}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    let thumb;
    if (!thumbBlob && blob.type === "application/pdf" && typeof Scan !== "undefined") thumbBlob = (await Scan.apercuPdf(blob))?.thumb;
    if (thumbBlob) { const { error } = await sb.storage.from("chat").upload(base + "-apercu.jpg", thumbBlob, { contentType: "image/jpeg" }); if (!error) thumb = base + "-apercu.jpg"; }
    const { error: e1 } = await sb.storage.from("chat").upload(`${base}.${ext}`, blob, { contentType: blob.type });
    if (e1) throw new Error("Le fichier n'a pas pu être envoyé (10 Mo maximum)");
    const { error: e2 } = await sb.from("team_messages").insert({ thread_id: threadId, attachment: { path: `${base}.${ext}`, name, mime: blob.type, size: blob.size, ...(thumb ? { thumb } : {}) } });
    if (e2) throw new Error("Le fichier n'a pas pu être envoyé");
  }

  let envoiEq = false; // un envoi à la fois
  async function mount(pane, openId) {
    const here = location.hash;
    const team = await Chat.team(), groupe = await Chat.collegues(!!Store.me()?.test);
    const first = Object.fromEntries(team.map(t => [t.id, t.first_name || "Conseiller"]));
    const label = (t) => t.kind === "groupe" ? "Équipe" : first[t.a === me() ? t.b : t.a] || "Ancien collègue";

    const draw = async (scroll) => {
      const [{ data: threads, error }, unread] = await Promise.all([
        sb.from("team_threads").select("*").order("updated_at", { ascending: false }), unreadMap()]);
      if (location.hash !== here) return;
      if (error) { pane.innerHTML = `<div class="notice">${ico("triangle-alert")}<p>La messagerie n'a pas pu être chargée.</p></div>`; return; }
      const list = [...threads.filter(t => t.kind === "groupe"), ...threads.filter(t => t.kind === "duo")];
      const cur = list.find(t => t.id === openId);
      const item = (t) => `<li><a class="inbox-item ${t.id === openId ? "on" : ""} ${unread[t.id] ? "unread" : ""}" href="#/admin/messages/${t.id}">
        <span class="avatar ${t.kind === "groupe" ? "team-group" : ""}" aria-hidden="true">${t.kind === "groupe" ? ico("users-round") : esc(initials(label(t)))}</span>
        <span class="inbox-text"><span class="inbox-top"><strong>${esc(label(t))}</strong><span class="small muted">${stamp(t.updated_at)}</span></span>
          <span class="small muted">${t.kind === "groupe" ? "Tous les conseillers" : "Conversation privée"}</span></span>
        ${unread[t.id] ? `<span class="badge accent" aria-label="${unread[t.id]} non lu${unread[t.id] > 1 ? "s" : ""}">${unread[t.id]}</span>` : ""}</a></li>`;
      const side = `<div class="team-side-head"><h3>${ico("messages-square")} Messages de l'équipe</h3>
          <button type="button" class="btn btn-ghost btn-sm" data-new>${ico("plus")} Nouvelle conversation</button></div>
        <ul class="inbox-list">${list.map(item).join("")}</ul>`;

      let main = `<div class="card chat-empty"><p class="muted">${ico("messages-square")} Choisissez une conversation, ou écrivez à un collègue avec « Nouvelle conversation ».</p></div>`;
      if (cur) {
        const { data: msgs } = await sb.from("team_messages").select("*").eq("thread_id", cur.id).order("created_at").limit(500);
        const links = [...new Set([...(msgs || []).map(m => m.chat_link), draft?.thread === cur.id ? draft.chat_link : null].filter(Boolean))];
        const chats = links.length ? Object.fromEntries(((await sb.from("chats").select("id,client,topic").in("id", links)).data || []).map(c => [c.id, c])) : {};
        if (location.hash !== here) return;
        const cname = (uid) => Store.s.users.find(u => u.id === uid)?.name || "Client";
        const linkCard = (id) => { const c = chats[id];
          return `<a class="team-link" href="#/admin/chat/${esc(id)}">${ico("folder-open")}<span><strong>${c ? "Dossier de " + esc(cname(c.client)) : "Dossier client"}</strong><span class="small">${c ? esc(c.topic) : "Ouvrir le dossier"}</span></span>${ico("chevron-right")}</a>`; };
        let lastDay = "";
        const bubbles = (msgs || []).map(m => {
          const mine = m.author === me(), d = day(m.created_at), sep = d !== lastDay ? `<li class="chat-day">${esc(d)}</li>` : "";
          lastDay = d;
          const a = m.attachment;
          const file = a ? `<div class="msg-file"><a class="msg-doc" data-doc="${esc(a.path)}" target="_blank" rel="noopener" aria-label="Ouvrir le fichier">${a.thumb || /^image\//.test(a.mime || "") ? `<img data-thumb="${esc(a.thumb || a.path)}" alt="Aperçu du fichier" loading="lazy">` : `<span class="msg-pdf">${ico("file-text")} ${a.mime === "application/pdf" ? "PDF" : "Word"}</span>`}</a>
            <span class="msg-file-name">${ico("paperclip")} ${esc(a.name || "Fichier")}</span>
            <div class="msg-file-acts"><a class="btn btn-ghost btn-sm" data-doc="${esc(a.path)}" target="_blank" rel="noopener">${ico("eye")} Ouvrir</a></div></div>` : "";
          return `${sep}<li class="msg ${mine ? "mine" : "theirs"}">${m.chat_link ? linkCard(m.chat_link) : ""}${file}${m.body ? `<div class="msg-bubble">${esc(m.body).replace(/\n/g, "<br>")}</div>` : ""}
            <span class="msg-meta">${mine ? esc(first[me()] || "Vous") + " (vous)" : esc(first[m.author] || "Ancien collègue")} · ${hour(m.created_at)}${mine ? Retour.etat() : ""}</span></li>`;
        }).join("");
        const pend = draft?.thread === cur.id ? draft.chat_link : null;
        main = `<div class="card chat-box team-box">
          <div class="chat-head"><div><strong>${esc(label(cur))}</strong><span class="small muted">${cur.kind === "groupe"
            ? "Groupe de toute l'équipe : " + esc(groupe.map(t => t.id === me() ? (t.first_name || "?") + " (vous)" : t.first_name || "?").join(", "))
            : ico("lock") + " Conversation privée entre " + esc(first[me()] || "vous") + " (vous) et " + esc(label(cur))}</span></div></div>
          <ol class="chat-thread" aria-label="Messages">${bubbles || `<li class="chat-day">Pas encore de message. Écrivez le premier !</li>`}</ol>
          ${pend ? `<div class="team-draft-link">${linkCard(pend)}<button type="button" class="btn btn-ghost btn-sm" data-unlink aria-label="Retirer le lien du dossier">${ico("x")}</button></div>` : ""}
          <form class="chat-compose" data-tcompose>
            <label class="sr-only" for="teamInput">Votre message</label>
            <button type="button" class="btn btn-ghost chat-photo" data-tfile aria-label="Joindre un fichier (PDF, photo, Word)" title="Joindre un fichier">${ico("paperclip")}</button>
            <input type="file" accept="${Chat.files.ACCEPT_FICHIER}" data-tfile-in hidden>
            <textarea id="teamInput" rows="1" maxlength="4000" placeholder="${pend ? "Votre question sur ce dossier…" : "Écrire un message…"}"></textarea>
            <button class="btn btn-primary" aria-label="Envoyer">${ico("send")}</button></form></div>`;
      }
      const keep = pane.querySelector("#teamInput")?.value || "";
      pane.innerHTML = `<div class="chat-admin inbox team-msgs ${cur ? "has-open" : ""}"><div class="chat-side">${side}</div><div class="chat-main">
        ${cur ? `<a class="btn btn-ghost btn-sm chat-back" href="#/admin/messages">${ico("arrow-left")} Toutes les conversations</a>` : ""}${main}</div></div>`;
      if (window.lucide) lucide.createIcons();

      pane.querySelector("[data-new]").onclick = async () => {
        const who = await pickColleague("Écrire à…", "Une conversation à deux, que vous seuls pouvez lire.");
        if (!who) return;
        const tid = await openDuo(who);
        if (tid) location.hash = "#/admin/messages/" + tid;
      };
      if (!cur) return;
      sb.rpc("team_mark_read", { p_thread: cur.id }).then(() => refreshBadge(), () => {});
      Chat.files.fillDocs(pane);
      const f = pane.querySelector("[data-tcompose]"), ta = f.querySelector("textarea");
      if (keep) ta.value = keep;
      ta.oninput = () => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 160) + "px"; };
      ta.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && matchMedia("(pointer: fine)").matches) { e.preventDefault(); f.requestSubmit(); } };
      const un = pane.querySelector("[data-unlink]"); if (un) un.onclick = () => { draft = null; draw(false); };
      f.onsubmit = async (e) => {
        e.preventDefault();
        const body = ta.value.trim(), link = draft?.thread === cur.id ? draft.chat_link : null;
        if (!body && !link) return;
        const btn = f.querySelector(".btn-primary"); if (btn.disabled || envoiEq) return; btn.disabled = true; envoiEq = true;
        const fil = pane.querySelector(".chat-thread"); fil.querySelectorAll("[data-suivi]").forEach(n => n.remove());
        fil.insertAdjacentHTML("beforeend", `<li class="msg mine msg-envoi" data-suivi role="status"><div class="msg-bubble">${esc(body || "Dossier").replace(/\n/g, "<br>")}</div><span class="msg-meta">Envoi en cours…</span></li>`);
        fil.lastElementChild.scrollIntoView({ block: "nearest" }); ta.value = "";
        let error; try { ({ error } = await sb.from("team_messages").insert({ thread_id: cur.id, body, ...(link ? { chat_link: link } : {}) })); } catch (x) { error = x; }
        envoiEq = false; btn.disabled = false;
        if (error) {
          console.error(error);
          const t2 = pane.querySelector("#teamInput"), f2 = pane.querySelector(".chat-thread"); if (t2 && !t2.value) t2.value = body;
          f2?.querySelectorAll("[data-suivi]").forEach(n => n.remove());
          f2?.insertAdjacentHTML("beforeend", `<li class="msg mine msg-rate" data-suivi role="alert">${ico("triangle-alert")} <span>Message non envoyé. Votre texte est gardé dans la case : réessayez.</span></li>`);
          f2?.lastElementChild.scrollIntoView({ block: "nearest" }); return;
        }
        if (link) draft = null;
        draw(true);
      };
      const fin = f.querySelector("[data-tfile-in]");
      f.querySelector("[data-tfile]").onclick = () => fin.click();
      fin.onchange = async () => {
        const file = fin.files[0]; fin.value = "";
        if (!file) return;
        if (file.size > 10 * 1024 * 1024) return toast("Fichier trop lourd : 10 Mo maximum");
        const blob = await Chat.files.prepFile(file);
        if (!blob) return toast("Format non accepté : PDF, photo ou document Word");
        const choice = await Chat.files.confirmFile(blob, file.name, "votre collègue");
        if (choice === "change") return fin.click();
        if (choice !== "send") return;
        toast("Envoi du fichier…");
        try { await sendFile(cur.id, blob, file.name); toast("Fichier envoyé"); } catch (err) { toast(err.message); }
        draw(true);
      };
      if (scroll) pane.querySelector(".chat-thread")?.lastElementChild?.scrollIntoView({ block: "end" });
    };
    await draw(true);
    let t = 0;
    live(() => { clearTimeout(t); t = setTimeout(() => { if (location.hash === here) draw(true); else refreshBadge(); }, 300); });
  }

  // Pastille « non lus » sur l'onglet Messages
  async function refreshBadge() {
    const n = await unreadTotal();
    document.querySelectorAll("[data-team-badge]").forEach(b => { b.textContent = n || ""; b.hidden = !n; });
  }

  return { mount, ask, askGerant, demanderTarif, unreadTotal, refreshBadge, live };
})();
