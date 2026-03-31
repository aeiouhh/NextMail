interface CodeResult {
  code: string | null
  status: 'success' | 'no_code' | 'parse_failed'
}

interface Candidate {
  code: string
  position: number
  inSubject: boolean
  nearKeyword: boolean
  priority: number
}

const PATTERNS = [
  { regex: /\b(\d{6})\b/g, priority: 1 },
  { regex: /\b(\d{4})\b/g, priority: 2 },
  { regex: /\b([A-Z0-9]{6})\b/g, priority: 3 },
  { regex: /\b(\d{8})\b/g, priority: 4 }
]

const KEYWORDS = ['code', 'verification', 'verify', '验证码', 'otp', 'pin']

function hasNearbyKeyword(text: string, position: number, keywords: string[], range = 50): boolean {
  const start = Math.max(0, position - range)
  const end = Math.min(text.length, position + range)
  const nearby = text.slice(start, end).toLowerCase()
  return keywords.some(kw => nearby.includes(kw))
}

export function extractCode(subject: string, body: string): CodeResult {
  const text = `${subject} ${body.slice(0, 1000)}`
  const candidates: Candidate[] = []

  for (const { regex, priority } of PATTERNS) {
    const matches = [...text.matchAll(regex)]
    for (const match of matches) {
      const code = match[1]
      const position = match.index!
      const inSubject = position < subject.length
      const nearKeyword = hasNearbyKeyword(text, position, KEYWORDS)

      candidates.push({ code, position, inSubject, nearKeyword, priority })
    }
  }

  if (candidates.length === 0) {
    return { code: null, status: 'no_code' }
  }

  // Rank: subject > near keyword > priority
  const best = candidates.sort((a, b) => {
    if (a.inSubject !== b.inSubject) return a.inSubject ? -1 : 1
    if (a.nearKeyword !== b.nearKeyword) return a.nearKeyword ? -1 : 1
    return a.priority - b.priority
  })[0]

  return { code: best.code, status: 'success' }
}
