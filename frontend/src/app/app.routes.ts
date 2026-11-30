import { Routes } from '@angular/router';
import { Login } from './components/auth/login/login';
import { Signup } from './components/auth/signup/signup';
import { Home } from  './components/home/home'
import { DashboardLayout } from './layouts/dashboard-layouts/dashboard-layout';





export const routes: Routes = [

  { path: 'login', 
    component: Login },

  { path: 'signup', 
   component: Signup },

  { path: 'home',
   component: Home },

  {
    path: 'clientadmin',
    component: DashboardLayout,

    children: [
      {
        path: '',
        component: Home
      },
    ]
  },


  { path: '', redirectTo: 'login', pathMatch: 'full' },
  
  { path: '**', redirectTo: 'login' }, // unknown URLs, keep this LAST


    

    ]







  // {
  //   path: '',
  //   component: DashboardLayout,

  //   children: [

  //     {
  //       path: '',
  //       loadComponent: () =>
  //         import('./components/dashboard/dashboard')
  //           .then(m => m.DashboardComponent)
  //     },

  //     {
  //       path: 'gateway',
  //       loadComponent: () =>
  //         import('./components/gateway/gateway')
  //           .then(m => m.GatewayComponent)
  //     },

  //     {
  //       path: 'findings',
  //       loadComponent: () =>
  //         import('./components/findings/findings')
  //           .then(m => m.FindingsComponent)
  //     }

  //   ]
  // }







      // {
      //   path: 'gateway',
      //   loadComponent: () =>
      //     import('./components/gateway/gateway')
      //       .then(m => m.GatewayComponent)
      // },

      // {
      //   path: 'findings',
      //   loadComponent: () =>
      //     import('./components/findings/findings')
      //       .then(m => m.FindingsComponent)
      // }








//   {
//     path: 'login',
//     loadComponent: () =>
//       import('./components/login/login.component')
//         .then(m => m.LoginComponent)
//   },

//   {
//     path: 'superadmin',
//     canActivate: [authGuard, roleGuard],
//     data: { roles: [1] },
//     loadComponent: () =>
//       import('./components/superadmin-dashboard/superadmin-dashboard.component')
//         .then(m => m.SuperadminDashboardComponent)
//   },

//   {
//     path: 'admin',
//     canActivate: [authGuard, roleGuard],
//     data: { roles: [2] },
//     loadComponent: () =>
//       import('./components/admin-dashboard/admin-dashboard.component')
//         .then(m => m.AdminDashboardComponent)
//   },

//   {
//     path: 'dashboard',
//     canActivate: [authGuard, roleGuard],
//     data: { roles: [3] },
//     loadComponent: () =>
//       import('./components/user-dashboard/user-dashboard.component')
//         .then(m => m.UserDashboardComponent)
//   }





// //   { path: 'forgot-password', component: ForgotPasswordComponent },
// // { path: 'reset-password', component: ResetPasswordComponent },
// // { path: 'home', component: HomeComponent, canActivate: [authGuard] },


// ];
