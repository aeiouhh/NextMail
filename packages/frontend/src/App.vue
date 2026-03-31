<template>
  <div class="app-shell">
    <header class="app-header">
      <router-link to="/">CF Email</router-link>
      <nav>
        <router-link to="/admin/domains">Domains</router-link>
        <button class="btn-small" @click="logout">Logout</button>
      </nav>
    </header>
    <main class="app-main">
      <router-view />
    </main>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import { api } from './api/client'

const router = useRouter()

async function logout() {
  await api.adminLogout()
  router.push('/admin/login')
}
</script>
