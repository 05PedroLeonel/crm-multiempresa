// Compara pelo conteúdo. A ordem dos campos não importa: o banco de verdade devolve em outra ordem.
export function igual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a)) return a.length === (b as unknown[]).length && a.every((x, i) => igual(x, (b as unknown[])[i]))
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>
  // campo vazio e campo que não existe são a mesma coisa
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => igual(x[k], y[k]))
}
