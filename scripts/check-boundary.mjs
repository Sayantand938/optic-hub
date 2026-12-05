// Keeps the code in its layers, with src/api.ts as the one way between them:
//
//   src/ui/       the screens. May import src/api.ts, src/types.ts, src/utils.ts and each other, nothing else of ours,
//                 and never Tauri or browser storage, dialogs, files, printing or the clipboard directly.
//   src/api.ts    the single entry point: the only file that imports src/core and src/backend.
//   src/core/     business rules and records. Pure TypeScript: no UI, no Tauri, no browser.
//   src/backend/  storage (SQLite through Tauri, or the browser's) and the machine's features.
//
// Run by `npm run build` and CI, so a shortcut around the API fails the build.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

const src = new URL('../src/', import.meta.url).pathname
const files = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f)
  return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : []
})

const layerOf = (rel) => rel.startsWith('ui/') ? 'ui' : rel.startsWith('core/') ? 'core' : rel.startsWith('backend/') ? 'backend'
  : rel.replace(/\.tsx?$/, '')

/** Which of our layers each layer may import (packages are checked separately). */
const ALLOWED = {
  ui: ['ui', 'api', 'types', 'utils'],
  main: ['ui', 'api'],
  api: ['core', 'backend', 'types'],
  core: ['core', 'types', 'utils'],
  backend: ['backend', 'core', 'types'],
  types: [],
  utils: ['types'],
}

const BROWSER_ONLY = [
  [/(?<![\w.]|function )(?:window\.)?(alert|confirm|prompt)\(/g, 'a browser dialog (use ask/tell from ui/feedback.tsx)'],
  [/window\.print\(|window\.open\(|navigator\.clipboard|navigator\.share|createObjectURL|type="file"/g, 'a browser-only feature (use api.system)'],
  [/\b(localStorage|sessionStorage|indexedDB)\b/g, 'browser storage (use api.prefs or the records through api)'],
  [/<a [^>]*href=\{?[`'"](tel|sms|mailto|https?):|target="_blank"/g, 'a link to another app (use <ExternalLink>)'],
]

const problems = []
for (const file of files(src)) {
  const rel = relative(src, file)
  const layer = layerOf(rel)
  const text = readFileSync(file, 'utf8')
  const lineOf = (index) => text.slice(0, index).split('\n').length

  for (const m of text.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
    const spec = m[1]
    if (spec.startsWith('.')) {
      const target = relative(src, resolve(dirname(file), spec))
      if (target.startsWith('..')) continue // assets outside src (none today)
      const to = layerOf(target)
      if (!(ALLOWED[layer] ?? []).includes(to) && !target.endsWith('.css'))
        problems.push(`${rel}:${lineOf(m.index)}: the ${layer} layer may not import ${spec} (${to})`)
    } else if (spec.startsWith('@tauri-apps/') && layer !== 'backend') {
      problems.push(`${rel}:${lineOf(m.index)}: imports ${spec}; only src/backend talks to Tauri (reach it through src/api.ts)`)
    }
  }

  if (layer === 'ui' || layer === 'core' || layer === 'main') {
    // Comments may mention these freely; blank them out (keeping line numbers) before looking.
    const code = text.replace(/\/\*[\s\S]*?\*\/|(?<![:'"`])\/\/.*$/gm, (c) => c.replace(/[^\n]/g, ' '))
    for (const [re, what] of BROWSER_ONLY) {
      for (const m of code.matchAll(re)) {
        problems.push(`${rel}:${lineOf(m.index)}: uses ${what}: ${m[0]}`)
      }
    }
  }
  if (layer === 'core' && /\b(window|document)\./.test(text)) problems.push(`${rel}: the core must not touch window or document`)
}

if (problems.length) {
  console.error('Layer boundaries broken (see scripts/check-boundary.mjs):\n  ' + problems.join('\n  '))
  process.exit(1)
}
console.log('Boundary OK: ui → api.ts → core / backend')
