import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '@/views/HomeView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: HomeView,
    },
    {
      path: '/control',
      name: 'control',
      component: async () => import('@/views/ControlView.vue'),
    },
    {
      path: '/add',
      name: 'add-task',
      component: async () => import('@/views/AddTaskView.vue'),
    },
    {
      path: '/user/:userId',
      name: 'user-profile',
      component: async () => import('@/views/UserProfileView.vue'),
    },
  ],
})

export default router
