/**
 * Every user-visible string of the 3D scene lives here so Raúl can review the
 * copy in one place. Spanish, tú, short and concrete. No praise, no lesson.
 */
export const planetText = {
  open: 'Planeta 3D',
  loader: 'Abriendo el planeta…',
  title: 'Vuelta al planeta',
  hint: 'Toca para saltar',
  light: 'Luz',
  finale: 'El planeta aún respira.',
  statNotes: 'Notas',
  statInARow: 'Seguidas',
  again: 'Otra vuelta',
  back: 'Volver',
  /** Read aloud only: the button itself is two bars. */
  pause: 'Pausa',
  resume: 'Seguir',
  leave: 'Salir',
  unavailable: 'Este dispositivo no puede abrir el planeta en 3D.',
  /** The download failed; the device is fine. New copy, for Raúl to review. */
  offline: 'No se pudo descargar el planeta.',
  retry: 'Reintentar'
} as const;
