// Memoria del celular: una textura pintada en canvas ocupa dos veces, el lienzo (en la memoria de la página)
// y su copia en la memoria gráfica. En el celular, apenas three la sube, el lienzo se achica a 1x1 y se libera:
// eran ~140 MB que el iPhone no tiene (cuando se queda sin memoria cierra la pestaña y la recarga).
// Sólo para texturas que nunca se redibujan ni se clonan (una copia con otro `repeat` se vuelve a subir desde
// el lienzo). Si el navegador pierde el contexto gráfico ya no se pueden volver a subir: main.js recarga.
let enabled = false;
let count = 0;

export function releaseCanvases(on) { enabled = !!on; }
export function canvasesReleased() { return count; }

// `ready()`: para los carteles, que se redibujan cuando terminan de cargar las tipografías.
export function releaseAfterUpload(t, ready) {
  t.onUpdate = () => {
    const c = t.image;
    if (!enabled || (ready && !ready())) return;
    if (typeof HTMLCanvasElement === 'undefined' || !(c instanceof HTMLCanvasElement)) return;
    // Se volvió a subir una que ya estaba soltada: quedó de un solo color. No debería pasar (las pruebas lo buscan).
    if (c.width <= 1) { console.warn('huellita: textura soltada vuelta a subir'); return; }
    c.width = 1;
    c.height = 1;
    count++;
  };
  return t;
}
