"""Roda o schema num Postgres de teste e confere quem consegue fazer o quê.

Uso: python3 supabase/testes/testar_acessos.py <pasta-do-socket> <porta>
Precisa de um Postgres local vazio (nada a ver com o Supabase de verdade).
Os acessos das equipes vêm de equipes.json, exportado da maquete.
"""
import json, pathlib, subprocess, sys, uuid

HOST, PORTA = sys.argv[1], sys.argv[2]
AQUI = pathlib.Path(__file__).parent
BASE = ['psql', '-h', HOST, '-p', PORTA, '-U', 'postgres', '-q', '-tA', '-v', 'ON_ERROR_STOP=1']
u = lambda n: str(uuid.uuid5(uuid.NAMESPACE_DNS, n))
q = lambda s: "'" + s.replace("'", "''") + "'"

def rodar(banco, sql=None, arquivo=None):
    r = subprocess.run(BASE + ['-d', banco] + (['-f', str(arquivo)] if arquivo else ['-c', sql]), capture_output=True, text=True)
    if r.returncode:
        sys.exit(r.stderr)

rodar('postgres', 'drop database if exists crm_teste')
rodar('postgres', 'create database crm_teste')
# O que o Supabase já traz pronto
rodar('crm_teste', """
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
create schema auth; create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $f$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $f$;
grant usage on schema auth, public to anon, authenticated;
""")
rodar('crm_teste', arquivo=AQUI.parent / 'schema.sql')

sql = []
for c, t, n in [('ln', 'principal', 'LN'), ('clinica', 'cliente', 'Clínica'), ('uai', 'parceiro', 'uAIInvest')]:
    sql.append(f"insert into contas(id, nome, tipo, status, desconto) values ('{u(c)}', {q(n)}, '{t}', 'ativa', 0.1);")
for k, e in json.loads((AQUI / 'equipes.json').read_text()).items():
    sql.append(f"insert into equipes(id, nome, acessos) values ('{u(k)}', {q(e['nome'])}, {q(json.dumps(e['acessos']))}::jsonb);")
for n, equipes, admin in [('pedro', ['eq-diretoria'], 'true'), ('helena', ['eq-diretoria'], 'false'), ('livia', ['eq-marketing'], 'false'), ('rafael', ['eq-comercial'], 'false'), ('marina', ['eq-juridico'], 'false'), ('davi', ['eq-atendimento', 'eq-central'], 'false')]:
    sql.append(f"insert into auth.users values ('{u('auth-' + n)}', '{n}@ln.exemplo');")
    sql.append(f"insert into membros(id, user_id, conta_id, tipo, nome, email, status, admin) values ('{u(n)}', '{u('auth-' + n)}', '{u('ln')}', 'interno', '{n}', '{n}@ln.exemplo', 'ativo', {admin});")
    sql += [f"insert into membro_equipes values ('{u(n)}', '{u(e)}');" for e in equipes]
sql.append(f"insert into auth.users values ('{u('auth-paula')}', 'paula@clinica.exemplo');")
sql.append(f"insert into membros(id, user_id, conta_id, tipo, nome, email, status, papel) values ('{u('paula')}', '{u('auth-paula')}', '{u('clinica')}', 'cliente', 'Paula', 'paula@clinica.exemplo', 'ativo', 'admin_cliente');")
sql.append(f"insert into contratos(id, conta_id, tipo, titulo, status, valor_mensal) values ('{u('ct')}', '{u('clinica')}', 'mestre', 'Contrato', 'assinado', 494), ('{u('ct2')}', '{u('uai')}', 'mestre', 'Contrato', 'assinado', 0);")
sql.append(f"insert into projetos_mkt(id, nome) values ('{u('pj')}', 'Agente'); insert into marketing_config(teto_mensal, custo_lead_max) values (1200, 25);")
sql.append(f"insert into leads_mkt(id, nome, telefone, email, canal) values ('{u('lead')}', 'Fulano', '31999991234', 'fulano@x.com', 'whatsapp');")
rodar('crm_teste', 'begin;' + '\n'.join(sql) + 'commit;')

def como(quem, comando):
    s = f"begin; set local role authenticated; set local request.jwt.sub = '{u('auth-' + quem)}'; {comando}; commit;"
    r = subprocess.run(BASE + ['-d', 'crm_teste', '-c', s], capture_output=True, text=True)
    return 'ERRO ' + r.stderr.strip().split('\n')[0].replace('ERROR:  ', '') if r.returncode else r.stdout.strip() or 'ok'

resultados = []
def teste(nome, obtido, certo):
    resultados.append(bool(certo))
    print('ok    ' if certo else 'FALHOU', nome, '' if certo else '-> ' + obtido)

NEGADO = lambda x: 'permission denied' in x
x = como('helena', 'select resumo_empresa()'); teste('Diretoria vê o resumo geral', x, 'receita_mes' in x)
for quem in ('rafael', 'livia', 'paula'):
    x = como(quem, 'select resumo_empresa()'); teste(f'{quem} não vê o resumo geral', x, 'Sem acesso' in x)

c = u('campanha')
x = como('livia', f"insert into campanhas(id, nome, projeto_id, objetivo, destino, orcamento_diario, inicio, responsavel_id, status) values ('{c}', 'Teste', '{u('pj')}', 'leads', 'whatsapp', 20, current_date, '{u('livia')}', 'aprovacao')"); teste('Marketing cria campanha', x, x == 'ok')
x = como('livia', f"update campanhas set status = 'ativa' where id = '{c}'"); teste('Não vai ao ar sem aprovação', x, 'ainda não foi aprovada' in x)
x = como('livia', f"update campanhas set status = 'pronta', aprovada_por = '{u('livia')}' where id = '{c}'"); teste('Marketing não aprova a própria verba', x, 'não pode aprovar' in x)
x = como('helena', f"update campanhas set status = 'pronta', aprovada_por = '{u('helena')}' where id = '{c}' returning status"); teste('Diretoria aprova', x, x == 'pronta')
x = como('livia', f"update campanhas set status = 'ativa' where id = '{c}' returning status"); teste('Marketing publica depois de aprovada', x, x == 'ativa')
x = como('livia', f"update campanhas set orcamento_diario = 80 where id = '{c}'"); teste('Marketing não aumenta a verba sozinho', x, 'precisa de aprovação' in x)
x = como('livia', 'select orcamento_diario from v_campanhas'); teste('Marketing vê a verba pela tela', x, x == '20.00')
for quem in ('rafael', 'paula'):
    x = como(quem, 'select count(*) from campanhas'); teste(f'{quem} não lê campanhas', x, x == '0')
    x = como(quem, 'select count(*) from v_leads'); teste(f'{quem} não lê leads', x, x == '0')
x = como('livia', "insert into desempenho_anuncios(anuncio_id, data) values (gen_random_uuid(), current_date)"); teste('Resultado do Meta só entra pelo servidor', x, 'row-level security' in x)

x = como('livia', 'select telefone from v_leads'); teste('Marketing lê o telefone do lead', x, x == '31999991234')
x = como('helena', 'select telefone, email from v_leads'); teste('Diretoria lê mascarado', x, x == '••••1234|••••@x.com')
for tabela, coluna in [('leads_mkt', 'telefone'), ('campanhas', 'orcamento_diario'), ('contratos', 'valor_mensal'), ('oportunidades', 'valor_mensal'), ('faturas', 'valor'), ('contatos', 'telefone'), ('agentes', 'chave_hash'), ('planos', 'custo_estimado'), ('membros', 'email')]:
    x = como('pedro', f'select {coluna} from {tabela}'); teste(f'{tabela}.{coluna} não sai direto da tabela', x, NEGADO(x))
x = como('paula', 'select count(*), min(valor_mensal) from v_contratos'); teste('Cliente vê só o próprio contrato, com valor', x, x == '1|494.00')
x = como('davi', "select count(*) from v_contratos"); teste('Atendimento vê contratos conforme o nível', x, x.isdigit())
x = como('paula', 'select count(*) from v_membros'); teste('Cliente vê só a própria empresa', x, x == '1')
x = como('livia', "select count(*) from v_membros where tipo = 'cliente'"); teste('Marketing não vê usuário de cliente', x, x == '0')
x = como('livia', "select count(*), count(email) from v_membros where tipo = 'interno'"); teste('Colega aparece pelo nome, sem e-mail', x, x == '6|1')

o = u('ocorrencia')
x = como('rafael', f"insert into chamados(id, conta_id, titulo, tipo, origem, canal, categoria, solicitante_id, equipe_id) values ('{o}', '{u('ln')}', 'Revisar contrato', 'interno', 'interno', 'interno', 'Revisar contrato', '{u('rafael')}', '{u('eq-juridico')}')"); teste('Vendas abre ocorrência para o Jurídico', x, x == 'ok')
x = como('marina', f"update chamados set responsavel_id = '{u('marina')}', status = 'desenvolvimento' where id = '{o}' returning status"); teste('Jurídico assume', x, x == 'desenvolvimento')
x = como('marina', f"insert into mensagens(chamado_id, autor_id, tipo, texto) values ('{o}', '{u('marina')}', 'nota', 'só para nós'), ('{o}', '{u('marina')}', 'resposta', 'Pode sim')"); teste('Jurídico responde e deixa nota', x, x == 'ok')
x = como('rafael', f"select string_agg(tipo || ': ' || texto, ' | ') from mensagens where chamado_id = '{o}'"); teste('Quem pediu vê a resposta, e não a nota', x, x == 'resposta: Pode sim')
x = como('livia', f"select count(*) from chamados where id = '{o}'"); teste('Outra área não vê a ocorrência', x, x == '0')
x = como('paula', 'select count(*) from chamados'); teste('Cliente não vê ocorrência interna', x, x == '0')

print(f'\n{sum(resultados)} de {len(resultados)} certos')
sys.exit(0 if all(resultados) else 1)
