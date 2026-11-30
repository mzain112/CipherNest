import { Component, signal } from '@angular/core';

@Component({
  selector: 'app-navbar',
  standalone: true,
  templateUrl: './navbar.html',
  styleUrl: './navbar.less'
})
export class Navbar {

  crumbs = signal<string[]>([]);

  env = {
    envs: ['Development', 'Staging', 'Production'],
    current: signal('Development')
  };

}