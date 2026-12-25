"""O único lugar que conhece nome de modelo e limite. Trocar de modelo é mudar aqui ou na variável de ambiente."""
import os

MODELOS = {'haiku': os.environ.get('LN_MODELO_RAPIDO', 'claude-haiku-5-5'), 'sonnet': os.environ.get('LN_MODELO_MELHOR', 'claude-sonnet-5-6')}
SEMPRE_PENSA = {'sonnet'}            # este não aceita desligar o raciocínio
# US$ por milhão de tokens, só para mostrar no terminal. Quem calcula o custo de verdade é o CRM.
# https://platform.claude.com/docs/en/about-claude/pricing (25/12/2026)
PRECOS = {'haiku': {'entrada': 0.10, 'cache': 0.01, 'saida': 0.50}, 'sonnet': {'entrada': 2.0, 'cache': 0.10, 'saida': 10.0}}

RODADAS = 4                          # quantas vezes o agente pode usar ferramenta antes de responder
HISTORICO = 20                       # mensagens antigas que ele lê
LETRAS_DO_CLIENTE = 4000             # mensagem maior que isso é cortada
LETRAS_DA_RESPOSTA = 1200
LETRAS_DO_PEDIDO = 240_000           # passou disso, algo está errado: não manda (o modelo rápido cobra 5 vezes mais acima de 100 mil tokens)
HORAS_DE_VALIDADE = 24               # mensagem mais velha que isso não é respondida
MINUTOS_SEM_CRM = 10                 # sem o CRM, vale a última autorização por este tempo
