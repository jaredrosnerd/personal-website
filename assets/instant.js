// Faster page changes in browsers that don't support speculation rules (Safari, Firefox).
// When the pointer rests on a link to another page of this site (or a finger touches it),
// start downloading that page. By the time the click lands it's usually already here.
// Each page loads this only in browsers without speculation rules (Chrome and Edge use those).
// It works alongside sw.js: this covers pages that one hasn't saved yet.
(() => {
  const started = new Set();
  let hoverTimer;

  function warm(link) {
    if (!link || link.origin !== location.origin || link.target === '_blank') return;
    const url = link.href.split('#')[0];
    if (url === location.href.split('#')[0] || started.has(url)) return;
    started.add(url);
    fetch(url, { credentials: 'same-origin' }).catch(() => started.delete(url));
  }

  document.addEventListener('mouseover', e => {
    const link = e.target.closest?.('a[href]');
    if (!link) return;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => warm(link), 65); // ignore links the pointer just passes over
  }, { passive: true });

  document.addEventListener('mouseout', () => clearTimeout(hoverTimer), { passive: true });

  document.addEventListener('touchstart', e => warm(e.target.closest?.('a[href]')), { passive: true });
})();
