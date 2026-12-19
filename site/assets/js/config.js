// Configuração da loja. Tudo o que precisa ser confirmado antes do lançamento está aqui.
// Preço confirmado: R$ 59,90 com frete grátis (o mesmo PRECO_IMPRESSO de api/wrangler.toml).
window.ADL_CONFIG = {
  precos: {
    impresso: 59.9, // R$ — preço com desconto (o que o comprador paga)
  },
  // preço anterior mostrado riscado na oferta (R$)
  precoDe: 90,
  // Link da página do e-book na Amazon (Kindle).
  kindleUrl: 'https://www.amazon.com.br/dp/B0HL6V1JY2',
  // Endereço da API (Cloudflare Worker em /api). Em produção fica no mesmo domínio.
  api: '/api',
  // E-mail de contato exibido no site.
  contato: 'contato@eusoudiogofaria.com.br',
};
