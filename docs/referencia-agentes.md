# O que usamos do prompt de referência

O prompt descreve uma empresa quase igual à LN: vende agentes de IA para pequenas empresas e usa um CRM próprio. Aqui está o que entrou, o que ficou para depois e o que não combina, com o motivo.

**Situação em 25/12/2026:** as telas funcionam com dados de exemplo. O banco e os agentes estão escritos e testados aqui, sem gastar nada. Ainda não há ligação com Supabase, WhatsApp, IA de verdade nem cobrança.

## O que entrou

| Ideia do prompt | Onde está |
|---|---|
| Um motor só, configurado por cliente | Pasta `agentes/`. Vender é copiar um modelo pronto (Operação de IA → Modelos de agente) e preencher com os dados do cliente |
| Toda mudança cria uma versão. Se piorar nos testes, não publica | Ficha do agente, em Versões e Testes. O banco também recusa |
| Limite de gasto, pausa e saída para uma pessoa em todo agente | Ficha do agente. O serviço obedece na hora |
| Contrato para ligar qualquer agente | `docs/contrato-integracao.md` |
| Nada se perde nem se repete | Cada aviso tem um código único. O que falha tenta de novo e, depois de cinco vezes, vai para uma lista visível |
| Texto do cliente é dado, não ordem | O código confere antes e depois da IA |
| Conversas ao vivo: assumir, devolver, nota interna, resposta pronta | Operação de IA → Conversas, e no portal do cliente |
| Agenda em que o código calcula o horário e a IA só conversa | Operação de IA → Agendas |
| Implantação com checklist, prazo e aprovação do cliente | Operação de IA → Implantações |
| Implantação paga uma vez, mensalidade com franquia e excedente | Financeiro → Faturas. O aviso de 80% e 100% da franquia aparece em Saúde dos agentes e no portal do cliente |
| Prazo de guarda, exportação, pedidos de titulares e lista de fornecedores | Contratos e Jurídico |
| Auditor de conversas, roteiro de incidente e risco de cancelamento | Operação de IA e, o risco, em Hub de Vendas → Contas |
| Só construir um agente novo depois de três empresas dizerem que pagariam | Operação de IA → Modelos de agente conta os interessados |

## O que fica para depois

| Ideia | Quando | Por quê |
|---|---|---|
| WhatsApp oficial, áudio, imagem e várias mensagens seguidas como um pedido só | No piloto | Precisa de um número e da empresa verificada na Meta |
| Lembrete, retomada, cobrança amigável e pós-venda | Depois do piloto | Dependem de mensagem aprovada pela Meta e de contato que autorizou |
| Asaas e assinatura eletrônica | No primeiro cliente pagante | Precisa de CNPJ |
| Google Agenda | Quando um cliente pedir | A agenda do CRM atende o primeiro caso |
| Aviso automático de falha (Sentry) e cópia de segurança com teste de volta | Quando entrar dado real | Hoje não há o que perder |
| Verificação em duas etapas | Junto com o login de verdade | Quem faz é o Supabase |
| Montador de agentes, copiloto comercial e triagem de chamados | Quando houver volume | São para a equipe da LN, e hoje o trabalho cabe na mão |
| Portal só dos agentes | Quando você decidir criar | Você disse que faz mais para a frente |

## O que não usamos

| Ideia | O que fizemos | O que se perde |
|---|---|---|
| Serviço dos agentes em Node | Python, porque os da uAIInvest são em Python e os da LN seguem a mesma forma | As telas e os agentes não dividem código |
| Site na Vercel | GitHub Pages para testar. Depois, Cloudflare Pages, que aceita uso comercial no plano grátis. O plano grátis da [Vercel](https://vercel.com/docs/v2/platform/fair-use-policy) não aceita | Nada importante |
| Ligar os agentes prontos sem reescrever | Os da uAIInvest não foram tocados. Os da LN foram escritos de novo, com a mesma forma e as mesmas regras (veja `docs/dois-crms.md`) | Melhoria em um não passa sozinha para o outro |
| Primeira entrega sem código | Você pediu para desenvolver, então o desenho veio junto | Nada |

## O banco

Três arquivos em `supabase/`, nesta ordem: `schema.sql`, `operacao.sql` e `agentes.sql`. Três regras valem para todas as tabelas:

- Tudo que é de cliente leva a empresa junto, inclusive nas ligações entre tabelas. Não dá para misturar duas nem por engano.
- Quem barra é o banco, não a tela. Um teste passa por todas as tabelas e falha se aparecer uma nova sem regra.
- O agente entra com a chave dele, e a empresa sai da chave. Ele nunca diz de quem é.

| Grupo | Tabelas | O cliente | A equipe da LN |
|---|---|---|---|
| Empresas e pessoas | contas, membros, equipes, membro_equipes, equipe_envia | Vê a própria empresa. Só a administradora cuida das pessoas dela | Conforme o Painel de Acessos |
| Venda | planos, oportunidades, propostas, atividades, metas, contratos, faturas | A administradora vê os próprios contratos e faturas | Conforme o Painel de Acessos |
| Agentes | modelos_agente, agentes, versoes_agente, testes_agente, rodadas_teste, implantacoes | Vê e pausa os próprios agentes e aprova a entrega. Não vê as instruções | Suporte Técnico e quem tiver acesso |
| Trabalho do agente | conversas, falas, execucoes, consumo, eventos_fila, avaliacoes, incidentes, respostas_prontas, modelos_mensagem | Vê e assume as próprias conversas. Não vê nota interna da LN | Conforme o acesso. Mensagem enviada não muda nem some |
| Agenda | agendas, servicos_agenda, profissionais_agenda, horarios_profissional, feriados_agenda, agendamentos, esperas_agenda | Cuida da própria agenda | Quem tiver acesso a agendas |
| Caixa | caixa_pessoas, lancamentos_caixa | Administradora e gestor veem. Só a administradora libera quem anota | **Não vê o caixa de nenhum cliente**, só o da LN |
| Pesquisa | achados | Vê os próprios | Quem tiver acesso a agentes |
| Suporte | chamados, mensagens, problemas, artigos | Vê e abre os próprios chamados | A equipe da fila mexe. Quem passou adiante acompanha |
| Dados pessoais e rastro | pedidos_lgpd, auditoria, fornecedores, configuracoes | A administradora pede e acompanha | Auditoria não se edita nem se apaga |
| Marketing e telas | projetos_mkt, campanhas, conjuntos, anuncios, criativos, publicos, leads_mkt, desempenho_anuncios, marketing_config, conexoes_externas, exibicoes, paineis, custos_fixos | Não vê | Conforme o Painel de Acessos |

## Etapa 1: a base de verdade

| Tarefa | Pronto quando | Situação |
|---|---|---|
| 1. Banco com regra de acesso em todas as tabelas | Os testes de isolamento passam num banco vazio | Feito |
| 2. Contrato de integração | Aviso repetido, queda, pausa, limite e pessoa assumindo no meio passam pela internet | Feito com uma imitação local do Supabase |
| 3. Agentes da LN ligados ao contrato | Os três atendem, anotam e pesquisam, e nada sai sem conferência | Feito com IA simulada |
| 4. Projeto no Supabase, em São Paulo, no plano grátis | Os três arquivos rodam lá, e duas empresas de teste só enxergam a própria | Falta. Precisa do seu ok |
| 5. Login de verdade e telas lendo do banco, uma área por vez | A mesma conta aparece igual em dois computadores | Falta |
| 6. Testes dos agentes com a IA de verdade | Cada agente acerta todos os testes, e o custo fica perto do calculado em `docs/precos.md` | Falta. Gasta poucos reais, precisa do seu ok |
| 7. Site em hospedagem que aceita uso comercial e repositório privado | O endereço novo abre, e o código não aparece mais para quem é de fora | Falta |

Só depois disso vem o piloto: primeiro o número da própria LN, depois uma empresa.

## Riscos

1. **Combinado entre as duas empresas.** LN e uAIInvest usam o mesmo CRM e agentes com a mesma forma. Deixe por escrito o que é de cada uma antes da primeira venda.
2. **Regras da Meta.** O WhatsApp exige empresa verificada, e o agente precisa ser vendido como serviço da empresa cliente, não como assistente geral. As regras mudam com frequência.
3. **Resposta errada da IA.** O código confere valor, horário, link e conselho, mas não pega tudo. No piloto, uma pessoa precisa ler as conversas.
4. **Plano grátis do Supabase.** Ele [pausa depois de uma semana parado e não tem cópia de segurança](https://supabase.com/pricing). Serve para testar, não para cliente pagante.
5. **Repositório público.** Hoje só tem dado inventado. Precisa ficar privado antes de qualquer dado real.
6. **Tela demais, cliente de menos.** O CRM já tem mais módulos do que o primeiro cliente vai usar. O próximo passo é o piloto, não uma tela nova.

## Perguntas que mudam o projeto

1. A LN já tem CNPJ? Sem ele não dá para verificar a empresa na Meta nem usar o Pix Automático.
2. Qual empresa pode ser o piloto, e qual problema dela o agente resolve?
3. Posso criar o projeto grátis no Supabase?
4. Os preços de implantação servem? A sugestão é R$ 390 (simples), R$ 890 (média) e R$ 1.890 (alta).
