import { builtinEnvironments } from 'vitest/runtime'

const dom = builtinEnvironments['happy-dom']

// Keep Node's HTTP classes and file URLs for the API alongside the app's DOM.
export default {
  ...dom,
  viteEnvironment: 'ssr',
  async setup(global, options) {
    const { fetch, Response, Request, Headers, FormData, AbortController, AbortSignal } = global
    const result = await dom.setup(global, options)
    Object.assign(global, {
      fetch,
      Response,
      Request,
      Headers,
      FormData,
      AbortController,
      AbortSignal,
    })
    return result
  },
}
