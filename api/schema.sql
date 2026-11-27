-- Banco D1 da API (Cloudflare). Aplicar com:
--   npx wrangler d1 execute alem-do-lucro --remote --file=schema.sql
CREATE TABLE IF NOT EXISTS pedidos (
  id TEXT PRIMARY KEY,
  criado_em TEXT NOT NULL DEFAULT (datetime('now')),
  formato TEXT NOT NULL CHECK (formato IN ('impresso','ebook')),
  nome TEXT NOT NULL,
  email TEXT NOT NULL,
  cpf TEXT NOT NULL,
  celular TEXT,
  endereco TEXT,            -- JSON (só impresso)
  frete_servico TEXT,
  frete_nome TEXT,
  frete_valor REAL DEFAULT 0,
  valor_livro REAL NOT NULL,
  valor_total REAL NOT NULL,
  asaas_customer TEXT,
  asaas_payment TEXT,
  me_cart_id TEXT,
  rastreio TEXT,
  status TEXT NOT NULL,     -- aguardando · pago · entregue (e-book) · separar · enviado (impresso)
  pago_em TEXT,
  entregue_em TEXT
);
CREATE INDEX IF NOT EXISTS pedidos_status ON pedidos(status);
CREATE INDEX IF NOT EXISTS pedidos_email ON pedidos(email);

CREATE TABLE IF NOT EXISTS leads (
  email TEXT PRIMARY KEY,
  soma INTEGER,
  fragil TEXT,
  consentimento INTEGER NOT NULL DEFAULT 1,
  criado_em TEXT NOT NULL
);
