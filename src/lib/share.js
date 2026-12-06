// Copiar e compartilhar o link do convite. Devolve o que aconteceu para a tela dar o retorno certo.

export async function copyText(text, nav = globalThis.navigator) {
  try {
    await nav.clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'failed'
  }
}

// Folha de compartilhar do celular quando existe; senão, copia.
export async function shareOrCopy({ title, text, url }, nav = globalThis.navigator) {
  if (typeof nav?.share === 'function') {
    try {
      await nav.share({ title, text, url })
      return 'shared'
    } catch (error) {
      if (error?.name === 'AbortError') return 'cancelled'
    }
  }
  return copyText(url, nav)
}

// O arquivo fica pronto antes do toque que abre o compartilhamento nativo.
export function shareableFile(blob, filename, nav = globalThis.navigator) {
  if (typeof nav?.share !== 'function' || typeof nav.canShare !== 'function' || typeof File === 'undefined') return null
  try {
    const file = new File([blob], filename, { type: blob.type })
    return nav.canShare({ files: [file] }) ? file : null
  } catch {
    return null
  }
}
