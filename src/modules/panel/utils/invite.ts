import type { SendType } from '@/modules/panel/types'

/**
 * Default WhatsApp invitation message. Edit this template to change the text
 * pre-filled when a number is sent an invite through WhatsApp.
 */
export function buildInviteMessage({
  title,
  inviteName,
  functionName,
}: {
  title?: string
  inviteName?: string
  functionName?: string
}): string {
  const name = [title, inviteName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(' ')
  const functionText = functionName?.trim()
    ? ` to ${functionName.trim()}`
    : ''
  const salutation = name ? `Hello ${name}` : 'Hello'
  return `${salutation}, you are cordially invited${functionText}. Kindly confirm your presence. Thank you!`
}

/** "98450...,08026..." -> ["98450...", "08026..."]; strips stray quotes. */
export function splitMobileNumbers(value?: string): string[] {
  if (!value) return []
  const seen = new Set<string>()
  const numbers: string[] = []
  for (const part of value.split(',')) {
    const number = part
      .trim()
      .replace(/^['"]+|['"]+$/g, '')
      .trim()
    if (!number || seen.has(number)) continue
    seen.add(number)
    numbers.push(number)
  }
  return numbers
}

/**
 * Normalizes an Indian mobile number for wa.me: digits only, local 0 dropped
 * and a 91 country code added when the number has 10 digits.
 */
export function toWhatsAppNumber(raw: string): string {
  let digits = raw.replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  if (digits.length === 10) return `91${digits}`
  return digits
}

export function buildWhatsAppLink(mobile: string, message: string): string {
  const number = toWhatsAppNumber(mobile)
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`
}

export function buildCallLink(mobile: string): string {
  return `tel:${mobile.trim()}`
}

export function buildSendLink(
  mobile: string,
  sendType: SendType,
  message: string,
): string {
  return sendType === 'whatsapp'
    ? buildWhatsAppLink(mobile, message)
    : buildCallLink(mobile)
}
