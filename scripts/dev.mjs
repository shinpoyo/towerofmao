import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { watch } from 'node:fs'
import { bundle } from './build.mjs'

await bundle()
let timer
watch('src', { recursive: true }, () => {
  clearTimeout(timer)
  timer = setTimeout(() => bundle().catch(console.error), 150)
})
const port = Number(process.env.PORT || 5173)
createServer(async (req, res) => {
  const path = req.url.split('?')[0]
  if (path !== '/' && path !== '/index.html') {
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' })
  res.end(await readFile('index.html'))
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`))
