import { Group } from 'three';
import moonUrl from '@/assets/worlds/moonlight-mountain/runtime/moonlight-portrait-v2.webp';
import type { Direction, Kit, MoodTrack, World } from '../contracts';
import type { PlanetPalette } from '../content/worldConfig';
import { createMoodBlender } from '../render/worldUniforms';
import { createDrift } from './drift';
import { createMoonTexture } from './moonTexture';
import { createPlanet } from './planet';
import { createPlanetLayout } from './planetLayout';
import { createSky } from './sky';

/** The first world's drawing, to download before anything is built. */
export const planetDrawings: readonly string[] = [moonUrl];

export interface PlanetSkin {
  palette: PlanetPalette;
  moods: MoodTrack;
}

/** The wounded planet as a `World`: ground, sky, moon and what floats. */
export const createPlanetWorld = async (kit: Kit, skin: PlanetSkin): Promise<World> => {
  const { uniforms, disposer } = kit;
  const layout = createPlanetLayout();
  const moonImage = await kit.loadTexture(moonUrl);
  const moon = disposer.add(createMoonTexture(moonImage.image as HTMLImageElement));
  const planet = createPlanet(layout, uniforms, disposer, skin.palette);
  const sky = createSky(uniforms, moon, disposer);
  const drift = createDrift(uniforms, disposer);
  const applyMood = createMoodBlender(uniforms, skin.moods);
  const node = new Group();
  node.add(sky.node, drift.node, planet.node);

  const lights: Direction[] = [];
  for (const panel of layout.panels) lights[panel.light] = panel.centre;
  for (const hub of layout.hubs) lights[hub.light] = hub.direction;
  const heart = layout.hubs.reduce((best, hub) => (hub.radius > best.radius ? hub : best), layout.hubs[0]);
  planet.setProgress(0, true);

  return {
    node,
    ground: planet.node,
    lights,
    heart: heart.light,
    moods: skin.moods,
    answers: planet.garden,
    get travel() {
      return planet.travel;
    },
    set travel(value) {
      planet.travel = value;
    },
    get spin() {
      return planet.spin;
    },
    set spin(value) {
      planet.spin = value;
    },
    get awake() {
      return planet.awake;
    },
    setLight: planet.setLight,
    setProgress: planet.setProgress,
    emitWave: planet.emitWave,
    placeOnTrack: planet.placeOnTrack,
    update: planet.update,
    place({ time, calm, particles, rig }) {
      applyMood(planet.awake);
      // The first look at the planet has a little more light in its shadows.
      uniforms.uFillSky.value.multiplyScalar(1 + rig.opening * 0.35);
      uniforms.uFillGround.value.multiplyScalar(1 + rig.opening * 0.35);
      sky.moonSize = rig.moonSize;
      sky.moonRise = rig.away;
      sky.update(time, rig.camera, calm, planet.travel);
      drift.setDensity(particles);
      drift.update(time, planet.travel, calm);
      planet.showArc(rig.away > 0 || planet.spin !== 0, rig.camera.position);
    },
    setDetail(level) {
      planet.setDetail(level);
      drift.node.visible = level < 2;
    }
  };
};
