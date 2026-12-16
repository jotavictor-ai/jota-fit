// Registro das páginas do Explorer. CONGELADO (dono: A.N.A.). Cada frente edita só o próprio módulo.
import * as home from './home.mjs'
import * as hub from './hub.mjs'
import * as skill from './skill.mjs'
import * as trail from './trail.mjs'
import * as muscle from './muscle.mjs'
import * as about from './about.mjs'
import * as quiz from './quiz.mjs'
import * as notFound from './not-found.mjs'

export const PAGES = [home, hub, skill, trail, muscle, about, quiz, notFound]
