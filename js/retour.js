/* Flèche retour d'Android, appli installée : sans ceci, Chrome ferme l'appli et la rouvre sur un écran noir.
   La flèche ferme d'abord ce qui est ouvert, puis revient à la page d'avant. Sur l'accueil, l'appli reste ouverte. */
if (window.CloseWatcher && /Android/i.test(navigator.userAgent) && matchMedia('(display-mode: standalone)').matches) (() => {
  const accueil = () => document.querySelector(".site-header .logo")?.getAttribute("href") || "#/";
  const reculer = () => {
    const d = [...document.querySelectorAll("dialog[open]")].pop();
    if (d) { if (d.dispatchEvent(new Event("cancel", { cancelable: true }))) d.close(); return; }
    const x = [...document.querySelectorAll(".scan-overlay [data-x], .fiche-ov .fiche-pan-head [data-x], .install-sheet .install-x")].pop();
    if (x) return x.click();
    if (document.querySelector(".scan-overlay")) return; // document en cours de lecture
    if (document.querySelector("#mainNav.open")) return document.getElementById("burger").click();
    const ici = location.hash.split("?")[0].replace(/^#?\/?$/, "#/");
    if (ici === accueil() || ici === "#/" || ici === "#/admin") return toast("Pour quitter, utilisez le bouton d’accueil du téléphone.");
    if (window.navigation?.canGoBack) history.back(); else location.hash = accueil();
  };
  let guet = null, fenetre = 0;
  // Une fenêtre fermée par la même flèche : ne pas revenir en arrière en plus.
  for (const n of ['cancel', 'close']) document.addEventListener(n, () => { fenetre = Date.now(); }, true);
  const guetter = () => {
    if (guet) return;
    try { guet = new CloseWatcher(); } catch { return; }
    guet.onclose = () => { guet = null; setTimeout(() => { if (Date.now() - fenetre > 150) reculer(); guetter(); }, 40); };
  };
  for (const n of ['pointerup', 'keydown']) addEventListener(n, guetter);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) guetter(); });
  guetter();
})();
