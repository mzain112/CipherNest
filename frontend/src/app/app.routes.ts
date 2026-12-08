import { Routes } from '@angular/router';
import { Login } from './components/auth/login/login';
import { GatewayLayout, NavItem } from './components/gateway-layout/gateway-layout';
import { authGuard, guestGuard } from './guards/auth-guard';

const SUPER_ADMIN_NAV: NavItem[] = [
  { label: 'Organizations', icon: 'users', path: 'organizations' },
  { label: 'Activity', icon: 'inventory', path: 'activity' },
];

const CLIENT_ADMIN_NAV: NavItem[] = [
  { label: 'Overview', icon: 'overview', path: 'overview' },
  { label: 'Services', icon: 'server', path: 'services' },
  { label: 'Endpoints', icon: 'route', path: 'endpoints' },
  { label: 'Security policies', icon: 'shield', path: 'policies' },
  { label: 'Consumers and keys', icon: 'key', path: 'consumers' },
  { label: 'Activity', icon: 'inventory', path: 'activity' },
  { label: 'Team and access', icon: 'users' },
  { label: 'Settings', icon: 'sliders', path: 'settings' },
];

export const routes: Routes = [
  { path: 'login', component: Login, canActivate: [guestGuard] },
  {
    path: 'set-password',
    loadComponent: () => import('./components/auth/set-password/set-password').then((m) => m.SetPassword),
  },
  {
    path: 'superadmin',
    component: GatewayLayout,
    canActivate: [authGuard],
    data: { roles: ['SUPER_ADMIN'], section: 'Super admin', nav: SUPER_ADMIN_NAV },
    children: [
      { path: 'organizations', loadComponent: () => import('./components/superadmin/superadmin').then((m) => m.Superadmin) },
      {
        path: 'activity',
        data: { allCompanies: true },
        loadComponent: () => import('./components/activity/activity').then((m) => m.Activity),
      },
      { path: '**', redirectTo: 'organizations' },
    ],
  },
  {
    path: 'clientadmin',
    component: GatewayLayout,
    canActivate: [authGuard],
    data: { roles: ['TENANT_ADMIN', 'TENANT_VIEWER'], nav: CLIENT_ADMIN_NAV },
    children: [
      { path: 'overview', loadComponent: () => import('./components/overview/overview').then((m) => m.Overview) },
      { path: 'services', loadComponent: () => import('./components/services/services').then((m) => m.Services) },
      { path: 'endpoints', loadComponent: () => import('./components/endpoints/endpoints').then((m) => m.Endpoints) },
      { path: 'policies', loadComponent: () => import('./components/policies/policies').then((m) => m.Policies) },
      { path: 'consumers', loadComponent: () => import('./components/consumers/consumers').then((m) => m.Consumers) },
      { path: 'activity', loadComponent: () => import('./components/activity/activity').then((m) => m.Activity) },
      { path: 'settings', loadComponent: () => import('./components/settings/settings').then((m) => m.Settings) },
      { path: '**', redirectTo: 'overview' },
    ],
  },
  { path: '**', redirectTo: 'login' },
];
