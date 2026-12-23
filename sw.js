// Keeps a copy of this site's pages on the visitor's device, so coming back and moving between
// pages is instant (no waiting on the network), even offline.
//
// - After someone's first visit, all pages below are saved in the background, and the pictures
//   at the top of them are downloaded, so the first click on any of them is instant too.
// - A saved page is shown immediately; at the same time a fresh copy is fetched. If the page has
//   changed since it was saved, the open page is told, and it reloads to show the new version
//   unless the visitor has already started scrolling, clicking or typing, and at most once a
//   minute (see each page's <head>). Either way the next visit shows the new version.
// - Only pages go through here. Images, fonts and scripts use the browser's normal cache (_headers).
//
// If you add a page, add its path to PAGES (pages not listed are still saved once visited).
//
// To switch this off for every visitor, replace this whole file with these three lines:
//   self.addEventListener('install', () => self.skipWaiting());
//   self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys =>
//       Promise.all(keys.map(k => caches.delete(k)))).then(() => self.registration.unregister())));

const CACHE = 'pages-v1';
const PAGES = ['/', '/travel', '/books', '/fruits', '/meats', '/links'];

self.addEventListener('install', event => {
    self.skipWaiting();
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE);
        const saving = Promise.all(PAGES.map(async page => {
            const response = await fetch(page);
            if (!saveable(response)) return;
            const html = await response.clone().text();
            await cache.put(page, response);
            await downloadPictures(html);
        }).map(saving => saving.catch(() => {})));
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

// Only real pages are saved (not redirects, errors, or a photo opened in its own tab).
const saveable = response => response.ok && response.type === 'basic' && !response.redirected
    && (response.headers.get('Content-Type') || '').startsWith('text/html');

// Whether a page changed. Cloudflare gives each version of a file a fingerprint (ETag), which
// ignores anything added on the way that differs per visit; without one, compare the text.
async function changed(saved, fresh) {
    const tag = response => (response.headers.get('ETag') || '').replace(/^W\//, '');
    if (tag(saved) && tag(fresh)) return tag(saved) !== tag(fresh);
    return (await saved.text()) !== (await fresh.clone().text());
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
    if (request.mode !== 'navigate' || request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== location.origin) return;
    const key = url.origin + url.pathname; // the same page whatever its ?query or #section

    event.respondWith((async () => {
        const cache = await caches.open(CACHE);
        const saved = await cache.match(key);

        if (!saved) {
            const response = await fetch(request);
            if (saveable(response)) event.waitUntil(cache.put(key, response.clone()));
            return response;
        }

        // Show the saved copy now; fetch a fresh one for next time, and say so if it changed.
        const before = saved.clone(); // (the page uses up the original)
        event.waitUntil((async () => {
            const fresh = await fetch(key, { cache: 'no-cache' });
            if (!saveable(fresh)) return;
            if (!(await changed(before, fresh))) return;
            const html = await fresh.clone().text();
            await cache.put(key, fresh);
            const client = await self.clients.get(event.resultingClientId)
                || (await self.clients.matchAll({ type: 'window' })).find(c => new URL(c.url).pathname === url.pathname);
            client?.postMessage('page-updated');
            await downloadPictures(html);
        })().catch(() => {}));
        return saved;
    })());
});
