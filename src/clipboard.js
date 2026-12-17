export const FORMATS = {
  png: { extension: 'png', type: 'image/png' },
  text: { extension: 'txt', type: 'text/plain;charset=utf-8' },
  markdown: { extension: 'md', type: 'text/markdown;charset=utf-8' },
  rich: { extension: 'html', type: 'text/html;charset=utf-8' },
  pdf: { extension: 'pdf', type: 'application/pdf' },
  docx: { extension: 'docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  html: { extension: 'html', type: 'text/html;charset=utf-8' },
  json: { extension: 'json', type: 'application/json;charset=utf-8' },
}

export function makeFilename(format, title = '', now = new Date()) {
  const stem = String(title).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/g, '').trim().slice(0, 70)
  const stamp = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('') +
    '-' + [now.getHours(), now.getMinutes(), now.getSeconds()].map(n => String(n).padStart(2, '0')).join('')
  return `${stem || 'ChatSnap'}-${stamp}.${FORMATS[format].extension}`
}

export function writeTextNow(text, textarea, environment = globalThis) {
  try {
    if (typeof environment.navigator?.clipboard?.writeText === 'function') {
      // Invoke within the original click, while the browser grants activation.
      return Promise.resolve(environment.navigator.clipboard.writeText(text))
    }
    if (!textarea) return Promise.reject(new Error('Clipboard API unavailable'))
    const owner = textarea.ownerDocument
    const previous = owner.activeElement
    try {
      textarea.value = text
      textarea.focus({ preventScroll: true })
      textarea.select()
      if (!owner.execCommand('copy')) throw new Error('Clipboard unavailable')
      return Promise.resolve()
    } finally {
      textarea.value = ''
      previous?.focus?.({ preventScroll: true })
    }
  } catch (error) { return Promise.reject(error) }
}

function supportsClipboard(type, environment) {
  const Item = environment.ClipboardItem
  return typeof Item === 'function' && typeof environment.navigator?.clipboard?.write === 'function' &&
    (typeof Item.supports !== 'function' || Item.supports(type))
}

/** Write a promise of the image during the click, preserving user activation. */
export function writePngNow(blobPromise, environment = globalThis) {
  // A rejected constructor or unsupported API must not leave a derived promise
  // without a rejection handler while the caller is preparing its fallback.
  blobPromise.catch(() => {})
  try {
    if (!supportsClipboard('image/png', environment)) throw new Error('PNG clipboard unavailable')
    const item = new environment.ClipboardItem({ 'image/png': blobPromise })
    return Promise.resolve(environment.navigator.clipboard.write([item]))
  } catch (error) { return Promise.reject(error) }
}

export function writeRichNow(htmlPromise, plain, textarea, environment = globalThis) {
  htmlPromise.catch(() => {})
  try {
    if (!supportsClipboard('text/html', environment)) {
      return { fallback: true, promise: writeTextNow(plain, textarea, environment) }
    }
    const item = new environment.ClipboardItem({ 'text/html': htmlPromise, 'text/plain': new Blob([plain], { type: 'text/plain' }) })
    return { fallback: false, promise: Promise.resolve(environment.navigator.clipboard.write([item])) }
  } catch (error) { return { fallback: false, promise: Promise.reject(error) } }
}
