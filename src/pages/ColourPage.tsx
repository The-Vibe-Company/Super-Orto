import { useEffect } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { backToGallery } from '../galerie/collection'
import Studio from '../attaches/Studio'
import { decode, encode } from '../attaches/palette'
import { useThemeColor } from '../lib/useThemeColor'

export default function ColourPage() {
  const [search, update] = useSearchParams()
  const gallery = backToGallery(useLocation().state)
  const initial = decode(search.get('style'))
  useThemeColor('#f2f7ff')
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
    document.title = 'Super Orto · L’atelier des couleurs'
  }, [])
  return (
    <main className="colour-page">
      <Studio
        initial={initial ?? undefined}
        gallery={gallery}
        onChange={(s) =>
          update(
            { style: encode(s) },
            { replace: true, preventScrollReset: true, state: gallery ? { gallery } : null },
          )
        }
      />
    </main>
  )
}
