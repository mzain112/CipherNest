import { Injectable, signal } from '@angular/core';

export type Env = 'Dev' | 'Staging' | 'Prod';

/** Selected environment. All pages read from this so data is scoped per environment. */
@Injectable({ providedIn: 'root' })

export class EnvService {

  readonly envs: Env[] = ['Dev', 'Staging', 'Prod'];
  readonly current = signal<Env>('Prod');
}
