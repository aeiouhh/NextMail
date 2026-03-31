export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

export function validateLocalPart(localPart: string): boolean {
  // More permissive email local part validation
  // Allows: letters, numbers, and common special characters
  if (localPart.length < 1 || localPart.length > 64) return false
  // Allow alphanumeric and common email characters
  if (!/^[a-zA-Z0-9._%+-]+$/.test(localPart)) return false
  // Cannot start or end with dot
  if (/^\./.test(localPart) || /\.$/.test(localPart)) return false
  // Cannot have consecutive dots
  if (/\.\./.test(localPart)) return false
  return true
}

export function validateDomain(domain: string): boolean {
  return /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/.test(domain)
}
