/** A WXT logger that prints nothing, for a test that builds or zips the extension. */
export const quiet = {
  debug() {},
  log() {},
  info() {},
  warn() {},
  error() {},
  fatal() {},
  success() {},
  level: 0,
}
