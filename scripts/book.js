import { createDialog, modalIsOpen } from './dialogs.js';
import { thumbnail, loadLeaf } from './photos.js';
import { mountVideo } from './media.js';

export function mountBook({ memories, bookPageCompositions, photoManifest, birthdayVideo }, mountMemoryPhotos) {
    const bookPagesRoot = document.getElementById('book-pages');
    const bookSpread = document.getElementById('book-spread');
    const bookStage = document.getElementById('memory-book-stage');
    const bookCover = document.getElementById('book-open');
    const bookControls = document.getElementById('book-controls');
    const bookPageCount = document.getElementById('book-page-count');
    const bookReadingProgress = document.getElementById('book-reading-progress');
    const bookReadingProgressFill = document.getElementById('book-reading-progress-fill');
    const bookPrev = document.getElementById('book-prev');
    const bookNext = document.getElementById('book-next');
    const bookClose = document.getElementById('book-close');
    const bookHint = document.getElementById('book-hint');
    const bookBackCover = document.getElementById('book-back-cover');
    const bookContents = document.getElementById('book-contents');
    const bookContentsList = document.getElementById('book-contents-list');
    const bookContentsOpen = document.getElementById('book-contents-open');
    const bookContentsClose = document.getElementById('book-contents-close');
    const bookCoverOpenHint = document.getElementById('book-cover-open-hint');
    const bookPageElements = [];
    const bookChapterLabels = {
      beginning: 'ПЕРВЫЕ ГЛАВЫ',
      places: 'МЕСТА И ДОРОГИ',
      dates: 'ВАЖНЫЕ ДАТЫ',
      moments: 'ПОВСЕДНЕВНЫЕ ИСТОРИИ',
      ending: 'НОВАЯ ГЛАВА'
    };

    function formatBookDate(value) {
      const parts = value.split('.');
      const months = ['ЯНВАРЯ','ФЕВРАЛЯ','МАРТА','АПРЕЛЯ','МАЯ','ИЮНЯ','ИЮЛЯ','АВГУСТА','СЕНТЯБРЯ','ОКТЯБРЯ','НОЯБРЯ','ДЕКАБРЯ'];
      return String(Number(parts[0])) + ' ' + months[Number(parts[1]) - 1] + ' ' + parts[2];
    }

    memories.forEach(function (item, index) {
      const page = document.createElement('article');
      const composition = bookPageCompositions[index] || 'archive-page';
      page.className = 'book-page' + (item.date === '26.12.2026' ? ' book-gingerbread-page' : '') + (item.isEnding ? ' book-ending-page' : '');
      page.dataset.composition = composition;
      page.dataset.group = item.group;
      page.dataset.pageNumber = String(index + 1);
      page.setAttribute('data-memory-date', item.date);
      page.setAttribute('aria-label', 'Страница ' + String(index + 1) + ': ' + item.title);

      const paper = document.createElement('div');
      paper.className = 'book-page-paper paper-tone-' + (index % 4);

      const top = document.createElement('div');
      top.className = 'book-page-topline';
      const date = document.createElement('span');
      date.className = 'book-page-date';
      date.textContent = formatBookDate(item.date);
      const folio = document.createElement('span');
      folio.className = 'book-page-folio';
      folio.textContent = '— ' + String(index + 1).padStart(2, '0') + ' —';
      top.append(date, folio);

      const heading = document.createElement('div');
      heading.className = 'book-page-heading';
      heading.dataset.chapterLabel = bookChapterLabels[item.group] || 'АРХИВ ВОСПОМИНАНИЙ';
      if (composition === 'first-chapter') {
        const ornament = document.createElement('span');
        ornament.className = 'book-page-ornament';
        ornament.setAttribute('aria-hidden', 'true');
        ornament.textContent = '✦';
        heading.appendChild(ornament);
      }
      const title = document.createElement('h3');
      title.textContent = item.title;
      const subtitle = document.createElement('p');
      subtitle.className = 'book-page-subtitle';
      subtitle.textContent = item.subtitle;
      subtitle.hidden = item.subtitle.toLocaleLowerCase('ru') === item.title.toLocaleLowerCase('ru');
      heading.append(title, subtitle);

      const marginNote = document.createElement('div');
      marginNote.className = 'book-handwritten-note';
      marginNote.textContent = [
        'с первой страницы', 'снова на одной странице', 'лето в нескольких кадрах',
        'день перед новой главой', 'дата, с которой всё началось', 'дорога и впечатления',
        'этот день в деталях', 'неожиданная находка', 'августовская мелочь',
        'память о сентябре', 'школьная история', 'маленький подарок',
        'вещь со своей историей', 'деталь одного дня', 'вечер на кухне',
        'сделано своими руками', 'рисунок на двоих', 'первые зимние детали',
        'на снегу осталось', 'маленькое зимнее сердце', 'имбирная история декабря', 'место для продолжения'
      ][index] || 'на память';

      const detail = document.createElement('div');
      detail.className = 'memory-detail';
      const copy = document.createElement('p');
      copy.className = 'memory-copy';
      copy.textContent = item.text;
      detail.appendChild(copy);
      mountMemoryPhotos(detail, item);
      if (item.date === '23.08.2026') mountVideo(detail, birthdayVideo);

      paper.append(top, heading);
      if (item.isEnding || composition === 'birthday-letter' || composition === 'quiet-note') {
        const insert = document.createElement('span');
        insert.className = composition === 'quiet-note' ? 'book-ephemera' : 'book-pressed-flower';
        insert.setAttribute('aria-hidden', 'true');
        paper.appendChild(insert);
      }
      paper.append(detail, marginNote);
      page.appendChild(paper);
      bookPagesRoot.appendChild(page);
      bookPageElements.push(page);
    });

    const BOOK_PROGRESS_STORAGE_KEY = 'little-piece-reading-progress-v2';
    function loadBookProgress() {
      try {
        const stored = window.localStorage.getItem(BOOK_PROGRESS_STORAGE_KEY) ??
          window.localStorage.getItem('little-piece-bookmark-v1');
        if (stored === null) return 0;
        const pageIndex = Number(stored);
        return Number.isInteger(pageIndex) && pageIndex >= 0 && pageIndex < bookPageElements.length
          ? pageIndex : 0;
      } catch (error) {
        return 0;
      }
    }
    function saveBookProgress(pageIndex) {
      try {
        window.localStorage.setItem(BOOK_PROGRESS_STORAGE_KEY, String(pageIndex));
        window.localStorage.removeItem('little-piece-bookmark-v1');
      } catch (error) {
        // The book still works when browser storage is unavailable.
      }
    }

    let bookOpened = false;
    let bookIsMobile = window.matchMedia('(max-width: 760px)').matches;
    let bookIsTurning = false;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let bookLastTurnDirection = 1;

    function isSpecialBookPage(index) {
      const page = bookPageElements[index];
      return !!page && (page.classList.contains('book-gingerbread-page') ||
        page.classList.contains('book-ending-page'));
    }
    function bookSpreadGroups() {
      if (bookIsMobile) return bookPageElements.map(function (_, index) { return [index]; });
      const groups = [];
      let index = 0;
      while (index < bookPageElements.length) {
        if (isSpecialBookPage(index)) {
          groups.push([index]);
          index += 1;
          continue;
        }
        const nextIsSpecial = isSpecialBookPage(index + 1);
        if (index + 1 < bookPageElements.length && !nextIsSpecial) {
          groups.push([index, index + 1]);
          index += 2;
        } else {
          groups.push([index]);
          index += 1;
        }
      }
      return groups;
    }
    function bookSpreadIndexForPage(pageIndex) {
      const groups = bookSpreadGroups();
      const found = groups.findIndex(function (group) { return group.includes(pageIndex); });
      return found >= 0 ? found : 0;
    }

    let bookLastReadPage = loadBookProgress();
    let bookSpreadIndex = bookSpreadIndexForPage(bookLastReadPage);

    function updateBookResumeHint() {
      const hint = bookLastReadPage > 0
        ? 'продолжить · страница ' + String(bookLastReadPage + 1).padStart(2, '0')
        : 'нажми, чтобы открыть';
      const arrow = document.createElement('b');
      arrow.textContent = '↗';
      bookCoverOpenHint.replaceChildren(hint + ' ', arrow);
      bookCover.setAttribute('aria-label', 'Открыть книгу воспоминаний, ' + hint);
    }
    updateBookResumeHint();

    function draw(indices) {
      bookPageElements.forEach((page, index) => {
        const visible = indices.includes(index);
        page.classList.toggle('is-visible', visible);
        page.classList.toggle('book-left-page', indices.length === 2 && index === indices[0]);
        page.classList.toggle('book-right-page', indices.length === 2 && index === indices[1]);
        page.setAttribute('aria-hidden', String(!visible));
        if (!visible) page.querySelector('video')?.pause();
      });
      indices.forEach(index => loadLeaf(bookPageElements[index], true));
    }

    function showBookSpread(updateBookmark = false, targetPage) {
      const groups = bookSpreadGroups();
      const total = groups.length;
      bookSpreadIndex = Math.max(0, Math.min(total - 1, bookSpreadIndex));
      const activePages = groups[bookSpreadIndex] || [];
      const firstPage = activePages[0] ?? 0;
      const lastPage = activePages[activePages.length - 1] ?? firstPage;
      if (updateBookmark) {
        bookLastReadPage = targetPage ?? lastPage;
        saveBookProgress(bookLastReadPage);
        updateBookResumeHint();
      }
      draw(activePages);
      const firstNumber = firstPage + 1;
      const lastNumber = lastPage + 1;
      bookPageCount.textContent = String(firstNumber).padStart(2,'0') +
        (lastNumber !== firstNumber ? '–' + String(lastNumber).padStart(2,'0') : '') +
        ' / ' + String(bookPageElements.length).padStart(2,'0');
      const readingPercent = Math.round(((bookSpreadIndex + 1) / total) * 100);
      if (bookReadingProgressFill) bookReadingProgressFill.style.width = readingPercent + '%';
      if (bookReadingProgress) {
        bookReadingProgress.setAttribute('aria-valuenow', String(readingPercent));
        bookReadingProgress.setAttribute('aria-valuetext', readingPercent + '% прочитано');
      }
      bookStage.classList.toggle('book-at-start', bookSpreadIndex === 0);
      bookStage.classList.toggle('book-at-end', bookSpreadIndex === total - 1);
      bookHint.textContent = 'Перелистывай книгу стрелками или свайпом';
      for (const neighbor of [groups[bookSpreadIndex - 1], groups[bookSpreadIndex + 1]]) {
        if (neighbor) loadLeaf(bookPageElements[neighbor[0]], false);
      }
    }

    const galleryOpen = document.getElementById('book-gallery-open');
    const contents = createDialog(bookContents, bookContentsClose);
    const bookVideo = bookPagesRoot.querySelector('video');
    let completeMotion = null;
    let gesture = null;
    let suppressClickUntil = 0;
    let returnTarget = null;
    function atBack() {
        return bookBackCover.classList.contains('is-visible');
    }
    function lock(locked) {
        bookIsTurning = locked;
        bookStage.setAttribute('aria-busy', String(locked));
        if (locked) returnTarget = document.activeElement;
        for (const control of [bookPrev, bookNext, bookClose, bookContentsOpen, galleryOpen, bookBackCover]) {
            control.disabled = locked || (control === bookNext && atBack());
        }
        bookPagesRoot.inert = locked;
        if (!locked && document.activeElement === document.body && returnTarget?.getClientRects().length) {
            returnTarget.focus({ preventScroll: true });
        }
        if (!locked) returnTarget = null;
    }

    // One idempotent finish path for CSS completion, cancelled effects, resizing,
    // a hidden document or an engine that did not emit an animation event.
    function waitForMotion(node, duration, finish, transition = false) {
        if (reduced.matches || document.hidden) {
            finish();
            return;
        }
        const events = transition ? ['transitionend','transitioncancel'] : ['animationend','animationcancel'];
        function complete(event) {
            if (event && (event.target !== node || event.pseudoElement ||
                (transition && event.propertyName !== 'transform'))) return;
            if (completeMotion !== complete) return;
            completeMotion = null;
            clearTimeout(timer);
            events.forEach(name => node.removeEventListener(name, complete));
            finish();
        }
        completeMotion = complete;
        events.forEach(name => node.addEventListener(name, complete));
        const timer = setTimeout(complete, duration + 130);
    }

    function positionBook(opening = false) {
        const rect = bookStage.getBoundingClientRect();
        const header = document.querySelector('.topbar').getBoundingClientRect().bottom;
        if (opening || rect.top < header - 3 || rect.top > header + 105) {
            bookStage.scrollIntoView({
                block: 'start',
                behavior: opening && !reduced.matches ? 'smooth' : 'instant'
            });
        }
    }

    function fitCover(closed) {
        const wrap = bookCover.parentElement;
        const box = wrap.getBoundingClientRect();
        wrap.style.setProperty('--shift-x', closed.left - box.left + 'px');
        wrap.style.setProperty('--shift-y', closed.top - box.top + 'px');
        wrap.style.setProperty('--ratio-x', closed.width / Math.max(1, box.width));
        wrap.style.setProperty('--ratio-y', closed.height / Math.max(1, box.height));
    }

    function openBook() {
        if (bookOpened || bookIsTurning) return;
        const oldCover = bookCover.getBoundingClientRect();
        bookOpened = true;
        bookSpreadIndex = bookSpreadIndexForPage(bookLastReadPage);
        bookCover.disabled = true;
        bookControls.hidden = false;
        lock(true);
        bookStage.classList.add('is-open', 'is-opening');
        showBookSpread();
        if (!reduced.matches) fitCover(oldCover);
        positionBook(true);
        waitForMotion(bookCover, 840, () => {
            bookStage.classList.remove('is-opening');
            bookCover.parentElement.removeAttribute('style');
            lock(false);
            if (document.activeElement === document.body) bookSpread.focus({ preventScroll: true });
        });
    }

    function closeBook(direction) {
        if (!bookOpened || bookIsTurning) return;
        lock(true);
        bookVideo?.pause();
        const back = atBack();
        const wrap = bookCover.parentElement;
        let closed;
        if (!back && !reduced.matches) {
            // Read the current natural cover dimensions even after a resize or font change.
            wrap.style.display = 'block';
            const { left, width, height } = bookCover.getBoundingClientRect();
            closed = { left, width, height, top: bookStage.getBoundingClientRect().top };
            wrap.style.removeProperty('display');
        }
        bookStage.classList.add('is-closing', back ? 'is-closing-from-back' :
            direction > 0 ? 'is-closing-forward' : 'is-closing-backward');
        if (closed) fitCover(closed);
        waitForMotion(back ? bookCover : wrap, 780, () => {
            wrap.removeAttribute('style');
            bookStage.classList.remove('is-open','is-closing','is-closing-forward','is-closing-backward',
                'is-closing-from-back','book-at-start','book-at-end');
            bookBackCover.classList.remove('is-visible');
            bookSpread.hidden = false;
            bookControls.hidden = true;
            bookOpened = false;
            bookCover.disabled = false;
            lock(false);
            bookCover.focus({ preventScroll: true });
            if (bookCover.getBoundingClientRect().bottom < 145) {
                bookCover.scrollIntoView({ block: 'center', behavior: 'instant' });
            }
        });
    }

    function turnBackCover(reveal) {
        lock(true);
        const state = reveal ? 'is-revealing-back-forward' : 'is-returning-from-back';
        bookStage.classList.add(state);
        if (reveal) {
            bookBackCover.classList.add('is-visible');
            bookSpread.hidden = true;
            bookHint.textContent = 'Последняя сторона книги. Нажми на обложку, чтобы закрыть её.';
        } else {
            bookSpread.hidden = false;
            showBookSpread();
        }
        positionBook();
        waitForMotion(bookBackCover, 600, () => {
            bookStage.classList.remove(state);
            if (!reveal) bookBackCover.classList.remove('is-visible');
            lock(false);
            if (reveal) bookBackCover.focus({ preventScroll: true });
        });
    }

    // During a normal desktop turn, one stationary leaf belongs to each spread.
    // Wide foldouts (21 and 22) and phone pages use the whole visible surface.
    function getBookFlipPlan(direction) {
        const groups = bookSpreadGroups();
        const next = bookSpreadIndex + direction;
        const from = groups[bookSpreadIndex];
        const to = groups[next];
        if (!to) return null;
        const wide = from.length === 1 || to.length === 1;
        const forward = direction > 0;
        return {
            next, direction, wide,
            front: wide ? from : [from[forward ? 1 : 0]],
            back: wide ? to : [to[forward ? 0 : 1]],
            underlay: wide ? to : forward ? [from[0], to[1]] : [to[0], from[1]],
            side: wide ? 'flip-mobile' : forward ? 'flip-right' : 'flip-left'
        };
    }

    function makeFlipFace(indices, side) {
        const face = document.createElement('div');
        face.className = 'book-flip-face book-flip-' + side;
        if (indices.length > 1) face.classList.add('double-face');
        indices.forEach((index, i) => {
            const source = bookPageElements[index];
            loadLeaf(source, true);
            const copy = source.cloneNode(true);
            copy.classList.add('is-visible');
            copy.classList.toggle('book-left-page', indices.length > 1 && i === 0);
            copy.classList.toggle('book-right-page', indices.length > 1 && i === 1);
            copy.setAttribute('aria-hidden', 'true');
            copy.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
            // Never mount another player or fetch the video from an animated face.
            copy.querySelector('video')?.remove();
            const play = copy.querySelector('.memory-video-play');
            if (play) play.hidden = false;
            face.appendChild(copy);
        });
        return face;
    }

    function startBookFlip(plan, dragging) {
        lock(true);
        bookVideo?.pause();
        const layer = document.createElement('div');
        layer.className = 'book-turn';
        layer.inert = true;
        layer.setAttribute('aria-hidden', 'true');
        const sheet = document.createElement('div');
        sheet.className = 'book-flip-sheet ' + plan.side +
            (plan.direction > 0 ? ' flip-forward' : ' flip-backward');
        if (dragging) sheet.classList.add('is-dragging');
        bookSpread.style.height = bookSpread.offsetHeight + 'px';
        sheet.append(makeFlipFace(plan.front, 'front'), makeFlipFace(plan.back, 'back'));
        bookStage.classList.add(plan.direction > 0 ? 'turning-forward' : 'turning-back');
        layer.appendChild(sheet);
        bookSpread.appendChild(layer);
        draw(plan.underlay);
        return { sheet, plan, layer };
    }

    function finishFlip({ layer, plan }, commit) {
        if (commit) {
            bookSpreadIndex = plan.next;
            bookLastTurnDirection = plan.direction;
        }
        layer.remove();
        bookStage.classList.remove('turning-forward', 'turning-back');
        bookSpread.style.removeProperty('height');
        showBookSpread(commit);
        lock(false);
        if (commit) positionBook();
    }

    function turnBook(direction) {
        if (!bookOpened || bookIsTurning || modalIsOpen()) return;
        if (atBack()) {
            if (direction < 0) turnBackCover(false);
            return;
        }
        const plan = getBookFlipPlan(direction);
        if (!plan) {
            if (direction < 0) closeBook(direction);
            else turnBackCover(true);
            return;
        }
        if (reduced.matches) {
            bookSpreadIndex = plan.next;
            bookLastTurnDirection = direction;
            showBookSpread(true);
            positionBook();
            return;
        }
        const flip = startBookFlip(plan, false);
        waitForMotion(flip.sheet, 860, () => finishFlip(flip, true));
    }
    bookCover.addEventListener('click', openBook);
    bookPrev.addEventListener('click', () => turnBook(-1));
    bookNext.addEventListener('click', () => turnBook(1));
    bookClose.addEventListener('click', () => closeBook(bookLastTurnDirection));
    bookBackCover.addEventListener('click', () => closeBook(1));

    // Delay capture until horizontal intent is clear. A tap still opens a print,
    // a vertical stroke scrolls the document, and pinch zoom stays native.
    function pointerDown(event) {
        if (!event.isPrimary) {
            interrupt();
            return;
        }
        if (!bookOpened || bookIsTurning || atBack() || event.button !== 0 || event.shiftKey ||
            event.target.closest('video, .memory-video, input, a') || window.visualViewport?.scale > 1.01) return;
        if (event.pointerType === 'touch' && (event.clientX < 16 || event.clientX > innerWidth - 16)) return;
        gesture = {
            id: event.pointerId, startX: event.clientX, startY: event.clientY,
            viewport: document.documentElement.clientWidth,
            time: performance.now(), direction: 0, progress: 0
        };
    }

    function pointerMove(event) {
        if (!gesture || event.pointerId !== gesture.id) return;
        const dx = event.clientX - gesture.startX;
        const dy = event.clientY - gesture.startY;
        if (!gesture.direction) {
            if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
                gesture = null;
                return;
            }
            if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
            gesture.direction = dx < 0 ? 1 : -1;
            const selection = window.getSelection();
            if (selection && bookSpread.contains(selection.anchorNode)) selection.removeAllRanges();
            const plan = getBookFlipPlan(gesture.direction);
            if (bookSpread.hasPointerCapture?.(event.pointerId) === false) {
                try { bookSpread.setPointerCapture(event.pointerId); } catch { /* Already released. */ }
            }
            gesture.width = Math.max(100, bookSpread.clientWidth / (plan?.wide || bookIsMobile ? 1 : 2));
            if (plan && !reduced.matches) gesture.flip = startBookFlip(plan, true);
        }
        if (event.cancelable) event.preventDefault();
        gesture.progress = Math.max(0, Math.min(.98, -dx * gesture.direction / gesture.width));
        if (!gesture.flip) return;
        const { sheet } = gesture.flip;
        const angle = -gesture.direction * (gesture.progress * 166 + Math.sin(Math.PI * gesture.progress) * 9);
        sheet.style.transform = 'rotateY(' + angle.toFixed(2) + 'deg)';
        sheet.style.setProperty('--turn-shade', String(Math.sin(Math.PI * gesture.progress)));
    }

    function finishBookPointer(event, cancelled) {
        if (!gesture || event.pointerId !== gesture.id) return;
        const current = gesture;
        gesture = null;
        if (!current.direction) return;
        suppressClickUntil = performance.now() + 330;
        const distance = current.progress * current.width;
        const velocity = distance / Math.max(1, performance.now() - current.time);
        // A resize event can arrive after pointerup in WebKit. Discard samples
        // measured against the old width even if the event has not fired yet.
        const quick = distance >= Math.max(36, current.width * .14) && velocity >= .55;
        const commit = !cancelled && current.viewport === document.documentElement.clientWidth &&
            (current.progress >= .26 || quick);
        if (!current.flip) {
            if (commit) turnBook(current.direction);
            return;
        }
        const { sheet } = current.flip;
        const remaining = commit ? 1 - current.progress : current.progress;
        const duration = Math.round(265 + remaining * 340 - Math.min(1, velocity) * 70);
        sheet.classList.replace('is-dragging', 'is-settling');
        sheet.style.transition = 'transform ' + duration + 'ms cubic-bezier(.27,.2,.22,1)';
        // Commit the last pointer sample before setting the destination transform.
        void sheet.offsetWidth;
        sheet.style.transform = 'rotateY(' + (commit ? -180 * current.direction : 0) + 'deg)';
        waitForMotion(sheet, duration, () => finishFlip(current.flip, commit), true);
    }

    function interrupt() {
        const drag = gesture?.flip;
        gesture = null;
        if (drag) finishFlip(drag, false);
        completeMotion?.();
    }
    bookSpread.addEventListener('pointerdown', pointerDown);
    // Firefox can start dragging a selection left by the preceding page turn.
    bookSpread.addEventListener('dragstart', event => {
        if (gesture) event.preventDefault();
    });
    window.addEventListener('pointermove', pointerMove);
    window.addEventListener('pointerup', event => finishBookPointer(event, false));
    window.addEventListener('pointercancel', event => finishBookPointer(event, true));
    bookSpread.addEventListener('lostpointercapture', event => {
        if (event.target === bookSpread) finishBookPointer(event, true);
    });
    bookSpread.addEventListener('click', event => {
        if (bookIsTurning || (event.detail && performance.now() < suppressClickUntil)) {
            event.preventDefault();
            event.stopPropagation();
            return;
        }
        if (event.target.closest('button, video, .memory-video, a') || window.getSelection()?.toString()) return;
        const rect = bookSpread.getBoundingClientRect();
        if (event.clientX < rect.left + rect.width * .21) turnBook(-1);
        else if (event.clientX > rect.right - rect.width * .21) turnBook(1);
    }, true);

    document.addEventListener('keydown', event => {
        if (!bookOpened || modalIsOpen() || event.defaultPrevented || event.repeat ||
            event.metaKey || event.ctrlKey || event.altKey || gesture ||
            event.target.closest('input, video, audio, select, textarea, [contenteditable="true"]')) return;
        if (!['ArrowLeft','ArrowRight','Escape'].includes(event.key)) return;
        const rect = bookStage.getBoundingClientRect();
        if (rect.bottom < 96 || rect.top > innerHeight || (event.target !== document.body && !bookStage.contains(event.target))) return;
        event.preventDefault();
        if (event.key === 'Escape') closeBook(bookLastTurnDirection);
        else turnBook(event.key === 'ArrowLeft' ? -1 : 1);
    });

    let previousWidth = document.documentElement.clientWidth;
    window.addEventListener('resize', () => {
        const width = document.documentElement.clientWidth;
        const mobile = window.matchMedia('(max-width: 760px)').matches;
        if (width === previousWidth && mobile === bookIsMobile) return;
        previousWidth = width;
        interrupt();
        if (mobile === bookIsMobile) return;
        bookIsMobile = mobile;
        bookSpreadIndex = bookSpreadIndexForPage(bookLastReadPage);
        if (bookOpened && !atBack()) showBookSpread();
    });
    window.addEventListener('blur', interrupt);
    window.addEventListener('pagehide', interrupt);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            interrupt();
            bookVideo?.pause();
        }
    });
    reduced.addEventListener('change', interrupt);

    const bookGroupTitles = {
      beginning: 'Первые страницы',
      places: 'Дороги и прогулки',
      dates: 'Даты, которые помним',
      moments: 'Повседневные истории',
      ending: 'Новая глава'
    };
    function buildBookContents() {
      bookContentsList.replaceChildren();
      let activeGroup = '';
      const activeSpread = bookSpreadGroups()[bookSpreadIndex] || [];
      memories.forEach(function (item, index) {
        if (item.group !== activeGroup) {
          activeGroup = item.group;
          const heading = document.createElement('h3');
          heading.className = 'book-contents-group';
          heading.textContent = bookGroupTitles[activeGroup] || 'Воспоминания';
          bookContentsList.appendChild(heading);
        }
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'book-contents-item';
        const isCurrent = activeSpread.includes(index);
        if (isCurrent) {
          row.classList.add('is-current');
          row.setAttribute('aria-current', 'page');
        }
        row.setAttribute('aria-label', 'Перейти к странице ' + (index + 1) + ': ' + item.title);

        const number = document.createElement('span');
        number.className = 'book-contents-number';
        number.textContent = String(index + 1).padStart(2, '0');

        const preview = document.createElement('span');
        preview.className = 'book-contents-preview';
        preview.setAttribute('aria-hidden', 'true');
        const matchingPhotos = photoManifest.filter(function (photo) { return photo.date === item.date; });
        if (matchingPhotos.length) {
          preview.appendChild(thumbnail(matchingPhotos[0].file, '', '62px'));
          if (matchingPhotos.length > 1) {
            const count = document.createElement('small');
            count.className = 'book-contents-photo-count';
            count.textContent = String(matchingPhotos.length);
            preview.appendChild(count);
          }
        } else {
          preview.classList.add('is-empty');
          const mark = document.createElement('span');
          mark.textContent = '✧';
          preview.appendChild(mark);
        }

        const detail = document.createElement('span');
        detail.className = 'book-contents-detail';
        const title = document.createElement('strong');
        title.textContent = item.title;
        const meta = document.createElement('small');
        meta.textContent = item.date + (matchingPhotos.length
          ? ' · ' + matchingPhotos.length + ' фото'
          : ' · без фотографий');
        detail.append(title, meta);

        const arrow = document.createElement('span');
        arrow.className = 'book-contents-arrow';
        arrow.textContent = isCurrent ? '•' : '↗';
        row.append(number, preview, detail, arrow);

        row.addEventListener('click', () => {
          if (bookIsTurning) return;
          bookBackCover.classList.remove('is-visible');
          bookSpread.hidden = false;
          bookNext.disabled = false;
          bookSpreadIndex = bookSpreadIndexForPage(index);
          showBookSpread(true, index);
          bookHint.textContent = 'Открыта страница ' + String(index + 1).padStart(2, '0') + ' · ' + item.title;
          contents.close();
          positionBook();
        });
        bookContentsList.appendChild(row);
      });
    }
    bookContentsOpen.addEventListener('click', () => {
      if (bookIsTurning || !bookOpened) return;
      buildBookContents();
      contents.open(bookContentsOpen);
      const current = bookContentsList.querySelector('.is-current');
      const panel = bookContents.querySelector('.book-contents-panel');
      panel.scrollTop = current && bookSpreadIndex > 0 ? Math.max(0, current.offsetTop - panel.clientHeight / 3) : 0;
    });
}
