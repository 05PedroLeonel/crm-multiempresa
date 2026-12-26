// Chaves de agente criadas pelo roteiro google/chaves-agentes.sh. Elas nascem e ficam no cofre do Google, então ninguém copia nem vê:
// aqui chega só o resumo de cada uma, em CHAVES_AGENTES ("ag-atendimento:<sha256>,ag-financeiro:<sha256>").
// Cada resumo entra uma vez só. Se alguém trocar a chave pela tela depois, a troca da tela é a que vale.
import { auditar } from '../src/lib/cadastros'
import type { Banda } from './db'
import type { Estado } from './estado'

export const lerChaves = (texto?: string): [string, string][] => (texto ?? '').split(',').flatMap((x) => { const m = x.trim().match(/^([\w-]{3,60}):([0-9a-f]{64})$/); return m ? [[m[1], m[2]] as [string, string]] : [] })

export async function chavesDoCofre(estado: Estado, db: Banda, texto?: string) {
  let novas = 0
  for (const [id, valor] of lerChaves(texto)) {
    const a = estado.banco.agentes.find((x) => x.id === id && x.externo)
    if (!a) continue // antes do primeiro acesso ainda não há agentes: a próxima volta tenta de novo
    const [antes] = await db.consultar<{ valor: string }>('select valor from segredos where nome = $1', [`cofre:${id}`])
    if (antes?.valor === valor) continue
    for (const nome of [`agente:${id}`, `cofre:${id}`]) await db.consultar('insert into segredos (nome, valor) values ($1, $2) on conflict (nome) do update set valor = excluded.valor', [nome, valor])
    await estado.gravar((b) => ({ banco: auditar({ ...b, agentes: b.agentes.map((x) => (x.id === id ? { ...x, chave: 'agt_•••••• (cofre do Google)', chaveTrocadaEm: new Date().toISOString() } : x)) }, 'Sistema', a.contaId, 'Chave do agente recebida do cofre', a.nome, 'acesso'), resposta: null }))
    novas++
  }
  return novas
}
