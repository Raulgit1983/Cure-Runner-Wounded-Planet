import { planetText } from '../content/planetText';

/**
 * The words and numbers over the picture. Plain DOM in the same look as the 2D
 * game's HUD. It is told what to show and reports taps; it decides nothing.
 */
export interface PlanetHud {
  setVisible(visible: boolean): void;
  /** `lit` may be a fraction: some notes are half a light. */
  setLight(lit: number, total: number): void;
  setInARow(count: number): void;
  setHint(visible: boolean): void;
  setPaused(paused: boolean): void;
  showFinaleLine(): void;
  showEnd(stats: { notes: number; inARow: number }): void;
  hideEnd(): void;
  dispose(): void;
}

export interface HudActions {
  pause(): void;
  resume(): void;
  again(): void;
  leave(): void;
}

/** Fewer in a row than this is not worth a number. */
const ROW_FROM = 5;

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string) => {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const button = (label: string, action: () => void, secondary = false) => {
  const node = make('button', `editorial-button${secondary ? ' editorial-button--secondary' : ''}`, label);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
};

export const createPlanetHud = (layer: HTMLElement, actions: HudActions): PlanetHud => {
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
  pause.addEventListener('click', () => actions.pause());
  bar.append(light, row, pause);

  const hint = make('p', 'planet3d__hint', planetText.hint);

  const panel = make('div', 'planet3d__panel');
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', planetText.pause);
  const resume = button(planetText.resume, () => actions.resume());
  panel.append(resume, button(planetText.leave, () => actions.leave(), true));
  const veil = make('div', 'planet3d__veil');
  veil.append(panel);

  const end = make('div', 'planet3d__end');
  const line = make('p', 'planet3d__line', planetText.finale);
  line.setAttribute('role', 'status');
  const stats = make('dl', 'planet3d__stats');
  const stat = (label: string) => {
    const box = make('div', 'planet3d__stat');
    const value = make('dd', 'planet3d__stat-value', '0');
    box.append(make('dt', 'planet3d__label', label), value);
    stats.append(box);
    return { box, value };
  };
  const notesStat = stat(planetText.statNotes);
  const inARowStat = stat(planetText.statInARow);
  const again = button(planetText.again, () => actions.again());
  const buttons = make('div', 'planet3d__end-actions');
  buttons.append(again, button(planetText.back, () => actions.leave(), true));
  const card = make('div', 'planet3d__card');
  card.append(stats, buttons);
  end.append(line, card);

  layer.append(bar, hint, veil, end);
  veil.hidden = true;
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
    setLight(lit, total) {
      if (lit === shown) return;
      shown = lit;
      light.setAttribute('aria-label', `${planetText.light} ${Math.floor(lit)}/${total}`);
      fill.style.clipPath = `inset(0 ${(100 * (1 - lit / total)).toFixed(2)}% 0 0 round 5px)`;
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
    setPaused(paused) {
      veil.hidden = !paused;
      if (paused) resume.focus({ preventScroll: true });
    },
    showFinaleLine() {
      layer.dataset.end = 'line';
    },
    showEnd({ notes, inARow }) {
      notesStat.value.textContent = String(notes);
      inARowStat.value.textContent = String(inARow);
      // The same number twice says nothing.
      inARowStat.box.hidden = inARow === notes;
      layer.dataset.end = 'card';
      again.focus({ preventScroll: true });
    },
    hideEnd() {
      layer.dataset.end = 'off';
    },
    dispose() {
      layer.replaceChildren();
    }
  };
};
