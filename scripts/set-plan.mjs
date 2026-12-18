#!/usr/bin/env node
// Define o plano de uma conta em entitlements/{uid} (Admin SDK; o cliente nunca escreve).
//
// Uso: node scripts/set-plan.mjs <email> <gratis|pro|equipe>
// Credencial: FIREBASE_SERVICE_ACCOUNT_B64 (JSON da conta de serviço em base64)
//             ou GOOGLE_APPLICATION_CREDENTIALS (caminho do JSON).
import { readFileSync } from 'node:fs'
import { applicationDefault, cert, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'

const PLANOS = ['gratis', 'pro', 'equipe']

function fail(message) {
  console.error(`Erro: ${message}`)
  process.exit(1)
}

function credential() {
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_B64
  if (b64) {
    try {
      return cert(JSON.parse(Buffer.from(b64, 'base64').toString('utf8')))
    } catch {
      fail('FIREBASE_SERVICE_ACCOUNT_B64 não é um JSON válido em base64.')
    }
  }
  const path = process.env.GOOGLE_APPLICATION_CREDENTIALS
  if (path) {
    try {
      return cert(JSON.parse(readFileSync(path, 'utf8')))
    } catch {
      fail(`Não consegui ler a credencial em ${path}.`)
    }
  }
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST) return applicationDefault()
  fail('Defina FIREBASE_SERVICE_ACCOUNT_B64 ou GOOGLE_APPLICATION_CREDENTIALS.')
}

const [email, plan] = process.argv.slice(2)
if (!email || !PLANOS.includes(plan)) {
  fail('uso: node scripts/set-plan.mjs <email> <gratis|pro|equipe>')
}

const app = initializeApp({ credential: credential(), projectId: process.env.GCLOUD_PROJECT })
const auth = getAuth(app)
const db = getFirestore(app)

let user
try {
  user = await auth.getUserByEmail(email)
} catch (error) {
  if (error?.code === 'auth/user-not-found') {
    fail(`Nenhum usuário com o e-mail ${email}. A pessoa precisa entrar no app uma vez.`)
  }
  throw error
}

await db.doc(`entitlements/${user.uid}`).set({
  plan,
  since: FieldValue.serverTimestamp(),
  source: 'manual',
})

console.log(`${email} (${user.uid}) agora está no plano ${plan}.`)
