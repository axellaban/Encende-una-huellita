// Recordatorios en el teléfono (server/push.js): el cumple, el día que partió, Día de Muertos y "alguien le encendió una
// vela". Se piden a mano, nunca solos: el permiso del navegador se pregunta recién al tocar "Activar".
import { isIOS } from './saveimg.js';

const KEY = 'huellita.avisos'; // { pets: [ids], candles, e: dirección }
const toBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export function createReminders({ api, $, store, toast, haptic, sid, pets, mine }) {
  const read = () => { try { return JSON.parse(store.get(KEY) || 'null'); } catch { return null; } };
  const save = (v) => store.set(KEY, v ? JSON.stringify(v) : '');
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const able = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  // Por qué no se puede (o '' si se puede).
  const why = () => {
    if (isIOS && !standalone()) return 'En iPhone los avisos llegan si el jardín está en tu pantalla de inicio: tocá Compartir (el cuadrado con la flechita), “Agregar a inicio”, y abrilo desde ahí.';
    if (!able()) return 'Este navegador no puede recibir avisos. Probá con Chrome, Firefox o Safari actualizados.';
    if (Notification.permission === 'denied') return 'Los avisos están bloqueados para esta página. Se vuelven a permitir desde los ajustes del navegador, en Notificaciones.';
    return '';
  };
  const isOn = () => !!read()?.pets?.length && able() && Notification.permission === 'granted';

  async function subscription(make) {
    // Sin el guardado en el dispositivo (recién entraste) puede no estar todavía: se registra acá.
    await navigator.serviceWorker.register('/sw.js');
    const reg = await navigator.serviceWorker.ready;
    const now = await reg.pushManager.getSubscription();
    if (now || !make) return now;
    const { key } = await api().pushKey();
    return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) });
  }
  function say(text) { $('#remind-msg').textContent = text; }
  function paint(extra) {
    const on = isOn();
    const cur = read();
    const box = $('#remind-pets');
    box.replaceChildren();
    const all = pets(extra);
    for (const m of all) {
      const l = document.createElement('label');
      const s = document.createElement('span');
      const c = document.createElement('input');
      l.className = 'toggle';
      s.textContent = `🐾 ${m.name}`;
      c.type = 'checkbox';
      c.value = m.id;
      c.checked = m.id === extra || (cur?.pets ? cur.pets.includes(m.id) : mine(m) || all.length === 1);
      l.append(s, c, document.createElement('i'));
      box.append(l);
    }
    $('#remind-candles').checked = cur?.candles !== false;
    $('#remind-sub').textContent = 'Un aviso el día de su cumpleaños, el día que partió y en Día de Muertos. Sin publicidad ni apuro.';
    const no = why();
    say(no);
    $('#remind-go').hidden = !!no;
    $('#remind-go').textContent = on ? 'Guardar' : 'Activar los avisos';
    $('#remind-off').hidden = !on;
  }
  async function set(list, candles, make = true) {
    const sub = await subscription(make);
    if (!sub) return null;
    const r = await api().pushSet({ endpoint: sub.endpoint, old: read()?.e, pets: list, candles, sid });
    if (!r.on) await sub.unsubscribe().catch(() => {});
    save(r.on ? { pets: r.pets, candles, e: sub.endpoint } : null);
    return r;
  }

  $('#remind-go').onclick = async () => {
    const list = [...document.querySelectorAll('#remind-pets input:checked')].map((c) => c.value);
    if (!list.length && !isOn()) return say('Elegí de quién querés que te avisemos.');
    const go = $('#remind-go');
    go.disabled = true;
    say('');
    try {
      if ((await Notification.requestPermission()) !== 'granted') { paint(); if (!why()) say('Para avisarte hace falta que aceptes las notificaciones.'); return; }
      const r = await set(list, $('#remind-candles').checked);
      haptic([10, 40, 10]);
      $('#remind').close();
      toast(r.on ? '🔔 Listo. Te avisamos en sus días.' : '🔕 Ya no te avisamos.');
    } catch (e) {
      say(/push service|registration failed/i.test(e?.message || '') ? 'El navegador no pudo conectar con su servicio de avisos. Probá en un rato.' : e?.message || 'No se pudo activar. Probá de nuevo.');
    } finally { go.disabled = false; }
  };
  $('#remind-off').onclick = async () => {
    try { await set([], false, false); save(null); $('#remind').close(); toast('🔕 Ya no te avisamos.'); } catch (e) { say(e?.message || 'No se pudo. Probá de nuevo.'); }
  };

  return {
    open(id = null) { paint(id); $('#remind').showModal(); },
    // El botón de la ficha: sólo en las tuyas y en las destacadas.
    button(m) {
      const b = $('#s-remind');
      b.hidden = !(mine(m) || m.featured);
      $('#s-remind-label').textContent = isOn() && read().pets.includes(m.id) ? 'Te avisamos en sus días' : 'Avisarme en sus días';
      b.onclick = () => this.open(m.id);
    },
    // En cada visita: si el navegador cambió la dirección de los avisos, se la pasa al servidor.
    async sync() {
      const cur = read();
      if (!cur?.pets?.length || !isOn()) return;
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (!sub || sub.endpoint !== cur.e) await set(cur.pets, cur.candles);
      } catch { /* la próxima */ }
    },
  };
}
