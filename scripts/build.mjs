import { build } from 'esbuild'
import { readFile, writeFile, readdir } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))

// DSH supplies React through its client module table. All export libraries are
// bundled so a Git installation can activate the checked-in client artifact.
const result = await build({
  absWorkingDir: root,
  entryPoints: ['src/client.jsx'],
  bundle: true,
  platform: 'browser',
  target: ['chrome120', 'safari17'],
  format: 'cjs',
  external: ['react', 'react-dom'],
  minify: true,
  legalComments: 'eof',
  metafile: true,
  write: false,
  outfile: 'client.js',
})

if (result.outputFiles.length !== 1) {
  throw new Error('The dynamically loaded client must be one JavaScript file.')
}

const code = result.outputFiles[0].text
const bundle = `/* ChatSnap ${pkg.version} - generated via npm run build. */\n` +
  `window.__ModuleLoader__.load({ id: ${JSON.stringify(pkg.name)}, factory(require) {\n` +
  `const module = { exports: {} };\nconst exports = module.exports;\n` +
  code + `\nreturn module.exports;\n} });\n`

await writeFile(join(root, 'client.js'), bundle, 'utf8')

// Capture the license notices of the packages whose code made it into the
// artifact, including transitive dependencies. Keep the generated notices in Git.
const packageDirs = new Set()
for (const input of Object.keys(result.metafile.inputs)) {
  const parts = input.replaceAll('\\', '/').split('/')
  const index = parts.lastIndexOf('node_modules')
  if (index === -1) continue
  const end = parts[index + 1].startsWith('@') ? index + 3 : index + 2
  packageDirs.add(resolve(root, ...parts.slice(0, end)))
}

const notices = [
  `ChatSnap ${pkg.version} — third-party notices`,
  'This file is generated from the dependencies included in client.js. React is provided by DSH.',
]
for (const dir of [...packageDirs].sort()) {
  const manifest = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'))
  notices.push(`\n${manifest.name}@${manifest.version} — ${manifest.license ?? 'See notice below'}`)
  const names = (await readdir(dir)).filter(name => /^(license|licence|notice|copying)(\.|$)/i.test(name)).sort()
  for (const name of names) {
    const notice = (await readFile(join(dir, name), 'utf8')).replace(/\r\n/g, '\n')
    notices.push(`\n${name}\n${notice}`)
  }
}
await writeFile(join(root, 'THIRD_PARTY_NOTICES.txt'), notices.join('\n').trimEnd() + '\n', 'utf8')
console.log(`Built ChatSnap ${pkg.version} (${Math.round(Buffer.byteLength(bundle) / 1024)} KiB).`)
