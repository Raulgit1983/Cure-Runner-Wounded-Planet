import { InstancedMesh, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Direction, Kit } from '../contracts';
import { FIXED_STEP, PLANET_RADIUS } from '../content/worldConfig';
import { createAutopilot } from '../game/autopilot';
import { STEP_HEIGHT } from '../game/notation';
import { createRunModel } from '../game/runModel';
import { createDisposer } from '../render/disposer';
import { songs } from '../scores/songs';
import { staffStep, stemsDown } from './engrave';
import { createNoteField } from './noteField';

const uniforms = Object.fromEntries(['uTime', 'uPulse', 'uProgress'].map((name) => [name, { value: 0 }]));
const kit = () => ({ uniforms, disposer: createDisposer(), anisotropy: 1, detail: 'full' }) as unknown as Kit;
const lights = Array.from({ length: 40 }, (_, i): Direction => [Math.sin(i), Math.cos(i), 0]);
const camera = new PerspectiveCamera();
const runs = [songs['wounded-planet'], songs['moonlight-mountain'], songs['black-forest']];

/** Every note of a run that starts now. */
const laid = (score: (typeof runs)[number]) => {
  const model = createRunModel({ lights, score });
  model.begin();
  model.course.extend(1e6);
  return model.course.notes;
};

/** Runs a song to `beat` and draws that picture. */
const drawAt = (score: (typeof runs)[number], beat: number, plays = false) => {
  const model = createRunModel({ lights, score });
  const pilot = createAutopilot();
  const field = createNoteField(kit(), { running: true });
  model.begin();
  const draw = () => field.update(model.course, model.beats * model.course.beatAngle, model.beats, 0, camera, false);
  while (model.beats < beat) {
    if (plays) pilot.steer(model);
    model.step(FIXED_STEP);
    if (plays) draw();
  }
  draw();
  const meshes = field.node.children.filter((child) => child instanceof InstancedMesh) as InstancedMesh[];
  const matrix = new Matrix4();
  const placesOf = (mesh: InstancedMesh) =>
    Array.from({ length: mesh.count }, (_, i) => {
      mesh.getMatrixAt(i, matrix);
      return matrix.clone();
    });
  // Filled heads first, as the parts are listed there; a body and its ink each.
  const [headFull, , , , , , bar] = meshes;
  return { model, field, headFull: placesOf(headFull), bars: placesOf(bar) };
};

describe('written music on the path', () => {
  it.each(runs.map((score) => [score.chapter, score] as const))('turns the stems in %s as on the paper', (_name, score) => {
    let hanging = 0;
    let looked = 0;
    // Every lone negra: its stem stands over its head, or hangs under it.
    for (const note of laid(score)) {
      if (note.symbol !== 'q' || note.beat < 1) continue;
      const down = stemsDown([staffStep(note.midi)]);
      const { model, bars } = drawAt(score, note.beat - 1.5);
      const angle = (note.beat - model.beats) * model.course.beatAngle;
      const up = new Vector3(Math.sin(angle), Math.cos(angle), 0);
      const head = up.clone().multiplyScalar(PLANET_RADIUS + note.height);
      const stem = bars.find((bar) => {
        const along = new Vector3().setFromMatrixColumn(bar, 1);
        const centre = new Vector3().setFromMatrixPosition(bar).addScaledVector(along, 0.5);
        return along.clone().normalize().dot(up) > 0.999 && centre.sub(head).projectOnPlane(up).length() < 0.3;
      });
      if (!stem) throw new Error(`no stem at beat ${note.beat}`);
      const middle = new Vector3().setFromMatrixPosition(stem).addScaledVector(new Vector3().setFromMatrixColumn(stem, 1), 0.5);
      expect(middle.dot(up) < PLANET_RADIUS + note.height, `beat ${note.beat}`).toBe(down);
      if (down) hanging += 1;
      looked += 1;
      if (hanging > 3) break;
    }
    expect(looked).toBeGreaterThan(5);
    // In the first world no negra climbs to the middle line; its blancas do.
    if (score.chapter !== 'wounded-planet') expect(hanging).toBeGreaterThan(0);
  });

  it('draws the lines of the paper above the path, where a note of that line stands', () => {
    for (const score of runs) {
      const { model, field } = drawAt(score, 6);
      const threads = field.node.children.find((child) => 'geometry' in child && (child.geometry as never as { attributes: object }).attributes && 'aHead' in (child as never as { geometry: { attributes: object } }).geometry.attributes) as never as {
        geometry: { instanceCount: number; attributes: Record<string, { array: Float32Array }> };
      };
      const { aHead, aFoot } = threads.geometry.attributes;
      const heights = new Set<number>();
      for (let i = 0; i < threads.geometry.instanceCount; i += 1) {
        if (aHead.array[i * 4 + 3] >= 0) continue;
        const at = Math.hypot(aFoot.array[i * 4], aFoot.array[i * 4 + 1]) - PLANET_RADIUS;
        heights.add(Math.round(at * 100) / 100);
      }
      const note = model.course.notes[0];
      expect(heights.size).toBeGreaterThanOrEqual(3);
      for (const height of heights) {
        const step = staffStep(note.midi) + (height - note.height) / STEP_HEIGHT;
        // E4, G4, B4, D5, F5: the even ones.
        expect(Math.abs(step / 2 - Math.round(step / 2))).toBeLessThan(0.03);
        expect(step).toBeGreaterThan(-0.1);
        expect(step).toBeLessThan(8.1);
      }
      expect(threads.geometry.instanceCount).toBeLessThan(160);
    }
  });

  it('lets what he has caught pass behind him', () => {
    const score = songs['wounded-planet'];
    const { beat } = laid(score)[1];
    const { model, headFull } = drawAt(score, beat + 0.45, true);
    const caught = model.course.notes[1];
    expect(caught.state).toBe('collected');
    const angle = (caught.beat - model.beats) * model.course.beatAngle;
    const near = headFull.map((head) => new Vector3().setFromMatrixPosition(head)).find((at) => Math.abs(at.x - Math.sin(angle) * (PLANET_RADIUS + caught.height)) < 0.2);
    expect(near?.z).toBeLessThan(-0.6);
  });
});
