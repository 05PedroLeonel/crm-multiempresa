"""As ferramentas que a versão no ar pode ligar. A IA pede; quem confere e grava é o código, e o CRM confere de novo.

Cada ferramenta tem: nome no CRM, as regras que entram no prompt, as funções que a IA enxerga e `executar`,
que devolve um texto para a IA ler ou um `Fim`, que encerra a vez do agente.
"""
from dataclasses import dataclass, field


@dataclass
class Fim:
    texto: str
    motivo: str | None = None        # preenchido = passou para uma pessoa
    resumo: str = ''


@dataclass
class Contexto:
    crm: object
    id: str                          # o código da mensagem: dele saem as chaves que impedem repetir
    conversa: str
    telefone: str
    pessoa: str
    do_cliente: list                 # o que a pessoa escreveu nas últimas mensagens
    agora: object
    usos: int = 0
    vistos: dict = field(default_factory=dict)

    def chave(self, nome):
        self.usos += 1
        return f'{nome}-{self.id}-{self.usos}'


def funcao(nome, descricao, campos):
    """Todos os campos são obrigatórios. O que pode faltar aceita null, para a IA dizer que não sabe em vez de inventar."""
    return {'name': nome, 'description': descricao, 'strict': True,
            'input_schema': {'type': 'object', 'properties': campos, 'required': list(campos), 'additionalProperties': False}}


texto = lambda d: {'type': 'string', 'description': d}
talvez = lambda d: {'type': ['string', 'null'], 'description': d}
opcao = lambda d, *l: {'type': 'string', 'enum': list(l), 'description': d}

from . import achados, agenda, caixa, pessoa  # noqa: E402

TODAS = {'chamar_pessoa': pessoa, 'consultar_agenda': agenda, 'marcar_horario': agenda, 'lancar_financeiro': caixa, 'pesquisar_fontes': achados}


def da_versao(nomes):
    """Os módulos que esta versão usa, sem repetir. A saída para uma pessoa nunca fica de fora."""
    return list(dict.fromkeys([pessoa, *(TODAS[n] for n in nomes if n in TODAS)]))
