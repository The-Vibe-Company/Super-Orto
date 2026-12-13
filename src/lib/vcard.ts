import type { ContactInfo } from '../../shared/directory.ts'

// RFC 6350, sections 3.2 and 3.4. Fold on UTF-8 byte boundaries and account for the continuation space.
const encode = new TextEncoder()
function fold(text: string) {
  let bytes = 0,
    line = ''
  for (const ch of text) {
    const length = encode.encode(ch).length
    if (bytes + length > 75) {
      line += '\r\n '
      bytes = 1
    }
    line += ch
    bytes += length
  }
  return line
}
function escapeText(value: string) {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/[,;]/g, (c) => '\\' + c)
}
// Public professional details only. Do not copy notes, patient links or internal identifiers.
export function vCard(c: ContactInfo) {
  const address = [c.address, c.city, c.zip].some(Boolean)
    ? ['', '', c.address, c.city, '', c.zip, ''].map(escapeText).join(';')
    : ''
  return (
    [
      'BEGIN:VCARD',
      'VERSION:4.0',
      'FN:' + escapeText(c.name),
      c.practice ? 'ORG:' + escapeText(c.practice) : '',
      c.specialty !== 'Autre' ? 'TITLE:' + escapeText(c.specialty) : '',
      c.phone ? 'TEL;VALUE=text;TYPE=work:' + escapeText(c.phone) : '',
      c.email ? 'EMAIL;TYPE=work:' + escapeText(c.email) : '',
      address ? 'ADR;TYPE=work:' + address : '',
      'END:VCARD',
    ]
      .filter(Boolean)
      .map(fold)
      .join('\r\n') + '\r\n'
  )
}
