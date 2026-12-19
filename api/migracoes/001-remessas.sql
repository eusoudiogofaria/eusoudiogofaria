-- Remessas para a transportadora (banco que já existe em produção). Aplicar uma vez com:
--   npx wrangler d1 execute alem-do-lucro --remote --file=migracoes/001-remessas.sql
ALTER TABLE pedidos ADD COLUMN remessa_id INTEGER;
CREATE INDEX IF NOT EXISTS pedidos_remessa ON pedidos(remessa_id);
CREATE TABLE IF NOT EXISTS remessas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  criada_em TEXT NOT NULL DEFAULT (datetime('now')),
  origem TEXT NOT NULL,
  total INTEGER NOT NULL DEFAULT 0,
  enviada_em TEXT,
  enviada_para TEXT,
  email_id TEXT
);
CREATE TABLE IF NOT EXISTS config (
  chave TEXT PRIMARY KEY,
  valor TEXT
);
