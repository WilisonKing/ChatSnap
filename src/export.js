import { marked, Renderer } from 'marked'
import html2canvas from 'html2canvas'
import { jsPDF } from 'jspdf'
import {
  AlignmentType, Document, HeadingLevel, ImageRun, Packer, Paragraph,
  Table, TableCell, TableRow, TextRun, WidthType,
} from 'docx'

export const COPY_FORMATS = ['png', 'text', 'markdown', 'rich']
export const DOWNLOAD_FORMATS = ['png', 'text', 'markdown', 'pdf', 'docx', 'html', 'json']

const MAX_CANVAS_PIXELS = 24_000_000
const MAX_CANVAS_SIDE = 16_000
const MAX_PDF_PAGES = 100
const FONT = 'Arial, "Microsoft YaHei UI", "PingFang SC", "Noto Sans CJK SC", sans-serif'
const MONO = 'Consolas, "Cascadia Mono", "SFMono-Regular", monospace'

const PALETTES = {
  light: { bg: '#ffffff', fg: '#252b36', muted: '#687180', line: '#e0e6ed', user: '#eef4ff', card: '#f7f9fc', accent: '#3967b2', code: '#f1f4f8' },
  dark: { bg: '#171a21', fg: '#e6e9f1', muted: '#acb4c3', line: '#353c48', user: '#263650', card: '#20252e', accent: '#a3c3ff', code: '#11141a' },
  chat: { bg: '#f5f7fa', fg: '#202b38', muted: '#667385', line: '#dfe5ec', user: '#dceaff', card: '#ffffff', accent: '#3663a8', code: '#edf1f7' },
}

const LABELS = {
  zh: { title: '对话快照', user: '你', assistant: 'AI 助手', image: '图片', file: '附件', omitted: n => `中间省略 ${n} 条消息`, watermark: 'ChatSnap · 对话快照', messageCount: n => `${n} 条消息` },
  en: { title: 'Conversation snapshot', user: 'You', assistant: 'Assistant', image: 'Image', file: 'Attachment', omitted: n => `${n} intervening message${n === 1 ? '' : 's'} omitted`, watermark: 'ChatSnap · Conversation snapshot', messageCount: n => `${n} message${n === 1 ? '' : 's'}` },
}

function localeOf(doc) { return doc.locale === 'zh' ? 'zh' : 'en' }
function labelsOf(doc) { return LABELS[localeOf(doc)] }

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char])
}

function safeLink(href) {
  try {
    const url = new URL(String(href))
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.href : null
  } catch { return null }
}

export function isSafeImage(dataUrl) {
  return typeof dataUrl === 'string' && /^data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(dataUrl)
}

function markdownRenderer(labels) {
  const renderer = new Renderer()
  // Render starting from the message text. HTML from a message is displayed
  // literally, and Markdown images cannot cause a network request.
  renderer.html = token => escapeHtml(token.text ?? token.raw)
  renderer.image = token => `<span>[${escapeHtml(labels.image)}${token.text ? `: ${escapeHtml(token.text)}` : ''}]</span>`
  renderer.link = function (token) {
    const content = this.parser.parseInline(token.tokens)
    const href = safeLink(token.href)
    return href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${content}</a>` : content
  }
  return renderer
}

function renderMarkdown(text, palette, labels) {
  let html
  try {
    html = marked.parse(String(text ?? ''), { renderer: markdownRenderer(labels), gfm: true, breaks: true, async: false })
  } catch {
    html = `<p>${escapeHtml(text).replace(/\r?\n/g, '<br>')}</p>`
  }
  // Inline typography travels with rich-text clipboard payloads as well as PNG.
  const styles = {
    p: 'margin:0 0 10px;line-height:1.65;',
    h1: 'font-size:1.45em;margin:16px 0 8px;line-height:1.35;',
    h2: 'font-size:1.3em;margin:14px 0 7px;line-height:1.4;',
    h3: 'font-size:1.16em;margin:12px 0 6px;line-height:1.4;',
    h4: 'font-size:1.08em;margin:10px 0 5px;',
    h5: 'font-size:1em;margin:10px 0 5px;',
    h6: 'font-size:.94em;margin:10px 0 5px;',
    pre: `padding:12px;margin:8px 0 12px;border:1px solid ${palette.line};border-radius:8px;background:${palette.code};white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;line-height:1.5;`,
    code: `font-family:${MONO};font-size:.9em;white-space:pre-wrap;overflow-wrap:anywhere;`,
    ul: 'margin:6px 0 10px;padding-left:24px;',
    ol: 'margin:6px 0 10px;padding-left:24px;',
    li: 'margin:3px 0;line-height:1.6;',
    blockquote: `margin:8px 0 10px;padding:4px 12px;border-left:3px solid ${palette.line};color:${palette.muted};`,
    table: `width:100%;table-layout:fixed;border-collapse:collapse;margin:10px 0 12px;font-size:.92em;border:1px solid ${palette.line};`,
    th: `text-align:left;background:${palette.code};border:1px solid ${palette.line};padding:8px;overflow-wrap:anywhere;`,
    td: `border:1px solid ${palette.line};padding:8px;overflow-wrap:anywhere;vertical-align:top;`,
    hr: `border:0;border-top:1px solid ${palette.line};margin:14px 0;`,
    a: `color:${palette.accent};text-decoration:underline;overflow-wrap:anywhere;`,
  }
  return html.replace(/<(p|h[1-6]|pre|code|ul|ol|li|blockquote|table|th|td|hr|a)(?=[\s>])/gi,
    (tag, name) => `${tag} style="${escapeHtml(styles[name.toLowerCase()])}"`)
}

function clampWidth(value) {
  return Number.isFinite(value) ? Math.min(1440, Math.max(320, Math.round(value))) : 820
}

function titleOf(doc) { return String(doc.title ?? '').trim() || labelsOf(doc).title }

function timestamp(doc, time) {
  if (!Number.isFinite(time)) return ''
  try {
    return new Intl.DateTimeFormat(localeOf(doc) === 'zh' ? 'zh-CN' : 'en-US', {
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
      hour12: false,
    }).format(new Date(time))
  } catch { return '' }
}

function attachmentLabel(attachment, labels) {
  const kind = attachment.type === 'image' ? labels.image : labels.file
  return `${kind}${attachment.name ? `: ${String(attachment.name)}` : ''}`
}

function attachmentHtml(attachment, labels, palette, width) {
  const label = attachmentLabel(attachment, labels)
  if (attachment.type === 'image' && isSafeImage(attachment.dataUrl)) {
    return `<figure style="margin:12px 0 4px;"><img src="${attachment.dataUrl}" alt="${escapeHtml(label)}" style="display:block;max-width:100%;max-height:${Math.min(680, Math.floor(width * 1.05))}px;object-fit:contain;border-radius:7px;"><figcaption style="color:${palette.muted};font-size:12px;margin-top:4px;">${escapeHtml(label)}</figcaption></figure>`
  }
  return `<p style="font-size:12px;color:${palette.muted};margin:6px 0;overflow-wrap:anywhere;">[${escapeHtml(label)}]</p>`
}

/** Self-contained, sanitized HTML fragment for preview and local rendering. */
export function createShareHtml(doc, options = {}) {
  const labels = labelsOf(doc)
  const theme = Object.hasOwn(PALETTES, options.theme) ? options.theme : 'light'
  const palette = PALETTES[theme]
  const width = clampWidth(options.width)
  const messages = doc.messages ?? []
  const padded = Math.max(16, Math.min(34, Math.round(width / 24)))
  const parts = [`<article class="chatsnap-export" lang="${localeOf(doc)}" style="box-sizing:border-box;width:${width}px;padding:${padded}px;background:${palette.bg};color:${palette.fg};font-family:${escapeHtml(FONT)};font-size:16px;line-height:1.6;overflow-wrap:anywhere;word-break:break-word;">`]
  if (options.includeTitle !== false) {
    parts.push(`<header style="border-bottom:1px solid ${palette.line};padding-bottom:16px;margin-bottom:20px;"><h1 style="font-size:24px;line-height:1.35;margin:0 0 5px;">${escapeHtml(titleOf(doc))}</h1><div style="font-size:12px;color:${palette.muted};">${escapeHtml(labels.messageCount(messages.length))}</div></header>`)
  }
  for (const message of messages) {
    const user = message.role === 'user'
    const time = options.showTime ? timestamp(doc, message.time) : ''
    if (message.omittedBefore > 0) {
      parts.push(`<div style="margin:12px 0;text-align:center;color:${palette.muted};font-size:12px;border-top:1px dashed ${palette.line};border-bottom:1px dashed ${palette.line};padding:5px;">${escapeHtml(labels.omitted(message.omittedBefore))}</div>`)
    }
    const isChat = theme === 'chat'
    const cardWidth = isChat && user ? 'max-width:88%;margin-left:auto;' : 'width:100%;'
    const background = user ? palette.user : isChat ? palette.card : palette.bg
    const cardBorder = user || isChat ? `border:1px solid ${palette.line};border-radius:12px;padding:14px 16px;` : `padding:4px 2px 12px;border-bottom:1px solid ${palette.line};`
    parts.push(`<section data-chatsnap-message style="box-sizing:border-box;${cardWidth}margin-bottom:18px;background:${background};${cardBorder}">`)
    parts.push(`<div style="font-size:13px;font-weight:700;color:${user ? palette.accent : palette.fg};margin:0 0 8px;">${escapeHtml(user ? labels.user : labels.assistant)}${time ? ` <span style="font-size:11px;font-weight:400;color:${palette.muted};margin-left:10px;">${escapeHtml(time)}</span>` : ''}</div>`)
    if (message.text) parts.push(renderMarkdown(message.text, palette, labels))
    for (const attachment of message.attachments ?? []) parts.push(attachmentHtml(attachment, labels, palette, width))
    parts.push('</section>')
  }
  if (options.showWatermark !== false) {
    parts.push(`<footer style="font-size:11px;color:${palette.muted};text-align:center;margin-top:14px;">${escapeHtml(labels.watermark)}</footer>`)
  }
  parts.push('</article>')
  return parts.join('')
}

export function createRichHtml(doc, options = {}) {
  // Office editors prefer inline CSS. Keep sizing flexible for their page width.
  return createShareHtml(doc, options).replace(/width:\d+px;padding:/, 'max-width:100%;padding:')
}

function lex(text) {
  try { return marked.lexer(String(text ?? ''), { gfm: true, breaks: true }) }
  catch { return [{ type: 'text', text: String(text ?? '') }] }
}

function inlineText(tokens = []) {
  return tokens.map(token => {
    if (token.type === 'br') return '\n'
    if (token.type === 'image') return token.text ? `[${token.text}]` : '[Image]'
    if (token.tokens?.length) return inlineText(token.tokens)
    return token.text ?? token.raw ?? ''
  }).join('')
}

function plainBlocks(tokens) {
  return tokens.map(token => {
    switch (token.type) {
      case 'space': return ''
      case 'code': return token.text
      case 'hr': return '────────'
      case 'list': return token.items.map((item, index) => {
        const marker = token.ordered ? `${Number(token.start || 1) + index}.` : '•'
        return `${marker} ${plainBlocks(item.tokens ?? [])}`
      }).join('\n')
      case 'table': return [token.header, ...token.rows].map(row => row.map(cell => inlineText(cell.tokens ?? [cell])).join('\t')).join('\n')
      case 'blockquote': return plainBlocks(token.tokens ?? [])
      default: return token.tokens?.length ? inlineText(token.tokens) : token.text ?? token.raw ?? ''
    }
  }).filter(value => value !== '').join('\n\n')
}

export function plainMarkdown(text) { return plainBlocks(lex(text)) }

export function serialize(doc, format, options = {}) {
  const labels = labelsOf(doc)
  const messages = doc.messages ?? []
  if (format === 'rich') return createRichHtml(doc, options)
  if (format === 'html') {
    // The standalone page can be read offline. The CSP restricts its assets to
    // embedded raster images and inline styles.
    return `<!doctype html>\n<html lang="${localeOf(doc)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">` +
      `<title>${escapeHtml(options.includeTitle === false ? labels.title : titleOf(doc))}</title><style>body{margin:0;background:${PALETTES[Object.hasOwn(PALETTES, options.theme) ? options.theme : 'light'].bg};display:flex;justify-content:center;}article{max-width:100%;}</style></head><body>${createShareHtml(doc, options)}</body></html>`
  }
  if (format === 'json') {
    return JSON.stringify({
      version: 1,
      ...(options.includeTitle !== false ? { title: titleOf(doc) } : {}),
      messages: messages.map(message => ({
        role: message.role, text: message.text,
        ...(options.showTime && Number.isFinite(message.time) ? { time: new Date(message.time).toISOString() } : {}),
        ...(message.omittedBefore > 0 ? { omittedBefore: message.omittedBefore } : {}),
        ...(message.attachments?.length ? { attachments: message.attachments.map(item => ({
          type: item.type, ...(item.name ? { name: item.name } : {}),
          ...(isSafeImage(item.dataUrl) ? { dataUrl: item.dataUrl } : {}),
        })) } : {}),
      })),
    }, null, 2) + '\n'
  }
  const markdown = format === 'markdown'
  if (format !== 'text' && !markdown) throw new Error(`Unsupported export format: ${format}`)
  const out = []
  if (options.includeTitle !== false) out.push(markdown ? `# ${titleOf(doc).replace(/[\r\n]+/g, ' ')}` : titleOf(doc))
  for (const message of messages) {
    if (message.omittedBefore > 0) out.push(markdown ? `> ${labels.omitted(message.omittedBefore)}` : `[… ${labels.omitted(message.omittedBefore)} …]`)
    const role = message.role === 'user' ? labels.user : labels.assistant
    const time = options.showTime ? timestamp(doc, message.time) : ''
    const label = `${role}${time ? ` · ${time}` : ''}`
    const text = markdown ? message.text : plainMarkdown(message.text)
    const attachments = (message.attachments ?? []).map(item => `[${attachmentLabel(item, labels)}]`)
    out.push([markdown ? `## ${label}` : label, text, ...attachments].filter(Boolean).join('\n\n'))
  }
  if (options.showWatermark !== false) out.push(labels.watermark)
  return out.join('\n\n') + '\n'
}

function exportError(code, doc, en, zh) {
  const error = new Error(localeOf(doc) === 'zh' ? zh : en)
  error.code = code
  return error
}

function assertActive(signal) {
  if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError')
}

/** Choose a sharp scale while enforcing both canvas dimension and pixel caps. */
export function planPngSize(width, height, desiredScale = 2) {
  if (![width, height, desiredScale].every(Number.isFinite) || width <= 0 || height <= 0) return null
  const maxScale = Math.min(MAX_CANVAS_SIDE / width, MAX_CANVAS_SIDE / height, Math.sqrt(MAX_CANVAS_PIXELS / (width * height)))
  if (maxScale < 1) return null
  const scale = Math.min(Math.max(1, desiredScale), maxScale)
  return { scale, width: Math.floor(width * scale), height: Math.floor(height * scale) }
}

/** Prefer safe block boundaries near each A4 page end. */
export function planPdfSlices(height, pageHeight, boundaries = []) {
  if (!Number.isFinite(height) || !Number.isFinite(pageHeight) || height <= 0 || pageHeight <= 0) return []
  const points = [...new Set(boundaries.filter(v => Number.isFinite(v) && v > 0 && v < height).map(Math.round))].sort((a, b) => a - b)
  const slices = []
  let start = 0
  while (start < height) {
    const ideal = Math.min(height, start + Math.floor(pageHeight))
    let end = ideal
    if (ideal < height) {
      const min = start + Math.floor(pageHeight * .72)
      for (const point of points) {
        if (point > ideal) break
        if (point >= min && point > start) end = point
      }
    }
    if (end <= start) return []
    slices.push({ y: start, height: end - start })
    if (slices.length > MAX_PDF_PAGES) return null
    start = end
  }
  return slices
}

async function withRenderRoot(doc, options, signal, operation) {
  assertActive(signal)
  const mount = options.mount
  if (!mount?.isConnected) throw exportError('EXPORT_MOUNT_REQUIRED', doc, 'The export view is unavailable. Reopen the conversation and try again.', '导出区域不可用，请重新打开会话后重试。')
  const holder = mount.ownerDocument.createElement('div')
  holder.innerHTML = createShareHtml(doc, options)
  mount.appendChild(holder)
  const root = holder.firstElementChild
  try {
    // All src attributes are bounded, authorized data URLs. Await their decode.
    await Promise.all([...root.querySelectorAll('img')].map(async img => {
      try { await img.decode() }
      catch {
        const caption = mount.ownerDocument.createElement('span')
        caption.textContent = `[${img.alt}]`
        img.replaceWith(caption)
      }
    }))
    assertActive(signal)
    const rect = root.getBoundingClientRect()
    const size = { width: Math.ceil(rect.width), height: Math.ceil(root.scrollHeight) }
    if (size.width <= 0 || size.height <= 0) throw exportError('EMPTY_LAYOUT', doc, 'The export has no measurable content.', '导出内容为空或无法排版。')
    return await operation(root, size)
  } finally { holder.remove() }
}

function renderCanvas(root, width, height, scale, y = 0) {
  return html2canvas(root, {
    width, height, y, x: 0, scale,
    backgroundColor: null, allowTaint: false, useCORS: false,
    logging: false, imageTimeout: 8000,
    // Limit the clone to our own document content and its ancestor chain.
    ignoreElements: element => element !== root && !element.contains(root) && !root.contains(element),
  })
}

function canvasBlob(canvas) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (blob) resolve(blob)
    else reject(new Error('The browser could not encode the image.'))
  }, 'image/png'))
}

export async function preparePng(doc, options = {}, signal) {
  return withRenderRoot(doc, options, signal, async (root, size) => {
    const plan = planPngSize(size.width, size.height, options.scale)
    if (!plan) throw exportError('IMAGE_TOO_LONG', doc, 'The conversation is too long for one PNG. Select fewer messages or export as PDF.', '对话太长，无法生成单张长图。请选择较少消息或导出 PDF。')
    const canvas = await renderCanvas(root, size.width, size.height, plan.scale)
    try {
      assertActive(signal)
      const blob = await canvasBlob(canvas)
      assertActive(signal)
      return blob
    } finally { canvas.width = canvas.height = 1 }
  })
}

function layoutBoundaries(root) {
  const top = root.getBoundingClientRect().top
  const points = []
  for (const element of root.querySelectorAll('section, header, footer, p, li, tr, pre, blockquote, figure, h1, h2, h3, h4, h5, h6')) {
    const rect = element.getBoundingClientRect()
    points.push(Math.ceil(rect.bottom - top))
    // Include line endings for a very long prose/code paragraph.
    if (rect.height > 350 && ['P', 'PRE', 'LI', 'BLOCKQUOTE'].includes(element.tagName)) {
      const range = root.ownerDocument.createRange()
      range.selectNodeContents(element)
      for (const line of range.getClientRects()) {
        if (line.height > 0 && line.height < 60) points.push(Math.ceil(line.bottom - top + 2))
      }
    }
  }
  return points
}

export async function preparePdf(doc, options = {}, signal) {
  return withRenderRoot(doc, options, signal, async (root, size) => {
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true })
    const margin = 10
    const pageWidth = pdf.internal.pageSize.getWidth() - 2 * margin
    const pageHeight = pdf.internal.pageSize.getHeight() - 2 * margin
    const maxHeight = Math.floor(size.width * pageHeight / pageWidth)
    const slices = planPdfSlices(size.height, maxHeight, layoutBoundaries(root))
    if (!slices?.length) throw exportError('PDF_TOO_LONG', doc, 'The conversation exceeds the PDF page limit. Export smaller selections.', '对话超过 PDF 分页上限，请分批导出。')
    for (let index = 0; index < slices.length; index++) {
      assertActive(signal)
      const slice = slices[index]
      const canvas = await renderCanvas(root, size.width, slice.height, 1.7, slice.y)
      try {
        assertActive(signal)
        if (index) pdf.addPage()
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.94), 'JPEG', margin, margin, pageWidth, slice.height * pageWidth / size.width)
        options.onProgress?.((index + 1) / slices.length)
      } finally { canvas.width = canvas.height = 1 }
    }
    return pdf.output('blob')
  })
}

function textRun(value, styles = {}) { return new TextRun({ text: String(value ?? ''), ...styles }) }

function inlineRuns(tokens = [], style = {}) {
  return tokens.flatMap(token => {
    if (token.type === 'br') return [new TextRun({ break: 1 })]
    if (token.type === 'codespan') return [textRun(token.text, { ...style, font: 'Consolas' })]
    if (token.type === 'image') return [textRun(`[${token.text || 'Image'}]`, style)]
    const nested = { ...style, ...(token.type === 'strong' ? { bold: true } : {}), ...(token.type === 'em' ? { italics: true } : {}), ...(token.type === 'del' ? { strike: true } : {}) }
    if (token.tokens?.length) return inlineRuns(token.tokens, nested)
    return [textRun(token.text ?? token.raw, nested)]
  })
}

function docxBlocks(tokens) {
  const output = []
  for (const token of tokens) {
    switch (token.type) {
      case 'space': break
      case 'heading': {
        const levels = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6]
        output.push(new Paragraph({ heading: levels[Math.max(0, Math.min(5, token.depth - 1))], children: inlineRuns(token.tokens) }))
        break
      }
      case 'code':
        for (const line of token.text.split('\n')) output.push(new Paragraph({ children: [textRun(line, { font: 'Consolas', size: 20 })], spacing: { after: 0 } }))
        break
      case 'list':
        token.items.forEach((item, index) => output.push(new Paragraph({ children: [textRun(`${token.ordered ? `${Number(token.start || 1) + index}.` : '•'} ${plainBlocks(item.tokens ?? [])}`)], indent: { left: 360 } })))
        break
      case 'table':
        output.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [token.header, ...token.rows].map((row, index) => new TableRow({ tableHeader: index === 0, children: row.map(cell => new TableCell({ children: [new Paragraph({ children: inlineRuns(cell.tokens ?? [cell], { bold: index === 0 }) })] })) })) }))
        break
      case 'blockquote': output.push(new Paragraph({ children: [textRun(plainBlocks(token.tokens ?? []), { italics: true })], indent: { left: 360 } })); break
      default: output.push(new Paragraph({ children: token.tokens?.length ? inlineRuns(token.tokens) : [textRun(token.text ?? token.raw)], spacing: { after: 120 } }))
    }
  }
  return output
}

async function docxImage(attachment, signal) {
  if (!isSafeImage(attachment.dataUrl) || typeof Image !== 'function') return null
  const img = new Image()
  img.src = attachment.dataUrl
  await img.decode()
  assertActive(signal)
  const scale = Math.min(1, 500 / Math.max(img.naturalWidth, img.naturalHeight * .7))
  const width = Math.max(1, Math.round(img.naturalWidth * scale))
  const height = Math.max(1, Math.round(img.naturalHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return null
  context.drawImage(img, 0, 0, width, height)
  try {
    const blob = await canvasBlob(canvas)
    const data = new Uint8Array(await blob.arrayBuffer())
    return new ImageRun({ type: 'png', data, transformation: { width, height } })
  } finally { canvas.width = canvas.height = 1 }
}

/** Editable Word paragraphs and tables, with authorized image attachments. */
export async function prepareDocx(doc, options = {}, signal) {
  const labels = labelsOf(doc)
  const children = []
  if (options.includeTitle !== false) children.push(new Paragraph({ text: titleOf(doc), heading: HeadingLevel.TITLE }))
  for (const message of doc.messages ?? []) {
    assertActive(signal)
    if (message.omittedBefore > 0) children.push(new Paragraph({ children: [textRun(labels.omitted(message.omittedBefore), { italics: true, color: '687180' })], alignment: AlignmentType.CENTER }))
    const role = message.role === 'user' ? labels.user : labels.assistant
    const time = options.showTime ? timestamp(doc, message.time) : ''
    children.push(new Paragraph({ text: `${role}${time ? ` · ${time}` : ''}`, heading: HeadingLevel.HEADING_2 }))
    children.push(...docxBlocks(lex(message.text)))
    for (const attachment of message.attachments ?? []) {
      let image
      try { image = await docxImage(attachment, signal) }
      catch { assertActive(signal) }
      if (image) children.push(new Paragraph({ children: [image] }))
      children.push(new Paragraph({ children: [textRun(`[${attachmentLabel(attachment, labels)}]`, { italics: true, color: '687180' })] }))
    }
  }
  if (options.showWatermark !== false) children.push(new Paragraph({ children: [textRun(labels.watermark, { color: '687180', size: 18 })], alignment: AlignmentType.CENTER }))
  const document = new Document({ sections: [{ children }], title: options.includeTitle !== false ? titleOf(doc) : labels.title })
  assertActive(signal)
  const blob = await Packer.toBlob(document)
  assertActive(signal)
  return blob
}
