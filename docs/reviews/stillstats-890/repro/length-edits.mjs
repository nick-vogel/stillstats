import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { connect, delay } from '../../../../apps/site/test/screenshot/devtools.ts'
import {
  browserSocketUrl,
  launchChrome,
} from '../../../../apps/site/test/screenshot/headless-chrome.ts'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'

const fixture = fileURLToPath(
  new URL('../../../../apps/site/test/screenshot/thumbnail-landscape.png', import.meta.url),
)
const chrome = await launchChrome('length-edits-')
let stub
try {
  stub = await startStubApi(0, { history: true })
  const browser = await connect(await browserSocketUrl(chrome.profile))
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true })
  const send = (method, params) => browser.send(method, params, sessionId)
  const read = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
    })
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description)
    return result.value
  }
  const waitFor = async (expression) => {
    for (let i = 0; i < 100; i++) {
      if (await read(expression)) return
      await delay(50)
    }
    throw new Error(expression)
  }
  await send('Page.navigate', { url: `${stub.origin}/tools/thumbnail-preview` })
  await waitFor('!!document.querySelector(".t-seg__input")')
  const { result } = await send('Runtime.evaluate', {
    expression: 'document.querySelector("input[type=file]")',
  })
  await send('DOM.setFileInputFiles', { objectId: result.objectId, files: [fixture] })
  await waitFor('!!document.querySelector(".t-badge")')
  await read('window.field = document.querySelector(".t-seg__input"); field.focus()')
  const insert = (text) => send('Input.insertText', { text })
  const fill = async (text) => {
    await read('field.select()')
    await insert(text)
  }
  const at = (position) => read(`field.setSelectionRange(${position},${position})`)
  const key = async (key, windowsVirtualKeyCode, commands = []) => {
    for (const type of ['keyDown', 'keyUp']) {
      await send('Input.dispatchKeyEvent', {
        type,
        key,
        windowsVirtualKeyCode,
        commands: type === 'keyDown' ? commands : [],
      })
    }
  }
  const backspace = () => key('Backspace', 8)
  const state = () =>
    read(
      '[field.value,field.selectionStart,[...new Set(Array.from(document.querySelectorAll(".t-badge"),n=>n.textContent))]]',
    )
  const checks = {}
  await read(
    'window.edits=[];field.addEventListener("input",e=>edits.push([e.inputType,field.value,field.selectionStart]))',
  )
  await fill('120:00')
  checks.minutes = (await state())[2]
  await fill('1:02:25')
  await at(1)
  await backspace()
  await insert('2')
  checks.hours = (await state())[2]
  await fill('0:05')
  await at(3)
  await backspace()
  await backspace()
  checks.padding = (await state())[1] < 3
  await fill('10:02:25')
  await at(3)
  await insert('4')
  checks.refusal = (await state()).slice(0, 2)
  await fill('12:34')
  await at(2)
  for (let i = 0; i < 2; i++) await key('Delete', 46, ['DeleteWordForward'])
  checks.forward = (await state())[0] !== '12:34'
  await fill('1:02:25')
  await fill('08:30')
  assert.equal((await state())[2][0], '8:30')
  await read("document.execCommand('undo')")
  checks.undo = (await state())[0]
  console.log(checks, await read('edits'))
  const expected = {
    minutes: ['2:00:00'],
    hours: ['2:02:25'],
    padding: true,
    refusal: ['10:02:25', 3],
    forward: true,
    undo: '1:02:25',
  }
  const only = process.argv[2]
  if (only) {
    assert.ok(Object.hasOwn(expected, only))
    assert.deepEqual(checks[only], expected[only], only)
  } else assert.deepEqual(checks, expected)
} finally {
  chrome.close()
  await stub?.close()
}
