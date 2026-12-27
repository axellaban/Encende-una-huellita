# Guía para agentes (IA) que sigan este proyecto

> **Empezá por acá.** Después leé [`PENDIENTES.md`](PENDIENTES.md) (arriba de todo, "🧭 Plan": qué falta, en orden),
> [`README.md`](README.md) (qué hace la app), [`MONETIZACION.md`](MONETIZACION.md) (qué será pago)
> y [`docs/investigacion-rea.md`](docs/investigacion-rea.md) (relevamiento del sitio de referencia).
> Configuración de cuentas (paneles web, CLI o conectores) y pruebas en teléfonos reales:
> [`docs/tareas-con-computadora.md`](docs/tareas-con-computadora.md).

## Qué es

**Encendé una huellita**: un jardín memorial 3D para mascotas, con estética de Día de Muertos.
Inspirado en lightapaw.com (relevado con [REA](https://github.com/morluto/rea)), pero con código,
textos y arte propios. La huellita destacada del centro es **Luca**, el perro del dueño del proyecto
(nació el 22/10/2012, partió el 25/10/2026).

## Sobre la persona y cómo trabajar con ella

- Habla español rioplatense (vos, tocá, encendé). **Toda la interfaz y los textos van en ese registro.**
- Quiere ver los avances desplegados: **mergear a `main` cuando algo esté listo y probado**.
  El trabajo se hace en una rama y después se empuja también a `main`.
- **Producción publica `main`** (corregido el 23/11/2026). Ya no hace falta empujar a
  `claude/ecstatic-gates-rt74m2`. Vercel está configurado con Node 22, igual que `package.json`.
- **Upstash ya está conectado en producción**: `/api/health` responde `{"ok":true,"storage":"upstash"}`.
  Base `encende-una-huellita`, región `iad1`, plan Free; eviction y autoUpgrade desactivados para
  no borrar recuerdos al llenar la base ni cambiar de plan automáticamente. Las variables
  `KV_REST_API_URL`/`KV_REST_API_TOKEN` están sólo en Production; las previews siguen en modo demo.
  Fotos, voz, diario, libro, velas, flores, regalitos y presencia ya se verificaron con la base real.
  **Los datos del modo demo se recuperan al volver a entrar desde el mismo navegador** (`src/migrate.js`
  → `POST /api/import` → `server/migration.js`). El original queda como respaldo. La clave privada
  `huellita.import.v1` permite reintentar sin duplicar y conservar el permiso de edición: no borrarla
  para probar un reintento. Si falla la conexión, la entrada ofrece reintentar y descargar una copia.
  `.env*` y `.vercel` no se suben a Git.
- Prioridad absoluta: **experiencia en el celular** (mobile-first, que se sienta como un juego amable).
- Es un proyecto con carga emocional (Luca murió hace poco). Tono cálido, nunca frívolo.
- Decisiones ya tomadas que **no hay que revertir**:
  - No copiar personajes, nombres, diseños puntuales ni música de la película *Coco* (Disney/Pixar).
    La estética es Día de Muertos tradicional (papel picado, cempasúchil, ofrenda, calaveritas, alebrijes).
  - No copiar código, textos ni imágenes de lightapaw.com.
  - Las funciones pagas del original van **gratis por ahora**, centralizadas en `server/plans.js`
    (`allowed()`), documentadas en `MONETIZACION.md` y marcadas con `MONETIZAR` en el frontend.
  - Sin texto libre en lo que se ve en el 3D (las frases de los visitantes salen de un catálogo).

## Cómo correrlo

```bash
npm install
npm run build && npm start   # http://localhost:8787 (datos en data/kv.json)
npm run dev                  # Vite con recarga (5173) + API (8787)
npm test                     # API local/Vercel, conservación y reintentos del rescate
```

Node 22. Sin dependencias de servidor (sólo `three` y `vite`).

## Arquitectura en 1 minuto

- **Plano del jardín**: los números están arriba de `src/scene/world.js` (`HALL_CENTER`, `HALL_RADIUS`,
  `GARDEN_RADIUS`, `SPAWN`, `CREEK_Z`, `BRIDGE`, `MEADOW`, `ELEVATOR_POS`); lo demás se ubica a partir de ellos.
  **Se llega de afuera**: `SPAWN` está del otro lado del río, se cruza el Puente del Arcoíris y se entra
  por el arco de cempasúchil. Afuera es tierra y pasto apagado (`outside(x, z)`), adentro el jardín de
  colores. Al río no se entra (`inWater`); el arco del puente sube y baja al personaje (`groundY`).
  Si se agranda algo, revisar que no quede encimado (camino, faroles, bancos, frasco, carteles en
  `cozy.js`, árboles) y sacar una captura desde arriba (`H.controls.teleportCamera(...)`).
- **Frontend** (Vite + Three.js, sin framework): `index.html` + `src/`.
  - `src/main.js` (≈3.090 líneas, el más grande): arranque, UI, ficha, modales, gamificación, guía,
    ascensor, presencia, paseo. **Candidato a dividir** (ver PENDIENTES).
  - `src/scene/`: `world.js` (cielo, pasto, árboles, faroles, luciérnagas), `hall.js` (muro de
    marcos, pérgola, ofrenda central de Luca, estampita), `muertos.js` (papel picado, cempasúchil,
    calaveritas, pan de muerto, pueblito, fondos), `cozy.js` (camino de pétalos, frasco, alebrijes,
    Prado de los espíritus), `river.js` (el río, el Puente del Arcoíris y el arco de entrada),
    `elevator.js`, `avatars.js` (otros visitantes), `lanterns.js` (farolitos), `sparkles.js`
    (brillitos que caen alrededor de la cámara, todo en el shader), `textures.js`.
  - **Regalitos y gestos en 3D** (`gifts3d.js`): `giftMesh(emoji)` arma cada uno de los 36 regalitos
    de `server/glow.js` con geometría (caché por emoji, tamaño 1, apoyado en y=0); si se suma uno al
    catálogo, hay que sumarle su modelo en `SPECS` (si no, sale el emoji como cartelito).
    `createOfferFx` hace los gestos: la llamita que vuela a la veladora, la flor que estalla en pétalos,
    el regalito que sale de la mano y se apoya en la repisa (`hall.holdGift` lo esconde mientras vuela)
    y los corazones del abrazo. `hall.offerPos(key, kind)` dice dónde cae cada gesto; en `main.js`,
    `offerGesture()` gira al personaje, hace `me.offer()`/`me.hug()` y lanza el efecto.
  - **Sombras de verdad** (23/12, `src/scene/sunshade.js`, todos los niveles menos Ahorro según `quality.js`): dos mapas de profundidad propios (lo quieto, que se rehace
    cada tanto; lo que se mueve, por cuadro), leídos en el pedacito de luces compartido: **no se usa `castShadow` de three** (prenderlo recompila todo).
    Quién proyecta se elige solo; a mano, en `userData`: `sunDyn` (se mueve), `noSun`, `sunMat`. Lo que se deforma en el shader lleva además `noAO`
    (si no, el pase de sombras de contacto lo dibuja sin deformar y sale un polígono negro).
  - **Monte bajo** (`undergrowth.js`): helechos, crestas de gallo, nochebuenas, arbustos y piedras con musgo, un dibujo por especie. **Pilares** del arco: `pillar.js`.
  - **Alebrije de luz** (23/12, `src/scene/alebrijes.js` = el bicho; `src/mount.js` = el viaje; se baja recién a más de 84 m del jardín; se mira en `/lab/alebrijes.html`): a pie y
    lejos (más de 128 m) llega solo a los ~9 s y te espera. `state`: away → coming → wait → ridden → leaving. `controls.mount` (velocidad, planeo del salto, cámara más atrás) lo
    maneja. Un camino de pétalos (`createPetalTrail`) lleva al próximo lugar sin descubrir. **Tu mascota va subida atrás tuyo** (`petSeat`, `rump()`; si la cambiás en el
    camino, sube la nueva). Aparece donde tenga el camino despejado hasta vos (`clear`); si igual queda atrás de algo, prueba por otro lado (`stuck`). No entra al agua ni
    cerca del jardín (`EDGE`). Diseño propio: no parecerse a ninguno de *Coco*.
  - **El Mercado de las Huellitas** (23/12, todo el año; al este del camino de llegada, `MARKET` en `src/scene/marketplan.js` = las cuentas, `src/scene/market.js` = cómo se ve,
    `src/market.js` = qué se puede hacer; se baja al acercarse a menos de 95 m o desde el menú). Ocho puestos con su calaca (ofrenda, flores, velas, dulces, pan, papel, juguetes y
    `mesas`), un quiosco con músicos y guirnaldas. Elegís algo, **lo llevás en la mano** (`me.carry(objeto)`) y lo dejás en la ofrenda de todos; un atole, sentarse, algo para tu mascota
    y bailar con ella (`me.dance()` + `spirits.dance(seg)`). Gratis, sin puntaje; lo que dejaste queda hasta mañana en `huellita.mercado`. `action()` va en `computeAction`. La luz del
    piso es una foto (`bakePatch` en `gardenlight.js`), sin luces de three. Música: `setMood('market')`. `src/scene/build.js` (`builder()`, `plank`, `lights`, `swag`, `gift`) arma cosas
    de madera y tela en una sola malla: usalo para lo próximo. El choque del quiosco lleva `cam` para que la cámara no se meta bajo el alero; `clearDistance` cuenta los círculos aunque
    su centro esté atrás de la cámara.
  - **Las aguas termales** (23/12, región `termas`, todo el año, la más cercana al noroeste; se bajan al acercarte). `src/scene/termasplan.js` son las cuentas: `edgeOf(k, ángulo,
    semilla)` es el borde de cada terraza y `poolAt(x, z)` dice piso, agua y hondura; **se dibuja con lo mismo que se pisa** (`setThermal` en `world.js` → `groundY`, `wadeDepth`, `inWet`,
    `inWater`). `src/scene/termas.js`: terrazas y agua en una malla y un shader, piso tibio (en invierno asoma el verde), humo, velitas que flotan, faroles; una sola pileta armada por
    vez (`set`). De noche `mix(..., uDay)` las oscurece: sin eso parecían de día. `src/soak.js`: «Meterse al agua» te sienta con el agua al pecho y tu mascota se acomoda al lado con los
    ojos cerrados (`spirits.direct` con `yaw`: hacia dónde mira). Se va el frío. Ni premio ni reloj.
  - **Gestos de cuerpo entero** (23/12, `src/gestures.js`; primera fila de la bandeja de gestos, `#moves`): bailar, la patita, sentarse en el piso, acostarse a mirar el cielo y
    un beso; tu mascota contesta. En `character.js`: `me.give()`, `me.kiss()` y `me.settle('floor'|'sky', ángel)` (`resting`; caminar o saltar lo levanta). En `petRig.js`,
    `trigger('give', { hand })`. `room()` busca para qué lado hay lugar; `press(uFeet)` aplasta el pasto a lo largo. En la nieve queda un ángel (`createAngels` en `navidad.js`); de
    noche el cielo contesta con una estrella fugaz donde estás mirando (`heaven.wish(rumbo)`). Las esperas van con `nap(seg)`, el reloj del jardín: con `setTimeout`, en un
    teléfono lento la escena se adelanta. Gesto nuevo: sumalo a `MOVE_LIST`, a `MOVES` y `EMOTES` (`server/glow.js`) y a `BODY` (`avatars.js`, así lo ven los demás). `cue.loose`:
    sin correa mientras dura.
  - **Menú → «Salir a pasear»** (`#hub-trips`): Mercado, Casitas (`goHouses`) y Trencito, para llegar sin buscarlos.
  - **El lago de las constelaciones** (23/12, región `espejo`; `src/scene/skylake.js`, se baja al acercarte): cada huellita es una constelación bajo tus pies. Al pisarla se dibuja con
    notas, sale su medallón con la foto (el botón de acción abre su obituario ahí mismo) y una copia sube al cielo. Las tuyas y las destacadas van en
    el centro; si no sumaste a nadie, hay una libre que invita. No hay puntaje. Se camina, no se patina (`setIceOver(hielo, patinar)`).
    **Tu reflejo** (`reflect.js`): gemelos dados vuelta de tu personaje, tu mascota y el alebrije, con la misma malla y los mismos huesos (también en el hielo
    del lago de patinar). El reflejo del paisaje sigue siendo `mirror.js`.
  - **El trencito** (23/12, sólo Navidad; `src/scene/rails.js` = el recorrido, `src/scene/train.js` = vía, puentes, estación y vagones, `src/railway.js`
    = llamarlo, subir, viajar y bajarse; se baja recién al acercarte o desde el menú). Una vuelta por el pueblito con las fotos de las huellitas en los
    vagones y una taza de chocolate en la mano; tu mascota va sentada al lado. `createRailway` devuelve `{ update, action, call, board, whistle, drop… }`.
    Mientras viajás: `body.en-tren` esconde lo que sobra, la palanca no camina, tocar el tren hace sonar el silbato y arrastrar mira para los costados
    (`controls.turnView`). Si algo te teletransporta, `drop()` te suelta solo. `gone` = la estación de la que acaba de salir (sin eso volvía a frenar ahí).
    `call(st, true)` = te acaban de llevar al andén: siempre acorta camino (la cámara todavía es la de antes del traslado).
    Todo lo repetido (durmientes, tablas) sale de `plank()`: 18 triángulos. `onRails(x, z)` le deja lugar en el pueblito y la pradera. Lo que se mueve
    lleva la nieve modelada y `noSnow` (`snowCover` usa coordenadas del mundo). Aviso de la primera vez: `huellita.tren`. En pruebas:
    `__huellita.goTrain()`, `__huellita.train`.
  - **Primera visita** (23/12, `#hello` y `src/firststeps.js`): una hoja corta con tres caminos (sumar a tu mascota, una vela a la destacada, recorrer) y después **un
    renglón por vez** en `#hint`, que se va al hacerlo: caminar, mirar, el botón que cambia, saltar y los pétalos hasta la plazoleta. Se guarda en `huellita.pasos`
    ('ok' = terminado). «Cómo funciona» (`#help`) sigue en el menú. Si sumás algo que tape la pantalla, agregalo a `busy` en `setupFirstSteps`.
    Los pétalos son los del alebrije (`createPetalTrail`) más juntos y encendidos (`gap`, `bold`) y van derecho al árbol: se tienen que ver enteros desde el salón.
  - **Interfaz "modo juego"** (casi nada fijo en pantalla): arriba a la derecha `#hub-btn` abre la hoja
    de menú `#hub` (íconos grandes; ahí están "acá ahora", tu personaje, la música y todo lo que era
    la barra de abajo, que ya no existe). Abajo a la derecha, **un solo botón de acción** (`#act-btn`):
    `computeAction()` en `main.js` decide cada 0,3 s qué ofrece según lo que haya cerca (pelota,
    ofrenda, marco, lugar libre, ascensor, frasco, tu mascota; si no, gestos). Si sumás algo tocable
    al jardín, sumalo ahí. `body.moving` desvanece la interfaz al caminar; `toast(texto, acción, true)`
    es un aviso "suave" que no sale mientras caminás. Los avisos van arriba: abajo está el pulgar.
  - **La interfaz nueva** (23/12): (1) `src/ui.css` va **después** de `styles.css` y manda: terciopelo vino, filete dorado, botones "de cera".
    (2) `src/icons.js`: ~80 íconos propios en SVG. `watchIcons()` cambia solo cada emoji conocido (`OF`) por su ícono, también en lo que aparece
    después: se puede seguir escribiendo emojis en los textos. Lo que escribe la gente no se toca (`SKIP`). Emoji nuevo: sumalo a `OF` y, si hace falta,
    dibujalo en `ART`; todos juntos en `/lab/iconos.html`. (3) `src/thumb.js`: miniaturas en 3D de regalitos y cositas, hechas con el renderer del jardín,
    una por cuadro y guardadas. (4) **Hojas** (`dialog.modal`): al arrancar, `main.js` mete su contenido en `.dlg-body`, que es lo que se desliza; la cruz y
    el papel picado quedan fijos. **Adentro de `.dlg-body` nada lleva `overflow` con `overscroll-behavior: contain`**: los Chrome nuevos de Android frenan ahí el dedo aunque no haya nada
    para deslizar (el 24/12 no se podía bajar por el formulario de sumar una huellita). En la botonera del ascensor también se desliza la hoja entera (`.dlg-body`, no la
    lista: con el título y el atajo fijos quedaban 170 px para el dedo); el recorrido lo prueba con el gesto de verdad. (5) El menú (`#hub`) va por grupos: tus mascotas, Hoy, lugares, Para el corazón, Recuerdos y fechas.
    Nada de `backdrop-filter` en lo que se desvanece al caminar.
  - **Palanca invisible**: en `controls.js` (`stickZone`, `onStick`, `sticking`). Un toque sin arrastrar
    en esa zona es un toque normal. Los toques se miden con `e.timeStamp` (no con `performance.now()`).
  - **Tercera persona**: `controls.js` mueve a tu personaje (`player.pos`, `player.heading`) y maneja la
    cámara en tres modos: `follow` (detrás del personaje; arrastrar orbita, pellizcar acerca),
    `focus` (mira un punto fijo, p. ej. un marco: `flyTo(stand, target)`) y `fixed` (intro:
    `teleportCamera`). `follow({ path, duration, done })` vuela de vuelta detrás del personaje.
    La cámara se acorta si un muro (`colliders.segments`) o un poste/tronco (`colliders.circles`)
    queda en el medio. `createBlocker(colliders)` es la colisión compartida con los espíritus.
  - **Caminar tocando el piso** (22/12, `walkTo` → `plan()` en `controls.js`): si hay algo en el medio, busca el camino con `src/paths.js`
    y lo rodea (al río, por el puente). Si en el camino se cruza algo, lo intenta una vez más y si no, se queda ahí.
  - `skymagic.js`: cometas, estrellas fugaces, bancos de nubes y pájaros de luz
    (`setK(k)` desde `heaven.js`). La Vía Láctea, las nebulosas y los cirros están en el shader del
    cielo de `world.js`. `watercolor.js`: el pase final de acuarela (Opciones → Estilo acuarela).
  - `src/floors.js`: nombres propios de los 99 pisos y de los 10 pasillos (no usar los del original).
  - Fotos en 3D: siempre con `photoMaterial()` (`hall.js`), que guarda un poco lo muy claro: si no, el brillo de la escena quema la foto.
  - Muro: cada lugar ocupado es una ventanita con postigos (un solo `InstancedMesh`, `updateShutters`).
  - **Modo obituario** (`#obit` en `index.html`, `setObit`/`fillObit`/`obitShot` en `main.js`): abrir una
    huellita la muestra a pantalla completa: el nicho en 3D encuadrado entre la cabecera (nombre, años,
    palabras de la familia, quiénes le encendieron velas, visitas) y la barra de gestos con contadores;
    flechas ‹ › a la huellita de al lado (orden del muro). La ficha de siempre (`#sheet`) queda abierta pero
    guardada fuera de la pantalla (`setSheet('obit')`), así todos sus botones siguen andando: la barra los
    toca por adentro. "Su historia" o "Libro" la muestran (`obitExpand`); su cruz vuelve al obituario
    (`backToObit`) y "‹" vuelve al jardín. Sin WebGL se abre la ficha completa. Visitas:
    `POST /api/memorials/:id/visit` (una por persona por día, `visits`/`visitsToday`, límite propio).
  - **Vitrinas del salón, cuadros de la boca de cada pasillo y atriles** (`hall.js`, `render()` →
    `themedLists`/`paintCell`): **sólo huellitas de verdad**, nunca mascotas inventadas. Cada vitrina tiene
    un tema con su cartel (Siempre en nuestro corazón = más velas, Recién llegadas, Esperando una vela,
    Las recordamos este mes, Perritos, Gatitos); los cuadros de las bocas muestran a quienes están en ese
    pasillo. Lo que sobra es "lugar libre" (`vacantCellTexture`, `userData.kind = 'add'` → `addFromCell`).
    **Tocar cualquier cuadrito con foto abre su obituario ahí mismo** (`visitHere(m, mesh)` en `main.js`:
    la cámara encuadra ese cuadrito, no te lleva al nicho) y el botón de acción lo ofrece si lo tenés
    adelante (`hall.nearestCell`).
  - **El libro del piso 99** (`src/scene/tome.js`, `createTome`): atril de madera torneada con un libro
    enorme abierto (páginas pintadas en canvas, tapas bordó con esquinas doradas, cinta, dos velas y polvo
    de luz), frente a la fuente; sólo se ve en el último piso (`setFloor(98)`). Tocarlo o el botón de
    acción ("📖 Leer el libro") abre `#tome`: "La sexta etapa" página por página (portada, los pasos de
    `GUIDE_STEPS` con sus dibujos `ART` de `guide.js`, y un cierre que lleva a la guía interactiva), con
    vuelta de hoja y deslizar con el dedo (`openTome`/`turnTome` en `main.js`).
  - **La luz del jardín** (22/12, `gardenlight.js`, todos los niveles): un mapa de luz visto desde arriba (128x128, 100 m) que se calcula una
    vez al armar (`bakeGardenLight`): cuánta luz tibia llega, de qué lado y cuánto cielo se ve. Todo Lambert, Phong, Standard y Toon lo lee con
    una sola consulta: el código va en los pedacitos compartidos de three (`ShaderChunk.lights_fragment_end`) y los uniforms los suma un
    accesor de `onBeforeCompile` en los prototipos, así que **no hay que marcar materiales** y no suma variantes ni dibujos. Pieza nueva que
    alumbra: `gardenLamp(x, y, z, fuerza, alcance)` al armarla; copa que tapa: `gardenShade(x, z, radio, k)`. Las paredes del salón no dejan pasar la
    luz (la que sale por la puerta es otra lámpara). En los pisos del cielo queda sólo lo de adentro (`setGardenFloor`). De noche baja el
    cielo entre farol y farol: sin esa penumbra azul lo tibio no se nota. Para comparar: `?debug` y `__huellita.gardenLight(0)`.
  - **La luz del salón** (22/12, `salonlight.js`, todos los niveles): una cuenta en el shader, sin luces de three ni mapas: penumbra al pie
    de las paredes y bajo la cornisa, resplandor de la ofrenda (respira), la mesita, los faroles, la guirnalda y los farolitos de cada
    pasillo, y piso encerado con cada tabla de un tono. Material nuevo del salón: `salon(material)` al crearlo (`'floor'` si es piso);
    `lightSalon(scene)` lo aplica al final del armado (después de `applySurfaces` en Ultra). Luz nueva: `salonLamp(x, y, z, fuerza)`
    (hasta 10). En Ultra la penumbra del piso va al 30 % porque ya viene horneada. Paredes: `mural.js` (revoque a la cal con guarda de
    cempasúchil y motivos; colores apagados para no competir con las fotos), `alcoveTexture` y `linenTexture` (mantel bordado). Las
    lamparitas se achican al pasar pegadas a la cámara (`bulbMaterial`).
  - `heaven.js`: los pisos hacia el cielo (mar de nubes, nubes de algodón, sol, rayos; se arman al subir). `elevator.js`:
    la torre: planta baja con el hueco de la puerta y la cabina con interior (descansa en la planta baja
    de cada piso; `setFloor(n)` sólo cambia el indicador). La escena del viaje está en `main.js`
    (`callElevator` → camina a la puerta y entra; `rideTo(f)` → sube o baja de verdad por la torre con
    la toma `elevator.shot()`, el velo de nubes `#lift-veil` tapa el cambio de piso; `leaveLift` → sale
    caminando). Durante la escena `controls.held` deja que la escena mueva al personaje y
    `body.riding` esconde la interfaz. `H.goFloor(n)` sigue cambiando de piso al instante.
  - `character.js`: el personaje de cada visitante (vos y `avatars.js`; estos con `lite: true`, menos segmentos): caminar, `wave()`,
    `throw()`, `pet()`. **Rediseñado el 22/12** como mezcla de Navidad calentita y Día de Muertos. Todo en código: la cabeza es
    una superficie `headP(dirección)` (cachetes, mentón) y `faceAt(x, y)` apoya ahí ojos, boca y pintura (`faceTexture`); ojos de
    verdad con párpado que gira (`lid.rotation.x`; contento = cerrados + arquito); pelo `hairGeo(estilo, tono, conGorro)` con filas de la
    coronilla a la línea del pelo; ropa bordada en `clothTexture(hue, outfit)` (cempasúchil, calaveritas, copos, papel picado, punto
    jersey). Lo demás (botas, mangas, mitones, bufanda, rebozo, gorro, corona, flores) es **un solo material** `wool()` con color por
    vértice y `aFx` (luz propia, lana/corderito, puntos del tejido): para sumar una prenda, `tint(geometría, color, { knit | fuzz })` y a
    `mergeGeometries`. Con `setXmasHats(true)`: gorro con pompón y flor, bufanda y mitones; si no, sombrero o corona y collar de flores.
    El color sigue llevando escondidos peinado, sombrero y ropa (`hue`). Ya no usa las piezas `char_*` de `models.bin`.
    Para verlo de cerca: `/lab/cerca.html?que=gente&navidad&t=1.5` (también `que=perros|gatos|otros|luca`, `pose=`, `ropa=`, `pelo=3`,
    `ultra`, `giro=`, `cam=x,y,z,mx,my,mz`).
  - **Movimiento** (22/12; se mira cuadro por cuadro en `/lab/movimiento.html?que=gente|perro|gato|reno&v=0:0,0.4:3&giro=…&haz=wave&pose=sit`).
    La regla: nada arranca ni frena de golpe, y lo que cuelga llega tarde. `spring.js` = un resorte amortiguado, lo usan todos.
    (1) **Personaje**: todo lo de lana, pelo, ojos y boca es **un `SkinnedMesh`** con huesos (rodillas, codos, pies, falda, puntas del rebozo,
    trenzas, gorro); prendas nuevas con `put(geometría, hueso, peso?)`, no con mallas sueltas. La altura de la cadera sale de las piernas: el
    pie que apoya no patina. Quieto, cambia el peso de pierna y hace gestitos.
    (2) **Mascotas** (`createAnimator` en `petRig.js`): el lomo se curva en las vueltas (`bend`), el cuerpo cabecea al frenar (`acc`), las patas
    amortiguan al caer (`S.susp`, `crouch`), saltan juntando impulso, cola en látigo y orejas que se van con la velocidad; de vez en cuando
    levantan una mano, se desperezan o se rascan (`trigger('paw'|'stretch'|'scratch')`).
    (3) **Renos** (`deer.js`, `createDeer`): las piezas horneadas unidas en una malla con huesos: paso, trote y galope con rodillas y corvejones,
    pastan, escarban, mueven orejas y cola. Los usan el jardín, los tres trineos y (con `bendingLeg`, que dobla la pata en el shader) la manada
    de `wonders.js`, que sigue en cuatro dibujos.
  - **El cuerpo de las mascotas** (`petShape.js`, 22/12): cada especie es "plastilina" (`SHAPES`: elipsoides y conos que se funden) y
    `node scripts/esculpir-mascotas.mjs` la convierte en una malla continua (`src/modelos/mascotas.bin`, 78 kB; **correrlo si se toca un
    volumen o una medida de `FRAME`**). `loadPetKit()` lo baja (boot.js lo pide al abrir) y hay que esperarlo antes de `createSpirits`; si no
    llega, se esculpe en el momento. `influences()` reparte cada vértice entre huesos (codos y cuello sin cortes) y `frontZ`/`sideX` apoyan
    ojos, nariz, boca, orejas, pañuelo y bufanda sobre la superficie. `paint()` pinta el pelaje punto por punto según `look.pattern`
    (`solid` con `fur2` = sombras en lomo, melena y hocico: así es Luca, según su foto). El pelo de cerca en capas es `setPetFur(n)`:
    3 en Ultra, 2 en la compu en Alta, **0 en el celular**. **Abrigo** (`wear`): bufanda tejida, collar de cempasúchil,
    pañuelo de papel picado o collar con medallita; sale del nombre (`look.dress`), así los demás visitantes ven a tu mascota vestida igual. El halo se dibuja siempre detrás del cuerpo (`aura.onBeforeRender`).
  - **Pelo por mechones** (22/12, todos los niveles): `petFur.js` (`createTufts().add(raíz, normal, peinado, largo, ancho, color de raíz,
    color de punta, huesos…)`) suma hojitas con lomo **a la misma malla y los mismos huesos** de la mascota: ni un dibujo más. `petRig.js`
    decide cuánto (`hairAt`), para dónde se peina (`comb`), orejas con flecos (`foldedEar`) y cola. `setTufts(k)` en `main.js` según la
    calidad (1 / 0,75 / 0,55). Donde hay mechones no van las capas finas (`setPetFur`): juntas ensucian el borde. Una mascota peluda pesa
    ~25.000 triángulos con todo; una de pelo corto, ~15.000.
    **Perro grande** (`FRAME.grande`, `SHAPES.grande`): perros de talla l/xl con hocico normal. Pelaje `sable` («Ovejero», se elige en el
    formulario). Sólo para destacadas (`server/seed.js`, no pasan por `cleanLook`): `wear: 'hueso'` (collar rojo con huesito), `smile`
    (lengua afuera) y `grey` (canas del hocico). **Luca se hizo mirando sus fotos**: no cambiarle la cara ni los colores sin compararlo.
    El pelo del personaje (`hairGeo`) son tres vueltas de mechones sobre una base oscura (`hairP(ángulo, v, alto)` da cualquier punto);
    `curly()` hace los rulitos del corderito. Lo claro casi no lleva luz propia (`RIM`): de día se quemaba. `&dia` en `/lab/cerca.html`.
  - **Luca y Fausto, compañeros** (`pal` en `server/seed.js`). Fausto es el perro negro que duerme al lado de Luca en su foto. **Partió el 26/12/2026, a los 14 años
    y medio** (hasta el 24/12 estaba vivo y sólo venía de visita: si encontrás algo que todavía lo diga, corregilo). Tiene su huellita destacada en el lugar 77, pegado a Luca en el
    muro, y cada obituario lleva al del otro con un toque (`palOf`, `visitPal`, `#obit-pal`). **Faltan el día de su cumpleaños y unas palabras de su
    familia: no inventarlos** (`message` va vacío a propósito; el 2012 sale de la edad que contaron, que se muestra tal cual con `age`); cuando lleguen, van en `seed.js` y hay que rehacer `fausto-og.jpg` (`__huellita.ogCard('fausto')`)
    y subirle el `?v=`. Es tan grande como Luca. **La frase de Luca («Alf siempre fue un
    perro») habla de ALF, el personaje de la tele**, porque Luca se le parecía: no hay ninguna mascota que se llame Alf (el 23/12 se publicó mal unas horas;
    `RETIRED` en `seed.js` la saca de las listas y libera su lugar, sin borrar datos). **Luca es siempre el primero** (`refresh()` en `main.js` ordena las
    destacadas como en `seed.js`; la base las devuelve por orden alfabético).
    En `spirits.js`: `siesta` (los dos en la mantita, `napspot.js` y `NAP_SPOT` en `world.js`, al costado de la entrada del salón: así los encontrás al llegar;
    `nap` dice cómo se acuesta cada uno, poses `belly` y `curl` de `petRig.js`), `escort` (si paseás a Luca, Fausto se suma suelto, sin correa; si se van volando,
    vuelve a esperar al jardín) y juegan más entre ellos. Se los acaricia sin despertarlos (`petNap`).
    Datos de aspecto que sólo valen para destacadas y compañeros (`lookFor`): `adult` (cuerpo de perro grande aunque sea mediano), `even` (un solo color parejo), `flop` (orejas
    dobladas hacia los costados) y `snout` en número. Los demás visitantes ven a Luca igual porque la presencia manda su `id`. Se miran en
    `/lab/cerca.html?que=fausto&solo` o `?que=juntos&poses=belly,curl`. Para probar: `__huellita.spirits.startNap(true)`.
    Una mascota que se topa con un poste o una pared prueba por el costado (`dodge`), y si queda del otro lado, a los 6 s aparece con vos (`stranded`).
  - **El Fausto gigante** (27/12, el homenaje; todo el año, en (-96, -172), a unos 200 m del salón; menú → Salir a pasear → «Fausto»). Mide 112 m: hay que mirar para arriba.
    `src/scene/guardianplan.js` = las cuentas en **medidas del claro** (metros desde él, +z hacia el jardín; `toGlade`/`fromGlade`): cuerpo que no se atraviesa (`BODY_AT`,
    `guardAt`), camino, huellas, ofrenda, y lo que los demás respetan (`inGuard` en ríos, casas, árboles, regiones, ciervos y pinos; `guardPush`/`aroundGuard`: volando, se lo rodea).
    `guardianshape.js` es la plastilina y `node scripts/esculpir-guardian.mjs` la convierte en `src/modelos/guardian.bin` (**correrlo si se toca un volumen**; se mira en
    `/lab/guardian.html`). `guardian.js`: una malla y un shader (pelo, ojos miel que te siguen, respira, parpadea, mueve orejas y cola; `caress(punto)` = una ola de luz por
    el pelo). De noche tiene estrellas en el pelo; de día va bien negro (si el cielo se refleja de más, queda gris). `guardianglade.js`: su claro, siempre verde, con flores, su nombre escrito
    en el pasto (se lee volando), una vela por cada una que le encendieron, el remolino de pétalos y la ofrenda con su foto (`visitHere`: su huellita se abre ahí).
    `src/guardian.js`: lo que pasa. La primera vez la cámara sube de a poco (`huellita.fausto.visto`); después, acariciarle una mano, acostarse entre las dos a mirarlo
    (`gestures.lie`) y, si vas con Luca, corre a echarse contra él. **Ni premios ni puntaje; el alebrije no se mete ahí** (`quiet` en `mount.js`). Un aviso, una sola vez, cuenta que está (`huellita.fausto.aviso`). Se baja solo a los ~9 s de entrar (él) y
    a menos de 185 m (el claro).
    **La cámara que mira para arriba** (`controls.setTall`): cerca de él se inclina sola lo justo para que entre su cabeza sin que vos te salgas por abajo, abre el campo 15° (`camera.userData.wide`:
    restalo si medís con `camera.fov`) y arrastrando se mira derechito para arriba. `body.mirando` corre los botones al costado. En pruebas: `__huellita.goFausto()`, `.guardian`, `.giant`, `.glade`.
  - **La cara de las mascotas** (22/12, `petFace.js`; se mira en `/lab/caras.html?que=luca|perro|gato|otro&zoom=1.9`): once huesos más en la misma
    malla (ojos, párpado de arriba y de abajo, cejas, comisuras y mandíbula), sin dibujos ni shaders nuevos. `faceRig` reparte el peso de cada
    punto de la cara (`faceSkin` en `petRig.js`: también lo usan los labios y el interior de la boca, que cerrada es una rayita). `FACES` son las
    emociones en números (`ternura`, `alegria`, `mimo`, `sorpresa`, `extrana`…) y cada número va con su resorte. Los ojos llegan antes que la
    cabeza, y al cambiar de emoción casi siempre parpadea. Quién elige: `FACE` en `spirits.js` según el estado (el reencuentro va
    extraña → sorpresa → alegría → mimo → ternura); si no dice nada, `moodOf` en `petRig.js` según lo que hace. **Luca** lleva la lengua afuera
    sólo en las caras con `lg`. Acariciar (`closeUp` en `main.js`): la cámara se arrima 4 s a su cara y vuelve sola.
  - **La cara de tu personaje** (22/12, `charFace.js`; se mira en `/lab/gestos.html`): `MOODS` son las emociones en números y cada número va
    con su resorte. Desde afuera: `me.smile(k)`, `me.feel('ternura', segundos)`, `me.mood` y `me.gaze` (a dónde mira). `faceTick` en `main.js` decide.
  - **Pasos con luz** (`petalsteps.js` + `petalNote` en `audio.js`): cada pisada deja una florcita de cempasúchil que se abre y se apaga sola, tuya y de tu mascota.
  - **Paseos con historia** (22/12, `src/stories.js`, se baja recién al invitarte; `src/paths.js` busca el camino): después de ~70 s de paseo tu
    mascota te invita (botón «Seguir a …»; si te quedaste quieto y se fue a jugar, `AT_PLAY`, vuelve corriendo a buscarte) y te lleva a un lugar donde pasa algo chiquito: `vela`, `lucecita`, `semilla`, `rincon`, `monarca`. **Sin
    ganar ni perder, sin puntos ni apuro**. Cada historia es un `function*` que se avanza por cuadro con ayudas `s.*` (`lead`, `ask`, `say`, `frame`,
    `closeUp`…). La mascota obedece en el estado `led` (`spirits.direct(cue)`). Mientras dura, `computeAction` sólo ofrece lo de la historia y
    `body.story` esconde el resto. La flor que plantás queda (`huellita.flores`); las que viste, en `huellita.paseos` (menú → Paseos). Para
    jugarlas de punta a punta: `scripts/historias.mjs`; a mano, `__huellita.beginStory('rincon')` o `__huellita.invite()`.
  - **Transiciones** (23/12, `src/moves.js`): nada cambia de golpe: subir y bajar del trineo (vos y tu mascota), tomar carrera para volar, sentarse,
    entrar y salir de las casitas. Mientras dura una, `moves.on` es true, `controls.held` deja que la escena mueva al personaje y `body.escena`
    esconde la interfaz. En pruebas, esperar a `!moves.on` antes de mover nada.
  - **Saltar y correr** (23/12, `controls.jump()`, `controls.leap`, `src/scene/jumpfx.js`): espacio en la compu; en el celular, el botón `#jump-btn` (con
    `pointerdown`: con dos dedos en iPhone el `click` no llega) o tocar a tu personaje (`tappedMe`). Tu mascota salta con vos. Lo que levanta depende
    del piso (`LOOK`: nieve, pasto, madera, agua, nube). Shift corre, con la mascota a la par.
  - **La correa** (`src/scene/leash.js`): una soga con peso que se ve siempre que van juntos y nunca baja de un par de píxeles de ancho.
  - **Mariposas del jardín** (`src/scene/butterflies.js`; el ala está en `monarch.js`, compartida con `wings.js`): enjambres en un solo dibujo; si te quedás
    quieto una se posa en tu cabeza, y en el hocico de tu mascota si está tranquila. Son almas que vuelven: ni puntos ni premios.
  - **El río del jardín tiene cauce**: el suelo baja (`groundY`), así que vos y tu mascota quedan metidos en el agua.
  - **Recordatorios** (22/12, `server/push.js`, `src/remind.js`, `src/sw.js`): avisos en el teléfono por el cumple, el día que partió, el 1 y 2 de
    noviembre y (si querés) cuando alguien enciende una vela. **El aviso viaja vacío**: el teléfono le pide el texto a nuestra API
    (`/api/push/inbox`), así ningún nombre pasa por Google, Apple o Mozilla. Sin dependencias (VAPID con el `crypto` de Node; la clave se crea sola
    en `hu:vapid`: **no borrarla**, dejarían de llegar todos los avisos). Una pasada por día (`crons` en `vercel.json`, 13:17 UTC, idempotente).
    Velas: como mucho un aviso cada 6 h por huellita. El permiso se pide sólo al tocar «Activar». En iPhone hace falta tenerla en la pantalla de inicio.
  - **Espíritus**: `petRig.js` arma un `SkinnedMesh` por mascota (una sola malla, colores por vértice,
    brillo fresnel) y un animador que mezcla marchas (paso/trote/galope/saltitos) con acciones
    (`want.sit/lie/bow/rear/sniff/carry/tilt` y `trigger('jump'|'roll'|'shake')`). `spirits.js` es el
    cerebro: estados por espíritu (`idle`, `wander`, `zoomies`, `chase`, `bow`, `wrestle`, `ball`,
    `carry`, `rest`, `roll`, `greet`, `follow`, `explore`…), la pelota con física, huellitas de luz y
    chispitas. `setPack(memorials)` elige quiénes juegan; `walk(m, from)` saca a pasear.
    En el jardín se reparten por zonas (`zoneForIndex`): el Prado (`meadow`), la plazoleta de después del
    Puente del Arcoíris (`plaza`), claros del campo (`field`, cada uno con su `d.home` en `fieldHomes`) y
    el césped (`lawn`); `field` y `lawn` te acompañan al mundo abierto. Cuántos: 16 / 12 / 8 según la
    calidad: Alta / Media / Ahorro (`maxPack`). Los que están a más de 38 m de la cámara se animan ~8 veces por segundo (LOD).
    Cómo se ve cada uno sale de `m.look` (`server/looks.js`) o, si no hay, de un hash de su id.
  - **Nivel Ultra** (sólo escritorio, `src/ultra/ultra.js` + `blender/`): cuarto escalón de `quality.js`
    (`TIERS.ultra`), con el mismo comportamiento que Alta (sombras, sombras de contacto, MSAA) más extras. **En
    escritorio con equipo decente arranca solo** (`ultraCapable()`: 8+ núcleos, 8+ GB y una placa que no sea por
    software ni Intel HD/UHD; se elige otra en Opciones → Calidad, y en celular no existe). Se carga con
    `import()` dinámico, así que el celular no baja nada. Qué suma: (1) superficies horneadas en Blender
    (madera, pintada, piso, piedra, talavera, suelo) con relieve, brillo y oclusión: `textures.js` dibuja esos
    canvas más grandes y les multiplica el detalle (`setSurfacePack`), y `applySurfaces` cambia los Lambert
    marcados con `userData.surface` por Standard; (2) cielo HDR horneado como luz y reflejos
    (`scene.environment`); (3) un pase de color final (viñeta + tonos); (4) más pasto/flores/luces y sombras
    del sol a 2048; (5) **modelos horneados** (`blender/salida/models.bin` → `node scripts/empaquetar-ultra.mjs` → `public/ultra/models.bin`, de
    1,2 MB a 0,24 MB de descarga; lo lee `meshpack.js`: posiciones, normales con filos duros, oclusión por vértice e índices): `loadKit()` en `ultra.js` arma
    geometrías con la oclusión en `color`, y `buildHall(scene, colliders, tier, kit)` las usa: marco de los nichos
    (`kit.niche`), cuadritos de las vitrinas (`kit.cell`), mantel de los tres escalones de la ofrenda con cordón
    dorado (`kit.altar_cloth`/`altar_trim`; los papeles picados siguen aparte) y el marco de Luca con rosetones y
    corona (`kit.featured`) y el Puente del Arcoíris (`kit.bridge_wood`: tablas con huecos, vigas, postes y dos
    pasamanos; `kit.bridge_stone`: las bases; `river.js` los usa en vez de las cajas; las flores, faroles y choques
    siguen en JS). Los faroles (`kit.street_lamp`, torneado en Blender; el vidrio luminoso, el halo y la luz siguen en JS) y
    los bancos de la plazoleta (`kit.bench`, madera + hierro con `split`, veta a lo largo de x con `grain: 'x'` en
    `UV_BOX`); `buildWorld(scene, tier, kit)`. El cantero redondo de la plazoleta (`kit.planter`: zócalo con 16 tableros en relieve + moldura clara con filete, `split`; la tierra sigue en JS). Las vigas de la pérgola (`kit.hall_beam`, de largo 1: se estira en x y su textura repite el mismo largo) y el mástil central (`kit.hall_pole`, torneado con anillos). Los atriles de pie (`kit.easel_legs`: patas y travesaño; `kit.easel_gold`: marco dorado moldurado con arquito + maceta blanca tras el `split`; el paspartú y los carteles siguen en JS). El muro del salón: cornisa (`kit.hall_cornice`) y zócalo con barandas (`kit.hall_trim`) por dentro, y por fuera zócalo de piedra (`kit.plinth`) + listones verticales instanciados cada 0,4 m (`kit.batten`); los tres de largo 1 se estiran por tramo, el listón se repite. La fuente de los pisos altos (`kit.fountain`, con UV cilíndrico `UV_CYL`), la mesa baja (`kit.lounge_table`) y las macetas de los pasillos (`kit.pot`, otra malla porque lleva color de vértices). Los pilares de la pérgola del salón (`kit.hall_post`: fuste pintado + zócalo y ménsula de piedra; las vigas y el
    mástil central siguen siendo cajas). Las vitrinas del salón (`kit.vitrine`: cuerpo, zócalo, cornisa, divisores y estantes) y los sillones (`kit.sofa`:
    tela + almohadones con `split`, se estira en x al ancho de cada uno). Los ascensores (`kit.lift_front`: tableros tallados + cornisa; `lift_brass`: marco de la puerta, indicador,
    placas y pasamanos; `lift_door`: la hoja; `lift_cabin`: tableros y molduras de adentro; `createElevator(..., kit)`).
    **Naturaleza en Ultra** (sin Blender, todo en `tier.ultra`, Alta queda igual): (a) el **campo de viento** `windGust(p, t)`
    (`WIND_GLSL` en `world.js`, dirección `WIND_DIR`; la copia en `air.js` tiene que ser idéntica): frentes de ráfaga que
    cruzan el jardín; lo leen el pasto (hojas de 6 filas, `makeBladeHD`), las copas y las tarjetas de hojas; `withWind`
    sólo lo agrega si el GLSL lo nombra. (b) Árboles, pasto y agua: ver **Naturaleza** más abajo (todos los niveles).
    (c) Agua del río (`river.js`, `defines.ULTRA`): capa extra de arruguitas, estrellas que se
    reflejan y titilan, cáusticas en el fondo cerca de las orillas. (c2) El estanque (`pondUltraMaterial` en `world.js`: olitas empujadas por el viento, cielo y estrellas reflejados, gotas con anillos, cáusticas) y el valle abierto (pasto con `windGust`, copas con normales suaves que se mecen con la ráfaga). (d) `scene/air.js` (`createAir`, sólo si `ultra`):
    polen dorado y ~150 pétalos/hojitas que giran y suben en las ráfagas, alrededor de la cámara, todo en la GPU.
    **Velas, flores, fuente, personajes y espíritus en Ultra** (10/12/2026, sin Blender salvo el vasito): (a) `kit.candle_glass`
    (vasito acanalado de 14 estrías, `build_candle_glass()`): `velaParts()` en `hall.js` lo usa con un Standard transparente
    **sin** `vertexColors` (la oclusión horneada lo oscurecía) y una llama `flameTextureHD` en capas (halo, cuerpo, núcleo blanco, base
    azulada); `buildHall` reinicia `velaKit` si cambia el kit. (b) Cempasúchil: `setUltraFlowers(true)` (desde `main.js`, **antes** de
    `buildWorld`) hace que `marigoldGeometry` arme 5 vueltas de pétalos curvos con normales suaves y color que va del rojizo del centro al dorado
    del borde, y `marigoldMaterial` suma terciopelo (borde y trasluz cálido; clave `marigold-velvet-u1`). (c) Fuente de los pisos altos:
    `fountainWaterUltra` (`hall.js`): ondas que salen de cada velita flotante, **reflejo de las llamas** (rayo de la cámara al punto espejado de
    cada llama; las posiciones van por el uniform `uC`, se actualizan sólo con la fuente visible), cielo de refilón y cáusticas.
    (d) Personajes: `setUltraCharacters(true)` en `character.js` (más segmentos y materiales Standard con reflejos).
    (e) Espíritus: `setUltraPets(true)` en `petRig.js` (Standard) y 3 capas de pelo.
    (g) **Luz que rebota y reflejo de los faroles** (`floorGlowMesh` en `world.js`, `tier.ultra`): por farol, un charco cálido y, en los del salón, una
    estela hacia la cámara (la imagen espejada del vidrio: llega a D·h/(c+h) del farol); un InstancedMesh aditivo por grupo. **El piso del salón está en
    y=0,16** (no 0): lo que se apoye ahí va más alto. (h) `?perf` en la URL muestra FPS, ms, dibujos, triángulos, shaders y texturas (`perfTick` en `main.js`);
    si Ultra queda 3 ventanas de 2 s por debajo de 36 FPS con la resolución al mínimo, se **ofrece** pasar a Alta (`onUltraOffer`; nunca solo).
    (i) **Haces de luz de los faroles** (`lampBeam` en `world.js`: cono abierto aditivo, un material compartido) y, en el obituario de escritorio,
    un desenfoque suave en los bordes (`.obit-blur`, `backdrop-filter` con máscara radial; se apaga en celular).
    (l) Calaveritas de azúcar (glaseado Standard con reflejos) y pan de muerto (más segmentos, Standard mate) bajo `setUltraFlowers`.
    (n) **Pelo de los espíritus en capas** (`petRig.js`, `setPetFur`): cada mascota suma 2 o 3 `SkinnedMesh` con la misma geometría y el mismo esqueleto
    (`spiritMaterial(rim, k, uniformsCompartidos, largo)`): el vértice se infla a lo largo de la normal (`uShell`) y el fragmento descarta hebras por
    celda (hash de `vSpiritPos`), cada capa con menos hebras; el aro de luz va al 30 % en las capas. Cuestan ~54k triángulos por mascota, así que
    `setFur(on)` las apaga a más de 15 m de la cámara (`FUR2` en `spirits.js`). Si tocás `createPet`, acordate de `shells` en `setOpacity`/`dispose`.
    (o) **Luz horneada del piso del salón** (`blender/bake_hall_light.py` → `public/ultra/hall_ao.webp`, `hall_gi.webp`, `hall_light.json`; `loadHallLight`/`createHallLight` en `ultra.js`, se arma en `main.js` justo después de `buildHall`): un solo disco a y=0,185 que
    MULTIPLICA el piso (blend `Zero`/`SrcColor`, el buffer es de punto flotante): la oclusión del cielo (Cycles; rincones del muro, pilares y ofrenda) y un rebote cálido de un rebote
    de velas y faroles contra el muro y el mantel (numpy: el compositor de Blender 5 no anda sin GPU). Multiplicar (y no sumar) conserva la veta de la madera.
    Si cambiás el plano del salón, la ofrenda o los faroles del salón, cambiá las constantes de arriba del script y volvé a hornear.
    (m) Rebote cálido aproximado: en Ultra el color de abajo de la luz hemisférica (`hemi` en `world.js`) es madera (`#523119`) en vez de marrón apagado; da calidez a los vientres de vigas, mesas y flores. No es luz horneada: eso sigue pendiente.
    (j) **Presupuesto de triángulos** (medido con `?perf`, contando todos los pases): Ultra pasó de ~4,4M a ~2,2M en el salón (Alta: ~1,7M). Pasto de 5 filas
    y 24.000 matas, cempasúchil de 4 vueltas, y el pase de sombras de contacto (`ao.js`) deja afuera toda malla instanciada de 250+ copias (pasto, flores,
    hojitas). Si sumás algo instanciado grande, medilo así. Papel picado con fibra y trasluz (`picadoMaterial`, bajo `setUltraFlowers`).
    (f) Obituario (`styles.css`, al final): viñeta cálida, nombre dorado, años con filetes, barra y flechas de vidrio con borde dorado, vela encendida
    que respira y motas de luz que suben (sólo con mouse: se apagan en celular y con `prefers-reduced-motion`).
    **`applySurfaces` tiene que llevarse también el código propio del material** (`onBeforeCompile`; `Material.copy` no lo trae): sin eso el suelo perdía
    el cauce y en Ultra **tapaba el río del jardín** (23/12; lo cuida `src/ultra.test.js`). Lo que se cambie en el suelo hay que mirarlo también en Ultra.
    **`applySurfaces` tiene que copiar `emissiveMap`** al pasar de Lambert a Standard: sin eso el emisivo blanco de
    las maderas se volvía un brillo parejo y las paredes salían lavadas (bug del 9/12, ya corregido). También los pilares del arco de entrada (`kit.gate_pillar`: una malla con dos materiales, fuste pintado y
    piedra; `split` en la cabecera de `models.bin` marca dónde cambia, y `boxUV` en `ultra.js` le da UV). El kit llega por `buildHall(..., kit)` y `createCozy(..., kit)` → `buildRiver({ kit })`. Los materiales de esas piezas son **copias** con `vertexColors` (`withAO` en
    `hall.js`): nunca prender `vertexColors` en uno compartido (sin atributo de color sale negro). Sin kit (Alta,
    celular o si no carga) quedan las cajas de siempre. Si cambiás medidas en `hall.js` (`PW`/`PH`, `steps`, el
    marco `fBorder`), cambiá también `blender/bake_models.py` y volvé a hornear. Si el paquete no carga, queda
    como "Alta". Las superficies nuevas creadas **después** de armar el jardín (p. ej. al cambiar de piso) no se
    mejoran. Cómo regenerar el paquete: `blender/README.md`.
  - **Modo Navidad** (`src/scene/navidad.js` + `blender/bake_navidad.py` → `blender/salida/navidad.bin` → `scripts/empaquetar-modelos.mjs` → `src/modelos/navidad.bin`, **todos los niveles,
    celular incluido**): temporada del 1/12 al 6/1 (`inSeason`); Opciones → "🎄 Navidad" lo apaga o prende fuera de temporada
    (`setNavidadChoice`, clave `huellita.navidad`, se borra si coincide con el calendario) y `?navidad=0/1` lo fuerza. Es una capa
    encima del Día de Muertos (no lo reemplaza). Qué hace: (1) **paquete horneado** (baja en ~0,5 MB; lo lee `src/meshpack.js`, ver Carga. El original de Blender, parecido a `models.bin`:
    posiciones uint16 cuantizadas en la caja `lo`/`hi`, normales int8, color **sRGB** uint8 con la oclusión ya multiplicada, índices
    uint16/uint32 y `extra` por pieza): árbol gigante de 12 m con 19 pisos de ramas caídas y nieve en las puntas (`extra`: adornos,
    luces en espiral y la estrella), guirnalda de oropel, estrella, reno parado/echado + cabeza aparte (mira al personaje, pasta,
    respira, se sacude si lo tocás: `poke` + `jingle()`), **reno que se mueve** (`reindeer_trunk` sin patas + `reindeer_leg_f`/`_b`
    con la cadera en el origen; `extra.hips` dice dónde colgarlas; `deer.js` los une; `walkStep` lo hace dar vueltas a un claro, parar a pastar y quedarse
    quieto si te acercás a menos de 2,6 m; su círculo de choque se mueve con él), trineo con patines, muñeco de nieve, corona, bastón de caramelo y regalo.
    `loadNavidadKit` pasa el color de sRGB a lineal con una tabla (`LIN`): **sin eso los colores salían pastel**. (2) `applyWinter`:
    `uWinter` en el cielo de `world.js` (enfría los rosas y suma una aurora hacia −z), paleta `WINTER` en `heaven.NIGHT`, más niebla,
    colinas nevadas y pasto escarchado más bajo (`userData.snowKeep` multiplica la cantidad en `setQuality`). (3) `snowCover(roots)`:
    nieve acumulada en **cualquier** Lambert/Phong/Standard (normal hacia arriba + ruido + destellos), salvo bajo techo (círculo del
    salón y los pasillos) y lo marcado `userData.noSnow`; cantidad por material en `userData.snowCover` (suelo 1, camino 0,22).
    Encadena el `customProgramCacheKey` original. (4) `createNavidad`: nieve que cae (Points alrededor de la cámara; 3400/2400/1500/900
    según calidad; se apaga bajo techo y en los pisos altos cae al 70 %), el árbol en la plazoleta con bolitas que titilan (instanceColor HDR → bloom), regalos, un **arbolito en el salón**
    (el mismo árbol a 0,22 con adornos y luces agrandados, `addTree(group, boost)`; busca lugar libre cerca de la ofrenda y va en `inHall`),
    renos con trineo, muñecos, coronas en los faroles, en la entrada del salón y sobre la puerta de cada ascensor, bastones con guirnaldas
    de luces en el camino, luces sobre el muro del salón y festones de lamparitas por dentro, bajo la cornisa (salvo frente a los ascensores). (5) En `main.js`: papel picado de posada (`PICADO_COLORS`), gorros de Papá Noel (`setXmasHats`),
    farolitos de papel rojos/dorados/verdes (`setXmasLanterns`, antes de armar el jardín), pisadas en nieve, sin grillos y, en el jardín, un **vals navideño
    propio** de cajita de música con cascabeles (`WINTER_WALTZ` en `audio.js`, en Sol mayor como el colchón; `setWinter`), la patada a la pelota levanta nieve (`offerFx.setSnowKick`) y un aviso una vez por sesión al terminar la intro.
    Costo medido en el celular (Ahorro, plazoleta): +15 dibujos, +12 shaders, +160k triángulos. Si cambiás el plano (plazoleta,
    camino, faroles, salón) revisá que no quede nada encimado (`findClear` busca lugar libre para renos y muñecos).
    Los halos de los farolitos de papel se apagan cerca de la cámara (`nearFade` en `lanterns.js`): a 2 m lavaban media pantalla.
    **Huellitas en la nieve** (`createPrints` en `navidad.js`): un InstancedMesh de calcos (pezuña, bota y patita en una textura de
    canvas) que **multiplican** el suelo (blend `Zero`/`SrcColor`) y se borran solos (~1 min, edad en el shader con `aBorn`). Dos anillos:
    botas (260; 170 en Ahorro/Media) y animales (420/240), así la manada no borra tu camino. `main.js` llama `xmas.footprint(x, z, heading)`
    con cada paso que suena a nieve; los renos marcan cada pezuña al apoyarla (`rig.onStep`, y `planted` en `deer.js` para la manada) y las
    mascotas cada patita (`spirits.pawPrint` → `xmas.pawPrint`). `snowyGround` dice dónde no se marca.
    **La manada de afuera** (`createHerd` en `wonders.js`): a pie, si te acercás a menos de 11 m (o tocás a uno) para, te mira y te espera; no se
    la atraviesa (tres choques que siguen a los más cercanos) y el botón de acción es "🦌 Acariciar al reno" (`xmas.nearestDeer`, también
    para los del jardín). El toque tiene margen (`herd.under`): de lejos son finitos. Volando, corren con vos como siempre.
    **Trineo del cielo** (`createSkySleigh`): con las mismas piezas horneadas en silueta (`MeshBasicMaterial` oscuro sin
    niebla), 2 o 4 renos galopando, riendas doradas, farolito y estela de chispitas (`Points`). Cruza cada 80-130 s (el
    primero a los ~1 min), sólo afuera en el jardín; si la cámara mira hacia la luna (`MOON`, igual que en `world.js`) pasa
    por delante. Cascabeles con `jingle(hits, vol)`. Para no compilar en pleno vuelo queda "visible" a y=-5000 (lo
    descarta el recorte) y la estela con `drawRange` 0. Para probarlo: `?debug` y `__huellita.xmas.flySleigh()`.
    **El muñeco de nieve de todos** (`createSnowman` en `navidad.js`, `SNOW_GOAL` = 9): uno por día en el claro a la derecha
    del camino antes de la plazoleta. `GET/POST /api/snowman` (`store.snowman`/`snowmanAdd`: `hu:snow:<día>` y hasta
    `SNOW_EACH` = 3 puñados por `sid` por día; también en el modo demo de `api.js`). Etapas: montoncito, la bola de abajo
    que engorda (1-3), la del medio (4), la cabeza (5), ojos y nariz (6), botones y sonrisa (7), brazos y bufanda (8) y el
    sombrero con un halo (9). El cartel (canvas) muestra el avance. En `main.js`: botón de acción "⛄ Sumar nieve" a menos
    de 2,8 m, tocarlo (`kind: 'snowman'`), `addSnow()` y la sincronización cada 30 s cerca o 2 min lejos (no en el latido:
    no sube su costo). Los otros visitantes dejan pisadas con `avatars.onStep` (un paso cada 0,62 m caminados).
    **La fogata** (`createFireplace` en `navidad.js`; piezas `fire_ring`, `log_seat`, `stump`, `mug`, `blanket` de
    `bake_navidad.py`): en el claro a la izquierda del camino (cerca de x=-10,5, z=10,5). Tres troncos (dos con manta
    escocesa), un tocón con dos tazas de chocolate que humean y el fuego. **No hay luz de verdad** (sumarla recompila todo
    y cuesta en el celular): llamas con shader (`flameMaterial`, de frente a la cámara pero paradas), un disco aditivo en
    la nieve, un halo, chispas y vapor que suben solos en el shader, y `fireLit(mat)` suma la luz cálida del fuego en los
    materiales de la fogata (`uFire`, `uFlick`: el mismo titileo para todo). Sentarse: `xmas.fire.nearestSeat` → el botón
    "🔥 Sentarse junto al fuego" usa `sitOnSofa` (con `fire: true` cambia el aviso) y te da una **taza de chocolate**
    (`xmas.fire.makeMug()`, el mismo material de las tazas del tocón, con vapor) que el personaje sostiene y de la que toma
    sorbitos (`me.holdMug(obj)` en `character.js`; la suelta al pararse, lo controla el ciclo de `main.js`). Sonido: `setFire(k)` en `audio.js`
    (soplo grave + chasquidos), según la distancia, junto con el río. **Carámbanos** (`icicles`, tramos de 1 m; 1,5 m en
    Media/Ahorro): por fuera del muro del salón, bajo la cornisa, salvo frente a los ascensores; van en `inHall`.
    **Trineo volador** (`src/scene/sleighride.js`, `createSleighRide`; lo arma `navidad.js` con `kit.sleigh` y los renos
    que caminan): estacionado cerca de la plazoleta con 2 renos (4 en Alta/Ultra), riendas doradas y farolitos. Botón de
    acción "🛷 Subir al trineo" a menos de 2,6 m (o tocarlo); si estás paseando a tu mascota, sube con vos y se sienta a tu
    lado (`spirits.seat(seat)` → estado `ride`; al bajar, `spirits.unseat`). Modos: `parked` → `takeoff` (galopa y sube a
    ~15 m) → `fly` (la palanca o WASD giran y suben/bajan, Shift/espacio acelera; **se vuela para cualquier lado**, sin
    límite: `ROAM = Infinity`; no baja de `floorAt`: 4,2 m sobre el suelo, 8 m cerca de árboles/faroles/bancos de
    `colliders.circles` y `openCircles`, más sobre el ahuehuete, el árbol, el salón y las casas del pueblito con
    `colliders.roofAt`; mira 7 y 15 m adelante para subir antes de llegar) → `home` (curva de regreso que también pasa por
    arriba de lo que haya; desde lejos va más rápido, ~30 s como mucho, frenando recién al llegar: `homeSpeed`) → `parked`.
    **El trineo del piso 99** (`xmas.rideUp`, el mismo `createSleighRide` con `upper: true`): estacionado en la terraza de
    nubes al costado de la entrada del salón (13, 9), en `upRoot` (fuera del suelo del jardín); `xmas.setTopFloor(v)` lo
    muestra y prende sus choques sólo en el último piso (lo llama `goFloor`). En `main.js`, `activeRide()` elige el trineo
    del piso donde estás y `sleighRide` es en el que vas. Sus estrellas van entre los pilares del valle y arriba de sus
    árboles; `extraFloor` (`valleyClearance`) y `avoid` (`valleyNearest`) de `valley.js` no lo dejan atravesar un pilar.
    **Pingüinos y muñecos de nieve del piso 99** (`src/scene/penguins.js`, `createPenguins`, lo arma `navidad.js` en
    `upRoot`): una colonia (9 adultos y 5 pichones; 6 y 3 en Ahorro/Media) a la izquierda de la entrada del salón, en
    (-15, 29) r 12,5. Geometría propia (cuerpo con cabeza, pico, ojos y patas con color por vértice + dos aletas) en tres
    `InstancedMesh`: tres dibujos para todos; los pichones son el mismo cuerpo chico teñido de gris (`instanceColor`).
    Estados: `idle`, `walk` (bamboleo), `dive`/`slide`/`stand` (se tiran de panza y se deslizan), `curious` (si te
    acercás, te miran y ladean la cabeza), `greet` (al tocarlos o con el botón "🐧 Saludar": aletean y saltan,
    `penguinChirp` en `audio.js`). Los pichones siguen a su papá. Choques que se mueven con ellos (`r` 0 fuera del piso 99:
    `setActive`). Como se mueven, la esfera para tocarlos se fija a mano (`boundingSphere`). Nueve muñecos de nieve
    (`kit.snowman` instanciado; seis en Ahorro/Media), entre ellos una familia a la derecha de la entrada; choques en `upSnow`.
    **Al bajarse del trineo** (`leaveSleigh`): `controls.freeSpot` busca un lugar libre al costado y te deja mirando para
    afuera; y si alguna vez quedás adentro de un choque, `tryMove` te deja salir caminando (antes quedabas trabado).
    **Se baja en las mesetas del cielo** (23/12, `src/scene/skyland.js`; piso 99, trineo o alas): sobrevolando una meseta aparece «Bajar acá» (`landingAt` busca el lugar). Se camina
    con tu mascota sobre la nieve (`setSkyGround` → `groundY(x, z, true)`), se patina en su lago, se entra a la cabañita, y el borde no te deja caer (`edge`). «Volver al salón» te lleva y
    trae el trineo a su lugar. Las formas salen de `valley.js` (`mesaAt`, `lakeOf`, `pinesOf`, `cabinOf`): si se toca un dibujo, tocar la cuenta. Fuera de Navidad tienen pasto con florcitas y orilla de
    piedritas (el bloque `lawn` de `terrainMaterial`; la orilla, en el material del lago): si se cambia un verde, cambiar los dos. `uFeet[2]` es la sombra del trineo estacionado.
    **El valle del cielo es infinito y sembrado** (`valley.js`): el mundo se divide en celdas de `CELL` (92 m) y
    `cellItem(ix, iz)` decide con un hash qué hay en cada una (siempre lo mismo): un **pico** nevado (cono con crestas,
    50-98 m, nunca a menos de 150 m del salón), una **meseta** (con lago que se congela en Navidad, pinos nevados, a veces
    una cabañita con luz y una cascada que cae por el borde) o un **pilar** flotante con copas en flor (y a veces cascada);
    entre vecinos cercanos, puentes colgantes. Nada a menos de `CLEAR_R` (82 m) del centro; cerca del salón son bajos y
    crecen al alejarse. `rebuild()` (cada 14 m que se mueve la cámara) llena pools de `InstancedMesh` (un template por
    forma, unidad 1, con `aInfo` = alto, nacimiento, tipo, semilla) con lo que hay a menos de `VIEW_R` (335 m); lo nuevo
    **sube de las nubes** en 4 s (en la primera armada no: aparece ya puesto). Shaders propios: roca con estratos, grietas,
    líquenes y musgo/nieve arriba; picos con línea de nieve y roca a la vista en lo empinado; agua con olitas o hielo con
    grietas y destellos; cascadas con espuma y carámbanos en invierno; todo se funde en la bruma (`uHaze` → `uHorizon`)
    antes de `VIEW_R`. Las cabañas son `house_b`/`house_a` del pueblito (`xmas.cabinKit` → `heaven.setCabins`), sólo en
    mesetas que ya terminaron de subir. Choques del trineo: `valleyClearance(x, z)` (alto de lo que hay debajo) y
    `valleyNearest(x, z, y)` (lo más cercano, para empujar). Las nubes de algodón (`heaven.js`) se repiten cada `TILE`
    (600 m) con `WRAP_GLSL` y el mar de nubes va con la cámara. En Navidad (`heaven.setWinter(true)` → `valley.setSnow`)
    todo queda nevado. **La nieve, el hielo y
    las cascadas no pasan de ~0,9 de brillo** con el sol de frente: más que eso y el bloom las vuelve un manchón blanco.
    Los pilares son cilindros con pliegues y cornisas deformados **antes** de sacar el índice (si no, se rajan) y el color
    de cada cara sale de franjas por altura (`tint`), no al azar.
    **Montañas de verdad en el jardín** (`src/scene/mountains.js`, 21/12, sólo Navidad): **ancladas al mundo** (antes todo lo
    lejano iba con la cámara y nunca se llegaba). Sembradas por celdas como el valle: macizos en celdas de 170 m (pico + 1-2
    hombros, 50-180 m de alto) y lomas en celdas de 64 m, agrupados con un ruido de baja frecuencia (`rangeAt`), así hay
    cordilleras y llanos. Nada a menos de 250 m del salón (lomas: 150 m) ni sobre el camino de llegada. Se dibujan con pools
    de `InstancedMesh` por plantilla (4 picos, 2 lomas; con índice para que las normales salgan suaves) y dos niveles de
    detalle; se rearman cada 24 m (~0,25 ms). Shader propio: bosque de pinos en las faldas, roca con estratos, línea de
    nieve, canaletas, relieve fino en la normal, luna, aurora y una bruma que abajo es la niebla del suelo y arriba mucho
    menos; a `TERRAIN_VIEW` (1180 m; 760 en Ahorro) ya son niebla. En las regiones 'cordillera' hay colosos de 240-300 m. **Choques con la misma forma que la malla**: `terrainHeight(x, z)`
    (bisección del anillo) queda en `colliders.terrainAt`: el trineo sube antes de llegar (mira 25 y 45 m adelante) y su
    techo se corre arriba de la cumbre; la cámara no entra en la ladera y al caminar te frena el pie de la montaña
    (`createBlocker`). `terrainNear` saca de ahí casas (`village.js`) y árboles del mundo abierto (`setOpenReserve`).
    En Navidad el suelo es un disco de 1400 m (repetición de 8 m) y se esconden las colinas y el pueblito pintado del
    horizonte (iban con la cámara).
    **La cordillera del fondo** (`createFarRange` en `navidad.js`): ~54 montañas (34 en Ahorro/Media) a ~1260 m (805 en Ahorro) que van
    con la cámara, más allá de las de verdad: sólo dan el horizonte, casi tapadas por la bruma.
    **Cámara del vuelo**: se inclina en las curvas (`f.bank`) y abre el campo visual con la velocidad (hasta +13°);
    `ride.resetCamera(camera)` lo deja como estaba al bajar.
    **Cielo de invierno de día** (los pisos del cielo con `uWinter`): dos parhelios a los costados del sol, el círculo
    parhélico, un pilar de luz, el arco circuncenital, el halo de 46° y el horizonte rosado del lado opuesto al sol. 12 aros de estrellas para atravesar (`onStar`, `starChime`);
    `#sleigh-hud` muestra cuántas, una flecha hacia la próxima y "Volver" (`#sh-home`). El mejor puntaje queda en
    `huellita.sleigh.best`. Durante el vuelo `body.sleighing` esconde la interfaz y `controls.held` deja quieto al
    personaje (sentado en el trineo: `seatWorld`, `seatQuat`). **La cámara del vuelo está en modo `fixed`**, donde la palanca táctil
    normalmente no se activa: `controls.freeStick = true` mientras volás la habilita (sin eso, en el celular no se podía manejar). Viento (`setFlightWind`) y cascabeles en `audio.js`.
    **Más alto y acrobacias** (21/12): se sube hasta 260 m sobre el despegue (230 en el piso 99; `maxAlt()`) a 14 m/s
    (`CLIMB`), con altímetro a la izquierda (`#sh-alt`). Bien alto la cámara sube y mira hacia abajo y la niebla se abre
    hasta un 55 % (`sleighFog` en `main.js`; al bajarse vuelve a la densidad de antes, `sleighFogBase`). Dos botones a la
    derecha (y teclas E y Q en la compu): **vuelta al mundo** (`ride.loop()`, modo `loop`: un rizo vertical de radio 9-14 m
    en `LOOP_DUR` s; `rotation.x = -ángulo`, así queda patas para arriba arriba; la cámara se queda a un costado para ver
    el círculo entero) y **pirueta** (`ride.roll(dir)`: tirabuzón de `ROLL_DUR` s encima del vuelo, `f.roll` de 0 a 1, con
    caracolito alrededor de la línea de vuelo; si doblás, gira para ese lado). Tu personaje sigue al trineo con `seatQuat`
    y tu mascota con `seat.quat` (en `spirits.js`, estado `ride`). `canTrick`/`tricking`/`tricks`; `sleighTrick` en `main.js`.
    **Turbo** (`#sh-turbo`, se mantiene apretado; en la compu Shift o espacio): `sleighTurbo` en `main.js` prende `inp.boost`
    (+12 m/s). Con `setPointerCapture`, así anda con un dedo en el turbo y otro manejando.
    Para probar: `?debug` y `__huellita.boardSleigh()`.
    **Lago de hielo para patinar** (`createIceLake` en `navidad.js`; `ICE_LAKE` en `world.js`, en (-35, 17), r 8, lejos
    del ahuehuete): hielo con grietas y burbujas (canvas), orilla nevada, juncos, postes con guirnaldas de luces y coronas,
    un tronco con manta y destellos. `setIceLake(true)` lo activa (y `inFeature` deja de plantar ahí); en
    `controls.js` (`iceAt`, `skating`, `spin()`) sobre el hielo hay inercia: la palanca empuja y se sigue deslizando.
    Botón de acción "⛸️ Hacer una pirueta" (`skateSpin`); marcas de patín que se borran solas (`lake.mark`) y sonido
    `skate(k)` en `audio.js`. Las mascotas no patinan (caminan normal).
    **Guirnaldas de pino** (`pine_swag` y `bow` de `bake_navidad.py`): por dentro del salón, bajo la cornisa, tramos de
    pino con piñas, bayas y bolitas (se hornea a 1,9 m y se guarda con el ancho en 1: `NORM_X`; la app lo estira al largo
    de cada tramo) y un moño de terciopelo en cada unión; las lamparitas van por encima.
    **Cielo de invierno**: aurora de dos capas con rayos verticales que va del verde al turquesa y al violeta, hacia −z
    (`uWinter` en el cielo de `world.js`), una cinta tenue en el cenit y un halo de 22° alrededor de la luna.
    **El pueblito** (`src/scene/village.js`, `createVillage`; piezas `house_a` entramado, `house_b` troncos con galería,
    banco, leña y trineo, `house_c` alta de tablas azules con mirador y arbolito, `house_d` la panadería con vidriera,
    toldo a rayas, cartel con corazón y buhardillas, cada una con su `*_glow`; más `pine_snow` y `fence`): dos anillos de
    casas alrededor del jardín (~71 y ~88 m; uno solo en Media/Ahorro), de frente al jardín, y caseríos de 1 a 3 casas en
    celdas de 32 m de las afueras (hash, como las lagunitas), al infinito. Nunca en el agua ni sobre el camino de
    llegada (`onArrival`). Se rearma cada 10 m caminados con lo que queda a menos de 118/100/82 m (Alta/Media/Ahorro),
    hasta 14/10/7 casas por tipo. Choques en `colliders.village` (los lee `createBlocker` y la cámara) y los árboles,
    faroles y flores del mundo abierto les dejan lugar con `setOpenReserve` (world.js). Humo de chimeneas (`Points`,
    todo en el shader; no en `reduced`). **Textura sin UV**: `houseMaterial` clasifica cada fragmento por el color del
    vértice (nieve, madera, revoque, piedra, pintura) y le suma grano, veta, juntas, pinceladas o destellos, con relieve
    (normal perturbada con `dFdx`/`dFdy`) y un poco de luz propia cálida para que de noche no queden negras. La luz
    (`glowMaterial`) titila sólo en las lamparitas de colores (los vidrios naranja no: si no, salen a cuadritos).
    Cada casa pesa ~8–10k triángulos: si sumás otra, medí con `?perf`. En el horneado, las caras grandes se
    subdividen (`subdiv`) para que la oclusión de los rincones no oscurezca paredes enteras; las ventanas de la casa
    de tablas van 3,5 cm afuera (si no, los bordes de las tablas tapan el vidrio a rayas).
    **El mundo infinito y sus regiones** (22/12, Navidad; `src/scene/regions.js` + `wonders.js`): el mundo se divide en regiones de
    `RCELL` (680 m) y cada una tiene tipo y nombre propio, siempre los mismos (hash): `bosque`, `lago`, `farolitos`,
    `cordillera`, `gigantes`, `aurora` (arcos de hielo), `espejo` y `termas`. `AROUND` fija las 8 vecinas del jardín para que haya de todo cerca.
    `regions.js` no usa three (lo leen también `mountains.js`, `village.js` y `world.js` para dejar los claros libres).
    `createWonders` dibuja: pinares instanciados, lagos helados de 100 m que reflejan aurora, luna y estrellas (se patina en
    ellos: `onIce`), el valle de farolitos, árboles gigantes con hilos de luz, arcos de hielo que se atraviesan, nubes entre los
    picos (de 12-34 m para arriba), luces de pueblos lejanos, estelas de 7 estrellas que empujan el trineo (`ride.push`), una
    manada de renos que corre abajo tuyo, el **resplandor del jardín** (se ve desde lejos: siempre sabés dónde está casa) y tu
    **mascota hecha de estrellas** (`starPet`): a los ~32 s de vuelo lejos corre a tu lado en el cielo y se deshace en estrellas
    (en el celular parado va casi adelante: `aspect`). Choques: `colliders.wonderAt` (a pie) y `wonderTop` (volando).
    En `main.js`: `updateJourney` (niebla que se abre lejos y en altura, `openFog`; flecha al próximo lugar sin descubrir),
    `onPlace` (cartel con el nombre, guarda en `huellita.lugares`), `openPlaces` (menú → "Mapa de mis viajes") y
    `landSleigh` ("🛬 Bajar acá": se aterriza en cualquier lado; el trineo queda ahí y "Volver al salón" lo trae).
    La velocidad crece con la altura y con el turbo sostenido. **La luna, las estrellas y los cometas van con la cámara** y
    más lejos que las montañas. `updateOpen` (`world.js`) guarda el pasto y las flores de cada celda (`gfCache`) y planta lo nuevo
    de a una celda por cuadro: armar todo junto trababa el vuelo (14 ms → 3 ms). Todo lo que se sume acá: instanciado,
    animado en el shader y con la bruma compartida `wHaze`.
    Un choque con `low: true` frena al caminar pero no acerca la cámara (trineo, renos, pingüinos, troncos).
    Para probar: `?debug` y `__huellita.regions(0, 0, 3000)` da la lista con posiciones.
  - **El mundo de afuera todo el año, en verde** (23/12, `src/scene/wilds.js`): fuera de Navidad el mundo infinito es el mismo (mismas montañas, regiones, nombres,
    casas y lago de constelaciones), pero de verano: nieve sólo en las cumbres, laderas de pasto, lagos de agua donde se hace pie (`lakeInside` → `setLakeWet`;
    las mascotas nadan), techos de pasto con florcitas, arcos de cempasúchil y ciervos. **La variable `xmas` de `main.js` es la Navidad o, el resto del año, esto**:
    todo lo que use `xmas.` tiene que aguantar que falten `ride`, `lake`, `fire`, `ornaments`, `snowman`, `penguins`, `inHall`, `rideUp`.
    Qué manda: `uFrost` (1 nieve, 0 verde), el mismo uniform en montañas, casas, pinos y bruma; los lagos y los arcos son otro dibujo y se eligen al
    compilar (`GREEN` en `wonders.js`; el agua es la de `waterfx.js` con el reflejo de `mirror.js`). `horizon.js`: suelo hasta el horizonte, cordillera del fondo y luna,
    compartidos con la Navidad. Las casas y los ciervos salen del paquete de Navidad, que se baja **después de entrar** (`bringVillage` en `main.js` → `xmas.addKit`): las
    casas suben del suelo; el lugar ya está reservado desde el armado (`planVillage` en `village.js`). `greenPlaces()` cambia ícono y frase de lagos y arcos. Las casitas
    por dentro (`winter()` en `chalet.js` e `indoors.js`): arbolito en flor y macetas en vez de árbol y regalos. Se prueba con `?navidad=0&hora=16`; el recorrido, con
    `RECORRIDO_URL='navidad=0'`. Trineo, patinar, fogata, pingüinos y trencito siguen siendo sólo de Navidad.
  - **Día y noche según la hora** (22/12, `src/scene/daylight.js`): `dayAt(hora, base, out)` mezcla paletas (amanecer 5.3-7, día, tarde
    dorada, hora azul, noche 21.3-5.3) sobre la paleta de noche `NIGHT` de `heaven.js`; `heaven.setHour(h, instantáneo, estrellas)` pasa el
    tiempo rápido. `syncHour` en `main.js` lee el reloj cada 20 s; Opciones → «Cielo del jardín» (`huellita.sky`: auto, day, sunset, night,
    meteors) y `?hora=18.5` lo fuerzan. Todo shader propio toma la hora de `DAY_U` (uniforms compartidos) con `DAY_GLSL` (`dayLit`, `daySky`):
    si sumás uno, usalo o de día queda nocturno. **Nada recompila al cambiar la hora.** Con nieve, el sol no pasa de ~0,9. Ya no existe `setSkyMood`.
  - **Cositas que te trae tu mascota** (`src/scene/finds.js`): 14 con su modelito (`/lab/cositas.html`) y su peso según lugar, hora y estación.
    `findTick` en `main.js` (la primera a los ~40 s de paseo, después cada 75-150 s) llama a `spirits.seek`; estado `seek` en `spirits.js`:
    corre, olfatea, escarba, la trae en la boca y sube a tus manos (eventos `scent`, `found`, `gave`). Guardado en `huellita.cositas`; menú →
    «Lo que me trajo» (`openFinds`). Para probar: `__huellita.findNow()`.
  - **Bolas de nieve** (`src/scene/snowballs.js`, sólo Navidad): botón `#snow-btn` o tecla B (`throwSnow`). Un `InstancedMesh` y un `Points` de cupo
    fijo (también hace el vaho). Apunta sola a quien esté cerca de la línea (`snowAims`: visitantes, espíritus, renos, muñecos, pingüinos); si no le
    pega a nadie, los perros corren a buscarla (`snowhunt`). Los demás la ven con el gesto `❄️` (como mucho uno cada 5 s, por el costo del latido).
  - **Frío** (`src/cold.js`): sube en ~4 min afuera (más en la ventisca o volando) y nunca castiga: vaho, escarcha en los bordes (`#frost`, un
    canvas que se dibuja una vez) y tu personaje tirita (`me.cold`). Se va con el fuego, el chocolate, una casita o el salón; con tu mascota
    al lado no pasa de 0,62.
  - **Naturaleza** (22/12, rehecha dos veces; todos los niveles; se prueba en `/lab/flora.html?d=1`): tres archivos y una idea: nada se
    dibuja plano, **cada hoja y cada brizna guarda hacia dónde mira** y la luz la recorre.
    (1) **Árboles** (`flora.js`): ramas de verdad (`limb`), corteza con relieve (`barkMaterial`) y copas de tarjetas (`crownGeometry` +
    `leafMaterial`). La textura de hojas no son colores: rojo = luz, verde y azul = dirección (`packTexture`, sin corrección de color); la
    tarjeta pasa su giro (`vLfR`) para que la dirección acompañe. `puffs` parte cada nube en racimos (luz arriba, sombra abajo): es lo que
    las hace ver esculpidas. El corazón oscuro lleva hojas estampadas (si no, se veía una bola lisa). `createTreePool` es el pool
    instanciado del jardín y del mundo abierto. `uFrost`/`setFrost(true)` (antes de `buildWorld`) escarcha todo en Navidad.
    **El suelo donde no llega el pasto** toma el color de la pradera vista de lejos (`gFar` en `groundMat`, `world.js`; se mide contra el promedio de la
    textura porque la de Ultra es más oscura). Sin eso, a 35 m quedaba marrón y pelado.
    (2) **Pradera** (`meadow.js`, `createMeadow`): **un solo dibujo** de matas que acompaña a la cámara; cada mata está fija en el mundo y al
    quedar atrás reaparece adelante (`round` en el shader), dos tamaños de baldosa (cerca tupida, lejos rala). Dónde crece sale de una
    mascarita de 128x128 (alto y verdor) que se completa de a poco (1,6 ms por cuadro) con `grows()` de `world.js`: si sumás algo al suelo,
    agregalo ahí (y si aparece después, `world.meadow.reset()`). Espigas y florcitas por manchones; se abre con `uFeet`; en invierno asoma por
    manchones. Es un `InstancedBufferGeometry`: `ao.js` lo deja afuera. Volando a más de 41 m no se dibuja.
    (3) **Agua** (`waterfx.js`, `WATER_GLSL`): el fondo de arena y piedritas corrido por la refracción, redes de luz, color según la hondura
    (turquesa donde se hace pie) y espuma de orilla. Lo usan el río del jardín (`river.js`), el estanque (`pondMaterial`) y los ríos del
    mundo abierto (`openwater.js`); la orilla del jardín es `bankMaterial`. Los tres necesitan `...DAY_U` en sus uniforms (sin eso, de día
    reflejaban la noche violeta).
    **La corriente** (`wtFlow`): el dibujo avanza unos segundos y se funde con otra copia a destiempo; nunca `uTime * velocidad` con una velocidad
    que cambia de un punto a otro (a los pocos minutos queda hecho rayas). Las ocho piedras grandes del río del jardín (`uRocks`) abren la
    corriente y dejan estela.
    **El reflejo** (`mirror.js`): una copia a un cuarto de tamaño de lo recién dibujado (`createGrabPass`, después de limpiar los NaN) que el
    agua lee en el cuadro siguiente (`wtMirror`): se ven la otra orilla, los árboles y los faroles sin dibujar el mundo dos veces. Sólo trabaja si
    hay agua a la vista (`wantsMirror(malla)`); en Ahorro (sin composer) queda el cielo calculado.
    **El viento en los árboles** (`windTree` en `WIND_GLSL`): tronco que se dobla y vuelve, cada rama a su ritmo (`aTwig`) y la ráfaga que entra
    por un lado de la copa y sale por el otro. La corteza usa la misma cuenta: si se cambia una, las ramas se despegan de las hojas.
    **Pinares del mundo abierto** (`wonders.js`): a menos de 46 m (`PINE_NEAR`) cada pino es de ramas con agujas (`pineNearGeometry`, con
    `sprigTexture` de `pine.js`); más lejos, el liviano de siempre. El cambio lo decide el shader por instancia.
    Los de al lado de las casas son los mismos (`village.onFirs` → `wonders.firs`); los lisos del paquete (`pine_snow`) quedan escondidos, sólo para dar sombra.
    Los bancos de bruma (`mist.js`) se abren a menos de ~70 m: si no, cortan los árboles que los cruzan.
    Faroles: `lampGlass()` en `world.js` (vidrio cálido con degradé, no un cubo blanco) y charcos de luz en la nieve.
  - **Dibujar menos** (23/12; todos los niveles). El celular dibuja un tercio de lo que dibujaba (plazoleta: de 2.100 dibujos y 2,8 M de triángulos a
    670 y 1,5 M). Cinco piezas, y lo nuevo tiene que entrar en alguna:
    (1) `salonview.js`: lo de adentro del salón va en grupitos que se esconden si ninguna línea de vista les llega (`unseen` avisa a las sombras).
    (2) `lightfield.js`: farolitos de papel, llamitas y resplandores en tres dibujos (`addLamp`, `addFlame`, `dropLamp`; `cord` es el largo del hilo).
    (3) `fuse.js`: une en una malla lo quieto que comparte material; lo que se mueve lleva `userData.moves`.
    (4) `onlyseen.js`: en las mallas instanciadas con `userData.seen = {}` sólo se dibujan las copias a la vista (`tiny`: tamaño aparente mínimo;
    `salon: true`: también cuentan las paredes). `begin()` cambia la lista justo antes de dibujar y `end()` la devuelve: quien escribe, toca o
    proyecta sombra ve siempre todas. Para comparar: `__huellita.onlySeen.enabled = false`.
    (4b) También en `onlyseen.js` (`lost`): lo que la bruma tapa del todo no se dibuja (desde los arcos, a 700 m, el salón entero: 825 dibujos → 178). Sólo
    materiales con `fog`; lo que se tiene que ver de lejos lleva su bruma en el shader.
    (5) `lod.js` (`farGeometry`): la manada de lejos con la cuarta parte de los triángulos. La pradera se recorta por parcelas (`crop` en `meadow.js`).
  - **Nubes** (23/12, `src/scene/clouds.js`): cúmulos esculpidos en una textura (rojo: luz de arriba; verde: hacia qué costado mira; azul: espesor) que lee el
    shader del cielo: el sol las ilumina del lado que corresponde y a la tarde se doran. Se arman de a 2 ms por cuadro después de entrar y aparecen de
    a poco. **Pisos altos**: `looseClouds()` esculpe cuatro cúmulos sueltos y `looseCumulus` (`heaven.js`) los pone alrededor, dos capas por nube, en un solo
    dibujo (antes eran bolas con facetas: 280.000 triángulos). El mar de nubes tiene copetes de cerca y la sombra tuya y de tu mascota (`uFeet`); va con
    `renderOrder` 0,5: después de las sombras de contacto (1) las tapaba. Pingüinos y muñecos de nieve: `addShade` en `penguins.js`.
    En `daylight.js` hay un paso más, `LATE` (18 h): del celeste al naranja directo se pasaba por gris. De día la viñeta casi desaparece (`--vig`).
  - **Troncos y piedras** (23/12): `limb()` en `flora.js` armaba las caras para adentro (se veía la pared de atrás: parecía metal y la nieve quedaba
    abajo). Si armás geometría a mano, fijate que las caras miren para afuera. Todas las piedras del jardín salen de `rockGeometry` + `mossRock`
    (`undergrowth.js`). En `snowCover`: `userData.snowLast` pone la nieve después de que el material pinta, y `snowAfter` es GLSL para alisar abajo.
    En invierno la pradera deja penachos dorados enteros en grupos (`uFrost` en `meadow.js`), no puntas sueltas.
  - **Que nada tape al personaje** (`src/scene/peek.js`): `peek(material)` cala con un tramado lo que queda entre la cámara y vos
    (`updatePeek` cada cuadro). Si sumás algo grande y con ramas o colgante, pasalo por ahí. Un choque con `cam` (más ancho que `r`)
    acorta la cámara antes: así funciona el árbol de Navidad.
    **Agua del mundo infinito** (22/12): `streams.js` (ríos que bajan por los valles, con la misma forma para dibujar, chocar y sonar;
    `clearOfRivers` corre las montañas) y `openwater.js` (el shader del agua: corriente, orillas, hielo en Navidad).
    **El trineo no salta ni atraviesa** (`sleighride.js`): `glideFloor`/`glideCeil` miran el terreno más adelante y suben suave antes de
    llegar; `wonderHit`, `houseHit` y `terrainAt` son los sólidos (pinos, gigantes, arcos, casas, montañas). Una cumbre que apenas
    asoma por la ladera de otra no se dibuja (`buried` en `mountains.js`). `ride.comeTo(x, z)` = "🛷 Llamar al trineo" (`#call-sleigh`).
    **Estrellarse** (`src/scene/crash.js`, `sleighCrash` en `main.js`): sólo con el **turbo sostenido** (~2 s) y a más de 95 m del jardín se
    apaga la ayuda (`f.brave`) y te podés dar contra algo: tumbos, astillas, fuego (llamas que tapan y un charco de luz que
    multiplica la nieve: sumar luz sobre nieve da blanco), los renos se sueltan **sin lastimarse**. "Te apagaste un ratito…" y **tu mascota te
    encuentra y te trae de vuelta**: ella no puede lastimarse, es un espíritu (pedido del dueño). Se apaga en Opciones (`huellita.choques`).
    La escena espera al reloj del 3D (`ride.crashT`). Para probar: `__huellita.xmas.ride.crashNow('nieve')` en pleno vuelo.
    **Entrar a las casitas** (`src/indoors.js` + `src/scene/chalet.js`, que se baja recién al entrar): el interior es una maqueta en la
    capa `INSIDE` (2) de la cámara y las luces; `camera.layers.set(2)` esconde el jardín sin tocarlo (nada se recompila). Un solo
    `ShaderMaterial` con luces calculadas en el shader; las paredes que quedan entre la cámara y vos se esconden. Cuatro estilos, uno por
    casa (la panadería tiene mostrador). `colliders.inside` reemplaza a todos los choques mientras estás adentro y
    `setRoomFloor` fija el piso. Todo lo que tenga que verse adentro necesita `layers.enable(2)` (`setLayers`).
    **Ventisca** (`navidad.js`: `storm`, `startStorm()`): cada unos minutos la nieve corre de costado, la niebla se cierra, se oye y zarandea al trineo.
    **Pasto que se abre** al caminar: `uFeet` (`flora.js`), vos y tu mascota.
    **La entrada** (`#splash`): el dibujo de la espera es un SVG en `index.html` (`.splash-scene`; `html.sin-nieve` lo saca de la Navidad, lo pone
    `boot.js`) y cuando el jardín está listo (`.ready`) se va y queda el 3D de verdad con la cámara que respira (`waitingShot`).
    **Alas de monarca** (`src/scene/wings.js`, se baja al subir de piso: `ensureWings`): en la terraza de los pisos donde el valle ya salió de
    las nubes, el botón de acción es "🦋 Volar" (`canFly`, `boardWings`). Por fuera es igual que un trineo (mismas funciones y misma
    pantalla: `hudFor(true)` cambia los dibujitos). Planeo con peso: la picada acelera, la subida frena, el turbo aletea. 12 enjambres (un
    dibujo, todo en el shader) que se suman y te acompañan **por delante y alrededor** (atrás taparían la cámara). Tu mascota vuela al lado
    con sus alitas (`seat.run` en `spirits.js` = galopa en el aire). No se choca: `valleyNearest` desvía y las nubes devuelven. "Volver"
    trepa los picos que haya en el medio. `createWindRibbons`: las cintas de viento de todos los pisos altos. En la tradición, las monarcas
    son las almas que vuelven: no convertirlas en puntos ni premios.
    **Desde el jardín, fuera de Navidad** (el trineo es de Navidad): las alas esperan abriéndose y cerrándose en el círculo de cempasúchil
    (`WING_RING` en `world.js`, `wingspot.js`; `xmas.ring`), se bajan solas a los pocos segundos de entrar (`ringTick`) y se vuela desde ahí o, ya
    afuera (a más de 62 m), con el botón de arriba (`#call-sleigh`, que en verde dice «Volar»). Es el mismo `wings.js` con el aire de `groundair.js`:
    `from(lugar, rumbo, aire, círculo)`. Se roza el pasto, se baja en cualquier claro (`flat`) y «Volver» trae al círculo. `ride.upper` es falso ahí:
    así andan las regiones, las estelas y tu mascota de estrellas. `clearHeading` elige para dónde despegar sin árboles.
    **De día lo que brilla tapa en vez de sumar** (`DAYGLOW` en `wonders.js`): sumar luz sobre el cielo celeste daba puntos blancos.
    **Ahorro**: `fogorder.js` mezcla la niebla de three antes del tono, como los shaders propios (si no, los pinos quedaban más pálidos que el suelo).
    **El valle** (22/12): agujas (`needleItem`, grilla de 46 m, zonas tupidas y abiertas, siempre lejos de lo que hay en su celda), islas
    flotantes (`isle`; reemplazan a las toscas de `skymagic.js`), arboledas al pie, relieve en la luz de la roca (`hgt` con `dFdx`) y aire en
    capas azules (`HAZE_GLSL`, `LOW_Y`). Los colores van en `HEAVEN` (`heaven.js`): nada pasa de ~0,9 o el bloom lava todo en blanco.
    El trineo del 99 **esquiva** las agujas (`avoid` en `navidad.js` devuelve cuánto girar) y trepa a 20 m/s como mucho: sin ese tope
    subía a 125 m/s al rozar un pico. Las estrellas no se ponen sobre agujas ni islas.
    **Shaders propios en calidad Ahorro**: no hay composer, así que tienen que terminar con `#include <tonemapping_fragment>` y
    `#include <colorspace_fragment>` (al cielo y al mar de nubes les faltaban y se veían mucho más oscuros que en Media/Alta).
  - **Emoción** (22/12): (1) `ornaments.js`: medallones con la foto de cada huellita en el árbol de la plazoleta (Luca y las tuyas
    primero, el resto rota por día; `dressTree()` en `main.js`); tocarlos abre su obituario. (2) **Reencuentro**: la primera vez
    que sacás a pasear a tu mascota en cada visita aparece lejos, te reconoce y viene corriendo (estado `reunion` en `spirits.js`,
    evento `'reunion'`). (3) **Nochebuena** (24 y 25/12, o `?nochebuena`): junto al árbol, "✨ Encender la Nochebuena" suelta un
    farolito con el nombre de cada huellita y suenan campanas (`lightEve`). `pine.js`: las agujas y la nieve de las ramas del árbol.
  - `src/api.js`: cliente HTTP + **modo demo** (localStorage) si no hay base de datos.
    Una vez usado el jardín compartido, un corte de internet ofrece reintentar y no abre otro jardín
    privado. `src/migrate.js` recupera huellitas, fotos, voz, diarios, libros, regalos, notas y gestos
    locales por lotes; remapea los permisos, preferencias y el progreso del día. El servidor usa un
    script Redis para guardar cada registro junto con su recibo, incluso si se pierde la respuesta.
  - **Compartir** (`src/share.js`, `server/page.js`): cada huellita vive en `/h/<id>` (los links viejos
    `#h/<id>` siguen andando). El servidor devuelve la app con título, texto e imagen de esa huellita
    (Vercel: rewrite `/h/:id` → `api/handler.js?page=:id`, que lee `dist/index.html` incluido con
    `functions.includeFiles`, o lo pide a sí mismo, o devuelve una página mínima que redirige).
    La imagen: `og` de las destacadas (`public/huellitas/luca-og.jpg`), la tarjeta que sube la familia
    (`drawOgCard`, 1200x630, liviana: < 280 KB) o su foto. **`OG_VERSION`** (`share.js`): al cambiar el
    diseño de la tarjeta, subila en uno y quien cuida cada huellita la vuelve a subir sola al abrirla
    (cambia el `?v=` y WhatsApp toma la nueva). Las etiquetas van al principio del `<head>`
    (`injectMeta` saca las viejas y pone las nuevas, con `og:site_name`, tipo y medidas si se saben).
    La función de Vercel responde `HEAD` (antes 405: algunos robots de vista previa preguntan así).
    Si cambiás `public/og.jpg` o `luca-og.jpg`, subí el `?v=` en `index.html`, `page.js` y `seed.js`.
    Invitar: `?de=<nombre>&l=<código>`; la primera vela de quien llega suma al código (`hu:ref:<código>`).
    El texto que acompaña cada link sale de `inviteText()` en `main.js`; "Enviar por WhatsApp" usa `wa.me`.
    **Guardar y compartir imágenes** (`src/saveimg.js`): en iPhone "Guardar" abre la hoja de compartir
    *sin texto* (si no, iOS esconde "Guardar imagen") y si no se puede, se pide mantener apretada la
    imagen; en la compu y Android es una descarga de verdad (el `<a>` va adentro del `<dialog>` abierto,
    afuera queda inerte). Las imágenes se pintan y comprimen **antes** del toque (`keepBlob`,
    `shareBlob`, `lastPhoto.blob`): `navigator.share` falla si pasa mucho entre el toque y la llamada.
    Todo en JPEG. **Fotos con franjas** (`src/photoTrim.js`): `contentRect`/`drawCover` recortan las
    bandas negras o blancas de las capturas de pantalla al subir, en el 3D, en la ficha y en las tarjetas.
    `src/photo.js`: polaroid del modo foto (captura del canvas en el mismo cuadro en que se dibuja,
    `captureNext` en el ciclo).
  - `src/game.js` (gestos del día, racha, Glow guardado), `src/guide.js` (la sexta etapa),
    `src/quality.js` (calidad + resolución adaptativa), `src/audio.js` (todo sintetizado).
    **Bordes suaves**: con bloom el lienzo va sin antialias; en la compu en Alta hay MSAA 4x en el composer y en
    el resto (celulares, Media) un pase FXAA después de `OutputPass`. Nada de MSAA ni SMAA en el celular (se
    comen memoria gráfica y el iPhone cierra la pestaña: el 3/12 dejó de cargar en iPhone).
    **Sombras de contacto** (`src/scene/ao.js`, GTAO de three.js): sólo en la compu en Alta, justo después del
    `RenderPass`. Vuelve a dibujar la escena para sacar profundidad y normales (no lee recortes: lo que lleva `alphaTest` con dibujo queda afuera; un `ShaderMaterial` con `discard`, como los pinos de cerca, necesita `userData.noAO`,
    si no salen los cartones enteros; y el cielo de arriba va con `noAO`, si no los pilares se veían a través de las nubes); deja afuera lo transparente,
    lo aditivo, los sprites, puntos y líneas (si no, cada halo de luz deja una mancha), y su mezcla no oscurece
    lo que brilla (velas, faroles: si no, se apaga el bloom). Si la calidad baja a Media, se apaga (`aoPass.enabled`).
    **Calidad: Alta por defecto.** Lo que elige la persona en Opciones queda en `huellita.quality.v3`.
    Auto arranca siempre en Alta; se elimina la antigua penalización `huellita.quality.auto`.
    La carga, intro, menús, viajes y pérdidas de contexto no cuentan para cambiar de calidad, **pero la
    resolución se ajusta siempre** (intro, vuelos, obituario, menús; sólo se ignoran cuadros sueltos de
    más de 0,5 s): con la resolución congelada la intro de 22 s iba a resolución completa en el celular.
    Primero se ajusta la resolución. Después de estabilizar 8 s, sólo tres ventanas seguidas de 2 s a menos de 24 FPS,
    con la resolución ya al mínimo, pasan a Media **en la misma sesión y sin recargar**: menos pasto,
    flores, luciérnagas, luces y espíritus, y sin sombras de día; se conserva el bloom. **Nada que obligue a
    recompilar**: las luces sobrantes van a intensidad 0 (esconderlas cambiaba la cantidad de luces y
    recompilaba todos los materiales de golpe: 1,5 s de pantalla congelada en el emulador, peor en iPhone). La próxima
    visita vuelve a Alta. Si Media tampoco alcanza, se ofrece Ahorro, nunca se activa solo. Una
    calidad elegida a mano no se cambia automáticamente. Pruebas en `src/quality.test.js`.
    Si el 3D se pierde (`webglcontextlost`), la escena se recupera con
    `webglcontextrestored` en la misma página, conservando al personaje y sin reiniciar la entrada.
    Mientras se recupera, no se dibuja ni se permite entrar. Si tarda más de 12 s, se ofrece un
    reintento manual: **no volver a recargar automáticamente** (provocaba cargas repetidas al aparecer
    el botón de entrada). Recuperar el contexto no cambia ni guarda otra calidad.
    **Excepción acotada (iPhone sin memoria)**: si se pierde con la página a la vista y no vuelve en 4 s, se
    recarga **un escalón más abajo sólo por esa visita** (`stepDownForSession`, `sessionStorage`
    `huellita.quality.session`): como mucho dos veces (Alta → Media → Ahorro). La próxima visita (otra
    pestaña) vuelve a Alta. La calidad elegida a mano nunca se toca.
    **Pestaña caída (iPhone sin memoria)**: Safari cierra la pestaña sin avisar y la recarga ("Se volvió a
    cargar la página debido a que ocurrió un problema"). `huellita.quality.alive` (sessionStorage) se marca
    al cargar y al volver a verse (`bootAlive`) y se borra al ocultarse o cerrarse normal (`bootOk`, también en
    `pagehide`): si `pickTier` la encuentra puesta, la carga anterior murió y esta va un escalón más abajo, y
    **ese teléfono lo recuerda 7 días** (`huellita.quality.crash` en localStorage; elegir calidad a mano lo borra).
    **Perdido de fondo** (volvés de otra app): al volver se esperan 3 s a que Safari lo devuelva; si no, se
    recarga en la misma calidad (Safari a veces no lo devuelve y el jardín quedaba congelado). Si ya se
    recargó solo hace menos de 30 s (`huellita.gl.reloadAt`), no recarga otra vez: ofrece reintentar.
    **Memoria en el celular** (el iPhone cuenta la memoria gráfica de la pestaña y la cierra si se pasa; el
    3/12 un iPhone 14 no llegaba a entrar). Lo que se hizo, medido con Chromium en tamaño iPhone: de ~1,13 GB
    a ~0,8 GB. No lo deshagas: (1) los espíritus van **con índice** (`petRig.js`; desarmados eran 5 veces
    más vértices, ~50 MB); (2) el papel picado es **una sola hoja blanca con los cuatro dibujos,
    teñida por hojita** (`picadoSheet`, `picadoStrands`: todas las tiras en un dibujo; eran 28 texturas, una por color); (3) **una sola textura por foto** en todo el salón
    (`petTexture` en `hall.js`; antes hasta 6 copias por huellita) y en el celular a 576x720;
    (4) **en el celular, el lienzo de cada textura fija se suelta apenas se sube** (`scene/release.js`,
    `releaseAfterUpload`; ~140 MB): sólo para dibujos que no se redibujan ni se clonan (talavera, piedra y
    tablas del piso se clonan: no). Si un cartel se redibuja con las tipografías, se suelta después
    (`release: 'fonts'`). Una textura soltada que se vuelve a subir queda de un color y avisa en la consola
    (`textura soltada vuelta a subir`). Por eso, si vuelve el contexto gráfico (`webglcontextrestored`) y hay
    lienzos soltados, se recarga la página. La miniatura de los fondos sale de `backgroundThumb`, no de la textura;
    (5) con bloom, el lienzo va sin buffer de profundidad (`depth: !tier.bloom`).
  - **Carga** (4/12/2026; WebKit en tamaño iPhone: de ~5,5 s a ~4 s hasta "Entrar"). No lo deshagas:
    (1) **Tipografías propias** en `src/fonts/` + `src/fonts.css` (las mismas que Google entrega a iPhone,
    Android y Mac, licencia OFL; un archivo por idioma con `unicode-range`). Sin la hoja de Google no hay otro
    dominio que bloquee el primer dibujo; Nunito (sólo la usan los carteles del 3D) va precargada en
    `index.html`. La CSP ya no permite fonts.googleapis/gstatic (`vercel.json` y `server/index.js`, iguales).
    (2) **Arranque en paralelo** (el final de `main.js`): `connect()` y `buildScene()` arrancan juntos, y la lista
    y las velas de la noche se piden apenas conecta (`refresh(listing)`). `buildScene` cede el hilo entre etapas
    (`breathe()`), y si la conexión falla (`bootFailed`) se corta ahí o se apaga el ciclo. Las tipografías se
    esperan recién antes del salón (el mundo no tiene letras).
    (3) **Shaders**: `precompile()` compila contra el buffer del composer. Con bloom la escena se dibuja ahí
    sin tono ni sRGB, que son otras variantes de cada shader: compilando contra la pantalla se armaban 74
    programas inútiles (167 en vez de 93) y el primer cuadro compilaba los de verdad de a uno, con la página
    congelada. El ciclo de dibujo arranca **después** de compilar (`KHR_parallel_shader_compile`: Safari y
    Chrome los compilan en paralelo). Los pases de la imagen (limpieza, bloom, tono, FXAA; 11 en el celular)
    también: `precompilePasses()` hace un ensayo del composer con `renderer.render` cambiado por uno que sólo
    anota qué material va a qué destino, y los compila junto con la escena (el primer cuadro compilaba 13, ahora
    sólo lo poco que trae la lista). No probar "frenar el primer cuadro hasta tener todo": se midió y entra más
    tarde. `checkShaderErrors` sólo en desarrollo. El recorrido avisa si el primer cuadro compila más de 8.
    (4) **Texturas**: `warmTextures()` las sube de a tandas mientras se compilan los shaders (el primer cuadro
    subía ~140 juntas). Sólo las de lo visible: al terminar la intro hay las mismas que antes.
    (5) **El cielo de los pisos altos** (mar de nubes, nubes, sol, rayos, halo y el valle) se arma recién al
    subir: `heaven.prepare()` lo arma y precompila mientras elegís el piso en el ascensor (`prepareUp`);
    `setFloor(f > 0)` lo arma si hace falta (p. ej. `H.goFloor`). Misma semilla: sale igual que antes.
    (6) `lumpy()` (matas y copas de árboles) copia un icosaedro unido ya armado: 4 veces más rápido, mismas
    formas. Marcas de tiempo `huellita:*` (`performance.getEntriesByType('mark')`, con cuántos programas y
    texturas había): mundo, tipografias, salon, conectado, armado, texturas, shaders, huellitas, entrar,
    primer-cuadro.
  - **Carga, segunda tanda** (22/12/2026; Chromium tamaño iPhone, red de 6 Mbps y procesador frenado 4 veces: de
    ~20,7 s a ~7,9 s hasta "Entrar" y de 2,2 a 1,5 MB; al volver, ~6,8 s y casi 0 bytes). No lo deshagas:
    (1) **`src/boot.js`** (1 kB, aparte del programa, lo arma `vite.config.js`): pide la conexión, la lista, la noche y el
    paquete de Navidad apenas abre la página; quien los usa los toma con `early(key, ask)` (`src/early.js`, una sola vez, y
    si falló lo pide de nuevo). La cuenta de "es Navidad" está copiada de `navidadOn()`: si cambia una, cambiar la otra.
    (2) **`breathe()` usa `setTimeout`**, no `scheduler.yield()`: ése vuelve antes que las respuestas de la red y la lista,
    que ya había llegado, esperaba a que terminara todo el armado.
    (3) **Paquete de Navidad 2,5 veces más liviano** (1.252 → 498 kB con Brotli): `scripts/empaquetar-modelos.mjs` cuenta cada
    triángulo desde su vecino y cada vértice como diferencia con lo esperado; `src/meshpack.js` lo lee. El script compara con
    el original y falla si algo se movió más de 1 mm. Después de hornear, correrlo siempre.
    (4) **`renderer.capabilities.getMaxAnisotropy()` apenas se crea el renderer**: preguntado más tarde hace cola atrás de los
    shaders (0,5 s con la página frenada).
    (5) **Espíritus de a uno por cuadro** (`arriving` en `spirits.js`): los tres primeros ya, el resto mientras se ve la entrada.
    (5b) **Medido y descartado** (22/12): cargar después la guía, el libro y el choque ahorra ~11 kB de los ~299 kB del programa; no
    vale la pena. Pesan de verdad `main.js` (67), `hall.js` (32), `navidad.js` (29) y `world.js` (21), y los cuatro hacen falta para entrar.
    (5c) **Shaders por tandas** (`splitByView`, `compileLater` en `main.js`): antes de «Entrar» se compilan sólo los de lo que está a la vista en la
    entrada (Navidad: 165 → 136; fuera de temporada, 95) y se suben sólo sus texturas; el resto, enseguida y de a 60 mientras mirás la entrada
    (marca `huellita:todo-listo`).
    (6) **Guardado en el dispositivo** (`src/sw.js`, service worker; se registra 6 s después de poder entrar): `/assets/` y
    `/ultra/?v=` salen del dispositivo; **la página siempre de la red primero** (lo publicado se ve enseguida; la copia es sólo
    para cuando no hay red o tarda más de 5 s); la API nunca se guarda. Cada publicación borra lo de la anterior. Para
    apagarlo, publicar un `sw.js` que borre los caches y se desregistre (borrar el archivo no alcanza).
    (6b) **Versión nueva con el jardín abierto** (23/12): lo que se baja al acercarte (termas, tren, mercado…) deja de existir al publicar. `vite:preloadError`
    en `main.js` compara la página con la de ahora y, si cambió, ofrece «Actualizar»; si fue un corte de internet, no dice nada.
    (7) `vercel.json`: `/ultra/` un año (la versión va en `?v=`, `__ULTRA_V__`, cambia sola); `/huellitas/` y los íconos, una
    semana: **si cambiás una de esas imágenes, cambiale el nombre o el `?v=`**.
- **Backend**: `server/core.js` (rutas, independiente del runtime) + `server/store.js` (lógica sobre
  comandos Redis) + `server/kv/` (cliente REST de Upstash y emulador de Redis en memoria/archivo).
  - Local: `server/index.js`. Vercel: `api/handler.js` (todas las `/api/*` llegan por el rewrite de `vercel.json`).
  - `server/seed.js`: huellitas destacadas (Luca y Fausto) definidas en código; la base sólo guarda contadores.
  - `server/glow.js`: reglas del Glow, regalitos, frases y gestos. `server/plans.js`: funciones pagas y fondos.
- **Presencia y novedades**: un solo pedido periódico, `POST /api/now` con `since` (posición del
  personaje, gesto, espíritu que pasea) que devuelve a los demás visitantes y los eventos nuevos. La
  presencia vive en un HASH `hu:pres` (sid → JSON con `at`) y cuesta 3 comandos por latido; hay un
  test que lo controla. Los eventos traen los contadores (`c` velas, `f` flores) para actualizar la
  huellita sin pedir la lista entera. No subas la frecuencia sin mirar el costo (PENDIENTES).
- **Datos**: Upstash Redis (variables `KV_REST_API_URL`/`KV_REST_API_TOKEN` que pone la integración de
  Vercel). Fotos y voces van en base64 dentro de Redis (deuda técnica, ver PENDIENTES).
- **Auth**: no hay cuentas. Quien crea una huellita recibe un `editToken` que queda en localStorage;
  el enlace "Invitar a la familia" (`#familia/<id>/<token>`) lo comparte.

## Convenciones

- Comentarios y textos en español. Nada de nombres de modelos de IA en commits ni código.
- Cambios de API: agregar el test en `server/api.test.js` (corre contra local y contra la función de Vercel).
- Colores HDR (>1) en materiales emisivos para que el *bloom* los haga brillar; cuidado con valores
  enormes (ya hubo un bug de pantalla blanca por luciérnagas gigantes cerca de la cámara).
- **Nunca cambies el tamaño del lienzo fuera del cuadro**: `renderer.setSize`/`setPixelRatio` lo borran y, si
  pasa después de dibujar (o en un evento), se ve un cuadro negro (era el parpadeo del 23/11). Usá
  `sizeDirty`, `pendingRatio` o `adaptive.apply()`, que se aplican en `frameStart()` antes de dibujar.
- **Nada de NaN en el ciclo**: un `NaN` en un espíritu o en la correa hace que el cuadro tire un error y el 3D
  se congele (pasó con `reappear()` en `spirits.js`). Si algo puede dividir por cero o quedar sin un
  campo (p. ej. un `goal` sin `speed`), poné un valor por defecto.
- **Shaders sin NaN** (ya hubo pantalla negra por esto): nunca `pow()` con una base que pueda ser negativa
  (para un cuadrado usar `x * x`), `clamp` en bases tipo `1.0 - dot(...)`, `smoothstep(a, b, x)` siempre con
  `a < b` (si hace falta al revés: `1.0 - smoothstep(b, a, x)`), y cuidado con `atan(0,0)` y `normalize(0)`.
  Un solo píxel NaN lo desparrama el bloom por toda la pantalla; hay un pase que los limpia antes del
  bloom en `setupRenderer()`, pero no hay que depender de él.
- Icosaedros, dodecaedros y demás `PolyhedronGeometry` ya vienen **sin índice**: no les pongas `.toNonIndexed()`
  (three devuelve la misma geometría y avisa en la consola por cada una; eran 375 avisos en cada carga).
- El cempasúchil (`marigoldGeometry` en `muertos.js`) son pétalos sueltos en capas: cualquier material
  que lo use tiene que ser `side: THREE.DoubleSide` (si no, de atrás desaparecen pétalos). Las guirnaldas
  y arcos van sobre un carrizo (un tubo) para que las flores no parezcan flotar.
- Todo lo visible se genera en canvas/geometría: no hay modelos ni imágenes externas salvo las fotos
  de `public/huellitas/`, los íconos de `public/` y **el paquete del nivel Ultra** (`public/ultra/`, horneado
  con Blender desde `blender/`; sólo escritorio, ver abajo) y **el paquete de Navidad** (`src/modelos/`, `blender/bake_navidad.py`, todos los niveles).
- CSS: tema vino en paneles (`dialog.modal`, `.sheet`) vía variables; los "papeles" (notas, libro,
  diario, estampita) son claros con tinta oscura. `[hidden]` siempre gana (`display:none !important`).

## Recorrido de punta a punta

Antes de mergear algo grande, corré **`scripts/recorrido.mjs`** (con `npm run build && npm start` y
`data/` limpio; `NODE_PATH=$(npm root -g) node scripts/recorrido.mjs http://localhost:8787 celular`, o sin
el último argumento para los 6 dispositivos; `RECORRIDO_SHOTS=<carpeta>` guarda capturas de lo que falle
`RECORRIDO_DEBUG=1` muestra las trazas de errores de JS y `RECORRIDO_LENTO=2` estira las esperas si corrés varios a la vez). Tarda: con swiftshader cada dispositivo son
5 a 8 minutos. Si agregás algo a la app, agregalo al recorrido. Lo que cubre (como en la auditoría del 23/11/2026):
entrar, bienvenida, visitar a Luca, de su huellita a la de Fausto, la siesta juntos, el Fausto gigante, vela (y que no sume dos veces), flor, abrazo, regalito, libro,
compartir, sumar una mascota con foto y "cómo era", editar, diario, pasear, caminar, pelota, llamar,
Hoy, lista con búsqueda, menú → Prado, gestos y frases, guía, frasco, farolillo, consuelo, "Así te
ven los demás", pisos y quitar la huellita. En celular, compu, celular acostado, iPhone SE, modo demo
(`/api/health` con `ok:false`), el guardado en el dispositivo (`guardado`: segunda visita y sin internet) y sin WebGL (`--disable-webgl`: tiene que verse el aviso y poder abrir
fichas por encima).

## Cómo verificar visualmente (sin GPU)

En el contenedor hay Chromium + Playwright preinstalados. Patrón usado en todo el proyecto:

```js
const { chromium, devices } = require('playwright'); // NODE_PATH=$(npm root -g)
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ ...devices['iPhone 13'] }); // celular
// localStorage: 'huellita.quality.v3' = 'low' acelera (la clave vieja 'huellita.quality' ya no hace nada);
// 'huellita.welcomed' = '1' salta la bienvenida.
// Entrar: await p.click('#enter'), luego un clic en el canvas salta la intro.
// Con ?debug en la URL: window.__huellita = { controls, camera, THREE, spirits, me, startWalk }:
//   H.controls.placePlayer(new H.THREE.Vector3(x, 0, z), new H.THREE.Vector3(tx, 0, tz)); H.controls.snapFollow();
// H.renderer permite pausar el dibujo en pruebas de dos sesiones sin detener los latidos.
//   H.startWalk('luca')   // sacar a pasear a Luca
```

Los 36 regalitos juntos: `npm run dev` y `/lab/gifts.html?t=1.3`.
Para los espíritus sin entrar al jardín: `npm run dev` y `/lab/pets.html?t=1.5&pose=sit&side&d=0.55`
(congela en t segundos) o `/lab/pets.html?mode=pack` con `window.__lab.advance(20)` (simula 20 s del
Prado y deja en `__lab.log` qué hacía cada espíritu).

Con swiftshader todo anda a pocos FPS: los vuelos de cámara tardan mucho más que en un teléfono real
(esperar 8–10 s antes de sacar captura). Para simular toques, mandá `Input.dispatchTouchEvent` por CDP **con
`timestamp`** (si no, el emulador lento los toma como "mantener apretado" y no cuentan como toque); hay
un ejemplo en `touchDrag()` de `scripts/recorrido.mjs`. Los 99 pisos están abiertos: `H.goFloor(98)` lleva al cielo de una (`src/scene/heaven.js` mezcla los
colores del cielo, la niebla y las luces según el piso; `world.ground` es lo que se esconde arriba y
`colliders.up` desactiva los choques del suelo). Antes, para probar el ascensor hacía falta una huellita en el piso 2
(`POST /api/memorials` con `"slot": 95`).
