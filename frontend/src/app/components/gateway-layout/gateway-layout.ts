import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../services/auth';
import { IconComponent } from '../shared/icon.component';

export interface NavItem {
  label: string;
  icon: string;
  /** Leave out for a page that isn't built yet; it shows as "Soon". */
  path?: string;
}

/** Dashboard frame for both roles. The menu comes from the route's `data.nav`. */
@Component({
  selector: 'app-gateway-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent],
  styleUrl: './gateway-layout.less',
  templateUrl: './gateway-layout.html',
})
export class GatewayLayout {
  protected auth = inject(AuthService);
  private data = inject(ActivatedRoute).snapshot.data;
  protected nav: NavItem[] = this.data['nav'] ?? [];
  protected section: string = this.data['section'] ?? '';

  protected signOut() {
    this.auth.logout().subscribe();
  }
}
