/** A media query that never matches or changes. next-themes still calls the old addListener pair. */
export class InertMediaQuery {
  readonly matches = false;
  readonly onchange = null;
  readonly media: string;
  constructor(query: string) {
    this.media = query;
  }
  addEventListener(): void {}
  removeEventListener(): void {}
  addListener(): void {}
  removeListener(): void {}
  dispatchEvent(): boolean {
    return false;
  }
}
