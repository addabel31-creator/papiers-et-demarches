/* Espace conseiller : onglet « Outils » pour travailler sur les dossiers des clients.
   Pièces à fournir et formulaires de chaque démarche, courriers à l'administration (modèles),
   annuaire des administrations, formulaires CERFA, CV, rappel de renouvellement.
   Ces outils ne sont plus sur le site client. */
const Outils = (() => {
  const LISTE = [
    { id: "pieces", label: "Pièces à fournir et formulaires", icon: "list-checks", desc: "Pour chaque démarche : la liste des pièces, les formulaires CERFA, le délai et le site officiel." },
    { id: "courrier", label: "Écrire à l'administration", icon: "mail", desc: "Modèles de lettres pour la mairie, la CAF, la préfecture… avec l'adresse officielle, à imprimer." },
    { id: "annuaire", label: "Annuaire des administrations", icon: "map-pin", desc: "Adresse, téléphone et horaires d'une mairie, préfecture, CAF, CPAM…" },
    { id: "cerfa", label: "Formulaires CERFA", icon: "file-text", desc: "Trouver le bon formulaire et le télécharger." },
    { id: "cv", label: "Générateur de CV", icon: "file-user", desc: "Un CV propre et imprimable pour un client." },
    { id: "delais", label: "Rappel de renouvellement", icon: "alarm-clock", desc: "Quand déposer la demande de renouvellement d'un titre." },
  ];

  function mount(pane, sub, query) {
    const t = LISTE.find(x => x.id === sub);
    if (!t) {
      pane.innerHTML = `<div class="card-head" style="margin-bottom:12px"><h2 style="margin:0">Outils</h2></div>
        <div class="tool-list">${LISTE.map(x => `<a class="card" href="#/admin/outils/${x.id}">${ico(x.icon)}<span><h3>${x.label}</h3><span class="muted small">${x.desc}</span></span></a>`).join("")}</div>`;
      if (window.lucide) lucide.createIcons();
      return;
    }
    pane.innerHTML = `<p class="outil-back"><a href="#/admin/outils">${ico("arrow-left")} Outils</a></p>
      <h2 class="outil-title">${ico(t.icon)} ${t.label}</h2><div id="outil"></div>`;
    const box = pane.querySelector("#outil");
    if (t.id === "pieces") pieces(box, query);
    else if (t.id === "courrier") Views.courrier(box, [], query || new URLSearchParams());
    else ({ annuaire: toolAnnuaire, cerfa: toolCerfa, cv: toolCV, delais: toolDelais })[t.id](box);
    // Les liens « Écrire à ce service » de l'annuaire restent dans l'espace conseiller
    box.querySelectorAll('a[href^="#/courrier"]').forEach(a => a.setAttribute("href", a.getAttribute("href").replace("#/courrier", "#/admin/outils/courrier")));
    if (window.lucide) lucide.createIcons();
  }

  /* Pièces à fournir : on cherche la démarche, on voit tout ce qu'il faut pour le dossier */
  function pieces(box, query) {
    const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    let q = "", cur = query?.get("d") || null;
    box.innerHTML = `<div class="search-box" style="margin:0 0 12px">${ico("search")}<label for="pq" class="sr-only">Rechercher une démarche</label>
        <input id="pq" placeholder="Rechercher : RSA, carte grise, CERFA 15186…" autocomplete="off"></div>
      <div id="pRes"></div>`;
    const res = box.querySelector("#pRes");
    const liste = () => {
      const nq = norm(q.trim());
      const found = DEMARCHES.filter(d => !nq || norm(d.title + " " + d.summary + " " + d.cerfa.map(f => f.num + " " + f.label).join(" ")).includes(nq));
      res.innerHTML = CATEGORIES.map(c => {
        const ds = found.filter(d => d.cat === c.id); if (!ds.length) return "";
        return `<section class="dem-group"><h3>${ico(c.icon)} ${esc(c.label)}</h3><ul class="outil-dems">${ds.map(d =>
          `<li><button type="button" class="linklike" data-d="${d.id}">${esc(d.title)}</button></li>`).join("")}</ul></section>`;
      }).join("") || `<p class="muted">Aucune démarche ne correspond.</p>`;
      res.querySelectorAll("[data-d]").forEach(b => b.onclick = () => { cur = b.dataset.d; fiche(); });
      if (window.lucide) lucide.createIcons();
    };
    const fiche = () => {
      const d = DEMARCHES.find(x => x.id === cur); if (!d) { cur = null; return liste(); }
      const p = typeof piecesOf === "function" ? piecesOf(d) : { precise: false, docs: d.docs, source: d.official, extra: [], cerfa: d.cerfa, note: "" };
      const lien = (l) => `<a class="outil-src" href="${esc(l.url)}" target="_blank" rel="noopener">${ico("external-link")} ${esc(l.label)}</a>`;
      res.innerHTML = `<button type="button" class="btn btn-ghost btn-sm" data-retour style="margin-bottom:12px">${ico("arrow-left")} Toutes les démarches</button>
        <section class="card printable outil-fiche">
          <div class="card-head"><h3 style="margin:0">${esc(d.title)}</h3>
            <button type="button" class="btn btn-ghost btn-sm" data-print>${ico("printer")} Imprimer</button></div>
          <p class="muted small" style="margin:4px 0 12px">${esc(d.summary)}</p>
          <p class="small" style="margin:0 0 12px">${ico("clock")} Délai indicatif : <strong>${esc(d.delay)}</strong>${d.feeNote ? ` · ${ico("receipt")} ${esc(d.feeNote)}` : ""}</p>
          ${p.source ? `<div class="outil-off"><strong>${ico("landmark")} Liste officielle des pièces</strong>${lien(p.source)}${p.extra.map(lien).join("")}</div>` : ""}
          <h4>Pièces à fournir${p.precise ? "" : ` <span class="outil-warn">indicatif, à vérifier sur le site officiel</span>`}</h4>
          ${p.docs.length ? `<ul class="outil-docs">${p.docs.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
          ${p.note ? `<p class="small outil-note">${ico("info")} ${esc(p.note)}</p>` : ""}
          ${p.docs.length ? `<button type="button" class="btn btn-sm" data-copy>${ico("copy")} Copier la liste pour le client</button>` : ""}
          ${p.cerfa.length ? `<h4>Formulaires CERFA</h4>${p.cerfa.map(f => `<div class="cerfa-row"><div><strong>CERFA n° ${esc(f.num)}</strong><br><span class="muted small">${esc(f.label)}</span></div>
            <a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="https://www.service-public.gouv.fr/particuliers/recherche?keyword=cerfa%20${encodeURIComponent(String(f.num).split(" ")[0])}">${ico("download")} Télécharger</a></div>`).join("")}` : ""}
        </section>`;
      res.querySelector("[data-retour]").onclick = () => { cur = null; liste(); };
      res.querySelector("[data-print]").onclick = () => window.print();
      res.querySelector("[data-copy]")?.addEventListener("click", async () => {
        const txt = `Bonjour,\n\nPour votre démarche « ${d.title} », j'ai besoin des documents suivants :\n${p.docs.map(x => "- " + x).join("\n")}\n\n${p.source ? `La liste officielle est ici : ${p.source.url}\n\n` : ""}Vous pouvez les prendre en photo ici, dans la conversation.`;
        try { await navigator.clipboard.writeText(txt); toast("Liste copiée : collez-la dans la conversation du client"); }
        catch { toast("Copie impossible sur cet appareil"); }
      });
      if (window.lucide) lucide.createIcons();
    };
    box.querySelector("#pq").oninput = (e) => { q = e.target.value; cur = null; liste(); };
    cur ? fiche() : liste();
  }

  return { mount };
})();
