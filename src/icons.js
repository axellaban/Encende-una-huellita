// Íconos propios de la interfaz: cera, esmalte y papel, con la misma luz tibia del jardín.
// Los emojis del sistema se ven distintos en cada teléfono (y ninguno se parece al jardín). `iconize(nodo)` cambia los
// de los textos por estos dibujos; los que no están acá quedan como emoji. Para sumar uno: el dibujo en `ART`
// (lienzo de 32x32) y el emoji en `OF`. Los colores salen de los degradés compartidos: g = oro, e = brasa,
// r = rosa, v = violeta, t = turquesa, c = crema, w = madera, l = hoja, n = noche, s = hielo.
const GRADS = { g: ['#fff0b8', '#f7bd4f', '#d9842a'], e: ['#ffc46e', '#f07a34', '#bf3a2c'], r: ['#ffc1d3', '#ec5f92', '#a92663'], v: ['#dcc6ff', '#9a6ade', '#56308f'], t: ['#b5f5e6', '#3fbdb4', '#17707c'], c: ['#fffdf4', '#fbe6c0', '#dcb581'], w: ['#d9a269', '#a4683a', '#683a20'], l: ['#cfec94', '#7fb64c', '#437633'], n: ['#8e9bf0', '#4a4fae', '#262a66'], s: ['#ffffff', '#cfe6fb', '#8fb4dc'] };
const f = (k) => `fill="url(#ig-${k})"`;
const L = (d, c = '#fff', w = 1.6, o = 0.6) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="${o}"/>`;
const D = '#4a1730'; // la línea oscura
const flame = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0-9c1 3.600 4.600 5.400 4.600 9.200A4.600 4.600 0 0 1-4.600.200C-4.600-3.200-1-5.400 0-9Z" ${f('e')}/><path d="M.100-4.200c.4 1.900 2.200 2.800 2.200 4.700a2.300 2.300 0 0 1-4.600 0C-2.300-1.300-.300-2.200.100-4.200Z" fill="#fff6cf"/></g>`;
const petals = (x, y, n, r, w, h, g, core = 'g') => `<g transform="translate(${x} ${y})">${Array.from({ length: n }, (_, i) => `<ellipse cy="${-r}" rx="${w}" ry="${h}" ${f(g)} transform="rotate(${(360 / n) * i})"/>`).join('')}<circle r="${r * 0.52}" ${f(core)}/></g>`;
const pawAt = (x, y, k, g) => `<g transform="translate(${x} ${y}) scale(${k})" ${f(g)}><path d="M0-1C4-1 8 4 8 7.800 8 10.800 5.600 11.500 3.800 11.200 2.400 11 1.200 10.600 0 10.600S-2.400 11-3.800 11.200C-5.600 11.500-8 10.800-8 7.800-8 4-4-1 0-1Z"/><ellipse cx="-9.500" cy="-1" rx="2.900" ry="4" transform="rotate(-24 -9.500 -1)"/><ellipse cx="9.500" cy="-1" rx="2.900" ry="4" transform="rotate(24 9.500 -1)"/><ellipse cx="-3.900" cy="-7" rx="3" ry="4.300"/><ellipse cx="3.900" cy="-7" rx="3" ry="4.300"/></g>`;
const star = (x, y, r, g) => `<path transform="translate(${x} ${y}) scale(${r})" d="M0-1C.120-.300.300-.120 1 0 .300.120.120.300 0 1-.120.300-.300.120-1 0-.300-.120-.120-.300 0-1Z" ${f(g)}/>`;
const heart = (x, y, k, g) => `<path transform="translate(${x} ${y}) scale(${k})" d="M0 9C-7 4-10 .500-10-3.600-10-7-7.600-9-5-9-2.800-9-1-7.800 0-6 1-7.800 2.800-9 5-9 7.600-9 10-7 10-3.600 10 .500 7 4 0 9Z" ${f(g)}/>`;
const box = (x, y, w, h, r, g) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" ${f(g)}/>`;
const ball = (x, y, r, g) => `<circle cx="${x}" cy="${y}" r="${r}" ${f(g)}/>`;

const ART = {
  candle: `<ellipse cx="16" cy="28.500" rx="10" ry="1.800" fill="#000" opacity=".22"/>${box(9.5, 14.5, 13, 13.500, 3.200, 'e')}<ellipse cx="16" cy="15.500" rx="6.500" ry="1.900" fill="#fff0c4"/>${L('M12 19v5.500', '#fff', 1.7, .45)}${flame(16, 10.500, 1)}`,
  paw: `${pawAt(16, 16.500, 1.050, 'e')}${L('M12.500 20c.8-1.400 2-2.200 3.300-2.400', '#fff', 1.6, .55)}`,
  bigdog: `<path d="M6 11.500C3.600 8 4.200 4.800 6.600 4.600c2 0 3.600 1.500 4.600 3.300 3-1.100 6.600-1.100 9.600 0 1-1.800 2.600-3.300 4.600-3.300 2.400.200 3 3.400.600 6.900 1.200 2.100 1.700 4.300 1.500 6.600-.300 5.600-5 10.400-11.500 10.400S4.800 23.700 4.500 18.100c-.100-2.300.300-4.500 1.500-6.600Z" fill="#2c2430"/><path d="M4.600 11.200C2.800 8.200 4 4.800 6.600 4.600c1.900 0 3.300 1.200 4.300 2.800-1.800 1.600-3.900 3-6.300 3.800ZM27.400 11.200c1.800-3 .600-6.400-2-6.600-1.900 0-3.300 1.200-4.300 2.800 1.800 1.600 3.900 3 6.300 3.800Z" fill="#4a3f50"/><ellipse cx="16" cy="21.200" rx="6.400" ry="5" fill="#463b4b"/><path d="M13.200 18.400c0-1.300 1.300-1.900 2.800-1.900s2.800.600 2.800 1.900-1.500 2.500-2.800 2.500-2.800-1.200-2.800-2.500Z" fill="#130d15"/>${ball(10.6, 14.6, 1.9, 'g')}${ball(21.4, 14.6, 1.9, 'g')}<circle cx="10.700" cy="14.700" r="1" fill="#1a1016"/><circle cx="21.300" cy="14.700" r="1" fill="#1a1016"/>${L('M16 21v1.700c-.900 1.300-2.500 1.500-3.700.700M16 22.700c.900 1.300 2.500 1.500 3.700.700', '#130d15', 1.2, .9)}<path d="M8.500 27.200c4.600 2.400 10.400 2.400 15 0l.300 1.700c-4.800 2.300-10.800 2.300-15.600 0Z" ${f('e')}/>`,
  pawblue: `${pawAt(16, 16.500, 1.050, 't')}${L('M12.500 20c.8-1.400 2-2.200 3.300-2.400', '#fff', 1.6, .55)}`,
  spark: `${star(14, 17.500, 12, 'g')}${star(25.500, 7.500, 5.500, 'g')}${star(25, 26, 3.600, 'e')}`,
  plus: `<path d="M16 7v18M7 16h18" stroke="#fff8e6" stroke-width="4.400" stroke-linecap="round"/>`,
  lift: `${box(5, 3.500, 22, 25, 4, 'w')}${box(8, 7, 7.500, 19, 1.500, 'g')}${box(16.5, 7, 7.500, 19, 1.500, 'g')}<path d="m9.800 15.500 2-3 2 3ZM18.300 17.500l2 3 2-3Z" fill="${D}"/>`,
  marigold: `${petals(16, 16, 12, 9.300, 2.700, 4.600, 'e')}${petals(16, 16, 9, 5.400, 2.200, 3.200, 'g')}`,
  camera: `<path d="M11 9.500 12.700 6.500h6.600L21 9.500Z" ${f('w')}/>${box(3.5, 9, 25, 17, 4.500, 'v')}${ball(16, 17.500, 6.300, 'c')}${ball(16, 17.500, 4.300, 'n')}<circle cx="14.300" cy="15.800" r="1.400" fill="#fff" opacity=".9"/><circle cx="25" cy="12.500" r="1.200" fill="#ffd977"/>`,
  gear: `<g transform="translate(16 16)" ${f('c')}>${Array.from({ length: 8 }, (_, i) => `<rect x="-2.600" y="-13" width="5.200" height="7" rx="1.800" transform="rotate(${i * 45})"/>`).join('')}<circle r="9.600"/></g><circle cx="16" cy="16" r="4" fill="${D}"/>${L('M9.500 13.500A7 7 0 0 1 14 9.300', '#fff', 1.7, .8)}`,
  jar: `<path d="M9 10h14c2.500 2 3 4.500 3 7.500V24a4.500 4.500 0 0 1-4.500 4.500h-11A4.500 4.500 0 0 1 6 24v-6.500C6 14.500 6.500 12 9 10Z" fill="#bfe9f2" opacity=".5"/>${box(8.5, 4, 15, 5.500, 2, 'w')}${star(12, 21, 3.800, 'g')}${star(19.500, 17, 3.300, 'g')}${star(19, 24.300, 3, 'e')}${L('M9.500 14.500V21', '#fff', 1.6, .7)}`,
  lantern: `<path d="M16 2.500v3" stroke="#ffd98a" stroke-width="1.600" stroke-linecap="round"/><ellipse cx="16" cy="15.500" rx="10.500" ry="9.800" ${f('e')}/><path d="M16 5.700c-4 3-4 16.600 0 19.600M16 5.700c4 3 4 16.600 0 19.600" fill="none" stroke="#ffe2a0" stroke-width="1.100" opacity=".8"/>${box(11.5, 4.500, 9, 2.700, 1.200, 'g')}${box(11.5, 24, 9, 2.700, 1.200, 'g')}<path d="M16 26.500v3.500" stroke="#ffd98a" stroke-width="1.700" stroke-linecap="round"/><ellipse cx="16" cy="16" rx="4" ry="5" fill="#fff3bf" opacity=".6"/>`,
  letter: `${box(3.5, 8, 25, 18, 3, 'c')}<path d="m4.500 10 11.500 9 11.500-9" fill="none" stroke="#c78d56" stroke-width="1.600" stroke-linejoin="round"/>${heart(16, 18.500, .62, 'r')}`,
  person: `<path d="M5.500 28c0-6.500 4.500-10 10.500-10s10.500 3.500 10.500 10Z" ${f('v')}/>${ball(16, 11.500, 6.600, 'c')}<path d="M8.700 10.500C9 5.500 12 3.500 16 3.500s7 2 7.300 7c-3-.200-5.300-1-7.300-3-2 2-4.300 2.800-7.300 3Z" ${f('w')}/><path d="M12.500 21.500c2 1.500 5 1.500 7 0" stroke="#ffd98a" stroke-width="1.700" fill="none" stroke-linecap="round"/>`,
  moon: `<path d="M20.500 4.500A12 12 0 1 0 28 20 10 10 0 0 1 20.500 4.500Z" ${f('g')}/>${star(24.500, 9.500, 3.800, 'c')}${L('M8 17a8 8 0 0 0 3 6', '#fff', 1.6, .55)}`,
  cake: `${box(4.5, 16, 23, 11.500, 3, 'r')}<path d="M4.500 18.500c2 3 4 3 5.800 0 1.800 3 3.800 3 5.700 0 1.900 3 3.900 3 5.700 0 1.800 3 3.800 3 5.800 0V17a3 3 0 0 0-3-3h-17a3 3 0 0 0-3 3Z" ${f('c')}/>${box(14.7, 8.500, 2.600, 6.500, 1, 't')}${flame(16, 6.600, .5)}`,
  bell: `<path d="M16 4c5.500 0 8 4 8 9 0 5 1.500 7 3 9H5c1.500-2 3-4 3-9 0-5 2.500-9 8-9Z" ${f('g')}/><circle cx="16" cy="4" r="2" ${f('g')}/><path d="M12.500 24a3.500 3.500 0 0 0 7 0Z" ${f('w')}/>${L('M11.500 13c0-3 1-5 3-5.700', '#fff', 1.7, .7)}`,
  map: `<path d="m3.500 8 8-3 9 3 8-3v19l-8 3-9-3-8 3Z" ${f('c')}/><path d="M11.500 5v19M20.500 8v19" stroke="#c99a63" stroke-width="1.200"/>${L('M7 19c3-5 6 1 9-3', '#d3593a', 1.7, 1)}<path d="M23.500 10c2 0 3.300 1.400 3.300 3.200 0 2.300-3.300 5.300-3.300 5.300s-3.300-3-3.300-5.300c0-1.800 1.300-3.200 3.300-3.200Z" ${f('e')}/>`,
  bulb: `<path d="M16 3.500a9 9 0 0 1 5 16.500c-1 .8-1.300 1.700-1.300 3h-7.400c0-1.300-.300-2.200-1.300-3a9 9 0 0 1 5-16.500Z" ${f('g')}/>${box(12, 23.500, 8, 5, 2, 'w')}${L('M11.500 12c.2-2 1.500-3.500 3.300-4', '#fff', 1.8, .8)}`,
  door: `<path d="M6.500 28.500V13a9.500 9.500 0 0 1 19 0v15.500Z" ${f('w')}/><path d="M9.500 28.500V13.500a6.500 6.500 0 0 1 13 0v15Z" ${f('e')}/><circle cx="19.500" cy="19.500" r="1.400" fill="#ffe9a8"/><path d="M16 7.500v21" stroke="#7d2b22" stroke-width="1" opacity=".5"/><path d="M12 13.500h2.500M17.500 13.500H20" stroke="#ffd98a" stroke-width="2.200" stroke-linecap="round"/>`,
  basket: `<path d="M8 14c0-6 3.500-9.500 8-9.500s8 3.500 8 9.500" fill="none" stroke="#a4683a" stroke-width="2.400"/>${ball(12, 13.500, 3.200, 'r')}${ball(18.500, 13, 3.600, 'g')}<path d="M4 14.500h24l-2.500 11a3 3 0 0 1-3 2.500h-13a3 3 0 0 1-3-2.500Z" ${f('w')}/>${L('M6 19h20M7 23.500h18M12 15.500l1 12M20 15.500l-1 12', '#5b2f1a', 1.1, .55)}`,
  phone: `${box(8.5, 2.500, 15, 27, 3.600, 'n')}${box(10.5, 6, 11, 18, 1.500, 'e')}${flame(16, 17.500, .75)}<circle cx="16" cy="26.700" r="1.200" fill="#fff" opacity=".8"/>`,
  book: `<path d="M3.500 7.500C8 5.500 13 6 16 8.500c3-2.500 8-3 12.500-1V25c-4.500-2-9.500-1.500-12.500 1-3-2.500-8-3-12.500-1Z" ${f('c')}/><path d="M16 8.500V26" stroke="#c18a55" stroke-width="1.400"/>${L('M6.500 12c2.500-.600 4.700-.400 6.700.500M6.500 16c2.500-.600 4.700-.400 6.700.500M18.800 12.500c2-.900 4.200-1.100 6.700-.500M18.800 16.500c2-.900 4.200-1.100 6.700-.500', '#b98554', 1.2, .8)}<path d="M21 6.500v9l1.800-1.600 1.700 1.600V6.500Z" ${f('e')}/>`,
  gift: `${box(5, 13, 22, 15, 2.600, 'r')}${box(3.5, 9.500, 25, 6, 2, 'r')}${box(14, 9.500, 4, 18.500, .5, 'g')}<path d="M16 9.500C12 9.500 8 8.500 8.500 5.800 9 3.200 14 3.500 16 9.500Zm0 0c4 0 8-1 7.500-3.700C23 3.200 18 3.500 16 9.500Z" ${f('g')}/>`,
  hug: `${heart(16, 17, 1.180, 'r')}<path d="M6 18c3.500-3 7-3 10 .500M26 18c-3.500-3-6.500-2.500-8.500 0" fill="none" stroke="#ffe3c2" stroke-width="3" stroke-linecap="round"/>`,
  flower: `${petals(16, 16, 5, 7.300, 5, 6, 'r')}${L('M16 16V9.500M16 16l6-2M16 16l3.800 5.200M16 16l-3.800 5.200M16 16l-6-2', '#a92663', .9, .45)}<circle cx="16" cy="16" r="2.700" ${f('g')}/>`,
  heart: `${heart(16, 16.500, 1.250, 'c')}${L('M7.800 12.500C8 10 9.500 8.500 11.500 8.300', '#fff', 2, 1)}`,
  heartred: `${heart(16, 16.500, 1.250, 'r')}${L('M7.800 12.500C8 10 9.500 8.500 11.500 8.300', '#fff', 2, .8)}`,
  snow: `<g stroke="url(#ig-s)" stroke-width="2.300" stroke-linecap="round" fill="none">${[0, 60, 120].map((a) => `<path d="M16 3.500v25M12.500 6.500 16 10l3.500-3.500M12.500 25.500 16 22l3.500 3.500" transform="rotate(${a} 16 16)"/>`).join('')}</g><circle cx="16" cy="16" r="2.400" fill="#fff"/>`,
  jump: `<path d="M16 3.500 26 14h-5.500v6.500h-9V14H6Z" ${f('t')}/><path d="M9 25c2 1.500 12 1.500 14 0M12 28.500h8" fill="none" stroke="#ffe2a0" stroke-width="2.200" stroke-linecap="round"/>`,
  bone: `<path d="M9.800 11.300a4 4 0 1 0-5.300 5.200 4 4 0 1 0 5.800 4.900l11.200-6.300a4 4 0 1 0 5.900-4.700A4 4 0 1 0 21 5.500Z" transform="rotate(4 16 16) translate(0 2)" ${f('c')}/>${L('M12 14.500 20 10', '#fff', 1.8, .9)}`,
  call: `<path d="M4 13.500 20 6v19L4 18.500Z" ${f('e')}/><path d="M20 6c3.500 1.500 5 5.500 5 9.500S23.500 23.500 20 25Z" ${f('g')}/><path d="m8 20 2 7h4l-2-5.300Z" ${f('w')}/>${L('M27.500 10.500c1.500 3 1.500 7 0 10', '#ffe2a0', 1.8, .9)}`,
  share: `<path d="M12 8.500 4 16l8 7.500V19c7-.500 12 1.500 16 6-.500-8-6-13.500-16-13.500Z" transform="matrix(-1 0 0 1 32 0)" ${f('t')}/>`,
  frame: `${box(4, 3.500, 24, 25, 3, 'g')}${box(8, 7.500, 16, 17, 1, 'n')}${ball(19, 12.500, 2.200, 'c')}<path d="m8 24.500 5.500-8 4 5 2.500-3 4 6Z" ${f('l')}/>`,
  pencil: `<path d="m6 26 1.800-6.800L20.500 6.500a3 3 0 0 1 4.300 0l.7.700a3 3 0 0 1 0 4.300L12.800 24.200Z" ${f('g')}/><path d="m6 26 1.800-6.800 5 5Z" ${f('c')}/><path d="m6 26 .700-2.600 1.900 1.900Z" fill="${D}"/><path d="m18.600 8.400 5 5 1.900-1.900a3 3 0 0 0 0-4.300l-.7-.700a3 3 0 0 0-4.300 0Z" ${f('r')}/>`,
  palette: `<path d="M16 4C8.500 4 3.500 9 3.500 15.500S9 28 15 28c2.500 0 3-1.700 2.300-3.300-.800-2 .200-3.700 2.500-3.700h3.700c3 0 5-2 5-5.500C28.500 9 23 4 16 4Z" ${f('w')}/>${ball(10, 12, 2.400, 'r')}${ball(16.500, 9, 2.400, 'g')}${ball(22.500, 12.500, 2.400, 't')}${ball(9.500, 18.500, 2.400, 'v')}`,
  mic: `${box(11, 3.500, 10, 16, 5, 'c')}<path d="M7 15a9 9 0 0 0 18 0M16 24v4.500M11 28.500h10" fill="none" stroke="url(#ig-g)" stroke-width="2.400" stroke-linecap="round"/>${L('M14 8h4M14 11.500h4', '#b98554', 1.3, .8)}`,
  calendar: `${box(4.5, 6, 23, 22, 3.500, 'c')}<path d="M4.500 13V9.500A3.500 3.500 0 0 1 8 6h16a3.500 3.500 0 0 1 3.500 3.500V13Z" ${f('e')}/>${box(9, 3.500, 3, 6, 1.500, 'w')}${box(20, 3.500, 3, 6, 1.500, 'w')}${heart(16, 20.500, .5, 'r')}`,
  family: `<path d="M3 27.500c0-5 3-8 7-8s7 3 7 8Z" ${f('t')}/>${ball(10, 14, 4.700, 'c')}<path d="M15 27.500c0-5 3-8 7-8s7 3 7 8Z" ${f('r')}/>${ball(22, 14, 4.700, 'c')}${heart(16, 6.500, .4, 'e')}`,
  lock: `<path d="M10 14v-4a6 6 0 0 1 12 0v4" fill="none" stroke="url(#ig-c)" stroke-width="3"/>${box(6.5, 13.500, 19, 14.500, 3.500, 'g')}<path d="M16 18.500a2 2 0 0 1 1 3.700v2.300h-2v-2.300a2 2 0 0 1 1-3.700Z" fill="${D}"/>`,
  flag: `<path d="M8 4l.3 24.500" stroke="url(#ig-w)" stroke-width="2.600" stroke-linecap="round"/><path d="M9 5.500c6-3 9 3 16.500 0v12c-7 3-10.500-3-16.500 0Z" ${f('e')}/>`,
  music: `<path d="M11.500 23V8l14-3v15" fill="none" stroke="url(#ig-g)" stroke-width="2.800" stroke-linejoin="round"/><path d="m11.500 8 14-3v4.500l-14 3Z" ${f('g')}/><ellipse cx="8.500" cy="23.500" rx="4.300" ry="3.500" ${f('e')}/><ellipse cx="22.500" cy="20.500" rx="4.300" ry="3.500" ${f('e')}/>`,
  mute: `<g opacity=".55"><path d="M11.500 23V8l14-3v15" fill="none" stroke="url(#ig-c)" stroke-width="2.800" stroke-linejoin="round"/><ellipse cx="8.500" cy="23.500" rx="4.300" ry="3.500" ${f('c')}/><ellipse cx="22.500" cy="20.500" rx="4.300" ry="3.500" ${f('c')}/></g><path d="M5 5l22 22" stroke="#f0785a" stroke-width="2.800" stroke-linecap="round"/>`,
  speaker: `<path d="M4 12.500h5l7.500-6.500v20L9 19.500H4Z" ${f('g')}/><path d="M20.500 11.500c2 2.500 2 6.500 0 9M24.500 8.500c3.500 4.500 3.500 10.500 0 15" fill="none" stroke="#ffe2a0" stroke-width="2.200" stroke-linecap="round"/>`,
  link: `<g fill="none" stroke-width="3.400" stroke-linecap="round"><path d="M13.500 18.500a5 5 0 0 0 7 0l5-5a5 5 0 0 0-7-7l-2 2" stroke="url(#ig-g)"/><path d="M18.500 13.500a5 5 0 0 0-7 0l-5 5a5 5 0 0 0 7 7l2-2" stroke="url(#ig-e)"/></g>`,
  down: `<path d="M16 21.500 8 13h5V4h6v9h5Z" ${f('g')}/><path d="M5.500 21v4a3 3 0 0 0 3 3h15a3 3 0 0 0 3-3v-4" fill="none" stroke="url(#ig-c)" stroke-width="2.800" stroke-linecap="round"/>`,
  again: `<path d="M25 12.500A10 10 0 1 0 26 18" fill="none" stroke="url(#ig-t)" stroke-width="3.400" stroke-linecap="round"/><path d="M27.500 6v8.500H19Z" ${f('t')}/>`,
  chat: `<path d="M16 5c7 0 12 4 12 9.500S23 24 16 24c-1.500 0-3-.200-4.300-.600L6 27l1.200-5.500C5 19.700 4 17.300 4 14.500 4 9 9 5 16 5Z" ${f('c')}/>${heart(16, 14.500, .52, 'e')}`,
  tennis: `${ball(16, 16, 11.500, 'l')}<path d="M8 7.800c4.500 4 4.500 12.400 0 16.400M24 7.800c-4.500 4-4.500 12.400 0 16.400" fill="none" stroke="#fbffe6" stroke-width="1.900"/>${L('M12 7.500c1.500-.800 3-1.100 4.500-1', '#fff', 1.8, .7)}`,
  train: `<path d="M10.5 5.500C9 3.500 11 2 13 2.800c1-1.500 4-1.300 4.300.500 2-.500 3 1.500 1.700 2.600Z" fill="#fff" opacity=".85"/><path d="M8.500 13V8.500L7 6.800h6.500L12 8.500V13Z" ${f('n')}/>${box(4, 12.500, 15, 9.500, 4, 'e')}${box(17.5, 7.500, 10, 14.500, 2, 'r')}${box(16.5, 5.500, 12, 3.200, 1.600, 'l')}${box(20, 11, 5, 4.800, 1, 'g')}<path d="M3.500 21.500h25l-1 2.500H5.500Z" ${f('w')}/>${ball(9, 25, 3.600, 'g')}${ball(16.5, 25, 3.600, 'g')}${ball(24, 25, 3.600, 'g')}${ball(9, 25, 1.300, 'w')}${ball(16.5, 25, 1.300, 'w')}${ball(24, 25, 1.300, 'w')}${L('M7 15.500c2-1 5-1 8-.500', '#fff', 1.5, .55)}`,
  sleigh: `<path d="M5 9c0-2 3-2.500 3.500 0l1.500 6h9c3 0 3.500-3 4-6 .300-2 3-2 3 0 0 7-2.500 11-7 11H11c-4 0-6-5-6-11Z" ${f('e')}/><path d="M4 23.500h20.500c3 0 4-1.500 4-3.500M10 20v3.500M20 20v3.500" fill="none" stroke="url(#ig-g)" stroke-width="2.200" stroke-linecap="round"/>${box(11, 9.500, 6, 5.500, 1, 't')}<path d="M14 9.500V15" stroke="#ffe2a0" stroke-width="1.300"/>`,
  butterfly: `<path d="M16 15C13 7 5 4 3.500 8S7 16.500 14 17c-5 .500-7.500 4.500-5.500 7.500S15 24 16 18c1 6 5.500 9.500 7.500 6.500S23 17.500 18 17c7-.500 12-5 10.500-9S19 7 16 15Z" ${f('e')}/><path d="M16 15C13 7 5 4 3.500 8S7 16.500 14 17c-5 .500-7.500 4.500-5.500 7.500S15 24 16 18c1 6 5.500 9.500 7.500 6.500S23 17.500 18 17c7-.500 12-5 10.500-9S19 7 16 15Z" fill="none" stroke="#2c1020" stroke-width="1.700"/><path d="M16 11.500V23M16 12c-.500-3-2-4.500-3.500-5M16 12c.500-3 2-4.500 3.500-5" stroke="#2c1020" stroke-width="1.900" stroke-linecap="round" fill="none"/><g fill="#fff3d2"><circle cx="6" cy="8.500" r=".9"/><circle cx="26" cy="8.500" r=".9"/><circle cx="8" cy="12" r=".7"/><circle cx="24" cy="12" r=".7"/></g>`,
  fire: `<path d="m5 27 21-5M27 27 6 22" stroke="url(#ig-w)" stroke-width="4" stroke-linecap="round"/><path d="M16 3c1 5 8 8 8 14.500a8 8 0 0 1-16 0c0-4 2.500-5.500 3-8.500 1.500 1 2.300 2 2.500 3.500C15 10 16 7 16 3Z" ${f('e')}/><path d="M16.200 13c.5 2.500 3.600 4 3.600 7a3.800 3.800 0 0 1-7.600 0c0-3 3.500-4 4-7Z" fill="#fff0b0"/>`,
  sofa: `${box(5, 7, 22, 13, 5, 'r')}${box(2.5, 13, 6.500, 12, 3, 'r')}${box(23, 13, 6.500, 12, 3, 'r')}${box(7.5, 16, 17, 8, 2.500, 'c')}<path d="M8 25v3M24 25v3" stroke="url(#ig-w)" stroke-width="2.600" stroke-linecap="round"/>`,
  skate: `<path d="M9 4h8v10c0 2 2 2.500 5 3 3.500.600 5 2 5 5H9Z" ${f('c')}/><path d="M9 4h8v3.500H9Z" ${f('e')}/>${L('M13 11h4M13 14h4', '#d3593a', 1.5, .9)}<path d="M8 25h18c1.800 0 2.800-.600 3-2M12 22v3M23 22v3" fill="none" stroke="url(#ig-s)" stroke-width="2" stroke-linecap="round"/>`,
  deer: `<path d="M10 11C6 10 4.500 7 5 3.500M7 8.500C5 8.500 3.500 7.500 3 6M22 11c4-1 5.500-4 5-7.500M25 8.500c2 0 3.500-1 4-2.500" fill="none" stroke="url(#ig-c)" stroke-width="2" stroke-linecap="round"/><path d="M9 13c-3-1.500-5.500-1-6 .500 1 2 3.500 3 6 2.500ZM23 13c3-1.500 5.500-1 6 .500-1 2-3.500 3-6 2.500Z" ${f('w')}/><path d="M16 9.500c5 0 7.500 3 7 7.500-.300 3-2.500 4.500-3 7.500-.300 2.500-2 4-4 4s-3.700-1.500-4-4c-.500-3-2.700-4.500-3-7.500-.5-4.500 2-7.500 7-7.500Z" ${f('w')}/><circle cx="12.500" cy="16.500" r="1.400" fill="#2c1020"/><circle cx="19.500" cy="16.500" r="1.400" fill="#2c1020"/><ellipse cx="16" cy="24" rx="2.600" ry="2" fill="#c8323c"/>`,
  penguin: `<path d="M16 3.500c5.500 0 8 4 8 9.500 0 3 2 5 2 9 0 4-4 6.500-10 6.500S6 26 6 22c0-4 2-6 2-9 0-5.500 2.500-9.500 8-9.500Z" ${f('n')}/><path d="M16 10c4 0 5.500 4.500 5.500 11 0 4-2.500 6-5.500 6s-5.500-2-5.500-6C10.500 14.500 12 10 16 10Z" ${f('c')}/><circle cx="13" cy="9.500" r="1.300" fill="#fff"/><circle cx="19" cy="9.500" r="1.300" fill="#fff"/><path d="m13.700 12 2.300 2.700 2.300-2.700Z" ${f('e')}/>`,
  snowman: `${ball(16, 21.500, 8, 's')}${ball(16, 11.500, 5.600, 's')}<path d="M11 8h10M13 8V3.500h6V8" fill="${D}" stroke="${D}" stroke-width="1.800" stroke-linejoin="round"/><path d="M10.500 15.500c3.500 2 7.500 2 11 0l1.500 4" fill="none" stroke="url(#ig-e)" stroke-width="2.600" stroke-linecap="round"/><circle cx="14" cy="11" r=".9" fill="#2c1020"/><circle cx="18" cy="11" r=".9" fill="#2c1020"/><path d="m16 12.300 4 1-4 .8Z" ${f('e')}/><circle cx="16" cy="21.500" r=".9" fill="#2c1020"/><circle cx="16" cy="24.800" r=".9" fill="#2c1020"/>`,
  house: `${box(6.5, 14, 19, 14, 1.500, 'w')}<path d="M16 3.500 2.500 15.500c-.7 1.500.500 2.300 1.500 1.500l12-9.500 12 9.500c1 .800 2.200 0 1.500-1.500Z" ${f('s')}/>${box(13.3, 19, 5.400, 9, 1, 'e')}${box(8.5, 18, 3.500, 4, .6, 'g')}${box(20, 18, 3.500, 4, .6, 'g')}`,
  land: `<path d="M16 21 7 12h5V3.500h8V12h5Z" ${f('g')}/><path d="M4 25.500c4-2.500 8 2 12 0s8 2.500 12 0" fill="none" stroke="url(#ig-s)" stroke-width="3" stroke-linecap="round"/>`,
  hall: `<path d="M16 3.500 29 11v2.500H3V11Z" ${f('g')}/>${[6, 14, 22].map((x) => box(x, 14.500, 4, 10, 1, 'c')).join('')}${box(3, 25, 26, 3.500, 1.200, 'w')}${heart(16, 9.500, .28, 'e')}`,
  wind: `<g fill="none" stroke-width="2.900" stroke-linecap="round"><path d="M3.500 12h15a4 4 0 1 0-3.500-6" stroke="url(#ig-c)"/><path d="M6 17.500h18a4 4 0 1 1-3.500 6" stroke="url(#ig-g)"/><path d="M3.500 23h9a3 3 0 1 1-2.500 4.500" stroke="url(#ig-e)"/></g>`,
  loop: `<path d="M3.500 25c7 0 18-1 18-10a6.500 6.500 0 0 0-13 0c0 9 11 10 19 10" fill="none" stroke="url(#ig-g)" stroke-width="3.200" stroke-linecap="round"/><path d="m25 20.500 5 4.500-5 4.500Z" ${f('g')}/>`,
  spiral: `<path d="M16 16c1.500-2 4 0 3 2.500-1.500 3.500-7 3-8-1-1.300-5.500 4-9.500 9-8 7 2 8.500 11 3 15.500-6 4.800-15.500 2.500-17.500-5" fill="none" stroke="url(#ig-t)" stroke-width="3" stroke-linecap="round"/>${star(6, 8, 4, 'g')}`,
  star: `<path d="m16 3 3.800 8.200 9 1-6.700 6 1.900 8.800-8-4.500L8 27l1.900-8.800-6.700-6 9-1Z" ${f('g')} stroke="#e9a23b" stroke-width="1.200" stroke-linejoin="round"/>${L('M12.500 13.500 14.500 9', '#fff', 1.7, .8)}`,
  warn: `<path d="M16 4 29 27H3Z" ${f('g')} stroke="#d9842a" stroke-width="2" stroke-linejoin="round"/><path d="M16 12v7" stroke="${D}" stroke-width="2.800" stroke-linecap="round"/><circle cx="16" cy="23" r="1.700" fill="${D}"/>`,
  quiet: `<path d="M3.500 16C7 10 11 7.500 16 7.500S25 10 28.500 16C25 22 21 24.500 16 24.500S7 22 3.500 16Z" ${f('c')}/>${ball(16, 16, 5, 'v')}<circle cx="14.500" cy="14.500" r="1.400" fill="#fff"/><path d="M6 26 26 6" stroke="#f0785a" stroke-width="2.800" stroke-linecap="round"/>`,
  boom: `<path d="m16 3 3 6.500 6.500-3-2 6.500 6 3-6 3 2 6.500-6.500-2.500L16 29.500 13 23l-6.500 2.500 2-6.500-6-3 6-3-2-6.500 6.500 3Z" ${f('e')}/><path d="m16 10.500 1.600 3.600 3.900 1.900-3.900 1.900L16 21.500l-1.600-3.600L10.500 16l3.900-1.900Z" fill="#fff0b0"/>`,
  tree: `${box(14, 24, 4, 5, 1, 'w')}<path d="M16 3.500 22 12h-2.700l5.200 6.500h-3L27 25.500H5l5.500-7h-3L12.700 12H10Z" ${f('l')}/>${star(16, 4.500, 3.600, 'g')}<circle cx="13" cy="15" r="1.400" fill="#ff7d6b"/><circle cx="18.500" cy="18.500" r="1.400" fill="#ffd977"/><circle cx="12" cy="22" r="1.400" fill="#7fd9ff"/><circle cx="20" cy="22.800" r="1.200" fill="#ff9bc0"/>`,
  leaf: `<path d="M5 27C4 14 11 5 27 5c.500 15-7.500 22-18 19" ${f('l')}/><path d="M5 28C9 20 14 15 21 11" fill="none" stroke="#3b6b2b" stroke-width="1.700" stroke-linecap="round"/>`,
  sky: `<circle cx="16" cy="16" r="11.500" ${f('n')}/><path d="M16 4.500a11.500 11.500 0 0 1 0 23Z" ${f('g')}/>${star(10.500, 12, 2.800, 'c')}${star(9.500, 20, 1.900, 'c')}`,
  file: `<path d="M3.500 9A2.500 2.500 0 0 1 6 6.500h6l3 3.500h11A2.500 2.500 0 0 1 28.500 12.500V24A2.500 2.500 0 0 1 26 26.500H6A2.500 2.500 0 0 1 3.500 24Z" ${f('g')}/>`,
  pin: `<path d="m18 4 10 10-3 1-4.500 4.500.500 5L18.500 27 5 13.500 7.500 11l5 .500L17 7Z" ${f('e')}/><path d="m11.500 20.500-7 7" stroke="url(#ig-s)" stroke-width="2.400" stroke-linecap="round"/>`,
  rainbow: `<g fill="none" stroke-linecap="round" stroke-width="2.900"><path d="M4 24a12 12 0 0 1 24 0" stroke="#f0785a"/><path d="M7 24a9 9 0 0 1 18 0" stroke="#f9bd4f"/><path d="M10 24a6 6 0 0 1 12 0" stroke="#5fc6a8"/><path d="M13 24a3 3 0 0 1 6 0" stroke="#a77be8"/></g>`,
  sun: `<g transform="translate(16 16)">${Array.from({ length: 8 }, (_, i) => `<path d="M-2-9.500 0-14 2-9.500Z" ${f('e')} transform="rotate(${i * 45})"/>`).join('')}<circle r="8" ${f('g')}/></g>`,
  cup: `<path d="M5 12h17v8a7 7 0 0 1-7 7h-3a7 7 0 0 1-7-7Z" ${f('e')}/><path d="M22 14h2.500a3.500 3.500 0 0 1 0 7H22" fill="none" stroke="url(#ig-e)" stroke-width="2.600"/><ellipse cx="13.500" cy="12" rx="8.500" ry="2.400" ${f('w')}/>${L('M10 8c-1.500-2 1.500-3 0-5M16 8c-1.500-2 1.500-3 0-5', '#fff', 1.7, .75)}`,
  sprout: `<path d="M16.400 28 16 15" stroke="url(#ig-l)" stroke-width="2.800" stroke-linecap="round"/><path d="M16 16C15 9 10 6.500 4 7c.500 6 5 9.500 12 9ZM16 14c.500-6 5-9.500 12-9.500 0 6.500-5 10.500-12 9.500Z" ${f('l')}/><path d="M8 28.500c4-2 12-2 16 0" stroke="url(#ig-w)" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  dog: `<path d="M8 9C4 8 3 12 4 17c.500 2.500 3 2.500 4 .5ZM24 9c4-1 5 3 4 8-.500 2.500-3 2.500-4 .5Z" ${f('w')}/><path d="M16 6c6.500 0 9 4 9 10 0 7-3.500 11-9 11s-9-4-9-11c0-6 2.500-10 9-10Z" ${f('g')}/><ellipse cx="16" cy="21.500" rx="5" ry="4.200" ${f('c')}/><circle cx="12" cy="14.500" r="1.600" fill="#2c1020"/><circle cx="20" cy="14.500" r="1.600" fill="#2c1020"/><ellipse cx="16" cy="19.300" rx="2" ry="1.500" fill="#2c1020"/>${L('M16 21v1.500M13.800 23.300c1.200 1 3.200 1 4.400 0', '#2c1020', 1.2, .9)}`,
  cat: `<path d="M6.500 5 13 9.500h6L25.500 5c1 4 1 8 .500 12 0 6-4 10-10 10S6 23 6 17c-.500-4-.500-8 .5-12Z" ${f('v')}/><path d="m8 8 3.500 2.500L8.300 13ZM24 8l-3.500 2.500 3.200 2.500Z" fill="#ffc1d3"/><ellipse cx="11.500" cy="16.500" rx="1.700" ry="2.100" fill="#fff3a8"/><ellipse cx="20.500" cy="16.500" rx="1.700" ry="2.100" fill="#fff3a8"/><path d="M11.500 15v3M20.500 15v3" stroke="#2c1020" stroke-width="1.300"/><path d="M14.700 20h2.600L16 21.500Z" fill="#ffc1d3"/>${L('M16 21.500c-.500 1.500-2 1.700-2.800 1M16 21.500c.500 1.500 2 1.700 2.800 1M4 19l4 .5M28 19l-4 .5', '#fff', 1, .7)}`,
  hand: `<path d="M12 27.500c-3-2-5.500-6-7-9-.800-2 1.500-3 2.800-1.500l2.700 3V7a2 2 0 0 1 4 0v7.500l8 1.500c2.500.500 3.500 2 3.500 4.500 0 3-1 5-2 7Z" ${f('c')}/>${L('M12.500 3.300A5 5 0 0 1 17.500 7M12.500 3.300A5 5 0 0 0 7.500 7', '#ffd98a', 1.8, .9)}`,
  crown: `${petals(7, 18, 7, 3, 1.700, 2.400, 'e')}${petals(16, 13, 8, 4, 2.200, 3, 'r')}${petals(25, 18, 7, 3, 1.700, 2.400, 'g')}<path d="M4 22c7 4 17 4 24 0" fill="none" stroke="url(#ig-l)" stroke-width="2.600" stroke-linecap="round"/>`,
  hat: `<ellipse cx="16" cy="20.500" rx="13.500" ry="5" ${f('w')}/><path d="M8.500 19c0-7 1.500-12 4.500-12 1.500 0 1.800 1 3 1s1.500-1 3-1c3 0 4.500 5 4.500 12-4 2-11 2-15 0Z" ${f('w')}/><path d="M8.600 16.500c4 2 10.800 2 14.800 0v2.700c-4 2-10.800 2-14.800 0Z" ${f('e')}/>`,
  sunset: `<path d="M5 20a11 11 0 0 1 22 0Z" ${f('e')}/><path d="M9 20a7 7 0 0 1 14 0Z" ${f('g')}/><g fill="none" stroke-linecap="round" stroke-width="2.500"><path d="M3 21.500h26" stroke="url(#ig-r)"/><path d="M7 25.500h18" stroke="url(#ig-v)"/><path d="M12 29.300h8" stroke="url(#ig-n)"/></g>`,
  constel: `${L('M6 23.500 12.500 14.500 21 18 26.500 7.500', '#ffe9b8', 1.5, .8)}${star(6, 23.500, 4.400, 'c')}${star(12.500, 14.500, 5.200, 'g')}${star(21, 18.500, 4.400, 'c')}${star(26, 7.500, 6, 'g')}`,
  comet: `<path d="M27.500 4.500 13 14l5 5Z" ${f('n')}/><path d="M27 5 12.500 17l3 3Z" ${f('t')}/>${star(12, 20, 9.500, 'g')}${star(5.500, 7.500, 3.600, 'c')}${star(25.500, 25, 3.200, 'c')}`,
  market: `${box(5, 11, 2.200, 17, 1, 'w')}${box(24.8, 11, 2.200, 17, 1, 'w')}${petals(10.5, 18.500, 7, 2, 1.300, 2, 'e')}${petals(21.5, 18.500, 7, 2, 1.300, 2, 'e')}${petals(16, 17.800, 7, 2.300, 1.500, 2.200, 'r')}${box(4, 20.500, 24, 7.800, 1.800, 'w')}<path d="M6 22h20" stroke="#ffe2a0" stroke-width="1.300" opacity=".8"/><path d="M6.500 3.500h19L30 12H2Z" ${f('c')}/><path d="M6.500 3.500h3.800L7.600 12H2ZM14.100 3.500h3.800l.7 8.500h-5.200ZM21.700 3.500h3.800L30 12h-5.600Z" ${f('e')}/><path d="M2 12h5.600a2.800 3 0 0 1-5.600 0ZM13.400 12h5.200a2.600 3 0 0 1-5.200 0ZM24.400 12H30a2.800 3 0 0 1-5.600 0Z" ${f('e')}/><path d="M7.600 12h5.800a2.900 3 0 0 1-5.800 0ZM18.600 12h5.800a2.900 3 0 0 1-5.800 0Z" ${f('c')}/>`,
  bread: `<ellipse cx="16" cy="25" rx="12.500" ry="3" fill="#000" opacity=".18"/><path d="M3.500 21.500C3.500 13 9 8.500 16 8.500S28.500 13 28.500 21.500c0 4-5 5-12.500 5s-12.500-1-12.500-5Z" ${f('w')}/><g ${f('g')}><rect x="6" y="15.700" width="20" height="3.600" rx="1.800" transform="rotate(24 16 17.500)"/><rect x="6" y="15.700" width="20" height="3.600" rx="1.800" transform="rotate(-24 16 17.500)"/></g>${ball(16, 11, 3.700, 'g')}<g fill="#fff" opacity=".85"><circle cx="9" cy="20" r=".8"/><circle cx="13" cy="22.500" r=".8"/><circle cx="19.500" cy="22.500" r=".8"/><circle cx="23.500" cy="20" r=".8"/><circle cx="12" cy="13" r=".7"/><circle cx="21" cy="13.500" r=".7"/></g>`,
  skull: `<path d="M16 4c7 0 11.500 4.500 11.500 10.500 0 4-1.800 6-3.500 7.300V26a2.500 2.500 0 0 1-2.500 2.500h-11A2.500 2.500 0 0 1 8 26v-4.200c-1.700-1.300-3.500-3.300-3.500-7.300C4.500 8.500 9 4 16 4Z" ${f('c')}/>${petals(10.8, 15, 8, 2.500, 1.300, 1.900, 'e', 'n')}${petals(21.2, 15, 8, 2.500, 1.300, 1.900, 'e', 'n')}<path d="M16 19.300c-1 1-1.500 1.600-1.500 2.300 0 .8.800.800 1.500.200.700.600 1.500.600 1.500-.200 0-.700-.500-1.300-1.500-2.300Z" fill="${D}"/><path d="M10.500 25.300h11M13 24v2.700M16 24v2.700M19 24v2.700" stroke="${D}" stroke-width="1.100" stroke-linecap="round"/>${petals(16, 8, 6, 1.800, 1, 1.500, 'r')}`,
  givepaw: `<path d="M3.500 21.500c3-1 5-1.200 7.500-.300l9 2.800c2 .700 1.500 3.200-.600 3l-5-.600" fill="none" stroke="#fbe6c0" stroke-width="4.200" stroke-linecap="round" stroke-linejoin="round"/>${pawAt(19.5, 11.500, .92, 'e')}${L('M16.500 14.500c.7-1.200 1.700-1.900 2.900-2', '#fff', 1.4, .55)}`,
  sitdown: `<ellipse cx="16" cy="27" rx="13" ry="2.200" fill="#000" opacity=".2"/>${ball(11.5, 7.500, 4.300, 'c')}<path d="M11.500 12.500c3.500 0 5 2.600 5 5.500v3.500h9.200c2.600 0 2.600 4.700 0 4.700H9.500C7 26.200 6 24.500 6.200 22l.6-5c.3-2.800 1.900-4.500 4.700-4.500Z" ${f('r')}/><path d="M24.500 21.300c2.700-.300 4 .800 4 2.400s-1.300 2.600-4 2.500Z" ${f('w')}/>${L('M9.500 17.500c.300-1.500 1-2.300 2.200-2.500', '#fff', 1.5, .55)}`,
  kiss: `${heart(14.5, 18.500, 1.050, 'r')}${L('M8 15.500c.3-2 1.500-3 3-3.200', '#fff', 1.7, .7)}${heart(25, 7.500, .42, 'r')}${star(26.5, 15.500, 2.600, 'g')}${star(19, 4.500, 2.200, 'g')}`,
  dance: `${ball(10.5, 7, 3.600, 'c')}${ball(22, 7.500, 3.600, 'c')}<path d="M10.500 11c3.500 0 4.500 2.500 4.500 5l3 11.500H3.500L7 16c0-2.500 1-5 3.500-5Z" ${f('r')}/><path d="M22 11.500c3 0 4.300 2 4.300 5L27 28h-3l-1.700-7L20 28h-3l1-11.500c0-3 1.500-5 4-5Z" ${f('t')}/><path d="M13 13.500c2.500-3 4-3.500 6.500-.500" fill="none" stroke="#fbe6c0" stroke-width="2.400" stroke-linecap="round"/><path d="M5.500 23.500c3.500 1.500 7 1.500 10.500 0" fill="none" stroke="#ffe2a0" stroke-width="1.500"/>`,
  clock: `<circle cx="16" cy="16" r="12.500" ${f('w')}/><circle cx="16" cy="16" r="9.800" ${f('c')}/><path d="M16 9.500V16l4.500 3" fill="none" stroke="${D}" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/>`,
  sarape: `<path d="M9 4.500h14l5 21c-7 3.500-17 3.500-24 0Z" ${f('r')}/><path d="M7.900 10.500c5 2 11.200 2 16.200 0M6.500 16c6 2.300 13 2.300 19 0M5.200 21.500c7 2.500 14.600 2.500 21.600 0" fill="none" stroke="#ffd977" stroke-width="2"/><path d="M7.200 13.200c5.500 2 12.100 2 17.600 0M5.800 18.800c6.500 2.300 13.900 2.300 20.400 0" fill="none" stroke="#7fe3d6" stroke-width="1.400"/><path d="M13 4.500h6l-3 7Z" fill="${D}"/><path d="M6 27.500v2.500M10.500 28.500V31M16 29v2.500M21.500 28.500V31M26 27.500v2.500" stroke="#ffd977" stroke-width="1.500" stroke-linecap="round"/>`,
  rebozo: `<path d="M9 28V14c0-5 3-8.500 7-8.500s7 3.500 7 8.500v14Z" ${f('c')}/><path d="M16 4C8.500 4 5 9.500 4 17c3 1 5.500 0 7-2 1.500-2 3-3.500 5-3.500s3.500 1.500 5 3.500c1.500 2 4 3 7 2C27 9.500 23.500 4 16 4Z" ${f('v')}/><path d="m11 15 9 7.500-1.500 7-3.500-1.500-1 2.500-3-1.500 3.500-6.500L8 16.500Z" ${f('v')}/>${L('M7 14c2-5 5-7.500 9-7.500s7 2.500 9 7.500', '#ffd977', 1.6, .95)}`,
  poncho: `<path d="M16 5 29.500 18 16 29.500 2.500 18Z" ${f('t')}/><path d="M16 11.500 23 18l-7 6-7-6Z" fill="none" stroke="#ffe2a0" stroke-width="1.800" stroke-linejoin="round"/><path d="m16 15 3.300 3-3.300 2.800-3.300-2.800Z" ${f('e')}/><ellipse cx="16" cy="6.500" rx="4.200" ry="2.200" fill="${D}"/><path d="M5 21.500 4 24M9 25l-1 2.500M23 25l1 2.500M27 21.500l1 2.500" stroke="#ffe2a0" stroke-width="1.600" stroke-linecap="round"/>`,
  vest: `<path d="M9.500 4 13 5.500l3 7 3-7L22.500 4c.500 4.500 1.500 6.500 4 8V28h-9.300L16 26l-1.200 2H5.500V12c2.500-1.500 3.500-3.500 4-8Z" ${f('w')}/><path d="M16 12.500V26" stroke="${D}" stroke-width="1.500"/>${petals(10.3, 20, 6, 2, 1.200, 1.800, 'e')}${petals(21.700, 20, 6, 2, 1.200, 1.800, 'r')}`,
  check: `<circle cx="16" cy="16" r="12" ${f('l')}/><path d="m10.500 16.500 4 4 7.500-8.500" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
};

// Qué emoji pasa a ser qué dibujo.
const OF = { '🐕': 'bigdog', '🚂': 'train', '🎪': 'market', '🍞': 'bread', '💀': 'skull', '💃': 'dance', '🤝': 'givepaw', '🧘': 'sitdown', '💋': 'kiss', '💫': 'constel', '🕯️': 'candle', '🐾': 'paw', '👣': 'paw', '✨': 'spark', '＋': 'plus', '🛗': 'lift', '🌼': 'marigold', '📸': 'camera', '📷': 'camera', '⚙️': 'gear', '🫙': 'jar', '🏮': 'lantern', '💌': 'letter', '👤': 'person', '🌙': 'moon', '🎂': 'cake', '🔔': 'bell', '🗺️': 'map', '💡': 'bulb', '🚪': 'door', '🧺': 'basket', '📲': 'phone', '📱': 'phone', '📖': 'book', '🎁': 'gift', '🫂': 'hug', '🌸': 'flower', '🌹': 'flower', '🤍': 'heart', '🧡': 'heartred', '💛': 'heartred', '❄️': 'snow', '⬆️': 'jump', '🦴': 'bone', '📣': 'call', '🖼️': 'frame', '✏️': 'pencil', '✍️': 'pencil', '🎨': 'palette', '🎙️': 'mic', '🗓️': 'calendar', '📅': 'calendar', '👨‍👩‍👧': 'family', '🔒': 'lock', '🚩': 'flag', '🎵': 'music', '🔇': 'mute', '🔊': 'speaker', '🔗': 'link', '⬇️': 'down', '🔄': 'loop', '↻': 'again', '💬': 'chat', '🎾': 'tennis', '🛷': 'sleigh', '🦋': 'butterfly', '🔥': 'fire', '🛋️': 'sofa', '⛸️': 'skate', '🦌': 'deer', '🐧': 'penguin', '⛄': 'snowman', '🏠': 'house', '🏡': 'house', '🛬': 'land', '🏛️': 'hall', '💨': 'wind', '🌬️': 'wind', '🌀': 'spiral', '⭐': 'star', '🌟': 'star', '⚠️': 'warn', '🙈': 'quiet', '💥': 'boom', '🎄': 'tree', '🦗': 'leaf', '🌿': 'leaf', '🌗': 'sky', '📁': 'file', '📌': 'pin', '🌈': 'rainbow', '☀️': 'sun', '☕': 'cup', '🌅': 'sunset', '🌠': 'comet', '🕰️': 'clock', '🌌': 'comet', '🌱': 'sprout', '🐶': 'dog', '🐱': 'cat', '🐈': 'cat', '👆': 'hand', '👒': 'hat', '🧣': 'sarape', '🧶': 'rebozo', '🧥': 'poncho', '🦺': 'vest' };

const NAMES = Object.keys(OF).sort((a, b) => b.length - a.length);
const RE = new RegExp(NAMES.map((e) => e.replace('\uFE0F', '\uFE0F?')).join('|'), 'u');
const nameOf = (e) => OF[e] || OF[`${e}\uFE0F`];

let ready = false;
function sprite() {
  if (ready) return;
  ready = true;
  const box0 = document.createElement('div');
  box0.setAttribute('aria-hidden', 'true');
  box0.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  box0.innerHTML = `<svg width="0" height="0"><defs>${Object.entries(GRADS).map(([k, c]) => `<linearGradient id="ig-${k}" x1=".2" y1="0" x2=".7" y2="1"><stop stop-color="${c[0]}"/><stop offset=".45" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[2]}"/></linearGradient>`).join('')}</defs>${Object.entries(ART).map(([k, a]) => `<symbol id="i-${k}" viewBox="0 0 32 32">${a}</symbol>`).join('')}</svg>`;
  document.body.prepend(box0);
}

export const ICONS = Object.keys(ART);
export const hasIcon = (emoji) => !!nameOf(emoji);
// Un ícono suelto, por nombre o por su emoji.
export function icon(name) {
  sprite();
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('class', 'gi');
  s.setAttribute('viewBox', '0 0 32 32');
  s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  u.setAttribute('href', `#i-${nameOf(name) || name}`);
  s.append(u);
  return s;
}
// Reemplaza en un elemento (o en toda la página) los emojis conocidos. No toca lo que escribió la gente.
const SKIP = 'script, style, svg, textarea, input, #gb-list, #diary-list, .msg, .obit-msg, .jar-notes, .comfort-note, [data-emoji], .no-gi';
export function iconize(root) {
  if (!root) return root;
  if (root.closest?.(SKIP)) return root;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest(SKIP) || !RE.test(n.data) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  const list = [];
  while (w.nextNode()) list.push(w.currentNode);
  for (let n of list) {
    let m;
    while ((m = RE.exec(n.data))) {
      const rest = n.splitText(m.index);
      rest.data = rest.data.slice(m[0].length);
      n.parentNode.insertBefore(icon(m[0]), rest);
      n = rest;
    }
  }
  return root;
}
// Escribe un texto con sus íconos.
export function label(el, text) {
  el.textContent = text;
  return iconize(el);
}
// Todo lo que se escribe en la interfaz pasa por acá: apenas cambia un texto, sus emojis se vuelven íconos
// (antes de que se dibuje la pantalla). `aria-label` y los textos que lee el lector de pantalla no se tocan.
export function watchIcons() {
  iconize(document.body);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') { if (m.target.parentElement && RE.test(m.target.data)) iconize(m.target.parentElement); continue; }
      for (const n of m.addedNodes) {
        if (n.nodeType === 3) { if (n.parentElement && RE.test(n.data)) iconize(n.parentElement); } else if (n.nodeType === 1 && n.tagName !== 'svg' && n.isConnected) iconize(n);
      }
    }
  }).observe(document.body, { childList: true, characterData: true, subtree: true });
}
