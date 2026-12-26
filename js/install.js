/* =========================================================
   « Installer l'appli » : mettre l'appli web sur l'écran
   d'accueil du téléphone, avec son icône.
   - Android (Chrome…) : un bouton ouvre directement la fenêtre
     d'installation du téléphone.
   - iPhone (Safari) : Apple n'autorise pas de bouton ; on montre
     les 3 gestes à faire, avec des dessins.
   Le QR code ouvre le site avec ?installer : le bandeau s'affiche
   tout de suite.
   ========================================================= */
(function () {
  // Chaque espace a son appli : site client (icône verte) et espace conseiller (icône foncée)
  const STAFF = ESPACE === "conseiller";
  const ICON = ROOT + "assets/icons/" + (STAFF ? "conseiller" : "icon") + "-192.png";
  const NAME = STAFF ? "P&amp;D Conseiller" : "Papiers &amp; Démarches";
  if ("serviceWorker" in navigator) {
    // Une nouvelle version remplace l'ancienne : on recharge une fois. Jamais à la toute première visite, ni pendant une saisie.
    let reloading = !navigator.serviceWorker.controller;
    const occupe = () => !!document.querySelector("dialog[open]") || [...document.querySelectorAll("textarea, input:not([type=checkbox]):not([type=radio]):not([type=hidden])")].some(i => i.value !== i.defaultValue);
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (!reloading && !occupe() && sessionStorage.getItem("pd_sw_reloaded") !== "20261217192500") { reloading = true; try { sessionStorage.setItem("pd_sw_reloaded", "20261217192500"); } catch {} location.reload(); } });
    navigator.serviceWorker.register(ROOT + "sw.js", { scope: ROOT || "./", updateViaCache: "none" }).then(r => r.update()).catch(() => {});
  }

  const installed = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const ua = navigator.userAgent;
  const isIOS = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const isIOSNotSafari = isIOS && /crios|fxios|edgios|gsa\//i.test(ua);
  const fromQR = /[?&]installer\b/.test(location.search);
  // Ordinateur (souris, pas d'écran tactile) : on montre un QR code à scanner avec le téléphone
  const isDesktop = !isIOS && !/android|mobile/i.test(ua) && matchMedia("(pointer: fine)").matches;
  // Sur ordinateur, l'espace conseiller s'installe sur cet ordinateur (icône bureau),
  // pas seulement sur le téléphone par QR code.
  const desktopStaff = STAFF && isDesktop;
  const APP_URL = (typeof SITE_URL !== "undefined" ? SITE_URL : location.origin + "/") + (STAFF ? "conseiller/" : "") + "?installer";
  const KEY = "pd_install_later_" + ESPACE;
  let deferred = null;

  const later = () => { try { return Date.now() < +localStorage.getItem(KEY); } catch { return false; } };

  function sheet() {
    const ov = document.createElement("div");
    ov.className = "install-sheet"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Installer l'appli");
    const share = `<span class="ik"><svg width="18" height="20" viewBox="0 0 24 24" fill="none" stroke="#1a73e8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v8h14v-8"/></svg></span>`;
    const dots = `<span class="ik"><svg width="8" height="20" viewBox="0 0 8 24" fill="currentColor"><circle cx="4" cy="5" r="2.3"/><circle cx="4" cy="12" r="2.3"/><circle cx="4" cy="19" r="2.3"/></svg></span>`;
    const steps = isDesktop
      ? `<ol><li>Dans <strong>Chrome</strong>, cliquez sur ${dots} <strong>les 3 points</strong>, tout en haut à droite.</li>
          <li>Cliquez sur <strong>Enregistrer et partager</strong>, puis <strong>Installer la page en tant qu'application</strong> (ou directement <strong>Installer ${NAME}</strong> si Chrome le propose).</li>
          <li>Confirmez avec <strong>Installer</strong>. Vous pouvez aussi cliquer sur l'icône d'installation dans la barre d'adresse, quand elle s'affiche.</li></ol>`
      : isIOS
      ? (isIOSNotSafari
        ? `<p>Sur iPhone, l'icône s'ajoute depuis <strong>Safari</strong>. Copiez l'adresse du site, ouvrez-la dans Safari, puis revenez sur ce bouton.</p>`
        : `<ol><li>Touchez ${share} <strong>Partager</strong>, en bas de l'écran.</li>
            <li>Descendez et touchez <strong>Sur l'écran d'accueil</strong>.</li>
            <li>Touchez <strong>Ajouter</strong>, en haut à droite.</li></ol>`)
      : `<ol><li>Touchez ${dots} <strong>les 3 points du navigateur</strong>, tout en haut à droite, à côté de l'adresse du site.</li>
          <li>Touchez <strong>Ajouter à l'écran d'accueil</strong> ou <strong>Installer l'application</strong>.</li>
          <li>Confirmez avec <strong>Installer</strong>.</li></ol>`;
    ov.innerHTML = `<div class="install-card">
        <button type="button" class="install-x" aria-label="Fermer">${ico("x")}</button>
        <img src="${ICON}" alt="" width="64" height="64">
        <h2>${isDesktop ? "Installer l'appli sur cet ordinateur" : "Mettre l'appli sur votre téléphone"}</h2>
        ${steps}
        <p class="small muted">L'icône ${STAFF ? "foncée « P&amp;D Conseiller »" : "verte"} apparaît ensuite ${isDesktop ? "sur le bureau et dans la barre des tâches" : "sur votre écran d'accueil"}.</p>
        <button type="button" class="btn btn-primary" data-ok>J'ai compris</button></div>`;
    document.body.appendChild(ov);
    const close = () => ov.remove();
    ov.querySelector(".install-x").onclick = close; ov.querySelector("[data-ok]").onclick = close;
    ov.onclick = (e) => { if (e.target === ov) close(); };
  }

  function qrSheet() {
    let qr = "";
    if (window.qrcode) { const q = qrcode(0, "M"); q.addData(APP_URL); q.make(); qr = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); }
    const ov = document.createElement("div");
    ov.className = "install-sheet install-sheet-qr"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Mettre l'appli sur votre téléphone");
    ov.innerHTML = `<div class="install-card install-card-qr">
        <button type="button" class="install-x" aria-label="Fermer">${ico("x")}</button>
        <h2>Mettre l'appli sur votre téléphone</h2>
        <p>Ouvrez l'<strong>appareil photo</strong> de votre téléphone et visez ce code. Touchez le lien qui apparaît, puis <strong>Installer</strong>.</p>
        <div class="install-qr">${qr || `<a href="${APP_URL}">${APP_URL}</a>`}</div>
        <p class="small muted">L'icône ${STAFF ? "foncée « P&amp;D Conseiller »" : "verte « Papiers &amp; Démarches »"} arrive ensuite sur l'écran d'accueil du téléphone.</p>
        ${STAFF && deferred ? `<button type="button" class="btn btn-ghost btn-sm" data-pc>${ico("monitor")} L'installer aussi sur cet ordinateur</button>` : ""}
        <button type="button" class="btn btn-primary" data-ok>Fermer</button></div>`;
    document.body.appendChild(ov);
    const close = () => ov.remove();
    ov.querySelector(".install-x").onclick = close; ov.querySelector("[data-ok]").onclick = close;
    ov.onclick = (e) => { if (e.target === ov) close(); };
    const pc = ov.querySelector("[data-pc]"); if (pc) pc.onclick = () => { close(); installHere(); };
    const esc = (e) => { if (e.key === "Escape") { close(); document.removeEventListener("keydown", esc); } };
    document.addEventListener("keydown", esc);
    ov.querySelector("[data-ok]").focus();
  }

  async function install() {
    // Ordinateur + conseiller : on installe ici. Ordinateur + site client : QR code téléphone.
    if (isDesktop && !STAFF) { qrSheet(); return; }
    return installHere();
  }
  async function installHere() {
    if (deferred) {
      deferred.prompt();
      const { outcome } = await deferred.userChoice.catch(() => ({}));
      deferred = null;
      if (outcome === "accepted") { hideBar(); toast(isDesktop ? "L'appli s'installe sur cet ordinateur : l'icône arrive sur le bureau" : "L'appli s'installe : l'icône arrive sur votre écran d'accueil"); }
      return;
    }
    sheet();
  }

  let bar = null;
  function hideBar() { bar?.remove(); bar = null; document.body.classList.remove("has-install-bar"); }
  function showBar() {
    if (bar || installed()) return;
    // Ordinateur + conseiller : on propose toujours l'installation ici,
    // sauf si la personne vient de fermer le bandeau dans cette visite.
    let dismissed = false;
    try { dismissed = sessionStorage.getItem(KEY + "_session") === "1"; } catch {}
    // « Plus tard » est respecté partout (14 jours), sur ordinateur comme sur téléphone :
    // le bandeau ne revient plus à chaque visite cacher la zone d'écriture.
    if (dismissed || (!fromQR && later())) return;
    if (!deferred && !isIOS && !fromQR && !isDesktop) return; // rien à proposer sur ce navigateur
    bar = document.createElement("div");
    bar.className = "install-bar";
    bar.innerHTML = `<img src="${ICON}" alt="" width="40" height="40">
      <span><strong>${NAME}</strong><span>${desktopStaff ? "Installer l'appli sur cet ordinateur" : "Mettre l'appli sur mon téléphone"}</span></span>
      <button type="button" class="btn btn-primary btn-sm" data-install>${desktopStaff ? ico("monitor") + " Installer" : isDesktop ? ico("qr-code") + " QR code" : "Installer"}</button>
      <button type="button" class="install-later" aria-label="Plus tard">${ico("x")}</button>`;
    document.body.appendChild(bar); document.body.classList.add("has-install-bar");
    bar.querySelector("[data-install]").onclick = install;
    bar.querySelector(".install-later").onclick = () => { try { localStorage.setItem(KEY, Date.now() + 14 * 864e5); sessionStorage.setItem(KEY + "_session", "1"); } catch {} hideBar(); };
  }

  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; showBar(); });
  window.addEventListener("appinstalled", () => { deferred = null; hideBar(); });

  // Lien « Installer l'appli » du menu (caché une fois l'appli installée)
  const link = document.getElementById("navInstall");
  if (link) { link.hidden = installed(); if (desktopStaff) link.innerHTML = `${ico("monitor")} Installer l'appli sur cet ordinateur`; else if (isDesktop) link.innerHTML = `${ico("qr-code")} L'appli sur mon téléphone`; link.onclick = (e) => { e.preventDefault(); document.getElementById("mainNav").classList.remove("open"); install(); }; }

  // iPhone, ou arrivée par le QR code : on propose tout de suite
  if (isIOS || fromQR || isDesktop) setTimeout(showBar, 1200);
  // On retire ?installer de l'adresse (sans recharger)
  if (fromQR) history.replaceState(null, "", location.pathname + location.hash);
})();
