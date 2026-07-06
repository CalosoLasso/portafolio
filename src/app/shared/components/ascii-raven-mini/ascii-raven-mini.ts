import {
  Component,
  ElementRef,
  afterNextRender,
  viewChild,
  OnDestroy,
} from '@angular/core';

/**
 * Mini cuervo mascota hecho con caracteres, posado sobre un borde.
 * Misma técnica que AsciiRaven (silueta pixel-art rellenada con caracteres
 * que mutan, canvas 2D, SSR-safe), pero animado por frames con una máquina
 * de estados: pasa el rato posado, y cada pocos segundos picotea migas del
 * suelo o se rasca la cabeza con una pata.
 *
 * Leyenda de la silueta: '#' cuerpo, 'o' ojo, '<'/'v' pico, '!' garra,
 * '~' suelo, ',' miga.
 */

type RavenAction = 'idle' | 'peck' | 'scratch';

const IDLE = [
  '.....###..............',
  '...######.............',
  '.<<<#o####............',
  '....######............',
  '....#######...........',
  '...#########..........',
  '...##########.........',
  '...#####..#####.......',
  '....###....#####......',
  '.....##......####.....',
  '....#.#........##.....',
  '~~~~#~#~~~~~~~~~#~~~~~',
];

const PECK_MID = [
  '......................',
  '......................',
  '......................',
  '...#####..............',
  '.#o########...........',
  '<<###########.........',
  '...##########.........',
  '...#####..#####.......',
  '....###....#####......',
  '.....##......####.....',
  '....#.#........##.....',
  '~,~~#~#~~~~~~~~~#~~~~~',
];

const PECK_DOWN = [
  '......................',
  '......................',
  '......................',
  '......................',
  '....#######...........',
  '..###########.........',
  '.#############........',
  '.###.#####..####......',
  '.###..###....####.....',
  '#o#....##......###....',
  'v##...#.#........##...',
  '~v~~~~#~#~~~~~~~~#~~~~',
];

const SCRATCH_A = [
  '.....###..............',
  '...######.............',
  '.<<<#o####............',
  '....######..!.........',
  '....#######!..........',
  '...#########..........',
  '...##########.........',
  '...#####..#####.......',
  '....###....#####......',
  '.....##......####.....',
  '....#..........##.....',
  '~~~~#~~~~~~~~~~~#~~~~~',
];

const SCRATCH_B = [
  '.....###..............',
  '...######.............',
  '.<<<#o####.!..........',
  '....######!...........',
  '....#######...........',
  '...#########..........',
  '...##########.........',
  '...#####..#####.......',
  '....###....#####......',
  '.....##......####.....',
  '....#..........##.....',
  '~~~~#~~~~~~~~~~~#~~~~~',
];

// Secuencias de frames por acción (cada paso dura STEP_MS)
const SEQUENCES: Record<RavenAction, string[][]> = {
  idle: [IDLE],
  peck: [IDLE, PECK_MID, PECK_DOWN, PECK_MID, PECK_DOWN, PECK_MID, IDLE],
  scratch: [IDLE, SCRATCH_A, SCRATCH_B, SCRATCH_A, SCRATCH_B, SCRATCH_A, SCRATCH_B, IDLE],
};

const STEP_MS = 260;
const GLYPHS = '01#%&$@*+=/<>[]{}:;!?';
const GROUND_GLYPHS = '=~-_';

@Component({
  selector: 'app-ascii-raven-mini',
  standalone: true,
  template: `<canvas #canvas class="raven-mini" aria-hidden="true"></canvas>`,
  styleUrl: './ascii-raven-mini.css',
})
export class AsciiRavenMini implements OnDestroy {
  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  private ctx!: CanvasRenderingContext2D;
  private rafId = 0;
  private cols = 0;
  private rows = 0;
  private cellW = 0;
  private cellH = 0;
  private lastMutate = 0;

  // Grid de caracteres persistente: se muta poco a poco, la silueta
  // activa decide qué celdas se dibujan y con qué rol.
  private glyphGrid: string[][] = [];

  // Máquina de estados
  private action: RavenAction = 'idle';
  private actionStart = 0;
  private nextActionAt = 0;

  // Parpadeo del ojo (solo en idle)
  private eyeClosedUntil = 0;
  private nextBlinkAt = 0;

  private resizeObserver?: ResizeObserver;

  constructor() {
    afterNextRender(() => {
      const canvas = this.canvasRef().nativeElement;
      const ctx = canvas.getContext('2d', { alpha: true });
      if (!ctx) return;
      this.ctx = ctx;

      this.cols = Math.max(...IDLE.map((r) => r.length));
      this.rows = IDLE.length;
      this.glyphGrid = Array.from({ length: this.rows }, () =>
        Array.from({ length: this.cols }, () => GLYPHS[(Math.random() * GLYPHS.length) | 0]),
      );

      this.setup();
      this.resizeObserver = new ResizeObserver(() => this.setup());
      this.resizeObserver.observe(canvas.parentElement ?? document.documentElement);

      const now = performance.now();
      this.nextActionAt = now + 2500 + Math.random() * 3000;
      this.nextBlinkAt = now + 1800;

      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      if (reduce) {
        this.drawFrame(now);
      } else {
        this.loop();
      }
    });
  }

  private setup(): void {
    const canvas = this.canvasRef().nativeElement;
    const parent = canvas.parentElement;
    const width = parent?.clientWidth || 110;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.cellW = width / this.cols;
    this.cellH = this.cellW * 1.28;
    const height = this.cellH * this.rows;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.font = `${Math.ceil(this.cellW * 1.15)}px 'JetBrains Mono', monospace`;
    this.ctx.textBaseline = 'top';
  }

  /** Silueta activa según la acción y el tiempo transcurrido en ella. */
  private currentShape(now: number): string[] {
    const seq = SEQUENCES[this.action];
    if (seq.length === 1) return seq[0];
    const step = ((now - this.actionStart) / STEP_MS) | 0;
    if (step >= seq.length) {
      this.action = 'idle';
      this.nextActionAt = now + 3500 + Math.random() * 4500;
      return IDLE;
    }
    return seq[step];
  }

  private loop = (): void => {
    this.drawFrame(performance.now());
    this.rafId = requestAnimationFrame(this.loop);
  };

  private drawFrame(now: number): void {
    const { ctx } = this;
    const canvas = this.canvasRef().nativeElement;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Lanzar una acción nueva desde idle
    if (this.action === 'idle' && now >= this.nextActionAt) {
      this.action = Math.random() < 0.6 ? 'peck' : 'scratch';
      this.actionStart = now;
    }

    // Parpadeo (solo tiene sentido con la cabeza en alto)
    if (now >= this.nextBlinkAt) {
      this.eyeClosedUntil = now + 150;
      this.nextBlinkAt = now + 2600 + Math.random() * 3200;
    }
    const eyeClosed = now < this.eyeClosedUntil;

    // Mutación del grid de caracteres
    if (now - this.lastMutate > 110) {
      this.lastMutate = now;
      const mutations = 6;
      for (let i = 0; i < mutations; i++) {
        const r = (Math.random() * this.rows) | 0;
        const c = (Math.random() * this.cols) | 0;
        this.glyphGrid[r][c] = GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
    }

    const shape = this.currentShape(now);

    for (let row = 0; row < shape.length; row++) {
      for (let col = 0; col < shape[row].length; col++) {
        const ch = shape[row][col];
        if (ch === '.') continue;

        const x = col * this.cellW;
        const y = row * this.cellH;

        if (ch === 'o') {
          if (eyeClosed) continue;
          ctx.shadowColor = 'rgba(255, 46, 136, 1)';
          ctx.shadowBlur = 8;
          ctx.fillStyle = '#ff2e88';
          ctx.fillText('●', x, y);
          ctx.shadowBlur = 0;
          continue;
        }

        if (ch === '<' || ch === 'v') {
          ctx.shadowColor = 'rgba(245, 233, 66, 0.8)';
          ctx.shadowBlur = 5;
          ctx.fillStyle = '#f5e942';
          ctx.fillText(ch, x, y);
          ctx.shadowBlur = 0;
          continue;
        }

        if (ch === '!') {
          // Garra rascándose: cian brillante para distinguirla del pico
          ctx.shadowColor = 'rgba(0, 240, 255, 0.9)';
          ctx.shadowBlur = 8;
          ctx.fillStyle = '#bffcff';
          ctx.fillText('\\', x, y);
          ctx.shadowBlur = 0;
          continue;
        }

        if (ch === '~') {
          ctx.shadowBlur = 0;
          ctx.fillStyle = 'rgba(77, 96, 112, 0.8)';
          ctx.fillText(GROUND_GLYPHS[(row + col) % GROUND_GLYPHS.length], x, y);
          continue;
        }

        if (ch === ',') {
          ctx.shadowColor = 'rgba(255, 200, 90, 0.8)';
          ctx.shadowBlur = 5;
          ctx.fillStyle = '#ffc85a';
          ctx.fillText('*', x, y);
          ctx.shadowBlur = 0;
          continue;
        }

        // Cuerpo: carácter mutante cian con respiración de brillo
        const breathe = 0.6 + 0.3 * Math.sin(now / 800 + row * 0.4 + col * 0.15);
        ctx.shadowColor = 'rgba(0, 240, 255, 0.5)';
        ctx.shadowBlur = 4;
        ctx.fillStyle = `rgba(0, 240, 255, ${breathe.toFixed(2)})`;
        ctx.fillText(this.glyphGrid[row][col], x, y);
        ctx.shadowBlur = 0;
      }
    }
  }

  ngOnDestroy(): void {
    if (typeof cancelAnimationFrame !== 'undefined' && this.rafId) {
      cancelAnimationFrame(this.rafId);
    }
    this.resizeObserver?.disconnect();
  }
}
