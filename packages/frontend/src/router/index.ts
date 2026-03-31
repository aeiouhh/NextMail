import { createRouter, createWebHistory } from 'vue-router'
import Home from '../views/Home.vue'
import Mailbox from '../views/Mailbox.vue'
import Login from '../views/admin/Login.vue'
import Dashboard from '../views/admin/Dashboard.vue'
import Domains from '../views/admin/Domains.vue'
import { api } from '../api/client'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: Home },
    { path: '/mailbox', component: Mailbox },
    { path: '/mailbox/:email', component: Mailbox, props: true },
    { path: '/admin/login', component: Login },
    { path: '/admin/dashboard', component: Dashboard },
    { path: '/admin/domains', component: Domains }
  ]
})

router.beforeEach(async (to) => {
  if (to.path === '/admin/login') return true
  const valid = await api.checkSession()
  if (!valid) return '/admin/login'
})

export default router
