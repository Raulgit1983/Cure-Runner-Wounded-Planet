/**
 * Every user-visible string of the 3D scene lives here so Raúl can review the
 * copy in one place. Spanish, tú, short and concrete. No praise, no lesson.
 */
export const planetText = {
  open: 'Planeta 3D',
  /** The other door, while "Jugar" opens the 3D journey. */
  play2D: 'Jugar en 2D',
  loader: 'Abriendo el planeta…',
  /** Name of the whole thing, read aloud when it opens. */
  title: 'El viaje en 3D',
  hint: 'Toca para saltar',
  light: 'Luz',
  statInARow: 'Seguidas',
  again: 'Otra vuelta',
  back: 'Volver',
  /** Read aloud only: the button itself is two bars. */
  pause: 'Pausa',
  resume: 'Seguir',
  leave: 'Salir',
  /** Read aloud only: names the group of three buttons. */
  character: 'Tu personaje',
  /** Read aloud only: names the row of worlds already reached. */
  worlds: 'Mundos',
  /** Read aloud only: a small loudspeaker in the pause. New, for Raúl. */
  sound: 'Sonido',
  /** The page of the written values: its button, and its title. New, for Raúl. */
  symbols: 'Las notas',
  symbolsTitle: 'Así se escribe',
  /** Names of the written values. Only names: nothing is explained. New, for Raúl. */
  symbolNames: {
    whole: 'redonda',
    dottedHalf: 'blanca con puntillo',
    half: 'blanca',
    quarter: 'negra',
    eighth: 'corchea',
    eighths: 'dos corcheas',
    sixteenths: 'cuatro semicorcheas',
    eighthSixteenths: 'corchea y dos semicorcheas',
    sixteenthsEighth: 'dos semicorcheas y corchea',
    rest: 'silencio de negra'
  },
  /** Onwards or back to an earlier one. */
  nextWorld: 'Abriendo el mundo…',
  worldOffline: 'No se pudo descargar este mundo.',
  tellIdea: 'Contar mi idea',
  unavailable: 'Este dispositivo no puede abrir el planeta en 3D.',
  /** The download failed; the device is fine. New copy, for Raúl to review. */
  offline: 'No se pudo descargar el planeta.',
  retry: 'Reintentar'
} as const;
