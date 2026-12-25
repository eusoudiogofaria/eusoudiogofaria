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
<title>Adapt Service · Integradora de soluções</title>
<meta name="description" content="Adapt Service, integradora de soluções.">
<meta name="theme-color" content="#000000">
<style>
  html, body { height: 100%; margin: 0; }
  body { background: #000; color: #fff; display: grid; place-items: center; text-align: center; padding: 24px; box-sizing: border-box;
         font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  h1 { margin: 0; font-size: clamp(1.8rem, 6vw, 3.2rem); font-weight: 600; letter-spacing: 0.04em; }
  p { margin: 12px 0 0; font-size: clamp(0.85rem, 2.4vw, 1.05rem); letter-spacing: 0.3em; text-transform: uppercase; color: #9a9a9a; }
</style>
</head>
<body>
<main>
  <h1>Adapt Service</h1>
  <p>Integradora de soluções</p>
</main>
</body>
</html>`;
