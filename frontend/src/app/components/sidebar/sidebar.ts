import { Component ,inject} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { IconComponent } from '../shared/icon.component';
import { FINDINGS } from '../../../data';
import { AuthService } from '../../services/auth';

interface NavItem {
  label: string;
  icon: string;
  route?: string;
  badge?: string;
}

interface NavGroup {
  title?: string;
  items: NavItem[];
}

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, IconComponent],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.less'
})
export class Sidebar{

  groups: NavGroup[] = [
    { items: [{ label: 'Overview', icon: 'overview' }] },

    {
      title: 'Gateway',
      items: [
        { label: 'API Gateway', icon: 'gateway', route: '/gateway' }
      ]
    },

    {
      title: 'Security',
      items: [
        { label: 'API Logs', icon: 'inventory', badge: '248' },
        { label: 'Risk', icon: 'risk' },
        { label: 'Findings', icon: 'findings', route: '/findings', badge: String(FINDINGS.length) },
        { label: 'Sensitive Data', icon: 'lock' },
        { label: 'Threats', icon: 'shield' }
      ]
    },

    {
      title: 'Governance',
      items: [
        { label: 'Compliance', icon: 'check' },
        { label: 'Remediation', icon: 'sliders' },
        { label: 'CI/CD', icon: 'branch' }
      ]
    },

    {
      title: 'Observe',
      items: [
        { label: 'Analytics', icon: 'chart' },
        { label: 'Alerts', icon: 'bell' },
        { label: 'Integrations', icon: 'link' }
      ]
    }
  ];




  private authService = inject(AuthService);

  signOut(): void {
    this.authService.logout().subscribe({
      next: () => {
        console.log('Logged out successfully');
      },
      error: (error) => {
        console.error('Logout failed:', error);
      }
    });
  }












}