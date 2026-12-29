import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync } from 'node:fs'

execFileSync(process.execPath, ['scripts/build.mjs'], { stdio: 'inherit' })
mkdirSync('dist', { recursive: true })
copyFileSync('index.html', 'dist/index.html')
