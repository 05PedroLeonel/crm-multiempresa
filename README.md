# LN CRM

CRM da LN (nome temporário), empresa de soluções com IA, automação e sites. Cada cliente tem a própria conta, isolada das outras; a equipe da LN trabalha em aplicativos por área, e o acesso de cada pessoa é organizado no **Painel de Acessos**.

**Fase atual: maquete.** Funciona no navegador, com dados de exemplo, sem senha e sem custo. Os dados ficam só no navegador de quem abre.

Site de teste: https://05pedroleonel.github.io/crm-multiempresa/

Este repositório é separado da uAIInvest e de todos os outros. Nada aqui mexe no código deles.

## Como funciona a entrada

- **Entrar:** a pessoa digita o e-mail. Depois do primeiro acesso, o aparelho fica lembrado e ela entra direto.
- **Criar cadastro → Trabalho na LN:** o pedido fica parado em *Painel de Acessos → Pedidos de acesso* até um administrador escolher as equipes da pessoa.
- **Criar cadastro → Sou cliente → Quero conhecer ou contratar:** cria a conta da empresa (ou da pessoa), já entra no Portal do Cliente e vira um lead no Hub de Vendas.
- **Criar cadastro → Sou cliente → Minha empresa já usa:** a pessoa digita o código de convite da empresa; o administrador da empresa aprova em *Membros*.

Na versão real: quem é da LN entra com a conta Microsoft ou Google da empresa (como o Dynamics); cliente entra com e-mail e link de acesso, com verificação em duas etapas. Tudo pelo login do Supabase.

## Aplicativos (como no Dynamics 365)

| Aplicativo | Para quem |
|---|---|
| Hub de Vendas | Funil de oportunidades, contas, catálogo |
| Atendimento | Fila de chamados por equipe, prazos, dados dos clientes (LGPD) |
| Contratos e Jurídico | Contrato-mestre, anexos, modelos |
| Financeiro | Resultado por conta, faturas, custos |
| Operação de IA | Agentes, chaves, consumo de tokens |
| Painel de Acessos | Usuários, equipes, pedidos de acesso, auditoria |
| Portal do Cliente | O CRM do cliente, agentes, contratar, chamados, membros |

## Painel de Acessos

- **Equipes** recebem acessos em três camadas:
  1. **Aplicativos** — a porta de entrada.
  2. **Tabelas** — para cada privilégio (ler, criar, editar, apagar, atribuir) um nível: *Nenhum*, *Próprio* (só o que é dela), *Equipe* (das pessoas das mesmas equipes) ou *Tudo*.
  3. **Campos sensíveis** — desconto, valores, custos, chaves, telefones: *Oculto*, *Mascarado*, *Ler* ou *Editar*.
- **Usuários** pertencem a uma ou mais equipes e podem ter **acessos individuais** (exceções).
- O **acesso final** é a soma de tudo; vale sempre o maior nível. A aba "Acesso final" mostra de onde vem cada coisa.
- **Administrador** acessa tudo. Ninguém concede mais do que tem, e ninguém mexe nos próprios acessos.
- Tudo fica na **Auditoria**.

## Pastas

| Pasta | O que é |
|---|---|
| `app/` | A maquete (React + TypeScript). O motor de acessos está em `app/src/lib/acessos.ts`. |
| `supabase/schema.sql` | O banco de verdade, com as mesmas regras de acesso aplicadas pelo próprio banco. Ainda não está em uso. |
| `scripts/calcular_planos.py` | Calcula tokens, custo e margem de cada plano. |
| `docs/precos.md` | Resultado do cálculo. |
| `docs/integracao-uaiinvest.md` | Como a uAIInvest vai avisar o CRM do consumo, sem mudar o código dela agora. |

## Rodar no computador (opcional)

```
cd app
npm install
npm run dev
```

## Próximos passos (quando sair da maquete)

1. Criar o projeto no Supabase (plano grátis), rodar `supabase/schema.sql` e ligar o login com Microsoft/Google.
2. Trocar o armazenamento do navegador pelo Supabase.
3. Função que recebe o consumo dos agentes (ver `docs/integracao-uaiinvest.md`).
4. Advogado revisa contrato-mestre, LGPD e propriedade do código antes do primeiro cliente pagante.
5. Deixar o repositório privado antes de entrar qualquer dado real.
