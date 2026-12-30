// sw.js — service worker: guarda o jogo no aparelho para funcionar offline.
// A CADA ATUALIZAÇÃO do jogo, aumente o número da versão (v1 -> v2 -> v3...).
const VERSAO = 'cacheta-v12';

const ARQUIVOS = [
  './',
  './index.html',
  './style.css',
  './engine.js',
  './bots.js',
  './ui.js',
  './comum.js',
  './menu.js',
  './copas.js',
  './ui-copas.js',
  './canastra.js',
  './ui-canastra.js',
  './main.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './caveat.woff2',
  './online.js',
  './social.js',
  './minigame.js',
  './sinuca.js',
  './cerveja.js',
  './arte.js',
  './ranking.js',
  './truco.js',
  './ui-truco.js',
  './domino.js',
  './ui-domino.js',
  './vinteum.js',
  './ui-vinteum.js',
  './ultima.js',
  './ui-ultima.js',
  './leilao.js',
  './ui-leilao.js',
  './leilao-dinheiro.webp',
  './leilao-animais.webp',
  './letreiro.woff2',
  './texto-500.woff2',
  './texto-700.woff2',
  './peerjs.min.js',
];

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(VERSAO).then((cache) => cache.addAll(ARQUIVOS.map((a) => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n.startsWith('cacheta-') && n !== VERSAO).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

// Primeiro o cache (rápido e offline); se não tiver, busca na rede e guarda.
self.addEventListener('fetch', (evento) => {
  const req = evento.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  evento.respondWith(
    caches.match(req, { ignoreSearch: true }).then(
      (salvo) =>
        salvo ||
        fetch(req)
          .then((resp) => {
            if (resp.ok) {
              const copia = resp.clone();
              caches.open(VERSAO).then((cache) => cache.put(req, copia));
            }
            return resp;
          })
          .catch(() => (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))
    )
  );
});
