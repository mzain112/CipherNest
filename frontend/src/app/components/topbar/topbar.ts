import { Component, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map, startWith } from 'rxjs';
import { EnvService } from '../../services/env';



const LABELS: Record<string, string> = {
  findings: 'Findings',
  gateway: 'API Gateway',
  overview: 'Overview',
  services: 'Services',
  routes: 'Routes',
  policies: 'Policies',
  consumers: 'Consumers and Keys',
  'ip-rules': 'IP Rules',
  team: 'Team and Access',
  settings: 'Gateway Settings',
};




@Component({
  selector: 'app-topbar',
  standalone: true,
  templateUrl: './topbar.html',
  styleUrl: './topbar.less',
})

export class Topbar{

  env = inject(EnvService);

  private router = inject(Router);

  crumbs = toSignal(
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      startWith(null),
      map(() =>
        this.router.url
          .split('?')[0]
          .split('/')
          .filter(Boolean)
          .map(segment => LABELS[segment] ?? segment)
      ),
    ),
    { initialValue: [] as string[] },
  );

}