import {
  Component,
  ElementRef,
  afterNextRender,
  inject,
  viewChild,
  OnDestroy,
} from '@angular/core';

interface CodeLine {
  text: string;
  x: number;
  y: number;
  speed: number;
  hue: 'cyan' | 'magenta';
}

/**
 * Fondo animado: lluvia de líneas de código sencillas.
 * Snippets cortos (console.log("hola"), const x = 10; ...) que caen
 * de arriba a abajo, con un destello brillante en la línea de la cabeza.
 * Renderizado solo en navegador mediante afterNextRender (compatible con SSR).
 */
@Component({
  selector: 'app-code-rain',
  standalone: true,
  template: `<canvas #canvas class="code-rain" aria-hidden="true"></canvas>`,
  styleUrl: './code-rain.css',
})
export class CodeRain implements OnDestroy {
  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly host = inject(ElementRef);

  private ctx!: CanvasRenderingContext2D;
  private rafId = 0;
  private lines: CodeLine[] = [];
  private width = 0;
  private height = 0;
  private fontSize = 15;
  private lineGap = 28;
  private dpr = 1;
  private resizeObserver?: ResizeObserver;

  // Líneas de código sencillas que caen
  private readonly snippets = [
    'console.log("hola")',
    'const x = 10;',
    'let nombre = "Carlos";',
    'function saludar() {}',
    'return true;',
    'if (ok) run();',
    'import { App } from "app";',
    'const suma = (a, b) => a + b;',
    'for (let i = 0; i < n; i++)',
    'array.map(x => x * 2)',
    'await fetch(url);',
    'export default App;',
    '<div class="card"></div>',
    'npm run build',
    'git commit -m "fix"',
    'while (true) loop();',
    'const data = [];',
    'element.addEventListener("click");',
    'throw new Error("oops");',
    '} else { break; }',
    'public name: string;',
    '@Component({})',
    'this.value = 0;',
    'JSON.parse(res);',
    'try { risky(); } catch (e) {}',
  ];

  constructor() {
    afterNextRender(() => {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const canvas = this.canvasRef().nativeElement;
      const ctx = canvas.getContext('2d', { alpha: true });
      if (!ctx) return;
      this.ctx = ctx;

      this.setup();
      this.resizeObserver = new ResizeObserver(() => this.setup());
      this.resizeObserver.observe(document.documentElement);

      if (reduce) {
        this.drawStatic();
      } else {
        this.loop();
      }
    });
  }

  private randomSnippet(): string {
    return this.snippets[(Math.random() * this.snippets.length) | 0];
  }

  private setup(): void {
    const canvas = this.canvasRef().nativeElement;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;

    canvas.width = this.width * this.dpr;
    canvas.height = this.height * this.dpr;
    canvas.style.width = this.width + 'px';
    canvas.style.height = this.height + 'px';
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this.fontSize = this.width < 640 ? 12 : 15;
    this.lineGap = this.fontSize * 1.9;
    this.ctx.font = `${this.fontSize}px 'JetBrains Mono', monospace`;
    this.ctx.textBaseline = 'top';

    // Una columna de líneas por cada franja vertical de ancho variable
    const columnWidth = this.width < 640 ? 150 : 230;
    const count = Math.max(6, Math.floor(this.width / columnWidth));
    this.lines = Array.from({ length: count }, (_, i) => ({
      text: this.randomSnippet(),
      x: (i + 0.5) * (this.width / count) - 60,
      y: Math.random() * -this.height,
      speed: 0.5 + Math.random() * 1.1,
      hue: Math.random() < 0.75 ? ('cyan' as const) : ('magenta' as const),
    }));
  }

  private resetLine(line: CodeLine): void {
    line.text = this.randomSnippet();
    line.y = -this.lineGap - Math.random() * this.height * 0.4;
    line.x = Math.random() * (this.width - 120);
    line.speed = 0.5 + Math.random() * 1.1;
    line.hue = Math.random() < 0.75 ? 'cyan' : 'magenta';
  }

  private loop = (): void => {
    const { ctx, width, height } = this;

    // Estela: rectángulo semitransparente para difuminar lo anterior
    ctx.fillStyle = 'rgba(3, 3, 9, 0.12)';
    ctx.fillRect(0, 0, width, height);

    for (const line of this.lines) {
      const cyan = line.hue === 'cyan';

      // Línea brillante (la "cabeza")
      ctx.fillStyle = cyan ? '#bffcff' : '#ffc2de';
      ctx.shadowColor = cyan ? 'rgba(0, 240, 255, 0.9)' : 'rgba(255, 46, 136, 0.9)';
      ctx.shadowBlur = 10;
      ctx.fillText(line.text, line.x, line.y);

      // Eco tenue neón justo encima, como estela
      ctx.shadowBlur = 0;
      ctx.fillStyle = cyan ? 'rgba(0, 240, 255, 0.35)' : 'rgba(255, 46, 136, 0.35)';
      ctx.fillText(line.text, line.x, line.y - this.lineGap);

      line.y += line.speed;
      if (line.y > height + this.lineGap) {
        this.resetLine(line);
      }
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private drawStatic(): void {
    const { ctx } = this;
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(0, 240, 255, 0.3)';
    for (const line of this.lines) {
      ctx.fillText(line.text, line.x, Math.random() * this.height);
    }
  }

  ngOnDestroy(): void {
    if (typeof cancelAnimationFrame !== 'undefined' && this.rafId) {
      cancelAnimationFrame(this.rafId);
    }
    this.resizeObserver?.disconnect();
  }
}
