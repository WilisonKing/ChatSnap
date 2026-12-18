import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Script } from 'node:vm'
import assert from 'node:assert/strict'

const root = fileURLToPath(new URL('..', import.meta.url))
const read = name => readFile(join(root, name), 'utf8')
const pkg = JSON.parse(await read('package.json'))
const lock = JSON.parse(await read('package-lock.json'))
assert.match(pkg.version, /^\d+\.\d+\.\d+$/)
assert.equal(lock.name, pkg.name)
assert.equal(lock.version, pkg.version)
assert.equal(lock.packages[''].name, pkg.name)
assert.equal(lock.packages[''].version, pkg.version)
assert.equal(pkg.publishConfig?.access, 'public')
assert.equal(pkg.publishConfig?.registry, 'https://registry.npmjs.org/')
assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
assert.equal(pkg.dsh.client.platform, 'web')
assert.equal(pkg.exports['./client'], './client.js')
assert.equal(pkg.engines.dsh, '^0.3.0-rc.1')
assert.equal(pkg.scripts?.prepare, undefined)
assert.equal(Object.keys(pkg.dependencies ?? {}).length, 0)
for (const file of ['index.js', 'client.js', 'cordis.patch.yml', 'locale/en.json', 'locale/zh.json', 'icon.svg', 'README.md', 'README.zh-CN.md', 'CHANGELOG.md', 'LICENSE', 'THIRD_PARTY_NOTICES.txt']) {
  assert.ok((await stat(join(root, file))).size > 0, `${file} must be distributable`)
}
for (const locale of ['en', 'zh']) {
  const json = JSON.parse(await read(`locale/${locale}.json`))
  assert.ok(json.meta.title && json.meta.description)
}
const icon = await read('icon.svg')
assert.match(icon, /^<svg\s/)
assert.ok(Buffer.byteLength(icon) <= 256 * 1024)
assert.doesNotMatch(icon, /<script\b|<foreignObject\b|<image\b|\son\w+=/i)
const client = await read('client.js')
assert.ok(client.includes(`ChatSnap ${pkg.version}`))
assert.ok(client.includes(`window.__ModuleLoader__.load({ id: ${JSON.stringify(pkg.name)}`))
new Script(client, { filename: 'client.js' })
const patch = await read('cordis.patch.yml')
assert.ok(patch.includes(`name: '${pkg.name}'`))
console.log(`Bundle manifest, client syntax, icon and localized resources verified for ${pkg.name}@${pkg.version}.`)
