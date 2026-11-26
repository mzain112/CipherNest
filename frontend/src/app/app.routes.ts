import { Routes } from '@angular/router';
import { Login } from './components/auth/login/login';
import { Signup } from './components/auth/signup/signup';
import { Home } from  './components/home/home'





export const routes: Routes = [

  { path: 'login', component: Login },
  { path: 'signup', component: Signup },
  { path: 'home', component: Home },
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  { path: '**', redirectTo: 'login' }, // unknown URLs, keep this LAST



//   { path: 'forgot-password', component: ForgotPasswordComponent },
// { path: 'reset-password', component: ResetPasswordComponent },
// { path: 'home', component: HomeComponent, canActivate: [authGuard] },


];
