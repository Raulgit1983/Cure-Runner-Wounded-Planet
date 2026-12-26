import { confirmExit } from '@/ui/confirmExit';
import { createTouchGuard, listenToFingers } from './touchGuard';

/** Kept free under the question, so its last button is never cut. */
const EDGE = 8;

/**
 * The question before the journey closes, opened from a button that lies under a
 * tapping thumb: "stay" comes exactly where that button was, and "leave" outside
 * it. "Leave" also wants a touch of its own, begun once the question could be read.
 */
export const askToLeave = (from: HTMLElement, leave: () => void) => {
  if (document.querySelector('.exit-confirmation')) return;
  confirmExit(undefined, leave);
  const question = document.querySelector<HTMLDialogElement>('.exit-confirmation');
  const [stay, go] = question?.querySelectorAll('button') ?? [];
  if (!question || !stay || !go) return;

  const settle = () => {
    question.style.translate = 'none';
    const down = from.getBoundingClientRect().top - stay.getBoundingClientRect().top;
    const room = window.innerHeight - EDGE - question.getBoundingClientRect().bottom;
    question.style.translate = `0 ${Math.max(0, Math.min(down, room))}px`;
  };
  settle();
  window.addEventListener('resize', settle);

  const guard = createTouchGuard();
  const deafen = listenToFingers(guard);
  guard.show(performance.now());
  question.addEventListener(
    'click',
    (event) => {
      if (!go.contains(event.target as Node) || guard.accepts(performance.now(), event.detail === 0)) return;
      event.stopPropagation();
      event.preventDefault();
    },
    true
  );
  question.addEventListener(
    'close',
    () => {
      window.removeEventListener('resize', settle);
      deafen();
    },
    { once: true }
  );
};
