// Fails when a source file contains a non-ASCII character. Symbols the interface
// shows are written as escapes in src/ui/glyphs.ts.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const roots = ['src', 'games', 'public', 'index.html', 'vite.config.ts']

function* files(path: string): Generator<string> {
  if (statSync(path).isDirectory()) {
    for (const entry of readdirSync(path)) yield* files(join(path, entry))
  } else {
    yield path
  }
}

let found = 0
for (const root of roots) {
  for (const file of files(root)) {
    readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        if (/[^\t\n\r\x20-\x7e]/.test(line)) {
          console.error(`${file}:${i + 1}: ${line.trim()}`)
          found++
        }
      })
  }
}
if (found) {
  console.error(`${found} line(s) with non-ASCII characters`)
  process.exit(1)
}
