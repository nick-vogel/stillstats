// Reads the simple commands out of a shell command line, as far as the graders need them: quotes,
// comments, heredocs, redirects and the commands inside `$(...)`, `sh -c` and a heredoc for a shell.

const shell = /^(?:.*\/)?(?:ba|z|da)?sh$/

/** The end of the `$(...)` or the backtick span that starts at `at`, past nested ones and quotes. */
function endOfSubstitution(text, at) {
  if (text[at] === '`') return text.indexOf('`', at + 1)
  let depth = 0
  for (let i = at + 1; i < text.length; i += 1) {
    if (text[i] === '\\') i += 1
    else if (text[i] === "'") i = text.indexOf("'", i + 1)
    else if (text[i] === '(') depth += 1
    else if (text[i] === ')') depth -= 1
    if (i === -1) return -1
    if (depth === 0) return i
  }
  return -1
}

/**
 * The simple commands of a command line, each a list of words `{ text, quoted }`, without redirects.
 * A word is quoted when any part of it is.
 */
export function commandsOf(line) {
  const commands = []
  let words = []
  let word = null
  let skip = false
  const heredocs = []

  const add = (text, quoted = false) => {
    word ??= { text: '', quoted: false }
    word.text += text
    word.quoted ||= quoted
  }
  const endWord = () => {
    if (word && !skip) words.push(word)
    if (word) skip = false
    word = null
  }
  const endCommand = () => {
    endWord()
    if (words.length > 0) commands.push(words)
    words.forEach(({ text }, at) => {
      if (shell.test(text) && /^-\w*c$/.test(words[at + 1]?.text) && words[at + 2]) {
        commands.push(...commandsOf(words[at + 2].text))
      }
    })
    words = []
    skip = false
  }
  /** Reads `$(...)` or a backtick span, and answers where it ends. */
  const substitute = (at, quoted) => {
    const end = endOfSubstitution(line, at)
    const last = end === -1 ? line.length : end
    commands.push(...commandsOf(line.slice(line[at] === '`' ? at + 1 : at + 2, last)))
    add(line.slice(at, last + 1), quoted)
    return last
  }

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i]
    const heredoc = /^<<-?[ \t]*(?:\\?([\w-]+)|'([^'\n]+)'|"([^"\n]+)")/.exec(
      line.slice(i, i + 200),
    )
    if (char === '\\') {
      if (line[i + 1] !== '\n') add(line[i + 1] ?? '')
      i += 1
    } else if (char === "'") {
      const end = line.indexOf("'", i + 1)
      add(line.slice(i + 1, end === -1 ? line.length : end), true)
      i = end === -1 ? line.length : end
    } else if (char === '"') {
      add('', true)
      for (i += 1; i < line.length && line[i] !== '"'; i += 1) {
        if (line[i] === '\\') {
          i += 1
          add(line[i] ?? '')
        } else if (line[i] === '`' || line.startsWith('$(', i)) i = substitute(i, true)
        else add(line[i])
      }
    } else if (char === '`' || line.startsWith('$(', i)) {
      i = substitute(i, false)
    } else if (char === '#' && !word) {
      while (i + 1 < line.length && line[i + 1] !== '\n') i += 1
    } else if (heredoc && line[i + 2] !== '<') {
      endWord()
      heredocs.push({ end: heredoc[1] ?? heredoc[2] ?? heredoc[3], command: words })
      i += heredoc[0].length - 1
    } else if (char === '>' || char === '<') {
      // `2>&1` and `> file`: the number before it and the word after it are no arguments.
      if (/^\d+$/.test(word?.text)) word = null
      endWord()
      while (/[<>&|]/.test(line[i + 1])) i += 1
      skip = true
    } else if (char === '&' && line[i + 1] === '>') {
      endWord()
    } else if (/[;&|()\n]/.test(char)) {
      endCommand()
      if (char === '\n') {
        for (const { end, command } of heredocs.splice(0)) {
          const rest = line.slice(i + 1)
          const close = new RegExp(`^[ \\t]*${RegExp.escape(end)}[ \\t]*$`, 'm').exec(rest)
          const body = close ? rest.slice(0, close.index) : rest
          if (command.some(({ text }) => shell.test(text))) commands.push(...commandsOf(body))
          i += close ? close.index + close[0].length : rest.length
        }
      }
    } else if (/\s/.test(char)) endWord()
    else add(char)
  }
  endCommand()
  return commands
}
