// Configuração da loja. Tudo o que precisa ser confirmado antes do lançamento está aqui.
// ⚠️ PREÇOS DE EXEMPLO: substituir pelos valores definidos com o Diogo.
window.ADL_CONFIG = {
  precos: {
    impresso: 59.9, // R$ — preço com desconto (o que o comprador paga)
  },
  // preço anterior mostrado riscado na oferta (R$)
  precoDe: 90,
  // Link da página do livro na Amazon (Kindle). Preencher com o link do KDP quando publicado.
  kindleUrl: '',
  // Endereço da API (Cloudflare Worker em /api). Em produção fica no mesmo domínio.
  api: '/api',
  // Contato que aparece no rodapé. ⚠️ EXEMPLO.
  contato: 'contato@alemdolucro.com.br',
};
