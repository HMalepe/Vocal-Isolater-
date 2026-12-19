/** Coalesces redraw requests into animation frames; keeps running while `isActive()` is true. */
export class FrameBus {
  private fns = new Set<() => void>();
  private raf = 0;
  constructor(
    private isActive: () => boolean,
    /** runs once per frame before any subscriber (compute shared state here) */
    private beforeFrame: () => void = () => {},
  ) {}

  subscribe(fn: () => void): () => void {
    this.fns.add(fn);
    this.invalidate();
    return () => this.fns.delete(fn);
  }

  invalidate(): void {
    if (this.raf || typeof requestAnimationFrame === "undefined") return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.beforeFrame();
      this.fns.forEach((fn) => fn());
      if (this.isActive()) this.invalidate();
    });
  }

  dispose(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.fns.clear();
  }
}
