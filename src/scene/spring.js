// Un resorte amortiguado: lo que cuelga llega tarde, se pasa y vuelve. `k` = fuerza, `c` = freno.
export class Spring {
  constructor(k, c, x = 0) { this.k = k; this.c = c; this.x = x; this.v = 0; }
  to(target, dt, kick = 0) {
    const h = Math.min(dt, 0.04); // con pocos cuadros por segundo no se desarma
    this.v += ((target - this.x) * this.k - this.v * this.c) * h + kick;
    this.x += this.v * h;
    return this.x;
  }
}
