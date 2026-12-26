self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const mine = (await caches.keys()).filter((k) => k.endsWith(self.registration.scope) || k === 'height-maps' || k === 'earth-pictures')
  await Promise.all(mine.map((k) => caches.delete(k)))
  await self.registration.unregister()
  for (const page of await self.clients.matchAll({ type: 'window' })) page.navigate(page.url)
})()))
