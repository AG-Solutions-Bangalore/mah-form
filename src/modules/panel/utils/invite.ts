import type { SendType } from '@/modules/panel/types'

/**
 * Default WhatsApp invitation message. Edit this template to change the text
 * pre-filled when a number is sent an invite through WhatsApp.
 */
export function buildInviteMessage({
  inviteName,
}: {
  title?: string
  inviteName?: string
  functionName?: string
}): string {
  const name = inviteName?.trim()
  return `Dear ${name ? `${name} ` : ''}Ji your Invited from Mahavir`
}

function cleanMobilePart(part: string): string {
  return part
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim()
}

/**
 * The API stores numbers in three shapes:
 * - comma-separated legacy lists: "98450...,08026..."
 * - split columns mobile_no_1 / mobile_no_2
 * - a space-separated pair in mobile_no: "+919304922632 +919304922632"
 *
 * A single formatted number like "+91 98765 43210" also contains spaces,
 * so whitespace is only treated as a separator when every chunk holds a
 * full number (6+ digits).
 */
function parseMobileList(value?: string): string[] {
  if (!value) return []
  const commaParts = value
    .split(',')
    .map(cleanMobilePart)
    .filter(Boolean)
  if (commaParts.length !== 1) return commaParts

  const only = commaParts[0] as string
  if (!/\s/.test(only)) return [only]
  const tokens = only.split(/\s+/).filter(Boolean)
  if (
    tokens.length >= 2 &&
    tokens.every((token) => token.replace(/\D/g, '').length >= 6)
  ) {
    return tokens
  }
  return [only]
}

/** "98450...,08026..." -> ["98450...", "08026..."]; strips stray quotes. */
export function splitMobileNumbers(value?: string): string[] {
  const seen = new Set<string>()
  const numbers: string[] = []
  for (const number of parseMobileList(value)) {
    if (seen.has(number)) continue
    seen.add(number)
    numbers.push(number)
  }
  return numbers
}

/**
 * Splits mobile numbers by position without de-duplicating, so two slots
 * holding the same number stay separate. Used by the edit form where
 * mobile_1_send_type and mobile_2_send_type are configured independently.
 */
export function splitMobileSlots(value?: string, max = 2): string[] {
  return parseMobileList(value).slice(0, max)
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
