import { test, expect } from '@playwright/test'
import { connect, button, noOverflow, removeTestAccount } from './fixture'

test('Dictée locale simulée, validation de la recherche et insertion dans une note sans écraser sa saisie', async ({
  baseURL,
  page,
}) => {
  const a = await connect(page, baseURL!, true)
  try {
    await page.addInitScript(() => {
      let ready = false
      const log: string[] = []
      Object.defineProperty(window, 'speechTest', { value: log })
      const options = (arg: { langs: string[]; processLocally: boolean }) =>
        arg.processLocally === true && arg.langs[0] === 'fr-FR'
      class Speech {
        local = false
        lang = ''
        get processLocally() {
          return this.local
        }
        set processLocally(v: boolean) {
          this.local = v
        }
        static async available(arg: Parameters<typeof options>[0]) {
          return options(arg) ? (ready ? 'available' : 'downloadable') : 'unavailable'
        }
        static async install(arg: Parameters<typeof options>[0]) {
          if (options(arg)) ready = true
          return ready
        }
        onresult?: (event: unknown) => void
        onend?: () => void
        start() {
          if (!this.processLocally || this.lang !== 'fr-FR') throw Error('Reconnaissance non locale')
          log.push('local')
          this.onresult?.({
            resultIndex: 0,
            results: [{ 0: { transcript: 'Photos de Louise' }, isFinal: true }],
          })
        }
        stop() {
          this.onend?.()
        }
        abort() {
          log.push('abort')
        }
      }
      Object.defineProperty(window, 'SpeechRecognition', { value: Speech })
    })
    await page.setViewportSize({ width: 390, height: 840 })
    await page.goto('/app')
    await expect(button(page, 'Nouveau patient')).toBeVisible()
    await page.keyboard.press('Control+k')
    await button(page, 'Dicter la recherche').click()
    await button(page, 'Installer le français').click()
    await expect(button(page, 'Démarrer la dictée')).toBeVisible()
    const actions = () => page.evaluate(() => (window as unknown as { speechTest: string[] }).speechTest)
    expect(await actions()).toHaveLength(0)
    await button(page, 'Démarrer la dictée').click()
    await expect(button(page, 'Insérer le texte')).toBeDisabled()
    await button(page, 'Arrêter').click()
    await expect(page.getByLabel(/Texte à relire/)).toHaveValue('Photos de Louise')
    await noOverflow(page)
    await button(page, 'Insérer le texte').click()
    await page.getByRole('textbox', { name: 'Recherche rapide' }).press('Enter')
    await expect(page).toHaveURL(/onglet=documents/)
    await button(page, 'Nouvelle note').first().click()
    const body = page.locator('textarea[name=body]')
    await body.fill('Exemple initial')
    await button(page, 'Dicter · Note').click()
    await button(page, 'Démarrer la dictée').click()
    await button(page, 'Arrêter').click()
    await page.getByLabel(/Texte à relire/).fill('Texte relu et corrigé')
    await button(page, 'Insérer le texte').click()
    await expect(body).toHaveValue('Exemple initial\nTexte relu et corrigé')
    await button(page, 'Dicter · Note').click()
    await button(page, 'Démarrer la dictée').click()
    await page.keyboard.press('Escape')
    await button(page, 'Abandonner la dictée').click()
    expect(await actions()).toEqual(['local', 'local', 'local', 'abort'])
    await expect(body).toHaveValue('Exemple initial\nTexte relu et corrigé')
    await button(page, 'Ajouter la note').click()
    await button(page, 'Notes').first().click()
    await expect(page.getByText('Texte relu et corrigé', { exact: false }).first()).toBeVisible()
  } finally {
    await removeTestAccount(a)
  }
})
test('Pas de bouton de dictée pour un navigateur limité à la transcription distante', async ({
  baseURL,
  page,
}) => {
  const a = await connect(page, baseURL!)
  try {
    await page.addInitScript(() =>
      Object.defineProperty(window, 'SpeechRecognition', { value: class {} }),
    )
    await page.goto('/app')
    await expect(button(page, 'Nouveau patient')).toBeVisible()
    await page.keyboard.press('Control+k')
    await expect(page.getByRole('textbox', { name: 'Recherche rapide' })).toBeVisible()
    await expect(button(page, 'Dicter la recherche')).toHaveCount(0)
  } finally {
    await removeTestAccount(a)
  }
})
