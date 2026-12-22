/* =========================================================
   Propositions d'adresses pendant la saisie (France).
   Service public gratuit de l'État (Géoplateforme / Base Adresse Nationale) :
   seules les lettres tapées lui sont envoyées. Les adresses proches de
   Toulouse passent en premier. On peut toujours écrire l'adresse à la main.
   Adresse.brancher(champ, (a) => { a.rue, a.cp, a.ville, a.libelle })
   ========================================================= */
const Adresse = (() => {
  const URL_API = "https://data.geopf.fr/geocodage/search";
  let n = 0;

  function brancher(champ, choisir) {
    if (!champ || champ.dataset.adr) return;
    champ.dataset.adr = "1";
    const id = "adr" + (++n);
    const box = document.createElement("ul");
    box.className = "adr-liste"; box.id = id; box.setAttribute("role", "listbox"); box.hidden = true;
    champ.insertAdjacentElement("afterend", box);
    champ.parentElement.classList.add("adr-zone");
    champ.setAttribute("role", "combobox"); champ.setAttribute("aria-autocomplete", "list");
    champ.setAttribute("aria-controls", id); champ.setAttribute("aria-expanded", "false");
    let res = [], actif = -1, minuteur = 0, ctrl = null;

    const fermer = () => { box.hidden = true; champ.setAttribute("aria-expanded", "false"); champ.removeAttribute("aria-activedescendant"); actif = -1; };
    const montrer = () => {
      if (!res.length) return fermer();
      box.innerHTML = res.map((a, i) => `<li role="option" id="${id}-${i}" data-i="${i}" aria-selected="${i === actif}">${ico("map-pin")}<span><strong>${esc(a.rue)}</strong><span class="small muted"> ${esc(a.cp)} ${esc(a.ville)}</span></span></li>`).join("");
      box.hidden = false; champ.setAttribute("aria-expanded", "true");
      if (actif >= 0) champ.setAttribute("aria-activedescendant", `${id}-${actif}`);
    };
    const prendre = (i) => { const a = res[i]; if (!a) return; fermer(); res = []; choisir(a); };

    async function chercher(q) {
      if (ctrl) ctrl.abort();
      ctrl = new AbortController();
      try {
        const u = `${URL_API}?index=address&autocomplete=1&limit=6&lat=43.6045&lon=1.444&q=${encodeURIComponent(q)}`;
        const r = await fetch(u, { signal: ctrl.signal });
        if (!r.ok) return;
        const j = await r.json();
        if (champ.value.trim() !== q) return; // le texte a changé entre-temps
        // Numéro tapé (« 12 », « 12 bis ») gardé même si la rue n'a pas ses numéros enregistrés
        const num = (q.match(/^(\d+\s*(?:bis|ter|quater|[a-d])?)\b/i) || [])[1]?.replace(/\s+/g, " ").trim() || "";
        res = (j.features || []).map(f => f.properties || {}).filter(p => p.name && p.postcode)
          .map(p => { const rue = num && !/^\d/.test(p.name) ? num + " " + p.name : p.name;
            return { rue, cp: p.postcode, ville: p.city || "", libelle: `${rue} ${p.postcode} ${p.city || ""}`.trim() }; });
        actif = -1; montrer();
      } catch { /* hors ligne ou recherche remplacée : on laisse la saisie à la main */ }
    }

    champ.addEventListener("input", () => {
      clearTimeout(minuteur);
      const q = champ.value.trim();
      if (q.length < 3 || q.length > 200) { res = []; return fermer(); }
      minuteur = setTimeout(() => chercher(q), 250);
    });
    champ.addEventListener("keydown", (e) => {
      if (box.hidden) return;
      if (e.key === "ArrowDown") { e.preventDefault(); actif = (actif + 1) % res.length; montrer(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); actif = (actif - 1 + res.length) % res.length; montrer(); }
      else if (e.key === "Enter" && actif >= 0) { e.preventDefault(); prendre(actif); }
      else if (e.key === "Escape") { fermer(); }
    });
    champ.addEventListener("blur", () => setTimeout(fermer, 150));
    box.addEventListener("mousedown", (e) => { const li = e.target.closest("[data-i]"); if (li) { e.preventDefault(); prendre(+li.dataset.i); } });
  }
  return { brancher };
})();
