"""Monta o banco num Postgres de teste, com gente e empresas inventadas.

Quem usa: testar_acessos.py e testar_operacao.py. Precisa de um Postgres local vazio
(nada a ver com o Supabase de verdade). Os acessos das equipes vêm de equipes.json,
exportado da maquete.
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
do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;
create schema extensions; alter database crm_teste set search_path = "$user", public, extensions;
create schema auth; create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $f$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $f$;
grant usage on schema auth, public to anon, authenticated, service_role;
""")
rodar('crm_teste', arquivo=AQUI.parent / 'schema.sql')
rodar('crm_teste', arquivo=AQUI.parent / 'operacao.sql')

sql = []
for c, t, n in [('ln', 'principal', 'LN'), ('clinica', 'cliente', 'Clínica'), ('uai', 'parceiro', 'uAIInvest')]:
    sql.append(f"insert into contas(id, nome, tipo, status, desconto) values ('{u(c)}', {q(n)}, '{t}', 'ativa', 0.1);")
equipes = json.loads((AQUI / 'equipes.json').read_text())
for k, e in equipes.items():
    sql.append(f"insert into equipes(id, nome, protegida, fila, acessos) values ('{u(k)}', {q(e['nome'])}, {e['protegida']}, {q(json.dumps(e['fila'])) if e['fila'] else 'null'}, {q(json.dumps(e['acessos']))}::jsonb);")
sql += [f"insert into equipe_envia values ('{u(k)}', '{u(d)}');" for k, e in equipes.items() for d in e['enviaPara']]
sql.append(f"insert into configuracoes(sla, politicas) values ('{{}}', {q(json.dumps({'ajuda_para': [u('eq-central'), u('eq-n2')]}))});")
PESSOAS = {'pedro': ['eq-diretoria'], 'helena': ['eq-diretoria'], 'livia': ['eq-marketing'], 'rafael': ['eq-comercial'], 'bruna': ['eq-comercial'], 'marina': ['eq-juridico'], 'davi': ['eq-atendimento', 'eq-central'],
           'julia': ['eq-atendimento'], 'bruno': ['eq-n2'], 'leo': ['eq-ia', 'eq-n2'], 'carla': ['eq-financeiro']}
for n, eqs in PESSOAS.items():
    sql.append(f"insert into auth.users values ('{u('auth-' + n)}', '{n}@ln.exemplo');")
    sql.append(f"insert into membros(id, user_id, conta_id, tipo, nome, email, status, admin) values ('{u(n)}', '{u('auth-' + n)}', '{u('ln')}', 'interno', '{n}', '{n}@ln.exemplo', 'ativo', {n == 'pedro'});")
    sql += [f"insert into membro_equipes values ('{u(n)}', '{u(e)}');" for e in eqs]
sql.append(f"update contas set dono_id = '{u('rafael')}' where id = '{u('clinica')}';")
for n, papel in [('paula', 'admin_cliente'), ('tati', 'operador')]:
    sql.append(f"insert into auth.users values ('{u('auth-' + n)}', '{n}@clinica.exemplo');")
    sql.append(f"insert into membros(id, user_id, conta_id, tipo, nome, email, status, papel) values ('{u(n)}', '{u('auth-' + n)}', '{u('clinica')}', 'cliente', '{n}', '{n}@clinica.exemplo', 'ativo', '{papel}');")
sql.append(f"insert into contratos(id, conta_id, tipo, titulo, status, valor_mensal) values ('{u('ct')}', '{u('clinica')}', 'mestre', 'Contrato', 'assinado', 494), ('{u('ct2')}', '{u('uai')}', 'mestre', 'Contrato', 'assinado', 0);")
sql.append(f"insert into projetos_mkt(id, nome) values ('{u('pj')}', 'Agente'); insert into marketing_config(teto_mensal, custo_lead_max) values (1200, 25);")
sql.append(f"insert into leads_mkt(id, nome, telefone, email, canal) values ('{u('lead')}', 'Fulano', '31999991234', 'fulano@x.com', 'whatsapp');")
sql.append(f"insert into oportunidades(id, titulo, empresa, dono_id) values ('{u('op-rafael')}', 'Venda', 'Loja', '{u('rafael')}');")
rodar('crm_teste', 'begin;' + '\n'.join(sql) + 'commit;')

def como(quem, comando):
    s = f"begin; set local role authenticated; set local request.jwt.sub = '{u('auth-' + quem)}'; {comando}; commit;"
    r = subprocess.run(BASE + ['-d', 'crm_teste', '-c', s], capture_output=True, text=True)
    return 'ERRO ' + r.stderr.strip().split('\n')[0].replace('ERROR:  ', '') if r.returncode else r.stdout.strip() or 'ok'

resultados = []
def teste(nome, obtido, certo):
    resultados.append(bool(certo))
    print('ok    ' if certo else 'FALHOU', nome, ('' if certo else '-> ' + obtido) if '-v' not in sys.argv else '-> ' + obtido[:160])

NEGADO = lambda x: 'permission denied' in x

# Mudar: "pode" = pelo menos uma linha mudou · "barra" = deu erro ou nenhuma linha foi alcançada
def mudar(tabela, id, campos): return f"with x as (update {tabela} set {campos} where id = '{u(id)}' returning 1) select count(*) from x"
def pode(nome, quem, comando): x = como(quem, comando); teste(f'{quem} pode: {nome}', x, not x.startswith('ERRO') and x != '0')
QUEBROU = lambda x: any(t in x for t in ('syntax error', 'does not exist', 'invalid input'))   # erro do teste não é o banco barrando
def barra(nome, quem, comando): x = como(quem, comando); teste(f'{quem} é barrado: {nome}', x, (x.startswith('ERRO') and not QUEBROU(x)) or x == '0')
def ve(nome, quem, tabela, id, sim=True): x = como(quem, f"select count(*) from {tabela} where id = '{u(id)}'"); teste(f"{quem} {'vê' if sim else 'não vê'}: {nome}", x, x == ('1' if sim else '0'))

def fim():
    print(f'\n{sum(resultados)} de {len(resultados)} certos')
    sys.exit(0 if resultados and all(resultados) else 1)
