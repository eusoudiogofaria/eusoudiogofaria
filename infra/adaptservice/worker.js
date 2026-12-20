// adaptservice.api.br: página institucional da Adapt Service e ponto de retorno do Asaas.
// O Asaas aceita um único site por conta, e o retorno depois do pagamento precisa ser nesse domínio.
// Cada loja manda o comprador para /retorno?loja=...&pedido=..., e daqui ele segue para a página da própria loja.

const LOJAS = {
  diogo: 'https://eusoudiogofaria.com.br',
  laiz: 'https://eusoulaizfaria.com.br',
};

export default {
  async fetch(req) {
    const url = new URL(req.url);
    if (url.hostname.startsWith('www.')) {
      url.hostname = url.hostname.slice(4);
      return Response.redirect(url.toString(), 301);
    }
    if (url.pathname === '/retorno' || url.pathname === '/retorno/') return retorno(url);
    if (url.pathname === '/' || url.pathname === '/index.html') return pagina();
    if (url.pathname === '/robots.txt') return new Response('User-agent: *\nAllow: /\n', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
    return new Response(null, { status: 302, headers: { location: '/' } });
  },
};

function retorno(url) {
  const base = LOJAS[url.searchParams.get('loja')];
  const pedido = url.searchParams.get('pedido') || '';
  if (!base) return new Response(null, { status: 302, headers: { location: '/' } });
  const destino = new URL('/obrigado', base);
  if (/^[0-9a-f-]{36}$/i.test(pedido)) destino.searchParams.set('pedido', pedido);
  return new Response(null, { status: 302, headers: { location: destino.toString(), 'cache-control': 'no-store' } });
}

function pagina() {
  return new Response(HTML, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=3600',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin',
    },
  });
}

const HTML = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Adapt Service</title>
<meta name="description" content="Adapt Service LTDA processa os pagamentos das lojas de Diogo Faria e Laiz Faria.">
<style>
  :root { color-scheme: light; --tinta: #1d1f23; --suave: #5b6068; --linha: #e3e1dc; --fundo: #f7f6f2; --acento: #2f5d50; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 17px/1.6 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: var(--tinta); background: var(--fundo); }
  main { max-width: 680px; margin: 0 auto; padding: 72px 24px 48px; }
  h1 { font-size: 2rem; line-height: 1.2; margin: 0 0 12px; letter-spacing: -0.01em; }
  h2 { font-size: 1.05rem; margin: 40px 0 12px; }
  p { margin: 0 0 12px; color: var(--suave); }
  .marca { font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; font-size: 0.8rem; color: var(--acento); margin-bottom: 24px; }
  ul { list-style: none; padding: 0; margin: 0; border-top: 1px solid var(--linha); }
  li { border-bottom: 1px solid var(--linha); padding: 14px 0; display: flex; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
  a { color: var(--acento); text-underline-offset: 3px; }
  footer { margin-top: 56px; padding-top: 20px; border-top: 1px solid var(--linha); font-size: 0.9rem; color: var(--suave); }
  footer p { margin: 0 0 4px; }
</style>
</head>
<body>
<main>
  <div class="marca">Adapt Service</div>
  <h1>Pagamentos das lojas de Diogo Faria e Laiz Faria</h1>
  <p>A Adapt Service LTDA é a empresa que processa os pagamentos (Pix, cartão e boleto) das lojas abaixo, por meio da plataforma Asaas. Se você viu o nome Adapt Service no seu comprovante ou na fatura do cartão, a compra foi feita em uma delas.</p>

  <h2>Lojas</h2>
  <ul>
    <li><span>Diogo Faria</span><a href="https://eusoudiogofaria.com.br">eusoudiogofaria.com.br</a></li>
    <li><span>Laiz Faria</span><a href="https://eusoulaizfaria.com.br">eusoulaizfaria.com.br</a></li>
  </ul>

  <h2>Dúvidas sobre uma compra</h2>
  <p>Escreva para <a href="mailto:contato@adaptservice.api.br">contato@adaptservice.api.br</a> com o nome do comprador e a data da compra. Pedidos, trocas e devoluções seguem as políticas da loja onde a compra foi feita.</p>

  <footer>
    <p>ADAPT SERVICE LTDA · CNPJ 57.147.202/0001-88</p>
    <p>Paracambi (RJ)</p>
  </footer>
</main>
</body>
</html>`;
