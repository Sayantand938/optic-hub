// Keeps the UI on top of the core: only src/api.ts may import from src/core, and only the core may touch
// the stored records. Run by `npm run build`, so a shortcut around the API fails the build.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const src = new URL('../src/', import.meta.url).pathname
const files = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f)
  return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : []
})

const problems = []
for (const file of files(src)) {
  const rel = relative(src, file)
  if (rel.startsWith('core/') || rel === 'api.ts') continue
  const text = readFileSync(file, 'utf8')
  for (const m of text.matchAll(/from\s+['"]([^'"]+)['"]/g)) {
    if (/(^|\/)core(\/|$)/.test(m[1])) problems.push(`${rel}: imports ${m[1]} (use src/api.ts instead)`)
  }
  if (text.includes('optical-shop-data')) problems.push(`${rel}: touches the stored records (only src/core may)`)
  // Dialogs, files, printing and the clipboard differ in the desktop app: they go through src/platform.ts.
  if (rel !== 'platform.ts') {
    for (const [re, what] of [[/(?<![\w.])(?:window\.)?(alert|confirm|prompt)\(/g, 'a browser dialog'], [/window\.print\(|navigator\.clipboard|navigator\.share|createObjectURL|type="file"/g, 'a browser-only feature'], [/<a [^>]*href=\{?[`'"](tel|sms|mailto|https?):|target="_blank"/g, 'a link to another app (use <ExternalLink>)']]) {
      for (const m of text.matchAll(re)) {
        const line = text.slice(0, m.index).split('\n').length
        // A function of the page's own that happens to be called confirm() is fine.
        if (/function confirm|confirm\(\)\s*\{/.test(text.split('\n')[line - 1])) continue
        problems.push(`${rel}:${line}: uses ${what} (${m[0]}); use src/platform.ts`)
      }
    }
  }
}
if (problems.length) {
  console.error('The UI must reach the core only through src/api.ts, and the browser only through src/platform.ts:\n  ' + problems.join('\n  '))
  process.exit(1)
}
console.log('Boundary OK: core only through src/api.ts, browser-only features only through src/platform.ts')
