import { Color, Group, Vector3, type Object3D } from 'three';
import type { Kit, World } from '../../contracts';
import { PLANET_RADIUS } from '../../content/worldConfig';
import { clamp01 } from '../../core/random';
import { trackPose } from '../../core/trackSpace';
import { createMoodBlender, WAVE_SLOTS } from '../../render/worldUniforms';
import { createMoonTexture } from '../../world/moonTexture';
import { planetDrawings } from '../../world/planetWorld';
import { createGlints } from './air';
import { createCrystals } from './crystals';
import { gestureAt, moonBeat, restingGesture } from './gesture';
import { createGround } from './ground';
import { createLandmark } from './landmark';
import { createLayout } from './layout';
import { createMountainUniforms, type MountainUniforms } from './mirror';
import { heroHorn, heroTint, moods } from './skin';
import { createMountainSky } from './sky';
import { emptySet, flight, setAt } from './stageSet';

/** Mateo's plate, from which the moon is cut. */
export const mountainDrawings = planetDrawings;

/** What the hazards and the found object also need: where the moon is and how it beats. */
export interface MountainWorld extends World {
  readonly shared: MountainUniforms;
}

const DEGREE = Math.PI / 180;
/** The mountain stands beyond the ball in every shot. */
const FAR = 150;
/** In the mirrors the moon stands this much higher, so that the ground can show it. */
const MIRROR_LIFT = 33;
const WAVE_SPEED = 1.5;

/**
 * Moonlight Mountain as a `World`: a ball of slate with mirrors in it, a wall of
 * leaning crystals behind the path, and far away the double peak in front of
 * the moon that shines to the beat.
 */
export const createMountainWorld = async (kit: Kit): Promise<MountainWorld> => {
  const { uniforms, disposer } = kit;
  const layout = createLayout();
  const { lights } = layout;
  const own = createMountainUniforms();
  const drawing = await kit.loadTexture(mountainDrawings[0]);
  const moonDrawing = disposer.add(createMoonTexture(drawing.image as HTMLImageElement));

  const sky = createMountainSky(kit, own, moonDrawing);
  const landmark = createLandmark(kit, own);
  const slabs = createGround(kit, own, layout);
  const crystals = createCrystals(kit, own, layout);
  const glints = createGlints(kit, own);
  const applyMood = createMoodBlender(uniforms, moods);
  const ground = new Group();
  ground.add(slabs.node, crystals.node);
  const node = new Group();
  node.add(sky.node, landmark.node, ground, glints.node);

  const current = uniforms.uLight.value;
  const targets = new Float32Array(lights.length);
  const waveAges = new Float32Array(WAVE_SLOTS).fill(-1);
  const wavePowers = new Float32Array(WAVE_SLOTS);
  let nextWave = 0;
  let travel = 0;
  let spin = 0;
  let awake = 0;
  let joy = 0;
  /** 1 while the ending is on; fades when the world goes back to sleep. */
  let ending = 0;
  const gesture = restingGesture();
  const stage = emptySet();
  const look = new Vector3();
  const basis = { x: new Vector3(), y: new Vector3(), z: new Vector3() };
  const tints = Object.fromEntries(Object.entries(heroTint).map(([id, hex]) => [id, new Color(hex)]));

  const measure = () => {
    let sum = 0;
    for (let i = 0; i < lights.length; i += 1) sum += current[i];
    awake = sum / lights.length;
    uniforms.uProgress.value = awake;
  };
  /** Unit vector from degrees around and up. */
  const towards = (out: Vector3, around: number, up: number) => {
    const flat = Math.cos(up * DEGREE);
    return out.set(Math.cos(around * DEGREE) * flat, Math.sin(up * DEGREE), Math.sin(around * DEGREE) * flat);
  };

  return {
    node,
    shared: own,
    ground,
    lights,
    heart: layout.heart,
    moods,
    answers: crystals.answers,
    get travel() {
      return travel;
    },
    set travel(value) {
      travel = value;
      ground.rotation.z = (value + spin) % (Math.PI * 2);
    },
    get spin() {
      return spin;
    },
    set spin(value) {
      spin = value;
    },
    get awake() {
      return awake;
    },
    setLight(index, value, immediate = false) {
      targets[index] = clamp01(value);
      if (immediate) {
        current[index] = targets[index];
        measure();
      }
    },
    setProgress(progress, immediate = false) {
      const lit = clamp01(progress) * lights.length;
      layout.wakeOrder.forEach((light, rank) => {
        targets[light] = clamp01(lit - rank);
      });
      if (immediate) current.set(targets);
      measure();
    },
    emitWave(angle, lateral = 0, power = 1) {
      const { up } = trackPose(angle, 0, lateral);
      uniforms.uWave.value[nextWave].set(up[0], up[1], up[2], 0);
      waveAges[nextWave] = 0;
      wavePowers[nextWave] = power;
      nextWave = (nextWave + 1) % WAVE_SLOTS;
    },
    placeOnTrack(object: Object3D, angle, height = 0, lateral = 0) {
      const pose = trackPose(angle, height, lateral);
      object.position.fromArray(pose.position);
      basis.x.fromArray(pose.forward);
      basis.y.fromArray(pose.up);
      basis.z.crossVectors(basis.x, basis.y);
      object.matrix.makeBasis(basis.x, basis.y, basis.z);
      object.quaternion.setFromRotationMatrix(object.matrix);
      if (object.parent !== ground) ground.add(object);
    },
    update(seconds) {
      crystals.update(seconds);
      // Quick to wake, slow to fade.
      const wake = 1 - Math.exp(-seconds * 5.5);
      const fade = 1 - Math.exp(-seconds * 2.6);
      for (let i = 0; i < lights.length; i += 1) {
        current[i] += (targets[i] - current[i]) * (targets[i] > current[i] ? wake : fade);
      }
      measure();
      for (let slot = 0; slot < WAVE_SLOTS; slot += 1) {
        if (waveAges[slot] < 0) continue;
        waveAges[slot] += seconds;
        const life = Math.max(0, 1 - waveAges[slot] / 1.5);
        uniforms.uWave.value[slot].w = waveAges[slot] * WAVE_SPEED;
        uniforms.uWavePower.value[slot] = wavePowers[slot] * life * life;
        if (life === 0) waveAges[slot] = -1;
      }
    },
    place({ seconds, calm, particles, heroHeight, heroId, beats, meter, cues, rig }) {
      applyMood(awake);
      uniforms.uFillSky.value.multiplyScalar(1 + rig.opening * 0.8);
      uniforms.uFillGround.value.multiplyScalar(1 + rig.opening * 0.8);

      const { camera } = rig;
      const beat = moonBeat(beats, meter, calm);
      // The gesture is read from the ending's own seconds; when the ending is
      // called off, the last picture of it fades and the mountain sleeps again.
      if (cues.finale >= 0) {
        ending = 1;
        gestureAt(cues.finale, calm, gesture);
      } else if (ending > 0) {
        ending = Math.max(0, ending - seconds / 1.6);
      }
      own.uMoonBeat.value = beat * (1 + 0.35 * gesture.rise * ending);
      own.uTip.value = gesture.tip * ending;
      own.uFront.value.set(gesture.front, gesture.crest * ending, gesture.hush * ending);
      landmark.afar = rig.away;
      landmark.climb = gesture.climb * ending;
      landmark.notch = gesture.notch * ending;
      landmark.rays = gesture.rays * ending;

      setAt(camera.aspect, rig.entry, rig.away, stage);
      // On its way from one shot to another the camera dips and climbs. The moon
      // and the peak go along with it, so they never leave the picture.
      camera.getWorldDirection(look);
      const along = Math.max(flight(rig.away), flight(rig.entry) * (1 - rig.away));
      const turned = (Math.atan2(look.z, look.x) / DEGREE - stage.lookAround) * along;
      const raised = (Math.asin(look.y) / DEGREE - stage.lookUp) * along;
      stage.moonAround += turned;
      stage.peakAround += turned;
      stage.moonUp += raised;
      stage.peakFoot += raised;
      // On a short phone the ending slides the picture up, to leave room for the
      // words. The moon comes down, and the peak, smaller, steps out from
      // behind the hero: its two tips and the notch are what matters here.
      const { view } = camera;
      const slid = Math.max(0, (view?.enabled ? (view.offsetY / view.fullHeight) * camera.fov : 0) - 2.2) * rig.away;
      stage.moonUp -= slid * 0.75;
      stage.peakFoot += slid * 0.76;
      stage.peakTall -= slid;
      stage.moonAround += slid * 1.55;
      stage.peakAround += slid * 1.68;
      const risen = gesture.rise * ending * (stage.moonSize * 0.3 + 0.4 * beat) * (camera.aspect > 1.2 ? 0.5 : 1);
      towards(sky.moon, stage.moonAround, stage.moonUp + risen);
      sky.moonSize = stage.moonSize * DEGREE;
      sky.update(camera, travel, calm);
      towards(own.uMoonDir.value, stage.moonAround, Math.max(8, stage.moonUp + MIRROR_LIFT));

      const tall = 2 * FAR * Math.tan((stage.peakTall / 2) * DEGREE);
      landmark.node.scale.setScalar(tall);
      landmark.node.position.set(
        camera.position.x + FAR * Math.cos(stage.peakAround * DEGREE),
        camera.position.y + FAR * Math.tan(stage.peakFoot * DEGREE),
        camera.position.z + FAR * Math.sin(stage.peakAround * DEGREE)
      );
      landmark.node.rotation.y = -stage.peakAround * DEGREE - Math.PI / 2;

      own.uHero.value.set(0, PLANET_RADIUS + 0.75 + heroHeight, 0);
      own.uHeroTint.value.copy(tints[heroId]);
      own.uHeroHorn.value = heroHorn[heroId];
      joy += (Math.min(1, cues.inARow / 16) - joy) * (1 - Math.exp(-seconds * 2));
      glints.update(travel, particles, joy, calm);
      const whole = rig.away > 0 || spin !== 0;
      slabs.showArc(travel + spin, whole);
      crystals.showArc(travel + spin, whole);
    },
    setDetail(level) {
      crystals.setDetail(level);
      glints.node.visible = level < 2;
    }
  };
};
