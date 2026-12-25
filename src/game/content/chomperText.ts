import type { ChomperAttack, ChomperPhase } from '@/game/systems/boss/ChomperEncounter';

/**
 * The words of the Chomper encounter, shared by the 2D scene and the 3D
 * journey so both always say the same thing.
 */
export const CHOMPER_NAME = 'Chomper';

export const CHOMPER_PANELS = {
  ready: {
    title: 'Chomper',
    body: 'Observa el aviso. Salta la onda baja y el mordisco al ver «¡Ahora!».\nDeja pasar la descarga alta por encima. Después, busca la nota.',
    action: 'Comenzar'
  },
  paused: { title: 'En pausa', body: 'Tómate un respiro.\nPuedes seguir cuando quieras.', action: 'Continuar' },
  lost: {
    title: 'Una vez más',
    body: 'Mira qué ataque prepara Chomper antes de saltar.\nPuedes volver a intentarlo.',
    action: 'Reintentar'
  }
} as const;

export const CHOMPER_POSTER_LINE = 'Has reunido las seis notas de Chomper.';

const CUES: Record<ChomperAttack, { warning: string; attack: string }> = {
  'low-wave': { warning: 'Prepárate · onda baja', attack: '¡Ahora! · salta' },
  'high-burst': { warning: 'Prepárate · descarga alta', attack: 'Descarga alta · quédate abajo' },
  'bite-lunge': { warning: 'Prepárate · mordisco', attack: '¡Ahora! · salta el mordisco' }
};

/** The one line that says what to do right now; empty outside the fight. */
export const chomperInstruction = (phase: ChomperPhase, attack: ChomperAttack): string => {
  if (phase === 'recovery') return 'Ahora: alcanza la nota';
  if (phase === 'warning') return CUES[attack].warning;
  if (phase === 'attack') return CUES[attack].attack;
  return '';
};

export const chomperStatus = (lives: number, totalLives: number, notes: number, totalNotes: number) =>
  `Energía ${lives}/${totalLives}     Notas ${notes}/${totalNotes}`;
