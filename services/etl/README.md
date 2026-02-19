# Sentinela-Gov ETL

Motor de coleta e processamento de dados de fundos públicos.

## Python 3.11 ou 3.12 (recomendado no Windows)

Python 3.14 ainda não tem wheels pré-compilados para muitas dependências. Use Python 3.12:

```powershell
# Instale Python 3.12: https://www.python.org/downloads/release/python-3120/

# Crie ambiente virtual
py -3.12 -m venv venv

# Ative (PowerShell)
.\venv\Scripts\Activate.ps1

# Instale dependências
pip install -r requirements.txt
```

## Executar

```powershell
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
