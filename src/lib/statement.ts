import { formatDay, today } from '../../shared/dates'
import { euros, moneyInput, paymentNumber, quoteNumber } from '../../shared/finance'
import { patientName, reference, type Clinic } from '../../shared/models'
import { consolidate, type Statement } from '../../shared/statements'
import { csv } from '../../shared/tabular'
import type { Report, ReportBlock } from './report'

export function statementDocument(
  entries: Statement[],
  clinic: Clinic,
  author: string,
  details: boolean,
): Report {
  const data = consolidate(entries.flatMap((e) => e.lines))
  const group = entries.length > 1
  const blocks: ReportBlock[] = [
    {
      text:
        'Solde total ' +
        euros(data.balance) +
        '   ·   À régler à ce jour ' +
        euros(data.due) +
        '   ·   Dont en retard ' +
        euros(data.late),
      highlight: true,
    },
    {
      heading: 'Dossiers du relevé',
      columns: ['Dossier', 'Patient', 'Accepté', 'Réglé', 'Solde'],
      widths: [0.86, 1.8, 1, 1, 1],
      rows: entries.map((s) => [
        reference(s.patient.number),
        patientName(s.patient),
        euros(s.total),
        euros(s.paid),
        euros(s.balance),
      ]),
    },
    {
      heading: 'Devis acceptés',
      columns: ['Dossier', 'Devis', 'Date', 'Montant', 'Réglé', 'Solde'],
      widths: [1, 1, 1.18, 1.17, 1.17, 1.17],
      rows: entries.flatMap((s) =>
        s.lines.map((l) => [
          reference(s.patient.number),
          quoteNumber(l.quote.number),
          formatDay(l.quote.date),
          euros(l.total),
          euros(l.paid),
          euros(l.balance),
        ]),
      ),
    },
  ]
  const people = new Map(entries.map((e) => [e.patient.id, reference(e.patient.number)]))
  if (data.open.length)
    blocks.push({
      heading: 'Échéances restant à régler',
      columns: ['Date', 'Dossier', 'Devis', 'Montant initial', 'Reste à régler'],
      widths: [1.18, 1, 1, 1.35, 1.35],
      rows: data.open.map((d) => [
        formatDay(d.date),
        people.get(d.quote.patientId)!,
        quoteNumber(d.quote.number),
        euros(d.amount),
        euros(d.left),
      ]),
    })
  if (data.payments.length && details)
    blocks.push({
      heading: 'Journal des règlements',
      columns: ['Date', 'Écriture', 'Devis', 'Mode', 'Payeur', 'Montant'],
      widths: [1.1, 1, 1, 1.28, 1.25, 1.13],
      rows: data.payments.map((d) => [
        formatDay(d.date),
        paymentNumber(d.number),
        quoteNumber(d.quote.number),
        d.reversalOf ? 'Correction' : d.method,
        d.payer,
        euros(d.amount),
      ]),
    })
  blocks.push({
    text: 'Les versements sont affectés aux premières échéances de chaque devis. Le solde inclut les échéances à venir.',
  })
  return {
    title: group ? 'Relevé familial' : 'Relevé de compte',
    subtitle:
      formatDay(today(), 'd LLLL yyyy') +
      ' · ' +
      (group ? entries.length + ' dossiers' : patientName(entries[0].patient)),
    clinic,
    author,
    blocks,
    notice: 'Exemple fictif · Relevé informatif sans valeur de facture',
  }
}

export function statementCSV(entries: Statement[], details: boolean) {
  return csv([
    [
      'Dossier',
      'Patient',
      'Devis',
      'Nature',
      'Date',
      'Référence',
      'Mode',
      'Payeur',
      'Montant EUR',
      'Reste EUR',
    ],
    ...entries.flatMap((s) =>
      s.lines.flatMap((l) => {
        const prefix = [reference(s.patient.number), patientName(s.patient), quoteNumber(l.quote.number)]
        return [
          [
            ...prefix,
            'Devis accepté',
            l.quote.date,
            '',
            '',
            '',
            moneyInput(l.total),
            moneyInput(l.balance),
          ],
          ...l.schedule.map((d) => [
            ...prefix,
            'Échéance',
            d.date,
            '',
            '',
            '',
            moneyInput(d.amount),
            moneyInput(d.left),
          ]),
          ...(details
            ? l.payments.map((d) => [
                ...prefix,
                d.reversalOf ? 'Correction' : 'Règlement',
                d.date,
                paymentNumber(d.number),
                d.method,
                d.payer,
                moneyInput(d.amount),
                '',
              ])
            : []),
        ]
      }),
    ),
  ])
}
