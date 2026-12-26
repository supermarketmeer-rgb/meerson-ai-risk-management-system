// Minimal Service Worker for MeerSon AI Risk Management System PWA Installability
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  // Pass-through network strategy so live API and Vite HMR always stay fresh
  if (event.request.method !== 'GET') return;
});
