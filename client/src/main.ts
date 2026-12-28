import { createApp } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import App from './App.vue';
import { getToken } from './api';
import AdminLoginView from './views/AdminLoginView.vue';
import AdminView from './views/AdminView.vue';
import LandingView from './views/LandingView.vue';
import './style.css';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: LandingView },
    { path: '/admin/login', component: AdminLoginView },
    {
      path: '/admin',
      component: AdminView,
      beforeEnter: () => (getToken() ? true : '/admin/login'),
    },
  ],
});

createApp(App).use(router).mount('#app');
