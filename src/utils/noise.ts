/**
 * Seedable pseudo-random number generator (PRNG) using LCG.
 */
export class SeededRandom {
  private seed: number;

  constructor(seed: number) {
    this.seed = seed;
  }

  // Returns [0, 1]
  next(): number {
    const x = Math.sin(this.seed++) * 10000;
    return x - Math.floor(x);
  }

  // Returns [min, max]
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  // Select random item from array
  choose<T>(arr: T[]): T {
    const idx = Math.floor(this.next() * arr.length);
    return arr[idx];
  }
}

/**
 * Seedable 2D Value Noise with cosine interpolation.
 * Excellent for creating smooth, predictable, and endless terrain on any device.
 */
export class SeededNoise2D {
  private permutation: number[] = [];

  constructor(seed: number) {
    const rand = new SeededRandom(seed);
    // Initialize permutation
    for (let i = 0; i < 256; i++) {
      this.permutation.push(Math.floor(rand.next() * 256));
    }
    // Duplicate to prevent overflow
    this.permutation = [...this.permutation, ...this.permutation];
  }

  private fade(t: number): number {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  private lerp(t: number, a: number, b: number): number {
    return a + t * (b - a);
  }

  private noise(x: number, y: number): number {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;

    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);

    const u = this.fade(xf);
    const v = this.fade(yf);

    const aa = this.permutation[this.permutation[X] + Y];
    const ab = this.permutation[this.permutation[X] + Y + 1];
    const ba = this.permutation[this.permutation[X + 1] + Y];
    const bb = this.permutation[this.permutation[X + 1] + Y + 1];

    const valA = this.lerp(v, aa, ab) / 255;
    const valB = this.lerp(v, ba, bb) / 255;

    return this.lerp(u, valA, valB);
  }

  /**
   * Fractional Brownian Motion (fBm) noise with octaves
   */
  fbm(x: number, y: number, octaves: number = 3): number {
    let value = 0;
    let amplitude = 1.0;
    let frequency = 1.0;
    let maxValue = 0;

    for (let i = 0; i < octaves; i++) {
      value += this.noise(x * frequency, y * frequency) * amplitude;
      maxValue += amplitude;
      amplitude *= 0.5;
      frequency *= 2.0;
    }

    return value / maxValue;
  }
}
