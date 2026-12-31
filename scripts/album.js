import { mountBook } from './book.js';
import { mountPhotos } from './photos.js';
import { mountArchiveMusic } from './media.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const motion = () => reduced.matches ? 'instant' : 'smooth';

function mountLetter() {
  const section = document.getElementById('letter');
  const envelope = document.getElementById('envelope-art');
  const toggle = document.getElementById('letter-toggle');
  const paper = document.getElementById('letter-paper');
  const close = document.getElementById('letter-close');
  const next = document.getElementById('letter-continue');
  const hint = toggle.querySelector('.envelope-hint');
  const flap = envelope.querySelector('.envelope-flap');
  const insert = envelope.querySelector('.envelope-letter-peek');
  let originalY = 0;
  let finish = null;
  let opened = false;

  // With later chapters out of flow, the gate works equally for keyboard,
  // touch, wheel and fragment navigation and never traps scrolling on short screens.
  document.querySelector('.nav').addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || !document.body.hasAttribute('data-sealed') || link.hash === '#letter') return;
    event.preventDefault();
    section.scrollIntoView({ block: 'start', behavior: motion() });
    toggle.focus({ preventScroll: true });
  });

  function settleAfter(node, name, ms, callback) {
    if (reduced.matches || document.hidden) {
      callback();
      return;
    }
    const done = event => {
      if (event && (event.target !== node || event.animationName !== name)) return;
      clearTimeout(timer);
      node.removeEventListener('animationend', done);
      node.removeEventListener('animationcancel', done);
      finish = null;
      callback();
    };
    finish = done;
    const timer = setTimeout(done, ms);
    node.addEventListener('animationend', done);
    node.addEventListener('animationcancel', done);
  }
  function readingHere() {
    const rect = section.getBoundingClientRect();
    const active = document.activeElement;
    return rect.bottom > 0 && rect.top < innerHeight && (active === document.body || section.contains(active));
  }
  function setLetterOpen(open) {
    if (finish || opened === open) return;
    opened = open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) {
      originalY = scrollY;
      toggle.disabled = true;
      hint.textContent = 'конверт открывается';
      const previous = envelope.getBoundingClientRect().top;
      // Reserve all the reading space during the tap. The envelope travels
      // with the unfolding paper; the paragraphs never inherit its 3D layer.
      paper.hidden = false;
      paper.inert = true;
      next.hidden = false;
      next.inert = true;
      section.classList.add('is-extracting');
      envelope.classList.add('open');
      const difference = previous - envelope.getBoundingClientRect().top;
      if (!reduced.matches && difference) {
        envelope.animate([{ transform: 'translateY(' + difference + 'px)' }, { transform: 'none' }],
          { duration: 780, easing: 'cubic-bezier(.27,.2,.2,1)' });
      }
      settleAfter(insert, 'envelopeLetterRise', 1200, () => {
        delete document.body.dataset.sealed;
        section.classList.remove('is-extracting');
        paper.inert = next.inert = false;
        hint.textContent = 'письмо открыто';
        paper.classList.add('is-open');
        if (readingHere()) {
          paper.focus({ preventScroll: true });
          paper.scrollIntoView({ block: 'start', behavior: motion() });
        }
      });
      return;
    }

    next.hidden = true;
    close.disabled = true;
    paper.classList.remove('is-open');
    paper.classList.add('is-closing');
    envelope.classList.add('closing');
    envelope.classList.remove('open');
    // Release the paper's height when it has folded. Waiting for the wax
    // seal as well would reflow the next section long after the tap.
    settleAfter(paper, 'unfold', 440, () => {
      const restore = readingHere();
      paper.hidden = true;
      paper.classList.remove('is-closing');
      if (restore) window.scrollTo({ top: originalY, behavior: 'instant' });
      settleAfter(flap, 'envelopeFlapOpen', 560, () => {
        envelope.classList.remove('closing');
        toggle.disabled = close.disabled = false;
        hint.textContent = 'нажми, чтобы открыть';
        if (restore && readingHere()) toggle.focus({ preventScroll: true });
      });
    });
  }
  toggle.addEventListener('click', () => setLetterOpen(true));
  close.addEventListener('click', () => setLetterOpen(false));
  toggle.disabled = false;
  toggle.removeAttribute('aria-busy');
  reduced.addEventListener('change', () => finish?.());
  document.addEventListener('visibilitychange', () => { if (document.hidden) finish?.(); });
}

function mountKeepsake() {
  const wrap = document.getElementById('final-scroll-wrap');
  const trigger = document.getElementById('final-scroll-trigger');
  const paper = document.getElementById('final-manuscript-paper');
  const thread = trigger.querySelector('.final-scroll-thread');
  const action = trigger.querySelector('.final-scroll-action');
  let pull = null;
  let lastPull = -Infinity;
  function toggle() {
    const opened = wrap.classList.toggle('is-unrolled');
    trigger.setAttribute('aria-expanded', String(opened));
    action.textContent = opened ? 'ЗАПИСКА РАЗВЁРНУТА · СВЕРНУТЬ' : 'ПОТЯНИ ЗА НИТОЧКУ';
    trigger.setAttribute('aria-label', action.textContent + (opened ? ' новогоднее письмо' : ', чтобы развернуть новогоднее письмо'));
    paper.setAttribute('aria-hidden', String(!opened));
    paper.inert = !opened;
  }
  trigger.addEventListener('click', event => {
    if (event.detail && performance.now() - lastPull < 450) return;
    toggle();
  });
  trigger.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary || wrap.classList.contains('is-unrolled')) return;
    if (!event.target.closest('.final-scroll-roll,.final-scroll-tassel,.final-scroll-thread')) return;
    pull = { y: event.clientY, id: event.pointerId };
    trigger.setPointerCapture(event.pointerId);
  });
  trigger.addEventListener('pointermove', event => {
    if (event.pointerId !== pull?.id) return;
    const travel = Math.max(0, Math.min(60, event.clientY - pull.y));
    thread.style.setProperty('--pull', travel * .55 + 'px');
  });
  function release(event) {
    if (event.pointerId !== pull?.id) return;
    const distance = event.clientY - pull.y;
    pull = null;
    thread.style.removeProperty('--pull');
    if (Math.abs(distance) > 8) lastPull = performance.now();
    if (distance > 30 && event.type === 'pointerup') toggle();
  }
  for (const name of ['pointerup','pointercancel','lostpointercapture']) trigger.addEventListener(name, release);
}

function mountNavigation() {
  const links = Array.from(document.querySelectorAll('.nav a'));
  const sections = links.map(link => document.getElementById(link.hash.slice(1)));
  const top = document.getElementById('back-to-top');
  let scheduled = false;
  function refresh() {
    scheduled = false;
    const line = window.innerHeight * .36;
    const end = window.innerHeight + scrollY >= document.documentElement.scrollHeight - 3;
    let active = -1;
    sections.forEach((section, index) => {
      if (section.getClientRects().length && (end || section.getBoundingClientRect().top <= line)) active = index;
    });
    links.forEach((link, index) => {
      if (index === active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
    top.hidden = scrollY < 520;
  }
  function schedule() {
    if (!scheduled) requestAnimationFrame(refresh);
    scheduled = true;
  }
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  new ResizeObserver(schedule).observe(document.body);
  top.addEventListener('click', () => {
    document.querySelector('.brand').focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: motion() });
  });
  refresh();

  const tree = document.querySelector('.winter-tree-stage');
  const chest = document.querySelector('.final-scene');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add(entry.target === tree ? 'is-in-view' : 'is-revealed');
        observer.unobserve(entry.target);
      }
    }, { threshold: .12 });
    observer.observe(tree);
    observer.observe(chest);
  }
}

export function startAlbum(data) {
  const mountMemoryPhotos = mountPhotos(data);
  mountBook(data, mountMemoryPhotos);
  mountArchiveMusic();
  mountLetter();
  mountKeepsake();
  mountNavigation();
}
