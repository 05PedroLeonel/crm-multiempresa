"""Pesquisa: mostra o que o ciclo de pesquisa já separou para esta empresa (pesquisa.py). A conversa não sai lendo a internet."""
import datetime
from . import funcao, talvez

REGRAS = 'pesquisa'


def funcoes(c):
    return [funcao('ver_novidades', 'Lista o que saiu nas fontes combinadas, com a leitura e a origem.', {
        'dias': {'type': 'integer', 'description': 'Quantos dias para trás. Se a pessoa não disse, 7'}, 'sobre': talvez('Assunto, em uma ou duas palavras. null = todos')})]


def executar(c, nome, d):
    lista = c.crm.chamar('agente_achados', _dias=max(1, min(int(d['dias']), 90)), _sobre=d['sobre'])
    if not lista:
        return 'Nada de novo nas fontes combinadas. Diga isso, sem preencher com outra coisa.'
    quando = lambda x: datetime.datetime.fromisoformat(x).strftime('%d/%m')
    return '\n\n'.join(f"{i}. {x['titulo']} ({quando(x['quando'])}, confiança {x['confianca']})\nPor que importa: {x['leitura']}\nFonte: " + '; '.join(f"{f['nome']} {f['endereco']}" for f in x['fontes']) for i, x in enumerate(lista, 1))
