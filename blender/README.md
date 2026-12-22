# Blender → nivel "Ultra" (sólo escritorio)

Lo que se ve en el jardín sigue generándose con código. Esta carpeta es el **taller** que hornea, con Blender
(Cycles, por CPU), lo que el nivel Ultra suma encima en escritorio. Los resultados quedan en `public/ultra/`
y **van commiteados**: para jugar con la app no hace falta Blender.

## Regenerar

```bash
python -m venv .venv && .venv/bin/pip install -r blender/requirements.txt   # bpy trae Blender adentro (~350 MB)
.venv/bin/python blender/bake_surfaces.py            # las 6 superficies (~3 min); o una sola: ... bake_surfaces.py stone
.venv/bin/python blender/bake_env.py                 # el cielo ambiente (segundos)
.venv/bin/python blender/bake_models.py              # marcos y mantel de la ofrenda (~15 s); una pieza: ... bake_models.py niche
.venv/bin/python blender/bake_models.py --preview    # además deja imágenes de cada pieza en $TMPDIR/huellita-blender-*/preview
.venv/bin/python blender/bake_hall_light.py          # luz horneada del piso del salón
cd blender && ../.venv/bin/python bake_navidad.py    # paquete de Navidad (~1 min); una pieza: ... bake_navidad.py tree --preview
```

## Qué hay

| Archivo | Qué hace |
|---|---|
| `bake_surfaces.py` | Arma con geometría real (tablas, adoquines y azulejos con bisel, repetidos alrededor para que encastren) madera, madera pintada, piso del salón, piedra, talavera y suelo. Renderiza desde arriba color, rugosidad, altura y oclusión ambiental, y de la altura saca las normales. |
| `bake_env.py` | Cielo de crepúsculo violeta con resplandor de cempasúchil, como HDR equirectangular. Lo usan los reflejos del oro y el brillo de los materiales. |
| `bake_models.py` | Arma con numpy los marcos (nicho, cuadrito de vitrina, retrato de Luca con rosetones), el mantel de los tres escalones, el cordón dorado el Puente del Arcoíris (tablas, vigas, postes, pasamanos y bases) los pilares del arco de entrada los ascensores (tableros, marco de bronce, puertas y cabina), los faroles y los bancos del jardín, las vitrinas y los sillones del salón, hornea la oclusión ambiental en los vértices con Cycles y escribe `blender/salida/models.bin`; después `node scripts/empaquetar-ultra.mjs` lo achica a `public/ultra/models.bin` (el que baja la app). Las medidas calzan con `hall.js` (`PW`/`PH`, `steps`, `fBorder`). |
| `bake_hall_light.py` | Luz horneada del piso del salón: oclusión del cielo (Cycles) y rebote cálido de velas y faroles contra el muro y el mantel (numpy). Salida: `hall_ao.webp`, `hall_gi.webp`, `hall_light.json`. |
| `bake_navidad.py` | **Paquete de Navidad, para todos los niveles** (no sólo Ultra): árbol gigante con ramas caídas, nieve en las puntas, adornos y luces en espiral (en `extra`), guirnalda de oropel, estrella, reno (cuerpo parado, cuerpo echado, cabeza aparte y, para el que camina, tronco sin patas + pata delantera y trasera con la cadera en el origen; metaballs de Blender pasadas a malla), trineo y patines, muñeco de nieve, corona, bastón de caramelo, regalo (blanco, se tiñe en JS) y el rincón de la fogata: aro de piedras con leña (`fire_ring`), tronco para sentarse (`log_seat`, corteza con surcos y anillos en las puntas: `bark_tube`), tocón, taza de chocolate con malvaviscos, manta escocesa (tartán pintado en los vértices, doble cara y flecos) y carámbanos (`icicles`). Guirnaldas de pino y moños del salón (`pine_swag`, `bow`). **El pueblito**: cuatro casas (`house_a`…`house_d`, cada una con su pieza de luz `*_glow`, sin oclusión) armadas con `roof()` (losas, manto de nieve `snow_sheet`, rodetes y carámbanos `eave_roll`, frisos), `window()` (marco, cortinas, postigos, jardinera, velita), `door()` (corona, farol), `lights()` y `chimney()`; más `pine_snow` y `fence`. Las caras grandes se parten con `subdiv` y las piezas en `HARD` usan normales con filo (`flat_normals`). Hornea la oclusión por vértice con Cycles y la multiplica en el color (sRGB). Salida: `blender/salida/navidad.bin`; después `node scripts/empaquetar-modelos.mjs` lo achica a `src/modelos/navidad.bin` (el que baja la app, 2,5 veces más liviano) y controla que quede igual. `--preview` deja imágenes de cada pieza. |
| `common.py` | Ayudas de escena, nodos y numpy. |

Salida en `public/ultra/`: `<clave>.n.webp` (normales), `<clave>.orm.webp` (R oclusión, G rugosidad, B metal),
`<clave>.d.webp` (claro/oscuro que se multiplica sobre el color), `env.hdr`, `manifest.json` y `models.bin`.

## Cómo calza con la app

- El **color** sigue dibujándose en canvas (`src/scene/textures.js`, `muertos.js`); Blender pone el relieve, el
  brillo y el claro/oscuro. Por eso la disposición de `bake_surfaces.py` (8 tablas de 32 px, adoquines de 64×32,
  etc.) **tiene que calzar con la del canvas**: si cambiás una, cambiá la otra.
- En Ultra, `textures.js` dibuja esos canvas a más resolución y les multiplica el `.d.webp`; después
  `src/ultra/ultra.js` cambia los materiales Lambert por Standard con normales y ORM. Cada textura de canvas
  se marca con `userData.surface` (`planks`, `paint`, `deck`, `stone`, `tile`, `ground`).
- Para sumar una superficie: una función `layout_*` y una entrada en `SURFACES`, sumarle `surface:` en la
  textura de canvas y su escala en `SURFACE_SCALE` de `textures.js`.
