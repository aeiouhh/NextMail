<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../../api/client'

const router = useRouter()
const secret = ref('')
const errorMsg = ref('')
const loading = ref(false)

async function submit() {
  errorMsg.value = ''
  loading.value = true
  const result = await api.adminLogin(secret.value)
  loading.value = false
  if (!result.success) {
    errorMsg.value = result.error || 'Login failed'
    return
  }
  router.push('/mailbox')
}
</script>

<template>
  <section class="card">
    <h1>Admin Login</h1>
    <input v-model="secret" type="password" placeholder="Admin secret" />
    <button @click="submit" :disabled="loading">{{ loading ? 'Logging in...' : 'Login' }}</button>
    <p v-if="errorMsg" class="error">{{ errorMsg }}</p>
  </section>
</template>
