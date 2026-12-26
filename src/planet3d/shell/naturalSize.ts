/** How long a browser gets to make the page small again. */
const TAKES_MS = 400;

let restore = 0;

/**
 * Words can be made larger with two fingers; a world cannot be played like
 * that, with the hero or the pause button out of sight. Asked for a page that
 * goes no further than its own size, the browser returns to it, and then two
 * fingers may enlarge the words again.
 */
export const naturalSize = () => {
  const { visualViewport } = window;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!meta || restore || !visualViewport || visualViewport.scale <= 1.01) return;
  const { content } = meta;
  // Not quite 1: what the page already asks for would change nothing.
  meta.content = 'width=device-width, initial-scale=1.0001, maximum-scale=1.0001, viewport-fit=cover';
  restore = window.setTimeout(() => {
    restore = 0;
    meta.content = content;
  }, TAKES_MS);
};
