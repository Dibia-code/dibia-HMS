// Run only when packaging the isolated browser demo.
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { cardSvg } from '../src/features/stations/card.js'

const logo = await readFile(new URL('../src/features/care/dibia-white.svg', import.meta.url), 'utf8')
for (const tap of [false, true]) {
  const name = tap ? 'contactless' : 'printed'
  await writeFile(join(process.argv[2], 'sample-' + name + '.svg'), cardSvg(tap, logo))
}

import { signSvg } from '../src/features/stations/sign.js'
import { places } from '../src/features/stations/links.js'
for(const place of [...places,'Bed']){
  const svg=signSvg('https://dibia-workflow-review.dibia-pilot.pages.dev',place,place==='Bed'?'West / 12':'1',logo)
  await writeFile(join(process.argv[2],'station-'+place.toLowerCase()+'.svg'),svg)
}
