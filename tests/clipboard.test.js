import test from 'node:test'
import assert from 'node:assert/strict'
import { writePngNow, writeRichNow, writeTextNow, makeFilename } from '../src/clipboard.js'
import { normalizePreferences } from '../src/preferences.js'

test('PNG clipboard writes a promised payload synchronously in the initiating click', async () => {
  const calls = []
  class ClipboardItem {
    constructor(data) { this.data = data }
    static supports(type) { return type === 'image/png' }
  }
  const environment = { ClipboardItem, navigator: { clipboard: {
    write(items) { calls.push(items); return Promise.all(Object.values(items[0].data)) },
  } } }
  let finish
  const payload = new Promise(resolve => { finish = resolve })
  const written = writePngNow(payload, environment)
  assert.equal(calls.length, 1)
  assert.equal(calls[0][0].data['image/png'], payload)
  finish(new Blob(['png'], { type: 'image/png' }))
  await written
})

test('rich clipboard provides an explicit plain-text alternative', async () => {
  let data
  class ClipboardItem { constructor(payload) { data = payload } }
  const environment = { ClipboardItem, navigator: { clipboard: { write: () => Promise.resolve() } } }
  const { promise, fallback } = writeRichNow(Promise.resolve(new Blob(['<p>Hi</p>'], { type: 'text/html' })), 'Hi', null, environment)
  assert.equal(fallback, false)
  assert.equal(await data['text/plain'].text(), 'Hi')
  assert.equal(await (await data['text/html']).text(), '<p>Hi</p>')
  await promise
})

test('unsupported rich-text clipboard uses the text API, with honest status', async () => {
  let copied
  const environment = { navigator: { clipboard: { writeText(value) { copied = value; return Promise.resolve() } } } }
  const result = writeRichNow(Promise.resolve(new Blob()), 'plain', null, environment)
  assert.equal(result.fallback, true)
  assert.equal(copied, 'plain')
  await result.promise
  await assert.rejects(writePngNow(Promise.resolve(new Blob()), environment))
  await assert.rejects(writeTextNow('x', null, {}))
})

test('file names are safe and preferences contain no message data', () => {
  const file = makeFilename('pdf', 'A/B:C*?', new Date(2026, 0, 2, 3, 4, 5))
  assert.equal(file, 'A_B_C__-20260102-030405.pdf')
  const preferences = normalizePreferences({ copyFormat: 'pdf', theme: 'dark', title: 'secret', messages: ['secret'], showTime: true })
  assert.equal(preferences.copyFormat, 'png')
  assert.equal(preferences.rememberFormat, false)
  assert.equal(preferences.theme, 'dark')
  assert.equal(preferences.showTime, true)
  assert.equal(preferences.title, undefined)
  assert.equal(preferences.messages, undefined)
})
