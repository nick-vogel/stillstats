import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { REPO_ROOT } from './lib/repo-root.mjs'

// pnpm exits at once on a stop signal and the container ends with it, so an image that starts
// through `pnpm start` cuts off the job its worker is running (stillstats#882). Each image starts
// Node itself, with its package's own `start` command, from the package's folder.
//
// Limits: this reads the Dockerfile. It does not show that the image starts, which CI's smoke run
// does, or that the hosting service leaves the image's command as it is.

/** The arguments of the Dockerfile's last `name` instruction, the one the image ends up with. */
function lastInstruction(dockerfile, name) {
  return dockerfile
    .split('\n')
    .filter((line) => line.startsWith(`${name} `))
    .at(-1)
    ?.slice(name.length + 1)
}

describe.each(['api', 'worker'])('the %s image', (app) => {
  const read = (file) => readFileSync(join(REPO_ROOT, 'apps', app, file), 'utf8')

  it("starts Node with its package's start command, from the package's folder", () => {
    const { start } = JSON.parse(read('package.json')).scripts
    const dockerfile = read('Dockerfile')

    const command = JSON.parse(lastInstruction(dockerfile, 'CMD'))
    expect(command[0]).toBe('node')
    expect(command.join(' ')).toBe(start)
    expect(lastInstruction(dockerfile, 'WORKDIR')).toBe(`/repo/apps/${app}`)
  })
})
