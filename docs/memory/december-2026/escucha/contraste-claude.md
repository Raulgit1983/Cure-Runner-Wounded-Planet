# Contraste: el informe de Astra frente a la implementación de Claude

2026-12-25, ampliado el 26. Claude leyó completos los dos informes de Astra (rama
`astra/escucha-2026-12-25`) y los comparó con el código de sonido en curso:

- el del día 25, [informe.md](informe.md) y [cambios.json](cambios.json): 31 ajustes, los
  ocho primeros probados de oído;
- el del día 26, [2026-12-26-floex/informe.md](2026-12-26-floex/informe.md) y
  [2026-12-26-floex/cambios.json](2026-12-26-floex/cambios.json): «Mr. Handagote» completo,
  el pasaje de Strahov y 16 ajustes más, todos sintetizados y escuchados.

Este documento dice qué cambia, qué coincide, dónde cae cada ajuste en la banda nueva y,
al final, dónde el segundo informe corrige al primero. Los valores finales por alternativa
irán en la ficha técnica que acompaña a los MP3.

Astra oye; Claude solo mide. Donde los dos discrepan sobre cómo suena algo, manda Astra.
La decisión artística es de Raúl.

## La conclusión que cambia el plan

En la primera versión (N0) cada toque del jugador «deja una pregunta en el aire»: el cuerpo
de la nota cae enseguida, se oye la figura que corre por debajo y vuelve un eco pequeño. En
la versión del viaje (N1) el tono se queda delante y tapa lo que el mundo contesta.

Medida de Astra sobre la pista de melodía (mediana, ventanas RMS de 35 ms):

| | 110 ms | 210 ms | 410 ms |
|---|---:|---:|---:|
| N0, diciembre | −11,4 dB | −22,6 | −14,0 (vuelve su eco) |
| N1, la que no gustó | −2,6 | −3,3 | −3,8 |
| B, prueba de Astra | −8,5 | −10,3 | −10,6 |

**Dónde me contradice.** El clarinete que construí para la banda nueva conserva el 84 % de su
primer nivel (`rest: 0.84` en `instruments/winds.ts`) y además crece en las notas largas. N1
conservaba el 60 % y ya tapaba. Tal como estaba, mi plan de «el clarinete sostiene cada valor
escrito» repetía el defecto, agrandado.

**Qué hago.** En las tres alternativas la nota del jugador pasa a ser un gesto: golpe, cuerpo
que se retira a una meseta baja en decenas de milisegundos, meseta sostenida hasta el final
escrito (una blanca se sigue contando) y cierre corto. Las tres se diferencian en cuánto se
retira el cuerpo. Cada render informa esas tres cifras con el método de Astra.

## Dónde coincidimos (medido por separado)

| Tema | Astra | Medición de Claude |
|---|---|---|
| Suelo grave | N0 tiene 60–250 Hz a −1,7 dB del total; N1 a −7,5 | N0: 72 % de la energía bajo 250 Hz; N1: 19 % |
| Caja de 250–500 Hz | N1 a −2,8 dB; N0 a −10,0 | N1: 51 %; N0: 10 % |
| Aire | N1 tiene 22,6 dB menos de 5–16 kHz que N0; no se arregla con ecualizador | N1: 0,00 % en 5–10 kHz; recuperar el gesto que produce los agudos |
| Banda frente a melodía | N0: colchón +2,9 dB y corazón +2,1 sobre la melodía; N1: −9,3 y −7,7 | N0: la banda pesa 3,6 dB más que la melodía; N1: 4,9 dB menos |
| Volumen | B pierde 1,9 LU: comparar siempre igualado | N1 suena 2,4 LU más fuerte que N0 y parece más pobre |
| Eco | N0 prolonga lo que hace el jugador; N1 solo las campanas | N0: −30 dB a los 0,66 s de una negra; N1: a los 0,02 s |
| Figura | N0 la mantenía desde 0:22; N1 solo en respuestas | El ritmo de N0 crece de 6 a unos 20 momentos por compás; N1 se queda en 6 |
| Todo mono | N0–N5 sin lateral | Igual: la riqueza de N0 no venía del estéreo |
| Pentatónica | N1 es diatónica; volver es decisión de partitura de Raúl | Hecho tras su decisión: melodía, acordes y bajo en do re mi sol la |

## Dónde el informe corrige o afina lo mío

- **El eco, selectivo.** Yo iba a mandar cada nota al eco, como N0. Astra propone mandar
  solo el transitorio del ataque, y solo al final de frase, por un retorno propio y más
  corto (realimentación 0,22, filtro 1800 Hz), porque con una nota sostenida el eco de N0
  persiste demasiado. Queda como parámetro de cada alternativa.
- **La sala, corta.** Mi sala mide 0,51–0,53 s en graves, 0,38–0,43 s en medios y 0,25–0,31 s
  en agudos; Astra pide 0,52 / 0,83 / 0,43 s con 18 ms de predelay y retorno a −23 dB, que
  baja 12 dB al entrar en un silencio escrito. Mi cola larga de 2 s no está en su propuesta:
  se usa, si acaso, solo bajo las campanas y al final.
- **Agudos con prudencia.** Mi objetivo para 5–10 kHz era más alto. Sigo el suyo: primero
  entre −36 y −32 dB relativos, «detenerse antes si distrae de la melodía».
- **No doblar el vibrato.** Ya existía uno de 5 Hz desde 320 ms. Un solo vibrato por voz.
- **Contraste antes que densidad.** Dar sitio al latido y a la respuesta en cada transición
  antes de añadir intérpretes; probar un hueco de acompañamiento antes de la respuesta en
  lugar de subir el volumen.
- **El colchón, un paso atrás.** Abrir más despacio (145 ms) y, si hace falta, retirarlo 1–2 dB
  solo mientras suena la melodía.

## Los 31 ajustes en la banda nueva

Se escribieron contra las voces de osciladores de `199a266`. La banda nueva tiene instrumentos
modelados, así que cada valor se traslada por lo que significa y se vuelve a medir.

| N.º | Ajuste de Astra | Dónde cae |
|---:|---|---|
| 1–3 | Melodía: meseta 0,6 → 0,245; constante 80 → 49 ms; nivel ×1,13 | Meseta y constante por capa sostenida de la melodía. Alternativa C con sus valores; A y B a cada lado. |
| 4–6 | Melodía: parciales impares; brillo del ataque según el acento; sostén más oscuro | El clarinete modelado ya es impar y se aclara con la intensidad. Se comprueba que la meseta queda más oscura que el ataque. |
| 7 | Melodía: octava [2×, 0,28, 3 ms, 300 ms] y destello [5,4×, 0,095, 1 ms, 50 ms] | Capa de golpe descrita por parciales, junto a kalimba, caja de música y vibráfono. |
| 8 | Melodía: aire [3100 Hz, Q 0,87, 0,091, 9 ms, 280 ms u 85 %] | Capa de aire con el ruido compartido. |
| 9 | Montaña: parcial [3,98×, 0,08, 2 ms, 120 ms] | Después de elegir dirección (mundo 2). |
| 10 | Bosque: ruido de llave [2200 Hz, Q 1,1, 0,055, 2 ms, 25 ms] | Después (mundo 3). |
| 11 | Criatura: parciales [1, 0,12, 0,43, 0,045, 0,18, 0,025, 0,085] | Después (Chomper): lengüeta impar oscura, el clarinete bajo. |
| 12 | Final: cambio de paleta en las negras 0, 8, 14, 22 y 30, por evento | La paleta se aplica a los eventos que se programan después de pedirla, nunca por reloj. Se verifican las cinco negras. |
| 13 | Memoria: ataque 42 ms de sombra, 18 ms cuando contesta sola | Dos ataques según el papel de la memoria. |
| 14 | Memoria: vibrato de la sombra a 410 ms | En la capa de memoria; un solo vibrato por voz. |
| 15–16 | Bajo: meseta 0,45 → 0,32; constante 320 → 185 ms | Punto de partida del bajo en las tres. |
| 17 | Figura en respuestas y cierre: 0,10 → 0,073 | Unos 2,7 dB menos donde contesta. |
| 18 | Figura en los huecos de la melodía: 0,032, con hueco de media negra o más, nunca en silencios ni doblando ataques | El arreglo nuevo ya devuelve la figura a la carrera con esas reglas; nivel de 17 a 20 dB bajo la melodía. |
| 19 | Colchón: apertura 90 → 145 ms; cierre en silencio 20 ms | Capa de colchón. |
| 20 | Colchón: paso bajo 420 → 2200 Hz con la luz, exponente 1,3 | Ley de brillo del colchón. |
| 21 | Colchón: panoramas −0,18 / +0,21 / −0,06 | Voces del colchón; bajo y melodía al centro. |
| 22–23 | Campanas: parcial 2,76 a 0,018; parcial efímero [4,17×, 0,005, 2 ms, 105 ms] | Golpe de la campana separado del cuerpo; los dos cambios se comparan por separado. |
| 24 | Corazón: componente medio 0,17 → 0,14 | El medio del corazón (250–460 Hz) se ajusta aparte para no cruzar la melodía. |
| 25 | Escobilla: ruido [6800 Hz, Q 0,8, 0,029, 2 ms, 48 ms] | El agitador y la escobilla construidos ya son de esta familia (centro 6,2–6,9 kHz, 33–56 ms); se ajustan centro, duración y nivel. |
| 26 | 5–16 kHz: de −49,6 / −42,6 a entre −36 y −32 dB relativos | Cifra que informa cada render; meta de verificación, no ganancia. |
| 27 | Eco: envío del transitorio de octava 0,105, solo al final de frase | El eco es selectivo: cada capa dice qué manda y cuándo. |
| 28 | Eco: 0,75 negras, realimentación 0,22, filtro 1800 Hz; la campana conserva el suyo | Retorno propio de la melodía, separado del de las campanas. |
| 29 | Sala: paredes de 31 y 47 ms a ±0,34 | Solo se abren los retornos; directo, grave y ataque al centro. |
| 30 | Sala: cola con RT60 0,52 / 0,83 / 0,43 s | Sala de Astra como espacio elegible; se mide su impulso aislado. |
| 31 | Sala: predelay 18 ms; retorno a −23 dB; 12 dB menos en silencio escrito | Los retornos bajan en los silencios escritos. |

## Las tres alternativas, recolocadas sobre la primera prioridad de Astra

Esta tabla es la del día 25. Tras el segundo informe las tres comparten además el
principio «el jugador golpea, la memoria respira»: ver la última sección.

Las tres llevan las mismas notas. Cada una se sitúa en un punto distinto entre el gesto
pulsado de diciembre y una lengüeta cantada, y ninguna donde estaba la versión que no gustó.

| | Dirección | Cómo respira la melodía | Meta a 110 / 210 / 410 ms |
|---|---|---|---|
| A | Banda de cámara | La más cantada, pero respira: lengüeta con meseta hacia 0,40, golpe suave de madera, eco solo al final de frase, sala corta de madera | hacia −5 / −7 / −8 dB |
| B | Caja de música y cinta | El gesto de diciembre: la lengüeta de metal es la nota y el clarinete solo su sombra (meseta hacia 0,20); cada golpe va al eco con puntillo | hacia −11 / −18 / −14 dB |
| C | Orgánico y mecánico | La prueba B de Astra rehecha con instrumentos de verdad: sus ocho valores tal cual, lengüeta y lámina con el mismo peso | hacia −8,5 / −10,3 / −10,6 dB |

## Lo que una medida no resuelve

- Si la blanca «se sigue reconociendo» con cada meseta: lo mido, pero lo juzga el oído.
- Si el clarinete modelado suena a clarinete o a sintetizador con forma de clarinete.
- Si los agudos nuevos distraen de la melodía.
- Cómo suena todo en un teléfono de verdad: nadie lo ha probado en un aparato físico.

## Segundo informe (26 de diciembre): quién golpea, quién respira

Raúl: «Contrástalos con el informe anterior antes de aplicarlos.» Astra, en el propio
informe: revisar el estado de las voces antes de aplicar nada, aplicar por evento musical y
nunca por segundos de reloj, volver a ganancia unitaria al final, no tocar la partitura ni
el máster y «no acumular a ciegas las propuestas anteriores».

### Lo que aporta

- **La elección de Astra para el planeta es su segunda pasada.** «Al jugador le dejaría el
  punto luminoso de la primera versión. Cuando el mundo le contesta, una voz toma aire y una
  segunda voz toca algo pequeño y duro.» Cada voz tiene su propia clase de gesto: el jugador
  golpea, la memoria respira y la figura golpea pequeño.
- **La respuesta recibe sitio.** Durante los dos compases en que el mundo contesta, el suelo
  se retira sin que se pierda el pulso. En su prueba los graves bajan 6,5 dB, 250–500 Hz se
  mueve 0,4 dB y la sonoridad cambia 0,1 LU.
- **El brillo es un acontecimiento.** En «Mr. Handagote» dos pasajes vecinos tienen la misma
  sonoridad (−20,8 y −20,7 LUFS) y el aire de 5–16 kHz baja 18,4 dB entre ellos. «Una
  ecualización brillante fija borraría ese gesto.» La pieza recorre 11,6 LU; nuestras
  canciones, unos 3.
- **Cuándo cede el acompañamiento.** En Strahov el subgrave desaparece quince segundos
  mientras el cuerpo de la figura cambia menos de 1 dB, y vuelve más profundo y más largo.
- **Componer la salida.** Al cortar el conjunto queda vivo un solo hilo cerca de 2,5 kHz. Es
  una fuente que sigue sonando, no sala: reflexiones cortas durante la partida y una cola
  más larga únicamente al terminar.
- **Sin bruma por defecto.** No encontró una repetición que justifique un delay fijo y «no
  conviene añadir un granulador o cinta por defecto». Lo que sí oye es un mecanismo regular.

### Dónde el segundo informe corrige al primero

El segundo está probado de oído; el primero, salvo sus ocho primeros ajustes, no. Donde
discrepan sigo el segundo.

| Tema | Día 25 | Día 26 | Qué hago |
|---|---|---|---|
| Ataque de la memoria cuando contesta sola | Ajuste 13: 18 ms | 58 ms, «que el golpe de la figura quede delante del tono» | 58 ms en la respuesta. Como sombra bajo el jugador conserva los 42 ms del ajuste 13, sin probar. |
| Nivel de la figura en la respuesta | Ajuste 17: bajarla de 0,10 a 0,073 | Subirla a 0,115 con el golpe nuevo; «la bajada a 0,073 queda fuera de esta prueba» | La figura está presente en la respuesta. El ajuste 17 queda retirado; el 18 (figura muy baja en los huecos de la melodía) no cambia. |
| Corazón | Ajuste 24: bajar 1,7 dB el componente de 460 a 250 Hz | En la respuesta, bajar 9 dB el barrido grave y conservar entero ese componente | En la respuesta, lo probado. Fuera de ella el ajuste 24 queda como ensayo: se mide antes de recortar lo que oye el teléfono. |
| Campanas | Ajustes 22–23: parcial 2,76 más fuerte y un parcial efímero a 4,17 | «Mantener los dos componentes actuales, sin añadir otra campana» | El 22 es pequeño y se queda; el 23 no va activado por defecto. Ninguna campana nueva. |
| Sala | Ajustes 30–31: quizá una cola difusa de 0,52 / 0,83 / 0,43 s | Solo las paredes de 31 y 47 ms, envío 0,10; cola más larga solo al terminar | En la partida, las paredes. La cola difusa queda como ensayo de una sola alternativa (A), baja. |
| Eco | Ajustes 27–28: el transitorio de octava al final de frase | Conserva el principio; en la prueba la figura no fue al eco | Como 27–28. Si una alternativa manda la figura al eco, lo declara como no probado por Astra. |
| Aire sobre 5 kHz | Ajuste 26: meta global de −36 a −32 dB | El agudo debe aparecer y desaparecer con el material | La meta global queda como promedio y se añade la medida frase a frase: 10 dB o más entre la frase más desnuda y la más brillante. |

Son compatibles y se aplican los dos: el bajo con meseta 0,32 (ajustes 15–16) y su bus a
−12 dB en la respuesta; el colchón con sus leyes (19–21) y −3 dB en la respuesta; el aire de
la melodía a 3100 Hz al entrar la nota (8) y el de la memoria a 2700 Hz, que permanece.

### Los 16 ajustes en la banda nueva

| N.º | Ajuste de Astra | Dónde cae |
|---:|---|---|
| 1 | Memoria: ataque 20 → 58 ms | Estado «respuesta» de la memoria. La nota sigue empezando en su tiempo; solo sube más despacio. |
| 2 | Memoria: parciales impares [1, 0,115, 0,32, 0,045, 0,15, 0,025, 0,062, 0,015, 0,025] | En un viento modelado, su equivalente: color más oscuro e impar, medido contra los armónicos que Astra da del clarinete bajo. |
| 3 | Memoria: brillo 9 × f0 al atacar y 5,2 al estabilizarse | Brillo de entrada y de reposo del estado «respuesta». |
| 4 | Memoria: meseta 0,6 → 0,53, constante 100 ms | La memoria sostiene; el jugador se retira. Es lo que separa los dos gestos. |
| 5–7 | Memoria: aire [2700 Hz, Q 0,86], pico 0,14, envolvente [12, 125, 0,18, 45] ms | Parte de aire de la capa sostenida, que termina con la nota. Remedio previsto y apagado: menos aire en las notas intermedias. |
| 8–10 | Figura: cuerpo de seno, ganancia 0,115, pico a 6 ms y fin a 235 ms | Capa de golpe de la figura: cuerpo, parciales y ruido de contacto. |
| 11 | Figura: parcial inarmónico [4,07×, 0,017, 2 ms, 90 ms] | Parcial del golpe. Se comprueba que no dura lo bastante para oírse como otra nota. |
| 12 | Figura: ruido de contacto [2650 Hz, Q 1,15, 0,023, 2 ms, 40 ms] | Ruido del golpe, del ruido compartido. |
| 13 | Bajo: −12 dB en la respuesta | Escena de respuesta: ganancia por papel, rampas de 90 ms al entrar y 55 ms al salir, por evento. |
| 14 | Corazón: −9 dB el barrido grave, el componente alto entero | El corazón se parte en dos con niveles propios. |
| 15 | Toque corto: −5 dB en la respuesta | Escena de respuesta. |
| 16 | Colchón: −3 dB en la respuesta, sin cerrarlo | Escena de respuesta. |

Astra probó solo la primera respuesta. Aplicarlo a todas las respuestas de la canción es
decisión mía y se dirá así en la ficha técnica.

### Las tres alternativas tras el segundo informe

Las mismas notas en las tres. Comparten el principio y se diferencian en qué instrumentos lo
hacen y hasta dónde llega cada una. La C pasa a ser el camino que Astra eligió, rehecho con
los instrumentos modelados. La B deja de llamarse «y cinta»: sin cinta ni polvo por defecto,
su máquina es un mecanismo que se puede contar.

| | Dirección | El jugador | La memoria en la respuesta | La figura | El hueco de la respuesta |
|---|---|---|---|---|---|
| A | Banda de cámara | Golpe suave de madera y cuerpo de clarinete, meseta hacia 0,40 | Dos cañas en dos registros, como en la referencia: clarinete con aire y clarinete bajo una octava abajo | Madera corta y seca (marimba) | Los valores de Astra |
| B | Caja de música y mecanismo | La lengüeta de metal es la nota, la caña solo su sombra; el golpe va al eco | Un órgano de lengüetas: el soplo de un fuelle, con ataque lento y aire | Lengüeta de caja de música con su tic | Más hondo: el mecanismo solo lleva la cuenta |
| C | Orgánico y mecánico | La prueba B de Astra tal cual, con caña y lámina | La prueba de Astra tal cual: clarinete con su ataque, sus parciales, su brillo y su aire | La prueba de Astra tal cual: cuerpo redondo, punto a 4,07, ruido de contacto | Los valores de Astra exactos |

### Las mediciones de Astra

[2026-12-26-floex/mediciones.json](2026-12-26-floex/mediciones.json) llegó después de los dos
informes. Los audios (`comparacion.mp3`, `audio/`) y `escucha.html` no están en la rama; no
los necesito, porque no oigo.

**Precisa el objetivo de la respuesta.** Astra mide tres ventanas musicales de dos compases:
los dos anteriores a la respuesta, la respuesta y los dos siguientes. Diferencia entre la
respuesta y los dos compases anteriores, en dB por banda, con el archivo ya corregido por
Astra (`f3a358c`):

| Toma | 20–60 | 60–250 | 250–500 | 500–2k | 2–5k | 5–16k Hz | LUFS | Pico real | Con paso alto de 300 Hz |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Base (lo que fallaba) | −0,2 | −0,1 | +0,2 | +0,3 | −11,4 | −10,6 | 0,0 | −2,2 | −0,1 |
| Solo timbre | −0,2 | −0,1 | +1,0 | +0,5 | +3,6 | +2,8 | +0,7 | −2,3 | +0,7 |
| Solo hueco | −10,6 | −6,5 | −0,4 | 0,0 | −12,8 | −10,8 | −1,1 | −6,5 | −0,7 |
| Juntas (su elección) | −10,7 | −6,5 | +0,6 | +0,1 | +3,5 | +2,8 | −0,3 | −6,8 | +0,3 |

Lo que se lee ahí:

- **La respuesta antigua era opaca, no solo estaba tapada.** Al contestar la memoria, la
  presencia caía 11,4 dB respecto a la frase del jugador. Los «14,9 dB de presencia» del
  informe se miden contra esa base. La meta es una respuesta cuya presencia y cuyo aire
  queden un poco por encima de la frase anterior (+3,5 y +2,8 dB): ni opaca ni mucho más
  brillante que el jugador.
- **El suelo se retira 10,7 dB bajo 60 Hz y 6,5 dB entre 60 y 250 Hz**, y el cuerpo de la
  música (250 Hz–2 kHz) no se mueve.
- **En el teléfono no se pierde nada:** con el paso alto, la respuesta suena 0,3 LU más
  fuerte que la frase anterior. Con el hueco solo perdería 0,7 LU y con el timbre solo
  ganaría 0,7 LU en todas partes: los dos cambios se compensan.
- **Antes y después nada cambia.** Las cuatro tomas miden lo mismo en los dos compases
  anteriores (−30,17 dBFS entre 60 y 250 Hz) y en los dos siguientes.

**La observación que Astra confirmó.** En la primera exportación del JSON las tomas con hueco
aparecían 1,3 dB más bajas en graves antes de la respuesta, algo que una rampa de 90 ms no
podía explicar. Era un error de ventana en la exportación, ya corregido. Queda como regla de
nuestra banda: los dos compases anteriores y los dos siguientes a cada respuesta se miden
con la escena activada y sin ella, y deben coincidir.

**Cuánto se mueve la referencia.** En «Mr. Handagote», entre secciones vecinas de la misma
sonoridad el aire aparece y desaparece entre 17 y 24 dB. Las dos secciones desnudas son
aquellas en las que hay una voz que seguir: el hueco de 0:40 y las dos cañas de 2:02. La
sonoridad crece 12 LU desde el comienzo hasta el tramo más denso, que llega al final. Los
graves quedan siempre en el centro y el aire es la banda ancha.

**Qué añado a la entrega.** Cada alternativa llevará un `mediciones-claude.json` con las
mismas claves y unidades que el de Astra: la canción entera, frase por frase, y las tres
ventanas de cada respuesta.
