import { lotCode, stockLink, type Supply } from '../../shared/operations'
import { PDFDocument, PageSizes, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import regularUrl from '@fontsource/dm-sans/files/dm-sans-latin-400-normal.woff?url'
import boldUrl from '@fontsource/dm-sans/files/dm-sans-latin-700-normal.woff?url'
import { formatDay, today } from '../../shared/dates'
import type { Letter } from '../../shared/letters'
import type { Clinic } from '../../shared/models'

export type ReportBlock =
  | { heading?: string; text: string; highlight?: boolean }
  | { heading?: string; pictures: { jpeg: Uint8Array; caption: string }[]; columnsPerRow?: number }
  | { heading?: string; columns: string[]; rows: string[][]; widths?: number[] }
export type Report = {
  title: string
  subtitle?: string
  date?: string
  clinic: { name: string; settings: Pick<Clinic['settings'], 'address' | 'phone'> }
  author?: string
  blocks: ReportBlock[]
  notice?: string
}
const ink = rgb(0.04, 0.12, 0.25),
  muted = rgb(0.28, 0.37, 0.48),
  blue = rgb(0.075, 0.35, 0.92),
  pale = rgb(0.93, 0.96, 1),
  line = rgb(0.85, 0.89, 0.95)
const [width, height] = PageSizes.A4
const margin = 43,
  bodyWidth = width - 2 * margin
const cachedFonts = new Map<string, ArrayBuffer>()
const read = async (url: string) => {
  const existing = cachedFonts.get(url)
  if (existing) return existing.slice(0)
  const response = await fetch(url)
  if (!response.ok) throw new Error('Impossible de charger la police du document. Réessayez.')
  const font = await response.arrayBuffer()
  cachedFonts.set(url, font)
  return font.slice(0)
}
function wrap(text: string, font: PDFFont, size: number, max: number) {
  const out: string[] = []
  for (const sentence of text.split('\n')) {
    let current = ''
    for (const word of sentence.split(/\s+/).filter(Boolean)) {
      const together = current ? current + ' ' + word : word
      if (font.widthOfTextAtSize(together, size) <= max) {
        current = together
        continue
      }
      if (current) out.push(current)
      current = ''
      for (const ch of word) {
        if (font.widthOfTextAtSize(current + ch, size) > max) {
          out.push(current)
          current = ''
        }
        current += ch
      }
    }
    out.push(current)
  }
  return out
}
export async function makeReport(report: Report, createdAt?: Date) {
  const doc = await PDFDocument.create()
  if (createdAt) {
    doc.setCreationDate(createdAt)
    doc.setModificationDate(createdAt)
  }
  doc.setTitle(report.title)
  doc.setAuthor(report.clinic.name)
  doc.setCreator('Super Orto')
  doc.setProducer('Super Orto')
  doc.setLanguage('fr-FR')
  doc.registerFontkit(fontkit)
  const fonts = await Promise.all([regularUrl, boldUrl].map(read))
  const [regular, strong] = await Promise.all(fonts.map((font) => doc.embedFont(font, { subset: true })))
  const chars = new Set(regular.getCharacterSet())
  function clean(value: string) {
    const normalized = value
      .normalize('NFC')
      .replace(/[\r\u0000-\u0009\u000b-\u001f]/g, ' ')
      .replace(/[\u00a0\u202f]/g, ' ')
      .replaceAll('→', '-')
      .replaceAll('−', '-')
    for (const c of normalized)
      if (c !== '\n' && !chars.has(c.codePointAt(0)!))
        throw new Error(
          'Le caractère « ' +
            c +
            ' » est incompatible avec la police du PDF. Modifiez le texte avant de réessayer.',
        )
    return normalized
  }
  let y = 0
  let page!: PDFPage
  const txt = (value: string, x: number, top: number, size = 11, font = regular, color = ink) => {
    if (value) page.drawText(value, { x, y: height - top - size, size, font, color })
  }
  const rect = (x: number, top: number, w: number, h: number, color = line) =>
    page.drawRectangle({ x, y: height - top - h, width: w, height: h, color })
  function newPage() {
    page = doc.addPage(PageSizes.A4)
    rect(margin, 32, bodyWidth, 1.3, blue)
    const name = clean(report.clinic.name)
    const rows = wrap(name, strong, 13, 310)
    rows.forEach((value, i) => txt(value, margin, 48 + i * 16, 13, strong))
    const contact = clean(
      [report.clinic.settings.address, report.clinic.settings.phone].filter(Boolean).join(' · '),
    )
    const details = wrap(contact, regular, 9, 310)
    details.forEach((value, i) => txt(value, margin, 52 + rows.length * 16 + i * 13, 9, regular, muted))
    rect(width - margin - 125, 49, 125, 23, pale)
    txt('DÉMONSTRATION', width - margin - 104, 55, 9, strong, blue)
    txt(formatDay(report.date || today(), 'dd LLLL yyyy'), width - margin - 125, 82, 10, regular, muted)
    y = Math.max(111, 70 + rows.length * 16 + details.length * 13)
    if (doc.getPageCount() > 1) {
      txt('Suite du document', margin, y, 10, strong, muted)
      y += 24
    }
  }
  function ensure(amount: number) {
    if (y + amount > height - 76) newPage()
  }
  function paragraph(
    text: string,
    font: PDFFont,
    size: number,
    leading: number,
    color = ink,
    highlight = false,
  ) {
    for (const row of wrap(clean(text), font, size, bodyWidth - (highlight ? 30 : 0))) {
      ensure(leading)
      if (highlight) {
        rect(margin, y - 2, bodyWidth, leading + 1, pale)
        rect(margin, y - 2, 3, leading + 1, blue)
      }
      txt(row, margin + (highlight ? 14 : 0), y, size, font, color)
      y += leading
    }
  }
  newPage()
  paragraph(report.title, strong, 25, 32)
  if (report.subtitle) paragraph(report.subtitle, regular, 11, 17, muted)
  y += 20
  for (const block of report.blocks) {
    if ('pictures' in block) {
      const gap = 12
      if (!block.pictures.length) continue
      const count = Math.max(block.pictures.length, block.columnsPerRow ?? 0)
      const w = (bodyWidth - gap * (count - 1)) / count
      const cells = await Promise.all(
        block.pictures.map(async (p) => {
          const image = await doc.embedJpg(p.jpeg)
          const caption = wrap(clean(p.caption), regular, 10, w)
          const size = image.scaleToFit(w, count > 1 ? 186 : 318)
          return { image, caption, size }
        }),
      )
      const h = Math.max(...cells.map((c) => c.size.height))
      const captionHeight = 14 * Math.max(...cells.map((c) => c.caption.length))
      ensure(h + captionHeight + 13 + (block.heading ? 30 : 0))
      if (block.heading) paragraph(block.heading, strong, 12, 22, blue)
      for (const [i, { image, caption, size }] of cells.entries()) {
        const x = margin + (w + gap) * i
        rect(x, y, w, h, pale)
        page.drawImage(image, {
          x: x + (w - size.width) / 2,
          y: height - y - (h + size.height) / 2,
          ...size,
        })
        caption.forEach((v, n) => txt(v, x, y + h + 6 + 14 * n, 10, regular, muted))
      }
      y += h + captionHeight + 22
      continue
    }
    if (block.heading) {
      ensure(65)
      paragraph(block.heading, strong, 12, 22, blue)
    }
    if ('text' in block) {
      paragraph(block.text, block.highlight ? strong : regular, 11, 17, ink, block.highlight)
    } else {
      const weights = block.widths ?? block.columns.map(() => 1)
      const unit = bodyWidth / weights.reduce((a, b) => a + b, 0)
      function drawRow(values: string[], header = false) {
        const font = header ? strong : regular,
          size = header ? 9 : 10
        const strings = values.map((v, i) => wrap(clean(v), font, size, weights[i] * unit - 16))
        const lines = Math.max(...strings.map((s) => s.length))
        let first = 0
        do {
          if (y + 26 > height - 76) {
            newPage()
            if (!header) drawRow(blockHeaders, true)
          }
          const chunk = Math.min(lines - first, Math.max(1, Math.floor((height - 76 - y - 12) / 14)))
          const h = 12 + chunk * 14
          if (header) rect(margin, y, bodyWidth, h, pale)
          let x = margin
          for (const [i, cell] of strings.entries()) {
            cell
              .slice(first, first + chunk)
              .forEach((value, n) => txt(value, x + 8, y + 6 + n * 14, size, font, header ? blue : ink))
            x += unit * weights[i]
          }
          y += h
          rect(margin, y, bodyWidth, 0.65)
          first += chunk
        } while (first < lines)
      }
      const blockHeaders = block.columns
      ensure(56)
      drawRow(blockHeaders, true)
      for (const row of block.rows) drawRow(row)
    }
    y += 18
  }
  if (report.author) {
    ensure(28)
    paragraph(report.author, strong, 11, 16)
  }
  const pages = doc.getPages()
  for (const [index, current] of pages.entries()) {
    page = current
    rect(margin, height - 58, bodyWidth, 1)
    txt('Super Orto', margin, height - 46, 10, strong, blue)
    txt(
      clean(report.notice || 'Dossier fictif · Document de démonstration'),
      margin + 72,
      height - 45,
      9,
      regular,
      muted,
    )
    txt(String(index + 1) + ' / ' + pages.length, width - margin - 34, height - 45, 9, strong, muted)
  }
  const data = await doc.save()
  return new Blob([new Uint8Array(data)], { type: 'application/pdf' })
}

export async function makeLabels(clinic: Clinic, items: Supply[]) {
  const qr = await import('qrcode')
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  doc.setTitle('Étiquettes de stock')
  doc.setAuthor(clinic.name)
  doc.setCreator('Super Orto')
  const [font, bold] = await Promise.all(
    [regularUrl, boldUrl].map(async (url) => doc.embedFont(await read(url), { subset: true })),
  )
  const allowed = new Set(font.getCharacterSet())
  const w = (width - 48) / 3,
    h = (height - 48) / 8
  let page: PDFPage
  for (const [i, s] of items.entries()) {
    if (i % 24 === 0) page = doc.addPage(PageSizes.A4)
    const x = 24 + (i % 3) * w,
      y = height - 24 - (Math.floor((i % 24) / 3) + 1) * h
    page!.drawRectangle({ x, y, width: w, height: h, borderWidth: 0.6, borderColor: line })
    const url = location.origin + stockLink(s.id, clinic.id)
    const png = await doc.embedPng(
      await qr.toDataURL(url, { errorCorrectionLevel: 'M', margin: 4, scale: 6 }),
    )
    page!.drawImage(png, { x: x + 2, y: y + (h - 78) / 2, width: 78, height: 78 })
    function put(
      value: string,
      offset: number,
      face: PDFFont = font,
      color = ink,
      size = 8.5,
      maxLines = 1,
    ) {
      const text = Array.from(value.normalize('NFC'))
        .filter((c) => allowed.has(c.codePointAt(0)!))
        .join('')
        .replace(/\s+/g, ' ')
      const lines = wrap(text, face, size, w - 88)
      lines.slice(0, maxLines).forEach((raw, index) => {
        let line = raw
        if (index === maxLines - 1 && lines.length > maxLines) {
          while (line.length && face.widthOfTextAtSize(line + '…', size) > w - 88)
            line = line.slice(0, -1)
          line += '…'
        }
        page.drawText(line, {
          x: x + 82,
          y: y + h - offset - index * (size + 2),
          font: face,
          color,
          size,
        })
      })
    }
    put(lotCode(s), 16, bold, blue, 8)
    put(s.label, 30, bold, ink, 9.5, 2)
    put('Lot ' + (s.lot || '—'), 56)
    put(s.code || s.supplier, 68, font, muted, 8)
    put(s.expiry ? 'Date · ' + formatDay(s.expiry) : 'Super Orto', 83, bold, muted, 8)
  }
  return new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' })
}

export function makeLetter(clinic: Clinic, l: Letter) {
  const v = l.info
  return makeReport({
    clinic: {
      ...clinic,
      name: v.clinicName,
      settings: { ...clinic.settings, address: v.address, phone: v.phone },
    },
    title: v.subject,
    subtitle: v.identity,
    date: v.date,
    author: l.approvedBy ?? v.author,
    blocks: [{ heading: 'À l’attention de', text: v.recipient }, { text: v.body }],
    notice: 'Courrier de démonstration · Aucune transmission automatique.',
  })
}

export async function makeLetterBatch(
  clinic: Clinic,
  letters: Letter[],
  duplex: boolean,
  progress: (value: number) => void,
) {
  const batch = await PDFDocument.create()
  batch.setTitle('Courriers du cabinet')
  batch.setCreator('Super Orto')
  for (const [index, l] of letters.entries()) {
    if (duplex && batch.getPageCount() % 2) batch.addPage(PageSizes.A4)
    const source = await PDFDocument.load(await (await makeLetter(clinic, l)).arrayBuffer())
    const pages = await batch.copyPages(source, source.getPageIndices())
    pages.forEach((page) => batch.addPage(page))
    progress(index + 1)
  }
  return new Blob([new Uint8Array(await batch.save())], { type: 'application/pdf' })
}

// A4, 14 labels, across then down. A partially used sheet can start at any position.
export async function makeAddressLabels(recipients: string[], offset: number) {
  const sheet = await PDFDocument.create()
  sheet.setTitle('Étiquettes des correspondants')
  sheet.setCreator('Super Orto')
  sheet.registerFontkit(fontkit)
  const font = await sheet.embedFont(await read(regularUrl), { subset: true })
  const allowed = new Set(font.getCharacterSet())
  const mm = 72 / 25.4
  const w = 99.1 * mm,
    h = 38.1 * mm,
    xGap = 2.5 * mm
  const left = (width - 2 * w - xGap) / 2,
    top = (height - 7 * h) / 2
  let page = sheet.addPage(PageSizes.A4)
  for (const [index, recipient] of recipients.entries()) {
    const spot = offset + index
    if (spot > 0 && spot % 14 === 0) page = sheet.addPage(PageSizes.A4)
    const x = left + (spot % 2) * (w + xGap)
    const y = height - top - Math.floor((spot % 14) / 2) * h
    const text = recipient.normalize('NFC').replace(/[\r\u00a0\u202f\t]/g, ' ')
    if ([...text].some((c) => c !== '\n' && !allowed.has(c.codePointAt(0)!)))
      throw new Error(
        'Caractère non pris en charge dans l’adresse n° ' +
          (index + 1) +
          '. Vérifiez les coordonnées avant d’imprimer.',
      )
    let size = 11
    const width = w - 12 * mm
    let lines = wrap(text, font, size, width)
    while (lines.length * (size + 2) > h - 8 * mm && size > 8) {
      size -= 0.5
      lines = wrap(text, font, size, width)
    }
    if (lines.length * (size + 2) > h - 8 * mm)
      throw new Error(
        'L’adresse n° ' +
          (index + 1) +
          ' est trop longue pour une étiquette. Retirez ce courrier de la sélection.',
      )
    const first = y - (h - lines.length * (size + 2)) / 2
    for (const [j, line] of lines.entries())
      page.drawText(line, { font, size, x: x + 6 * mm, y: first - size - j * (size + 2), color: ink })
  }
  return new Blob([new Uint8Array(await sheet.save())], { type: 'application/pdf' })
}

// Up to three cut-out cards on one A4 sheet. This takes only calendar
// fields and the corresponding QR, never a full visit or patient record.
export async function makeVisitCards(cards: import('./visitCard').VisitCard[]) {
  if (!cards.length || cards.length > 3) throw new Error('Choisissez une à trois cartes.')
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  doc.setTitle('Cartes de rendez-vous')
  doc.setAuthor('Super Orto')
  doc.setCreator('Super Orto')
  const [plain, strong, serif] = await Promise.all(
    [
      regularUrl,
      boldUrl,
      (await import('@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff?url'))
        .default,
    ].map(async (url) => doc.embedFont(await read(url), { subset: true })),
  )
  const page = doc.addPage(PageSizes.A4)
  const white = rgb(1, 1, 1),
    tint = rgb(0.956, 0.975, 1),
    cobalt = rgb(0.07, 0.28, 0.84)
  const x = 32,
    w = width - x * 2,
    h = 228
  for (const [index, card] of cards.entries()) {
    const top = height - 42 - index * 264
    function put(text: string, dx: number, dy: number, size: number, font = plain, color = ink) {
      page.drawText(text, { x: x + dx, y: top - dy, font, size, color })
    }
    function rule(a: number, b: number, c: number, d: number, dashes?: number[]) {
      page.drawLine({
        start: { x: x + a, y: top - b },
        end: { x: x + c, y: top - d },
        thickness: 0.66,
        dashArray: dashes,
        color: rgb(0.7, 0.78, 0.89),
      })
    }
    for (const edge of [0, w])
      for (const offset of [0, h]) {
        const side = edge ? 1 : -1,
          sign = offset ? 1 : -1
        rule(edge + side * 3, offset, edge + side * 12, offset)
        rule(edge, offset + sign * 3, edge, offset + sign * 12)
      }
    page.drawRectangle({
      x,
      y: top - h,
      width: w,
      height: h,
      color: white,
      borderWidth: 0.8,
      borderColor: line,
    })
    page.drawRectangle({ x, y: top - h, width: 344, height: h, color: tint })
    page.drawRectangle({ x, y: top - 42, width: 344, height: 42, color: ink })
    for (let i = 0; i < 15; i++) {
      const n = i / 14
      page.drawSvgPath(
        'M 0 0 C 32 0, 68 ' +
          (-15 * n - 2) +
          ', 88 ' +
          (-3 * n - 2) +
          ' S 134 ' +
          (21 * n + 1) +
          ', 165 0',
        {
          x: x + 170,
          y: top - 16 - i * 0.8,
          borderWidth: 0.42,
          borderColor: rgb(0.25 + n * 0.3, 0.56 + n * 0.29, 1),
          opacity: 0.65,
        },
      )
    }
    page.drawSvgPath('M 0 0 a 10 10 0 0 0 20 0 M 5 -2 a 5 5 0 0 0 10 0', {
      x: x + 20,
      y: top - 17,
      borderColor: white,
      borderWidth: 3,
    })
    put('Super Orto', 49, 26, 15, strong, white)
    put('VOTRE RENDEZ-VOUS', 20, 66, 9, strong, cobalt)
    const weekday = formatDay(card.day, 'cccc')
    const title =
      weekday.charAt(0).toUpperCase() + weekday.slice(1) + ' ' + formatDay(card.day, 'd LLLL yyyy')
    const size = Math.min(32, 300 / serif.widthOfTextAtSize(title, 1))
    put(title, 19, 104, size, serif)
    const time =
      String(Math.floor(card.minute / 60)).padStart(2, '0') +
      ' h ' +
      String(card.minute % 60).padStart(2, '0')
    put(time, 18, 151, 38, strong, cobalt)
    put(card.length + ' min', 180, 147, 16, strong)
    rule(20, 172, 323, 172)
    put('Heure de Paris', 20, 193, 10.5, strong)
    put('Carte de démonstration · Horaires à vérifier avec le cabinet.', 20, 210, 9, plain, muted)
    rule(344, 4, 344, h - 4, [2, 4])
    const image = await doc.embedPng(card.qr)
    page.drawImage(image, { x: x + 363, y: top - 170, width: 150, height: 150 })
    const caption = 'Scanner pour l’agenda'
    put(caption, 438 - strong.widthOfTextAtSize(caption, 11) / 2, 190, 11, strong)
    const note = 'Aucun nom ni motif'
    put(note, 438 - plain.widthOfTextAtSize(note, 9.5) / 2, 206, 9.5, plain, muted)
  }
  return new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' })
}
