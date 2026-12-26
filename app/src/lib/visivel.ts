// O que cada pessoa recebe do banco. O cliente só recebe a própria empresa, e sem o que é assunto da LN
// (custo, chave, limite, instruções do agente). Função pura: o teste automático confere empresa por empresa.
// Com o servidor ligado, quem recorta é ele (recorte.ts), e o banco tem uma segunda tranca para o que vem do portal.
import type { Banco, Membro } from '../types'

// Tabelas internas: o portal do cliente nem recebe
export const SO_DA_LN = { equipes: [], problemas: [], atividades: [], propostas: [], metas: [], custos: [], execucoes: [], eventos: [], avaliacoes: [], projetos: [], campanhas: [], conjuntos: [], anuncios: [], desempenho: [], publicos: [], criativos: [], leadsmkt: [], exibicoes: [], paineis: [], reunioes: [], combinados: [], desenvolvimento: [], coberturas: [], iniciativas: [], rondas: [] } satisfies Partial<Banco>
// Iguais para todos os clientes: catálogo, quem recebe os dados e artigos marcados como públicos
export const PUBLICAS: (keyof Banco)[] = ['modelosagente', 'fornecedores', 'artigos']

export function visivelPara(b: Banco, u: Membro | null): Banco {
  if (u?.tipo === 'interno') return b
  const c = u?.contaId
  const da = <T extends { contaId?: string }>(l: T[]) => (c ? l.filter((x) => x.contaId === c) : [])
  const membros = da(b.membros), chamados = da(b.chamados)
  return {
    ...b,
    ...SO_DA_LN,
    contas: b.contas.filter((x) => x.id === c),
    membros, chamados,
    mensagens: b.mensagens.filter((m) => m.tipo !== 'nota' && chamados.some((x) => x.id === m.chamadoId)),
    contratos: da(b.contratos), faturas: da(b.faturas), contatos: da(b.contatos), vendas: da(b.vendas), auditoria: da(b.auditoria), lgpd: da(b.lgpd), implantacoes: da(b.implantacoes),
    // Da falha, o cliente lê só o aviso escrito para ele
    incidentes: da(b.incidentes).filter((i) => i.aviso).map((i) => ({ id: i.id, agenteId: i.agenteId, contaId: i.contaId, quando: i.quando, tipo: i.tipo, descricao: '', resolvido: i.resolvido, aviso: i.aviso, resolvidoEm: i.resolvidoEm })),
    agentes: da(b.agentes).map((a) => ({ ...a, chave: '', limiteGasto: 0 })),
    versoes: da(b.versoes).map((v) => ({ ...v, instrucoes: '', ...(v.rodada ? { rodada: { ...v.rodada, custo: 0 } } : {}) })),
    testes: da(b.testes),
    consumo: da(b.consumo).map((x) => ({ ...x, custoIA: 0, custoWhats: 0 })),
    conversas: da(b.conversas),
    falas: da(b.falas).filter((f) => f.de !== 'nota' || membros.some((m) => m.nome === f.autor)), // nota escrita por alguém da LN é da LN
    prontas: da(b.prontas), modelosmsg: da(b.modelosmsg), agendas: da(b.agendas), agendamentos: da(b.agendamentos), esperas: da(b.esperas), caixa: da(b.caixa), achados: da(b.achados),
    // Do próprio interesse ele vê só o que pediu, não o que o vendedor anotou
    oportunidades: da(b.oportunidades).map((o) => ({ id: o.id, titulo: o.titulo, contaId: o.contaId, modeloId: o.modeloId, empresa: o.empresa, contato: '', email: '', etapa: o.etapa, valorMensal: 0, origem: o.origem, criadaEm: o.criadaEm })),
    modelosagente: b.modelosagente.filter((x) => !x.interno).map((x) => ({ ...x, instrucoes: '', testes: [] })),
    artigos: b.artigos.filter((a) => a.publico),
    config: { ...b.config, politicas: { ...b.config.politicas, dominioInterno: '', ajudaPara: [] }, marketing: { ...b.config.marketing, tetoMensal: 0 }, agentes: { ...b.config.agentes, limitePadrao: 0, horaSuporte: 0, horasPorChamado: 0 } },
  }
}
