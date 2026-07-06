import {
  Component,
  ElementRef,
  afterNextRender,
  viewChild,
  OnDestroy,
} from '@angular/core';

/**
 * Cuervo hecho con caracteres, renderizado en canvas.
 * La silueta se define como pixel-art ('#' cuerpo, 'o' ojo, '<' pico, '~' rama)
 * y cada celda se dibuja con un carácter aleatorio que muta constantemente,
 * como si el cuervo estuviera hecho de código vivo.
 *
 * Animaciones: materialización celda a celda al entrar, mutación continua,
 * parpadeo del ojo y glitch horizontal de filas con desplazamiento RGB.
 * Solo se ejecuta en navegador (afterNextRender, compatible con SSR).
 */

interface RavenCell {
  col: number;
  row: number;
  char: string;
  kind: 'body' | 'eye' | 'beak' | 'branch';
  bornAt: number; // momento (ms) en que la celda se materializa
}

const SHAPE: string[] = [
  '........####............................',
  '......########..........................',
  '.....##########.........................',
  '..<<<<#o########........................',
  '....<<##########........................',
  '......##########........................',
  '.......#########........................',
  '.......##########.......................',
  '......############......................',
  '......##############....................',
  '.....################...................',
  '.....##################.................',
  '.....###################................',
  '.....###########..#######...............',
  '......##########...#######..............',
  '......#########.....#######.............',
  '.......#######.......#######............',
  '........#####.........#######...........',
  '.........###...........#######..........',
  '.........#.#.............######.........',
  '........##.##..............####.........',
  '....~~~~##~##~~~~~~~~........##.........',
  '.............................#..........',
];

const GLYPHS = '01#%&$@*+=/\\<>[]{}:;!?';
const BRANCH_GLYPHS = '=~-_';

@Component({
  selector: 'app-ascii-raven',
  standalone: true,
  template: `<canvas #canvas class="raven" aria-hidden="true"></canvas>`,
  styleUrl: './ascii-raven.css',
})
export class AsciiRaven implements OnDestroy {
  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  private ctx!: CanvasRenderingContext2D;
  private rafId = 0;
  private cells: RavenCell[] = [];
  private cols = 0;
  private rows = 0;
  private cellW = 0;
  private cellH = 0;
  private startTime = 0;
  private lastMutate = 0;
  private reduceMotion = false;

  // Estado del glitch de filas
  private glitchRows: number[] = [];
  private glitchUntil = 0;
  private nextGlitchAt = 0;

  // Estado del parpadeo del ojo
  private eyeClosedUntil = 0;
  private nextBlinkAt = 0;

  private resizeObserver?: ResizeObserver;

  constructor() {
    afterNextRender(() => {
      const canvas = this.canvasRef().nativeElement;
      const ctx = canvas.getContext('2d', { alpha: true });
      if (!ctx) return;
      this.ctx = ctx;
      this.reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

      this.buildCells();
      this.setup();
      this.resizeObserver = new ResizeObserver(() => this.setup());
      this.resizeObserver.observe(canvas.parentElement ?? document.documentElement);

      this.startTime = performance.now();
      this.nextGlitchAt = this.startTime + 3200;
      this.nextBlinkAt = this.startTime + 2400;

      if (this.reduceMotion) {
        this.drawFrame(this.startTime + 60000); // dibujo final estático
      } else {
        this.loop();
      }
    });
  }

  private buildCells(): void {
    this.rows = SHAPE.length;
    this.cols = Math.max(...SHAPE.map((r) => r.length));
    this.cells = [];

    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < SHAPE[row].length; col++) {
        const ch = SHAPE[row][col];
        if (ch === '.') continue;
        const kind: RavenCell['kind'] =
          ch === 'o' ? 'eye' : ch === '<' ? 'beak' : ch === '~' ? 'branch' : 'body';
        this.cells.push({
          col,
          row,
          char: this.randomGlyph(kind),
          kind,
          // Materialización: orden aleatorio a lo largo de ~1.8s
          bornAt: Math.random() * 1800,
        });
      }
    }
  }

  private randomGlyph(kind: RavenCell['kind']): string {
    if (kind === 'branch') {
      return BRANCH_GLYPHS[(Math.random() * BRANCH_GLYPHS.length) | 0];
    }
    if (kind === 'beak') return '<';
    return GLYPHS[(Math.random() * GLYPHS.length) | 0];
  }

  private setup(): void {
    const canvas = this.canvasRef().nativeElement;
    const parent = canvas.parentElement;
    const width = parent?.clientWidth || 420;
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

    if (this.reduceMotion && this.startTime) {
      this.drawFrame(this.startTime + 60000);
    }
  }

  private loop = (): void => {
    this.drawFrame(performance.now());
    this.rafId = requestAnimationFrame(this.loop);
  };

  private drawFrame(now: number): void {
    const { ctx } = this;
    const elapsed = now - this.startTime;
    const canvas = this.canvasRef().nativeElement;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Mutación: cada ~90ms un puñado de celdas cambia de carácter
    if (now - this.lastMutate > 90) {
      this.lastMutate = now;
      const mutations = Math.max(3, (this.cells.length * 0.03) | 0);
      for (let i = 0; i < mutations; i++) {
        const cell = this.cells[(Math.random() * this.cells.length) | 0];
        if (cell.kind !== 'eye') cell.char = this.randomGlyph(cell.kind);
      }
    }

    // Programar glitch y parpadeo
    if (now >= this.nextGlitchAt) {
      const base = (Math.random() * (this.rows - 4)) | 0;
      this.glitchRows = [base, base + 1, base + 2];
      this.glitchUntil = now + 140 + Math.random() * 160;
      this.nextGlitchAt = now + 2600 + Math.random() * 3800;
    }
    if (now >= this.nextBlinkAt) {
      this.eyeClosedUntil = now + 160;
      this.nextBlinkAt = now + 2800 + Math.random() * 3600;
    }

    const glitching = now < this.glitchUntil;
    const eyeClosed = now < this.eyeClosedUntil;

    for (const cell of this.cells) {
      // Fase de materialización: la celda aún no "nace"
      if (elapsed < cell.bornAt) continue;
      const age = elapsed - cell.bornAt;

      let x = cell.col * this.cellW;
      const y = cell.row * this.cellH;
      const rowGlitched = glitching && this.glitchRows.includes(cell.row);

      // Recién nacida: destello blanco brillante
      if (age < 130) {
        ctx.shadowColor = 'rgba(0, 240, 255, 1)';
        ctx.shadowBlur = 14;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(cell.char, x, y);
        continue;
      }

      if (cell.kind === 'eye') {
        if (eyeClosed) continue;
        ctx.shadowColor = 'rgba(255, 46, 136, 1)';
        ctx.shadowBlur = 16;
        ctx.fillStyle = '#ff2e88';
        ctx.fillText('◉', x - this.cellW * 0.2, y);
        ctx.shadowBlur = 0;
        continue;
      }

      if (rowGlitched) {
        const offset = (Math.random() * 14 - 7) | 0;
        x += offset;
        // Desplazamiento RGB: eco magenta + trazo cian
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255, 46, 136, 0.85)';
        ctx.fillText(cell.char, x + 3, y);
        ctx.fillStyle = 'rgba(0, 240, 255, 0.95)';
        ctx.fillText(cell.char, x, y);
        continue;
      }

      if (cell.kind === 'branch') {
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(77, 96, 112, 0.85)';
        ctx.fillText(cell.char, x, y);
        continue;
      }

      if (cell.kind === 'beak') {
        ctx.shadowColor = 'rgba(245, 233, 66, 0.8)';
        ctx.shadowBlur = 8;
        ctx.fillStyle = '#f5e942';
        ctx.fillText(cell.char, x, y);
        ctx.shadowBlur = 0;
        continue;
      }

      // Cuerpo: cian con respiración sutil de brillo
      const breathe = 0.62 + 0.28 * Math.sin(elapsed / 900 + cell.row * 0.35 + cell.col * 0.12);
      ctx.shadowColor = 'rgba(0, 240, 255, 0.55)';
      ctx.shadowBlur = 6;
      ctx.fillStyle = `rgba(0, 240, 255, ${breathe.toFixed(2)})`;
      ctx.fillText(cell.char, x, y);
      ctx.shadowBlur = 0;
    }
  }

  ngOnDestroy(): void {
    if (typeof cancelAnimationFrame !== 'undefined' && this.rafId) {
      cancelAnimationFrame(this.rafId);
    }
    this.resizeObserver?.disconnect();
  }
}
