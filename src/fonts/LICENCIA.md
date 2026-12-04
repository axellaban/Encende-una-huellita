# Tipografías

Caveat, Cormorant Garamond, DM Sans, Nunito y Young Serif se distribuyen bajo la
[SIL Open Font License 1.1](https://openfontlicense.org/open-font-license-official-text/), que permite
usarlas, incrustarlas y redistribuirlas. Cada archivo `.woff2` lleva adentro su aviso de copyright y el texto
completo de la licencia de cada familia está en `OFL-<familia>.txt` (copiado de github.com/google/fonts).

Son los archivos que Google Fonts entrega a iPhone, Android y Mac (sin *hinting*), uno por idioma
(`latin`, `latin-ext`, `cyrillic`, `vietnamese`…); `src/fonts.css` los declara con el mismo
`unicode-range`, así que el navegador sólo baja los que necesita. Para sumar un peso o una familia, pedir la
hoja a `fonts.googleapis.com/css2` con un User-Agent de iPhone, bajar los `.woff2` y agregar sus `@font-face`.
