<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { api } from '../../api/client'

const domains = ref<any[]>([])
const newDomain = ref('')
const newRemark = ref('')
const errorMsg = ref('')
const loading = ref(false)

async function loadDomains() {
  const result = await api.listDomains()
  if (result.success) domains.value = result.data || []
}

onMounted(loadDomains)

async function createDomain() {
  errorMsg.value = ''
  if (!newDomain.value) return
  loading.value = true
  const result = await api.createDomain(newDomain.value, newRemark.value || undefined)
  loading.value = false
  if (!result.success) {
    errorMsg.value = result.error || 'Failed to create domain'
    return
  }
  newDomain.value = ''
  newRemark.value = ''
  await loadDomains()
}

async function toggleStatus(id: string, currentStatus: string) {
  const newStatus = currentStatus === 'enabled' ? 'disabled' : 'enabled'
  const result = await api.updateDomain(id, newStatus)
  if (result.success) await loadDomains()
}

async function removeDomain(id: string) {
  if (!confirm('Delete this domain?')) return
  const result = await api.deleteDomain(id)
  if (result.success) await loadDomains()
}

async function logout() {
  await api.adminLogout()
}
</script>

<template>
  <section class="card">
    <div class="flex-between">
      <h1>Domains</h1>
      <button class="btn-small" @click="logout">Logout</button>
    </div>

    <div class="create-form">
      <input v-model="newDomain" placeholder="example.com" />
      <input v-model="newRemark" placeholder="Remark (optional)" />
      <button @click="createDomain" :disabled="loading">Add Domain</button>
      <p v-if="errorMsg" class="error">{{ errorMsg }}</p>
    </div>

    <table v-if="domains.length">
      <thead>
        <tr>
          <th>Domain</th>
          <th>Status</th>
          <th>Remark</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="d in domains" :key="d.id">
          <td>{{ d.domain }}</td>
          <td>{{ d.status }}</td>
          <td>{{ d.remark || '-' }}</td>
          <td>
            <button class="btn-small" @click="toggleStatus(d.id, d.status)">
              {{ d.status === 'enabled' ? 'Disable' : 'Enable' }}
            </button>
            <button class="btn-small btn-danger" @click="removeDomain(d.id)">Delete</button>
          </td>
        </tr>
      </tbody>
    </table>
    <p v-else class="muted">No domains yet</p>
  </section>
</template>
