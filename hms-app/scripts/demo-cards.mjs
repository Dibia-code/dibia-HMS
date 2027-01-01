// Run only when packaging the isolated browser demo.
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { cardSvg } from '../src/features/stations/card.js'

const logo = await readFile(new URL('../src/features/care/dibia-white.svg', import.meta.url), 'utf8')
for (const tap of [false, true]) {
  const name = tap ? 'contactless' : 'printed'
  await writeFile(join(process.argv[2], 'sample-' + name + '.svg'), cardSvg(tap, logo))
}
