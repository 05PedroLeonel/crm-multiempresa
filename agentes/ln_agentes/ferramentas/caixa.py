"""Financeiro: a IA entende a frase, o código confere e o banco soma.

O agente nunca presume. Se a pessoa não disse o valor, o dia ou a forma de pagamento, a ferramenta
devolve o que falta, e o agente pergunta. Quem pode anotar e quem vê o extrato é definido no CRM.
"""
import datetime, re
from ..crm import Recusado
from ..texto import limpar, reais
from ..travas import numeros
from . import Fim, funcao, opcao, talvez, texto

REGRAS = 'caixa'
FORMAS = {'pix': r'\bpix\b', 'debito': r'debito', 'credito': r'credito|cartao', 'dinheiro': r'dinheiro|especie', 'boleto': r'boleto', 'outra': r'transferencia|\bted\b|cheque|vale|deposito'}
NOMES = {'pix': 'Pix', 'debito': 'débito', 'credito': 'crédito', 'dinheiro': 'dinheiro', 'boleto': 'boleto', 'outra': 'outra forma'}
DISSE_O_DIA = re.compile(r'\b(hoje|ontem|anteontem|agora|dia \d{1,2}|\d{1,2}/\d{1,2}|segunda|terca|quarta|quinta|sexta|sabado|domingo)\b')


def funcoes(c):
    dia = f'AAAA-MM-DD. Hoje é {c.agora:%Y-%m-%d}'
    n = lambda *l: {'type': ['string', 'null'], 'enum': [*l, None]}
    return [
        funcao('anotar', 'Anota entradas ou gastos que a pessoa contou. Só chame com valor, dia e forma ditos por ela. Se faltar algum, pergunte antes.', {
            'itens': {'type': 'array', 'items': {'type': 'object', 'additionalProperties': False, 'required': ['tipo', 'valor', 'categoria', 'descricao', 'forma', 'dia'], 'properties': {
                'tipo': opcao('Entrou ou saiu dinheiro', 'entrada', 'gasto'), 'valor': texto('Em reais, com ponto: 45.90'), 'categoria': texto('Ex.: Mercado, Aluguel, Transporte, Vendas'), 'descricao': texto('Curta. Pode ficar vazia'),
                'forma': opcao('Como foi pago', *FORMAS), 'dia': texto(dia)}}},
            'e_outro': {'type': 'boolean', 'description': 'true só se a pessoa confirmou que não é o mesmo lançamento já anotado'}}),
        funcao('ver_extrato', 'Entradas, gastos e saldo de um período, somados pelo sistema.', {'de': talvez(dia + '. null = começo do mês'), 'ate': talvez(dia + '. null = hoje'), 'categoria': talvez('null = todas')}),
        funcao('corrigir', 'Muda um lançamento que já existe. Nunca apague e anote de novo.', {'numero': {'type': 'integer', 'description': 'O número do lançamento, que aparece no extrato'}, 'valor': talvez('Novo valor, ou null'), 'categoria': talvez('Nova categoria, ou null'),
               'forma': n(*FORMAS), 'dia': talvez('Novo dia, ou null'), 'tipo': n('entrada', 'gasto')}),
        funcao('apagar', 'Apaga um lançamento, quando a pessoa pedir.', {'numero': {'type': 'integer', 'description': 'O número do lançamento, que aparece no extrato'}}),
    ]


def linha(x):
    d = datetime.date.fromisoformat(x['dia'])
    return f"nº {x['id']}: {x['tipo']} de {reais(float(x['valor']))} em {x['categoria']}, {NOMES[x['forma']]}, {d:%d/%m/%Y}" + (f" ({x['descricao']})" if x['descricao'] else '')


def resumo(m):
    cats = '; '.join(f"{x['categoria']} {reais(float(x['gastos']))}" for x in m['categorias'])
    return f"De {datetime.date.fromisoformat(m['de']):%d/%m} a {datetime.date.fromisoformat(m['ate']):%d/%m}: entradas {reais(float(m['entradas']))}, gastos {reais(float(m['gastos']))}, saldo {reais(float(m['saldo']))}." + (f' Gastos por categoria: {cats}.' if cats else '')


def _valor(v):
    n = float(v.replace(',', '.'))
    return n, round(n * 100)


def executar(c, nome, d):
    disse = '\n'.join(c.do_cliente)
    base = {'telefone': c.telefone}
    try:
        if nome == 'anotar':
            faltas = set()
            for x in d['itens']:
                if _valor(x['valor'])[1] not in numeros(disse): faltas.add('o valor')
                if not DISSE_O_DIA.search(limpar(disse)): faltas.add('o dia')
                if not re.search(FORMAS[x['forma']], limpar(disse)): faltas.add('a forma de pagamento')
            if faltas:
                return f"Não anotei. A pessoa não disse {' nem '.join(sorted(faltas))}. Pergunte, sem presumir."
            itens = [{**x, 'valor': _valor(x['valor'])[0]} for x in d['itens']]
            r = c.crm.chamar('caixa_lancar', _aviso={**base, 'chave_unica': c.chave('cx'), 'confirmado': d['e_outro'], 'itens': itens})
            if not r['gravado']:
                return f"Não anotei: já existe um igual, {linha(r['parecido'])}. Pergunte se é outro ou se é o mesmo."
            return 'Anotado:\n' + '\n'.join(map(linha, r['itens'])) + ('\n' + resumo(r['mes']) if 'mes' in r else '')
        if nome == 'ver_extrato':
            r = c.crm.chamar('caixa_extrato', _aviso={**base, **{k: d[k] for k in ('de', 'ate', 'categoria') if d[k]}})
            return resumo(r) + ('\nÚltimos:\n' + '\n'.join(map(linha, r['ultimos'])) if r['ultimos'] else '\nNenhum lançamento no período.')
        if nome == 'corrigir':
            muda = {k: d[k] for k in ('categoria', 'forma', 'dia', 'tipo') if d[k]}
            if d['valor']:
                v, cent = _valor(d['valor'])
                if cent not in numeros(disse): return 'Não corrigi. A pessoa não disse esse valor. Pergunte.'
                muda['valor'] = v
            if not muda: return 'Nada para mudar. Pergunte o que está errado.'
            r = c.crm.chamar('caixa_corrigir', _aviso={**base, 'id': d['numero'], **muda})
            return f"Corrigido. Antes: {linha(r['antes'])}. Agora: {linha(r['depois'])}." + (' ' + resumo(r['mes']) if 'mes' in r else '')
        r = c.crm.chamar('caixa_apagar', _aviso={**base, 'id': d['numero']})
        return ('Já estava apagado: ' if r['ja_estava'] else 'Apagado: ') + linha(r['apagado'])
    except ValueError:
        return 'Valor ou data que não dá para ler. Pergunte de novo.'
    except Recusado as e:
        if e.status == 403:
            return Fim('Este número não está liberado para mexer nas contas. Já chamei uma pessoa da equipe.', 'assunto_sensivel', 'Número sem liberação tentou usar o Agente Financeiro')
        return f'O sistema recusou: {e}. Diga isso com suas palavras e pergunte o que falta.'
