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
import type { CourseNote, CourseView, CreateNoteField, SymbolId } from '../contracts';
import { PLANET_RADIUS } from '../content/worldConfig';
import { clamp01, smoothstep } from '../core/random';
import { symbols } from '../game/notation';
import { bandOf, BEAM, DOT, dotRaise, engrave, SPACE, staffStep, STEM, type Engraving } from './engrave';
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
const THREADS = 64;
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
/** A rest has no pitch: it always hangs at the same height. */
const REST_HEIGHT = 1.5;
const REST_SIZE = 0.9;
/** Its own pale colour, see `noteMaterials.ts`. */
const REST_TONE = 2;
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
  /** Beat at which each head was seen caught; Infinity until then. */
  touched: number[];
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
  return {
    symbol,
    unit,
    middle,
    xs,
    ys,
    engraving: engrave(symbol, xs, ys),
    dot: dotRaise(staffStep(lead.midi)),
    touched: xs.map(() => Infinity)
  };
};

/** The loose notes around the whole planet, in the opening and in the finale. */
const loose = (symbol: SymbolId, xs: number[], ys: number[]) => ({ symbol, xs, ys, engraving: engrave(symbol, xs, ys) });
const LOOSE = [loose('ee', [-1.1, 1], [-1.1, -0.75]), loose('e', [0], [-1]), loose('q', [0], [-1])];

export const createNoteField: CreateNoteField = (kit) => {
  const { disposer } = kit;
  const materials = createNoteMaterials(kit);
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
  const putStem = ({ stems, beams }: Engraving, index: number, size: number, lit: number, grey: number, open: boolean) => {
    const { x, to } = stems[index];
    const from = stems[index].from + (open ? OPEN_FOOT : 0);
    put('bar', x * size, from * size, STEM.width * size, (to - from - (beams.length ? 0.12 : 0)) * size, lit, grey, 0, 0.5 * size);
  };
  /** Beams of a group, or a lone flag. */
  const putJoints = (symbol: SymbolId, { stems, beams }: Engraving, size: number, lit: number, grey: number, flag = FLAG_SIZE) => {
    for (let i = 0; i < beams.length; i += 1) {
      const { x0, x1, y0, y1 } = beams[i];
      put('bar', (x0 - BEAM_OVER) * size, (y0 - BEAM.thick) * size, (x1 - x0 + BEAM_OVER * 2) * size, BEAM.thick * size, lit, grey, (y1 - y0) * size, size);
    }
    if (symbols[symbol].flags) {
      put('flag', (stems[0].x + STEM.width) * size, stems[0].to * size, flag.wide * size, flag.high * size, lit, grey, 0, 0.6 * size);
    }
  };
  const halo = (at: Vector3, size: number, power: number, sounding: number, full = true) => {
    if (haloCount >= HALOS || size * (power + sounding) <= 0.02) return;
    haloPosition.setXYZ(haloCount, at.x, at.y, at.z);
    haloLook.setXYZW(haloCount, size, power, sounding, full ? 1 : 0);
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
    for (const ledge of course.ledges) {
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
    for (let i = 0; i < count; i += 1) {
      const collected = notes[first + i].state === 'collected';
      if (collected && mark.touched[i] === Infinity) mark.touched[i] = here;
      caught ||= collected;
    }
    const sink = caught ? clamp01(over / SINKS) : 0;
    const size = smoothstep(APPEARS, GROWN, ahead) * (caught ? 1 - sink * sink : smoothstep(LEAVES, 0.6, over));
    if (size <= 0.01) return;
    unit = mark.unit;

    // The ground under each head, its thread and its light.
    const band = bandOf(lead);
    for (let i = 0; i < count; i += 1) {
      const note = notes[first + i];
      const missed = note.state === 'missed';
      const sounding = soundingNow(note, mark.touched[i], here);
      const angle = note.beat * beatAngle - travel;
      const floor = floorUnder(note.beat, course);
      // Once caught it is only a trace: it would cross the hero's face.
      const seen = size * (missed ? 0.3 : 1 - 0.75 * smoothstep(0, 0.2, here - mark.touched[i]));
      if (threadCount < THREADS) {
        const foot = locate(angle, floor);
        threadFoot.setXYZW(threadCount, foot.x, foot.y, 0, note.height);
        const head = locate(angle, note.height * (1 - sink) - 0.32 * unit);
        threadHead.setXYZW(threadCount, head.x, head.y, 0, seen);
        threadCount += 1;
      }
      if (!band && putBand(note.beat - FOOT, 0, FOOT * 2, FOOT * 2, FOOT * beatAngle * PLANET_RADIUS, floor, travel)) {
        const got = mark.touched[i] <= here ? 1 : 0;
        bandState.setXYZW(bandCount, got * (here >= note.beat ? 9 : 0), got, missed ? 1 : 0, size);
        bandCount += 1;
      }
      const at = locate(angle, note.height * (1 - sink));
      // Right after something to jump a note keeps its glow to itself until he is near.
      const quiet = note.quiet ? smoothstep(2.4, 1.2, note.beat - here) : 1;
      const waiting = note.state === 'waiting' ? quiet * (count > 1 ? 0.6 : 1) : 0;
      halo(at, (0.95 + 0.75 * sounding) * size, waiting, sounding * size * (calm ? 0.7 : 1), spec.head === 'full');
    }
    if (band) drawBand(lead, band.to - band.from, mark.touched[0], here, course, travel);

    const { xs, ys, engraving } = mark;
    if (count === 1) stand(mark.middle * beatAngle - travel, lead.height * (1 - sink), YAW);
    else stand(mark.middle * beatAngle - travel, 0, 0);
    let joint = 0;
    let allMissed = 1;
    const head = spec.head === 'whole' ? 'headWhole' : spec.head === 'open' ? 'headOpen' : 'headFull';
    const shape = count === 1 ? null : spec.beams.length > 1 ? GROUP_HEADS.quick : GROUP_HEADS.few;
    if (shape) turnParts(shape.yaw);
    for (let i = 0; i < count; i += 1) {
      const note = notes[first + i];
      const sounding = soundingNow(note, mark.touched[i], here);
      const grey = note.state === 'missed' ? 1 : 0;
      if (!grey) allMissed = 0;
      // While it is heard it is nearly white; then gold again, only warmer.
      const lit = Math.max(sounding, note.state === 'collected' ? WARM : 0);
      joint = Math.max(joint, lit * 0.85);
      const swell = size * (calm ? 1 : 1 + 0.18 * strikeOf(note, mark.touched[i], here));
      const deep = spec.head === 'full' ? swell : swell * 0.7;
      put(head, xs[i] * size, ys[i] * size, swell, swell * (shape ? shape.high : 1), lit, grey, 0, deep * (shape ? shape.deep : 1));
      if (spec.dotted) {
        const dot = (DOT.radius * 2 + 0.06) * size;
        put('headFull', (xs[i] + DOT.x) * size, (ys[i] + mark.dot) * size, dot * 0.95, dot * 1.36, lit, grey, 0, dot * 1.6);
      }
    }
    if (shape) {
      // The stems leave the turned sides of the heads, all in one plane.
      const reach = (STEM.outer - STEM.width / 2) * unit * size;
      origin.addScaledVector(out, reach * Math.sin(shape.yaw)).addScaledVector(right, reach * (Math.cos(shape.yaw) - 1));
      turnParts(0);
    }
    for (let i = 0; i < engraving.stems.length; i += 1) {
      const note = notes[first + i];
      const lit = Math.max(soundingNow(note, mark.touched[i], here), note.state === 'collected' ? WARM : 0);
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

  /** Around the whole planet, seen from far away. */
  const drawSpiral = (time: number, camera: Parameters<ReturnType<CreateNoteField>['update']>[4], calm: boolean) => {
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
        put('rest', 0, 0, size, size, 0, REST_TONE, 0, 0.7 * size);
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

/** Beat at which a caught head is heard: its own, or the touch if that came later. */
const soundsFrom = (note: CourseNote, touched: number) => Math.max(note.beat, touched);
/** 0..1: how much a head is sounding. It is out when its written value is over. */
const soundingNow = (note: CourseNote, touched: number, here: number) => {
  if (here < touched) return 0;
  const from = soundsFrom(note, touched);
  const end = note.beat + note.beats;
  const tail = Math.min(0.12, note.beats * 0.3);
  const ring = smoothstep(from - 0.05, from + 0.03, here) * smoothstep(end, end - tail, here);
  // From the touch to the beat it only waits, already warm.
  return ring * (0.72 + 0.28 * Math.exp(-Math.max(0, here - from) * 2.4));
};
/** 1 as it is struck, gone a quarter of a beat later. */
const strikeOf = (note: CourseNote, touched: number, here: number) => {
  if (here < touched) return 0;
  const since = here - soundsFrom(note, touched);
  return smoothstep(-0.05, 0.03, since) * smoothstep(0.28, 0.03, since);
};
