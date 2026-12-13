import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Studio } from '../cartes/Studio'
import { collection, invitationPath } from '../../shared/invitation'
import { crystalPath, crystalPose, finishes, materials } from '../../shared/crystal'

const demo = { kind: 'demo' } as const
export default function CardPage() {
  const { search, state } = useLocation()
  const pose = crystalPose(state?.sculpture) ?? { opening: 0, yaw: 0, pitch: 0 }
  const { edition, back } = collection(search)
  const go = useNavigate()
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])
  useEffect(() => {
    document.title = 'Super Orto · La carte ' + materials[finishes.indexOf(edition)]
  }, [edition])
  return (
    <Studio
      edition={edition}
      back={back}
      purpose={demo}
      select={(e, b) => go(invitationPath(e, b), { replace: true, preventScrollReset: true, state })}
      close={() =>
        go(crystalPath({ ...pose, finish: finishes.indexOf(edition) }), {
          replace: true,
        })
      }
    />
  )
}
