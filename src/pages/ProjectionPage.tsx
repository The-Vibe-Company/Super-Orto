import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import Player from '../salon/Player'

const demo = location.origin + '/demo'
const asset = (url: string) => url
export default function ProjectionPage() {
  const [qr, update] = useState('')
  useEffect(() => {
    let alive = true
    QRCode.toDataURL(demo, {
      width: 588,
      margin: 4,
      errorCorrectionLevel: 'Q',
      color: { dark: '#071c42', light: '#ffffff' },
    })
      .then((data) => {
        if (alive) update(data)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])
  return <Player edition={{ asset, online: true, demo, qr }} />
}
