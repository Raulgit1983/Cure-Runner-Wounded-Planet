# Medidas de Claude para Astra — 26 de diciembre de 2026

Lo que hay aquí está **medido, no escuchado**. Son los números de la banda nueva
del viaje en 3D, para que Astra los contraste con su oído y con sus propias
tablas. La decisión artística es de Raúl, y la toma jugando.

## Archivos

| Archivo | Qué mide |
|---|---|
| `mediciones-planeta.json` | Las tres bandas del primer planeta (A, B y C) en el commit `ea0be10`: volumen, pico, bandas de frecuencia, la caída de la nota del jugador, las respuestas del planeta |
| `mediciones-viaje.json` | El viaje entero en el commit `476b54a`: planeta (tres bandas), luna, bosque, Chomper y la canción final; identidad de la nota del jugador en cada mundo; pausas y altavoz; tamaño de los trozos |

Las unidades y los bordes de las bandas están dentro de cada archivo
(`unidades`, `bordes_Hz`, `procedencia`).

## Cómo oírlo

Jugando, en la dirección del juego. En el primer planeta la banda se elige con
la dirección: sin nada suena la A; con `?banda=b` al final, la B; con
`?banda=c`, la C. Nada en pantalla lo indica.

## Cómo volver a sacar el audio

No hay archivos de audio en el repositorio: se generan del código. Con el
servidor de desarrollo en marcha (`npm run dev`, que abre el puerto 5174):

```bash
PORT=5174 OUT=./audio-salida/ VARIANT=a node src/planet3d/audio/proof/measure.mjs
```

Escribe, por cada mundo, la mezcla, la melodía sola y la banda sin melodía en
WAV y MP3, y un JSON con las medidas. `VARIANT` es `a`, `b` o `c`; `CHILD=1` lo
toca como un niño que falla; `PHONE=1` deja lo que queda en un altavoz pequeño.
Necesita Playwright y `ffmpeg` en la máquina (no son dependencias del juego).

## Qué quedó abierto

Está en [../../journey3d-sound.md](../../journey3d-sound.md), sección «What the
two reviewers found». Lo principal: las bandas B y C del planeta tienen picos
de −1,8 dBTP (se quería −3) y sus últimas notas largas quedan a la altura de la
banda; la primera respuesta de la luna se abre 14 dB por encima de 5 kHz; la
voz del bosque y la banda A del planeta son las más parecidas.
