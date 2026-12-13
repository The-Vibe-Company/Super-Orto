import {
  addAmounts,
  billNumber,
  documentNumber,
  type Bill,
  type BillSnapshot,
} from '../../shared/billing'
import { formatDay } from '../../shared/dates'
import { euros, moneyInput, quoteNumber } from '../../shared/finance'
import { reference, type Clinic } from '../../shared/models'
import { csv } from '../../shared/tabular'
import type { Report } from './report'

export const fiscalNotice = 'Démonstration · Sans valeur fiscale. Aucun encaissement.'
export function invoiceReport(snapshot: BillSnapshot, date: string, number?: number): Report {
  const s = snapshot
  const factor = s.original ? -1 : 1
  const label = s.original ? 'Avoir' : 'Facture'
  return {
    clinic: s.clinic,
    author: s.author,
    date,
    notice: fiscalNotice,
    title: number
      ? label + ' ' + documentNumber(number, !!s.original)
      : 'Aperçu · ' + label.toLowerCase() + ' non validé' + (s.original ? '' : 'e'),
    subtitle:
      s.patient + ' · ' + reference(s.patientNumber) + ' · Prestation du ' + formatDay(s.performedOn),
    blocks: [
      { heading: 'Destinataire', text: [s.recipient, s.address].filter(Boolean).join('\n') },
      {
        text: quoteNumber(s.quoteNumber) + ' du ' + formatDay(s.quoteDate) + ' · ' + s.title,
        ...(s.original
          ? {
              heading:
                'Correction de la facture ' +
                documentNumber(s.original.number) +
                ' du ' +
                formatDay(s.original.date),
            }
          : {}),
      },
      {
        columns: [
          'Prestation',
          'Quantité au devis',
          'Prix unitaire',
          'Part ' + (s.original ? 'créditée' : 'facturée'),
        ],
        widths: [3, 1.35, 1.4, 1.5],
        rows: s.lines.map((i) => [i.label, String(i.qty), euros(i.price), euros(i.amount * factor)]),
      },
      {
        text:
          (s.original ? 'Total de l’avoir' : 'Total de la facture') +
          ' · ' +
          euros(addAmounts(s.lines) * factor),
        highlight: true,
      },
      ...(s.note
        ? [{ heading: s.original ? 'Motif de la correction' : 'Précisions', text: s.note }]
        : []),
      {
        text: 'Simulation sur données fictives. Les règlements sont suivis séparément. Ce document ne vaut pas justificatif de paiement.',
      },
    ],
  }
}
function billRows(bills: Bill[]) {
  return bills.map((b) => [
    billNumber(b),
    formatDay(b.date),
    reference(b.patientNumber),
    quoteNumber(b.quoteNumber),
    b.parentNumber ? documentNumber(b.parentNumber) : '',
  ])
}
export function registerReport(clinic: Clinic, bills: Bill[], period: string): Report {
  return {
    clinic,
    title: 'Registre des factures et avoirs',
    subtitle: period,
    notice: fiscalNotice,
    blocks: [
      {
        columns: ['Pièce', 'Émission', 'Dossier', 'Devis', 'Origine', 'Montant'],
        widths: [1.32, 1.38, 1.1, 1.14, 1.3, 1.6],
        rows: billRows(bills).map((row, i) => [...row, euros(bills[i].amount)]),
      },
      {
        text:
          bills.length +
          ' pièce' +
          (bills.length > 1 ? 's' : '') +
          ' · Total de la sélection · ' +
          euros(addAmounts(bills)),
        highlight: true,
      },
    ],
  }
}
export function registerCsv(bills: Bill[]) {
  return csv([
    ['Pièce', 'Émission', 'Dossier', 'Devis', 'Facture d’origine', 'Montant en euros', 'Nature'],
    ...billRows(bills).map((r, i) => [
      ...r,
      moneyInput(bills[i].amount),
      bills[i].parentId ? 'Avoir' : 'Facture',
    ]),
  ])
}
