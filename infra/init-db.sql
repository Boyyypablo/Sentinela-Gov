-- Sentinela-Gov - Schema inicial PostgreSQL
-- Executado na primeira inicialização do container

-- Extensão para UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Enum para tipo de fundo
CREATE TYPE tipo_fundo AS ENUM ('seguranca', 'saude', 'transito');

-- Enum para status da coleta
CREATE TYPE status_coleta AS ENUM ('pendente', 'em_execucao', 'concluida', 'erro');

-- Enum para tipo de anomalia
CREATE TYPE tipo_anomalia AS ENUM ('inconsistencia', 'gasto_suspeito', 'variacao_abrupta', 'duplicidade');

-- Tabela: Fundo
CREATE TABLE fundo (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tipo tipo_fundo NOT NULL,
    nome VARCHAR(255) NOT NULL,
    fonte_url VARCHAR(500),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(tipo, nome)
);

-- Tabela: Coleta
CREATE TABLE coleta (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    fundo_id UUID NOT NULL REFERENCES fundo(id) ON DELETE CASCADE,
    executada_em TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    status status_coleta DEFAULT 'pendente',
    registros_processados INTEGER DEFAULT 0,
    erro_mensagem TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_coleta_fundo ON coleta(fundo_id);
CREATE INDEX idx_coleta_executada ON coleta(executada_em DESC);
CREATE INDEX idx_coleta_status ON coleta(status);

-- Tabela: Despesa (particionada por data para escalabilidade)
CREATE TABLE despesa (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    coleta_id UUID NOT NULL REFERENCES coleta(id) ON DELETE CASCADE,
    valor DECIMAL(18, 2) NOT NULL,
    data DATE NOT NULL,
    descricao TEXT,
    codigo_empenho VARCHAR(100),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_despesa_coleta ON despesa(coleta_id);
CREATE INDEX idx_despesa_data ON despesa(data);
CREATE INDEX idx_despesa_valor ON despesa(valor);
CREATE INDEX idx_despesa_metadata ON despesa USING GIN(metadata);

-- Tabela: Anomalia
CREATE TABLE anomalia (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    coleta_id UUID NOT NULL REFERENCES coleta(id) ON DELETE CASCADE,
    tipo tipo_anomalia NOT NULL,
    descricao TEXT NOT NULL,
    detalhes JSONB DEFAULT '{}',
    severidade VARCHAR(20) DEFAULT 'media',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_anomalia_coleta ON anomalia(coleta_id);
CREATE INDEX idx_anomalia_tipo ON anomalia(tipo);
CREATE INDEX idx_anomalia_created ON anomalia(created_at DESC);

-- Tabela: Usuario (para API de consumo)
CREATE TABLE usuario (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    senha_hash VARCHAR(255) NOT NULL,
    nome VARCHAR(255),
    ativo BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_usuario_email ON usuario(email);

-- Tabela: Alerta
CREATE TABLE alerta (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    usuario_id UUID REFERENCES usuario(id) ON DELETE CASCADE,
    anomalia_id UUID REFERENCES anomalia(id) ON DELETE CASCADE,
    canal VARCHAR(50) NOT NULL,
    enviado_em TIMESTAMP WITH TIME ZONE,
    status VARCHAR(20) DEFAULT 'pendente',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_alerta_usuario ON alerta(usuario_id);
CREATE INDEX idx_alerta_anomalia ON alerta(anomalia_id);

-- Inserir fundos iniciais
INSERT INTO fundo (tipo, nome, fonte_url) VALUES
    ('seguranca', 'Fundo Nacional de Segurança Pública', 'https://portaldatransparencia.gov.br/api-de-dados'),
    ('saude', 'Fundo Nacional de Saúde', 'https://portaldatransparencia.gov.br/api-de-dados'),
    ('transito', 'Fundo Nacional de Segurança e Educação de Trânsito', 'https://portaldatransparencia.gov.br/api-de-dados');
