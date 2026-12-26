import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  Points,
  Vector3
} from 'three';
import type { CourseNote, CourseView, Kit, NoteField, SymbolId } from '../contracts';
import { PLANET_RADIUS } from '../content/worldConfig';
import { clamp01, smoothstep } from '../core/random';
import { soundingOf, STEP_HEIGHT, symbols } from '../game/notation';
import { bandOf, BEAM, DOT, dotRaise, engrave, staffStep, STEM, stemsDown, type Engraving } from './engrave';
import { createNoteMaterials } from './noteMaterials';
import { partGeometry, type PartId } from './shapes';

/**
 * The music, written on the path as it is written on paper. Heads stand on
 * their beats, so the distance between two of them is the time between them,
 * and as high as they sound. A head that is caught gives light for exactly as
 * long as it is heard; then the symbol sinks into the ground it lit.
 */
const CAPACITY: Record<PartId, number> = { headFull: 64, headOpen: 16, headWhole: 8, bar: 120, flag: 16, rest: 8 };
const HALOS = 96;
/** Of these the lines above the path take up to `LINES.most * 20`. */
const THREADS = 160;
const BANDS = 64;

/** World size of a head. Semicorcheas stand closer, so theirs are a little smaller. */
const HEAD = 0.46;
const SMALL_HEAD = 0.41;
/** Beats ahead at which a symbol starts to grow, behind the horizon. */
const APPEARS = 9;
const GROWN = 6.5;
/** Beats a missed symbol stays behind the hero. */
const LEAVES = 2.6;
/** Beats a caught one takes to sink once its value has been heard. */
const SINKS = 0.3;
/** Shorter than in print: touching the head that follows it would read as a beam. */
const FLAG_SIZE = { wide: 0.7, high: 0.62 };
/** Around the planet no head follows it: there it is as in print. */
const FULL_FLAG = { wide: 1, high: 1 };
/** Single symbols lean this far towards the camera. Groups lie in the track. */
const YAW = 0.42;
/**
 * In a group only the heads turn towards the camera, each about its own beat, so
 * they stay slanted ovals. Four in a beat have less room: they turn less, and
 * are a little flatter, or from the side they look like balls.
 */
const GROUP_HEADS = { few: { yaw: YAW, high: 1, deep: 1 }, quick: { yaw: 0.16, high: 0.84, deep: 0.7 } };
/** The stem of an open head starts higher, on the ring: its corner would show in the hole. */
const OPEN_FOOT = 0.1;
/** A beam ends a hair outside its stems, so their sides never flicker into each other. */
const BEAM_OVER = 0.025;
/**
 * A rest has no pitch: it always hangs at the same height, clear of the thorns
 * that often stand under it.
 */
const REST_HEIGHT = 2.1;
const REST_HALO = 1.9;
const REST_SIZE = 0.9;
/** Its own pale colour, see `noteMaterials.ts`. */
const REST_TONE = 2;
/**
 * The lines of the staff over the path. The ground curves away and takes the
 * climb out of a rising tune; beside a line that curves with it, higher is
 * higher again. They are the same lines as on the paper, so what lies on the
 * second line there lies on the second line here. In beats ahead of the hero.
 */
const LINES = { piece: 1 / 3, from: 0.5, near: 1.3, far: 4.6, to: 6.6, most: 4, lowest: 0.6, highest: 2.5, seen: 0.62 };
/** What he has caught, and a rest he runs through, steps this far away from the lens. */
const ASIDE = { by: 0.9, beats: 0.28 };
/** Light left in a head once it has been heard. */
const WARM = 0.2;
/** Of a held note on the ground: half its width, its height, and one piece of it. */
const BAND = { half: 0.24, high: 0.05, piece: 0.5 };
/** Mark on the ground under every other head: this is its place in the bar. */
const FOOT = 0.085;
/** Where the opening and the finale are seen from; opposite the moon. */
const TOWARDS_VIEWER = new Vector3(-0.9, 0, 0.44);

/** One symbol as it stands on the path. Worked out once, when it first appears. */
interface Standing {
  symbol: SymbolId;
  /** World size of its heads. */
  unit: number;
  /** Beat of the frame it is drawn in: its head, or the middle of its group. */
  middle: number;
  xs: number[];
  ys: number[];
  engraving: Engraving;
  dot: number;
  /** How long its light lies on the ground, in beats; 0 for the short ones. */
  held: number;
  /** Beat at which each head was seen caught, and from when to when it is heard; Infinity until then. */
  touched: number[];
  from: number[];
  until: number[];
}

const standing = (notes: readonly CourseNote[], first: number, count: number, course: CourseView): Standing => {
  const lead = notes[first];
  const { symbol } = lead;
  const unit = symbols[symbol].beams.length > 1 ? SMALL_HEAD : HEAD;
  const middle = (lead.beat + notes[first + count - 1].beat) / 2;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const { beat, height } = notes[first + i];
    const turn = (beat - middle) * course.beatAngle;
    // Alone it turns about its own head; a group is measured from the ground.
    xs.push(count === 1 ? 0 : (Math.sin(turn) * (PLANET_RADIUS + height)) / unit);
    ys.push(count === 1 ? 0 : (Math.cos(turn) * (PLANET_RADIUS + height) - PLANET_RADIUS) / unit);
  }
  // Up or down as on the paper above: the same note is written the same way in both.
  const down = stemsDown(xs.map((_, i) => staffStep(notes[first + i].midi)));
  const band = bandOf(lead);
  return {
    symbol,
    unit,
    middle,
    xs,
    ys,
    engraving: engrave(symbol, xs, ys, down),
    dot: dotRaise(staffStep(lead.midi)),
    held: band ? band.to - band.from : 0,
    touched: xs.map(() => Infinity),
    from: xs.map(() => Infinity),
    until: xs.map(() => Infinity)
  };
};

/** The loose notes around the whole planet, in the opening and in the finale. */
const loose = (symbol: SymbolId, xs: number[], ys: number[]) => ({ symbol, xs, ys, engraving: engrave(symbol, xs, ys) });
const LOOSE = [loose('ee', [-1.1, 1], [-1.1, -0.75]), loose('e', [0], [-1]), loose('q', [0], [-1])];

export interface NoteFieldOptions {
  /**
   * The hero runs along the course: lines above the path show how high is high,
   * and what he has caught passes behind him, so that nothing covers his face.
   * Without it a caught note stays before whoever stands on it.
   */
  running?: boolean;
}

export const createNoteField = (kit: Kit, { running = false }: NoteFieldOptions = {}): NoteField => {
  const { disposer } = kit;
  const materials = createNoteMaterials(kit);
  if (running) materials.nearer.value = 0;
  const node = new Group();
  const changing = (count: number, size: number) =>
    new InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(DynamicDrawUsage);

  const createPart = (id: PartId) => {
    const capacity = CAPACITY[id];
    const geometry = disposer.add(partGeometry[id]());
    const tone = changing(capacity, 2);
    geometry.setAttribute('aTone', tone);
    const body = new InstancedMesh(geometry, materials.gold, capacity);
    const line = new InstancedMesh(geometry, materials.ink, capacity);
    line.instanceMatrix = body.instanceMatrix;
    body.instanceMatrix.setUsage(DynamicDrawUsage);
    for (const mesh of [body, line]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      disposer.add(mesh);
      node.add(mesh);
    }
    return { body, line, tone, capacity, count: 0 };
  };
  const parts = {
    headFull: createPart('headFull'),
    headOpen: createPart('headOpen'),
    headWhole: createPart('headWhole'),
    bar: createPart('bar'),
    flag: createPart('flag'),
    rest: createPart('rest')
  };
  const everyPart = Object.values(parts);

  // One soft halo per head, so gold still reads on the pale moon.
  const haloGeometry = disposer.add(new BufferGeometry());
  const haloPosition = new BufferAttribute(new Float32Array(HALOS * 3), 3).setUsage(DynamicDrawUsage);
  const haloLook = new BufferAttribute(new Float32Array(HALOS * 4), 4).setUsage(DynamicDrawUsage);
  haloGeometry.setAttribute('position', haloPosition);
  haloGeometry.setAttribute('aLook', haloLook);
  const halos = new Points(haloGeometry, materials.halo);
  halos.frustumCulled = false;
  halos.renderOrder = 6;
  halos.onBeforeRender = (renderer, _scene, camera) => {
    const target = renderer.getRenderTarget();
    const height = target ? target.height : renderer.domElement.height;
    materials.pointScale.value = height * camera.projectionMatrix.elements[5] * 0.5;
  };

  const threadGeometry = disposer.add(new InstancedBufferGeometry());
  threadGeometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3));
  threadGeometry.setIndex([0, 1, 2, 1, 3, 2]);
  const threadFoot = changing(THREADS, 4);
  const threadHead = changing(THREADS, 4);
  threadGeometry.setAttribute('aFoot', threadFoot);
  threadGeometry.setAttribute('aHead', threadHead);
  const threads = new Mesh(threadGeometry, materials.thread);
  threads.frustumCulled = false;
  threads.renderOrder = 4;

  // A low strip with slanted sides: seen from far along the ground it still shows.
  const bandGeometry = disposer.add(new BufferGeometry());
  const section = [[-0.5, 0], [-0.44, 1], [0.44, 1], [0.5, 0]];
  bandGeometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array(section.flatMap(([z, y]) => [-0.5, y, z, 0.5, y, z])), 3)
  );
  bandGeometry.setIndex([0, 1, 2].flatMap((k) => [k * 2, k * 2 + 2, k * 2 + 1, k * 2 + 1, k * 2 + 2, k * 2 + 3]));
  const bandSpan = changing(BANDS, 4);
  const bandState = changing(BANDS, 4);
  bandGeometry.setAttribute('aSpan', bandSpan);
  bandGeometry.setAttribute('aState', bandState);
  const bands = new InstancedMesh(bandGeometry, materials.band, BANDS);
  bands.instanceMatrix.setUsage(DynamicDrawUsage);
  bands.frustumCulled = false;
  bands.renderOrder = 3;
  disposer.add(bands);
  node.add(halos, threads, bands);

  const matrix = new Matrix4();
  const right = new Vector3();
  const up = new Vector3();
  const out = new Vector3();
  const origin = new Vector3();
  /** Width and depth of the next parts: the frame's own, or turned within it. */
  const wideAxis = new Vector3();
  const deepAxis = new Vector3();
  const spot = new Vector3();
  const known = new WeakMap<CourseNote, Standing>();
  let unit = HEAD;
  let spiral = 0;
  let spiralCount = 34;
  let haloCount = 0;
  let threadCount = 0;
  let bandCount = 0;
  /** Of the course drawn last: a mode runs only one at a time. */
  let beatAngle = (Math.PI * 2) / 30;

  /** The frame the next parts are drawn in: standing on the track. */
  const stand = (angle: number, height: number, yaw: number) => {
    const s = Math.sin(angle);
    const c = Math.cos(angle);
    up.set(s, c, 0);
    right.set(c * Math.cos(yaw), -s * Math.cos(yaw), Math.sin(yaw));
    out.set(-c * Math.sin(yaw), s * Math.sin(yaw), Math.cos(yaw));
    origin.copy(up).multiplyScalar(PLANET_RADIUS + height);
    turnParts(0);
  };
  const turnParts = (yaw: number) => {
    wideAxis.copy(right).multiplyScalar(Math.cos(yaw)).addScaledVector(out, Math.sin(yaw));
    deepAxis.copy(out).multiplyScalar(Math.cos(yaw)).addScaledVector(right, -Math.sin(yaw));
  };
  /** One part at (x, y) of the frame, stretched and slanted. In head widths. */
  const put = (id: PartId, x: number, y: number, width: number, height: number, lit: number, grey: number, slant = 0, thick = 1) => {
    const part = parts[id];
    if (part.count >= part.capacity || width <= 0.002) return;
    const e = matrix.elements;
    const wide = width * unit;
    const high = height * unit;
    const deep = thick * unit;
    e[0] = wideAxis.x * wide + up.x * slant * unit;
    e[1] = wideAxis.y * wide + up.y * slant * unit;
    e[2] = wideAxis.z * wide + up.z * slant * unit;
    e[4] = up.x * high;
    e[5] = up.y * high;
    e[6] = up.z * high;
    e[8] = deepAxis.x * deep;
    e[9] = deepAxis.y * deep;
    e[10] = deepAxis.z * deep;
    e[12] = origin.x + (right.x * x + up.x * y) * unit;
    e[13] = origin.y + (right.y * x + up.y * y) * unit;
    e[14] = origin.z + (right.z * x + up.z * y) * unit;
    part.body.setMatrixAt(part.count, matrix);
    part.tone.setXY(part.count, lit, grey);
    part.count += 1;
  };
  /** Stem of head `index`. Its end hides inside the beam. */
  const putStem = (engraving: Engraving, index: number, size: number, lit: number, grey: number, open: boolean) => {
    const stem = engraving.stems[index];
    const foot = open ? OPEN_FOOT : 0;
    const end = engraving.beams.length ? 0.12 : 0;
    const low = engraving.down ? stem.to + end : stem.from + foot;
    const high = engraving.down ? stem.from - foot : stem.to - end;
    put('bar', stem.x * size, low * size, STEM.width * size, (high - low) * size, lit, grey, 0, 0.5 * size);
  };
  /** Beams of a group, or a lone flag. */
  const putJoints = (symbol: SymbolId, engraving: Engraving, size: number, lit: number, grey: number, flag = FLAG_SIZE) => {
    const { stems, beams, down } = engraving;
    for (let i = 0; i < beams.length; i += 1) {
      const beam = beams[i];
      // A beam grows from its outer edge towards the heads.
      const low = down ? beam.y0 : beam.y0 - BEAM.thick;
      put('bar', (beam.x0 - BEAM_OVER) * size, low * size, (beam.x1 - beam.x0 + BEAM_OVER * 2) * size, BEAM.thick * size, lit, grey, (beam.y1 - beam.y0) * size, size);
    }
    if (symbols[symbol].flags) {
      // Under a hanging stem the flag is the same one, turned over: height and depth together.
      const way = down ? -1 : 1;
      put('flag', (stems[0].x + STEM.width) * size, stems[0].to * size, flag.wide * size, flag.high * size * way, lit, grey, 0, 0.6 * size * way);
    }
  };
  /** `kind`: 1 for a full head, 0 for an open one, 2 for a rest. */
  const halo = (at: Vector3, size: number, power: number, sounding: number, kind = 1) => {
    if (haloCount >= HALOS || size * (power + sounding) <= 0.02) return;
    haloPosition.setXYZ(haloCount, at.x, at.y, at.z);
    haloLook.setXYZW(haloCount, size, power, sounding, kind);
    haloCount += 1;
  };
  const locate = (angle: number, height: number) => {
    const radius = PLANET_RADIUS + height;
    return spot.set(Math.sin(angle) * radius, Math.cos(angle) * radius, 0);
  };

  /** A piece of a band, or the whole mark under a short note. Lengths in beats. */
  const putBand = (beat: number, from: number, to: number, whole: number, half: number, lift: number, travel: number) => {
    if (bandCount >= BANDS) return false;
    stand((beat + (from + to) / 2) * beatAngle - travel, lift + 0.03, 0);
    const wide = (to - from) * beatAngle * (PLANET_RADIUS + lift) * 1.004;
    const e = matrix.elements;
    e[0] = right.x * wide; e[1] = right.y * wide; e[2] = 0;
    e[4] = up.x * BAND.high; e[5] = up.y * BAND.high; e[6] = 0;
    e[8] = 0; e[9] = 0; e[10] = half * 2;
    e[12] = origin.x; e[13] = origin.y; e[14] = origin.z;
    bands.setMatrixAt(bandCount, matrix);
    const arc = beatAngle * PLANET_RADIUS;
    bandSpan.setXYZW(bandCount, from * arc, to * arc, whole * arc, half);
    return true;
  };
  /** What the feet meet under a note: a ledge, if it is still standing, or the ground. */
  const floorUnder = (beat: number, course: CourseView) => {
    const { ledges } = course;
    for (let i = 0; i < ledges.length; i += 1) {
      const ledge = ledges[i];
      if (ledge.state !== 'folded' && beat >= ledge.from && beat <= ledge.to) return ledge.height;
    }
    return 0;
  };

  const drawMark = (first: number, count: number, course: CourseView, travel: number, calm: boolean) => {
    const { notes } = course;
    const lead = notes[first];
    const here = travel / beatAngle;
    const spec = symbols[lead.symbol];
    // Far behind him the course forgets a group head by head: it is out of sight.
    if (count !== spec.heads.length) return;
    const start = lead.beat - spec.heads[lead.head].at;
    const ahead = start - here;
    const over = here - (start + spec.beats);
    if (ahead > APPEARS || over > LEAVES) return;

    let mark = known.get(lead);
    // Chomper offers one note after another in the same object: a new one starts clean.
    if (!mark || mark.symbol !== lead.symbol || (lead.state === 'waiting' && mark.touched[0] !== Infinity)) {
      known.set(lead, (mark = standing(notes, first, count, course)));
    }
    let caught = false;
    let firstTouch = Infinity;
    for (let i = 0; i < count; i += 1) {
      const note = notes[first + i];
      if (note.state !== 'collected') continue;
      caught = true;
      if (mark.touched[i] === Infinity) {
        const sound = soundingOf(note, here);
        mark.touched[i] = here;
        mark.from[i] = sound.beat;
        mark.until[i] = sound.beat + sound.beats;
      }
      firstTouch = Math.min(firstTouch, mark.touched[i]);
    }
    const sink = caught ? clamp01(over / SINKS) : 0;
    const size = smoothstep(APPEARS, GROWN, ahead) * (caught ? 1 - sink * sink : smoothstep(LEAVES, 0.6, over));
    if (size <= 0.01) return;
    unit = mark.unit;
    /** Behind him, whole and still lit: his face is his own. */
    const aside = running ? ASIDE.by * smoothstep(0, ASIDE.beats, here - firstTouch) : 0;

    // The ground under each head, its thread and its light.
    const { held } = mark;
    const feet = threadFoot.array;
    const heads = threadHead.array;
    for (let i = 0; i < count; i += 1) {
      const note = notes[first + i];
      const missed = note.state === 'missed';
      const touched = mark.touched[i];
      const sounding = soundingNow(mark.from[i], mark.until[i], here);
      const angle = note.beat * beatAngle - travel;
      const floor = floorUnder(note.beat, course);
      // Once caught it is only a trace: it would cross the hero's face.
      const seen = size * (missed ? 0.3 : 1 - 0.75 * smoothstep(0, 0.2, here - touched));
      const s = Math.sin(angle);
      const c = Math.cos(angle);
      const radius = PLANET_RADIUS + note.height * (1 - sink);
      if (threadCount < THREADS) {
        const at = threadCount * 4;
        feet[at] = s * (PLANET_RADIUS + floor);
        feet[at + 1] = c * (PLANET_RADIUS + floor);
        feet[at + 2] = -aside;
        feet[at + 3] = note.height;
        heads[at] = s * (radius - 0.32 * unit);
        heads[at + 1] = c * (radius - 0.32 * unit);
        heads[at + 2] = -aside;
        heads[at + 3] = seen;
        threadCount += 1;
      }
      if (!held && putBand(note.beat - FOOT, 0, FOOT * 2, FOOT * 2, FOOT * beatAngle * PLANET_RADIUS, floor, travel)) {
        const got = touched <= here ? 1 : 0;
        bandState.setXYZW(bandCount, got * (here >= note.beat ? 9 : 0), got, missed ? 1 : 0, size);
        bandCount += 1;
      }
      spot.set(s * radius, c * radius, -aside);
      // Right after something to jump a note keeps its glow to itself until he is near.
      const quiet = note.quiet ? smoothstep(2.4, 1.2, note.beat - here) : 1;
      const waiting = note.state === 'waiting' ? quiet * (count > 1 ? 0.6 : 1) : 0;
      halo(spot, (0.95 + 0.75 * sounding) * size, waiting, sounding * size * (calm ? 0.7 : 1), spec.head === 'full' ? 1 : 0);
    }
    if (held) drawBand(lead, held, mark.touched[0], here, course, travel);

    const { xs, ys, engraving } = mark;
    if (count === 1) stand(mark.middle * beatAngle - travel, lead.height * (1 - sink), YAW);
    else stand(mark.middle * beatAngle - travel, 0, 0);
    origin.z -= aside;
    let joint = 0;
    let allMissed = 1;
    const head = spec.head === 'whole' ? 'headWhole' : spec.head === 'open' ? 'headOpen' : 'headFull';
    const shape = count === 1 ? null : spec.beams.length > 1 ? GROUP_HEADS.quick : GROUP_HEADS.few;
    if (shape) turnParts(shape.yaw);
    for (let i = 0; i < count; i += 1) {
      const note = notes[first + i];
      const sounding = soundingNow(mark.from[i], mark.until[i], here);
      const grey = note.state === 'missed' ? 1 : 0;
      if (!grey) allMissed = 0;
      // While it is heard it is nearly white; then gold again, only warmer.
      const lit = Math.max(sounding, note.state === 'collected' ? WARM : 0);
      joint = Math.max(joint, lit * 0.85);
      const swell = size * (calm ? 1 : 1 + 0.18 * strikeOf(mark.from[i], here));
      const deep = spec.head === 'full' ? swell : swell * 0.7;
      put(head, xs[i] * size, ys[i] * size, swell, swell * (shape ? shape.high : 1), lit, grey, 0, deep * (shape ? shape.deep : 1));
      if (spec.dotted) {
        const dot = (DOT.radius * 2 + 0.06) * size;
        put('headFull', (xs[i] + DOT.x) * size, (ys[i] + mark.dot) * size, dot * 0.95, dot * 1.36, lit, grey, 0, dot * 1.6);
      }
    }
    if (shape) {
      // The stems leave the turned sides of the heads, all in one plane.
      const reach = (STEM.outer - STEM.width / 2) * unit * size * (engraving.down ? -1 : 1);
      origin.addScaledVector(out, reach * Math.sin(shape.yaw)).addScaledVector(right, reach * (Math.cos(shape.yaw) - 1));
      turnParts(0);
    }
    for (let i = 0; i < engraving.stems.length; i += 1) {
      const note = notes[first + i];
      const lit = Math.max(soundingNow(mark.from[i], mark.until[i], here), note.state === 'collected' ? WARM : 0);
      putStem(engraving, i, size, lit * 0.85, note.state === 'missed' && !caught ? 1 : 0, spec.head === 'open');
    }
    putJoints(mark.symbol, engraving, size, joint, allMissed);
  };

  const drawBand = (note: CourseNote, whole: number, touched: number, here: number, course: CourseView, travel: number) => {
    const end = note.beat + whole;
    const seen = smoothstep(APPEARS, GROWN, note.beat - here) * smoothstep(note.state === 'collected' ? SINKS : LEAVES, 0, here - end);
    const caught = touched <= here ? 1 : 0;
    const filled = Math.max(0, Math.min(whole, here - note.beat)) * beatAngle * PLANET_RADIUS;
    const floor = floorUnder(note.beat, course);
    for (let from = 0; from < whole - 0.01; from += BAND.piece) {
      if (!putBand(note.beat, from, Math.min(whole, from + BAND.piece), whole, BAND.half, floor, travel)) return;
      bandState.setXYZW(bandCount, filled, caught, note.state === 'missed' ? 1 : 0, seen);
      bandCount += 1;
    }
  };

  /** Heights of the lines of the staff that fall where he runs and jumps. */
  let lineHeights: number[] = [];
  let linesOf: number | null = null;
  const findLines = (note: CourseNote) => {
    // One note says where the five are: half a space on paper is one step of the scale.
    if (linesOf === note.midi * 100 + note.step) return;
    linesOf = note.midi * 100 + note.step;
    lineHeights = [0, 2, 4, 6, 8]
      .map((line) => note.height + (line - staffStep(note.midi)) * STEP_HEIGHT)
      .filter((height) => height > LINES.lowest && height < LINES.highest)
      .slice(0, LINES.most);
  };
  /** The staff over the path, cut into straight pieces that follow the ground. */
  const drawLines = (course: CourseView, here: number, travel: number) => {
    const { piece, seen } = LINES;
    const feet = threadFoot.array;
    const heads = threadHead.array;
    let beat = Math.ceil((here + LINES.from) / piece) * piece - piece;
    let s0 = 0;
    let c0 = 0;
    let near = -1;
    for (; beat < here + LINES.to + piece; beat += piece) {
      const angle = beat * beatAngle - travel;
      const s1 = Math.sin(angle);
      const c1 = Math.cos(angle);
      const ahead = beat - here;
      const come = clamp01((ahead - LINES.from) / (LINES.near - LINES.from));
      const go = clamp01((LINES.to - ahead) / (LINES.to - LINES.far));
      const song = clamp01(beat - course.start + 1) * clamp01(course.end - 3 - beat);
      const far = seen * come * go * song;
      for (let i = 0; i < lineHeights.length && near >= 0 && near + far > 0.01 && threadCount < THREADS; i += 1) {
        const radius = PLANET_RADIUS + lineHeights[i];
        const at = threadCount * 4;
        feet[at] = s0 * radius;
        feet[at + 1] = c0 * radius;
        feet[at + 2] = 0;
        feet[at + 3] = near;
        heads[at] = s1 * radius;
        heads[at + 1] = c1 * radius;
        heads[at + 2] = 0;
        // A negative strength tells the shader that this one is a line.
        heads[at + 3] = -Math.max(0.001, far);
        threadCount += 1;
      }
      s0 = s1;
      c0 = c1;
      near = far;
    }
  };

  /** Around the whole planet, seen from far away. */
  const drawSpiral = (time: number, camera: Parameters<NoteField['update']>[4], calm: boolean) => {
    unit = HEAD;
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    out.setFromMatrixColumn(camera.matrixWorld, 2);
    for (let i = 0; i < spiralCount; i += 1) {
      const climb = (i / spiralCount + time * (calm ? 0.012 : 0.03)) % 1;
      const theta = climb * Math.PI * 5 + (i % 2) * Math.PI + time * (calm ? 0.05 : 0.16);
      const radius = 12.6 + Math.sin(climb * Math.PI) * 2.2;
      origin.set(Math.cos(theta) * radius, -13 + climb * 32, Math.sin(theta) * radius);
      // None of them passes in front of the hero.
      const near = smoothstep(0.05, 0.4, origin.dot(TOWARDS_VIEWER) / radius);
      const level = smoothstep(7, 9, origin.y) * smoothstep(19, 17, origin.y);
      const size = 1.9 * spiral * Math.sin(climb * Math.PI) ** 0.6 * (1 - near * level);
      if (size <= 0.02) continue;
      halo(origin, 0.95 * size, 1, 0);
      const { symbol, xs, ys, engraving } = LOOSE[i % LOOSE.length];
      for (let k = 0; k < xs.length; k += 1) {
        put('headFull', xs[k] * size, ys[k] * size, size, size, 0, 0, 0, size);
        putStem(engraving, k, size, 0, 0, false);
      }
      putJoints(symbol, engraving, size, 0, 0, FULL_FLAG);
    }
  };

  return {
    node,
    get spiral() {
      return spiral;
    },
    set spiral(value) {
      spiral = value;
    },
    get spiralCount() {
      return spiralCount;
    },
    set spiralCount(value) {
      spiralCount = value;
    },
    locate(note, travel, at) {
      return at.copy(locate(note.beat * beatAngle - travel, note.height));
    },
    update(course, travel, time, _pulse, camera, calm) {
      beatAngle = course.beatAngle;
      materials.beatArc.value = beatAngle * PLANET_RADIUS;
      haloCount = 0;
      threadCount = 0;
      bandCount = 0;
      for (const part of everyPart) part.count = 0;

      const { notes } = course;
      for (let first = 0; first < notes.length; ) {
        let count = 1;
        while (
          first + count < notes.length &&
          notes[first + count].mark === notes[first].mark &&
          notes[first + count].phrase === notes[first].phrase
        ) count += 1;
        drawMark(first, count, course, travel, calm);
        first += count;
      }
      const here = travel / beatAngle;
      unit = HEAD;
      for (const rest of course.rests) {
        const ahead = rest.beat - here;
        // Silence is part of the bar: he runs through it and it is over with its beat.
        const size = REST_SIZE * smoothstep(APPEARS, GROWN, ahead) * smoothstep(-1.2, -0.8, ahead);
        if (size <= 0.01) continue;
        stand(rest.beat * beatAngle - travel, REST_HEIGHT, YAW);
        if (running) origin.z -= ASIDE.by * smoothstep(ASIDE.beats * 2, 0, ahead);
        put('rest', 0, 0, size, size, 0, REST_TONE, 0, 0.7 * size);
        halo(origin, REST_HALO * size, 1, 0, 2);
      }
      if (running && notes.length) {
        findLines(notes[0]);
        drawLines(course, here, travel);
      }
      if (spiral > 0.01) drawSpiral(time, camera, calm);

      for (const part of everyPart) {
        part.body.count = part.count;
        part.line.count = part.count;
        part.body.instanceMatrix.needsUpdate = true;
        part.tone.needsUpdate = true;
      }
      haloGeometry.setDrawRange(0, haloCount);
      haloPosition.needsUpdate = true;
      haloLook.needsUpdate = true;
      threads.visible = threadCount > 0;
      threadGeometry.instanceCount = threadCount;
      threadFoot.needsUpdate = true;
      threadHead.needsUpdate = true;
      bands.count = bandCount;
      bands.instanceMatrix.needsUpdate = true;
      bandSpan.needsUpdate = true;
      bandState.needsUpdate = true;
    }
  };
};

/** 0..1: how much a head is sounding. It is out when its written value is over. */
const soundingNow = (from: number, until: number, here: number) => {
  // From the touch to the beat it only waits, already warm.
  if (here < from - 0.05 || here >= until) return 0;
  const tail = Math.min(0.12, (until - from) * 0.3);
  const ring = smoothstep(from - 0.05, from + 0.03, here) * smoothstep(until, until - tail, here);
  return ring * (0.72 + 0.28 * Math.exp(-Math.max(0, here - from) * 2.4));
};
/** 1 as it is struck, gone a quarter of a beat later. */
const strikeOf = (from: number, here: number) => {
  const since = here - from;
  if (since < -0.05 || since > 0.28) return 0;
  return smoothstep(-0.05, 0.03, since) * smoothstep(0.28, 0.03, since);
};
