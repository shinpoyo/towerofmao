import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import sharp from 'sharp'
import { prepareAtlas } from './atlas.mjs'

const text = path => readFile(path, 'utf8')
const data = (mime, bytes) => `data:${mime};base64,${bytes.toString('base64')}`

async function bitmap(name) {
  const encoded = await sharp(`art/${name}.png`).webp({ quality: 95, alphaQuality: 100, effort: 5 }).toBuffer()
  return data('image/webp', encoded)
}

// The font comes in many small files, each with other characters.
async function fonts() {
  const root = 'node_modules/@fontsource/'
  const css = await text(root + 'dotgothic16/400.css')
  const faces = await Promise.all(css.match(/@font-face \{[^}]+\}/g).map(async rule => {
    const [url, path] = rule.match(/url\(\.\/(files\/[^)]+)\)/)
    const bytes = await readFile(root + 'dotgothic16/' + path)
    const ranges = [...rule.matchAll(/U\+([0-9A-F]+)(?:-([0-9A-F]+))?/gi)]
      .map(([, from, to = from]) => [parseInt(from, 16), parseInt(to, 16)])
    return {
      css: rule.replace(url, () => `url(${data('font/woff2', bytes)})`),
      holds: code => ranges.some(([from, to]) => code >= from && code <= to),
    }
  }))
  const digits = await readFile(root + 'jersey-10/files/jersey-10-latin-400-normal.woff2')
  return { faces, digits: `@font-face {font-family:Jersey;src:url(${data('font/woff2', digits)}) format('woff2');font-display:swap}` }
}

async function prepare() {
  const [twilight, aurora, dawn, atlas, type, dotLicense, jerseyLicense] = await Promise.all([
    bitmap('twilight'), bitmap('aurora'), bitmap('dawn'), prepareAtlas(), fonts(),
    text('node_modules/@fontsource/dotgothic16/LICENSE'), text('node_modules/@fontsource/jersey-10/LICENSE'),
  ])
  const music = data('audio/mpeg', await readFile('art/moonmarch.mp3'))
  return { twilight, aurora, dawn, atlas, music, type, licenses: dotLicense + '\n' + jerseyLicense }
}

// One self-contained classic script works under both file: and http:, including offline.
let staticFiles
export async function bundle() {
  staticFiles ??= prepare()
  const [base, css, progression, rewards, js, assets] = await Promise.all([
    text('src/shell.html'), text('src/style.css'), text('src/progression.css'), text('src/rewards.css'),
    build({
      entryPoints: ['src/main.ts'], target: 'es2020', format: 'iife', bundle: true, write: false,
      minify: true, legalComments: 'none', charset: 'utf8',
    }), staticFiles,
  ])
  const script = js.outputFiles[0].text
  // Whatever the game can show stands somewhere in its sources. The page only carries the files that it needs for that.
  const letters = [...new Set([base, css, progression, rewards, script].join('').replace(/\s/g, ''))].map(c => c.codePointAt(0))
  const { digits, faces } = assets.type
  const fontCss = [digits, ...faces.filter(face => letters.some(face.holds)).map(face => face.css)].join('\n')
  const styles = css.replace('TWILIGHT_URL', assets.twilight).replace('AURORA_URL', assets.aurora).replace('DAWN_URL', assets.dawn)
  const content = base.replace('/* STYLES */', () => [fontCss, styles, progression, rewards].join('\n'))
    .replace('ATLAS_URL', data('image/webp', assets.atlas.image))
    .replace('/* SCRIPTS */', () => `const SPRITE_RECTS=${JSON.stringify(assets.atlas.rects)},MUSIC='${assets.music}';\n` + script)
    .replace('<!-- LICENSES -->', () => `<!-- ${assets.licenses.replaceAll('--','—')} -->`)
  await writeFile('index.html', content)
  console.log(`index.html  ${(Buffer.byteLength(content) / 1048576).toFixed(2)} MiB`)
}

if (process.argv[1] && resolve(process.argv[1]) === resolve('scripts/build.mjs')) await bundle()
