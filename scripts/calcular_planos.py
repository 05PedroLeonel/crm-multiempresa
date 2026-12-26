"""Calcula a média de custo, tokens e margem de cada plano.
Preços conferidos em 25/12/2026 (ver docs/precos.md). Rode: python3 scripts/calcular_planos.py
"""
import json, pathlib

DOLAR = 5.77                      # fechamento 15/12/2026
# Trocar de modelo é mudar aqui: nome, código na API e preço. Nenhuma tela tem o nome escrito à mão.
MODELOS = {                       # US$ por milhão de tokens: entrada, saída, entrada em cache (prompts de até 100 mil tokens)
    "haiku":  {"nome": "Claude Haiku 5.5",  "api": "claude-haiku-5-5",  "in": 0.10, "out": 0.50, "cache": 0.01},
    "sonnet": {"nome": "Claude Sonnet 5.6", "api": "claude-sonnet-5-6", "in": 2.00, "out": 10.00, "cache": 0.10},
}
# Tabela da Meta em reais, valendo desde 01/10/2026. As 1.000 primeiras mensagens de atendimento de cada número,
# por mês, são grátis; a conta abaixo não desconta isso, para ficar no pior caso.
WHATSAPP_BRL = 0.0350             # atendimento e utilidade
WHATSAPP_MARKETING_BRL = 0.3217   # campanha, retomada de venda
WHATSAPP_GRATIS_MES = 1000
IMPOSTO_TAXAS = 0.12              # suposição: imposto + taxa de cobrança (confirmar com contador)
# Plataforma fixa: reserva de US$45 para banco, servidor e folga no Google (suposição, acima do necessário no começo), rateada por 20 contas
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
    wa = WHATSAPP_BRL if whatsapp else 0.0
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

# Implantação: valor único, cobrado quando a proposta é aceita. Horas e valor da hora são suposições.
HORA_EQUIPE = 40                  # R$ por hora de quem monta e dá suporte
IMPLANTACAO = {                   # dificuldade: horas de trabalho, preço sugerido
    "simples": {"horas": 5, "preco": 390},
    "media": {"horas": 12, "preco": 890},
    "alta": {"horas": 25, "preco": 1890},
}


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
    meta = {"dolar": DOLAR, "whatsapp_brl": WHATSAPP_BRL, "whatsapp_marketing_brl": WHATSAPP_MARKETING_BRL,
            "whatsapp_gratis_mes": WHATSAPP_GRATIS_MES, "hora_equipe": HORA_EQUIPE, "implantacao": IMPLANTACAO, "imposto_taxas": IMPOSTO_TAXAS,
            "plataforma_brl_mes": round(PLATAFORMA_BRL_MES, 2), "contas_rateio": CONTAS_RATEIO,
            "excedente": EXCEDENTE, "modelos": MODELOS, "data_precos": "2026-12-25"}
    (destino / "planos.json").write_text(json.dumps({"meta": meta, "planos": planos}, ensure_ascii=False, indent=2))
    for p in planos:
        print(f'{p["nome"]:18} preço R${p["preco_mensal"]:>5}  IA/resp R${p["custo_ia_por_resposta"]:.4f}  '
              f'WA/resp R${p["custo_whatsapp_por_resposta"]:.4f}  custo R${p["custo_total_mes"]:>7.2f}  '
              f'margem R${p["margem_mes"]:>7.2f} ({p["margem_pct"]}%)  tokens {p["tokens_medios_por_resposta"]}')


def escrever_doc(planos, meta, base):
    def r(v, casas=2):
        return 'R$ ' + f'{v:,.{casas}f}'.replace(',', 'X').replace('.', ',').replace('X', '.')
    num = lambda v: f'{v:.2f}'.replace('.', ',')
    linhas = [
        '# Planos: média de tokens, custo e margem', '',
        'Gerado por `scripts/calcular_planos.py`. Para mudar um número, edite o script e rode de novo.', '',
        '## Premissas', '',
        f'- Dólar: R$ {meta["dolar"]:.2f} (fechamento de 15/12/2026)'.replace('.', ','),
        *[f'- {m["nome"]}: US$ {num(m["in"])} entrada / US$ {num(m["out"])} saída / US$ {num(m["cache"])} em cache (por milhão de tokens)' for m in MODELOS.values()],
        f'- WhatsApp (Brasil): {r(WHATSAPP_BRL, 4)} por mensagem de atendimento ou utilidade e {r(WHATSAPP_MARKETING_BRL, 4)} por mensagem de marketing. A Meta cobra por mensagem desde 01/10/2026, e as {WHATSAPP_GRATIS_MES} primeiras de atendimento de cada número são grátis no mês (não descontadas aqui)',
        f'- Plataforma: {r(meta["plataforma_brl_mes"])} por mês de reserva para banco e servidor no Google, dividida por {meta["contas_rateio"]} contas',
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
        '## Quando o agente responde em vários balões', '',
        'Cada balão no WhatsApp é uma mensagem cobrada. A conta acima usa um balão por resposta. Se virar três:', '',
        '| Plano | Margem com 1 balão | Margem com 3 balões |', '|---|---|---|',
        *[f'| {p["nome"]} | {r(p["margem_mes"])} | {r(p["margem_mes"] - 2 * p["respostas_incluidas"] * p["custo_whatsapp_por_resposta"])} |' for p in planos if p['whatsapp']], '',
        'Por isso o agente junta as mensagens que chegam seguidas e responde uma vez só.', '',
        '## Implantação (valor único)', '',
        f'Sugestão, ainda sem confirmação. Horas estimadas e {r(HORA_EQUIPE)} por hora de quem monta.', '',
        '| Dificuldade | Horas | Custo | Preço sugerido |', '|---|---|---|---|',
        *[f'| {n} | {i["horas"]} | {r(i["horas"] * HORA_EQUIPE)} | {r(i["preco"])} |' for n, i in [("Simples", IMPLANTACAO["simples"]), ("Média", IMPLANTACAO["media"]), ("Alta", IMPLANTACAO["alta"])]], '',
        '## uAIInvest (parceiro fundador)', '',
        'Contrato normal com 100% de desconto na mensalidade. O consumo é medido igual ao de qualquer cliente,',
        'para saber o custo real. Gratuidade combinada por escrito com os sócios.', '',
    ]
    linhas += [
        '## De onde vêm os preços', '',
        '- Claude: https://platform.claude.com/docs/en/about-claude/pricing',
        '- WhatsApp, tabela em reais: https://wabaindex.com/learn/whatsapp-api-pricing-brazil (confira na página da Meta antes de fechar contrato: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)', '',
    ]
    (base / 'docs' / 'precos.md').write_text('\n'.join(linhas), encoding='utf-8')


if __name__ == '__main__':
    base = pathlib.Path(__file__).resolve().parent.parent
    escrever_doc(calcular(), json.loads((base / 'app' / 'src' / 'data' / 'planos.json').read_text())['meta'], base)
