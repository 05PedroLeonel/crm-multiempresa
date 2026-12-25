"""Monta o banco num Postgres de teste, com gente e empresas inventadas.

Quem usa: testar_acessos.py, testar_operacao.py e testar_agentes.py. Precisa de um Postgres local vazio
(nada a ver com o Supabase de verdade). Os acessos das equipes vêm de equipes.json,
exportado da maquete.
"""
import http.server, json, pathlib, re, subprocess, sys, threading, uuid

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
rodar('crm_teste', arquivo=AQUI.parent / 'agentes.sql')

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

def servidor(comando):                                           # como o servidor, lendo a resposta
    r = subprocess.run(BASE + ['-d', 'crm_teste', '-c', comando], capture_output=True, text=True)
    return 'ERRO ' + r.stderr.strip().split('\n')[0].replace('ERROR:  ', '') if r.returncode else r.stdout.strip()
def agente(comando):                                             # sem login, só com a chave
    r = subprocess.run(BASE + ['-d', 'crm_teste', '-c', f'begin; set local role anon; {comando}; commit;'], capture_output=True, text=True)
    return 'ERRO ' + r.stderr.strip().split('\n')[0].replace('ERROR:  ', '') if r.returncode else r.stdout.strip()
def chamar(funcao, chave, aviso): x = agente(f"select {funcao}({q(chave)}, {q(json.dumps(aviso))}::jsonb)"); return json.loads(x) if x.startswith('{') else {'erro': x}

# Um servidor local imita o endereço do Supabase: POST /rest/v1/rpc/<função>, com as respostas de erro da tabela do PostgREST.
# https://docs.postgrest.org/en/v14/references/errors.html
class Supabase(http.server.BaseHTTPRequestHandler):
    CODIGO = {'P0001': 400, '42501': 401, '42883': 404, '23503': 409, '23505': 409}
    cair = 0                                                     # grava, mas cai antes de responder
    def log_message(self, *a): pass
    def do_POST(self):
        d = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        f = re.fullmatch(r'/rest/v1/rpc/([a-z_]+)', self.path).group(1)
        valor = lambda v: 'null' if v is None else q(v) if isinstance(v, str) else str(v) if isinstance(v, int) else q(json.dumps(v)) + '::jsonb'
        comando = f"begin; set local role anon; select {f}({', '.join(f'{k} => {valor(v)}' for k, v in d.items())}); commit;"
        r = subprocess.run(BASE + ['-v', 'VERBOSITY=verbose', '-d', 'crm_teste', '-c', comando], capture_output=True, text=True)
        status, corpo = 200, r.stdout.strip()
        if r.returncode:
            sql, texto = re.match(r'ERROR:  (\w+): (.*)', r.stderr.split('\n')[0]).groups()
            status, corpo = (int(sql[2:]) if sql.startswith('PT') else self.CODIGO.get(sql, 400)), json.dumps({'code': sql, 'message': texto})
        if Supabase.cair: Supabase.cair -= 1; status, corpo = 503, '{}'
        self.send_response(status); self.end_headers(); self.wfile.write(corpo.encode())
def imitar_supabase():
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Supabase); threading.Thread(target=s.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{s.server_port}'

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
