# Agentes da LN

Os três agentes prontos da LN: **Atendimento**, **Financeiro** e **Pesquisa**. O de **Agenda** já funciona neste código, mas ainda falta o lembrete.

São um código só para todas as empresas. O que muda de uma para outra (o que ele sabe, o tom, o limite, as ferramentas) vem do CRM. Vender para mais uma empresa não mexe aqui.

**Situação:** testado com a IA simulada e o banco de verdade. Ainda não conversou com a IA de verdade nem com o WhatsApp.

## Testar sem gastar nada

1. Instale o Python 3.12 ou mais novo: https://www.python.org/downloads/ (no Windows, marque a opção "Add python.exe to PATH").
2. Abra o terminal dentro da pasta `agentes`.
3. Instale o que falta, uma vez só:
   ```
   pip install -r requirements.txt
   ```
4. Rode os testes:
   ```
   python -m unittest discover -s testes
   ```

No fim tem que aparecer `OK`.

## Conversar com um agente de verdade

Isto usa a IA paga. Cada resposta custa menos de um centavo no modelo rápido.

1. Crie uma chave em https://platform.claude.com e coloque um limite de gasto baixo.
2. Guarde a chave só nesta janela do terminal, trocando o texto entre aspas pela sua chave:
   ```
   $env:ANTHROPIC_API_KEY = "sua-chave"      (Windows, PowerShell)
   export ANTHROPIC_API_KEY="sua-chave"      (Mac ou Linux)
   ```
3. Converse:
   ```
   python -m ln_agentes conversar exemplos/clinica.json
   ```

Para mudar o que ele sabe, abra `exemplos/clinica.json` e edite os textos de `base`. Nunca coloque a chave em um arquivo do projeto.

## Com o CRM ligado

Funciona quando o banco estiver no Supabase. São mais três valores no cofre de segredos do servidor: `CRM_URL`, `CRM_CHAVE_PUBLICA` e `CRM_CHAVE_AGENTE` (uma por linha, se forem vários agentes).

| Comando | O que faz | Gasta? |
|---|---|---|
| `python -m ln_agentes ligacao` | Confere a chave e se o agente pode trabalhar | Não |
| `python -m ln_agentes testar` | Roda os testes da versão nova e manda a nota para o CRM | Centavos |
| `python -m ln_agentes pesquisar` | Lê as fontes uma vez e entrega a cada empresa o que é do tema dela | Centavos |

## Como uma mensagem é atendida

1. O CRM registra a mensagem e diz quem responde: o agente ou uma pessoa.
2. O código resolve sozinho, sem IA, quem quer parar, falar com alguém, reclamar ou mudar as regras.
3. A IA lê o que a empresa cadastrou e pode pedir uma ferramenta.
4. O código confere a resposta. Valor, horário, link ou telefone que não veio de lugar nenhum não sai. Conselho de investimento, diagnóstico e parecer também não.
5. A resposta é registrada e só então enviada. Se alguém da equipe assumiu naquele instante, o agente cala.
6. O custo vai para o CRM.

## Pastas

| Onde | O que é |
|---|---|
| `ln_agentes/conversa.py` | O motor: os seis passos acima |
| `ln_agentes/travas.py` | O que o código confere antes e depois da IA |
| `ln_agentes/ferramentas/` | Caixa, agenda, novidades e chamar uma pessoa |
| `ln_agentes/pesquisa.py` e `fontes.py` | O ciclo da Pesquisa e a leitura segura das fontes |
| `ln_agentes/crm.py` | A ligação com o CRM. Se ele cair, guarda os avisos e manda depois |
| `ln_agentes/ia.py` e `config.py` | A IA, os modelos e os limites. Trocar de modelo é mudar uma linha |
| `ln_agentes/prompts/` | As instruções, com número de versão. Mudou, crie a v2 e guarde a v1 |

## O que ainda falta

- Receber e enviar pelo WhatsApp, com áudio, imagem e várias mensagens seguidas tratadas como uma só.
- Mensagens que o agente começa: lembrete, retomada e cobrança.
- Ferramentas dos próximos agentes: abrir chamado, buscar produto, montar orçamento e gerar cobrança.
- Um servidor para rodar o dia inteiro.
