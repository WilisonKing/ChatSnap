// Adapt the DSH 0.3 Chat projection, using durable message identities and the
// projection's presentation order. Never export the raw Session event log.
const nodeCache = new WeakMap()
const snapshotCache = new WeakMap()
const EMPTY = Object.freeze([])
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp'])

export function attachmentName(value) {
  if (typeof value !== 'string') return undefined
  const name = value.split(/[\\/]/).pop()?.replace(/[\u0000-\u001f\u007f]/g, '').trim()
  return name ? name.slice(0, 240) : undefined
}

function extractAttachment(part, type) {
  const ref = part.attachment
  if (!ref || typeof ref.attachmentId !== 'string') return null
  if (type === 'image' && !IMAGE_TYPES.has(ref.mediaType)) return null
  return { type, name: attachmentName(ref.name), ...(type === 'image' ? { ref } : {}) }
}

function turnOf(node, data) {
  const turn = data.turn ?? node.location?.turn?.turn
  return Number.isFinite(turn) ? turn : undefined
}

function normalizeNode(node) {
  if (!node || node.visibility !== 'visible') return null
  const data = node.data
  if (!data) return null
  let id, role, text, time
  const attachments = []
  if (node.kind === 'user' || node.kind === 'steering') {
    if (typeof data.messageId !== 'string' || data.source?.kind !== 'user') return null
    id = data.messageId
    role = 'user'
    time = data.time
    const content = Array.isArray(data.content) ? data.content : EMPTY
    text = content.filter(part => part?.type === 'text' && typeof part.text === 'string')
      .map(part => part.text).join('')
    for (const part of content) {
      if (part?.type !== 'image' && part?.type !== 'file') continue
      const attachment = extractAttachment(part, part.type)
      if (attachment) attachments.push(attachment)
    }
  } else if (node.kind === 'assistant-step') {
    const final = data.finalNode
    if (data.status !== 'settled' || !final || final.interrupted || typeof final.messageId !== 'string') return null
    id = final.messageId
    role = 'assistant'
    time = final.time
    const blocks = Array.isArray(final.blocks) ? final.blocks : EMPTY
    text = blocks.filter(block => block?.kind === 'text' && typeof block.text === 'string')
      .map(block => block.text).join('\n\n')
    for (const block of blocks) {
      if (block?.kind !== 'image') continue
      const attachment = extractAttachment(block, 'image')
      if (attachment) attachments.push(attachment)
    }
  } else {
    return null
  }
  if (!id || (!text.trim() && attachments.length === 0)) return null
  return {
    id, role, text,
    time: Number.isFinite(time) ? time : undefined,
    turn: turnOf(node, data),
    attachments,
  }
}

function cachedNode(node) {
  if (!node || typeof node !== 'object') return null
  if (!nodeCache.has(node)) nodeCache.set(node, normalizeNode(node))
  return nodeCache.get(node)
}

/** Ordered shareable messages from the current, loaded Chat projection. */
export function getShareMessages(snapshot) {
  if (!snapshot || !Array.isArray(snapshot.order) || typeof snapshot.nodes?.get !== 'function') return EMPTY
  const cached = snapshotCache.get(snapshot)
  if (cached) return cached.messages
  const messages = []
  const byId = new Map()
  for (const key of snapshot.order) {
    const message = cachedNode(snapshot.nodes.get(key))
    if (!message || byId.has(message.id)) continue
    messages.push(message)
    byId.set(message.id, message)
  }
  snapshotCache.set(snapshot, { messages, byId })
  return messages
}

export function getShareMessage(snapshot, id) {
  getShareMessages(snapshot)
  return snapshotCache.get(snapshot)?.byId.get(id) ?? null
}

/** Each mounted selector reuses its last array when unrelated nodes change. */
export function createMessageSelector() {
  let previous = EMPTY
  return snapshot => {
    const messages = getShareMessages(snapshot)
    if (messages.length === previous.length && messages.every((message, index) => message === previous[index])) {
      return previous
    }
    previous = messages
    return messages
  }
}

export function selectMessages(messages, selectedIds) {
  let lastIndex = -1
  const selected = []
  messages.forEach((message, index) => {
    if (!selectedIds.has(message.id)) return
    const gap = lastIndex < 0 ? 0 : index - lastIndex - 1
    selected.push({ ...message, omittedBefore: gap })
    lastIndex = index
  })
  return selected
}

export function toggleSelection(selectedIds, id) {
  const next = new Set(selectedIds)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  return next
}

export function selectRange(messages, selectedIds, from, to) {
  const start = messages.findIndex(message => message.id === from)
  const end = messages.findIndex(message => message.id === to)
  if (start < 0 || end < 0) return toggleSelection(selectedIds, to)
  const next = new Set(selectedIds)
  for (let i = Math.min(start, end); i <= Math.max(start, end); i++) next.add(messages[i].id)
  return next
}

export function selectTurn(messages, selectedIds, anchor) {
  const next = new Set(selectedIds)
  const turn = messages.find(message => message.id === anchor)?.turn
  if (turn === undefined) return next
  for (const message of messages) if (message.turn === turn) next.add(message.id)
  return next
}

const MAX_IMAGE_BYTES = 8 * 1024 * 1024
const MAX_TOTAL_BYTES = 24 * 1024 * 1024
const MAX_IMAGE_PIXELS = 24_000_000

function checkAbort(signal) {
  if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError')
}

function encodedImage(data, mediaType) {
  let binary = ''
  for (let offset = 0; offset < data.length; offset += 0x6000) {
    binary += String.fromCharCode(...data.subarray(offset, offset + 0x6000))
  }
  return `data:${mediaType};base64,${btoa(binary)}`
}

/** Resolve only explicitly selected, Session-authorized durable images. */
export async function hydrateShareMessages(ctx, sessionId, selected, { signal, includeImages = true } = {}) {
  const binding = ctx.sessions.binding(sessionId)
  const warnings = []
  const messages = []
  const cache = new Map()
  let total = 0
  for (const message of selected) {
    checkAbort(signal)
    const attachments = []
    for (const attachment of message.attachments ?? EMPTY) {
      checkAbort(signal)
      const item = { type: attachment.type, name: attachment.name }
      attachments.push(item)
      if (attachment.type !== 'image' || !includeImages) continue
      const ref = attachment.ref
      if (!ref) continue
      const id = ref.attachmentId
      const warning = code => warnings.push({ messageId: message.id, name: item.name, code })
      if (cache.has(id)) {
        const cached = cache.get(id)
        if (cached) item.dataUrl = cached
        else warning('unavailable')
        continue
      }
      if (!IMAGE_TYPES.has(ref.mediaType) || !Number.isFinite(ref.bytes) || ref.bytes < 1 ||
          ref.bytes > MAX_IMAGE_BYTES || ref.bytes + total > MAX_TOTAL_BYTES ||
          !Number.isFinite(ref.width * ref.height) || ref.width * ref.height > MAX_IMAGE_PIXELS) {
        warning('limit')
        cache.set(id, null)
        continue
      }
      if (!binding || ctx.sessions.binding(sessionId) !== binding) {
        warning('unavailable')
        continue
      }
      try {
        const result = await binding.session.readAttachment(ref)
        checkAbort(signal)
        if (ctx.sessions.binding(sessionId) !== binding) throw new Error('Session closed')
        const value = result?.ok ? result.value : undefined
        const data = value?.data
        const mediaType = value?.attachment?.mediaType
        if (!(data instanceof Uint8Array) || !IMAGE_TYPES.has(mediaType) || !data.length ||
            data.length > MAX_IMAGE_BYTES || total + data.length > MAX_TOTAL_BYTES) {
          throw new Error('Image unavailable')
        }
        item.dataUrl = encodedImage(data, mediaType)
        total += data.length
        cache.set(id, item.dataUrl)
      } catch (error) {
        checkAbort(signal)
        cache.set(id, null)
        warning('unavailable')
      }
    }
    // Leave durable references, turn coordinates and storage identifiers in DSH.
    messages.push({
      id: message.id, role: message.role, text: message.text, time: message.time,
      omittedBefore: message.omittedBefore ?? 0, attachments,
    })
  }
  return { messages, warnings }
}
