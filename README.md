# Sentinela-Gov

Sistema de **monitoramento de fundos públicos** (Segurança Pública, Saúde e Trânsito) com coleta automatizada de dados, limpeza ETL, dashboards analíticos e detecção de anomalias.

---

## O que o projeto faz

O Sentinela-Gov consolida despesas de fundos federais a partir do **Portal da Transparência do Governo Federal**, normaliza os dados, grava em banco e expõe:

- **Estatísticas** (total de fundos, coletas, despesas, soma de valores, última coleta)
- **Execução de coletas** manual (mês atual ou período mês a mês)
- **Gráfico de despesas por mês**
- **Lista de despesas** com origem (fundo, coleta, fonte)
- **Lista de anomalias** detectadas (inconsistências, gastos suspeitos, variações abruptas, duplicidades)

Assim, gestores podem acompanhar gastos e identificar irregularidades de forma centralizada.

---

## Funcionalidades

| Área | Descrição |
|------|------------|
| **Coleta** | Coleta despesas por órgão (API Portal da Transparência). Suporte a um mês ou período (mês a mês). Três fundos: Segurança, Saúde, Trânsito. |
| **ETL** | Transformação e limpeza dos dados (valor, data, descrição, código de empenho); deduplicação; carga no PostgreSQL. |
| **Detecção** | Módulo de anomalias (inconsistência, gasto suspeito, variação abrupta, duplicidade). |
| **API** | REST em Node.js/Express: auth JWT, CRUD de fundos/coletas/despesas/anomalias, dashboard (stats), disparo de coletas e coleta por período. |
| **WebApp** | Dashboard em Next.js com estatísticas, botões de coleta, gráfico por mês (Recharts), tabelas de despesas e anomalias. |
| **Infra** | Docker Compose (PostgreSQL, Redis, MinIO); Kubernetes para produção com HPA e Ingress. |

---

## Arquitetura

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   WebApp    │────▶│  API Node   │────▶│  ETL Python │
│  (Next.js)  │     │  (Express)  │     │  (FastAPI)  │
└─────────────┘     └──────┬──────┘     └──────┬──────┘
                          │                   │
                          ▼                   ▼
                   ┌─────────────┐     Portal da
                   │ PostgreSQL  │     Transparência
                   │ Redis/MinIO │     (API)
                   └─────────────┘
```

- **ETL**: coleta na API do Portal (com token), transforma e grava no PostgreSQL. Endpoints para coleta única e por período.
- **API**: consome o banco e o ETL; autenticação; rate limit.
- **WebApp**: consome apenas a API; não acessa ETL nem banco diretamente.

---

## Estrutura do repositório

```
Sentinela-Gov/
├── .env.example          # Modelo de variáveis de ambiente
├── README.md             # Este arquivo
├── infra/
│   ├── docker-compose.yml      # Postgres, Redis, MinIO (dev)
│   ├── docker-compose.prod.yml # Stack completa
│   ├── init-db.sql             # Schema e enums iniciais
│   └── k8s/                    # Manifests Kubernetes (produção)
├── services/
│   ├── etl/              # Coleta e processamento (Python/FastAPI)
│   │   ├── app/
│   │   │   ├── collectors/    # Portal da Transparência
│   │   │   ├── transformers/  # Limpeza de despesas
│   │   │   ├── loaders/       # Carga PostgreSQL
│   │   │   ├── detectors/    # Anomalias
│   │   │   └── main.py       # Rotas /coletar, /debug
│   │   └── requirements.txt
│   ├── api/               # API REST (Node/Express/Prisma)
│   │   └── src/routes/    # auth, fundos, coletas, despesas, anomalias, dashboard
│   └── webapp/            # Frontend (Next.js)
│       └── src/
│           ├── app/      # layout, página principal
│           ├── components/ # stats, coletas, gráfico, listas
│           └── lib/api.ts # cliente da API
```

Arquivos de configuração por serviço: `services/etl/.env`, `services/api/.env` (use os exemplos na raiz ou em cada pasta).

---

## Pré-requisitos

- **Docker** e **Docker Compose** (para infraestrutura)
- **Node.js 20+** (API e WebApp)
- **Python 3.11 ou 3.12** (ETL; 3.14 pode faltar wheels para algumas libs)

---

## Configuração

1. Copie o ambiente e ajuste:
   ```bash
   cp .env.example .env
   ```
2. **ETL** – em `services/etl/` crie `.env` com:
   - `DATABASE_URL`: conexão PostgreSQL (ex.: `postgresql://user:pass@localhost:5432/sentinela_gov`)
   - `PORTAL_TRANSPARENCIA_TOKEN`: chave da API (obtenha em [Portal da Transparência - Cadastro](https://portaldatransparencia.gov.br/api-de-dados/cadastrar-email))
3. **API** – em `services/api/` ou via `.env` na raiz:
   - `DATABASE_URL`, `JWT_SECRET`, `ETL_URL` (ex.: `http://127.0.0.1:8000`)
4. **WebApp** – `NEXT_PUBLIC_API_URL` (ex.: `http://localhost:3000`) se a API estiver em outra URL.

Sem o token do Portal, o ETL usa **dados de demonstração** (registros de R$ 1,00). Com token válido, as coletas passam a trazer **dados reais**.

---

## Desenvolvimento

### 1. Subir a infraestrutura

```bash
cd infra
docker-compose up -d postgres redis minio
```

### 2. Banco de dados

- O `init-db.sql` roda na primeira subida do Postgres (enums e tabelas).
- Na API, sincronize o Prisma:
  ```bash
  cd services/api && npm install && npx prisma db push
  ```

### 3. Serviços (em terminais separados)

| Serviço | Comando | URL |
|---------|---------|-----|
| ETL | `cd services/etl && pip install -r requirements.txt && uvicorn app.main:app --reload --port 8000` | http://localhost:8000 |
| API | `cd services/api && npm run dev` | http://localhost:3000 |
| WebApp | `cd services/webapp && npm run dev` | http://localhost:3001 |

### 4. Diagnóstico do ETL

- **Token carregado:** `GET http://localhost:8000/debug`
- **Teste da API do Portal:** `GET http://localhost:8000/debug/test-api`  
  (se retornar 401/403, gere uma nova chave no site do Portal e atualize `PORTAL_TRANSPARENCIA_TOKEN` em `services/etl/.env`)

### 5. Coletas

- **Uma coleta por tipo (mês atual):** no dashboard, “Executar todas as coletas (mês atual)”.
- **Vários meses:** em “Coletar dados reais mês a mês”, defina o período (ou “Últimos 12 meses”) e “Executar coletas por período”.

---

## Docker (stack completa)

```bash
cd infra
docker-compose up -d
```

- API: http://localhost:3000  
- ETL: http://localhost:8000  
- WebApp: http://localhost:3001  
- MinIO Console: http://localhost:9001  

---

## Produção (Kubernetes)

Manifests e instruções para deploy com HPA, múltiplas réplicas e Ingress: **[infra/k8s/README.md](infra/k8s/README.md)**.

---

## Licença

MIT
