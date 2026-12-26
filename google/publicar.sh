#!/usr/bin/env bash
# Põe um dos CRMs no Google Cloud. Foi feito para o Cloud Shell, o terminal que abre dentro do site do Google.
#   bash google/publicar.sh uai      o da uAIInvest, no projeto dela
#   bash google/publicar.sh ln       o da LN, no projeto da LN
# Na primeira vez ele cria o banco, o cofre de segredos e o endereço. Nas próximas, só troca o programa: os dados ficam.
# Nada que custe dinheiro é criado sem perguntar. O passo a passo está em docs/google.md.
set -euo pipefail
cd "$(dirname "$0")/.."

CRM="${1:-}"
case "$CRM" in ln) NOME="LN" ;; uai) NOME="uAIInvest" ;; *) echo "Diga qual CRM: bash google/publicar.sh uai   ou   bash google/publicar.sh ln"; exit 1 ;; esac
REGIAO="${REGIAO:-southamerica-east1}"
SERVICO="crm-$CRM" SEGREDO="crm-$CRM-env" BANCO="crm_$CRM" PASTA="app/pronto/$CRM"

titulo() { printf '\n%s\n' "$*"; }
diga() { printf '  %s\n' "$*"; }
confirma() { local r; read -r -p "  $1 (s/n) " r || r=n; [[ "$r" =~ ^[sSyY] ]]; }
tenta() { local i; for i in 1 2 3 4 5 6; do "$@" > /dev/null 2>&1 && return 0; sleep $((i * 3)); done; "$@" > /dev/null; } # o Google leva alguns segundos para enxergar o que acabou de criar
existe() { "$@" > /dev/null 2>&1; }
ler() { gcloud secrets versions access latest --secret "$SEGREDO" --project "$PROJETO" | sed -n "s/^$1=//p"; }

command -v gcloud > /dev/null || { echo "Este roteiro roda no Cloud Shell do Google, que já vem com o gcloud."; exit 1; }
# Monta de novo quando o código é mais novo que o programa pronto
if [ ! -f "$PASTA/servidor.mjs" ] || { [ -d app/src ] && [ -n "$(find app/src app/servidor app/package-lock.json -newer "$PASTA/servidor.mjs" -print -quit)" ]; }; then
  titulo "Montando o programa"; (cd app && npm ci && npm run montar -- "$CRM")
fi

titulo "1. Onde vai ficar"
PROJETO="${PROJETO:-$(gcloud config get-value project 2> /dev/null || true)}"
[ -n "$PROJETO" ] || { diga "Nenhum projeto escolhido. Escolha na lista do topo da página do Google e abra o Cloud Shell de novo."; exit 1; }
diga "Conta:   $(gcloud config get-value account 2> /dev/null)"
diga "Projeto: $PROJETO"
diga "Região:  $REGIAO"
confirma "O CRM da $NOME vai para este projeto?" || { diga "Nada foi feito. Para trocar: gcloud config set project CODIGO-DO-PROJETO"; exit 0; }
[ "$(gcloud billing projects describe "$PROJETO" --format='value(billingEnabled)' 2> /dev/null || true)" = "True" ] || { diga "Este projeto ainda não está ligado a uma conta de faturamento. Veja em docs/google.md, parte 3."; exit 1; }

titulo "2. Ligando os serviços (de graça)"
gcloud services enable run.googleapis.com sqladmin.googleapis.com secretmanager.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com cloudscheduler.googleapis.com --project "$PROJETO"

if existe gcloud secrets describe "$SEGREDO" --project "$PROJETO"; then
  titulo "3. Banco e segredos já existem: ficam como estão"
  INSTANCIA="$(ler INSTANCIA)"
fi
if [ -z "${INSTANCIA:-}" ]; then
  mapfile -t LISTA < <(gcloud sql instances list --project "$PROJETO" --filter='databaseVersion~POSTGRES' --format='value(name)')
  for i in "${LISTA[@]:-}"; do
    [ -n "$i" ] || continue
    if confirma "Usar o servidor de banco que já existe, $i? O CRM ganha um banco só dele lá dentro, e o custo não muda."; then INSTANCIA="$i"; break; fi
  done
fi
if [ -z "${INSTANCIA:-}" ]; then
  INSTANCIA="crm-$CRM-db"
  titulo "3. Banco novo"
  diga "O menor servidor de banco do Google (db-f1-micro, 10 GB) custa perto de US\$ 12 por mês."
  diga "Enquanto houver crédito de teste, sai dele. Depois é cobrado no cartão."
  confirma "Criar $INSTANCIA?" || { diga "Parei aqui. Nada que custe foi criado."; exit 0; }
  gcloud sql instances create "$INSTANCIA" --project "$PROJETO" --region "$REGIAO" --database-version=POSTGRES_16 --edition=enterprise --tier=db-f1-micro \
    --storage-type=SSD --storage-size=10GB --availability-type=zonal --backup-start-time=06:00 --deletion-protection --root-password="Aa1-$(openssl rand -hex 24)"
fi
LIGACAO="$(gcloud sql instances describe "$INSTANCIA" --project "$PROJETO" --format='value(connectionName)')"

if ! existe gcloud secrets describe "$SEGREDO" --project "$PROJETO"; then
  titulo "4. Banco do CRM e segredos"
  SENHA="Aa1-$(openssl rand -hex 24)" # algumas instâncias exigem maiúscula, minúscula, número e símbolo
  existe gcloud sql databases describe "$BANCO" --instance "$INSTANCIA" --project "$PROJETO" || gcloud sql databases create "$BANCO" --instance "$INSTANCIA" --project "$PROJETO"
  if gcloud sql users list --instance "$INSTANCIA" --project "$PROJETO" --format='value(name)' | grep -qx "$BANCO"; then
    gcloud sql users set-password "$BANCO" --instance "$INSTANCIA" --project "$PROJETO" --password "$SENHA"
  else gcloud sql users create "$BANCO" --instance "$INSTANCIA" --project "$PROJETO" --password "$SENHA"; fi
  # Tudo num segredo só: o Google cobra por segredo guardado, e os primeiros são de graça
  printf 'INSTANCIA=%s\nBANCO=postgres://%s:%s@/%s?host=/cloudsql/%s\nCHAVE_MESTRA=%s\nCODIGO_INICIAL=%s\nCHAVE_ROTINAS=%s\n' \
    "$INSTANCIA" "$BANCO" "$SENHA" "$BANCO" "$LIGACAO" "$(openssl rand -hex 32)" "$(openssl rand -hex 6)" "$(openssl rand -hex 24)" |
    gcloud secrets create "$SEGREDO" --project "$PROJETO" --replication-policy=user-managed --locations="$REGIAO" --data-file=-
fi

titulo "5. Quem é o programa e o que ele pode abrir"
CONTA="crm-$CRM@$PROJETO.iam.gserviceaccount.com"
existe gcloud iam service-accounts describe "$CONTA" --project "$PROJETO" || gcloud iam service-accounts create "crm-$CRM" --project "$PROJETO" --display-name "CRM da $NOME"
tenta gcloud projects add-iam-policy-binding "$PROJETO" --member "serviceAccount:$CONTA" --role roles/cloudsql.client --condition=None
tenta gcloud secrets add-iam-policy-binding "$SEGREDO" --project "$PROJETO" --member "serviceAccount:$CONTA" --role roles/secretmanager.secretAccessor
# Projeto novo: quem monta o programa no Google precisa desta permissão
NUMERO="$(gcloud projects describe "$PROJETO" --format='value(projectNumber)')"
tenta gcloud projects add-iam-policy-binding "$PROJETO" --member "serviceAccount:$NUMERO-compute@developer.gserviceaccount.com" --role roles/run.builder --condition=None || diga "Não consegui dar a permissão de montagem. Se o envio falhar, veja docs/google.md, parte 6."
diga "Pronto: ele só alcança o banco e o segredo dele."

titulo "6. Enviando o programa (leva uns minutos)"
gcloud run deploy "$SERVICO" --project "$PROJETO" --region "$REGIAO" --source "$PASTA" --service-account "$CONTA" --set-cloudsql-instances "$LIGACAO" \
  --set-secrets "/segredos/env=$SEGREDO:latest" --set-env-vars "ARQUIVO_ENV=/segredos/env" --memory 512Mi --cpu 1 --cpu-boost --min-instances 0 --max-instances 1 --concurrency 80 --timeout 120 \
  --allow-unauthenticated --quiet
ENDERECO="$(gcloud run services describe "$SERVICO" --project "$PROJETO" --region "$REGIAO" --format='value(status.url)')"

titulo "7. O despertador: rondas, pesquisa e limpeza a cada 15 minutos"
if existe gcloud scheduler jobs describe "$SERVICO-rotinas" --location "$REGIAO" --project "$PROJETO"; then ACAO=update CABECALHO=--update-headers; else ACAO=create CABECALHO=--headers; fi
gcloud scheduler jobs "$ACAO" http "$SERVICO-rotinas" --project "$PROJETO" --location "$REGIAO" --schedule='*/15 * * * *' --time-zone=America/Sao_Paulo \
  --uri="$ENDERECO/api/rotinas" --http-method=POST "$CABECALHO=Authorization=Bearer $(ler CHAVE_ROTINAS)" > /dev/null

# Cada envio guarda uma cópia do programa. Ficam as duas últimas, para não passar do espaço grátis
REGRA="$(mktemp)"; printf '[{"name":"ficam-duas","action":{"type":"Keep"},"mostRecentVersions":{"keepCount":2}},{"name":"saem-antigas","action":{"type":"Delete"},"condition":{"tagState":"any","olderThan":"1d"}}]' > "$REGRA"
gcloud artifacts repositories set-cleanup-policies cloud-run-source-deploy --location "$REGIAO" --project "$PROJETO" --policy "$REGRA" > /dev/null 2>&1 || diga "Não consegui ligar a limpeza das cópias antigas. Não atrapalha: dá para fazer depois."

titulo "Pronto. O CRM da $NOME está em: $ENDERECO"
if curl -fsS "$ENDERECO/api/saude" | grep -q '"pronto":false'; then
  diga "Primeiro acesso: abra o endereço, crie o administrador e use este código: $(ler CODIGO_INICIAL)"
  diga "O código só serve para isso, uma vez. Depois, ligue a IA em Painel de Acessos, Conexões."
fi
