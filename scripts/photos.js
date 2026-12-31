import { frames } from './frames.js';
import { createDialog } from './dialogs.js';

const original = file => './assets/photos/' + encodeURIComponent(file);
const imageInfo = new WeakMap();

function preview(file, alt) {
  const img = document.createElement('img');
  const [width, height, ...variants] = frames[file] || [800, 1000];
  img.width = width;
  img.height = height;
  img.alt = alt;
  img.draggable = false;
  img.decoding = 'async';
  const base = encodeURIComponent(file.replace(/\.[^.]+$/, ''));
  const sources = variants.map(w => './assets/photos/optimized/' + base + '-' + w + '.webp ' + w + 'w');
  sources.push(original(file) + ' ' + width + 'w');
  imageInfo.set(img, { file, sources: sources.join(', ') });
  img.addEventListener('load', () => {
    img.parentElement?.classList.remove('has-error');
    img.parentElement?.classList.add('is-ready');
  });
  img.addEventListener('error', () => {
    // A missing derivative must not remove a photograph, its date or its caption.
    if (img.hasAttribute('srcset')) {
      img.removeAttribute('srcset');
      img.removeAttribute('sizes');
    } else {
      img.parentElement?.classList.add('has-error');
    }
  });
  return img;
}

function requestPreview(img, sizes, urgent = false) {
  const info = imageInfo.get(img);
  if (!info) return;
  if (urgent) {
    img.loading = 'eager';
    img.fetchPriority = 'auto';
  }
  if (!img.hasAttribute('src')) {
    if (!urgent) {
      img.loading = 'lazy';
      img.fetchPriority = 'low';
    }
    img.sizes = sizes;
    img.srcset = info.sources;
    img.src = original(info.file);
  } else if (img.hasAttribute('srcset') && img.sizes !== sizes) {
    img.sizes = sizes;
  }
}

export function thumbnail(file, alt, sizes) {
  const img = preview(file, alt);
  requestPreview(img, sizes);
  return img;
}

// Use the rendered slot with some headroom. Respond to orientation and font changes.
// Invisible leaves have no URL until they are opened or warmed as neighbors.
const bookSize = width => Math.ceil(Math.round(width) * 1.18) + 'px';
const pendingSizes = new Map();
let sizing = false;
const resize = new ResizeObserver(entries => {
  for (const { target, contentRect } of entries) {
    if (!contentRect.width) pendingSizes.delete(target);
    else if (target.sizes !== bookSize(contentRect.width)) pendingSizes.set(target, bookSize(contentRect.width));
  }
  // Updating an image candidate during observer delivery can invalidate the
  // same intrinsic dimensions in WebKit. Batch changes outside the callback.
  if (!pendingSizes.size || sizing) return;
  sizing = true;
  requestAnimationFrame(() => {
    sizing = false;
    for (const [img, size] of pendingSizes) requestPreview(img, size, true);
    pendingSizes.clear();
  });
});
export function loadLeaf(leaf, current) {
  const images = Array.from(leaf.querySelectorAll('.memory-photo-button img'));
  if (!current) {
    if (navigator.connection?.saveData) return;
    for (const img of images.slice(0, 2)) {
      if (!img.hasAttribute('src')) {
        img.fetchPriority = 'low';
        requestPreview(img, '220px', true);
        img.fetchPriority = 'low';
      }
    }
    return;
  }
  const slots = images.map(img => img.clientWidth || 220);
  images.forEach((img, i) => requestPreview(img, bookSize(slots[i]), true));
}

function makeViewer() {
  const viewer = document.getElementById('photo-lightbox');
  const image = document.getElementById('lightbox-image');
  const figure = viewer.querySelector('figure');
  const viewport = viewer.querySelector('.lightbox-viewport');
  const caption = document.getElementById('lightbox-caption');
  const counter = document.getElementById('lightbox-counter');
  const zoom = document.getElementById('lightbox-zoom');
  const retry = document.getElementById('lightbox-retry');
  const prev = document.getElementById('lightbox-prev');
  const next = document.getElementById('lightbox-next');
  const dialog = createDialog(viewer, document.getElementById('lightbox-close'), reset);
  let items = [];
  let index = 0;
  let swipe;
  let pan;
  let request = 0;
  const zoomed = () => figure.classList.contains('is-zoomed');

  function reset() {
    request++;
    swipe = pan = null;
    items = [];
    image.onload = image.onerror = null;
    image.removeAttribute('src');
    image.classList.remove('is-loaded');
    image.removeAttribute('aria-busy');
    figure.classList.remove('is-error', 'is-loading');
    setZoom(false);
  }

  function centerZoom() {
    if (!zoomed() || !image.naturalWidth) return;
    const { clientWidth: w, clientHeight: h } = viewport;
    const scale = 2 * Math.min(w / image.naturalWidth, h / image.naturalHeight);
    image.style.width = Math.round(image.naturalWidth * scale) + 'px';
    viewport.scrollLeft = (viewport.scrollWidth - w) / 2;
    viewport.scrollTop = (viewport.scrollHeight - h) / 2;
  }
  new ResizeObserver(centerZoom).observe(viewport);

  function setZoom(on) {
    pan = swipe = null;
    figure.classList.toggle('is-zoomed', on);
    zoom.textContent = on ? 'Уменьшить' : 'Увеличить';
    zoom.setAttribute('aria-label', zoom.textContent + ' фотографию');
    zoom.setAttribute('aria-pressed', String(on));
    viewport.tabIndex = on ? 0 : -1;
    if (on) centerZoom();
    else {
      image.style.removeProperty('width');
      viewport.scrollLeft = viewport.scrollTop = 0;
    }
  }

  function preloadNeighbors() {
    if (items.length < 2 || navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType)) return;
    const neighbors = new Set([items[(index + 1) % items.length], items[(index + items.length - 1) % items.length]]);
    for (const photo of neighbors) {
      const neighbor = new Image();
      neighbor.fetchPriority = 'low';
      neighbor.decoding = 'async';
      neighbor.src = original(photo.file);
    }
  }

  function renderLightbox(target, retrying = false) {
    if (!items.length) return;
    const id = ++request;
    index = (target + items.length) % items.length;
    const item = items[index];
    const label = item.caption || item.file;
    setZoom(false);
    zoom.disabled = true;
    retry.hidden = true;
    figure.classList.remove('is-error');
    figure.classList.add('is-loading');
    image.classList.remove('is-loaded');
    image.alt = label;
    image.setAttribute('aria-busy', 'true');
    caption.textContent = label;
    counter.textContent = String(index + 1).padStart(2, '0') + ' / ' + String(items.length).padStart(2, '0');
    prev.disabled = next.disabled = items.length < 2;
    image.onload = () => {
      if (id !== request) return;
      image.setAttribute('aria-busy', 'false');
      figure.classList.remove('is-loading');
      image.classList.add('is-loaded');
      zoom.disabled = false;
      preloadNeighbors();
    };
    image.onerror = () => {
      if (id !== request) return;
      image.setAttribute('aria-busy', 'false');
      figure.classList.remove('is-loading');
      figure.classList.add('is-error');
      retry.hidden = false;
      caption.textContent = label + ' · не удалось загрузить';
    };
    // WebKit can reuse the failed response if a retry uses the very same URL.
    image.src = original(item.file) + (retrying ? '?retry=' + id : '');
  }

  function openLightbox(item, collection, trigger) {
    if (viewer.open || !collection.includes(item)) return;
    items = collection;
    dialog.open(trigger);
    renderLightbox(items.indexOf(item));
  }

  retry.addEventListener('click', () => renderLightbox(index, true));
  prev.addEventListener('click', () => renderLightbox(index - 1));
  next.addEventListener('click', () => renderLightbox(index + 1));
  zoom.addEventListener('click', () => setZoom(!zoomed()));
  image.addEventListener('dblclick', () => { if (!zoom.disabled) setZoom(!zoomed()); });
  viewer.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || zoomed()) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      renderLightbox(index + (event.key === 'ArrowLeft' ? -1 : 1));
    }
  });

  // Pinch and vertical movement are native. Only a single horizontal gesture turns a print.
  viewport.addEventListener('touchstart', event => {
    swipe = !zoomed() && event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  viewport.addEventListener('touchcancel', () => { swipe = null; });
  viewport.addEventListener('touchend', event => {
    const start = swipe;
    swipe = null;
    if (!start || zoomed() || event.touches.length || window.visualViewport?.scale > 1.01) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    if (Math.abs(dx) > 46 && Math.abs(dx) > 1.35 * Math.abs(end.clientY - start.clientY)) {
      renderLightbox(index + (dx < 0 ? 1 : -1));
    }
  }, { passive: true });
  viewport.addEventListener('pointerdown', event => {
    if (!zoomed() || event.pointerType !== 'mouse' || event.button !== 0) return;
    pan = { x: event.clientX + viewport.scrollLeft, y: event.clientY + viewport.scrollTop };
    viewport.setPointerCapture(event.pointerId);
  });
  viewport.addEventListener('pointermove', event => {
    if (!pan) return;
    viewport.scrollLeft = pan.x - event.clientX;
    viewport.scrollTop = pan.y - event.clientY;
  });
  viewport.addEventListener('lostpointercapture', () => { pan = null; });
  return openLightbox;
}

function formatPhotoDate(value) {
  if (!value) return '';
  const parts = value.split('.');
  const months = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
  const monthIndex = Number(parts[1]) - 1;
  if (parts.length !== 3 || monthIndex < 0 || monthIndex > 11) return value;
  return String(Number(parts[0])) + ' ' + months[monthIndex] + ' ' + parts[2];
}

function labelFor(photo) {
  const [first, ...rest] = (photo.caption || photo.file).split(' · ');
  return {
    date: formatPhotoDate(photo.date) || first,
    title: rest.length ? rest.join(' · ') : first
  };
}

function part(tag, name, text) {
  const element = document.createElement(tag);
  element.className = name;
  if (text) element.textContent = text;
  return element;
}

function mountGallery(items, openLightbox) {
  const gallery = document.getElementById('book-gallery');
  const grid = document.getElementById('book-gallery-grid');
  const filters = document.getElementById('book-gallery-filters');
  const search = document.getElementById('book-gallery-search');
  const total = document.getElementById('book-gallery-total');
  const empty = document.getElementById('book-gallery-empty');
  const trigger = document.getElementById('book-gallery-open');
  const dialog = createDialog(gallery, document.getElementById('book-gallery-close'));
  const plurals = new Intl.PluralRules('ru');
  const yearOf = item => item.date.split('.').pop();
  const normalize = value => value.trim().toLocaleLowerCase('ru').replaceAll('ё', 'е');
  let selection = items;
  let year = 'all';

  function filterGalleryItems() {
    const query = normalize(search.value);
    selection = items.filter((item, index) => {
      const tile = grid.children[index];
      tile.hidden = (year !== 'all' && yearOf(item) !== year) || !tile.dataset.search.includes(query);
      return !tile.hidden;
    });
    const form = plurals.select(selection.length);
    total.textContent = selection.length + (form === 'one' ? ' фотография' : form === 'few' ? ' фотографии' : ' фотографий');
    empty.hidden = selection.length !== 0;
  }

  function buildBookGallery() {
    const years = Array.from(new Set(items.map(yearOf))).sort();
    for (const value of ['all', ...years]) {
      const count = value === 'all' ? items.length : items.filter(item => yearOf(item) === value).length;
      const button = part('button', 'book-gallery-filter');
      button.type = 'button';
      button.dataset.year = value;
      button.setAttribute('aria-pressed', String(value === year));
      button.classList.toggle('is-active', value === year);
      button.append(part('span', '', value === 'all' ? 'Все' : value),
        part('small', '', String(count).padStart(2, '0')));
      button.addEventListener('click', () => {
        year = value;
        for (const el of filters.children) {
          const active = el === button;
          el.classList.toggle('is-active', active);
          el.setAttribute('aria-pressed', String(active));
        }
        filterGalleryItems();
      });
      filters.appendChild(button);
    }
    const fragment = document.createDocumentFragment();
    items.forEach((item, index) => {
      const tile = part('button', 'book-gallery-item');
      tile.type = 'button';
      const { date, title } = labelFor(item);
      tile.dataset.search = normalize([item.caption, date, item.date].join(' '));
      const frame = part('span', 'book-gallery-frame');
      const img = thumbnail(item.file, '', '(max-width: 480px) 46vw, 260px');
      const number = part('span', 'book-gallery-number', String(index + 1).padStart(2, '0'));
      const view = part('span', 'book-gallery-view', '↗');
      view.setAttribute('aria-hidden', 'true');
      frame.append(img, number, view);
      const caption = part('span', 'book-gallery-caption');
      caption.append(part('small', 'book-gallery-date', date), part('span', 'book-gallery-title', title));
      tile.append(frame, caption);
      tile.addEventListener('click', () => openLightbox(item, selection, tile));
      fragment.appendChild(tile);
    });
    grid.appendChild(fragment);
    search.addEventListener('input', filterGalleryItems);
    filterGalleryItems();
  }
  trigger.addEventListener('click', () => {
    if (!grid.childElementCount) buildBookGallery();
    dialog.open(trigger);
  });
}

export function mountPhotos({ memories, photoManifest, randomPhotoManifest }) {
  // The gallery follows the book even if the manifest groups were authored in another order.
  const groups = new Map(memories.map(({ date }) => [date, photoManifest.filter(item => item.date === date)]));
  const bookItems = Array.from(groups.values()).flat();
  const ornaments = randomPhotoManifest.slice(0, 7);
  const openLightbox = makeViewer();
  mountGallery(bookItems, openLightbox);

  function addPhotoButton(container, photo, isBook, index) {
    const button = part('button', isBook ? 'memory-photo-button' : 'tree-ornament');
    button.type = 'button';
    button.style.setProperty('--photo-index', String(index));
    const img = preview(photo.file, isBook ? '' : photo.caption || 'Фотография из архива');
    button.appendChild(img);
    if (isBook) {
      const {date, title} = labelFor(photo);
      button.append(part('span', 'photo-date-label', date), part('span', 'photo-handwritten-caption', title));
      resize.observe(img);
    } else {
      button.setAttribute('aria-label', 'Открыть фотографию ' + (index + 1) + ' из ' + ornaments.length + ' · ' + photo.caption);
      const cap = part('span', 'bauble-cap');
      cap.setAttribute('aria-hidden', 'true');
      button.appendChild(cap);
      requestPreview(img, '72px');
    }
    button.addEventListener('click', () => openLightbox(photo, isBook ? bookItems : ornaments, button));
    container.appendChild(button);
  }

  const layer = document.getElementById('tree-ornaments');
  ornaments.forEach((photo, i) => addPhotoButton(layer, photo, false, i));

  return function mountMemoryPhotos(detail, memory) {
    const photos = groups.get(memory.date);
    if (!photos?.length) return;
    const type = ['', 'single', 'pair', 'triptych', 'grid'][photos.length] || 'contact';
    const shelf = part('div', 'memory-photo-shelf photo-layout-' + type);
    shelf.setAttribute('role', 'group');
    shelf.setAttribute('aria-label', 'Фотографии: ' + memory.title);
    photos.forEach((photo, i) => addPhotoButton(shelf, photo, true, i));
    detail.appendChild(shelf);
  };
}
