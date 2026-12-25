"""A conversa com o modelo de IA. Só este arquivo conhece o SDK; o resto do código não sabe quem responde.

`Claude` chama a API de verdade e gasta. `Simulada` segue um roteiro, não gasta nada e é usada nos testes.
"""
from dataclasses import dataclass, field
from . import config


class SemIA(Exception):
    """A IA não respondeu, recusou ou devolveu algo que não dá para usar."""


@dataclass
class Uso:
    modelo: str
    entrada: int = 0                 # tudo que entrou, com o cache
    cache: int = 0                   # a parte lida do cache
    gravado: int = 0                 # a parte guardada no cache agora
    saida: int = 0


@dataclass
class Chamada:
    id: str
    nome: str
    dados: dict


@dataclass
class Resposta:
    texto: str = ''
    chamadas: list = field(default_factory=list)
    uso: Uso | None = None
    conteudo: list = field(default_factory=list)   # volta inteiro na próxima rodada, sem mexer


@dataclass
class Pedido:
    modelo: str                      # 'haiku' ou 'sonnet'
    fixo: str                        # regras, instruções e base: igual em toda conversa, fica no cache
    variavel: str                    # data, nome da pessoa: muda sempre, vem depois
    mensagens: list
    ferramentas: list = field(default_factory=list)
    formato: dict | None = None      # quando a resposta precisa vir em campos
    max_tokens: int = 2000
    esforco: str = 'low'
    pensar: bool = True

    def tamanho(self):
        return len(self.fixo) + len(self.variavel) + sum(len(str(m['content'])) for m in self.mensagens)


class Claude:
    def __init__(self, cliente=None):
        import anthropic
        self.sdk = anthropic
        self.cliente = cliente or anthropic.Anthropic(max_retries=3, timeout=60)   # a chave vem de ANTHROPIC_API_KEY

    def perguntar(self, p: Pedido) -> Resposta:
        if p.tamanho() > config.LETRAS_DO_PEDIDO:
            raise SemIA('Pedido grande demais: confira o tamanho da base')
        extra = {'output_config': {'effort': p.esforco}}
        if p.ferramentas:
            extra['tools'] = p.ferramentas
        if p.formato:
            extra['output_config']['format'] = {'type': 'json_schema', 'schema': p.formato}
        if not p.pensar and p.modelo not in config.SEMPRE_PENSA:
            extra['thinking'] = {'type': 'disabled'}
        try:
            r = self.cliente.messages.create(
                model=config.MODELOS[p.modelo], max_tokens=p.max_tokens, messages=p.mensagens,
                system=[{'type': 'text', 'text': p.fixo, 'cache_control': {'type': 'ephemeral'}}, {'type': 'text', 'text': p.variavel}], **extra)
        except self.sdk.APIError as e:
            raise SemIA(f'{type(e).__name__}') from e          # sem o texto: pode ter dado de cliente
        if r.stop_reason not in ('end_turn', 'tool_use', 'stop_sequence'):
            raise SemIA(f'A IA parou por {r.stop_reason}')     # cortada, recusada ou fora do formato: não dá para usar pela metade
        u = r.usage
        lido, gravado = u.cache_read_input_tokens or 0, u.cache_creation_input_tokens or 0
        return Resposta(
            texto=''.join(b.text for b in r.content if b.type == 'text').strip(),
            chamadas=[Chamada(b.id, b.name, dict(b.input)) for b in r.content if b.type == 'tool_use'],
            uso=Uso(config.MODELOS[p.modelo], u.input_tokens + lido + gravado, lido, gravado, u.output_tokens), conteudo=r.content)


class Simulada:
    """Roteiro no lugar da IA. Cada passo é um texto, uma lista de (ferramenta, dados), um erro ou uma função que recebe o Pedido."""

    def __init__(self, *roteiro):
        self.roteiro, self.pedidos = list(roteiro), []

    def perguntar(self, p: Pedido) -> Resposta:
        self.pedidos.append(p)
        if not self.roteiro:
            raise AssertionError('O roteiro acabou: o agente chamou a IA mais vezes do que devia')
        passo = self.roteiro.pop(0)
        if callable(passo):
            passo = passo(p)
        if isinstance(passo, Exception):
            raise passo
        uso = Uso(config.MODELOS[p.modelo], 2000, 1500, 0, 100)
        if isinstance(passo, str):
            return Resposta(passo, [], uso, [{'type': 'text', 'text': passo}])
        chamadas = [Chamada(f'c{len(self.pedidos)}-{i}', nome, dados) for i, (nome, dados) in enumerate(passo)]
        return Resposta('', chamadas, uso, [{'type': 'tool_use', 'id': c.id, 'name': c.nome, 'input': c.dados} for c in chamadas])


def custo(usos, dolar=5.77):
    """Estimativa em reais, para o terminal."""
    total = 0
    for u in usos:
        p = config.PRECOS['haiku' if 'haiku' in u.modelo else 'sonnet']
        total += (u.entrada - u.cache + u.gravado * 0.25) * p['entrada'] + u.cache * p['cache'] + u.saida * p['saida']
    return total / 1_000_000 * dolar
