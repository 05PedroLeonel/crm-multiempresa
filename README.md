# CRM da LN e da uAIInvest

Um programa só, que abre dois CRMs separados. LN é o nome temporário da empresa.

| CRM | Para que serve | Endereço no computador |
|---|---|---|
| Da LN | Vender, montar e cuidar dos agentes de cada cliente | http://localhost:3001 |
| Da uAIInvest | Cuidar dos assinantes, dos agentes e do dinheiro dela | http://localhost:3002 |

Cada um tem o próprio banco, a própria equipe e as próprias senhas. Um não enxerga o outro.

## Abrir pela primeira vez (Windows)

1. **Instale o Node.js.** Entre em https://nodejs.org, baixe a versão **LTS** e clique em *Next* até o fim. Só precisa fazer uma vez.
2. **Extraia o arquivo zip.** Botão direito nele, *Extrair tudo*. Escolha a pasta Documentos. Não use uma pasta do OneDrive: ele mexe nos arquivos do banco enquanto o CRM está aberto.
3. **Abra a pasta `crm-ln` e dê dois cliques em `INICIAR`.** Se o Windows mostrar um aviso azul, clique em *Mais informações* e em *Executar assim mesmo*.
4. O CRM da LN abre no navegador. A janela preta mostra o endereço dos dois. **Deixe essa janela aberta** enquanto usa.
5. **Primeiro acesso:** escreva o seu nome, o seu e-mail e crie uma senha. Escolha *Com dados de exemplo* para testar tudo com clientes inventados. O CRM da uAIInvest pede o primeiro acesso dele, separado.

Para desligar, feche a janela preta. Para abrir de novo, dois cliques em `INICIAR`.

## Abrir no VS Code

1. *Arquivo*, *Abrir Pasta*, escolha `crm-ln`. Se ele perguntar, diga que confia nos autores.
2. Aperte **F5**. É o mesmo que abrir o `INICIAR`, só que a janela preta fica dentro do VS Code.

## Ligar a inteligência artificial

Sem a chave, tudo funciona menos a resposta dos agentes: quem escreve para eles cai para uma pessoa.

1. Entre em https://platform.claude.com/settings/keys com a conta da empresa.
2. Crie uma chave só para o CRM. Assim o gasto dela aparece separado, e dá para desligar sem mexer em mais nada.
3. No CRM: quadradinhos no topo, *Painel de Acessos*, *Conexões*. Cole a chave e clique em *Ligar a IA*.

A chave fica cifrada no banco e não aparece de novo. O CRM para sozinho quando o gasto do dia chega no teto, que começa em R$ 5 e se muda na mesma tela.

## O que fazer para testar

| Quero ver | Onde |
|---|---|
| Um agente respondendo | Botão *Agentes*, no topo |
| Uma pessoa de fora conversando com o agente | *Operação de IA*, *Agentes*, abra um, *Integração*, *Abrir a página*. Mande o endereço ou ponha o botão num site |
| O agente chamar uma pessoa | Na página, escreva "quero falar com uma pessoa". Aparece em *Operação de IA*, *Conversas* |
| O que cada pessoa enxerga | Na tela de entrada, os perfis de exemplo abrem com um clique |
| O dia de quem lidera | *Gestão e Liderança*, *Meu dia* |
| Mostrar o CRM sem mostrar nomes e valores | O olho, no topo |

## Se acontecer

| Problema | O que fazer |
|---|---|
| Esqueci a senha | Feche o CRM. No terminal, dentro da pasta: `node iniciar.mjs nova-senha ln seu@email.com "a senha nova"` (troque `ln` por `uai` se for o da uAIInvest) |
| Quero começar do zero | Em *Conexões*, no fim da página. Ou feche o CRM e mude o nome da pasta `dados` |
| Quero levar para outro computador | *Conexões*, *Baixar uma cópia*. No outro, *Voltar uma cópia* |
| Outro programa usa a mesma porta | O CRM escolhe outra e mostra o endereço na janela preta |

## Onde ficam os dados

Na pasta `dados`, ao lado do `INICIAR`: uma para cada CRM, com uma cópia por dia das últimas duas semanas. Eles não saem deste computador, a não ser o texto das conversas, que vai para a Anthropic quando a IA responde. **Não mande a pasta `dados` nem o arquivo `.env` para ninguém.**

## No Google

O passo a passo está em [docs/google.md](docs/google.md): trocar o e-mail principal, um projeto para cada empresa, publicar e quanto custa.

## O que ainda não está ligado

WhatsApp, Meta (anúncios), cobrança por Pix ou boleto e assinatura eletrônica. As telas existem e funcionam à mão. O que falta para cada um está em [docs/o-que-falta.md](docs/o-que-falta.md).

## Para quem for mexer no código

| Pasta | O que é |
|---|---|
| `app/src/` | As telas e as regras (React e TypeScript). Quem pode o quê: `lib/regras.ts`. O que existe para liberar: `lib/acessos.ts`. Cores: o começo do `index.css` |
| `app/servidor/` | O servidor: banco, entrada, agentes, cópias. Confere cada gravação com as mesmas regras das telas |
| `app/servidor/agentes/` | Os agentes: instruções, ferramentas, travas e a conversa com a IA |
| `app/src/data/` | Os dados de exemplo e o que muda de uma empresa para a outra (`edicao.ts`) |
| `app/testes/` | Mais de 17 mil conferências: cada ação, com cada tipo de pessoa, nos dois CRMs |
| `app/pronto/` | O programa montado, que o `INICIAR` abre. Não se edita: é refeito a cada montagem |
| `google/` | O roteiro que publica no Google |

No VS Code, menu *Terminal*, *Executar Tarefa*, na ordem: **1** prepara (uma vez), **2** abre o CRM atualizando a cada arquivo salvo, **3** testa tudo, **4** monta de novo o que o `INICIAR` abre. No terminal, dentro de `app`: `npm install`, `npm run trabalhar`, `npm test`, `npm run montar`.

O banco no computador é um Postgres que roda dentro do programa ([PGlite](https://pglite.dev)). No Google é um Postgres do Cloud SQL. O código é o mesmo.

A demonstração em https://05pedroleonel.github.io/crm-multiempresa/ usa só dados inventados, sem servidor e sem senha. Ela se atualiza a cada envio para a `main`.
