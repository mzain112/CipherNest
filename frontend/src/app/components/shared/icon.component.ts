import { Component, Input } from '@angular/core';

const ICONS: Record<string, string> = {
  overview: 'M2 2h5v5H2z M9 2h5v5H9z M2 9h5v5H2z M9 9h5v5H9z',
  gateway: 'M5 3h6v10H5z M1.5 8H5 M11 8h3.5 M13 6.5L14.5 8 13 9.5',
  inventory: 'M5 4h9 M5 8h9 M5 12h9 M2 4h.01 M2 8h.01 M2 12h.01',
  risk: 'M8 2L14.5 13.5H1.5z M8 6.5v3 M8 11.5h.01',
  findings: 'M7 2.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9z M10.5 10.5L14 14',
  lock: 'M3 7h10v7H3z M5 7V5a3 3 0 0 1 6 0v2',
  shield: 'M8 1.5L13.5 3.5V8c0 3-2.3 5-5.5 6.5C4.8 13 2.5 11 2.5 8V3.5z',
  check: 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2z M5.5 8l2 2 3-3.5',
  sliders: 'M2 4h12 M2 12h12 M5 2v4 M11 10v4',
  branch: 'M4 2.5v7 M12 6c0 3.5-8 1.5-8 4 M4 10.2a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 1 0 0-3.6z M12 2.2a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 1 0 0-3.6z',
  chart: 'M3 13V8 M8 13V3 M13 13V6',
  bell: 'M3.5 11.5h9c-1-1-1.5-2-1.5-4a3 3 0 0 0-6 0c0 2-.5 3-1.5 4z M6.5 13.5h3',
  link: 'M6.5 9.5a3 3 0 0 0 4 0l2-2a3 3 0 0 0-4-4l-1 1 M9.5 6.5a3 3 0 0 0-4 0l-2 2a3 3 0 0 0 4 4l1-1',
  server: 'M2 3h12v4H2z M2 9h12v4H2z M4.5 5h.01 M4.5 11h.01',
  route: 'M2 8h11 M9 4l4 4-4 4',
  doc: 'M4 2h6l3 3v9H4z M10 2v3h3 M6 8h5 M6 11h5',
  key: 'M5.5 6a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5z M8 8.5h6 M12 8.5v2.5 M10 8.5v1.5',
  users: 'M6 3a2.3 2.3 0 1 0 0 4.6A2.3 2.3 0 0 0 6 3z M1.5 14c0-3 2-4.5 4.5-4.5s4.5 1.5 4.5 4.5 M11 3.5a2 2 0 0 1 0 3.8 M12.5 9.8c1.3.6 2 1.8 2 4.2',
};

@Component({
  selector: 'app-icon',
  standalone: true,
  template: `
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"
         stroke-linecap="round" stroke-linejoin="round" [class]="size" aria-hidden="true">
      <path [attr.d]="path" />
    </svg>
  `,
})
export class IconComponent {
  @Input({ required: true }) name!: string;
  @Input() size = 'h-4 w-4';
  get path(): string { return ICONS[this.name] ?? ''; }
}
