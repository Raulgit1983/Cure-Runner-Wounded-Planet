import { BackSide, BoxGeometry, CatmullRomCurve3, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, Object3D, TubeGeometry, Vector3, type BufferGeometry } from 'three';
import { CHOMPER_RULES as R, type ChomperSnapshot } from '@/game/systems/boss/ChomperEncounter';
import { resolveChomperBitePoint } from '@/game/systems/boss/chomperBitePath';
import { PLANET_RADIUS } from '../../content/worldConfig';
import type { Kit } from '../../contracts';
import { aheadOf, heightOf } from './arenaSpace';

/**
 * Placeholder: Chomper as two unequal boxes on two necks, a ball for what they
 * throw and a line where it will pass. Every position comes from the rules.
 */
export interface ArenaFigure {
  readonly node: Group;
  update(snapshot: ChomperSnapshot, time: number, calm: boolean): void;
}

const COIL = new Vector3(3.7, 0.5, -1.1);
const GOLD_REST = new Vector3(2.75, 1.5, -0.2);

export const createArenaFigure = ({ disposer }: Kit): ArenaFigure => {
  const node = new Group();
  node.position.y = PLANET_RADIUS;
  const flat = (color: string) => disposer.add(new MeshBasicMaterial({ color }));
  const ink = disposer.add(new MeshBasicMaterial({ color: '#05070f', side: BackSide }));
  const solid = (geometry: BufferGeometry, color: string, parent: Object3D = node, swell = 1.07) => {
    disposer.add(geometry);
    const line = new Mesh(geometry, ink);
    line.scale.setScalar(swell);
    const body = new Group();
    body.add(new Mesh(geometry, flat(color)), line);
    parent.add(body);
    return body;
  };
  solid(new BoxGeometry(2.2, 1.1, 1.8), '#7c4f8f').position.copy(COIL);
  solid(new BoxGeometry(1.5, 0.8, 1.3), '#94609f').position.copy(COIL).add(new Vector3(0.1, 0.9, 0));

  const createHead = (size: number, color: string, mouth: string) => {
    const head = solid(new BoxGeometry(size, size * 0.8, size * 0.9), color);
    solid(new BoxGeometry(size * 0.3, size * 0.3, size * 0.6), mouth, head).position.set(-size * 0.45, -size * 0.12, 0);
    for (const side of [-1, 1]) {
      solid(new BoxGeometry(0.16, 0.2, 0.12), '#fff5ea', head).position.set(-size * 0.4, size * 0.24, side * size * 0.24);
    }
    return head;
  };
  const gold = createHead(1.0, '#d9a441', '#3a1d10');
  const red = createHead(1.45, '#c33b3b', '#ffe08a');

  // Necks: a few beads along a curve that is moved every step.
  const bead = new IcosahedronGeometry(0.3, 1);
  const createNeck = (count: number, color: string) => {
    const beads = Array.from({ length: count }, () => solid(bead, color));
    const curve = new CatmullRomCurve3([new Vector3(), new Vector3(), new Vector3()]);
    const spot = new Vector3();
    return (head: Vector3, bow: number) => {
      const [from, middle, to] = curve.points;
      from.copy(COIL).setY(1.3);
      to.copy(head);
      middle.lerpVectors(from, to, 0.5).add(spot.set(bow, 0.2, -0.3));
      beads.forEach((part, index) => part.position.copy(curve.getPoint((index + 0.5) / count, spot)));
    };
  };
  const goldNeck = createNeck(4, '#b07d3a');
  const redNeck = createNeck(9, '#8f3345');

  const shot = solid(new IcosahedronGeometry(R.projectileRadius * 0.0182 * 1.5, 0), '#a06cc0');
  const lane = new Mesh(
    disposer.add(new TubeGeometry(new CatmullRomCurve3([new Vector3(0, 0, 0), new Vector3(1, 0, 0)]), 2, 0.045, 6)),
    disposer.add(new MeshBasicMaterial({ color: '#d9b8ff', transparent: true, opacity: 0.8, depthWrite: false }))
  );
  lane.position.x = aheadOf(R.projectileEndX);
  node.add(lane);
  const wanted = new Vector3();

  return {
    node,
    update(s, time, calm) {
      const sway = calm ? 0 : Math.sin(time * 2);
      const warning = s.phase === 'warning';
      const acting = warning || s.phase === 'attack';
      wanted.copy(GOLD_REST);
      if (acting && s.attack === 'low-wave') wanted.set(2.9 - (warning ? 0 : 0.5), 0.55, 0);
      wanted.y += sway * 0.08;
      gold.position.lerp(wanted, 0.16);
      const bite = resolveChomperBitePoint(s.attack === 'bite-lunge' && s.phase === 'attack' ? s.phaseProgress : 0);
      wanted.set(aheadOf(bite.x), heightOf(bite.y), 0);
      if (acting && s.attack === 'high-burst') wanted.set(2.9, 3.0, 0);
      if (warning && s.attack === 'bite-lunge') wanted.x += Math.sin(s.phaseElapsed * 9) * 0.3;
      wanted.y -= sway * 0.12;
      // The bite is a rule: the head is exactly where it is dangerous.
      red.position.lerp(wanted, s.phase === 'attack' && s.attack === 'bite-lunge' ? 1 : 0.12);
      // Who attacks is told before how: that head grows a little.
      const grow = (on: boolean) => (on ? 1.16 : 1);
      gold.scale.setScalar(grow(acting && s.attack === 'low-wave'));
      red.scale.setScalar(grow(acting && s.attack !== 'low-wave'));
      goldNeck(gold.position, 0.4);
      redNeck(red.position, 1.1);

      shot.visible = s.projectile !== null && s.attack !== 'bite-lunge';
      if (s.projectile) shot.position.set(aheadOf(s.projectile.x), heightOf(s.projectile.y), 0);
      shot.rotation.set(time * 5, 0, time * 7);
      lane.visible = warning;
      lane.position.y = s.attack === 'high-burst' ? heightOf(R.highY) : 0.08;
      lane.scale.x = Math.max(0.01, aheadOf(R.projectileStartX) - lane.position.x) * Math.min(1, s.phaseProgress * 1.4);
      lane.rotation.y = 0;
    }
  };
};
