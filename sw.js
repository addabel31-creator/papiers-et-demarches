/* v2 — Service minimal : rend l'appli web installable (icône sur l'écran d'accueil).
   Il ne garde rien en mémoire : chaque page vient toujours du site à jour. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  // La page elle-même est toujours redemandée au site (jamais une copie ancienne)
  const fresh = req.mode === "navigate" || //(version.txt)?(?|$)/.test(new URL(req.url).pathname + "?");
  e.respondWith((fresh ? fetch(req.url, { cache: "no-store", credentials: "same-origin" }) : fetch(req)).catch(() => req.mode === "navigate"
    ? new Response("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width'><body style='font-family:sans-serif;padding:32px;text-align:center'><h1 style='color:#0b6b61'>Pas de connexion</h1><p>Vérifiez votre connexion internet, puis réessayez.</p>", { headers: { "Content-Type": "text/html; charset=utf-8" } })
    : Response.error()));
});
