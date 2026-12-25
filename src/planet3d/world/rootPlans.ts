/**
 * Mateo's roots: where each one leaves the sphere and how it bends.
 *
 * Two constraints come from the camera, not from taste. Nothing may rise
 * inside the track band, and on the camera side (positive latitude) roots only
 * grow near the pole: a root at latitude 45 there would sweep in front of the
 * hero once per lap.
 */
export interface RootPlan {
  longitude: number;
  latitude: number;
  length: number;
  thickness: number;
  strands: number;
  cuff: 'ribbed' | 'ring' | 'broken';
  /** Sideways bend along the ground directions, in units at the tip. */
  bendForward: number;
  bendOutward: number;
}

export const ROOT_PLANS: readonly RootPlan[] = [
  // Horizon side: they rise behind the curve, one after another.
  { longitude: 12, latitude: -35, length: 11.5, thickness: 0.52, strands: 3, cuff: 'broken', bendForward: -3.2, bendOutward: -1.4 },
  { longitude: 70, latitude: -38, length: 12.5, thickness: 0.48, strands: 3, cuff: 'ring', bendForward: 2.6, bendOutward: -2.2 },
  { longitude: 118, latitude: -34, length: 9.5, thickness: 0.44, strands: 2, cuff: 'ring', bendForward: -2.8, bendOutward: -0.8 },
  { longitude: 172, latitude: -38, length: 12, thickness: 0.56, strands: 3, cuff: 'ribbed', bendForward: -3.4, bendOutward: -1.8 },
  { longitude: 228, latitude: -35, length: 10.5, thickness: 0.44, strands: 3, cuff: 'broken', bendForward: 2.4, bendOutward: -1.2 },
  { longitude: 284, latitude: -37, length: 12, thickness: 0.5, strands: 3, cuff: 'ring', bendForward: -3.6, bendOutward: -2 },
  { longitude: 328, latitude: -36, length: 9.5, thickness: 0.46, strands: 2, cuff: 'ribbed', bendForward: -2, bendOutward: -1.6 },
  // Camera side, near the pole only.
  { longitude: 200, latitude: 68, length: 9.5, thickness: 0.5, strands: 3, cuff: 'ribbed', bendForward: 2.8, bendOutward: -1 },
  { longitude: 330, latitude: 70, length: 8.5, thickness: 0.42, strands: 2, cuff: 'broken', bendForward: -2.4, bendOutward: -1.4 },
  { longitude: 85, latitude: 66, length: 9, thickness: 0.4, strands: 3, cuff: 'ring', bendForward: -2.2, bendOutward: -0.6 }
];
