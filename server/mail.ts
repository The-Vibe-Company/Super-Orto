export const mailAvailable = Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM)
const content = {
  verify: {
    title: 'Confirmez votre adresse e-mail',
    body: 'Vous avez créé un espace Super Orto. Confirmez votre adresse pour pouvoir partager le cabinet avec votre équipe.',
    action: 'Confirmer mon adresse',
    duration: 'une heure',
  },
  reset: {
    title: 'Choisissez un nouveau mot de passe',
    body: 'Une demande de réinitialisation de votre mot de passe Super Orto a été faite pour cette adresse.',
    action: 'Réinitialiser mon mot de passe',
    duration: '30 minutes',
  },
  invite: {
    title: 'Rejoignez un cabinet sur Super Orto',
    body: 'Vous avez reçu une invitation à rejoindre un cabinet de démonstration. Utilisez cette adresse e-mail pour vous connecter ou créer votre compte.',
    action: 'Voir l’invitation',
    duration: 'sept jours',
  },
} as const

export async function sendMail(type: keyof typeof content, to: string, link: string) {
  if (!mailAvailable || to.toLowerCase().endsWith('.invalid')) return false
  const { title, body, action, duration } = content[type]
  const footer =
    'Ce lien reste valable pendant ' +
    duration +
    '. Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.'
  const escaped = new URL(link).href.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
  const html = `<!doctype html><html lang="fr"><body style="margin:0;padding:30px 12px;background:#eff6ff;font:16px/1.6 Arial,sans-serif;color:#142744"><main style="background:white;max-width:480px;padding:36px 30px;margin:auto;border-radius:20px"><strong style="color:#135ff6;font-size:23px;letter-spacing:-1px">Super Orto</strong><h1 style="font-size:26px;line-height:1.2;letter-spacing:-1px">${title}</h1><p>${body}</p><p style="margin:32px 0"><a style="display:inline-block;background:#145ef3;color:white;padding:13px 22px;text-decoration:none;border-radius:28px;font-weight:bold" href="${escaped}">${action}</a></p><p style="font-size:13px;color:#516581">${footer}</p></main></body></html>`
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + process.env.RESEND_API_KEY,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        from: process.env.MAIL_FROM,
        to: [to],
        subject: title + ' · Super Orto',
        html,
        text: [title, body, action + ' → ' + link, footer].join('\n\n'),
      }),
    })
    console.info('E-mail transactionnel', type, response.status)
    return response.ok
  } catch {
    console.error('Échec du service de messagerie', type)
    return false
  }
}
