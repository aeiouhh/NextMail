<script setup lang="ts">
import { ref, onMounted, onUnmounted, nextTick, computed } from 'vue'
import { api } from '../api/client'

interface MailboxItem {
  id: string
  full_email: string
  domain: string
  tags: string
  unread_count: number
  pinned_at: number | null
}

interface Message {
  id: string
  from_address: string
  subject: string
  text_excerpt: string
  html_content: string
  received_at: number
  extract_code: string
}

const mailboxes = ref<MailboxItem[]>([])
const selectedEmail = ref('')
const selectedId = ref('')
const messages = ref<Message[]>([])
const latestCode = ref('')
const loading = ref(true)
const error = ref('')
const tagEditId = ref('')
const tagEditText = ref('')

// Mobile sidebar
const sidebarOpen = ref(false)

// Message detail modal
const selectedMessage = ref<Message | null>(null)
const showDetail = ref(false)
const showRawHtml = ref(false)

// New mailbox form
const showCreate = ref(false)
const newLocal = ref('')
const newDomain = ref('')
const createDomains = ref<Array<{ domain: string }>>([])
const createError = ref('')

let timer: ReturnType<typeof setTimeout> | undefined
// Polling schedule: 30s × 5 times, then 60s × 10 times, then stop
const pollSchedule = [
  ...Array(5).fill(30_000),   // 5 times at 30s
  ...Array(10).fill(60_000),  // 10 times at 60s
]
let pollIndex = 0
const isPollingActive = ref(true)
const nextRefreshCountdown = ref(0)
let countdownTimer: ReturnType<typeof setInterval> | undefined = undefined
const isFetching = ref(false)

async function fetchMailboxes() {
  try {
    const result = await api.listMailboxes()
    if (result.success) {
      mailboxes.value = result.data || []
      error.value = ''
    } else {
      error.value = result.error || 'Failed to load mailboxes'
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Network error'
    console.error('fetchMailboxes error:', e)
  }
}

async function fetchDomains() {
  const result = await api.listPublicDomains()
  if (result.success) {
    createDomains.value = result.data || []
    if (!newDomain.value && createDomains.value.length) {
      newDomain.value = createDomains.value[0].domain
    }
  }
}

async function fetchMessages() {
  if (!selectedEmail.value) return
  isFetching.value = true
  try {
    const [messageResult, codeResult] = await Promise.all([
      api.getMessages(selectedEmail.value),
      api.getLatestCode(selectedEmail.value)
    ])
    messages.value = messageResult.data || []
    latestCode.value = codeResult.data?.extract_code || ''
    loading.value = false
    error.value = ''
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load messages'
    console.error('fetchMessages error:', e)
  } finally {
    isFetching.value = false
  }
}

function startCountdown(seconds: number) {
  nextRefreshCountdown.value = seconds
  if (countdownTimer) clearInterval(countdownTimer)
  countdownTimer = setInterval(() => {
    nextRefreshCountdown.value--
    if (nextRefreshCountdown.value <= 0) {
      clearInterval(countdownTimer)
    }
  }, 1000)
}

function scheduleNext() {
  if (timer) clearTimeout(timer)
  if (countdownTimer) clearInterval(countdownTimer)

  // Check if we've exhausted all scheduled polls
  if (pollIndex >= pollSchedule.length) {
    isPollingActive.value = false
    nextRefreshCountdown.value = 0
    return
  }

  const interval = pollSchedule[pollIndex]
  startCountdown(Math.ceil(interval / 1000))

  timer = setTimeout(async () => {
    await Promise.all([fetchMailboxes(), fetchMessages()])
    pollIndex++
    scheduleNext()
  }, interval)
}

async function manualRefresh() {
  await Promise.all([fetchMailboxes(), fetchMessages()])
}

async function selectMailbox(mb: MailboxItem) {
  selectedEmail.value = mb.full_email
  selectedId.value = mb.id
  loading.value = true
  messages.value = []
  latestCode.value = ''
  closeDetail()

  // Reset polling when switching mailboxes
  pollIndex = 0
  isPollingActive.value = true
  if (timer) clearTimeout(timer)
  if (countdownTimer) clearInterval(countdownTimer)
  nextRefreshCountdown.value = 0

  await fetchMessages()
  scheduleNext()
}

function toggleCreate() {
  showCreate.value = !showCreate.value
  if (showCreate.value) {
    createError.value = ''
    newLocal.value = ''
    fetchDomains()
    nextTick(() => {
      const el = document.querySelector('.create-inline-input') as HTMLInputElement
      el?.focus()
    })
  }
}

async function createMailbox() {
  createError.value = ''
  if (!newLocal.value.trim()) { createError.value = 'Enter local part'; return }
  if (!newDomain.value) { createError.value = 'No domain'; return }
  const result = await api.createMailbox(newLocal.value.trim(), newDomain.value)
  if (!result.success) {
    createError.value = result.error || 'Failed'
    return
  }
  const email = result.data.full_email
  showCreate.value = false
  newLocal.value = ''
  await fetchMailboxes()
  const mb = mailboxes.value.find(m => m.full_email === email)
  if (mb) selectMailbox(mb)
}

function startEditTag(mb: MailboxItem) {
  tagEditId.value = mb.id
  tagEditText.value = mb.tags || ''
}

async function saveTag(mb: MailboxItem) {
  await api.updateMailboxTags(mb.id, tagEditText.value)
  mb.tags = tagEditText.value
  tagEditId.value = ''
}

function cancelEditTag() { tagEditId.value = '' }

async function togglePin(mb: MailboxItem, e: Event) {
  e.stopPropagation()
  await api.pinMailbox(mb.id)
  await fetchMailboxes()
}

async function deleteMailbox(mb: MailboxItem, e: Event) {
  e.stopPropagation()
  if (!confirm(`Delete mailbox ${mb.full_email}? This will also delete all messages.`)) return

  try {
    await api.deleteMailbox(mb.id)
    // If deleted mailbox was selected, clear selection
    if (selectedId.value === mb.id) {
      selectedEmail.value = ''
      selectedId.value = ''
      messages.value = []
      latestCode.value = ''
    }
    await fetchMailboxes()
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to delete mailbox'
  }
}

function removeTag(mb: MailboxItem, tag: string) {
  const tags = mb.tags.split(',').map((t: string) => t.trim()).filter((t: string) => t && t !== tag)
  const newTags = tags.join(', ')
  api.updateMailboxTags(mb.id, newTags)
  mb.tags = newTags
}

function openDetail(msg: Message) {
  selectedMessage.value = msg
  showDetail.value = true
}

function closeDetail() {
  showDetail.value = false
  selectedMessage.value = null
}

const detailHtmlSrcdoc = computed(() => {
  if (!selectedMessage.value?.html_content) return ''
  // Wrap in minimal HTML structure for iframe display, but keep content untouched
  const html = selectedMessage.value.html_content
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>${html}</body></html>`
})

function formatTime(ts: number) {
  const d = new Date(ts)
  const now = new Date()
  const isToday = d.toDateString() === now.toDateString()
  if (isToday) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function formatFullTime(ts: number) {
  return new Date(ts).toLocaleString()
}

onMounted(async () => {
  await fetchMailboxes()
  if (mailboxes.value.length) {
    selectMailbox(mailboxes.value[0])
  } else {
    loading.value = false
  }
})

onUnmounted(() => {
  if (timer) clearTimeout(timer)
  if (countdownTimer) clearInterval(countdownTimer)
})
</script>

<template>
  <div class="chat-layout">
    <!-- Mobile sidebar overlay -->
    <div v-if="sidebarOpen" class="sidebar-overlay" @click="sidebarOpen = false"></div>

    <!-- Sidebar -->
    <aside class="chat-sidebar" :class="{ 'sidebar-open': sidebarOpen }">
      <div class="sidebar-top">
        <button class="sidebar-new-btn" @click="toggleCreate">
          {{ showCreate ? 'Cancel' : '+ New Mailbox' }}
        </button>
      </div>

      <!-- Inline create form -->
      <div v-if="showCreate" class="sidebar-create">
        <input
          v-model="newLocal"
          placeholder="local part"
          class="create-inline-input"
          @keyup.enter="createMailbox"
        />
        <div class="create-domain-row">
          <span class="create-at">@</span>
          <select v-model="newDomain" class="create-inline-select">
            <option v-for="d in createDomains" :key="d.domain" :value="d.domain">{{ d.domain }}</option>
          </select>
        </div>
        <button class="create-inline-btn" @click="createMailbox" :disabled="!newLocal.trim() || !newDomain">Create</button>
        <p v-if="createError" class="error create-error">{{ createError }}</p>
        <p v-if="!createDomains.length" class="muted create-error">No domains. <router-link to="/admin/domains">Add one</router-link></p>
      </div>

      <ul class="sidebar-list">
        <li
          v-for="mb in mailboxes"
          :key="mb.id"
          class="sidebar-item"
          :class="{ active: selectedId === mb.id }"
          @click="selectMailbox(mb)"
        >
          <div class="sidebar-item-row">
            <button class="pin-btn" :class="{ pinned: mb.pinned_at }" @click.stop="togglePin(mb, $event)" :title="mb.pinned_at ? 'Unpin' : 'Pin'">
              📌
            </button>
            <span class="sidebar-email">{{ mb.full_email }}</span>
            <span v-if="mb.unread_count" class="badge">{{ mb.unread_count }}</span>
            <button class="delete-btn" @click.stop="deleteMailbox(mb, $event)" title="Delete mailbox">×</button>
          </div>
          <div class="tag-row" @click.stop>
            <template v-if="tagEditId === mb.id">
              <input
                v-model="tagEditText"
                class="tag-edit-input"
                placeholder="tag1, tag2"
                @keyup.enter="saveTag(mb)"
                @keyup.escape="cancelEditTag"
                @blur="saveTag(mb)"
                autofocus
              />
            </template>
            <template v-else>
              <span
                v-for="tag in (mb.tags || '').split(',').map(t => t.trim()).filter(Boolean)"
                :key="tag"
                class="tag-pill"
                @click.stop="removeTag(mb, tag)"
                :title="'Click to remove'"
              >{{ tag }} &times;</span>
              <button class="tag-add-btn" @click="startEditTag(mb)">+</button>
            </template>
          </div>
        </li>
      </ul>
    </aside>

    <!-- Main content -->
    <main class="chat-main">
      <div v-if="!selectedEmail" class="chat-empty">
        <h2>CF Email</h2>
        <p>Select a mailbox or create a new one</p>
      </div>
      <template v-else>
        <div class="chat-header">
          <div class="chat-header-left">
            <button class="mobile-menu-btn" @click="sidebarOpen = !sidebarOpen">☰</button>
            <span class="chat-header-email">{{ selectedEmail }}</span>
            <span v-if="isFetching" class="polling-status syncing">同步中...</span>
            <span v-else-if="isPollingActive" class="polling-status waiting">
              等待同步 {{ nextRefreshCountdown }}s
            </span>
            <span v-else class="polling-status stopped">同步停止</span>
          </div>
          <span v-if="latestCode" class="chat-header-code">{{ latestCode }}</span>
        </div>
        <!-- Error display -->
        <div v-if="error" class="error-banner">
          {{ error }}
          <button class="error-dismiss" @click="error = ''">×</button>
        </div>
        <div class="chat-messages">
          <p v-if="loading" class="chat-loading">Loading...</p>
          <template v-else-if="messages.length">
            <div v-for="msg in messages" :key="msg.id" class="chat-bubble-wrap" @click="openDetail(msg)">
              <div class="chat-bubble">
                <div class="bubble-header">
                  <div class="bubble-row">
                    <span class="bubble-label">From:</span>
                    <span class="bubble-value bubble-from">{{ msg.from_address }}</span>
                  </div>
                  <span class="bubble-time">{{ formatTime(msg.received_at) }}</span>
                </div>
                <div class="bubble-row" v-if="msg.subject">
                  <span class="bubble-label">Subject:</span>
                  <span class="bubble-value bubble-subject-text">{{ msg.subject }}</span>
                </div>
                <div class="bubble-row">
                  <span class="bubble-label">To:</span>
                  <span class="bubble-value bubble-to">{{ selectedEmail }}</span>
                </div>
                <div class="bubble-body">{{ msg.text_excerpt }}</div>
                <div v-if="msg.extract_code" class="bubble-code">{{ msg.extract_code }}</div>
                <div class="bubble-click-hint">Click to view full email →</div>
              </div>
            </div>
          </template>
          <p v-else class="chat-empty-messages">Waiting for emails...</p>
        </div>
      </template>
    </main>

    <!-- Detail Modal -->
    <Teleport to="body">
      <div v-if="showDetail && selectedMessage" class="modal-overlay" @click.self="closeDetail">
        <div class="modal-content">
          <div class="modal-header">
            <h3>Email Details</h3>
            <div class="modal-header-actions">
              <button v-if="selectedMessage.html_content" class="view-raw-btn" @click="showRawHtml = !showRawHtml">
                {{ showRawHtml ? 'Hide Raw' : 'View Raw HTML' }}
              </button>
              <button class="modal-close" @click="closeDetail">&times;</button>
            </div>
          </div>
          <div class="modal-meta">
            <div class="meta-row">
              <span class="meta-label">From:</span>
              <span class="meta-value">{{ selectedMessage.from_address }}</span>
            </div>
            <div class="meta-row">
              <span class="meta-label">To:</span>
              <span class="meta-value">{{ selectedEmail }}</span>
            </div>
            <div class="meta-row" v-if="selectedMessage.subject">
              <span class="meta-label">Subject:</span>
              <span class="meta-value">{{ selectedMessage.subject }}</span>
            </div>
            <div class="meta-row">
              <span class="meta-label">Time:</span>
              <span class="meta-value">{{ formatFullTime(selectedMessage.received_at) }}</span>
            </div>
            <div class="meta-row" v-if="selectedMessage.extract_code">
              <span class="meta-label">Code:</span>
              <span class="meta-value code-highlight">{{ selectedMessage.extract_code }}</span>
            </div>
          </div>
          <div class="modal-body">
            <template v-if="showRawHtml && selectedMessage.html_content">
              <pre class="raw-html-content">{{ selectedMessage.html_content }}</pre>
            </template>
            <template v-else-if="selectedMessage.html_content">
              <iframe
                class="html-iframe"
                :srcdoc="detailHtmlSrcdoc"
                sandbox="allow-same-origin allow-popups allow-forms allow-scripts"
              ></iframe>
            </template>
            <template v-else>
              <pre class="text-content">{{ selectedMessage.text_excerpt }}</pre>
            </template>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
/* Modal styles */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 20px;
}
.modal-content {
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: 12px;
  width: 100%;
  max-width: 800px;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.modal-header h3 { margin: 0; font-size: 16px; }
.modal-header-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}
.view-raw-btn {
  padding: 4px 10px !important;
  font-size: 12px !important;
  background: var(--panel) !important;
  border: 1px solid var(--border) !important;
  border-radius: 6px !important;
  color: var(--text) !important;
}
.view-raw-btn:hover { background: var(--bubble-hover) !important; }
.modal-close {
  background: none;
  border: none;
  color: var(--muted);
  font-size: 24px;
  cursor: pointer;
  padding: 0;
  line-height: 1;
  width: auto;
}
.modal-close:hover { color: var(--text); }
.modal-meta {
  padding: 16px 20px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.meta-row {
  display: flex;
  gap: 12px;
  margin-bottom: 8px;
}
.meta-row:last-child { margin-bottom: 0; }
.meta-label {
  color: var(--muted);
  font-size: 13px;
  width: 70px;
  flex-shrink: 0;
}
.meta-value {
  font-size: 13px;
  word-break: break-all;
}
.code-highlight {
  background: rgba(16, 163, 127, 0.15);
  color: var(--primary);
  padding: 2px 8px;
  border-radius: 4px;
  font-weight: 600;
  letter-spacing: 1px;
}
.modal-body {
  flex: 1;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.html-iframe {
  width: 100%;
  height: 100%;
  min-height: 400px;
  border: none;
  background: #212121;
}
.text-content {
  padding: 20px;
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 13px;
  line-height: 1.6;
  overflow-y: auto;
  flex: 1;
  color: var(--text);
  font-family: monospace;
}
.raw-html-content {
  padding: 20px;
  margin: 0;
  white-space: pre;
  word-break: break-all;
  font-size: 11px;
  line-height: 1.4;
  overflow-y: auto;
  flex: 1;
  color: var(--muted);
  font-family: monospace;
  background: rgba(0, 0, 0, 0.2);
}

/* Bubble styles */
.bubble-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 8px;
}
.bubble-row {
  display: flex;
  gap: 8px;
  margin-bottom: 4px;
}
.bubble-label {
  color: var(--muted);
  font-size: 12px;
  flex-shrink: 0;
  min-width: 55px;
}
.bubble-value {
  font-size: 13px;
  word-break: break-all;
}
.bubble-from { font-weight: 500; color: var(--text); }
.bubble-to { color: var(--muted); }
.bubble-subject-text { font-weight: 500; }
.bubble-click-hint {
  margin-top: 10px;
  font-size: 12px;
  color: var(--muted);
  text-align: right;
  opacity: 0.6;
}
.chat-bubble {
  cursor: pointer;
}
.chat-bubble:hover .bubble-click-hint {
  opacity: 1;
}

/* Mobile responsive */
.sidebar-overlay {
  display: none;
}

.mobile-menu-btn {
  display: none;
}

.chat-header-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

/* Error banner */
.error-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 16px;
  background: rgba(239, 68, 68, 0.1);
  border-bottom: 1px solid rgba(239, 68, 68, 0.3);
  color: #fca5a5;
  font-size: 13px;
}
.error-dismiss {
  background: none;
  border: none;
  color: #fca5a5;
  font-size: 20px;
  cursor: pointer;
  padding: 0;
  width: auto;
  line-height: 1;
}
.error-dismiss:hover { color: #fff; }

/* Polling status */
.polling-status {
  font-size: 11px;
  padding: 2px 8px;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 4px;
}
.polling-status.syncing {
  color: #10a37f;
  background: rgba(16, 163, 127, 0.15);
}
.polling-status.waiting {
  color: #f59e0b;
  background: rgba(245, 158, 11, 0.15);
}
.polling-status.stopped {
  color: var(--danger);
  background: rgba(239, 68, 68, 0.15);
}
.refresh-btn {
  padding: 4px 10px !important;
  font-size: 12px !important;
  background: var(--primary) !important;
  border: none !important;
  border-radius: 6px !important;
}
.refresh-btn:hover { opacity: 0.85 !important; }

@media (max-width: 768px) {
  .sidebar-overlay {
    display: block;
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.5);
    z-index: 100;
  }

  .chat-sidebar {
    position: fixed;
    top: 0;
    left: 0;
    bottom: 0;
    z-index: 101;
    transform: translateX(-100%);
    transition: transform 0.3s ease;
  }

  .chat-sidebar.sidebar-open {
    transform: translateX(0);
  }

  .mobile-menu-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px !important;
    height: 36px;
    padding: 0 !important;
    background: transparent !important;
    border: none !important;
    color: var(--text) !important;
    font-size: 20px;
    cursor: pointer;
  }

  .modal-content {
    max-width: 100%;
    height: 100%;
    max-height: 100vh;
    border-radius: 0;
  }

  .modal-header {
    padding: 12px 16px;
  }

  .modal-meta {
    padding: 12px 16px;
  }

  .meta-label {
    width: 55px;
  }

  .html-iframe {
    min-height: 300px;
  }

  .chat-bubble-wrap {
    max-width: 100%;
  }

  .bubble-header {
    flex-direction: column;
    gap: 4px;
  }

  .chat-header {
    padding: 10px 12px;
  }

  .chat-header-email {
    font-size: 13px;
  }

  .chat-header-code {
    font-size: 13px;
    padding: 3px 10px;
  }

  .chat-messages {
    padding: 12px;
  }
}
</style>
