/* Espace conseiller : « Dépôts en boutique ».
   Les documents envoyés par les clients en face de vous via l'affiche A4 (QR code),
   à part des demandes et des conversations. */
const Boutique = (() => {
  let filter = "nouveau", timer = null, cropping = false;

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
    const gerant = Store.me()?.role === "gerant";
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
          <a href="${esc(u)}" target="_blank" rel="noopener" aria-label="Ouvrir ${esc(f.name)}">${pdf ? `<span class="dep-pdf">${ico("file-text")} PDF</span>` : `<img src="${esc(u)}" alt="" loading="lazy">`}</a>
          <span class="dep-badge ${crop ? "crop" : "orig"}">${crop ? "PDF recadré" : pdf ? "PDF original" : "Photo originale"}</span>
          <span class="small">${esc(f.name)}</span>
          <div class="dep-file-acts"><a class="btn btn-ghost btn-sm" href="${esc(u)}" target="_blank" rel="noopener">${ico("printer")} Ouvrir</a>
            <button type="button" class="btn btn-ghost btn-sm" data-dl="${esc(f.path)}" data-name="${esc(f.name)}">${ico("download")} Enregistrer</button>
            ${!pdf && !crop ? `<button type="button" class="btn btn-primary btn-sm dep-crop-btn" data-crop="${esc(f.path)}" data-dep="${d.id}" data-name="${esc(f.name)}" data-mime="${esc(f.mime || "image/jpeg")}">${ico("crop")} Recadrer</button>` : ""}</div></li>`;
      };
      const item = (d) => {
        const n = (d.files || []).length, who = [d.first_name, d.last_name].filter(Boolean).join(" ");
        return `<li class="dep-item ${d.status === "nouveau" ? "new" : ""}">
          <div class="dep-top"><strong>${ico("user-round")} ${esc(who)}</strong><span class="small muted">${when(d.created_at)} · ${n} document${n > 1 ? "s" : ""}</span></div>
          ${d.status === "traité" && d.handled_at ? `<p class="small muted" style="margin:4px 0 0">Traité par ${esc(first(d.handled_by))}, ${when(d.handled_at)}</p>` : ""}
          <ul class="dep-files">${(d.files || []).map(f => fileCard(d, f)).join("")}</ul>
          <div class="dep-acts">${(d.files || []).some(f => f.mime !== "application/pdf" && !isCropped(f)) ? `<button type="button" class="btn btn-primary btn-sm" data-crop-all="${d.id}">${ico("crop")} Recadrer les photos</button>` : ""}${d.status === "nouveau"
            ? `<button type="button" class="btn btn-primary btn-sm" data-st="traité" data-id="${d.id}">${ico("check")} Marquer comme traité</button>`
            : `<button type="button" class="btn btn-ghost btn-sm" data-st="nouveau" data-id="${d.id}">${ico("rotate-ccw")} Remettre à traiter</button>`}
            ${gerant ? `<button type="button" class="btn btn-ghost btn-sm danger" data-dep-del="${d.id}" data-who="${esc(who)}">${ico("trash-2")} Supprimer</button>` : ""}</div></li>`;
      };
      pane.innerHTML = `<div class="card">
        <div class="dep-head"><h2 style="margin:0">${ico("store")} Dépôts en boutique</h2>
          <a class="btn btn-ghost btn-sm" href="../depot/affiche.html" target="_blank" rel="noopener">${ico("printer")} Imprimer l'affiche A4</a></div>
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
      pane.querySelectorAll("[data-dep-del]").forEach(b => b.onclick = async () => {
        if (!confirm(`ATTENTION : suppression DÉFINITIVE du dépôt de ${b.dataset.who} et de tous ses documents.\n\nEnregistrez d'abord ce dont vous avez besoin. Continuer ?`)) return;
        b.disabled = true;
        const d = data.find(x => x.id === b.dataset.depDel);
        const ps = (d?.files || []).map(f => f.path);
        if (ps.length) { const { error: e1 } = await sb.storage.from("depots").remove(ps); if (e1) { toast("Suppression impossible, réessayez"); b.disabled = false; return; } }
        const { error: e2 } = await sb.from("depots").delete().eq("id", b.dataset.depDel);
        toast(e2 ? "Suppression impossible, réessayez" : "Dépôt supprimé");
        draw(true);
      });
      icons?.();
    };
    await draw();
    timer = setInterval(() => { if (!document.hidden && !cropping) draw(true); }, 20000);
  }
  const icons = () => window.lucide && lucide.createIcons();
  return { mount, badge };
})();
