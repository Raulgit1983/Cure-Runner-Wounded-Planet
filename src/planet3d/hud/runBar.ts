import { planetText } from '../content/planetText';
import { make } from './dom';

/**
 * What is shown while a world is being run: its light, the notes in a row, a
 * pause button and, the first time, what to do. It decides nothing.
 */
export interface RunBar {
  setVisible(visible: boolean): void;
  setLight(share: number): void;
  setInARow(count: number): void;
  setHint(visible: boolean): void;
  dispose(): void;
}

/** Fewer in a row than this is not worth a number. */
const ROW_FROM = 5;

/** `above` goes between the bar and the action: the written staff. */
export const createRunBar = (layer: HTMLElement, pauseGame: () => void, above: HTMLElement): RunBar => {
  const bar = make('div', 'planet3d__bar');

  const light = make('div', 'planet3d__chip planet3d__light');
  // The meter alone says it; the count is there for whoever listens to it.
  const label = make('span', 'planet3d__label', planetText.light);
  label.setAttribute('aria-hidden', 'true');
  light.setAttribute('role', 'img');
  const meter = make('div', 'planet3d__meter');
  meter.setAttribute('aria-hidden', 'true');
  const fill = make('div', 'planet3d__meter-fill');
  meter.append(fill);
  light.append(label, meter);

  const row = make('div', 'planet3d__chip planet3d__row');
  row.dataset.shown = 'off';
  const rowValue = make('strong', 'planet3d__value', '0');
  row.append(make('span', 'planet3d__label', planetText.statInARow), rowValue);

  const pause = make('button', 'planet3d__pause');
  pause.type = 'button';
  pause.setAttribute('aria-label', planetText.pause);
  const bars = make('span', 'planet3d__bars');
  bars.setAttribute('aria-hidden', 'true');
  pause.append(bars);
  pause.addEventListener('click', () => pauseGame());
  bar.append(light, row, pause);

  const hint = make('p', 'planet3d__hint', planetText.hint);

  layer.append(bar, above, hint);
  let shown = -1;
  let shownRow = -1;

  /** A small nod on every change; restarting the animation needs a reflow. */
  const nod = (node: HTMLElement) => {
    node.getAnimations?.().forEach((animation) => animation.cancel());
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    node.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.07)' }, { transform: 'scale(1)' }], {
      duration: 240,
      easing: 'ease-out'
    });
  };

  return {
    setVisible(visible) {
      layer.dataset.bar = visible ? 'on' : 'off';
      pause.disabled = !visible;
    },
    setLight(share) {
      if (share === shown) return;
      shown = share;
      light.setAttribute('aria-label', `${planetText.light} ${Math.floor(share * 100)} %`);
      fill.style.clipPath = `inset(0 ${(100 * (1 - share)).toFixed(2)}% 0 0 round 5px)`;
    },
    setInARow(count) {
      if (count === shownRow) return;
      if (count > shownRow && count > 0) nod(row);
      shownRow = count;
      const visible = count >= ROW_FROM;
      row.dataset.shown = visible ? 'on' : 'off';
      // On a miss it leaves with the number it had.
      if (visible) rowValue.textContent = String(count);
    },
    setHint(visible) {
      layer.dataset.hint = visible ? 'on' : 'off';
    },
    dispose() {
      layer.replaceChildren();
      delete layer.dataset.bar;
      delete layer.dataset.hint;
    }
  };
};
