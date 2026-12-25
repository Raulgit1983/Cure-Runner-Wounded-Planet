# Encargo de escucha — tímbrica de referencia (Floex) frente a nuestras canciones

Raúl, 2026-12-25: «la tímbrica tiene que estar muy rica […] pienso mucho en Tomáš
Dvořák y su proyecto Floex […] está entre eso y esto que tú propusiste aquí».

Claude puede **medir** audio (espectro, envolventes, ataques, colas) pero no puede
**oírlo**, y desde una sesión en la nube no tiene conexión con ChatGPT ni con
ningún otro servicio de escucha. Este documento es el encargo listo para que Raúl
(o Codex/Astra en su equipo) se lo pase a un modelo que sí escuche. Lo que vuelva
se pega en la sesión de Claude y se aplica tal cual.

## Qué adjuntar

1. Tres o cuatro piezas de referencia elegidas por Raúl (por ejemplo de las bandas
   sonoras de *Machinarium* y *Samorost 3*, o de los discos de Floex), en el
   formato que acepte el modelo. Son solo para analizar: nada de ellas entra en el
   juego.
2. Nuestras canciones: los mp3 que Claude entrega en la sesión (los cuatro mundos,
   el final y la «primera versión» de diciembre que a Raúl le gusta).

## Texto del encargo (copiar y pegar)

> Eres ingeniero de sonido y orquestador. Te adjunto piezas de referencia (R1, R2…)
> y canciones de un videojuego infantil hechas solo con síntesis en el navegador
> (N1 planeta, N2 montaña, N3 bosque, N4 criatura, N5 final, N0 primera versión).
> Quiero que nuestras canciones se acerquen a la **riqueza tímbrica** de las
> referencias **sin copiar** ninguna melodía, ritmo ni grabación. No me des
> impresiones generales: quiero datos que un programador pueda convertir en
> parámetros.
>
> **Parte 1. Cada referencia, por separado.**
> - Tempo, compás, tonalidad o modo, forma con minutaje.
> - Línea de tiempo de instrumentos: qué entra y qué sale, con minutos y segundos.
> - Por cada instrumento o fuente (clarinete, clarinete bajo, cuerdas, piano,
>   láminas, metales, percusión, sintetizadores, ruidos, voces): registro en el que
>   toca; papel (melodía, contracanto, ostinato, colchón, bajo, pulso, textura);
>   cómo empieza la nota (tiempo de ataque en ms, soplo, golpe de llave o de
>   macillo, mordida de arco); cómo se sostiene (vibrato: frecuencia en Hz,
>   profundidad en cents, cuánto tarda en aparecer; trémolo; soplo o ruido bajo el
>   tono, en dB respecto al tono); brillo (hasta qué armónico se oye, y cómo cambia
>   con la intensidad); cómo termina (tiempo de caída en ms, resonancia); nivel
>   respecto a la melodía en dB; posición estéreo.
> - Capa electrónica: qué hace (granos, glitch, filtros que se mueven, sub, ecos),
>   a qué nivel respecto a la capa acústica, y si lleva ritmo propio o solo textura.
> - Espacio: seco o mojado; tiempo de reverberación estimado (RT60) en graves,
>   medios y agudos; predelay; ecos (tiempo en ms y su relación con el tempo,
>   realimentación, filtro); anchura estéreo; saturación o cinta.
> - Equilibrio tonal: nivel relativo por bandas (sub 20–60, graves 60–250, medios
>   bajos 250–500, medios 500–2k, presencia 2–5k, aire 5–16k Hz).
> - Dinámica: sonoridad integrada (LUFS), rango, factor de cresta.
>
> **Parte 2. Nuestras canciones (N0–N5), con las mismas medidas.**
>
> **Parte 3. La diferencia, instrumento por instrumento.** Para cada papel
> (melodía, memoria, bajo, figura, colchón, campanas, corazón, percusión, ecos y
> sala) di qué le falta o le sobra a la nuestra frente a las referencias, y
> propón el cambio con números: «subir el soplo del clarinete 6 dB entre 1,5 y
> 4 kHz», «alargar el ataque de las cuerdas a 180 ms», «bajar el eco 3 dB y
> filtrar a 1,8 kHz», «añadir vibrato de 5 Hz y 8 cents a partir de 300 ms».
> Señala también qué de la primera versión (N0) conviene conservar.
>
> **Parte 4. Cinco prioridades**, de mayor a menor efecto en la riqueza del sonido.
>
> Formato de salida: tablas en Markdown, y al final un bloque JSON con la lista de
> cambios `{papel, instrumento, parámetro, valor_actual_estimado, valor_propuesto,
> unidad, motivo}`.

## Qué hace Claude con la respuesta

Cada cambio del bloque JSON se aplica al instrumento o a la mezcla que corresponda
(`src/planet3d/audio/instruments/`, `voices.ts`, `space.ts`), se vuelve a medir y
se vuelve a entregar a Raúl en mp3. El oído de Raúl decide.
