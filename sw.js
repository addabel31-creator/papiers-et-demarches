/* v3 — Service minimal : rend l'appli web installable (icône sur l'écran d'accueil).
   Il ne garde rien en mémoire : chaque page vient toujours du site à jour. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  // La page elle-même et le numéro de version : toujours redemandés au site, jamais une copie ancienne
  const fresh = req.mode === "navigate" || url.pathname.endsWith("/version.txt");
  const get = fresh ? fetch(url.href, { cache: "no-store", credentials: "same-origin" }) : fetch(req);
  e.respondWith(get.catch(() => req.mode === "navigate"
    ? new Response("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width'><body style='font-family:sans-serif;padding:32px;text-align:center'><h1 style='color:#0b6b61'>Pas de connexion</h1><p>Vérifiez votre connexion internet, puis réessayez.</p>", { headers: { "Content-Type": "text/html; charset=utf-8" } })
    : Response.error()));
});
