import test from 'node:test'
import assert from 'node:assert/strict'
import { getShareMessages, getShareMessage, createMessageSelector, selectMessages, selectRange, selectTurn, hydrateShareMessages } from '../src/messages.js'
import { createSelectionStore } from '../src/selection.js'

const ref = { attachmentId: 'image-1', mediaType: 'image/png', bytes: 4, width: 2, height: 2, name: 'C:\\private\\photo.png' }
const visible = (kind, data, turn = 1) => ({ kind, data, visibility: 'visible', location: { kind: 'turn', turn: { turn } } })
const user = (id, text, turn = 1, extra = []) => visible('user', { messageId: id, source: { kind: 'user' }, time: 1234, content: [{ type: 'text', text }, ...extra] }, turn)
const answer = (id, text, turn = 1, extras = []) => visible('assistant-step', { status: 'settled', turn, finalNode: { messageId: id, time: 5678, blocks: [{ kind: 'reasoning', text: 'hidden thought' }, { kind: 'text', text }, ...extras] } }, turn)
function snapshot(nodes) {
  const map = new Map(nodes.map((node, index) => [String(index), node]))
  return { order: [...map.keys()], nodes: map }
}

test('extracts only finalized, visible public messages in Chat order', () => {
  const a = user('u1', '你好', 1, [{ type: 'image', attachment: ref }, { type: 'file', attachment: { attachmentId: 'file', name: 'C:\\secret\\data.csv' } }])
  const b = answer('a1', '你好！', 1, [{ kind: 'tool-call', name: 'private-tool', argsRaw: 'secret' }])
  const nodes = [a, visible('system-prompt', { text: 'secret' }), visible('tool-call', { text: 'tool' }),
    b, { ...user('hidden', 'not visible'), visibility: 'hidden' },
    visible('user', { messageId: 'context', source: { kind: 'system' }, content: [{ type: 'text', text: 'system' }] }),
    { ...answer('stream', 'unfinished'), data: { ...answer('stream', 'unfinished').data, status: 'running' } },
    visible('assistant-step', { status: 'settled', finalNode: { messageId: 'interrupted', interrupted: true, blocks: [{ kind: 'text', text: 'prefix' }] } }),
    answer('reasoning-only', ''), user('empty', ' '), a,
  ]
  const source = snapshot(nodes)
  const messages = getShareMessages(source)
  assert.deepEqual(messages.map(message => message.id), ['u1', 'a1'])
  assert.equal(messages[1].text, '你好！')
  assert.equal(messages[0].attachments[0].name, 'photo.png')
  assert.equal(messages[0].attachments[1].name, 'data.csv')
  assert.equal(getShareMessage(source, 'a1'), messages[1])
  assert.equal(getShareMessage(source, 'stream'), null)
})

test('selector reuses the message array when unrelated nodes change', () => {
  const a = user('u', 'Question')
  const b = answer('a', 'Reply')
  const selector = createMessageSelector()
  const first = selector(snapshot([a, b]))
  assert.equal(selector(snapshot([a, visible('tool-call', {}), b])), first)
})

test('noncontiguous selections preserve order and omitted counts', () => {
  const messages = getShareMessages(snapshot([user('1', 'a'), answer('2', 'b'), user('3', 'c', 2), answer('4', 'd', 2)]))
  assert.deepEqual(selectMessages(messages, new Set(['4', '1'])).map(item => [item.id, item.omittedBefore]), [['1', 0], ['4', 2]])
  assert.deepEqual([...selectRange(messages, new Set(), '4', '2')], ['2', '3', '4'])
  assert.deepEqual([...selectTurn(messages, new Set(), '3')], ['3', '4'])
})

test('selection store isolates sessions and notifies changes', () => {
  const store = createSelectionStore()
  const messages = getShareMessages(snapshot([user('a', 'a'), answer('b', 'b'), user('c', 'c', 2)]))
  let notifications = 0
  const dispose = store.subscribe('session-a', () => notifications++)
  store.toggle('session-a', 'a', messages)
  store.toggle('session-a', 'c', messages, true)
  assert.deepEqual([...store.get('session-a').selected], ['a', 'b', 'c'])
  assert.equal(store.get('session-b').active, false)
  store.close('session-a')
  assert.equal(store.get('session-a').selected.size, 0)
  assert.equal(notifications, 3)
  dispose()
})

test('an active export locks selection until its own job finishes', () => {
  const store = createSelectionStore()
  const messages = getShareMessages(snapshot([user('a', 'a'), answer('b', 'b')]))
  store.toggle('session', 'a', messages)
  const first = {}
  const second = {}
  assert.equal(store.begin('session', first), true)
  assert.equal(store.begin('session', second), false)
  store.toggle('session', 'b', messages)
  store.clear('session')
  store.close('session')
  store.end('session', second)
  assert.deepEqual([...store.get('session').selected], ['a'])
  assert.equal(store.get('session').job, first)
  store.end('session', first)
  store.toggle('session', 'b', messages)
  assert.deepEqual([...store.get('session').selected], ['a', 'b'])
  store.keepLoaded('session', [messages[1]])
  assert.deepEqual([...store.get('session').selected], ['b'])
})

test('attachment hydration reads only selected references and strips identifiers', async () => {
  const messages = getShareMessages(snapshot([user('u', 'A', 1, [{ type: 'image', attachment: ref }]), user('unselected', 'B', 2, [{ type: 'image', attachment: { ...ref, attachmentId: 'other' } }])]))
  const reads = []
  const binding = { session: { async readAttachment(value) {
    reads.push(value.attachmentId)
    return { ok: true, value: { attachment: value, data: new Uint8Array([1, 2, 3, 4]) } }
  } } }
  const ctx = { sessions: { binding: () => binding } }
  const { messages: hydrated, warnings } = await hydrateShareMessages(ctx, 'session', selectMessages(messages, new Set(['u'])))
  assert.deepEqual(reads, ['image-1'])
  assert.deepEqual(warnings, [])
  assert.equal(hydrated[0].attachments[0].dataUrl, 'data:image/png;base64,AQIDBA==')
  assert.equal(hydrated[0].attachments[0].ref, undefined)
  assert.equal(hydrated[0].turn, undefined)
  assert.equal(hydrated[0].attachments[0].name, 'photo.png')
})

test('image limits, disabled images and cancellation avoid attachment reads', async () => {
  let reads = 0
  const binding = { session: { async readAttachment() { reads++; return { ok: false } } } }
  const ctx = { sessions: { binding: () => binding } }
  const message = user('u', '', 1, [{ type: 'image', attachment: { ...ref, bytes: 10_000_000 } }])
  const messages = getShareMessages(snapshot([message]))
  const limited = await hydrateShareMessages(ctx, 'session', messages)
  assert.equal(limited.warnings[0].code, 'limit')
  const disabled = await hydrateShareMessages(ctx, 'session', messages, { includeImages: false })
  assert.equal(disabled.warnings.length, 0)
  assert.equal(reads, 0)
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(hydrateShareMessages(ctx, 'session', messages, { signal: controller.signal }), { name: 'AbortError' })
})
