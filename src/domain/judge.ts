/**
 * Answer checking — ported from the prototype, behaviour unchanged.
 * Any change here changes what counts as "right"; the tests in
 * tests/judge.test.ts pin the behaviour.
 */

/**
 * - `yes`: right
 * - `close`: a typo, worth another look
 * - `incomplete`: an irregular verb with only one of its forms typed
 * - `no`: wrong
 */
export type Verdict = 'yes' | 'close' | 'incomplete' | 'no'

/** lower-case, letters only, single spaces */
export function clean(text: string): string {
  return text.toLowerCase().replace(/[^a-zäöüß ]/g, ' ').replace(/\s+/g, ' ').trim()
}

/** the cleaned form, plus it without "to" and without a leading article */
function trimForms(cleaned: string): string[] {
  return [
    cleaned,
    cleaned.replace(/\bto\b/g, ' ').replace(/\s+/g, ' ').trim(),
    cleaned.replace(/^(der|die|das|the|a|an)\s+/, ''),
  ]
}

/**
 * Every accepted spelling of an expected answer: the whole thing, with and
 * without bracketed parts, each comma/slash/"or" alternative, and "(= …)" synonyms.
 */
export function variants(answer: string): string[] {
  const forms = [answer, answer.replace(/\([^)]*\)/g, ' '), answer.replace(/[()=]/g, ' ')]
  const collected: string[] = []
  function add(raw: string): void {
    const cleaned = clean(raw)
    if (!cleaned)
      return
    trimForms(cleaned).forEach((form) => {
      if (form)
        collected.push(form)
    })
  }
  forms.forEach((form) => {
    add(form)
    form.split(/[,/;]|\bor\b/).forEach(add)
  })
  ;(answer.match(/\(\s*=[^)]*\)/g) || []).forEach(add)
  return collected.filter((variant, position) => variant && collected.indexOf(variant) === position)
}

/** word-order independent form, ignoring "to" */
export function bagOf(text: string): string {
  return clean(text).split(' ').filter(word => word && word !== 'to').sort().join(' ')
}

/** Levenshtein distance between two strings */
export function levenshtein(left: string, right: string): number {
  const leftLength = left.length
  const rightLength = right.length
  let previousRow: number[] = []
  const currentRow: number[] = []
  for (let column = 0; column <= rightLength; column++) previousRow[column] = column
  for (let row = 1; row <= leftLength; row++) {
    currentRow[0] = row
    for (let column = 1; column <= rightLength; column++) {
      const substitution = previousRow[column - 1]! + (left[row - 1] === right[column - 1] ? 0 : 1)
      currentRow[column] = Math.min(previousRow[column]! + 1, currentRow[column - 1]! + 1, substitution)
    }
    previousRow = currentRow.slice()
  }
  return previousRow[rightLength]!
}

/**
 * An irregular verb as the book lists it, `to swim, swam`: an infinitive with
 * "to", then the past form(s) after a comma. Every part after the first must
 * not start with "to" — `to look, to watch` is a list of alternatives. Later
 * parts are alternatives of each other (`to be going to, was going to, were going to`).
 */
export function irregularVerb(answer: string): { infinitive: string, pasts: string[] } | null {
  const parts = answer.split(',').map(part => part.trim())
  const [infinitive, ...pasts] = parts
  if (!infinitive || pasts.length === 0 || !/^(?:\(\s*)?to\b/i.test(infinitive))
    return null
  if (pasts.some(past => !clean(past) || /^(?:\(\s*)?to\b/i.test(past)))
    return null
  return { infinitive, pasts }
}

/** every accepted spelling of an irregular verb with both forms: infinitive then past */
function irregularVariants(infinitive: string, pasts: string[]): string[] {
  const collected: string[] = []
  for (const infinitiveForm of variants(infinitive)) {
    for (const past of pasts) {
      for (const pastForm of variants(past))
        collected.push(`${infinitiveForm} ${pastForm}`)
    }
  }
  return collected.filter((variant, position) => collected.indexOf(variant) === position)
}

function matches(cleanedTyped: string, accepted: string[]): boolean {
  if (accepted.includes(cleanedTyped))
    return true
  const typedBag = bagOf(cleanedTyped)
  return accepted.some(variant => typedBag !== '' && typedBag === bagOf(variant))
}

/**
 * Irregular verbs need both forms: `to swim, swam` is answered with
 * `to swim, swam` (or `swim swam`, in either order); `swim` or `swam` alone
 * is `incomplete`.
 */
export function judge(typed: string, answer: string): Verdict {
  const cleanedTyped = clean(typed)
  if (!cleanedTyped)
    return 'no'
  const verb = irregularVerb(answer)
  if (verb) {
    const accepted = irregularVariants(verb.infinitive, verb.pasts)
    if (matches(cleanedTyped, accepted))
      return 'yes'
    if (fuzzy(cleanedTyped, accepted))
      return 'close'
    if (matches(cleanedTyped, variants(answer)))
      return 'incomplete'
    return 'no'
  }
  const accepted = variants(answer)
  for (const variant of accepted) {
    if (cleanedTyped === variant)
      return 'yes'
  }
  const typedBag = bagOf(cleanedTyped)
  for (const variant of accepted) {
    if (typedBag && typedBag === bagOf(variant))
      return 'yes'
  }
  return fuzzy(cleanedTyped, accepted) ? 'close' : 'no'
}

/** one typo away (two in a long word with the same start) from an accepted variant */
function fuzzy(cleanedTyped: string, accepted: string[]): boolean {
  for (const variant of accepted) {
    if (variant.length < 4)
      continue
    const distance = levenshtein(cleanedTyped, variant)
    if (distance === 1)
      return true
    if (distance === 2 && variant.length >= 9 && cleanedTyped.slice(0, 3) === variant.slice(0, 3))
      return true
  }
  return false
}
