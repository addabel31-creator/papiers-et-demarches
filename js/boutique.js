/* Espace conseiller : « Dépôts en boutique ».
   Les documents envoyés par les clients en face de vous via l'affiche A4 (QR code),
   à part des demandes et des conversations. */
const Boutique = (() => {
  let filter = "nouveau", timer = null, cropping = false, deleting = false, delMsg = "";
  const selDep = new Set(), selFile = new Set(); // sélection gérant, gardée pendant les rafraîchissements

  async function badge() {
    const { count } = await sb.from("depots").select("id", { count: "exact", head: true }).eq("status", "nouveau");
    if (typeof Pastilles !== "undefined") Pastilles.refresh({ silent: true });
    return count || 0;
  }

  const when = (iso) => {
    const d = new Date(iso), t = new Date(), h = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    if (d.toDateString() === t.toDateString()) return "aujourd'hui à " + h;
    return d.toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) + " à " + h;
  };

  async function mount(pane) {
    clearInterval(timer);
    const here = location.hash;
    const gerant = Store.isGerant();
    const draw = async (quiet) => {
      if (location.hash !== here) { clearInterval(timer); return; }
      if (!quiet) pane.innerHTML = `<div class="card"><p class="muted">Chargement…</p></div>`;
      const { data, error } = await sb.from("depots").select("*").eq("status", filter).order("created_at", { ascending: false }).limit(100);
      if (error) { pane.innerHTML = `<div class="notice">${ico("triangle-alert")}<p>${esc(error.message)}</p></div>`; return; }
      if (location.hash !== here) return;
      const nNew = await badge();
      const paths = data.flatMap(d => (d.files || []).map(f => f.path));
      const urls = {};
      if (paths.length) {
        const { data: su } = await sb.storage.from("depots").createSignedUrls(paths, 3600);
        (su || []).forEach(s => { if (s.signedUrl) urls[s.path] = s.signedUrl; });
      }
      const team = filter === "traité" ? ((await sb.rpc("staff_directory")).data || []) : [];
      const first = (id) => id === Store.s.user ? "vous" : (team.find(t => t.id === id)?.first_name || "un conseiller");
      const isCropped = (f) => !!f.cropped_from || /recadr/i.test(f.name || "");
      const fileCard = (d, f) => {
        const u = urls[f.path] || "#", pdf = f.mime === "application/pdf", crop = isCropped(f);
        return `<li class="dep-file">
          ${gerant ? `<label class="sel-check"><input type="checkbox" data-sel-file="${esc(f.path)}" data-dep="${d.id}" ${selFile.has(f.path) ? "checked" : ""}> Cocher ce document</label>` : ""}
          <a href="${esc(u)}" target="_blank" rel="noopener" aria-label="Ouvrir ${esc(f.name)}">${pdf ? `<span class="dep-pdf">${ico("file-text")} PDF</span>` : `<img src="${esc(u)}" alt="" loading="lazy">`}</a>
          <span class="dep-badge ${crop ? "crop" : "orig"}">${crop ? "PDF recadré" : pdf ? "PDF original" : "Photo originale"}</span>
          <span class="small">${esc(f.name)}</span>
          <div class="dep-file-acts"><a class="btn btn-ghost btn-sm" href="${esc(u)}" target="_blank" rel="noopener">${ico("printer")} Ouvrir</a>
            <button type="button" class="btn btn-ghost btn-sm" data-dl="${esc(f.path)}" data-name="${esc(f.name)}">${ico("download")} Enregistrer</button>
            ${!pdf && !crop ? `<button type="button" class="btn btn-primary btn-sm dep-crop-btn" data-crop="${esc(f.path)}" data-dep="${d.id}" data-name="${esc(f.name)}" data-mime="${esc(f.mime || "image/jpeg")}">${ico("crop")} Recadrer</button>` : ""}
            ${gerant ? `<button type="button" class="btn btn-ghost btn-sm danger" data-file-del="${esc(f.path)}" data-dep="${d.id}" data-name="${esc(f.name)}">${ico("trash-2")} Effacer</button>` : ""}</div></li>`;
      };
      const item = (d) => {
        const n = (d.files || []).length, who = [d.first_name, d.last_name].filter(Boolean).join(" ");
        return `<li class="dep-item ${d.status === "nouveau" ? "new" : ""}">
          <div class="dep-top"><strong>${gerant ? `<label class="sel-check"><input type="checkbox" data-sel-dep="${d.id}" ${selDep.has(d.id) ? "checked" : ""}> </label>` : ""}${ico("user-round")} ${esc(who)}</strong><span class="small muted">${when(d.created_at)} · ${n} document${n > 1 ? "s" : ""}</span></div>
          ${d.status === "traité" && d.handled_at ? `<p class="small muted" style="margin:4px 0 0">Traité par ${esc(first(d.handled_by))}, ${when(d.handled_at)}</p>` : ""}
          <ul class="dep-files">${(d.files || []).map(f => fileCard(d, f)).join("")}</ul>
          <div class="dep-acts">${n ? `<button type="button" class="btn btn-primary btn-sm" data-dl-all="${d.id}">${ico("download")} Tout télécharger</button>` : ""}${(d.files || []).some(f => f.mime !== "application/pdf" && !isCropped(f)) ? `<button type="button" class="btn btn-primary btn-sm" data-crop-all="${d.id}">${ico("crop")} Recadrer les photos</button>` : ""}${d.status === "nouveau"
            ? `<button type="button" class="btn btn-primary btn-sm" data-st="traité" data-id="${d.id}">${ico("check")} Marquer comme traité</button>`
            : `<button type="button" class="btn btn-ghost btn-sm" data-st="nouveau" data-id="${d.id}">${ico("rotate-ccw")} Remettre à traiter</button>`}
            ${gerant ? `<button type="button" class="btn btn-ghost btn-sm danger" data-dep-del="${d.id}" data-who="${esc(who)}">${ico("trash-2")} Supprimer</button>` : ""}</div></li>`;
      };
      pane.innerHTML = `<div class="card">
        <div class="dep-head"><h2 style="margin:0">${ico("store")} Dépôts en boutique</h2>
          <span class="dep-head-acts"><a class="btn btn-ghost btn-sm" href="../depot/affiche.html" target="_blank" rel="noopener">${ico("printer")} Imprimer le QR code A4</a>
          <button type="button" class="btn btn-ghost btn-sm" data-choix-qr>${ico("qr-code")} ${gerant ? "QR code de chaque conseiller" : "Mon QR code"}</button>
          ${gerant ? `<button type="button" class="btn btn-ghost btn-sm danger" data-dep-del-all>${ico("trash-2")} Tout effacer les dépôts</button>` : ""}</span></div>
        ${gerant ? `<p class="small muted" style="margin:0 0 10px">Gérant : vous seul pouvez effacer. Cochez des dépôts ou des documents, puis « Effacer la sélection », ou « Tout effacer les dépôts » pour tout en une fois. Effacement définitif, sans retour possible.</p>
        <div class="sel-bar"><label class="sel-check"><input type="checkbox" data-sel-all> Tout cocher (dépôts affichés)</label>
          <span class="small" data-sel-count></span>
          <button type="button" class="btn btn-ghost btn-sm danger" data-sel-del disabled>${ico("trash-2")} Effacer la sélection</button>
          <span class="small muted" data-del-progress role="status">${esc(delMsg)}</span></div>${delMsg ? `<div class="notice" role="alert"><p>${esc(delMsg)}</p></div>` : ""}` : ""}
        <div class="inbox-tabs" role="tablist" style="margin-bottom:14px">
          <button type="button" class="inbox-tab ${filter === "nouveau" ? "on" : ""}" data-f="nouveau">À traiter <span>${nNew}</span></button>
          <button type="button" class="inbox-tab ${filter === "traité" ? "on" : ""}" data-f="traité">Traités</button></div>
        ${data.length ? `<ul class="dep-list">${data.map(item).join("")}</ul>`
          : `<p class="muted">${filter === "nouveau" ? "Aucun dépôt à traiter. Quand un client scanne l'affiche et envoie ses documents, ils arrivent ici." : "Aucun dépôt traité pour l'instant."}</p>`}
      </div>`;
      pane.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { filter = b.dataset.f; draw(); });
      pane.querySelectorAll("[data-st]").forEach(b => b.onclick = async () => {
        b.disabled = true;
        const { error: e } = await sb.from("depots").update({ status: b.dataset.st }).eq("id", b.dataset.id);
        toast(e ? "Impossible, réessayez" : b.dataset.st === "traité" ? "Dépôt marqué comme traité" : "Dépôt remis à traiter");
        draw(true);
      });
      const savePdf = (blob, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
      // Recadrage séparé : automatique si la feuille est détectée, coins ajustables à la main sinon.
      // Le PDF recadré s'ajoute au dépôt, la photo originale n'est jamais touchée.
      const cropOne = async (d, f) => {
        const { data: blob, error: e } = await sb.storage.from("depots").download(f.path);
        if (e || !blob) throw new Error("Photo originale introuvable, réessayez");
        if (typeof Scan === "undefined") throw new Error("Recadrage indisponible sur ce navigateur");
        const file = new File([blob], f.name || "photo.jpg", { type: f.mime || blob.type || "image/jpeg" });
        let r;
        try { r = await Scan.open(file, { label: "Créer le PDF", icon: "file-down" }); }
        catch { throw new Error("Cette photo ne s'ouvre pas ici (format HEIC ?). L'original reste accessible avec Ouvrir."); }
        if (!r) return false;
        const base = (f.name || "document").replace(/\.[^.]*$/, "");
        const pdfName = base + " - recadré.pdf";
        const path = f.path.replace(/\.[^./]*$/, "") + "-recadre-" + Date.now() + ".pdf";
        const entry = { path, name: pdfName, mime: "application/pdf", cropped_from: f.path };
        const { error: eUp } = await sb.storage.from("depots").upload(path, r.pdf, { contentType: "application/pdf" });
        if (!eUp) {
          const { data: fresh } = await sb.from("depots").select("files").eq("id", d.id).single();
          const list = [...(fresh?.files || d.files || []), entry];
          const { error: eDb } = await sb.from("depots").update({ files: list }).eq("id", d.id);
          if (!eDb) { d.files = list; toast("PDF recadré ajouté, photo originale conservée"); return true; }
          await sb.storage.from("depots").remove([path]);
        }
        savePdf(r.pdf, pdfName);
        toast("PDF recadré enregistré dans vos téléchargements, photo originale conservée");
        return true;
      };
      const runCrop = async (btn, jobs) => {
        if (cropping) return; cropping = true; if (btn) btn.disabled = true;
        try { for (const [d, f] of jobs) { if (!(await cropOne(d, f))) break; } }
        catch (err) { toast(err.message || "Recadrage impossible, réessayez"); }
        cropping = false; draw(true);
      };
      pane.querySelectorAll("[data-crop]").forEach(b => b.onclick = () => {
        const d = data.find(x => x.id === b.dataset.dep), f = (d?.files || []).find(x => x.path === b.dataset.crop);
        if (d && f) runCrop(b, [[d, f]]);
      });
      pane.querySelectorAll("[data-crop-all]").forEach(b => b.onclick = () => {
        const d = data.find(x => x.id === b.dataset.cropAll);
        if (d) runCrop(b, (d.files || []).filter(f => f.mime !== "application/pdf" && !isCropped(f)).map(f => [d, f]));
      });
      // Tout télécharger d'un coup : un seul ZIP (originaux + PDF recadrés),
      // construit dans le navigateur, sans bibliothèque (stockage sans compression).
      const crcTable = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
      const crc32 = (bytes) => { let c = -1; for (let i = 0; i < bytes.length; i++) c = (c >>> 8) ^ crcTable[(c ^ bytes[i]) & 255]; return (c ^ -1) >>> 0; };
      const zipOf = async (entries) => {
        const enc = new TextEncoder(), parts = [], central = [];
        let offset = 0;
        const now = new Date();
        const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xFFFF;
        const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF;
        for (const e of entries) {
          const name = enc.encode(e.name), data = new Uint8Array(await e.blob.arrayBuffer()), crc = crc32(data);
          const head = new DataView(new ArrayBuffer(30));
          head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(6, 0x0800, true);
          head.setUint16(8, 0, true); head.setUint16(10, dosTime, true); head.setUint16(12, dosDate, true);
          head.setUint32(14, crc, true); head.setUint32(18, data.length, true); head.setUint32(22, data.length, true);
          head.setUint16(26, name.length, true); head.setUint16(28, 0, true);
          parts.push(new Uint8Array(head.buffer), name, data);
          const cen = new DataView(new ArrayBuffer(46));
          cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true);
          cen.setUint16(8, 0x0800, true); cen.setUint16(10, 0, true); cen.setUint16(12, dosTime, true); cen.setUint16(14, dosDate, true);
          cen.setUint32(16, crc, true); cen.setUint32(20, data.length, true); cen.setUint32(24, data.length, true);
          cen.setUint16(28, name.length, true); cen.setUint32(42, offset, true);
          central.push(new Uint8Array(cen.buffer), name);
          offset += 30 + name.length + data.length;
        }
        const cenSize = central.reduce((s, b) => s + b.length, 0);
        const end = new DataView(new ArrayBuffer(22));
        end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
        end.setUint32(12, cenSize, true); end.setUint32(16, offset, true);
        return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: "application/zip" });
      };
      pane.querySelectorAll("[data-dl-all]").forEach(b => b.onclick = async () => {
        const d = data.find(x => x.id === b.dataset.dlAll);
        if (!d || !(d.files || []).length) return;
        const label = b.innerHTML; b.disabled = true;
        try {
          const used = new Map(), entries = [];
          for (let i = 0; i < d.files.length; i++) {
            const f = d.files[i];
            b.textContent = `Téléchargement ${i + 1} sur ${d.files.length}…`;
            const { data: blob, error: e } = await sb.storage.from("depots").download(f.path);
            if (e || !blob) throw new Error("Un document n'a pas pu être récupéré, réessayez");
            const ext = (f.path.split(".").pop() || "bin").toLowerCase();
            let name = (f.name || "document").replace(/[\\/:*?"<>|]/g, "-");
            if (!new RegExp("\\." + ext + "$", "i").test(name)) name = name.replace(/\.[^.]*$/, "") + "." + ext;
            const seen = used.get(name.toLowerCase()) || 0; used.set(name.toLowerCase(), seen + 1);
            if (seen) name = name.replace(/(\.[^.]*)$/, ` (${seen + 1})$1`);
            entries.push({ name, blob });
          }
          const who = [d.first_name, d.last_name].filter(Boolean).join(" ").replace(/[\\/:*?"<>|]/g, "-") || "client";
          savePdf(await zipOf(entries), `Dépôt - ${who}.zip`);
          toast(`${entries.length} document${entries.length > 1 ? "s" : ""} téléchargé${entries.length > 1 ? "s" : ""} en un seul ZIP`);
        } catch (err) { toast(err.message || "Téléchargement impossible, réessayez"); }
        b.disabled = false; b.innerHTML = label; icons?.();
      });
      pane.querySelectorAll("[data-dl]").forEach(b => b.onclick = async () => {
        b.disabled = true;
        try {
          const { data: blob, error: e } = await sb.storage.from("depots").download(b.dataset.dl); if (e || !blob) throw e;
          const ext = b.dataset.dl.split(".").pop(), base = (b.dataset.name || "document").replace(/\.[^.]*$/, "");
          const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = base + "." + ext;
          document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
          toast("Document enregistré dans vos téléchargements");
        } catch { toast("Enregistrement impossible, réessayez"); }
        b.disabled = false;
      });
      // Gérant seulement : sélection en lot (dépôts entiers et/ou documents cochés)
      const selCount = () => selDep.size + [...selFile].filter(p => !data.some(d => selDep.has(d.id) && (d.files || []).some(f => f.path === p))).length;
      const paintSel = () => {
        const c = pane.querySelector("[data-sel-count]"), btn = pane.querySelector("[data-sel-del]"), all = pane.querySelector("[data-sel-all]");
        if (c) c.textContent = selCount() ? `${selCount()} élément${selCount() > 1 ? "s" : ""} coché${selCount() > 1 ? "s" : ""}` : "Rien de coché";
        if (btn) btn.disabled = !selCount() || deleting;
        if (all) { all.checked = data.length > 0 && data.every(d => selDep.has(d.id)); all.indeterminate = !all.checked && data.some(d => selDep.has(d.id)); }
      };
      pane.querySelectorAll("[data-sel-dep]").forEach(cb => cb.onchange = () => { cb.checked ? selDep.add(cb.dataset.selDep) : selDep.delete(cb.dataset.selDep); paintSel(); });
      pane.querySelectorAll("[data-sel-file]").forEach(cb => cb.onchange = () => { cb.checked ? selFile.add(cb.dataset.selFile) : selFile.delete(cb.dataset.selFile); paintSel(); });
      const selAll = pane.querySelector("[data-sel-all]");
      if (selAll) selAll.onchange = () => {
        data.forEach(d => selAll.checked ? selDep.add(d.id) : selDep.delete(d.id));
        pane.querySelectorAll("[data-sel-dep]").forEach(cb => cb.checked = selAll.checked);
        paintSel();
      };
      paintSel();
      // Supprime des fichiers du stockage par lots de 100 et VÉRIFIE le nombre réellement effacé :
      // un refus silencieux des droits (RLS) ne doit jamais passer pour un succès ni boucler.
      const removeFiles = async (paths, progress) => {
        // Ne bloque plus tout si un fichier est refusé ou déjà absent :
        // lot, puis nouvel essai fichier par fichier, échecs comptés et nommés.
        const uniq = [...new Set(paths.filter(Boolean))];
        let done = 0; const failed = [];
        for (let i = 0; i < uniq.length; i += 100) {
          const lot = uniq.slice(i, i + 100);
          const { data: removed, error } = await sb.storage.from("depots").remove(lot);
          const gone = new Set((removed || []).map(r => r.name || r.path || r.id));
          // Supabase renvoie les objets supprimés ; si la liste est vide sans erreur,
          // les droits storage refusent en silence : on réessaie un par un pour le prouver.
          for (const path of lot) {
            if (!error && (gone.size === lot.length || gone.has(path) || [...gone].some(g => path.endsWith(g) || g.endsWith(path)))) { done++; continue; }
            const one = await sb.storage.from("depots").remove([path]);
            if (!one.error && (one.data || []).length) done++;
            else failed.push(path + (one.error ? " (" + one.error.message + ")" : error ? " (" + error.message + ")" : " (refusé par les droits de suppression du stockage)"));
          }
          if (progress) progress(done, uniq.length);
        }
        return { done, failed };
      };
      const deleteDepots = async (rows, progress) => {
        const ps = rows.flatMap(d => (d.files || []).map(f => f.path));
        const r = await removeFiles(ps, progress);
        const { data: gone, error } = await sb.from("depots").delete().in("id", rows.map(d => d.id)).select("id");
        if (error) throw new Error("Base dépôts : " + error.message + (r.done ? ` (${r.done} fichier(s) déjà effacé(s) du stockage)` : ""));
        if ((gone || []).length < rows.length) throw new Error(`Base dépôts : suppression refusée pour ${rows.length - (gone || []).length} dépôt(s) sur ${rows.length} (droits RLS table depots, rôle gérant à vérifier dans Supabase).`);
        return r;
      };
      const selDel = pane.querySelector("[data-sel-del]");
      if (selDel) selDel.onclick = async () => {
        const depRows = data.filter(d => selDep.has(d.id));
        const fileJobs = data.filter(d => !selDep.has(d.id)).map(d => [d, (d.files || []).filter(f => selFile.has(f.path))]).filter(([, fs]) => fs.length);
        const nFic = depRows.reduce((s, d) => s + (d.files || []).length, 0) + fileJobs.reduce((s, [, fs]) => s + fs.length, 0);
        if (!depRows.length && !fileJobs.length) return;
        if (!confirm(`ATTENTION : effacement DÉFINITIF de la sélection ?\n\n${depRows.length} dépôt(s) entier(s) et ${nFic} document(s) au total (photos et PDF), sans retour possible.`)) return;
        if ((prompt("Pour confirmer cet effacement définitif, écrivez EFFACER :") || "").trim() !== "EFFACER") { toast("Effacement annulé"); return; }
        deleting = true; paintSel();
        const prog = pane.querySelector("[data-del-progress]");
        try {
          let done = 0; const total = depRows.length + fileJobs.length;
          const step = () => { if (prog) prog.textContent = `Effacement ${++done} sur ${total}…`; };
          const failedAll = [];
          for (const [d, fs] of fileJobs) {
            const r = await removeFiles(fs.map(f => f.path)); failedAll.push(...r.failed);
            const list = (d.files || []).filter(f => !selFile.has(f.path));
            const { data: upd, error } = await sb.from("depots").update({ files: list }).eq("id", d.id).select("id");
            if (error) throw new Error("Base : " + error.message);
            if (!upd?.length) throw new Error("Base : mise à jour refusée (droits RLS, rôle gérant à vérifier dans Supabase).");
            step();
          }
          if (depRows.length) { const r = await deleteDepots(depRows); failedAll.push(...r.failed); done = total; if (prog) prog.textContent = `Effacement ${done} sur ${total}…`; }
          selDep.clear(); selFile.clear();
          delMsg = failedAll.length
            ? `Sélection effacée de la liste, mais ${failedAll.length} fichier(s) refusé(s) par le stockage Supabase : ${failedAll.slice(0, 3).join(" ; ")}${failedAll.length > 3 ? "…" : ""} Droits DELETE du bucket « depots » à autoriser au gérant dans Supabase.`
            : `Sélection effacée définitivement : ${depRows.length} dépôt(s), ${nFic} document(s).`;
          toast(delMsg);
        } catch (e) { console.error(e); delMsg = "Effacement refusé ou incomplet : " + (e.message || e); toast(delMsg); }
        deleting = false; draw(true);
      };
      pane.querySelectorAll("[data-dep-del]").forEach(b => b.onclick = async () => {
        if (!confirm(`ATTENTION : suppression DÉFINITIVE du dépôt de ${b.dataset.who} et de tous ses documents.\n\nEnregistrez d'abord ce dont vous avez besoin. Continuer ?`)) return;
        b.disabled = true;
        const d = data.find(x => x.id === b.dataset.depDel);
        const ps = (d?.files || []).map(f => f.path);
        const r = await removeFiles(ps);
        const { data: gone, error: e2 } = await sb.from("depots").delete().eq("id", b.dataset.depDel).select("id");
        delMsg = e2 ? "Base dépôts : " + e2.message : !gone?.length ? "Base dépôts : suppression refusée (droits RLS table depots, rôle gérant à vérifier dans Supabase)."
          : r.failed.length ? `Dépôt effacé de la liste, mais ${r.failed.length} fichier(s) refusé(s) par le stockage Supabase : ${r.failed.slice(0, 3).join(" ; ")}`
          : "Dépôt supprimé définitivement.";
        toast(delMsg);
        draw(true);
      });
      // Gérant seulement : effacer UN document (photo ou PDF) d'un dépôt
      pane.querySelectorAll("[data-file-del]").forEach(b => b.onclick = async () => {
        if (!confirm(`ATTENTION : effacement DÉFINITIF de « ${b.dataset.name} ».\n\nCe document ne pourra pas être récupéré. Continuer ?`)) return;
        b.disabled = true;
        const d = data.find(x => x.id === b.dataset.dep);
        const r = await removeFiles([b.dataset.fileDel]);
        const list = (d?.files || []).filter(f => f.path !== b.dataset.fileDel);
        const { data: upd, error: e2 } = await sb.from("depots").update({ files: list }).eq("id", b.dataset.dep).select("id");
        delMsg = e2 ? "Base dépôts : " + e2.message : !upd?.length ? "Base dépôts : mise à jour refusée (droits RLS, rôle gérant à vérifier dans Supabase)."
          : r.failed.length ? `Document retiré de la liste, mais fichier refusé par le stockage Supabase : ${r.failed[0]}`
          : "Document effacé définitivement.";
        toast(delMsg);
        draw(true);
      });
      // Gérant seulement : TOUT effacer (tous les dépôts, à traiter et traités, photos et PDF)
      const qrc = pane.querySelector("[data-choix-qr]"); if (qrc) qrc.onclick = () => Choix.affiches();
      const delAll = pane.querySelector("[data-dep-del-all]");
      if (delAll) delAll.onclick = async () => {
        if (!confirm("ATTENTION : effacer TOUS les dépôts en boutique ?\n\nToutes les photos et tous les PDF envoyés par les clients (à traiter et traités) seront supprimés définitivement, pour toute l'équipe.\n\nEnregistrez d'abord ce dont vous avez besoin.")) return;
        if ((prompt("Pour confirmer cet effacement définitif, écrivez EFFACER :") || "").trim() !== "EFFACER") { toast("Effacement annulé"); return; }
        deleting = true; delAll.disabled = true;
        const prog = pane.querySelector("[data-del-progress]");
        try {
          let nDep = 0, nFic = 0; const failedAll = [];
          for (;;) {
            const { data: rows, error } = await sb.from("depots").select("id,files").limit(100);
            if (error) throw new Error("Base : " + error.message);
            if (!rows?.length) break;
            if (prog) prog.textContent = `Effacement en cours : ${nDep} dépôt(s) déjà effacé(s), lot de ${rows.length}…`;
            const r = await deleteDepots(rows, (done, total) => { if (prog) prog.textContent = `Effacement des fichiers ${done} sur ${total} (lot en cours), ${nDep} dépôt(s) déjà effacé(s)…`; });
            nFic += r.done; failedAll.push(...r.failed);
            nDep += rows.length;
            if (prog) prog.textContent = `Effacement en cours : ${nDep} dépôt(s), ${nFic} document(s) effacés…`;
            if (rows.length < 100) break;
          }
          selDep.clear(); selFile.clear();
          delMsg = !nDep ? "Aucun dépôt à effacer."
            : failedAll.length ? `${nDep} dépôt(s) effacé(s) de la liste et ${nFic} document(s) effacé(s) du stockage, mais ${failedAll.length} fichier(s) refusé(s) par le stockage Supabase : ${failedAll.slice(0, 3).join(" ; ")}${failedAll.length > 3 ? "…" : ""} Droits DELETE du bucket « depots » à autoriser au gérant dans Supabase (Storage, Policies).`
            : `${nDep} dépôt(s) et ${nFic} document(s) effacés définitivement.`;
          toast(delMsg);
        } catch (e) { console.error(e); delMsg = "Effacement refusé ou incomplet : " + (e.message || e); toast(delMsg); }
        deleting = false;
        draw(true);
      };
      icons?.();
    };
    await draw();
    timer = setInterval(() => { if (!document.hidden && !cropping && !deleting && !selDep.size && !selFile.size) draw(true); }, 20000);
  }
  const icons = () => window.lucide && lucide.createIcons();
  return { mount, badge };
})();
