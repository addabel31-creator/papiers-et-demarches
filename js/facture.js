/* Facture d'un traducteur : même modèle pour tous.
   Le contenu est figé par la base le jour de l'émission (trad_facturer) ; ici, seulement l'affichage.
   Utilisé dans l'espace du traducteur et par les gérants. */
const FactureTrad = (() => {
  const e = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const eur = (c) => (c / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  const jour = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });
  const par = (s, n) => String(s || "").replace(new RegExp(`(.{${n}})(?=.)`, "g"), "$1 ");
  const siret = (s) => String(s || "").replace(/^(\d{3})(\d{3})(\d{3})(\d{5})$/, "$1 $2 $3 $4");
  // « Jugement de divorce (3 pages) »
  const detail = (ls) => (ls || []).map(l => { const t = TARIFS_TRAD.find(x => x.id === l.type); if (!t) return ""; const u = t.unite.split(" ").pop().replace(/^l'/, ""); return t.label + (l.qte > 1 || u === "page" ? ` (${l.qte} ${u}${l.qte > 1 ? "s" : ""})` : ""); }).filter(Boolean).join(", ");
  // Message « envoyez-nous l'original » : l'adresse est écrite dessous, en toutes lettres
  const message = (body, adresse) => e(body).replace(/\n/g, "<br>") + (/^Merci de nous envoyer l'original tamponné/.test(body)
    ? `<br><strong>${adresse ? e(adresse).replace(/\n/g, "<br>") : "L'adresse n'est plus affichée : demandez-la à l'agence."}</strong>` : "");
  // paye (date) : la même feuille devient le reçu de paiement
  const nomme = (f, paye) => (paye ? "Reçu de paiement " : "Facture ") + f.numero;
  function html(f, paye) {
    const c = f.contenu, m = c.emetteur, a = c.client, br = (s) => e(s).replace(/\n/g, "<br>");
    return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(nomme(f, paye))}</title><style>
*{box-sizing:border-box}body{margin:0;background:#eef2f1;color:#131820;font:16px/1.5 Arial,Helvetica,sans-serif}
.f{max-width:760px;margin:20px auto;background:#fff;padding:40px;overflow-wrap:anywhere}
.h{display:flex;flex-wrap:wrap;justify-content:space-between;gap:20px;border-bottom:3px solid #0b6b61;padding-bottom:20px}h1{font-size:30px;margin:0;color:#0b6b61}.h p,.d p{margin:0}
.d{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin:26px 0}.k{font-size:13px;color:#59626f;margin-bottom:4px!important}
table{width:100%;border-collapse:collapse;margin:10px 0 0}th{text-align:left;font-size:13px;color:#59626f;padding:8px 0;border-bottom:1px solid #cfd8d6}td{padding:12px 0;vertical-align:top;border-bottom:1px solid #e4e9e8}td+td,th+th{text-align:right;white-space:nowrap;padding-left:16px}.t td{border:0;padding:4px 0}.t tr:last-child td{font-size:20px;font-weight:700;padding-top:10px}
.v{margin-top:28px;padding:16px;background:#f3f6f5}.v p{margin:0}.m{font-size:13px;color:#59626f;margin-top:22px}.x{background:#8a5a00;color:#fff;text-align:center;font-weight:700;padding:8px}
@media(max-width:560px){.f{padding:22px 18px;margin:16px 0}.d{grid-template-columns:1fr;gap:18px}}
@media print{body{background:#fff}.f{margin:0;padding:0;max-width:none}@page{margin:18mm}}</style></head><body>
<div class="f">${c.test ? `<p class="x">Essai, sans valeur</p>` : ""}<div class="h"><div><h1>${paye ? "Reçu de paiement" : "Facture"}</h1><p>${paye ? "Facture " : ""}n° ${e(f.numero)}</p></div><div>${paye ? `<p><strong>Payée le ${e(jour(paye))}</strong></p>` : ""}<p>${paye ? "Facture émise" : "Émise"} le ${e(jour(f.emise_at))}</p><p>Prestation du ${e(jour(c.prestation_at))}</p></div></div>
<div class="d"><div><p class="k">${paye ? "Payé à" : "De"}</p><p><strong>${e(m.nom)}</strong><br>${br(m.adresse)}<br>SIRET ${e(siret(m.siret))}${m.num_tva ? `<br>TVA ${e(m.num_tva)}` : ""}</p></div><div><p class="k">${paye ? "Payé par" : "Pour"}</p><p><strong>${e(a.nom)}</strong><br>${br(a.adresse)}<br>SIRET ${e(siret(a.siret))}</p></div></div>
<table><tr><th>Prestation</th><th>Montant${m.tva ? " HT" : ""}</th></tr><tr><td>${e(c.objet)}${detail(c.lignes) ? `<br>${e(detail(c.lignes))}` : ""}</td><td>${eur(c.ht)}</td></tr></table>
<table class="t">${m.tva ? `<tr><td>Total HT</td><td>${eur(c.ht)}</td></tr><tr><td>TVA 20 %</td><td>${eur(c.tva)}</td></tr>` : ""}<tr><td>${paye ? "Montant payé" : "Total à payer"}</td><td>${eur(c.ttc)}</td></tr></table>
${m.tva ? "" : `<p>TVA non applicable, article 293 B du Code général des impôts.</p>`}
<div class="v"><p class="k">${paye ? "Payé par virement le " + e(jour(paye)) : "Paiement par virement, à réception de la facture"}</p><p>Titulaire : <strong>${e(m.titulaire)}</strong><br>IBAN : <strong>${e(par(m.iban, 4))}</strong></p></div>
${paye ? "" : `<p class="m">Pas d'escompte pour paiement anticipé. En cas de retard : pénalités au taux de trois fois l'intérêt légal et indemnité forfaitaire de 40 € pour frais de recouvrement.</p>`}</div></body></html>`;
  }
  // Dans la page même : une fenêtre vide s'affiche en tout petit sur téléphone
  function ouvrir(f, paye) {
    const d = document.createElement("dialog"); d.className = "fac-dialog"; d.setAttribute("aria-label", nomme(f, paye));
    d.innerHTML = `<div class="fac-barre"><button type="button" class="btn btn-primary btn-sm" data-pdf>Télécharger en PDF</button><button type="button" class="btn btn-ghost btn-sm" data-fermer>Fermer</button></div><iframe title="${e(nomme(f, paye))}" sandbox="allow-same-origin allow-modals"></iframe>`;
    const vue = d.querySelector("iframe"); vue.srcdoc = html(f, paye);
    d.querySelector("[data-pdf]").onclick = () => { let b; try { b = pdf(f, paye); } catch { return vue.contentWindow.print(); } enregistrer(b, nomme(f, paye) + ".pdf"); };
    d.querySelector("[data-fermer]").onclick = () => d.close();
    d.addEventListener("close", () => d.remove());
    document.body.appendChild(d); d.showModal(); return true;
  }
  /* ---------- Vrai fichier PDF, fabriqué dans l'appareil (texte net, une page A4) ---------- */
  const LARG = "278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584".split(" ").map(Number);
  const SPEC = { "€": 128, "…": 133, "Œ": 140, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "–": 150, "—": 151, "œ": 156 };
  // Lettres que la police du PDF ne connaît pas : sans accent, sinon null (on passe par l'impression)
  function lettres(s) {
    let r = "";
    for (const ch of String(s ?? "").replace(/[\u00a0\u202f\u2009]/g, " ")) {
      const n = SPEC[ch] || (ch.charCodeAt(0) < 256 ? ch.charCodeAt(0) : 0);
      if (n) { r += String.fromCharCode(n); continue; }
      const nu = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if (!nu || /[^\x20-\x7e]/.test(nu)) throw new Error("lettre");
      r += nu;
    }
    return r;
  }
  const large = (s, t, g) => [...s].reduce((n, ch) => { const k = ch.normalize("NFD").charCodeAt(0); return n + (LARG[k - 32] || 556); }, 0) * t * (g ? 1.06 : 1) / 1000;
  function couper(s, t, max, g) {
    const out = [];
    for (const l of String(s ?? "").split("\n")) {
      let cur = "";
      for (let mot of lettres(l).split(" ")) {
        while (large(mot, t, g) > max) { let k = mot.length; while (large(mot.slice(0, k), t, g) > max) k--; if (cur) { out.push(cur); cur = ""; } out.push(mot.slice(0, k)); mot = mot.slice(k); }
        const essai = cur ? cur + " " + mot : mot;
        if (large(essai, t, g) > max) { out.push(cur); cur = mot; } else cur = essai;
      }
      out.push(cur);
    }
    return out;
  }
  function feuille() {
    let ops = "";
    const coul = { encre: "0.075 0.094 0.125", gris: "0.35 0.385 0.435", vert: "0.043 0.42 0.38", ambre: "0.54 0.353 0" };
    const p = {
      y: 60,
      // o : t taille, g gras, c couleur, d aligné à droite sur x, l largeur, i interligne ; y descend tout seul
      texte(x, s, o = {}) { const t = o.t || 11; for (const l of couper(s, t, o.l || 495, o.g)) { p.y += o.i || t * 1.4; const px = o.d ? x - (/^[\d\s,€\x80-]+$/.test(l) ? large(l, t) : large(l, t, o.g)) : x; ops += `BT /${o.g ? "G" : "N"} ${t} Tf ${coul[o.c || "encre"]} rg ${px.toFixed(1)} ${(842 - p.y).toFixed(1)} Td (${l.replace(/[\\()]/g, "\\$&")}) Tj ET\n`; } return p; },
      trait(c = "gris", e = .7) { ops += `${coul[c]} RG ${e} w 50 ${(842 - p.y).toFixed(1)} m 545 ${(842 - p.y).toFixed(1)} l S\n`; return p; },
      fond(h) { ops += `0.953 0.965 0.961 rg 50 ${(842 - p.y - h).toFixed(1)} 495 ${h} re f\n`; return p; },
      saut(n) { p.y += n; return p; },
      fichier() {
        const o = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</N 5 0 R/G 6 0 R>>>>>>", `<</Length ${ops.length}>>\nstream\n${ops}\nendstream`,
          "<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>", "<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>"];
        let s = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"; const pos = o.map((x, i) => { const n = s.length; s += `${i + 1} 0 obj\n${x}\nendobj\n`; return n; }), xr = s.length;
        s += `xref\n0 ${o.length + 1}\n0000000000 65535 f \n${pos.map(n => String(n).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<</Size ${o.length + 1}/Root 1 0 R>>\nstartxref\n${xr}\n%%EOF`;
        return new Blob([Uint8Array.from(s, ch => ch.charCodeAt(0))], { type: "application/pdf" });
      },
    };
    return p;
  }
  function pdf(f, paye) {
    const c = f.contenu, m = c.emetteur, a = c.client, p = feuille();
    if (c.test) p.texte(50, "Essai, sans valeur", { g: 1, c: "ambre" });
    const haut = p.y; p.texte(50, paye ? "Reçu de paiement" : "Facture", { t: 26, g: 1, c: "vert" }).texte(50, (paye ? "Facture n° " : "n° ") + f.numero);
    const bas = p.y; p.y = haut; p.texte(545, paye ? "Payée le " + jour(paye) : "Émise le " + jour(f.emise_at), { d: 1, i: 22 }).texte(545, "Prestation du " + jour(c.prestation_at), { d: 1 });
    p.y = Math.max(bas, p.y) + 14; p.trait("vert", 2).saut(14);
    const y0 = p.y, bloc = (x, titre, z, tva) => { p.y = y0; p.texte(x, titre, { t: 9.5, c: "gris" }).texte(x, z.nom, { g: 1, l: 230 }).texte(x, z.adresse, { l: 230 }).texte(x, "SIRET " + siret(z.siret), { l: 230 }); if (tva) p.texte(x, "TVA " + tva, { l: 230 }); return p.y; };
    p.y = Math.max(bloc(50, paye ? "Payé à" : "De", m, m.num_tva), bloc(310, paye ? "Payé par" : "Pour", a)) + 26;
    const y1 = p.y; p.texte(50, "Prestation", { t: 9.5, c: "gris" }); p.y = y1; p.texte(545, "Montant" + (m.tva ? " HT" : ""), { t: 9.5, c: "gris", d: 1 }).saut(6).trait().saut(4);
    const y2 = p.y; p.texte(50, c.objet, { l: 380 }); if (detail(c.lignes)) p.texte(50, detail(c.lignes), { l: 380 });
    const y3 = p.y; p.y = y2; p.texte(545, eur(c.ht), { d: 1 }); p.y = Math.max(y3, p.y) + 10; p.trait().saut(6);
    const total = (t, v, o = {}) => { const y = p.y; p.texte(50, t, o); p.y = y; p.texte(545, eur(v), { ...o, d: 1 }); };
    if (m.tva) { total("Total HT", c.ht); total("TVA 20 %", c.tva); }
    total(paye ? "Montant payé" : "Total à payer", c.ttc, { t: 15, g: 1, i: 26 });
    if (!m.tva) p.saut(8).texte(50, "TVA non applicable, article 293 B du Code général des impôts.");
    p.saut(20).fond(68).saut(6).texte(62, paye ? "Payé par virement le " + jour(paye) : "Paiement par virement, à réception de la facture", { t: 9.5, c: "gris" }).texte(62, "Titulaire : " + m.titulaire, { g: 1, l: 470 }).texte(62, "IBAN : " + par(m.iban, 4), { g: 1, l: 470 });
    if (!paye) p.saut(26).texte(50, "Pas d'escompte pour paiement anticipé. En cas de retard : pénalités au taux de trois fois l'intérêt légal et indemnité forfaitaire de 40 € pour frais de recouvrement.", { t: 9, c: "gris" });
    return p.fichier();
  }
  function enregistrer(blob, nom) {
    const u = URL.createObjectURL(blob), l = document.createElement("a");
    l.href = u; l.download = nom; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  }
  // Faux si le nom contient des lettres que le PDF ne sait pas écrire : on ouvre alors la facture à imprimer
  function telecharger(f) {
    let b; try { b = pdf(f); } catch { return ouvrir(f); }
    enregistrer(b, "Facture " + f.numero + ".pdf"); return true;
  }
  // Faux papiers pour la simulation de l'administrateur
  function exemple(nom, titre, corps) {
    const p = feuille(); p.texte(50, "Document d'essai, sans valeur", { g: 1, c: "ambre" }).saut(20).texte(50, titre, { t: 22, g: 1, c: "vert" }).saut(14).texte(50, corps, { t: 13 });
    enregistrer(p.fichier(), nom);
  }
  return { message, ouvrir, html, telecharger, pdf, exemple, detail, iban: (s) => par(s, 4) };
})();
