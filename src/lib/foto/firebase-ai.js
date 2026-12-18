// Integração real com Firebase AI Logic (Gemini Developer API).
// Carregada sob demanda apenas quando o build liga VITE_FOTO_IA=ligado.
import { GoogleAIBackend, Schema, getAI, getGenerativeModel } from 'firebase/ai'
import { db } from '@/lib/firebase'
import { FOTO_IA_MODELO } from './config.js'
import { PROMPT_REFEICAO, criarSchemaRefeicao } from './analisador.js'

export function criarAnalisadorFirebasePadrao({ modelId = FOTO_IA_MODELO } = {}) {
  return async function executarFirebaseAi(imagem) {
    const ai = getAI(db.app, { backend: new GoogleAIBackend() })
    const model = getGenerativeModel(ai, {
      model: modelId,
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: criarSchemaRefeicao(Schema),
        maxOutputTokens: 1024,
      },
    })
    const response = await model.generateContent([
      PROMPT_REFEICAO,
      {
        inlineData: {
          data: imagem.base64,
          mimeType: imagem.mimeType,
        },
      },
    ])
    const text = response?.response?.text?.()
    return { bruto: text, exemplo: false }
  }
}
