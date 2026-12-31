// Native modal dialogs keep the book inert behind the archive, and the archive
// inert behind a photograph. Return focus to the actual tap target even on iOS.
const stack = [];
let position;

export function modalIsOpen() {
  return stack.length > 0;
}

export function createDialog(element, closeButton, onClose) {
  let invoker;
  const isTop = () => stack.at(-1) === element;

  function open(trigger) {
    if (element.open) return;
    if (!stack.length) {
      position = { left: window.scrollX, top: window.scrollY, behavior: 'instant' };
      document.documentElement.classList.add('dialog-active');
    }
    invoker = trigger;
    stack.push(element);
    element.classList.add('open');
    element.removeAttribute('aria-hidden');
    element.showModal();
    closeButton.focus({ preventScroll: true });
  }

  function close() {
    if (!isTop()) return;
    stack.pop();
    element.close();
    element.classList.remove('open');
    element.setAttribute('aria-hidden', 'true');
    onClose?.();
    if (!stack.length) {
      document.documentElement.classList.remove('dialog-active');
      window.scrollTo(position);
    }
    if (invoker?.isConnected) invoker.focus({ preventScroll: true });
    invoker = null;
  }

  closeButton.addEventListener('click', close);
  element.addEventListener('cancel', event => {
    event.preventDefault();
    close();
  });
  element.addEventListener('click', event => {
    if (event.target === element) close();
  });
  element.addEventListener('keydown', event => {
    if (!isTop() || event.key !== 'Tab') return;
    const stops = Array.from(element.querySelectorAll('button:enabled,input:enabled,[tabindex="0"]'))
      .filter(node => node.getClientRects().length);
    const first = stops[0];
    const last = stops.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  return { open, close };
}
