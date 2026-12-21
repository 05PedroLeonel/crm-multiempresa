"""Calcula a média de custo, tokens e margem de cada plano.
Preços pesquisados em 21/12/2026 (ver docs/precos.md). Rode: python3 scripts/calcular_planos.py
"""
import json, pathlib

DOLAR = 5.77                      # fechamento 15/12/2026
MODELOS = {                       # US$ por milhão de tokens: entrada, saída, entrada em cache
    "haiku":  {"nome": "Claude Haiku 5.5",  "in": 0.10, "out": 0.50, "cache": 0.01},
    "sonnet": {"nome": "Claude Sonnet 5.5", "in": 2.00, "out": 10.00, "cache": 0.10},
}
WHATSAPP_USD = 0.0068             # mensagem de atendimento/utilitária no Brasil
IMPOSTO_TAXAS = 0.12              # suposição: imposto + taxa de cobrança (confirmar com contador)
# Plataforma fixa: Supabase Pro US$25 + servidor dos agentes ~US$20 (suposição), rateada por 20 contas
PLATAFORMA_BRL_MES = (25 + 20) * DOLAR
CONTAS_RATEIO = 20
RATEIO_CONTA = PLATAFORMA_BRL_MES / CONTAS_RATEIO


def custo_resposta(modelo, tokens_in, tokens_cache, tokens_out):
    m = MODELOS[modelo]
    usd = (tokens_cache * m["cache"] + (tokens_in - tokens_cache) * m["in"] + tokens_out * m["out"]) / 1e6
    return usd * DOLAR


def perfil(etapas, whatsapp):
    """etapas: lista de (modelo, fração das respostas, tokens_in, tokens_cache, tokens_out)."""
    ia = sum(f * custo_resposta(m, i, c, o) for m, f, i, c, o in etapas)
    tokens = {
        "entrada": round(sum(f * i for _, f, i, _, _ in etapas)),
        "em_cache": round(sum(f * c for _, f, _, c, _ in etapas)),
        "saida": round(sum(f * o for _, f, _, _, o in etapas)),
    }
    wa = WHATSAPP_USD * DOLAR if whatsapp else 0.0
    return ia, wa, tokens


TRIAGEM = ("haiku", 1.0, 1500, 1200, 100)
PLANOS = [
    {"id": "crm-start", "grupo": "CRM", "nome": "CRM Start", "preco": 97,
     "inclui": "Até 3 membros, 1.000 contatos, portal do cliente", "respostas": 0, "whatsapp": False,
     "etapas": [], "rateio": 1.0},
    {"id": "crm-pro", "grupo": "CRM", "nome": "CRM Pro", "preco": 247,
     "inclui": "Até 10 membros, 10.000 contatos, relatórios e auditoria", "respostas": 0, "whatsapp": False,
     "etapas": [], "rateio": 2.0},
    {"id": "copiloto", "grupo": "CRM", "nome": "Copiloto do CRM", "preco": 147,
     "inclui": "Agente dentro do CRM: resume cliente, sugere follow-up. 500 ações/mês", "respostas": 500,
     "whatsapp": False, "etapas": [TRIAGEM, ("sonnet", 1.0, 6000, 2000, 600)], "rateio": 0.0},
    {"id": "agente-essencial", "grupo": "Agentes", "nome": "Agente Essencial", "preco": 197,
     "inclui": "Atendimento simples (FAQ) no chat do CRM ou no site. 2.000 respostas/mês", "respostas": 2000,
     "whatsapp": False, "etapas": [("haiku", 1.0, 2000, 1500, 250)], "rateio": 0.5},
    {"id": "agente-whatsapp", "grupo": "Agentes", "nome": "Agente WhatsApp", "preco": 397,
     "inclui": "Atendimento no WhatsApp, registra tudo no CRM. 1.000 respostas/mês", "respostas": 1000,
     "whatsapp": True, "etapas": [TRIAGEM, ("haiku", 0.7, 2500, 1800, 300), ("sonnet", 0.3, 3500, 2500, 400)],
     "rateio": 0.5},
    {"id": "agente-pro", "grupo": "Agentes", "nome": "Agente Pro", "preco": 997,
     "inclui": "Agente com ferramentas (agenda, vendas, consultas) no WhatsApp e no CRM. 3.000 respostas/mês",
     "respostas": 3000, "whatsapp": True, "etapas": [TRIAGEM, ("sonnet", 1.0, 5000, 3500, 500)], "rateio": 1.0},
    {"id": "sob-medida", "grupo": "Sob medida", "nome": "Sob medida", "preco": 497,
     "inclui": "Projeto a partir de R$ 3.000 (pago uma vez) + manutenção mensal a partir de R$ 497 + consumo",
     "respostas": 0, "whatsapp": False, "etapas": [], "rateio": 1.0},
]
EXCEDENTE = {"crm_site": 0.05, "whatsapp": 0.15}  # preço por resposta acima da franquia


def calcular():
    saida = []
    for p in PLANOS:
        ia, wa, tokens = perfil(p["etapas"], p["whatsapp"])
        consumo = p["respostas"] * (ia + wa)
        rateio = RATEIO_CONTA * p["rateio"]
        impostos = p["preco"] * IMPOSTO_TAXAS
        custo = consumo + rateio + impostos
        margem = p["preco"] - custo
        saida.append({
            "id": p["id"], "grupo": p["grupo"], "nome": p["nome"], "inclui": p["inclui"],
            "preco_mensal": p["preco"], "respostas_incluidas": p["respostas"], "whatsapp": p["whatsapp"],
            "modelos": sorted({MODELOS[e[0]]["nome"] for e in p["etapas"]}),
            "tokens_medios_por_resposta": tokens if p["etapas"] else None,
            "custo_ia_por_resposta": round(ia, 4), "custo_whatsapp_por_resposta": round(wa, 4),
            "custo_consumo_franquia_cheia": round(consumo, 2), "rateio_plataforma": round(rateio, 2),
            "impostos_e_taxas": round(impostos, 2), "custo_total_mes": round(custo, 2),
            "margem_mes": round(margem, 2), "margem_pct": round(100 * margem / p["preco"], 1),
        })
    return saida


if __name__ == "__main__":
    planos = calcular()
    base = pathlib.Path(__file__).resolve().parent.parent
    destino = base / "app" / "src" / "data"
    destino.mkdir(parents=True, exist_ok=True)
    meta = {"dolar": DOLAR, "whatsapp_usd": WHATSAPP_USD, "imposto_taxas": IMPOSTO_TAXAS,
            "plataforma_brl_mes": round(PLATAFORMA_BRL_MES, 2), "contas_rateio": CONTAS_RATEIO,
            "excedente": EXCEDENTE, "modelos": MODELOS, "data_precos": "2026-12-21"}
    (destino / "planos.json").write_text(json.dumps({"meta": meta, "planos": planos}, ensure_ascii=False, indent=2))
    for p in planos:
        print(f'{p["nome"]:18} preço R${p["preco_mensal"]:>5}  IA/resp R${p["custo_ia_por_resposta"]:.4f}  '
              f'WA/resp R${p["custo_whatsapp_por_resposta"]:.4f}  custo R${p["custo_total_mes"]:>7.2f}  '
              f'margem R${p["margem_mes"]:>7.2f} ({p["margem_pct"]}%)  tokens {p["tokens_medios_por_resposta"]}')


def escrever_doc(planos, meta, base):
    def r(v, casas=2):
        return 'R$ ' + f'{v:,.{casas}f}'.replace(',', 'X').replace('.', ',').replace('X', '.')
    linhas = [
        '# Planos: média de tokens, custo e margem', '',
        'Gerado por `scripts/calcular_planos.py`. Para mudar um número, edite o script e rode de novo.', '',
        '## Premissas', '',
        f'- Dólar: R$ {meta["dolar"]:.2f} (fechamento de 15/12/2026)'.replace('.', ','),
        '- Claude Haiku 5.5: US$ 0,10 entrada / US$ 0,50 saída / US$ 0,01 em cache (por milhão de tokens)',
        '- Claude Sonnet 5.5: US$ 2 entrada / US$ 10 saída / US$ 0,10 em cache (por milhão de tokens)',
        '- WhatsApp (Brasil): US$ 0,0068 por mensagem de atendimento/utilitária (Meta cobra por mensagem desde 01/10/2026)',
        f'- Plataforma: {r(meta["plataforma_brl_mes"])} por mês (Supabase Pro + servidor dos agentes), dividida por {meta["contas_rateio"]} contas',
        f'- Imposto + taxa de cobrança: {int(meta["imposto_taxas"]*100)}% do preço (suposição — confirmar com contador)',
        '- Custo calculado com a franquia usada inteira (pior caso). Tamanho das conversas é estimativa até o CRM medir de verdade.',
        f'- Excedente: {r(meta["excedente"]["crm_site"])} por resposta no CRM/site e {r(meta["excedente"]["whatsapp"])} no WhatsApp', '',
        '## Planos', '',
    ]
    for p in planos:
        linhas.append(f'### {p["nome"]} — {r(p["preco_mensal"])}/mês')
        linhas.append(f'{p["inclui"]}')
        linhas.append('')
        if p['tokens_medios_por_resposta']:
            t = p['tokens_medios_por_resposta']
            linhas += [
                f'- Modelos: {" + ".join(p["modelos"])}',
                f'- Tokens por resposta: {t["entrada"]} de entrada ({t["em_cache"]} reaproveitados do cache) e {t["saida"]} de saída',
                f'- Custo por resposta: {r(p["custo_ia_por_resposta"], 4)} de IA' + (f' + {r(p["custo_whatsapp_por_resposta"], 4)} de WhatsApp' if p['whatsapp'] else ''),
                f'- Franquia inteira ({p["respostas_incluidas"]} respostas): {r(p["custo_consumo_franquia_cheia"])}',
            ]
        linhas += [
            f'- Plataforma + impostos: {r(p["rateio_plataforma"] + p["impostos_e_taxas"])}',
            f'- **Custo total: {r(p["custo_total_mes"])} · Margem: {r(p["margem_mes"])} ({str(p["margem_pct"]).replace(".", ",")}%)**', '',
        ]
    linhas += [
        '## uAIInvest (parceiro fundador)', '',
        'Contrato normal com 100% de desconto na mensalidade. O consumo é medido igual ao de qualquer cliente,',
        'para saber o custo real. Gratuidade combinada por escrito com os sócios.', '',
    ]
    (base / 'docs' / 'precos.md').write_text('\n'.join(linhas), encoding='utf-8')


if __name__ == '__main__':
    base = pathlib.Path(__file__).resolve().parent.parent
    escrever_doc(calcular(), json.loads((base / 'app' / 'src' / 'data' / 'planos.json').read_text())['meta'], base)
