/* v7 20261217182937 — Rend l'appli installable, et affiche les alertes (nouveaux messages).
   Il ne garde rien en mémoire : chaque page vient toujours du site à jour. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => { const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); await self.clients.claim(); })()));
self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  // La page elle-même et le numéro de version : toujours redemandés au site, jamais une copie ancienne
  const fresh = req.mode === "navigate" || /\/(version\.txt|sw\.js)$/.test(url.pathname) || /\.(?:html|js|css|webmanifest)$/.test(url.pathname);
  const get = fresh ? fetch(url.href, { cache: "no-store", credentials: "same-origin" }) : fetch(req);
  e.respondWith(get.catch(() => req.mode === "navigate"
    ? new Response("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width'><body style='font-family:sans-serif;padding:32px;text-align:center'><h1 style='color:#0b6b61'>Pas de connexion</h1><p>Vérifiez votre connexion internet, puis réessayez.</p>", { headers: { "Content-Type": "text/html; charset=utf-8" } })
    : Response.error()));
});

/* ---- Alertes : nouveau message, nouvelle demande ----
   Si l'appli est ouverte et visible, on ne montre pas d'alerte système :
   on prévient la page, qui joue un petit son. */
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "Papiers & Démarches", body: e.data && e.data.text() }; }
  const base = self.registration.scope;
  const root = base.endsWith("/conseiller/") ? "../" : "";
  const icon = new URL(root + "assets/icons/" + (d.espace === "conseiller" ? "conseiller" : "icon") + "-192.png", base).href;
  // Petite icône de la barre d'état : Android n'en garde que la forme (blanche sur transparent)
  const badge = new URL(root + "assets/icons/badge-96.png", base).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    // L'appli concernée (client ou conseiller) est-elle ouverte à l'écran ?
    const mine = (u) => u.startsWith(base) && (d.espace === "conseiller" ? u.includes("/conseiller/") : !u.includes("/conseiller/"));
    const visible = wins.filter(w => w.visibilityState === "visible" && mine(w.url));
    if (visible.length) { visible.forEach(w => w.postMessage({ type: "alerte", ...d })); return; }
    await self.registration.showNotification(d.title || "Papiers & Démarches", {
      body: d.body || "", icon, badge, tag: d.tag || "pd", renotify: true,
      data: { url: d.url || base }, vibrate: [120, 60, 120],
    });
  })());
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || self.registration.scope;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const same = wins.find(w => w.url.split("#")[0] === url.split("#")[0]);
    if (same) { await same.focus(); return same.navigate ? same.navigate(url).catch(() => same.postMessage({ type: "ouvrir", url })) : null; }
    return self.clients.openWindow(url);
  })());
});
