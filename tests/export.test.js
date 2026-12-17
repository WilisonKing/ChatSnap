import test from 'node:test'
import assert from 'node:assert/strict'
import { createShareHtml, createRichHtml, serialize, plainMarkdown, isSafeImage, planPngSize, planPdfSlices, prepareDocx, preparePng } from '../src/export.js'

const conversation = {
  title: '技术讨论', locale: 'zh', messages: [
    { id: 'internal-user-id', role: 'user', text: '**你好**，请分析。', time: 1700000000000, attachments: [] },
    { id: 'internal-assistant-id', role: 'assistant', text: '## 结果\n\n| 项目 | 值 |\n| --- | --- |\n| 中文 | 1 |\n\n```js\nconsole.log("你好");\n```', omittedBefore: 2, attachments: [{ type: 'file', name: 'report.txt' }] },
  ],
}

test('plain text and Markdown preserve selected content and distinguish styles', () => {
  const plain = serialize(conversation, 'text', { showWatermark: false })
  const markdown = serialize(conversation, 'markdown', { showWatermark: false })
  assert.match(plain, /你好，请分析。/)
  assert.doesNotMatch(plain, /\*\*你好\*\*/)
  assert.match(markdown, /\*\*你好\*\*/)
  assert.match(markdown, /```js/)
  assert.match(markdown, /中间省略 2 条消息/)
  assert.match(plain, /report\.txt/)
  assert.equal(plainMarkdown('**bold** and `code`'), 'bold and code')
})

test('share preview retains Markdown layout and safely handles injected HTML and URLs', () => {
  const doc = { ...conversation, title: '<script>evil()</script>', messages: [...conversation.messages,
    { id: 'bad', role: 'user', text: '<img src=x onerror=alert(1)>\n\n<script>alert(1)</script>\n\n![remote](https://example.test/secret.png)\n\n[click](javascript:alert(1))\n\n<iframe src="https://example.test"></iframe>' }] }
  const html = createShareHtml(doc, { theme: 'dark' })
  assert.match(html, /<table /)
  assert.match(html, /<pre /)
  assert.match(html, /中文/)
  assert.match(html, /&lt;script&gt;/)
  assert.doesNotMatch(html, /<script\b|<iframe\b|<img\b|href="javascript:/i)
  assert.doesNotMatch(html, /https:\/\/example\.test\/secret\.png/)
  assert.match(createRichHtml(doc), /max-width:100%;padding:/)
  const file = serialize(doc, 'html')
  assert.match(file, /Content-Security-Policy/)
  assert.match(file, /img-src data:/)
})

test('only raster data URLs are embedded; JSON strips durable internal identifiers', () => {
  const doc = { locale: 'en', title: 'Example', messages: [{ id: 'secret-id', role: 'user', text: 'Hi', time: 1700000000000, attachments: [
    { type: 'image', name: 'a', dataUrl: 'data:image/png;base64,AQID' },
    { type: 'image', name: 'bad', dataUrl: 'data:image/svg+xml;base64,PHN2Zz4=' },
    { type: 'image', name: 'external', dataUrl: 'https://example.test/image.png' },
  ] }] }
  const html = createShareHtml(doc)
  assert.equal((html.match(/<img\b/g) ?? []).length, 1)
  assert.equal(isSafeImage('data:image/png;base64,AQID'), true)
  assert.equal(isSafeImage('data:image/svg+xml;base64,PHN2Zz4='), false)
  const json = JSON.parse(serialize(doc, 'json', { includeTitle: false }))
  assert.equal(json.title, undefined)
  assert.equal(json.messages[0].id, undefined)
  assert.equal(json.messages[0].time, undefined)
  assert.equal(json.messages[0].attachments[1].dataUrl, undefined)
  assert.equal(json.messages[0].attachments[0].dataUrl, 'data:image/png;base64,AQID')
})

test('PNG and PDF sizing is bounded with contiguous pages', () => {
  const size = planPngSize(820, 2000, 2)
  assert.deepEqual(size, { scale: 2, width: 1640, height: 4000 })
  const tall = planPngSize(820, 12000, 2)
  assert.ok(tall.scale >= 1 && tall.width * tall.height <= 24_000_000)
  assert.equal(planPngSize(820, 60000), null)
  const pages = planPdfSlices(2500, 1000, [900, 1750])
  assert.deepEqual(pages, [{ y: 0, height: 900 }, { y: 900, height: 850 }, { y: 1750, height: 750 }])
  assert.equal(planPdfSlices(1000000, 100), null)
})

test('Word generation creates an actual DOCX ZIP', async () => {
  const blob = await prepareDocx(conversation, { showWatermark: false })
  const bytes = new Uint8Array(await blob.arrayBuffer())
  assert.ok(bytes.length > 1000)
  assert.deepEqual([...bytes.slice(0, 4)], [0x50, 0x4b, 0x03, 0x04])
  // Office package filenames are present in the ZIP's central directory.
  assert.ok(new TextDecoder().decode(bytes).includes('word/document.xml'))
})

test('PNG generation reports an unavailable layout rather than exporting empty content', async () => {
  await assert.rejects(preparePng(conversation, {}), { code: 'EXPORT_MOUNT_REQUIRED' })
})
