<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api/client'

const router = useRouter()
const localPart = ref('')
const domain = ref('')
const domains = ref<Array<{ domain: string }>>([])
const errorMsg = ref('')
const successMsg = ref('')

onMounted(async () => {
  const result = await api.listPublicDomains()
  if (result.success) {
    domains.value = result.data || []
    if (!domain.value && domains.value.length) {
      domain.value = domains.value[0].domain
    }
  }
})

async function submit() {
  errorMsg.value = ''
  successMsg.value = ''
  if (!localPart.value.trim()) {
    errorMsg.value = 'Please enter a local part'
    return
  }
  if (!domain.value) {
    errorMsg.value = 'No domain available'
    return
  }
  const result = await api.createMailbox(localPart.value.trim(), domain.value)
  if (!result.success) {
    errorMsg.value = result.error || 'Create mailbox failed'
    return
  }
  const email = result.data.full_email
  successMsg.value = `Mailbox ${email} ready`
  localPart.value = ''
  setTimeout(() => router.push(`/mailbox/${encodeURIComponent(email)}`), 300)
}
</script>

<template>
  <div class="create-page">
    <div class="card create-card">
      <h1>New Mailbox</h1>
      <div class="create-row">
        <input v-model="localPart" placeholder="local part" class="create-input" @keyup.enter="submit" />
        <span class="create-at">@</span>
        <select v-model="domain" class="create-select">
          <option v-for="item in domains" :key="item.domain" :value="item.domain">{{ item.domain }}</option>
        </select>
      </div>
      <button @click="submit" :disabled="!domains.length || !localPart.trim()">Create</button>
      <p v-if="errorMsg" class="error">{{ errorMsg }}</p>
      <p v-if="successMsg" class="success">{{ successMsg }}</p>
      <p v-if="!domains.length" class="muted">No domains available. <router-link to="/admin/domains">Add a domain</router-link> first.</p>
    </div>
  </div>
</template>
