/** Half-open UTF-16 offsets into the author's original text, including CRLF. */
export type SourceSpan = Readonly<{ start: number; end: number }>

export class AuthoringError extends Error {
  componentType?: string
  instanceId?: string
  input?: string
  targets?: readonly string[]

  constructor(message: string, readonly span: SourceSpan) {
    super(message)
    this.name = 'AuthoringError'
  }
}

export const MAX_INPUTS = 64
export const MAX_SOURCE_LENGTH = 16_384

// Only the lexical forms are shared. A Scene assignment cannot call a
// component function, and a local formula has no member-reference production.
const identifier = /^[A-Za-z_][A-Za-z0-9_-]*$/
const reserved = new Set(['input', 'true', 'false', 'if', 'then', 'else', 'clamp', 'format'])

export class SourceReader {
  private readonly token = /\s*("(?:[^"\\\r\n]|\\.)*"|[A-Za-z_][A-Za-z0-9_-]*|-?\d+(?:\.\d+)?%?|#[\da-fA-F]{6}|>=|<=|\S|$)/y
  private end = 0
  private next: string

  constructor(readonly source: string) {
    if (typeof source !== 'string' || source.length > MAX_SOURCE_LENGTH) {
      throw new AuthoringError('Invalid or excessive source text', { start: 0, end: 0 })
    }
    this.next = this.scan()
  }

  private scan() {
    return this.token.exec(this.source)![1]
  }

  get start() { return this.token.lastIndex - this.next.length }
  get done() { return this.next === '' }

  span(start: number): SourceSpan {
    return { start, end: this.end }
  }

  fail(message: string, span = { start: this.start, end: this.token.lastIndex }): never {
    throw new AuthoringError(message, span)
  }

  private advance() {
    const text = this.next
    this.end = this.token.lastIndex
    this.next = this.scan()
    return text
  }

  take(text: string) {
    if (this.next !== text) return false
    this.advance()
    return true
  }

  expect(text: string) {
    if (!this.take(text)) this.fail(`Expected ${text}`)
  }

  endStatement() {
    if (!this.done && !/[\r\n]/.test(this.source.slice(this.end, this.start))) {
      this.fail('Expected end of assignment')
    }
  }

  name() {
    if (!identifier.test(this.next) || reserved.has(this.next)) this.fail('Expected a local name')
    return this.advance()
  }

  string() {
    if (!this.next.startsWith('"')) this.fail('Expected a quoted string')
    let value: string
    try {
      value = JSON.parse(this.next)
    } catch {
      return this.fail('Invalid quoted string')
    }
    this.advance()
    return value
  }

  layerId() {
    return this.next.startsWith('"') ? this.string() : this.name()
  }

  literal(): Literal {
    if (this.next.startsWith('"')) return { kind: 'text', value: this.string() }
    if (this.next.startsWith('#') && this.next.length === 7) return { kind: 'color', value: this.advance() }
    if (this.take('true')) return { kind: 'boolean', value: true }
    if (this.take('false')) return { kind: 'boolean', value: false }
    if (!/^-?\d/.test(this.next)) this.fail('Expected a literal')
    const percent = this.next.endsWith('%')
    const value = Number(percent ? this.next.slice(0, -1) : this.next)
    if (!Number.isFinite(value)) this.fail('Expected a finite number')
    this.advance()
    return { kind: percent ? 'percent' : 'number', value }
  }

  get startsName() { return identifier.test(this.next) && !reserved.has(this.next) }
}

export type Literal =
  | { kind: 'number' | 'percent'; value: number }
  | { kind: 'color' | 'text'; value: string }
  | { kind: 'boolean'; value: boolean }
