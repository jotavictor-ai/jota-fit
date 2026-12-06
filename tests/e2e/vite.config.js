import { realpathSync } from 'node:fs'
import { defineConfig, mergeConfig } from 'vite'
import base from '../../vite.config.js'

// Só no roteiro local: o app continua com as portas padrão fora desta configuração.
export default mergeConfig(base, defineConfig({
  server: { fs: { allow: [process.cwd(), realpathSync('node_modules')] } },
  plugins: [{
    name: 'e2e-emulator-ports',
    enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/src/lib/firebase.js')) return null
      return code.replace('127.0.0.1:9099', '127.0.0.1:9199').replace("'127.0.0.1', 8080", "'127.0.0.1', 8180")
    },
  }],
}))
