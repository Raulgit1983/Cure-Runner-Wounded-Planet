# Escucha de Vuelta al planeta
**Raúl Capote · Juego de Mateo · 25 de diciembre de 2026**

[Reproductor local](escucha.html) · [Comparación de 37,5 segundos](audio/comparacion.mp3) · [Cambios en JSON](cambios.json) · [Mediciones](mediciones.json)

## Lo primero que escucharía

En la primera versión, cada toque del jugador deja una pregunta en el aire. La octava se apaga, se oye la figura que corría por debajo y vuelve un eco pequeño. En la nueva, el tono se queda tan presente que cuesta seguir lo que responde el mundo. Se aprecia desde **0:26** en las tres tomas del planeta.

| Desde | Toma | Qué seguir | A los 110 ms | A los 210 ms | A los 410 ms |
|---|---|---|---:|---:|---:|
| 0:00,00 | [N0 · primer diciembre](audio/N0.mp3) | Separación entre golpe y eco | −11,4 | −22,6 | −14,0 |
| 0:12,75 | [A · planeta del viaje](audio/N1.mp3) | Cuánto dura el cuerpo en primer plano | −2,6 | −3,3 | −3,8 |
| 0:25,50 | [B · prueba de timbre](audio/B1.mp3) | Si se sigue contando el valor de la nota cuando baja su cuerpo | −8,5 | −10,3 | −10,6 |

Los tres fragmentos empiezan en 0:26 de sus tomas y duran 12 s. Sonoridades decodificadas de −22,3 / −22,2 / −22,3 LUFS. A y B tienen los mismos 147 eventos de melodía, alturas, duraciones y tiempos. N0 tiene su propio arreglo. Las caídas de la tabla son medianas en dB de la pista de melodía completa, en ventanas RMS de 35 ms respecto a la que comienza a 6 ms. Se utilizaron 58, 96 y 96 ataques separados del siguiente por 480 ms o más. El repunte de N0 coincide con el retorno de su eco. Incluye la cola de notas previas.

**Probaría el gesto de N0 con la duración escrita del viaje.** B permite juzgar ese compromiso. La octava y el chasquido reaparecen, el sonido sostenido se retira y aún se reconoce una blanca. En B sigue faltando parte del movimiento entre notas que tenía N0. La armonía de N1 sigue siendo diatónica. La vuelta al color pentatónico que pidió Raúl requiere una decisión de partitura aparte de esta prueba de timbre.

## Qué se pudo comprobar

| Tipo | Alcance |
|---|---|
| Escucha | Pasajes seleccionados de cada referencia local y de los renders, con atención a transiciones, ataques y cierres. Se midió toda la duración de cada archivo indicado. |
| Fuentes del juego | [Primer pase 3D, 3008149](https://github.com/Raulgit1983/Cure-Runner-Wounded-Planet/tree/3008149305b0ae0800334593c42e6ca1e7b722d2/src/planet3d/audio) y [viaje de diciembre, 199a266](https://github.com/Raulgit1983/Cure-Runner-Wounded-Planet/tree/199a26602abee92623f55c309b1b5c99bed19c89/src/planet3d/audio). Se comprobó el contenido con los identificadores de archivo de GitHub. La copia local de septiembre se mantuvo intacta. |
| N0 | Síntesis y partitura del primer pase. Simulación local de la primera partida con semilla 7, piloto del proyecto, entrada de 5 s y cierre hasta la tarjeta. Se excluyeron los efectos de salto de la capa general. Puede diferir de la partida escuchada por Raúl. |
| N1–N5 | Render de prueba del proyecto en Chrome 159, Web Audio a 44,1 kHz, simulación a 60 pasos/s y sonido programado a 30 cuadros/s. Pistas por separado con los controles de mezcla del proyecto. N4 se corta en el inicio del final, a 29,492 s. N5 es el resto de esa misma toma. Los 4 s de salida de la prueba siguen contando el corazón. |
| Precisión | Los controles programados son datos de código. Registro, transitorios y modulación de los discos son indicios de mezcla. Un estéreo comercial impide separar con certeza soplo, micrófonos, vibrato por instrumento, saturación, envío y RT60. «ND» indica que el dato no se puede aislar. Los valores propuestos son ajustes de prueba. |
| Material | La carpeta contiene exclusivamente audio del juego. Ninguna grabación externa, patrón o melodía de las referencias se incorporó al juego ni a la prueba B. |

## 1 · Referencias

### R1 · Floex, *Forget-me-not* · Zorya

**6:53,2.** Pulso de trabajo de 105 bpm, coincidente con la etiqueta del archivo y con el análisis de ataques. Lectura probable en 4/4, con subdivisión que admite también una pulsación de 70. Centro en fa. La etiqueta indica fa menor, aunque el perfil agregado también da peso al modo mayor. Dejaría abierto el modo exacto.

| Intervalo aproximado | Entra, se retira o cambia de función | Qué medir o escuchar |
|---|---|---|
| 0:00–0:18 | Teclas redondas y golpes agudos separados. Crepita el fondo. | Muy poca base grave. S/M de −1,0 dB. Hay espacio entre el ataque brillante y el estrato opaco. |
| 0:18–0:47 | Aparece una línea baja de lengüeta con arrastre de altura. Siguen las teclas detrás. | En 0:19–0:44 destacan 154–262 Hz y una fuerte familia de parciales. El registro grave parece casi frotado. |
| 0:47–0:55 | Metal agudo y una subida de ruido anticipan el cambio. | La entrada de aire precede a la de la base. |
| 0:55–1:31 | Entran pulso y grave centrados. La lengüeta sube, se corta y vuelve a ligar. | S/M de −10,8 dB. La electrónica ya lleva ritmo propio. |
| 1:31–1:52 | Se retira la voz principal. Quedan golpes secos, crujido granular y un bajo con huecos. | El gesto ruidoso se entiende sin doblar cada nota de la línea. |
| 1:52–2:34 | Figura corta de teclado o cuerda pulsada, golpes de madera y capas sostenidas crecientes. | La zona 60–250 Hz llega a −1,6 dB del total entre 1:36 y 2:20. |
| 2:34–3:08 | Reaparece la lengüeta por encima del acompañamiento, con sonidos ásperos entre frases. | El centro se mantiene compacto. S/M de −18,7 dB entre 2:20 y 3:04. |
| 3:08–3:48 | Regresan los ataques altos iniciales y la respuesta del viento. | Se abre la imagen. S/M de −12,8 dB entre 3:04 y 3:46. |
| 3:48–5:04 | Crecen las líneas sostenidas, de color de cuerda y voz, sobre el pulso. | Entre 3:48 y 5:01 la presencia llega a −14,3 dB y S/M a −7,1 dB. |
| 5:04–6:20 | Cede el pulso grave. La voz cantada y los fondos armónicos pasan delante. | Entre 5:08 y 6:17 el sub cae a −20,4 dB. Quedan un plano vocal y pequeñas respuestas altas. |
| 6:20–6:53 | Se retira la voz. Teclado deformado y cola filtrada. | El último gesto se disuelve desde aproximadamente 6:44. |

| Fuente probable | Registro y papel | Ataque, sostén y salida | Brillo y posición |
|---|---|---|---|
| Teclas / lámina | 348–699 Hz dominantes al principio. Figura y memoria | Percusión breve, resonancias superpuestas. Duración aislada ND | H2 ≈ −12 y H3 ≈ −21 dB. Cresta tonal algo a la derecha, D/I +2,5 dB. |
| Lengüeta grave, posible clarinete bajo | 154–262 Hz. Primer plano | Subida aparente de 75 ms en dos casos. Oscilación candidata de 5 Hz y ±4,4 cents en tramos estables. Caída aparente de 14 dB en 0,9 s, tres casos | H2/H3/H5/H9 ≈ −9/−7/−15/−27 dB. D/I −2,5 dB. La fricción se oye al cambiar de altura. |
| Lengüeta media | 264–466 Hz entre 0:57 y 1:30. Melodía | Articulación corta alternada con ligaduras. Indicio de 5,8 Hz y ±7,8 cents en solo dos ventanas. Inicio exacto del vibrato ND | H3 ≈ −14, H7 ≈ −33 dB. D/I +0,4 dB. El cambio frente al registro grave también incluye otro arreglo. |
| Bajo electrónico y golpe | 58–92 Hz. Base | Sostén grave bajo ataques rápidos. Resonancia del golpe por separado ND | El sub tiene S/M −24,6 dB. La energía se concentra en el centro. |
| Figura pulsada | 233–415 Hz. Contrapunto | Subida aparente mediana 50 ms, 13 casos. Caída de 14 dB en unos 505 ms | H2/H3 ≈ −23/−21 dB. D/I +1,3 dB. |
| Cuerdas o capas sostenidas y voz | 350–839 Hz en el crecimiento. 261–521 Hz en el tramo vocal | Entradas que se solapan y se abren. No se puede separar el arco de un sintetizador o del coro | En el tramo vocal, D/I −3 dB en las crestas y S/M −5,8 dB en la mezcla. |
| Ruido, metal y percusión | Tictac, grano, golpes y arrastres. 2–16 kHz | A veces anticipan una sección y a veces llevan el pulso. Sin identificación fiable de algoritmo granular ni cinta | El aire pasa de −34,8 dB al inicio a −25,0 dB entre 1:36 y 2:20. |

**Espacio.** El registro grave se mantiene en el centro mientras se abre y se cierra la capa alta. En la cola de 6:44 a 6:49, el nivel por bloques de 100 ms cae aproximadamente 17, 13 y 13 dB en los primeros 1,2 s en graves, medios y agudos. La caída posterior es irregular. Se oyen restos de la fuente y el procesamiento de salida. Extrapolar un RT60 de sala desde ese fundido daría una falsa precisión. Retardo previo, feedback, filtro exacto y niveles individuales respecto a la melodía quedan ND.

### R2 · Floex, *Zorya Polunochnaya* · Zorya

**3:03,2.** Centro inicial compatible con mi menor. Etiqueta de 136 bpm, con coincidencia débil en los ataques iniciales y fraseo flexible. A partir de 1:05 se percibe una textura sostenida. Ni el compás ni un tempo constante para toda la pieza quedan establecidos. La repetición de envolvente en torno a 1,17 s en el fondo no basta para asignar un nuevo compás.

| Intervalo aproximado | Cambio de plano | Medida |
|---|---|---|
| 0:00–0:20 | Instrumento de tecla o cuerda percutida, íntimo y amortiguado. Se oyen pequeños ruidos de mecanismo en los huecos. | 250–500 Hz a −1,2 dB y presencia a −47,0 dB. |
| 0:20–0:26 | Dos destellos metálicos aislados. Cae el cuerpo de la nota anterior. | Foco estrecho cerca de 4,01 kHz. Presencia a −20,6 dB en 0:21–0:26. |
| 0:26–0:40 | Vuelve el sonido redondo. Se oye el ruido del gesto junto a notas largas. | S/M de −0,9 dB entre 0:28 y 0:40. |
| 0:40–1:05 | Aparece un fondo más largo que la tecla y se abre un registro superior. | S/M +0,3 dB. Energía en 500 Hz–2 kHz a −7,8 dB en 0:40–1:04. |
| 1:05–1:26 | Desaparecen las articulaciones claras. Queda una corriente grave con ruido. | RMS de mezcla de −18,3 a −36,2 dBFS entre 0:40–1:04 y 1:10–1:26. |
| 1:26–2:15 | Vuelven a crecer armónicos largos, siseo y resonancias. | En 1:36–2:16 suben unos 6 dB RMS desde el tramo anterior. |
| 2:15–2:45 | Fondo casi coral y eventos lejanos, algunos de carácter vocal. | Predomina una cresta en torno a 275 Hz. S/M aproximado de −1,1 dB. |
| 2:45–3:03 | Fundido de la textura completa. | Se pierden unos 30 dB entre los bloques de 2:45 y 2:55. |

| Fuente probable | Registro y papel | Ataque, sostén y salida | Color y posición |
|---|---|---|---|
| Tecla amortiguada | 196–492 Hz. Voz principal y bajo implícito | Subida aparente de 50–55 ms, ocho casos entre dos tramos. Caída de 14 dB en 770–810 ms. No destaca un vibrato regular | H2 ≈ −14 a −15 dB. H3 ≈ −30 a −34 dB. A partir de H4 cae por debajo de −40 dB. D/I entre −3 y −4,2 dB en las crestas. |
| Metal | Foco a 4,01 kHz. Puntuación | Dos subidas aparentes de unos 30 ms, caída de 14 dB en 180 ms. La resolución temporal limita el ataque real | D/I +2,3 dB, hacia el lado opuesto de la tecla. |
| Fondo de aire y armónicos | 184–438 Hz, con una cresta persistente posterior cerca de 275 Hz. Textura | Se transforma durante decenas de segundos. Hay fluctuación local de altura y energía, sin prueba de un vibrato instrumental | Anchura alta. La textura llega a ser el primer plano al desaparecer la tecla. |

**Espacio.** El contraste de planos es más informativo que el brillo medio. A igual nivel de las dos salidas, el plegado mono pierde 2,6 dB de energía global. El detalle del fondo puede perder más. El final es un fundido de material sostenido, insuficiente para deducir RT60, predelay o eco discreto. No se reconoce con seguridad un tratamiento de cinta.

### R3 · *Floex Hollar Room DJ Set* · tramo local 33:00–36:00

**Solo referencia de mezcla.** La etiqueta de procedencia del FLAC identifica otra sesión, distinta de Strahov. Se eligieron estos tres minutos porque la voz, el grave y la transición de percusión cambian de función varias veces. No se atribuye la composición de los cortes al DJ. Pulso muy estable próximo a 126 bpm, 4/4 probable. El análisis tonal cambia durante la transición y no sostiene una tonalidad global única.

| Tiempo del FLAC | Qué se oye | Dato de mezcla |
|---|---|---|
| 33:00–33:25 | Voz cantada, pulso, metal alto y acorde | Sub y grave a −4,9 dB cada uno. |
| 33:25–34:08 | La voz se despeja. Unos golpes cortos responden sobre el grave. | En 33:33–34:08 S/M −9,5 dB. La zona de 500 Hz–2 kHz está a −6,1 dB. |
| 34:08–34:38 | Desciende el sub, crece la parte armónica y vuelve el empuje. | En 34:10–34:35 el sub cae a −11,2 dB. |
| 34:38–35:10 | Voz recortada y percusión con una base más centrada | En 34:39–35:09 el sub vuelve a −5,2 dB y los medios quedan a −12 dB. |
| 35:10–35:30 | Redobles secos y ruido, la base se aparta | En 35:15–35:27 los medios pasan a −5,9 dB. |
| 35:30–36:00 | Quedan pulso y bajo. Se retira gran parte del contenido medio. | En 35:32–36:00 S/M −15,5 dB y medios −16,4 dB. |

| Fuente | Registro y función | Envolvente y posición |
|---|---|---|
| Golpe y bajo | 42–99 Hz dominantes. Base electrónica | Subida aparente de 40–100 ms y caída de 14 dB en 280–295 ms según tramo. Sub S/M −23,8 dB. |
| Voz y acordes | 219–351 Hz en el pasaje vocal. 290–592 Hz en la subida | En el pasaje vocal, D/I −0,6 dB en la cresta. El acompañamiento impide deducir un vibrato o nivel vocal aislado. |
| Percusión y recortes | 352–960 Hz en el cuerpo del redoble. Brillo en 5–16 kHz | Caída aparente de 14 dB en 270 ms en el redoble. Aire S/M −2,7 dB en los tres minutos. |

**Aplicación.** En esta mezcla se percibe un regreso del grave de 6 dB porque antes se retiró. En el juego probaría un hueco de acompañamiento antes de la respuesta en lugar de aumentar el volumen general. La sesión sirve para juzgar el contraste. En este recorte sin cola limpia quedan ND el RT60, los retardos de mezcla independientes del tempo y la saturación.

### Dos referencias de interpretación

| Referencia elegida por Raúl | Fuente y alcance |
|---|---|
| R4 · [Floex Ensemble, Mr. Handagote feat. robot Josef](https://www.youtube.com/watch?v=Nzrq6J_ZacI) | El canal oficial acredita clarinete, electrónica, clarinete bajo, vibráfono, violín, viola, violonchelo y percusión robótica. Arreglo de Jan Šikl. La propuesta distingue lengüeta, lámina, cuerda y mecanismo. Es una lectura de los créditos. Falta oír el archivo de esta actuación para atribuir entradas y parámetros. |
| R5 · [DJ Floex feat. Robot Josef, Strahov Stadium · 34:36](https://www.youtube.com/watch?v=wewpEAzLqdM&t=2076s) | Punto exacto indicado por Raúl. Se ha identificado el vídeo y reservado ese minuto. Sin audio local de la actuación, las cifras del FLAC de Hollar Room no se pueden trasladar a este concierto. |

## 2 · Las canciones del juego

### Medidas comunes

**Dinámica y espacio.** LUFS integrados, rango de sonoridad LRA en LU, pico verdadero en dBTP y cresta en dB. El último dato es la pérdida de potencia al plegar a mono. N0–N5 y B se midieron en PCM antes de igualar los archivos de escucha.

| Toma | Dur. s | LUFS | LRA | dBTP | Cresta | Corr. I/D | S/M dB | Mono dB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| R1 | 413,2 | −7,9 | 8,8 | 0,3 | 10,1 | 0,783 | −9,1 | −0,5 |
| R2 | 183,2 | −19,4 | 19,7 | −0,8 | 22,3 | 0,112 | −1,0 | −2,6 |
| R3 | 180,0 | −15,7 | 3,5 | −0,4 | 16,6 | 0,859 | −11,2 | −0,3 |
| N0 | 91,8 | −21,3 | 3,0 | −4,1 | 19,1 | mono | sin lateral | 0,0 |
| N1 | 117,8 | −19,1 | 2,9 | −5,8 | 15,9 | mono | sin lateral | 0,0 |
| B1 | 117,8 | −21,0 | 2,5 | −5,6 | 17,8 | mono | sin lateral | 0,0 |
| N2 | 98,7 | −19,6 | 2,4 | −5,9 | 16,6 | mono | sin lateral | 0,0 |
| N3 | 117,3 | −19,2 | 2,9 | −6,1 | 15,8 | mono | sin lateral | 0,0 |
| N4 | 29,5 | −23,6 | 4,1 | −8,8 | 17,1 | mono | sin lateral | 0,0 |
| N5 | 27,3 | −18,7 | 3,1 | −6,3 | 15,3 | mono | sin lateral | 0,0 |

**Balance tonal.** Energía de cada banda en dB respecto de la energía total entre 20 Hz y 16 kHz. Un número más próximo a cero implica mayor participación. Son sumas de potencia en bandas de distinto ancho. No son posiciones del ecualizador.

| Toma | 20–60 | 60–250 | 250–500 | 500–2k | 2–5k | 5–16k Hz |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| R1 | −9,8 | −3,9 | −6,8 | −5,9 | −17,4 | −25,3 |
| R2 | −34,5 | −7,8 | −1,4 | −9,5 | −36,2 | −39,8 |
| R3 | −5,6 | −3,7 | −9,5 | −8,5 | −16,4 | −16,9 |
| N0 | −15,3 | −1,7 | −10,0 | −7,4 | −27,0 | −27,0 |
| N1 | −24,6 | −7,5 | −2,8 | −5,3 | −25,3 | −49,6 |
| B1 | −22,9 | −5,8 | −2,7 | −7,3 | −24,3 | −42,6 |
| N2 | −25,6 | −7,4 | −5,1 | −3,1 | −17,7 | −49,3 |
| N3 | −25,9 | −7,2 | −2,7 | −5,7 | −25,1 | −49,5 |
| N4 | −13,1 | −4,0 | −4,5 | −7,0 | −24,8 | −48,0 |
| N5 | −22,3 | −7,1 | −2,9 | −5,4 | −23,4 | −45,0 |

**Lectura para mezcla.** N1 concentra aproximadamente el 82 % de la energía entre 250 Hz y 2 kHz. En 5–16 kHz hay **22,6 dB menos de proporción de energía que en N0**. El sonido de N0 incluye dos osciladores de percusión por encima de 6 kHz. Un realce global de 22,6 dB amplificaría sobre todo los residuos del colchón de N1. Conviene recuperar el gesto que produce esos agudos. N2 ya tiene 7,6 dB más de presencia que N1. Usaría menos excitación de lámina en las notas altas de la montaña.

**Estéreo por banda.** S/M es la potencia lateral respecto a la central. En el juego se obtuvieron pistas mono y las voces activas comparten salida sin panoramización. En las referencias, el contraste entre el centro grave y los laterales agudos se puede medir.

| Toma | 20–60 | 60–250 | 250–500 | 500–2k | 2–5k | 5–16k Hz |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| R1 | −24,6 | −21,1 | −7,1 | −4,6 | −4,3 | −6,1 |
| R2 | −2,0 | −8,6 | −0,0 | 1,3 | −1,3 | −0,9 |
| R3 | −23,8 | −15,8 | −7,8 | −5,5 | −6,7 | −2,7 |

### Forma y entradas

Los tiempos son locales a cada toma. Las letras indican grupos de frases del proyecto. Las respuestas de memoria dependen de la partida. Los momentos de entrada proceden del reloj de audio y de la pista aislada. Una cola puede seguir después de la última articulación.

| Toma | Pulso, compás y modo | Recorrido |
|---|---|---|
| [N0](audio/N0.mp3) · primer planeta | 112 → 120 → 130 bpm. Freno y 96 al final. 4/4. Do mayor pentatónico | 0:00 inicio y colchón, 0:05 empieza el recorrido, 0:07,5 primera pulsación. Cambios de movimiento a 0:32,15 y 0:48,15. Freno desde 1:22,63. Coda desde 1:23,35 hasta 1:31,75. |
| [N1](audio/N1.mp3) · planeta | 112 bpm, 4/4, do mayor diatónico | 0:02,14 A · 0:19,29 respuesta · 0:23,57 B · 0:40,71 respuesta · 0:45 variación A · 1:02,14 respuesta · 1:06,43 B y regreso · 1:32,14 salida · 1:36,62 tema de cierre · 1:53,76 cola. |
| [N2](audio/N2.mp3) · montaña | 120 bpm, 3/4, fa lidio | 0:01,50 A · 0:13,50 respuesta · 0:16,50 C · 0:28,50 respuesta · 0:31,50 B · 0:43,50 respuesta · 0:46,50 variación A · 0:58,50 respuesta · 1:01,50 regreso · 1:19,50 salida · 1:22,69 cierre · 1:34,69 cola. |
| [N3](audio/N3.mp3) · bosque | 104 bpm, 4/4, re dórico | 0:02,31 A · 0:20,77 respuesta · 0:25,38 C · 0:43,85 respuesta · 0:48,46 B · 1:06,92 respuesta · 1:11,54 variación · 1:30 salida · 1:34,81 cierre · 1:53,27 cola. |
| [N4](audio/N4.mp3) · criatura | 97,96 bpm, 4/4, mi frigio | Seis ciclos de unos 4,90 s. Las entradas del jugador ocurren hacia 0:02,98 / 0:07,88 / 0:12,78 / 0:17,68 / 0:22,58 / 0:27,48. Cada vuelta recuerda más. A 0:29,49 empieza N5. |
| [N5](audio/N5.mp3) · final | 97,96 bpm. 38 negras. Cambia el compás, se conserva la negra | 0:00 planeta · 0:04,90 montaña en 3/4 · 0:08,58 bosque · 0:13,48 criatura · 0:18,38 regreso del planeta · 0:20,83 campanas · 0:23,28 cierre y 4 s de salida. |

| Toma | Instrumentos que se suman y se retiran |
|---|---|
| N0 | Colchón y corazón desde el arranque. Bajo 0:11,5, tictac 0:15,8, figura 0:22,2, palmas 0:40,65 y campanas 0:42,15. Se van palmas hacia 1:21,9, tictac y bajo hacia 1:22,7 y figura hacia 1:23,5. La coda deja el corazón, las campanas y el colchón. |
| N1 | Latido al arranque. Colchón 0:05,35, bajo 0:08,57 y toque 0:14,46. Memoria y figura en las tres respuestas. La sombra vuelve desde 0:45. Campanas a 1:06,42, 1:33,4 y 1:51,6. Cierra el colchón en 1:32,14 y reabre con el tema a 1:36,62. |
| N2 | Latido, colchón 0:03,50, bajo 0:06, toque 0:09,50. Figura en las cuatro respuestas y en el cierre. La memoria se mantiene mucho más desde 0:43,50. Campanas en 0:46,5, 1:01,5, 1:20,7 y 1:33,2. El colchón se corta en 18 silencios escritos y respira al salir. |
| N3 | Latido, colchón 0:05,76, bajo 0:10,38, toque 0:15,57. Memoria y figura a 0:20,76, 0:43,84, 1:06,92 y en el cierre. Cortes del colchón a 0:28,84 y 0:51,92. Campanas a 0:48,46, 1:11,53, 1:30,8 y 1:51,0. |
| N4 | Latido, primera llamada, colchón 0:03,13, primera memoria 0:04,97, bajo 0:08,03 y toque 0:12,93. Aquí no hay figura ni campanas. Las capas siguen hasta el relevo. |
| N5 | Melodía, memoria una octava por debajo, corazón, bajo, figura y colchón desde el arranque. Toque hacia 0:00,61. El colchón se recoge entre 0:07,96 y 0:08,58. Campanas de 0:20,83 a 0:22,2. La línea cesa hacia 0:23,28, el colchón se extingue hacia 0:24,9 y sigue el pulso. |

### Registro real y nivel de las pistas

Cada casilla indica registro MIDI mínimo–máximo y, tras la barra, dB respecto a la melodía mientras coinciden, redondeados a una décima. Do4 = 60. Las pistas se renderizaron por separado a través del compresor, por lo que las relaciones son aproximadas para la mezcla conjunta. Los ataques secos del corazón y de las palmas elevan su media condicional. Un valor positivo en N0 incluye el tiempo en que la melodía ya se ha apagado y solo resuena su eco.

| Papel | N0 | N1 | N2 | N3 | N4 | N5 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Melodía | 60–81 / 0,0 | 60–72 / 0,0 | 65–79 / 0,0 | 62–74 / 0,0 | 64–72 / 0,0 | 60–72 / 0,0 |
| Memoria | — | 48–72 / −11,5 | 53–79 / −10,8 | 50–69 / −11,7 | 64–71 / −9,8 | 48–60 / −11,3 |
| Bajo | 31–50 / −3,0 | 36–50 / −10,0 | 36–45 / −9,6 | 36–52 / −10,0 | 28–38 / −9,4 | 28–45 / −10,1 |
| Figura | 57–74 / −16,0 | 62–77 / −17,3 | 62–77 / −17,1 | 62–76 / −17,2 | — | 62–77 / −17,4 |
| Colchón | 50–62 / 2,9 | 50–60 / −9,3 | 50–60 / −8,7 | 50–60 / −9,2 | 50–59 / −8,4 | 50–60 / −8,0 |
| Campanas | 84–86 / −12,0 | 72–84 / −12,2 | 77–89 / −12,3 | 74–86 / −13,6 | — | 72–84 / −11,1 |
| Corazón | 33–36 / 2,1 | −7,7 | −6,8 | −7,5 | −9,1 | −7,8 |
| Toque o tictac | −17,9 | −19,8 | −17,9 | −20,0 | −19,2 | −20,5 |
| Palma | −12,0 | — | — | — | — | — |

En N0 el corazón emplea alturas de control MIDI 33 y 36 para barridos, el colchón abarca 50–62 y la línea de cierre llega a 88. La pista de coda combina campana, refuerzo y acorde. Apenas coincide con la melodía de juego y por eso se omite su relación en dB. Las señales de error y protección no intervinieron en estas partidas. El sintetizador pone el sonido directo en el centro y no emplea grabaciones.

### Qué conserva N0

| Papel | Cómo funciona el timbre en la primera versión |
|---|---|
| Melodía | Triángulo con ataque de 4 ms y caída exponencial hasta 620 ms. Octava senoidal con 3 ms y 300 ms, nivel −11 dB de ganancia respecto al cuerpo. Destello inarmónico a 5,4 × f0 con ataque de 1 ms, fin a 50 ms y −20 dB. Desde 12 aciertos añade un parcial a 1,5 × f0, −16,5 dB y 400 ms. Sin vibrato ni soplo. |
| Memoria | La realizan el eco de la nota y el crecimiento de capas con la luz. No hay intérprete de memoria independiente. |
| Bajo | Triángulo de ataque 14 ms con octava cuadrada filtrada a 420 Hz. La octava dura el 70 % del cuerpo y está unos 9,1 dB por debajo en ganancia. Las notas duran 0,4–1,4 negras. |
| Figura | Triángulo de 6 ms y 240 ms, con eco. El nivel crece cuando la luz pasa de 0,27 a 0,42. Alterna dos intensidades y atraviesa el acompañamiento. |
| Colchón | Tres pares a −5 y +6 cents. Triángulo abajo y dos sierras arriba. Paso bajo de 240 a 2140 Hz, Q 0,6. Deslizamiento de 90 ms de constante de tiempo. El componente inferior tiene más peso. |
| Campana | Fundamental y componente a 2,76 × f0 de −14 dB de ganancia que dura el 35 %. Ataque de 6 ms. Cuerpo de al menos 1,2 s en el patrón, 1,8 s en la coda. |
| Corazón | Un barrido grave de 90 ms y otro de 50 ms en triángulo. Ataques 4 y 3 ms, fines 260 y 90 ms. El patrón se densifica con la luz. |
| Percusión | Pulsos cuadrados de 6300 y 8210 Hz con paso alto de 6200 Hz, ataque 2 ms y fin 45 ms. La palma son tres golpes a 0, 12 y 26 ms con ataque de 1 ms y duración de 60 ms cada uno. |
| Eco y espacio | 0,75 negras, aproximadamente 402 / 375 / 346 / 469 ms en las cuatro velocidades estables. Envío 0,26, realimentación 0,34 y paso bajo 2100 Hz. Lo reciben cuerpo, octava, refuerzo, figura y campana. Sin reverberación difusa definida. |

### Qué comparten N1–N5 en el código examinado

| Papel | Ataque y excitación | Sostén, brillo y final |
|---|---|---|
| Melodía | Lengüeta sintética de 6 ms. Martillo senoidal a 4 × f0, −15,9 dB de ganancia, ataque 2 ms, fin 90 ms | Seis armónicos, el último a −28 dB antes del filtro. Paso bajo de 9 a 4,5 × f0, con topes 9000/6000 Hz. Meseta 60 %, constante 80 ms. Vibrato solo al superar 800 ms de duración. |
| Memoria | Onda de cuatro parciales. Ataque 20 ms | Meseta 60 %, constante 100 ms y filtro de 6 a 4 × f0. H4 a −26 dB antes del filtro. Comparte vibrato con la melodía. Su ganancia se triplica en respuesta solista. |
| Bajo | Cuerda de nueve parciales, ataque 12 ms | H9 a −20 dB antes del filtro. Paso bajo de 18 a 10 × f0, cuerpo 45 %, constante 320 ms. Duración habitual del 94 % del hueco escrito y sin vibrato. |
| Figura | Triángulo con ataque 5 ms | Cae exponencialmente hasta 0,0001 a los 260 ms. No entra en el eco largo. Solo aparece en respuestas y cierres. |
| Colchón | Tres pares de osciladores a −5 y +6 cents. Apertura con constante 90 ms, unos 198 ms de 10 a 90 % | Cambio de altura con constante 50 ms. Filtro 700–2800 Hz según luz. Cierre rápido de constante 20 ms en silencios y 550 ms al terminar. El batimiento procede de los 11 cents de separación. |
| Campanas | Dos senos con ataque 5 ms. Segundo a 2,76 × f0 y −15 dB de ganancia | El segundo componente vive el 35 % del primero. Duraciones de 1,2, 1,8 o 2,4 s en estas tomas. Las lejanas alimentan el eco con la fundamental abreviada. |
| Corazón | Seno 137→47 Hz en 90 ms, ataque 4 ms. Triángulo 460→250 Hz en 50 ms, ataque 3 ms | Fines a 260 y 100 ms. Mantiene el pulso durante los silencios. |
| Percusión | Toque triangular 760→590 Hz en 30 ms, ataque 2 ms, paso bajo 1600 Hz | Fin 70 ms. Se registraron cero llamadas a brush y a palette. El generador de ruido de instruments/kit.ts todavía no alimenta estas voces. |
| Ecos y sala | Primeras reflexiones a 31 y 47 ms, envío 0,10, realimentación 0,25 y paso bajo común 2400 Hz. Sin predelay añadido | Solo melodía, memoria y campana. El eco largo de campana usa 0,75 negras, envío 0,24, realimentación 0,32 y filtro 2100 Hz. Tiempos estables ≈ 402, 375, 433 y 459 ms. |
| Salida | Ganancia maestra 0,42. Compresor −14 dB, rodilla 14 dB, relación 4 a 1 | Ataque 6 ms y recuperación 200 ms. En N0 la ganancia era 0,5 y el umbral −16 dB. No hay saturador de cinta ni trémolo dedicado. |

**Detalle que cambia la recomendación.** En el código ya existe vibrato de 5 Hz con desviación de frecuencia de 0,32 %, unos ±5,5 cents, desde 320 ms y con rampa de 500 ms. Lo cumplen 40/147 notas de N1, 26/111 de N2, 36/178 de N3, 2/6 de N4 y 8/31 de N5. Añadir otro vibrato uniforme duplicaría ese gesto. El acento actual modifica sobre todo el nivel. B modula además la apertura inicial. La prueba usa ruido blanco previamente calculado con desplazamientos de inicio variables y lo filtra solo durante el ataque. La salida de las voces sostenidas se anticipa un 12 % de la duración escrita, con un máximo de 36 ms. El motor conserva el tiempo de contacto.

**Colas.** Con ganancia de lazo 0,25 cada repetición de pared pierde 12,04 dB. Desde el primer retorno hasta −60 dB corresponden unos 154 y 234 ms en los dos bucles ideales. Son repeticiones discretas con filtro a la salida. No hay tres RT60 de sala medibles en ese diseño. En N0 el eco pierde unos 9,4 dB por repetición y en el viaje unos 9,9 dB antes de la pérdida adicional del filtro. Ambos se sincronizan al tempo. En la revisión 199a266 la ruta de espacio está en voices.ts. No figura un archivo space.ts en esa revisión.

## 3 · Cambios por papel

**Estado de la prueba.** Solo se ha escuchado y medido la variante B, en una copia temporal de la síntesis de N1. Las demás cifras son puntos de partida para ensayos independientes. La fuente original del juego permanece intacta. Las diferencias de timbre entre mundos se prueban conservando la duración de cada figura y el instante del ataque.

| Papel | Lo que se pierde en el viaje | Primer ajuste y comprobación |
|---|---|---|
| Melodía | El cuerpo de lengüeta sostiene casi todo el nivel mientras compite con los demás. En R1 el paso del ataque al sonido ligado es parte de la expresión. | **Probado en B.** Meseta 60→24,5 %, constante 80→49 ms, color más impar, octava y punto de 5,4 × f0 de N0. Aire breve a 3100 Hz. Oír las blancas al inicio y el cierre. |
| Memoria | La sombra tiende a fundirse con el jugador. En R1 la respuesta cambia de plano. | Ataque de sombra 20→42 ms, solista 20→18 ms. Aplazar el vibrato de sombra 90 ms. No atenuar la respuesta cuando queda sola. |
| Bajo | Con nueve armónicos se oye en móvil, pero el cuerpo se extiende sobre los huecos. | Mantener la cuerda. Meseta 45→32 %, constante 320→185 ms. Comprobar el primer golpe del corazón con y sin graves. |
| Figura | N0 la mantenía desde 0:22. En N1 se reserva para respuestas y final. | Recuperarla con ganancia 0,032 en huecos elegibles, solo en una prueba de arreglo. En respuestas con B, bajar el nodo de 0,10 a 0,073 si invade la voz. |
| Colchón | Tres pares muy parecidos en todos los mundos. Falta contraste entre el arranque y la apertura. | Probar apertura de constante 145 ms y filtro 420→2200 Hz. Mantener el cierre corto. Panoramas −0,18 / +0,21 / −0,06. |
| Campanas | El choque y la resonancia se confunden con otras puntas electrónicas. R2 deja que un destello ocupe un hueco. | Volver al nivel 0,018 del segundo componente de N0. Probar otro a 4,17 × f0, ganancia 0,005 y 105 ms. Comparar por separado antes de acumular ambos cambios. |
| Corazón | El segundo golpe cruza la zona de la melodía. Con B queda solo 6,2 dB bajo la melodía en las coincidencias. | Ensayar 0,17→0,14 en el triángulo, unos −1,7 dB de ganancia. Preservar el barrido y la lectura del pulso en silencio. |
| Percusión | N0 tenía un tictac agudo y palmas. El viaje utiliza un toque a 760→590 Hz. | Probar ruido en torno a 6800 Hz, Q 0,8, 2 ms de ataque y 48 ms de duración. Vigilar la banda 5–16 kHz, primero entre −36 y −32 dB relativos, sin llenar los descansos. |
| Ecos | N0 prolonga lo que hace el jugador. N1 prolonga sobre todo el hallazgo de las campanas. | Al final de frase enviar solo la octava inicial a un retorno separado. Envío 0,105, tres cuartos de negra, feedback 0,22 y paso bajo 1800 Hz. Mantener el original de campana. |
| Sala | El centro no cambia aunque aumente la densidad. R1 separa el grave de los detalles laterales. | Abrir las paredes existentes a ±0,34. Si falta profundidad, añadir una cola sintética propia de 18 ms de predelay y RT60 objetivo 0,52 / 0,83 / 0,43 s. Verificarla con un impulso aislado. |

### Una decisión de timbre por mundo

| Mundo | Prueba propuesta | Criterio de aceptación |
|---|---|---|
| N1 | El gesto pulsado de B delante de una lengüeta. Recuperar después el ámbito pentatónico de N0, incluida la armonía de acompañamiento, en una revisión separada de partitura. | Distinguir la duración escrita incluso cuando la nota deja de dominar. Comparar la nueva armonía por separado de la prueba B. |
| N2 | Dar a la punta un carácter de lámina, amortiguada dentro del valor. En un ataque alto emplear un parcial a 3,98 × f0 con ganancia 0,08 y fin a 120 ms. | El cristal se reconoce incluso a bajo volumen y los silencios se siguen contando. |
| N3 | Madera, ruido de llave de 25 ms centrado en 2200 Hz y un final seco en las figuras cortas. | A 104 bpm una semicorchea dura unos 144 ms. Deben distinguirse cuatro inicios aunque se retire la capa de ruido. |
| N4 | Lengüeta más oscura de armónicos impares y respuestas progresivamente más presentes. | Las seis entradas del jugador sobresalen de lo que ya ha reunido. El sonido de los avisos queda libre. |
| N5 | Devolver cada color en los pulsos 0, 8, 14, 22 y 30. Seleccionar el timbre al programar cada evento. | Al escuchar sin imagen se reconocen los cuatro mundos, la vuelta del primero y el paso por el compás de tres. |

### Cómo interpretar B

| Prueba | A | B | Lectura |
|---|---:|---:|---|
| LUFS de la síntesis antes de igualar | −19,1 | −21,0 | B pierde 1,9 LU. Comparar siempre con el volumen igualado. |
| Cresta, dB | 15,9 | 17,8 | Queda más diferencia entre punta y cuerpo. |
| Aire relativo, dB | −49,6 | −42,6 | El aire sube 7 dB sin tocar el ecualizador de salida. Aún no están la percusión de N0 ni el eco de la nota pulsada. |
| Colchón respecto a melodía, dB | −9,3 | −6,6 | Se distingue más. Hay que vigilar la competencia al final del tema. |
| Memoria respecto a melodía, dB | −11,5 | −8,9 | La respuesta tiene más espacio. Conservar su dinámica de solista. |
| LUFS tras paso alto Butterworth de orden 4 a 350 Hz | −21,8 | −24,4 | B pierde 0,7 LU extra por el filtro, descontada la diferencia de partida. Es una prueba de graves limitados. Falta escuchar un teléfono real. |

**Mi lectura de B.** Al primer toque se distingue mejor el punto de contacto. En el cuerpo aún se oye la lengüeta y la música mantiene un carácter más ligado que N0. A partir de 1:06 se oye más colchón. Antes de engordar otra vez la melodía, probaría si hace falta retirar de 1 a 2 dB el colchón solo cuando coinciden las dos voces. El cambio entre A y B agrupa varios ajustes de excitación y envolvente. Para atribuir el efecto a uno de ellos hay que anularlos por separado.

## 4 · Cinco prioridades

1. **Elegir cómo respira la melodía.** Oír A/B desde 0:26 y de nuevo desde 1:36,62. La prioridad es recuperar el hueco que abre N0 sin perder las duraciones escritas.
2. **Hacer audible qué mundo contesta.** Reservar un gesto identificable para cada uno y recuperarlo en N5. Volver a la pentatónica de N0 en la revisión musical de N1, con aprobación de Raúl.
3. **Recuperar detalle en la percusión.** Trabajar la escobilla y las llaves con ruido breve y filtrado. Escuchar el bosque en mono y evitar que el acompañamiento parezca una nota que el jugador debía coger.
4. **Separar la memoria, el bajo y el colchón.** Diferenciar sus tiempos de entrada y salida. Dar sitio al latido y a la respuesta en cada transición antes de aumentar la densidad.
5. **Hacer que el espacio responda al gesto.** Devolver un eco selectivo y dar anchura a los retornos. Mantener grave y ataque en el centro. Verificar silencios, pausa y mono antes de sumar una cola.

## Método y entrega técnica

- **Dinámica.** FFmpeg ebur128 con pico verdadero. Para que las tomas de un canal representen reproducción centrada en dos altavoces se usó dualmono. Un medidor en mono estricto marcará unos 3 LU menos en esas tomas. La cresta es pico de muestra dividido por RMS global. Se incluyen entradas, colas y pausas internas.
- **Espectro y anchura.** PCM de 44,1 kHz, FFT de 8192 muestras, ventana Hann y 50 % de solape. Potencia media de canales. Para la anchura se usaron M = (I + D)/2 y S = (I − D)/2. Correlación lineal de muestras. El plegado indica el nivel RMS de M respecto a la media energética de I y D.
- **Referencias.** Escucha por fragmentos, etiquetas del archivo, autocorrelación del flujo espectral y perfiles tonales agregados. Los tiempos de entrada de los discos son aproximados. Los registros son percentiles 10–90 de la cresta dominante en ventanas seleccionadas, no tesituras completas. Hn compara la energía en n veces la cresta con la propia cresta. Pueden coincidir otros instrumentos. D/I indica diferencia de canales en esa cresta, no posición del potenciómetro.
- **Ataques de los discos.** Envolvente espectral centrada en la banda elegida, ventana de 4096 muestras, salto de 10 ms y medida del 20 al 80 % en ataques separados. Una ventana de unos 93 ms suaviza los golpes cortos. La caída de 14 dB se mide hasta un quinto de la amplitud. Para la modulación se buscaron tramos estables de 800 ms y se retiró la deriva lineal. Son estimaciones locales, no controles recuperados.
- **Pistas del juego.** Nivel relativo en ventanas de 50 ms con potencia de melodía superior a 10⁻⁶ y de la otra voz superior a 10⁻⁷. Umbral de actividad de −30 dB respecto al bloque máximo de cada pista para los límites aproximados. El tramo N4/N5 se separó en la frontera de la prueba, sin duplicar la coda. La prueba B conserva el mismo plan de eventos de N1 y modifica solo el instrumento que toca la melodía.
- **Implementación.** En la revisión escuchada, mirar [voices.ts](https://github.com/Raulgit1983/Cure-Runner-Wounded-Planet/blob/199a26602abee92623f55c309b1b5c99bed19c89/src/planet3d/audio/voices.ts), [chapterMusic.ts](https://github.com/Raulgit1983/Cure-Runner-Wounded-Planet/blob/199a26602abee92623f55c309b1b5c99bed19c89/src/planet3d/audio/chapterMusic.ts) y [kit.ts](https://github.com/Raulgit1983/Cure-Runner-Wounded-Planet/blob/199a26602abee92623f55c309b1b5c99bed19c89/src/planet3d/audio/instruments/kit.ts). Confirmar si han cambiado antes de aplicar valores. Reutilizar el ruido y el ciclo de vida de las voces. No crear un segundo contexto. En N5 el instrumento se elige con la sección del evento, porque el planificador se adelanta 160 ms.
- **Verificación propuesta.** Comparar la misma partida sin golpes y con tropiezos. Repetir el render por pistas. Revisar picos, coincidencia de ataques, silencio escrito, pausas, respuesta en mono, visibilidad de las pistas con el audio apagado y escucha en móvil. No se ha modificado la versión jugable ni probado la variante en hardware físico.

### Parámetros para programación

Los [ocho primeros objetos](prueba-B.json) corresponden al ensayo B sobre N1. Los demás son propuestas independientes o metas de medida. Un valor nulo indica una función ausente. El objetivo de banda no se debe aplicar como ganancia. Los cambios de partitura quedan fuera del ajuste numérico del sintetizador.

```json
[
  {
    "papel": "melodía",
    "instrumento": "N1 · lengüeta y nota pulsada",
    "parámetro": "held.rest",
    "valor_actual_estimado": 0.6,
    "valor_propuesto": 0.245,
    "unidad": "fracción del pico",
    "motivo": "B. Dejar oír la respuesta tras el ataque y conservar el valor escrito."
  },
  {
    "papel": "melodía",
    "instrumento": "N1 · lengüeta y nota pulsada",
    "parámetro": "held.settle",
    "valor_actual_estimado": 80,
    "valor_propuesto": 49,
    "unidad": "ms, constante de tiempo",
    "motivo": "B. Retirar antes el brillo y el cuerpo. Con el resto de B se midieron −10,3 dB a 210 ms."
  },
  {
    "papel": "melodía",
    "instrumento": "N1 · lengüeta y nota pulsada",
    "parámetro": "held.level / level",
    "valor_actual_estimado": 1,
    "valor_propuesto": 1.13,
    "unidad": "ganancia lineal",
    "motivo": "B. Sostener la claridad del primer instante al reducir la meseta."
  },
  {
    "papel": "melodía",
    "instrumento": "N1 · lengüeta y nota pulsada",
    "parámetro": "wave.partials",
    "valor_actual_estimado": [
      1,
      0.52,
      0.3,
      0.14,
      0.08,
      0.04
    ],
    "valor_propuesto": [
      1,
      0.13,
      0.38,
      0.055,
      0.145,
      0.028,
      0.064,
      0.012,
      0.03
    ],
    "unidad": "amplitud relativa H1…Hn, antes del filtro",
    "motivo": "B. Dar relieve a los armónicos impares y separar el cuerpo del golpe."
  },
  {
    "papel": "melodía",
    "instrumento": "N1 · lengüeta y nota pulsada",
    "parámetro": "bright[0] para accent en [0.76,1]",
    "valor_actual_estimado": [
      9,
      9
    ],
    "valor_propuesto": [
      7,
      9.88
    ],
    "unidad": "múltiplos de f0, interpolación lineal",
    "motivo": "B. Un toque débil excita menos armónicos. Conservar los límites de frecuencia."
  },
  {
    "papel": "melodía",
    "instrumento": "N1 · lengüeta y nota pulsada",
    "parámetro": "bright[1]",
    "valor_actual_estimado": 4.5,
    "valor_propuesto": 3.3,
    "unidad": "múltiplos de f0",
    "motivo": "B. Oscurecer el sonido sostenido."
  },
  {
    "papel": "melodía",
    "instrumento": "N1 · lengüeta y nota pulsada",
    "parámetro": "struck parciales [ratio, ganancia, ataque, fin]",
    "valor_actual_estimado": [
      [
        4,
        0.16,
        2,
        90
      ]
    ],
    "valor_propuesto": [
      [
        2,
        0.28,
        3,
        300
      ],
      [
        5.4,
        0.095,
        1,
        50
      ]
    ],
    "unidad": "[×f0, ×level, ms, ms]",
    "motivo": "B. Recuperar la octava y el destello de N0. Acotar la octava a la duración escrita."
  },
  {
    "papel": "melodía",
    "instrumento": "N1 · lengüeta y nota pulsada",
    "parámetro": "aire [frecuencia, Q, ganancia, ataque, fin]",
    "valor_actual_estimado": null,
    "valor_propuesto": [
      3100,
      0.87,
      0.091,
      9,
      280
    ],
    "unidad": "[Hz, Q, ×level, ms, ms]",
    "motivo": "B. Ruido filtrado a la entrada. Fin en el menor de 280 ms y 85 % de la nota. La ganancia del nodo no equivale a nivel RMS."
  },
  {
    "papel": "melodía",
    "instrumento": "N2 · lámina",
    "parámetro": "parcial adicional [ratio, ganancia, ataque, fin]",
    "valor_actual_estimado": null,
    "valor_propuesto": [
      3.98,
      0.08,
      2,
      120
    ],
    "unidad": "[×f0, ×level, ms, ms]",
    "motivo": "Ensayo. Separar el cristal de la montaña del planeta. Respetar los silencios y retirar el martillo genérico en esta variante."
  },
  {
    "papel": "melodía",
    "instrumento": "N3 · madera",
    "parámetro": "ruido de llave [frecuencia, Q, ganancia, ataque, fin]",
    "valor_actual_estimado": null,
    "valor_propuesto": [
      2200,
      1.1,
      0.055,
      2,
      25
    ],
    "unidad": "[Hz, Q, ×level, ms, ms]",
    "motivo": "Ensayo. Dar definición a las semicorcheas sin añadir otro pulso."
  },
  {
    "papel": "melodía",
    "instrumento": "N4 · lengüeta grave",
    "parámetro": "parciales del cuerpo",
    "valor_actual_estimado": [
      1,
      0.52,
      0.3,
      0.14,
      0.08,
      0.04
    ],
    "valor_propuesto": [
      1,
      0.12,
      0.43,
      0.045,
      0.18,
      0.025,
      0.085
    ],
    "unidad": "amplitud relativa a H1",
    "motivo": "Ensayo. Diferenciar las seis llamadas sin alterar el registro ni los instantes de captura."
  },
  {
    "papel": "melodía",
    "instrumento": "N5 · relevo",
    "parámetro": "cambio de paleta al inicio de cada sección",
    "valor_actual_estimado": [],
    "valor_propuesto": [
      0,
      8,
      14,
      22,
      30
    ],
    "unidad": "negras desde el inicio de N5",
    "motivo": "Ensayo. Usar los timbres N1, N2, N3, N4 y N1 en las entradas ya escritas. Programar por evento para evitar anticipos del planificador."
  },
  {
    "papel": "memoria",
    "instrumento": "Viento suave",
    "parámetro": "attack en sombra / en respuesta",
    "valor_actual_estimado": [
      20,
      20
    ],
    "valor_propuesto": [
      42,
      18
    ],
    "unidad": "ms",
    "motivo": "Ensayo. Retrasar la plenitud de la sombra, manteniendo definida la respuesta que queda sola."
  },
  {
    "papel": "memoria",
    "instrumento": "Viento suave",
    "parámetro": "retraso de vibrato de la sombra",
    "valor_actual_estimado": 320,
    "valor_propuesto": 410,
    "unidad": "ms",
    "motivo": "Ensayo. Desacoplar la sombra de la melodía. Conservar la respuesta y no modular notas cortas."
  },
  {
    "papel": "bajo",
    "instrumento": "Cuerda pulsada",
    "parámetro": "held.rest",
    "valor_actual_estimado": 0.45,
    "valor_propuesto": 0.32,
    "unidad": "fracción del pico",
    "motivo": "Ensayo. Dejar sitio al corazón, conservando los nueve parciales para altavoces pequeños."
  },
  {
    "papel": "bajo",
    "instrumento": "Cuerda pulsada",
    "parámetro": "held.settle",
    "valor_actual_estimado": 320,
    "valor_propuesto": 185,
    "unidad": "ms, constante de tiempo",
    "motivo": "Ensayo. Diferenciar el principio de cada pulsación de la resonancia."
  },
  {
    "papel": "figura",
    "instrumento": "N1 · arpegio",
    "parámetro": "ganancia de respuestas y cierre",
    "valor_actual_estimado": 0.1,
    "valor_propuesto": 0.073,
    "unidad": "lineal",
    "motivo": "Ensayo después de B. En B la figura ya queda a −14,6 dB durante coincidencias. Recuperar unos 2,7 dB de margen."
  },
  {
    "papel": "figura",
    "instrumento": "N1 · arpegio",
    "parámetro": "ganancia en huecos de melodía antes de las respuestas",
    "valor_actual_estimado": 0,
    "valor_propuesto": 0.032,
    "unidad": "lineal",
    "motivo": "Ensayo. Reusar la figura propia de N0 solo si hay hueco de al menos media negra, sin invadir silencios escritos ni duplicar ataques."
  },
  {
    "papel": "colchón",
    "instrumento": "Tres cuerdas dobles",
    "parámetro": "constante de apertura",
    "valor_actual_estimado": 90,
    "valor_propuesto": 145,
    "unidad": "ms",
    "motivo": "Ensayo. Reservar el primer plano para el jugador. Mantener el cierre de silencio en 20 ms."
  },
  {
    "papel": "colchón",
    "instrumento": "Tres cuerdas dobles",
    "parámetro": "paso bajo con luz mínima / máxima",
    "valor_actual_estimado": [
      700,
      2800
    ],
    "valor_propuesto": [
      420,
      2200
    ],
    "unidad": "Hz",
    "motivo": "Ensayo. Aumentar el contraste de la apertura y reducir la competencia en presencia. Mantener el exponente 1,3."
  },
  {
    "papel": "colchón",
    "instrumento": "Tres cuerdas dobles",
    "parámetro": "panorama de las tres voces",
    "valor_actual_estimado": [
      0,
      0,
      0
    ],
    "valor_propuesto": [
      -0.18,
      0.21,
      -0.06
    ],
    "unidad": "pan de −1 a +1",
    "motivo": "Ensayo estéreo. Ensanchar las voces altas sin desplazar el bajo ni la melodía. Comprobar suma mono."
  },
  {
    "papel": "campanas",
    "instrumento": "Metal suave",
    "parámetro": "ganancia del parcial 2,76",
    "valor_actual_estimado": 0.016,
    "valor_propuesto": 0.018,
    "unidad": "×level",
    "motivo": "Ensayo. Devolver el pequeño borde de N0 antes de aumentar la cantidad de agudos."
  },
  {
    "papel": "campanas",
    "instrumento": "Metal suave",
    "parámetro": "parcial efímero [ratio, ganancia, ataque, fin]",
    "valor_actual_estimado": null,
    "valor_propuesto": [
      4.17,
      0.005,
      2,
      105
    ],
    "unidad": "[×f0, ×level, ms, ms]",
    "motivo": "Ensayo. Separar el choque del cuerpo. Omitir el parcial si supera 0,42 veces la frecuencia de muestreo."
  },
  {
    "papel": "corazón",
    "instrumento": "Golpe de apoyo",
    "parámetro": "ganancia del componente triangular",
    "valor_actual_estimado": 0.17,
    "valor_propuesto": 0.14,
    "unidad": "×level",
    "motivo": "Ensayo. Conservar la traducción en móvil y despejar la entrada de la lengüeta."
  },
  {
    "papel": "percusión",
    "instrumento": "Escobilla",
    "parámetro": "ruido filtrado [centro, Q, pico, ataque, fin]",
    "valor_actual_estimado": null,
    "valor_propuesto": [
      6800,
      0.8,
      0.029,
      2,
      48
    ],
    "unidad": "[Hz, Q, ganancia lineal, ms, ms]",
    "motivo": "Ensayo. Instanciar un solo ruido compartido y activar brush en el reloj de acompañamiento, sin añadir ataques a los silencios."
  },
  {
    "papel": "percusión",
    "instrumento": "Escobilla",
    "parámetro": "nivel integrado de 5–16 kHz en N1",
    "valor_actual_estimado": [
      -49.6,
      -42.6
    ],
    "valor_propuesto": [
      -36,
      -32
    ],
    "unidad": "dB relativos a 20 Hz–16 kHz, A y B → intervalo",
    "motivo": "Objetivo de verificación, no ganancia de filtro. Detenerse antes si distrae de la melodía."
  },
  {
    "papel": "ecos",
    "instrumento": "Retorno propio para el ataque N1",
    "parámetro": "envío del transitorio de octava",
    "valor_actual_estimado": 0,
    "valor_propuesto": 0.105,
    "unidad": "lineal",
    "motivo": "Ensayo. Usar solo al final de frase. Separar el retorno de parts.bell y respetar los silencios."
  },
  {
    "papel": "ecos",
    "instrumento": "Retorno propio para el ataque N1",
    "parámetro": "tiempo, feedback y filtro",
    "valor_actual_estimado": null,
    "valor_propuesto": [
      0.75,
      0.22,
      1800
    ],
    "unidad": "[negras, ganancia lineal, Hz]",
    "motivo": "Ensayo. Acortar la persistencia del eco de N0 al combinarlo con una nota sostenida. Mantener intacta la campana lejana."
  },
  {
    "papel": "sala",
    "instrumento": "Reflexiones de melodía, memoria y campana",
    "parámetro": "panorama de las paredes de 31 y 47 ms",
    "valor_actual_estimado": [
      0,
      0
    ],
    "valor_propuesto": [
      -0.34,
      0.34
    ],
    "unidad": "pan de −1 a +1",
    "motivo": "Ensayo. Abrir únicamente los retornos y verificar la suma mono a igual sonoridad."
  },
  {
    "papel": "sala",
    "instrumento": "Cola difusa sintética",
    "parámetro": "RT60 objetivo por banda",
    "valor_actual_estimado": null,
    "valor_propuesto": [
      0.52,
      0.83,
      0.43
    ],
    "unidad": "s en 60–250, 250–2000 y 2000–8000 Hz",
    "motivo": "Ensayo. Crear una cola filtrada corta de bajo coste de cálculo. Medir su impulso aislado antes de ajustar el envío."
  },
  {
    "papel": "sala",
    "instrumento": "Cola difusa sintética",
    "parámetro": "predelay y retorno",
    "valor_actual_estimado": null,
    "valor_propuesto": [
      18,
      -23
    ],
    "unidad": "[ms, dB RMS respecto al directo activo]",
    "motivo": "Ensayo. Conservar la punta del ataque y bajar el retorno 12 dB al entrar en un silencio escrito."
  }
]
```
