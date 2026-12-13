import { STLExporter } from 'three/addons/exporters/STLExporter.js'
import { strToU8, zipSync } from 'fflate'
import { illustration } from '../model/arcade'
import { makeReport } from '../lib/report'

export async function sampleZip(index: string) {
  const group = illustration()
  group.rotation.x = Math.PI / 2
  group.updateMatrixWorld(true)
  const model = new STLExporter().parse(group, { binary: true })
  const [response, form] = await Promise.all([
    fetch('/aligneur.webp'),
    // Keep the sample byte-identical across trials so a second import detects all three duplicates.
    makeReport(
      {
        date: '2026-01-02',
        clinic: { name: 'Cabinet de démonstration', settings: { address: '', phone: '' } },
        title: 'Guide du premier rendez-vous',
        subtitle: 'Document fictif pour essayer la reprise',
        blocks: [
          {
            heading: 'À votre arrivée',
            text: 'Présentez-vous à l’accueil. Un membre de l’équipe vous expliquera le déroulement de la visite.',
          },
          {
            heading: 'À la fin de la séance',
            text: 'Retrouvez le secrétariat pour vérifier la prochaine date. Vous pourrez emporter une carte de rendez-vous à ajouter à votre agenda.',
          },
        ],
        notice: 'Démonstration Super Orto · Document sans valeur médicale',
      },
      new Date('2026-01-02T09:00:00Z'),
    ),
  ])
  if (!response.ok || !response.headers.get('content-type')?.includes('image/webp'))
    throw Error('L’image d’exemple est indisponible. Réessayez.')
  const bytes = zipSync(
    {
      'documents.csv': strToU8(index),
      'arcade.stl': new Uint8Array(model.buffer, model.byteOffset, model.byteLength),
      'aligneur.webp': new Uint8Array(await response.arrayBuffer()),
      'accueil.pdf': new Uint8Array(await form.arrayBuffer()),
    },
    { level: 0 },
  )
  return new File([bytes.slice().buffer], 'super-orto-documents.zip', { type: 'application/zip' })
}
