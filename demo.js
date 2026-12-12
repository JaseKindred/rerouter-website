const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

// Small screens use the same navigation links as the desktop header.
const menu = $('.menu');
const nav = $('#navigation');
const isOpen = () => menu.getAttribute('aria-expanded') === 'true';
function setMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
}
menu.hidden = false;
menu.addEventListener('click', () => setMenu(!isOpen()));
nav.addEventListener('click', () => setMenu(false));
document.addEventListener('click', e => {
  if (!menu.contains(e.target)) setMenu(false);
});
document.addEventListener('focusin', e => {
  if (!nav.contains(e.target) && e.target !== menu) setMenu(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && isOpen()) {
    setMenu(false);
    menu.focus();
  }
});
if ('ResizeObserver' in window) {
  new ResizeObserver(() => {
    if (!menu.offsetWidth) setMenu(false);
  }).observe(menu);
}

const routes = $$('.choices details');
const diagram = $('.diagram');
for (const route of routes) {
  route.addEventListener('toggle', () => {
    if (route.open) {
      for (const other of routes) if (other !== route) other.open = false;
    }
    diagram.dataset.selected = routes.find(item => item.open)?.id || '';
  });
}
function openRoute() {
  const route = routes.find(item => '#' + item.id === location.hash);
  if (route) route.open = true;
}
addEventListener('hashchange', openRoute);
openRoute();
$('a[href="#mac"]').addEventListener('click', () => { $('#mac').open = true; });

// Keep one current section. At the end of a tall viewport the FAQ may
// still be visible above the download area when the footer is in view.
if ('IntersectionObserver' in window) {
  const links = $$('a', nav);
  const visible = new Set();
  let atEnd = false;
  function markSection() {
    const current = !atEnd && links.find(link => visible.has(link.hash));
    for (const link of links) {
      if (link === current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  const spy = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const hash = '#' + entry.target.id;
      if (entry.isIntersecting) visible.add(hash);
      else visible.delete(hash);
    }
    markSection();
  }, { rootMargin: '-30% 0px -69% 0px' });
  for (const link of links) spy.observe($(link.hash));
  new IntersectionObserver(([entry]) => {
    atEnd = entry.intersectionRatio >= 0.98;
    markSection();
  }, {threshold: 0.98}).observe($('footer'));
}

// Keep the same topic selected when comparing iPhone and iPad.
const devices = $$('[data-device]');
const steps = $$('[data-step]');
const gallery = $('.preview');
const controls = $('.tour-controls');
const enlarge = $('#enlarge');
const viewer = $('#screenshot');
const viewerImage = $('.viewer-image', viewer);
const zoom = $('.zoom', viewer);
const slides = $$('picture[data-screen="iphone"]', gallery);
let device = 'iphone';
let current = 0;

const positions = slides.map((_, index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-label', `${index + 1} of ${slides.length}: ${$('h3', steps[index]).textContent}`);
  button.addEventListener('click', () => showStep(index));
  $('.positions').append(button);
  return button;
});

function showStep(index) {
  current = (index + slides.length) % slides.length;
  devices.forEach(tab => tab.setAttribute('aria-pressed', String(tab.dataset.device === device)));
  steps.forEach((step, i) => step.hidden = i !== current);
  positions.forEach((dot, i) => dot.setAttribute('aria-pressed', String(i === current)));
  $('[data-screen]:not([hidden])', gallery).hidden = true;
  const screen = $$(`[data-screen="${device}"]`, gallery)[current];
  screen.hidden = false;
  if (viewer.open) displayLargeImage();
}

for (const tab of devices) {
  tab.addEventListener('click', () => {
    device = tab.dataset.device;
    showStep(current);
  });
}
function arrowStep(event) {
  if (event.target === viewerImage && viewerImage.classList.contains('zoomed')) return;
  const offset = {ArrowLeft: -1, ArrowRight: 1}[event.key];
  if (!offset) return;
  event.preventDefault();
  if (event.currentTarget === $('.tabs')) {
    const index = devices.indexOf(event.target);
    const tab = devices[(index + offset + devices.length) % devices.length];
    tab.focus();
    tab.click();
  } else {
    showStep(current + offset);
    if (positions.includes(event.target)) positions[current].focus();
  }
}
$('.tabs').addEventListener('keydown', arrowStep);
controls.addEventListener('keydown', arrowStep);
$('.previous', controls).addEventListener('click', () => showStep(current - 1));
$('#next-step').addEventListener('click', () => showStep(current + 1));
$('.tabs').hidden = false;
controls.hidden = false;
enlarge.hidden = !viewer.showModal;
showStep(0);

function setZoom(enabled) {
  viewerImage.classList.toggle('zoomed', enabled);
  zoom.setAttribute('aria-label', enabled ? 'Zoom out' : 'Zoom in');
  viewerImage.scrollTop = 0;
  viewerImage.scrollLeft = enabled ? (viewerImage.scrollWidth - viewerImage.clientWidth) / 2 : 0;
}
function displayLargeImage() {
  const picture = $('picture:not([hidden])', gallery).cloneNode(true);
  $('img', picture).loading = 'eager';
  $('.viewer-tools span').textContent = `${current + 1} / ${slides.length}`;
  viewerImage.replaceChildren(picture);
  setZoom(false);
}
if (viewer.showModal) {
  function openScreenshot() {
    if (enlarge.hidden || viewer.open) return;
    displayLargeImage();
    viewer.showModal();
  }
  enlarge.addEventListener('click', openScreenshot);
  for (const picture of $$('picture', gallery)) {
    picture.addEventListener('click', openScreenshot);
  }
  viewer.addEventListener('keydown', arrowStep);
  $('.previous', viewer).addEventListener('click', () => showStep(current - 1));
  $('.forward', viewer).addEventListener('click', () => showStep(current + 1));
  zoom.addEventListener('click', () => setZoom(!viewerImage.classList.contains('zoomed')));
  $('.dismiss', viewer).addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', event => {
    if (event.target === viewer) viewer.close();
  });
  viewer.addEventListener('close', () => $('picture', viewer)?.remove());
}

// Leave vertical scrolling and pinch zoom to the browser.
for (const surface of [gallery, viewer]) {
  let start;
  surface.addEventListener('touchstart', event => {
    start = event.touches.length === 1 ? event.touches[0] : null;
  }, {passive: true});
  surface.addEventListener('touchend', event => {
    if (!start || (viewer.open && viewerImage.classList.contains('zoomed'))) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    const dy = end.clientY - start.clientY;
    start = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > 2 * Math.abs(dy)) showStep(current + (dx < 0 ? 1 : -1));
  }, {passive: true});
}

const status = $('#clip-status');
let clearStatus;
for (const button of $$('.clip')) {
  button.hidden = false;
  let reset;
  button.addEventListener('click', async () => {
    const quote = $('blockquote', button.closest('article'));
    const label = $('span', button);
    try {
      await navigator.clipboard.writeText(quote.textContent);
      status.textContent = 'Prompt copied. Paste it into ReRouter.';
      label.textContent = 'Copied!';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(quote);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = 'Prompt selected. Use Copy to save it.';
      label.textContent = 'Selected · use Copy';
    }
    clearTimeout(reset);
    clearTimeout(clearStatus);
    reset = setTimeout(() => { label.textContent = 'Copy prompt'; }, 3500);
    clearStatus = setTimeout(() => { status.textContent = ''; }, 4000);
  });
}
