// API da página "Além do Lucro" — Cloudflare Worker
//
// Rotas
//   POST /api/frete              { cep }                         → opções PAC/SEDEX (Melhor Envio)
//   POST /api/checkout           { formato, cliente, endereco, frete } → { pagamentoUrl } (fatura Asaas)
//   POST /api/webhook/asaas      eventos do Asaas (pagamento confirmado → entrega)
//   GET  /api/ebook/:pedido?t=   download do PDF carimbado com nome e e-mail do comprador
//   POST /api/lead               { email, soma, fragil }        → guarda o lead (com consentimento)
//
// Preços e frete são SEMPRE recalculados aqui; nada que vem do navegador é usado como valor.

import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { soDigitos, round2, emailValido, escapar, cpfValido } from './util.js';

const LIVRO = {
  nome: 'Livro Além do Lucro — Diogo Faria (impresso)',
  // pacote: envelope com o livro de 15,8 × 22,8 cm e 108 páginas
  pacote: { width: 17, height: 3, length: 25, weight: 0.3 },
};

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    try {
      let res;
      if (url.pathname === '/api/frete' && req.method === 'POST') res = await frete(req, env);
      else if (url.pathname === '/api/checkout' && req.method === 'POST') res = await checkout(req, env);
      else if (url.pathname === '/api/webhook/asaas' && req.method === 'POST') res = await webhookAsaas(req, env, ctx);
      else if (url.pathname.startsWith('/api/ebook/') && req.method === 'GET') res = await baixarEbook(url, env);
      else if (url.pathname === '/api/lead' && req.method === 'POST') res = await lead(req, env);
      else res = json({ erro: 'Rota não encontrada.' }, 404);
      for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
      return res;
    } catch (e) {
      console.error(e);
      return json({ erro: 'Erro interno. Tente de novo em instantes.' }, 500, cors);
    }
  },
};

// ---------------------------------------------------------------- frete
async function cotarFrete(env, cepDestino) {
  const r = await melhorEnvio(env, '/api/v2/me/shipment/calculate', {
    from: { postal_code: env.REMETENTE_CEP },
    to: { postal_code: cepDestino },
    package: LIVRO.pacote,
    options: { insurance_value: Number(env.PRECO_IMPRESSO), receipt: false, own_hand: false },
    services: env.SERVICOS_FRETE || '1,2', // 1 = PAC, 2 = SEDEX (Correios)
  });
  return (Array.isArray(r) ? r : [])
    .filter((s) => !s.error && s.price)
    .map((s) => ({
      id: String(s.id),
      nome: `${s.company?.name || 'Correios'} ${s.name}`,
      preco: Number(s.custom_price || s.price),
      prazo: Number(s.custom_delivery_time || s.delivery_time),
    }))
    .sort((a, b) => a.preco - b.preco);
}

async function frete(req, env) {
  const { cep } = await req.json();
  const c = soDigitos(cep);
  if (c.length !== 8) return json({ erro: 'CEP inválido.' }, 400);
  return json({ opcoes: await cotarFrete(env, c) });
}

// ---------------------------------------------------------------- checkout
async function checkout(req, env) {
  const p = await req.json();
  const formato = p.formato === 'ebook' ? 'ebook' : 'impresso';
  const cli = p.cliente || {};
  const cpf = soDigitos(cli.cpf);
  if (!cli.nome || !emailValido(cli.email) || !cpfValido(cpf)) return json({ erro: 'Confira nome, e-mail e CPF.' }, 400);

  let valorLivro = Number(formato === 'ebook' ? env.PRECO_EBOOK : env.PRECO_IMPRESSO);
  let freteEscolhido = null;
  let end = null;
  if (formato === 'impresso') {
    end = p.endereco || {};
    end.cep = soDigitos(end.cep);
    if (end.cep.length !== 8 || !end.rua || !end.numero || !end.cidade || !/^[A-Z]{2}$/.test(end.uf || '')) return json({ erro: 'Confira o endereço de entrega.' }, 400);
    const opcoes = await cotarFrete(env, end.cep);
    freteEscolhido = opcoes.find((o) => o.id === String(p.frete?.id));
    if (!freteEscolhido) return json({ erro: 'Escolha de novo a opção de entrega.' }, 400);
  }
  const total = round2(valorLivro + (freteEscolhido ? freteEscolhido.preco : 0));
  const id = crypto.randomUUID();

  // cliente no Asaas
  const customer = await asaas(env, '/customers', {
    name: cli.nome, cpfCnpj: cpf, email: cli.email, mobilePhone: soDigitos(cli.celular),
    ...(end ? { postalCode: end.cep, address: end.rua, addressNumber: end.numero, complement: end.complemento || undefined, province: end.bairro } : {}),
    notificationDisabled: false,
  });

  // cobrança: o comprador escolhe Pix, cartão ou boleto na fatura
  const venc = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
  const payment = await asaas(env, '/payments', {
    customer: customer.id,
    billingType: 'UNDEFINED',
    value: total,
    dueDate: venc,
    description: formato === 'ebook' ? 'E-book Além do Lucro (PDF)' : `Livro Além do Lucro (impresso) + frete ${freteEscolhido.nome}`,
    externalReference: id,
    callback: env.SITE_URL ? { successUrl: `${env.SITE_URL}/obrigado.html?pedido=${id}`, autoRedirect: true } : undefined,
  });

  await env.DB.prepare(
    `INSERT INTO pedidos (id, formato, nome, email, cpf, celular, endereco, frete_servico, frete_nome, frete_valor, valor_livro, valor_total, asaas_customer, asaas_payment, status)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, 'aguardando')`
  ).bind(id, formato, cli.nome, cli.email, cpf, soDigitos(cli.celular), end ? JSON.stringify(end) : null,
    freteEscolhido?.id || null, freteEscolhido?.nome || null, freteEscolhido?.preco || 0, valorLivro, total, customer.id, payment.id).run();

  return json({ pedido: id, pagamentoUrl: payment.invoiceUrl });
}

// ---------------------------------------------------------------- webhook
async function webhookAsaas(req, env, ctx) {
  // o token é configurado no painel do Asaas, na criação do webhook
  if (req.headers.get('asaas-access-token') !== env.ASAAS_WEBHOOK_TOKEN) return json({ erro: 'não autorizado' }, 401);
  const ev = await req.json();
  const pg = ev.payment || {};
  if (!['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED'].includes(ev.event)) return json({ ok: true });

  const pedido = await env.DB.prepare('SELECT * FROM pedidos WHERE id = ?1').bind(pg.externalReference).first();
  if (!pedido || pedido.status !== 'aguardando') return json({ ok: true }); // idempotente
  await env.DB.prepare("UPDATE pedidos SET status = 'pago', pago_em = datetime('now') WHERE id = ?1").bind(pedido.id).run();

  // entrega fora do tempo de resposta do webhook
  ctx.waitUntil(pedido.formato === 'ebook' ? entregarEbook(env, pedido) : prepararEnvio(env, pedido));
  return json({ ok: true });
}

// ---------------------------------------------------------------- e-book
async function assinar(env, texto) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.LINK_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(texto));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function entregarEbook(env, pedido) {
  const expira = Date.now() + 7 * 864e5;
  const t = `${expira}.${await assinar(env, `${pedido.id}.${expira}`)}`;
  const link = `${env.SITE_URL}/api/ebook/${pedido.id}?t=${t}`;
  await email(env, pedido.email, 'Seu e-book Além do Lucro chegou', `
    <p>Olá, ${escapar(pedido.nome.split(' ')[0])}.</p>
    <p>Obrigado por comprar <strong>Além do Lucro</strong>. Seu PDF está pronto:</p>
    <p><a href="${link}">Baixar o e-book</a> (o link vale por 7 dias).</p>
    <p>O arquivo leva o seu nome e e-mail no rodapé das páginas. Ele é seu: por favor, não compartilhe.</p>
    <p>“Todo resultado começa com uma decisão: cuidar do que realmente importa.” — Diogo Faria</p>`);
  await env.DB.prepare("UPDATE pedidos SET status = 'entregue', entregue_em = datetime('now') WHERE id = ?1").bind(pedido.id).run();
}

async function baixarEbook(url, env) {
  const id = url.pathname.split('/').pop();
  const [exp, sig] = (url.searchParams.get('t') || '').split('.');
  if (!exp || Number(exp) < Date.now() || sig !== await assinar(env, `${id}.${exp}`)) return json({ erro: 'Link inválido ou expirado. Responda o e-mail da compra que enviamos um novo.' }, 403);
  const pedido = await env.DB.prepare("SELECT * FROM pedidos WHERE id = ?1 AND formato = 'ebook' AND status IN ('pago','entregue')").bind(id).first();
  if (!pedido) return json({ erro: 'Pedido não encontrado.' }, 404);

  const obj = await env.ARQUIVOS.get(env.EBOOK_CHAVE || 'alem-do-lucro.pdf');
  if (!obj) return json({ erro: 'Arquivo indisponível no momento.' }, 503);
  const pdf = await PDFDocument.load(await obj.arrayBuffer());
  const fonte = await pdf.embedFont(StandardFonts.Helvetica);
  const marca = `Exemplar de ${pedido.nome} · ${pedido.email} · pedido ${pedido.id.slice(0, 8)}`;
  for (const pagina of pdf.getPages()) {
    const { width } = pagina.getSize();
    const tam = 6.5;
    const w = fonte.widthOfTextAtSize(marca, tam);
    pagina.drawText(marca, { x: (width - w) / 2, y: 10, size: tam, font: fonte, color: rgb(0.45, 0.42, 0.38) });
  }
  const bytes = await pdf.save();
  return new Response(bytes, { headers: { 'content-type': 'application/pdf', 'content-disposition': 'attachment; filename="Alem-do-Lucro-Diogo-Faria.pdf"', 'cache-control': 'private, no-store' } });
}

// ---------------------------------------------------------------- impresso
async function prepararEnvio(env, pedido) {
  // Coloca a etiqueta no carrinho do Melhor Envio. A compra da etiqueta (que debita o saldo
  // do Melhor Envio) fica manual no painel, de propósito: alguém confere o pedido antes de pagar o frete.
  const end = JSON.parse(pedido.endereco);
  const r = await melhorEnvio(env, '/api/v2/me/cart', {
    service: Number(pedido.frete_servico),
    from: {
      name: env.REMETENTE_NOME, phone: env.REMETENTE_TELEFONE, email: env.REMETENTE_EMAIL, document: env.REMETENTE_CPF || undefined,
      company_document: env.REMETENTE_CNPJ || undefined, address: env.REMETENTE_RUA, number: env.REMETENTE_NUMERO,
      district: env.REMETENTE_BAIRRO, city: env.REMETENTE_CIDADE, state_abbr: env.REMETENTE_UF, postal_code: env.REMETENTE_CEP, country_id: 'BR',
    },
    to: {
      name: pedido.nome, phone: pedido.celular, email: pedido.email, document: pedido.cpf, address: end.rua, number: end.numero,
      complement: end.complemento || undefined, district: end.bairro, city: end.cidade, state_abbr: end.uf, postal_code: end.cep, country_id: 'BR',
    },
    products: [{ name: LIVRO.nome, quantity: 1, unitary_value: pedido.valor_livro }],
    volumes: [LIVRO.pacote],
    options: { insurance_value: pedido.valor_livro, receipt: false, own_hand: false, reverse: false, non_commercial: env.DECLARACAO_CONTEUDO === '1', tags: [{ tag: pedido.id.slice(0, 8) }] },
  });
  await env.DB.prepare("UPDATE pedidos SET status = 'separar', me_cart_id = ?2 WHERE id = ?1").bind(pedido.id, r.id || null).run();
  await email(env, pedido.email, 'Recebemos o seu pedido de Além do Lucro', `
    <p>Olá, ${escapar(pedido.nome.split(' ')[0])}.</p>
    <p>Seu pagamento foi confirmado. O livro vai para <strong>${escapar(end.rua)}, ${escapar(end.numero)} — ${escapar(end.cidade)}/${escapar(end.uf)}</strong> por ${escapar(pedido.frete_nome)}.</p>
    <p>Assim que for postado, mandamos o código de rastreio.</p>`);
  if (env.AVISO_EMAIL) await email(env, env.AVISO_EMAIL, `Novo pedido impresso ${pedido.id.slice(0, 8)}`, `<p>${escapar(pedido.nome)} · ${escapar(end.cidade)}/${escapar(end.uf)} · ${escapar(pedido.frete_nome)}. Etiqueta no carrinho do Melhor Envio.</p>`);
}

// ---------------------------------------------------------------- lead
async function lead(req, env) {
  const { email: e, soma, fragil } = await req.json();
  if (!emailValido(e)) return json({ erro: 'E-mail inválido.' }, 400);
  await env.DB.prepare("INSERT INTO leads (email, soma, fragil, consentimento, criado_em) VALUES (?1, ?2, ?3, 1, datetime('now')) ON CONFLICT(email) DO UPDATE SET soma = ?2, fragil = ?3")
    .bind(e.toLowerCase(), Number(soma) || null, String(fragil || '').slice(0, 20)).run();
  return json({ ok: true });
}

// ---------------------------------------------------------------- serviços externos
async function asaas(env, path, body) {
  const base = env.ASAAS_AMBIENTE === 'producao' ? 'https://api.asaas.com/v3' : 'https://api-sandbox.asaas.com/v3';
  const r = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', access_token: env.ASAAS_API_KEY, 'user-agent': 'alem-do-lucro-site' }, body: JSON.stringify(body) });
  const d = await r.json();
  if (!r.ok) throw new Error('Asaas ' + path + ': ' + JSON.stringify(d.errors || d));
  return d;
}

async function melhorEnvio(env, path, body) {
  const base = env.MELHORENVIO_AMBIENTE === 'producao' ? 'https://melhorenvio.com.br' : 'https://sandbox.melhorenvio.com.br';
  const r = await fetch(base + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json', authorization: 'Bearer ' + env.MELHORENVIO_TOKEN, 'user-agent': `Alem do Lucro (${env.REMETENTE_EMAIL})` },
    body: JSON.stringify(body),
  });
  const d = await r.json();
  if (!r.ok) throw new Error('Melhor Envio ' + path + ': ' + JSON.stringify(d));
  return d;
}

async function email(env, para, assunto, html) {
  if (!env.RESEND_API_KEY) { console.log('E-mail não enviado (RESEND_API_KEY ausente):', para, assunto); return; }
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_REMETENTE, to: [para], subject: assunto, html: `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#161412">${html}</div>` }),
  });
  if (!r.ok) console.error('Resend', await r.text());
}

// ---------------------------------------------------------------- utilidades
function json(d, status = 200, headers = {}) { return new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers } }); }
function corsHeaders(req, env) {
  const origem = req.headers.get('origin');
  const ok = origem && (origem === env.SITE_URL || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origem));
  return ok ? { 'access-control-allow-origin': origem, 'access-control-allow-methods': 'POST, GET, OPTIONS', 'access-control-allow-headers': 'content-type', vary: 'origin' } : {};
}

