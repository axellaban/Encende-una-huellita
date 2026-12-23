// Huellitas destacadas: viven en el código (nombre, foto, fechas, mensaje) y la base sólo guarda
// sus velas, flores y libro de visitas. Para cambiar sus datos, editá este archivo y volvé a desplegar.
//
// `slot: 82` = lugar en el pasillo del piso 1 (al lado de Monarkito en el slot 81); en el atril central va la bienvenida del Principito.
export const FEATURED = [
  {
    id: 'luca',
    slot: 82,
    name: 'Luca',
    species: 'perro',
    photo: '/huellitas/luca.jpg', // archivo en public/huellitas/
    extraPhotos: ['/huellitas/luca-2.jpg'],
    // Imagen para la vista previa al compartir su link (1200x630; se arma con drawOgCard en la app).
    og: '/huellitas/luca-og.jpg?v=3',
    // Estampita junto a su ofrenda (se ve en el 3D y en su ficha).
    card: { src: '/huellitas/luca-estampita.jpg', w: 360, h: 506, alt: '“No era más que un zorro semejante a cien mil otros. Pero yo le hice mi amigo y ahora es único en el mundo.” Antoine de Saint-Exupéry' },
    hue: 32,
    birthday: '10-22', // 'MM-DD'
    passedDay: '10-25', // 'MM-DD'
    birthYear: 2012,
    passedYear: 2026,
    message: 'Alf siempre fue un perro', // palabras de su familia: van tal cual
    // Cómo es su espíritu en el Prado (ver server/looks.js): como en sus fotos. Un perrazo peludo, dorado, con manto, melena y
    // orejas oscuras con flecos, cejas claras, canas en el hocico, la lengua afuera y su collar con el huesito.
    look: { fur: 'canela', fur2: 'chocolate', coat: 'fluffy', ears: 'down', tail: 'fluffy', eyes: 'dark', size: 'l', snout: 'mid', pattern: 'sable', wear: 'hueso', smile: true, grey: 0.55 },
    pal: 'alf', // su compañero: juegan, pasean y duermen la siesta juntos (src/scene/spirits.js), y cada ficha lleva a la del otro
    nap: 'belly', // en la siesta: panza arriba, como en su foto
    featured: true,
  },
  {
    // Alf es el perro negro que duerme al lado de Luca en su foto principal. Va enfrente suyo en el mismo pasillo (79), cara a cara.
    // Faltan sus fechas y las palabras de su familia: no inventarlas; cuando lleguen, van acá con los mismos campos que Luca.
    id: 'alf',
    slot: 79,
    name: 'Alf',
    species: 'perro',
    photo: '/huellitas/alf.jpg',
    extraPhotos: ['/huellitas/luca.jpg'], // los dos juntos: de ahí sale su retrato
    og: '/huellitas/alf-og.jpg?v=1',
    hue: 268,
    message: '',
    // Como se lo ve en la foto: negro, de pelo corto y brilloso, delgado, hocico largo y las orejas con la punta doblada.
    look: { fur: 'negro', coat: 'short', ears: 'tip', tail: 'thin', eyes: 'dark', size: 'm', snout: 1.3, pattern: 'solid', adult: true, even: 0.8, flop: 1 },
    pal: 'luca',
    nap: 'curl', // enroscado al lado
    // Mientras no sepamos si ya partió, su tarjeta y su vista previa dicen esto en vez de "En memoria de Alf". Sin este campo, dicen lo de siempre.
    intro: 'compañero de Luca',
    featured: true,
  },
];

export const FEATURED_IDS = new Set(FEATURED.map((m) => m.id));
