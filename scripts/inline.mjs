import { readFile, mkdir, writeFile } from 'node:fs/promises'

// Run the same standalone game in a fixed-height viewport for an embedded play session.
// Separate keys avoid writing a demo save into a regular browser run.
const game = (await readFile('index.html', 'utf8')).replaceAll('mao.tower.progress.v1','mao.tower.inline.v1')
const encoded = game.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;')
const preview = `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><title>転生スライムの逆襲</title>
<style>
body { margin: 0; }
main { padding: 16px; background: var(--card); border-radius: var(--radius); }
iframe { border: 0; display: block; width: 100%; height: 792px; border-radius: var(--radius); }
@media(max-width: 480px) { main { padding: 0; background: transparent; } }
</style></head>
<body><main><iframe title="転生スライムの逆襲" srcdoc="${encoded}"></iframe></main></body></html>`
await mkdir('output',{recursive:true})
await writeFile('output/play.html',preview)
