import { Component, input, output, signal } from '@angular/core';

/** Shows a value that can be seen only once (invite link, API key) with a copy button. */
@Component({
  selector: 'app-secret-box',
  host: { class: 'block' },
  template: `
    <section class="card border-amber-300 bg-amber-50" role="status">
      <h2 class="card-title">{{ heading() }}</h2>
      <p class="mt-1 text-sm text-amber-900">{{ note() }}</p>
      <div class="mt-3 flex flex-wrap items-center gap-2">
        <code class="min-w-0 flex-1 rounded-lg border border-line bg-white px-3 py-2 text-xs break-all">{{ value() }}</code>
        <button type="button" class="btn" (click)="copy()">{{ copied() ? 'Copied' : 'Copy' }}</button>
        <button type="button" class="btn" (click)="closed.emit()">Done</button>
      </div>
    </section>
  `,
})
export class SecretBox {
  readonly heading = input.required<string>();
  readonly note = input.required<string>();
  readonly value = input.required<string>();
  readonly closed = output<void>();
  protected copied = signal(false);

  protected async copy() {
    await navigator.clipboard.writeText(this.value());
    this.copied.set(true);
  }
}
