import PostalMime from 'postal-mime'

const MAX_TEXT_LENGTH = 2000
const MAX_HTML_LENGTH = 50000
const SUSPICIOUS_MOJIBAKE_CHARS = /[ÃÂâäåæçèéêëìíîïðñòóôõöøùúûüýþÿ]/g
const HAN_TEXT = /\p{Script=Han}/u

export async function extractEmailContent(message: any): Promise<{ text: string; html: string }> {
  try {
    const raw = await new Response(message.raw).arrayBuffer()
    const parsed = await new PostalMime().parse(raw)

    let text = normalizeContent(parsed.text)
    let html = normalizeContent(parsed.html)

    text = repairUtf8Latin1Mojibake(text)
    html = repairUtf8Latin1Mojibake(html)

    if (!html && text) {
      html = wrapTextAsHtml(text)
    }

    if (!text && html) {
      text = htmlToText(html)
    }

    const result = {
      text: text.slice(0, MAX_TEXT_LENGTH),
      html: html.slice(0, MAX_HTML_LENGTH)
    }

    console.log('Email parsed:', { textLength: result.text.length, htmlLength: result.html.length })

    return result
  } catch (err) {
    console.error('Failed to parse email:', err)
    return { text: '', html: '' }
  }
}

function normalizeContent(content: unknown): string {
  return typeof content === 'string' ? content.trim() : ''
}

function repairUtf8Latin1Mojibake(content: string): string {
  if (!content || !looksLikeUtf8Latin1Mojibake(content)) {
    return content
  }

  const bytes = new Uint8Array(content.length)
  for (let i = 0; i < content.length; i++) {
    const code = content.charCodeAt(i)
    if (code > 0xff) {
      return content
    }
    bytes[i] = code
  }

  const repaired =
    tryDecodeUtf8(bytes) ??
    tryDecodeUtf8(restoreLikelyNbspBytes(bytes))

  if (!repaired || !isBetterDecodedText(content, repaired)) {
    return content
  }

  return repaired
}

function looksLikeUtf8Latin1Mojibake(content: string): boolean {
  const suspiciousCount = content.match(SUSPICIOUS_MOJIBAKE_CHARS)?.length ?? 0
  return suspiciousCount >= 3
}

function isBetterDecodedText(original: string, repaired: string): boolean {
  if (!repaired || repaired === original) {
    return false
  }

  if (!HAN_TEXT.test(repaired)) {
    return false
  }

  const originalSuspicious = original.match(SUSPICIOUS_MOJIBAKE_CHARS)?.length ?? 0
  const repairedSuspicious = repaired.match(SUSPICIOUS_MOJIBAKE_CHARS)?.length ?? 0

  return repairedSuspicious < originalSuspicious
}

function tryDecodeUtf8(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).trim()
  } catch {
    return null
  }
}

function restoreLikelyNbspBytes(bytes: Uint8Array): Uint8Array {
  const repaired = bytes.slice()

  for (let i = 1; i < repaired.length - 1; i++) {
    if (repaired[i] !== 0x20) {
      continue
    }

    const prev = repaired[i - 1]
    const next = repaired[i + 1]
    const previousLooksLikeUtf8Continuation = prev >= 0x80 && prev <= 0xbf
    const nextLooksLikeUtf8LeadByte = next >= 0xe0 && next <= 0xef

    if (previousLooksLikeUtf8Continuation && nextLooksLikeUtf8LeadByte) {
      repaired[i] = 0xa0
    }
  }

  return repaired
}

function wrapTextAsHtml(text: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="font-family: Arial, sans-serif; padding: 20px; color: #333;"><pre style="white-space: pre-wrap; word-wrap: break-word;">${escapeHtml(text)}</pre></body></html>`
}

function htmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

export async function extractTextBody(message: any): Promise<string> {
  const { text } = await extractEmailContent(message)
  return text.slice(0, 1000)
}
