import { createApp } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import App from './App.vue';
import { getToken } from './api';
import AdminLoginView from './views/AdminLoginView.vue';
import AdminView from './views/AdminView.vue';
import LandingView from './views/LandingView.vue';
import './style.css';

// Lock the viewport-height unit (--vh) used by the hero. Mobile
// browsers hide their chrome on scroll, which grows dvh/innerHeight
// mid-scroll and made the hero image shift and resize. So measure
// once on load, and again only when the width changes (rotation /
// window resize) — a height-only resize is browser chrome, ignore
// it. Desktop (fine pointer, no collapsing chrome) tracks resizes.
let lockedWidth = window.innerWidth;
const setViewportUnit = () => {
  document.documentElement.style.setProperty(
    '--vh',
    `${window.innerHeight * 0.01}px`,
  );
};
setViewportUnit();
window.addEventListener('resize', () => {
  const widthChanged = window.innerWidth !== lockedWidth;
  if (widthChanged || window.matchMedia('(pointer: fine)').matches) {
    lockedWidth = window.innerWidth;
    setViewportUnit();
  }
});
window.addEventListener('orientationchange', () => {
  // Dimensions settle after the event; the width-change resize
  // above also fires, this is just belt and braces.
  window.setTimeout(() => {
    lockedWidth = window.innerWidth;
    setViewportUnit();
  }, 100);
});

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
