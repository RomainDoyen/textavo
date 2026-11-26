import { raw } from './html.js'

const TRACES = {
  logo: '<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"></path>',
  plus: '<path d="M12 5v14M5 12h14"></path>',
  horloge: '<circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path>',
  contacts: '<circle cx="9" cy="8" r="3.5"></circle><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"></path><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.2c2 .7 3.5 2.6 3.5 5.8"></path>',
  reglages: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"></path><circle cx="16" cy="7" r="2"></circle><circle cx="8" cy="17" r="2"></circle>',
  bouclier: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"></path>',
  nuage: '<path d="M7 18a4 4 0 0 1-.5-7.97A6 6 0 0 1 18 9.5 4.25 4.25 0 0 1 17.5 18z"></path>',
  cadenas: '<rect x="5" y="11" width="14" height="9" rx="2"></rect><path d="M8 11V8a4 4 0 0 1 8 0v3"></path>',
  envoi: '<path d="M12 16V4M7 9l5-5 5 5"></path><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"></path>',
  fichier: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"></path><path d="M14 3v5h5"></path>',
  coche: '<path d="M5 12l5 5 9-10"></path>',
  retour: '<path d="M15 5l-7 7 7 7"></path>',
  eclair: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"></path>',
  copier: '<rect x="9" y="9" width="11" height="11" rx="2"></rect><path d="M5 15V6a2 2 0 0 1 2-2h8"></path>',
  telecharger: '<path d="M12 4v12M7 11l5 5 5-5"></path><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"></path>',
  loupe: '<circle cx="11" cy="11" r="7"></circle><path d="M20 20l-3.5-3.5"></path>',
  etincelle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"></path>',
  replier: '<path d="M6 15l6-6 6 6"></path>',
  deplier: '<path d="M6 9l6 6 6-6"></path>',
  corbeille: '<path d="M4 7h16M10 11v6M14 11v6"></path><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"></path>',
  crayon: '<path d="M4 20h4L19 9l-4-4L4 16z"></path>',
}

export function icone(nom, taille, style = '') {
  const attribut = style ? ` style="${style}"` : ''
  return raw(`<svg class="i" width="${taille}" height="${taille}" viewBox="0 0 24 24" aria-hidden="true"${attribut}>${TRACES[nom]}</svg>`)
}
