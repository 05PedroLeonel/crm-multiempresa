// Procura arquivos que dependem uns dos outros em círculo. Um círculo funciona até a ordem de carregamento mudar,
// e aí o servidor não liga. Por isso os testes param se aparecer um.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'

const listar = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? listar(p) : /\.tsx?$/.test(f) ? [p] : [] })
const achar = (p) => [p, `${p}.ts`, `${p}.tsx`].find((x) => existsSync(x) && statSync(x).isFile())
export function ciclos(pastas = ['src/lib', 'src/data', 'servidor']) {
  const g = new Map(pastas.flatMap(listar).map((p) => {
    const texto = readFileSync(p, 'utf8'), deps = []
    for (const m of texto.matchAll(/^(?:import|export)\s+(?!type\b)([^'"]*?)from\s+'(\.[^']+)'/gms)) {
      const nomes = m[1].match(/\{([^}]*)\}/)?.[1]
      if (nomes && !m[1].replace(/\{[^}]*\}/, '').replace(/[\s,]/g, '') && nomes.split(',').every((x) => !x.trim() || x.trim().startsWith('type '))) continue // só tipos: some na montagem
      const alvo = achar(normalize(join(dirname(p), m[2])))
      if (alvo) deps.push(alvo)
    }
    return [p, deps]
  }))
  const n = new Map(), baixo = new Map(), pilha = [], na = new Set(), achados = []
  const ver = (v) => {
    n.set(v, n.size); baixo.set(v, n.get(v)); pilha.push(v); na.add(v)
    for (const w of g.get(v) ?? []) {
      if (!n.has(w)) { ver(w); baixo.set(v, Math.min(baixo.get(v), baixo.get(w))) } else if (na.has(w)) baixo.set(v, Math.min(baixo.get(v), n.get(w)))
    }
    if (baixo.get(v) === n.get(v)) { const c = []; let w; do { w = pilha.pop(); na.delete(w); c.push(w) } while (w !== v); if (c.length > 1) achados.push(c) }
  }
  for (const v of g.keys()) if (!n.has(v)) ver(v)
  return achados.map((c) => c.map((v) => `${v} → ${(g.get(v) ?? []).filter((w) => c.includes(w)).join(', ')}`))
}
if (process.argv[1]?.endsWith('ciclos.mjs')) { const c = ciclos(); console.log(c.length ? c.map((x) => x.join('\n')).join('\n\n') : 'Nenhum círculo.') }
