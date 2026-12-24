// Keeps a copy of this site's pages on the visitor's device, so coming back and moving between
// pages is instant (no waiting on the network), even offline.
//
// - After someone's first visit, all pages below are saved in the background, and the pictures
//   at the top of them are downloaded, so the first click on any of them is instant too.
// - A saved page is shown immediately. Once it has loaded, it asks for fresh copies of all pages
//   (see each page's <head>), so every click after that shows the newest version. A page never
//   changes or reloads while someone is looking at it; pressing refresh always gets the newest.
// - Only pages go through here. Images, fonts and scripts use the browser's normal cache (_headers).
//
// If you add a page, add its path to PAGES.
//
// To switch this off for every visitor, replace this whole file with these three lines:
//   self.addEventListener('install', () => self.skipWaiting());
//   self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys =>
//       Promise.all(keys.map(k => caches.delete(k)))).then(() => self.registration.unregister())));

const CACHE = 'pages-v2';
const PAGES = ['/', '/travel', '/books', '/fruits', '/meats', '/links'];

self.addEventListener('install', event => {
    self.skipWaiting();
    event.waitUntil((async () => {
        const saving = savePages().then(pages => Promise.all(pages.map(downloadPictures)));
        // (switches on after 10 seconds at most, even if some pictures are still downloading)
        await Promise.race([saving, new Promise(done => setTimeout(done, 10000))]);
    })());
});

self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
        await self.clients.claim();
    })());
});

// A page has loaded and wants fresh copies: get them, and answer once they're saved.
self.addEventListener('message', event => {
    if (event.data !== 'refresh') return;
    event.waitUntil((async () => {
        const pages = await savePages();
        event.ports[0]?.postMessage('done');
        await Promise.all(pages.map(downloadPictures));
    })());
});

// Saves the newest version of every page, and returns their HTML. If one can't be fetched
// (offline, say), its last saved copy stays.
async function savePages() {
    const cache = await caches.open(CACHE);
    return Promise.all(PAGES.map(async page => {
        try {
            // Asks for it the way a visit does: Cloudflare only adds its analytics to pages requested as
            // text/html. (At most one download a minute, see _headers.)
            const response = await fetch(page, { headers: { Accept: 'text/html' } });
            if (!response.ok || response.redirected) return '';
            const html = await response.clone().text();
            await cache.put(page, response);
            return html;
        } catch { return ''; }
    }));
}

// Downloads the pictures shown at the top of a page (each <img> of this site's not marked
// loading="lazy") into the browser's normal cache, so the first visit to that page doesn't wait
// for them either. Pictures that only appear on hover aren't downloaded.
const downloadPictures = html => Promise.all([...html.matchAll(/<img\b[^>]*>/g)].map(async ([tag]) => {
    const src = /\ssrc="(\/[^"$]*)"/.exec(tag)?.[1]; // skips ones a script fills in, like src="${...}"
    if (!src || /\sloading="lazy"/.test(tag)) return;
    const picture = await fetch(src, { priority: 'low' });
    await picture.blob(); // (read it all, so the browser keeps it)
}).map(downloading => downloading.catch(() => {})));

self.addEventListener('fetch', event => {
    const request = event.request;
    const { origin, pathname } = new URL(request.url);
    if (request.mode !== 'navigate' || request.method !== 'GET') return;
    if (origin !== location.origin || !PAGES.includes(pathname)) return;

    event.respondWith((async () => {
        const saved = await (await caches.open(CACHE)).match(pathname);
        const pressedRefresh = request.cache === 'no-cache' || request.cache === 'reload' || request.isReloadNavigation;
        if (saved && !pressedRefresh) return saved;
        return fetch(request).catch(error => { if (saved) return saved; throw error; });
    })());
});
