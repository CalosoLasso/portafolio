import { Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';

/**
 * Revela el elemento con una animación de entrada cuando aparece en el viewport.
 * Aplica la clase `is-visible` mediante IntersectionObserver.
 * Solo se ejecuta en navegador (afterNextRender), compatible con SSR.
 */
@Directive({
  selector: '[appReveal]',
  standalone: true,
  host: { class: 'reveal' },
})
export class Reveal {
  private readonly el = inject(ElementRef<HTMLElement>);

  /** Retraso de la animación en milisegundos. */
  readonly appReveal = input(0, {
    transform: (value: number | string) => (value === '' ? 0 : Number(value)),
  });

  constructor() {
    afterNextRender(() => {
      const node = this.el.nativeElement as HTMLElement;
      node.style.transitionDelay = `${this.appReveal()}ms`;

      if (typeof IntersectionObserver === 'undefined') {
        node.classList.add('is-visible');
        return;
      }

      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              node.classList.add('is-visible');
              observer.unobserve(node);
            }
          }
        },
        { threshold: 0.15 }
      );
      observer.observe(node);
    });
  }
}
