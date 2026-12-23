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
    // Palabras de su familia: van tal cual. «Alf» es ALF, el de la tele: Luca se le parecía. No es otra mascota.
    message: 'Alf siempre fue un perro',
    // Cómo es su espíritu en el Prado (ver server/looks.js): como en sus fotos. Un perrazo peludo, dorado, con manto, melena y
    // orejas oscuras con flecos, cejas claras, canas en el hocico, la lengua afuera y su collar con el huesito.
    look: { fur: 'canela', fur2: 'chocolate', coat: 'fluffy', ears: 'down', tail: 'fluffy', eyes: 'dark', size: 'l', snout: 'mid', pattern: 'sable', wear: 'hueso', smile: true, grey: 0.55 },
    pal: 'fausto', // su compañero (abajo, en FRIENDS): juegan, pasean y duermen la siesta juntos (src/scene/spirits.js)
    nap: 'belly', // en la siesta: panza arriba, como en su foto
    featured: true,
  },
];

export const FEATURED_IDS = new Set(FEATURED.map((m) => m.id));

// Compañeros que viven y vienen a ver a una destacada. **No son huellitas**: no tienen lugar en el muro, ni obituario, ni velas,
// ni aparecen en ninguna lista; sólo están en el jardín, al lado de `of` (src/scene/spirits.js).
export const FRIENDS = [
  {
    // Fausto es el perro negro que duerme al lado de Luca en su foto. Está vivo: nunca «en memoria de» ni «espíritu». No hacerle una
    // huellita salvo que su familia lo pida.
    id: 'fausto',
    of: 'luca',
    name: 'Fausto',
    species: 'perro',
    // Como se lo ve en la foto: negro, de pelo corto y brilloso, delgado, hocico largo y las orejas con la punta doblada.
    // `alive`: sin el halo de luz de los espíritus.
    look: { fur: 'negro', coat: 'short', ears: 'tip', tail: 'thin', eyes: 'dark', size: 'm', snout: 1.3, pattern: 'solid', adult: true, even: 0.8, flop: 1, vibe: 'tranquilo', alive: true },
    pal: 'luca',
    nap: 'curl', // en la siesta: enroscado al lado
  },
];

// Huellitas que se publicaron desde el código y ya no van: se sacan de las listas y se libera su lugar (server/store.js). La base no borra nada.
export const RETIRED = [{ id: 'alf', slot: 79 }];
