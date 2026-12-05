import fs from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'

const src = fs.readFileSync(process.argv[2], 'utf8')
const fn = src.match(/function subscriberTotalOf[\s\S]*?\n}\n/)[0]
const subscriberTotalOf = new Function(`${stripTypeScriptTypes(fn)}; return subscriberTotalOf`)()
for (const v of [undefined, null, '', ' ', '\t', '0', '588', 'abc', '0x10', '1e3', '12.5', '-5'])
  console.log(JSON.stringify(v), '->', subscriberTotalOf(v))
