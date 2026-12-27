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
    extraPhotos: ['/huellitas/luca-2.jpg', '/huellitas/luca-y-fausto.jpg'],
    // Imagen para la vista previa al compartir su link (1200x630; se arma con drawOgCard en la app).
    og: '/huellitas/luca-og.jpg?v=3',
    // Estampita junto a su ofrenda (se ve en el 3D y en su ficha).
    card: { src: '/huellitas/luca-estampita.jpg', w: 360, h: 506, alt: '“No era más que un zorro semejante a cien mil otros. Pero yo le hice mi amigo y ahora es único en el mundo.” Antoine de Saint-Exupéry' },
    hue: 32,
    birthday: '10-22', // 'MM-DD'
    passedDay: '10-25', // 'MM-DD'
    birthYear: 2012,
    passedYear: 2026,
    // Palabras de su familia: van tal cual. «Alf» es ALF, el de la tele: Luca se le parecía. No es otra mascota.
    message: 'Alf siempre fue un perro',
    // Cómo es su espíritu en el Prado (ver server/looks.js): como en sus fotos. Un perrazo peludo, dorado, con manto, melena y
    // orejas oscuras con flecos, cejas claras, canas en el hocico, la lengua afuera y su collar con el huesito.
    look: { fur: 'canela', fur2: 'chocolate', coat: 'fluffy', ears: 'down', tail: 'fluffy', eyes: 'dark', size: 'l', snout: 'mid', pattern: 'sable', wear: 'hueso', smile: true, grey: 0.55 },
    pal: 'fausto', // su compañero de siempre: juegan, pasean y duermen la siesta juntos (src/scene/spirits.js), y cada ficha lleva a la del otro
    nap: 'belly', // en la siesta: panza arriba, como en su foto
    featured: true,
  },
  {
    // El compañero de Luca: el perro negro que duerme a su lado en su foto principal. Va pegado a él en el muro (en diagonal, a la
    // altura de los ojos). Partió el 26/12/2026, a los 14 años y medio (lo contó su familia; de ahí sale el 2012). Faltan el día de su
    // cumpleaños y unas palabras de su familia: **no inventarlos**; cuando lleguen, van acá con los mismos campos que Luca.
    id: 'fausto',
    slot: 77,
    name: 'Fausto',
    species: 'perro',
    photo: '/huellitas/fausto.jpg',
    extraPhotos: ['/huellitas/luca-y-fausto.jpg', '/huellitas/luca.jpg'],
    og: '/huellitas/fausto-og.jpg?v=2',
    hue: 350,
    passedDay: '12-26',
    birthYear: 2012,
    passedYear: 2026,
    age: '14 años y medio', // tal cual lo dijo su familia (sin esto se muestra la resta de los años)
    message: '',
    // Como en su foto: tan grande como Luca, negro de pies a cabeza, de pelo corto y brilloso, orejas que se abren para los costados,
    // ojos color miel, canas en el mentón, la mancha blanca del pecho (con su puntito negro) y el collar rojo con el huesito.
    look: { fur: 'negro', coat: 'short', ears: 'tip', tail: 'thin', eyes: 'honey', size: 'l', snout: 1.2, pattern: 'solid', even: 0.8, flop: 1, vibe: 'tranquilo', wear: 'hueso', chin: 0.8, heart: 1 },
    pal: 'luca',
    nap: 'curl', // en la siesta: enroscado al lado
    featured: true,
  },
];

export const FEATURED_IDS = new Set(FEATURED.map((m) => m.id));

// Huellitas que se publicaron desde el código y ya no van: se sacan de las listas y se libera su lugar (server/store.js). La base no borra nada.
export const RETIRED = [{ id: 'alf', slot: 79 }];
