// API da página "Além do Lucro" — Cloudflare Worker
//
// Rotas
//   POST /api/frete              { cep }                         → opções PAC/SEDEX (Melhor Envio)
//   POST /api/checkout           { cliente, endereco }            → { pagamentoUrl } (fatura Asaas, só o livro)
//   POST /api/webhook/asaas      eventos do Asaas (pago → etiqueta no Melhor Envio; vencido; reembolsado)
//   POST /api/webhook/melhorenvio eventos do Melhor Envio (postado → rastreio; entregue)
//   GET  /api/interno/pedido/:id status do pedido para o n8n (cabeçalho X-Loja-Token)
//
// E-mails: a API não envia e-mail. Cada etapa vira um evento no n8n (POST N8N_WEBHOOK_URL),
// que monta e envia os e-mails (infra/n8n). Eventos: pedido.criado, pedido.pago, pedido.enviado,
// pedido.entregue, pagamento.vencido, pedido.reembolsado, lead.balanco.
//
// Frete grátis: o comprador paga só o livro; o frete mais barato é escolhido ao gerar a etiqueta.
// O e-book é vendido só no Kindle (Amazon); esta API não vende nem entrega PDF.
//   POST /api/lead               { email, soma, fragil }        → guarda o lead (com consentimento)
//
// Preços e frete são SEMPRE recalculados aqui; nada que vem do navegador é usado como valor.

import { soDigitos, round2, emailValido, cpfValido, iguaisSeguro } from './util.js';

// áreas do balanço da abertura → capítulo e página do livro (mesmos dados do sumário do site)
const AREAS = {
  tempo: ['Minha história', 14], familia: ['Família', 40], saude: ['Saúde física', 58],
  emocional: ['Força emocional', 74], intelectual: ['Intelectual', 84], espiritual: ['Espiritual', 96],
};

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
      else if (url.pathname === '/api/checkout' && req.method === 'POST') res = await checkout(req, env, ctx);
      else if (url.pathname === '/api/webhook/asaas' && req.method === 'POST') res = await webhookAsaas(req, env, ctx);
      else if (url.pathname === '/api/webhook/melhorenvio' && req.method === 'POST') res = await webhookMelhorEnvio(req, env, ctx);
      else if (url.pathname.startsWith('/api/interno/pedido/') && req.method === 'GET') res = await pedidoInterno(req, env, url.pathname.split('/').pop());
      else if (url.pathname === '/api/lead' && req.method === 'POST') res = await lead(req, env, ctx);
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
  if (!env.MELHORENVIO_TOKEN) return json({ erro: 'Cotação de frete indisponível.' }, 503);
  return json({ opcoes: await cotarFrete(env, c) });
}

// ---------------------------------------------------------------- checkout
async function checkout(req, env, ctx) {
  const p = await req.json();
  const cli = p.cliente || {};
  const cpf = soDigitos(cli.cpf);
  if (!cli.nome || !emailValido(cli.email) || !cpfValido(cpf)) return json({ erro: 'Confira nome, e-mail e CPF.' }, 400);
  const end = p.endereco || {};
  end.cep = soDigitos(end.cep);
  if (end.cep.length !== 8 || !end.rua || !end.numero || !end.cidade || !/^[A-Z]{2}$/.test(end.uf || '')) return json({ erro: 'Confira o endereço de entrega.' }, 400);
  // com o Melhor Envio ligado, confere se os Correios entregam no CEP antes de cobrar (o frete é por conta da loja)
  if (env.MELHORENVIO_TOKEN) {
    const opcoes = await cotarFrete(env, end.cep);
    if (!opcoes.length) return json({ erro: 'Não encontramos entrega dos Correios para esse CEP. Confira o número.' }, 400);
  }

  const total = round2(Number(env.PRECO_IMPRESSO));
  const id = crypto.randomUUID();
  const customer = await asaas(env, '/customers', {
    name: cli.nome, cpfCnpj: cpf, email: cli.email, mobilePhone: soDigitos(cli.celular),
    postalCode: end.cep, address: end.rua, addressNumber: end.numero, complement: end.complemento || undefined, province: end.bairro,
    notificationDisabled: true, // os e-mails ao cliente saem pelo n8n, com a identidade do livro
  });
  const venc = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
  const payment = await asaas(env, '/payments', {
    customer: customer.id, billingType: 'UNDEFINED', value: total, dueDate: venc,
    description: 'Livro Além do Lucro (impresso) — frete grátis', externalReference: id,
    callback: env.SITE_URL ? { successUrl: `${env.SITE_URL}/obrigado?pedido=${id}`, autoRedirect: true } : undefined,
  });
  await env.DB.prepare(
    `INSERT INTO pedidos (id, formato, nome, email, cpf, celular, endereco, frete_valor, valor_livro, valor_total, asaas_customer, asaas_payment, pagamento_url, vencimento, status)
     VALUES (?1, 'impresso', ?2, ?3, ?4, ?5, ?6, 0, ?7, ?7, ?8, ?9, ?10, ?11, 'aguardando')`
  ).bind(id, cli.nome, cli.email, cpf, soDigitos(cli.celular), JSON.stringify(end), total, customer.id, payment.id, payment.invoiceUrl, venc).run();
  ctx.waitUntil(notificarPedido(env, 'pedido.criado', id));
  return json({ pedido: id, pagamentoUrl: payment.invoiceUrl });
}

// ---------------------------------------------------------------- webhook
async function webhookAsaas(req, env, ctx) {
  // o token é configurado no painel do Asaas, na criação do webhook
  if (req.headers.get('asaas-access-token') !== env.ASAAS_WEBHOOK_TOKEN) return json({ erro: 'não autorizado' }, 401);
  const ev = await req.json();
  const pg = ev.payment || {};
  if (!pg.externalReference) return json({ ok: true });
  const pedido = await env.DB.prepare('SELECT * FROM pedidos WHERE id = ?1').bind(pg.externalReference).first();
  if (!pedido) return json({ ok: true });

  // cada transição só acontece uma vez (o Asaas pode repetir o mesmo evento)
  if (['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED'].includes(ev.event)) {
    const r = await env.DB.prepare("UPDATE pedidos SET status = 'pago', pago_em = datetime('now') WHERE id = ?1 AND status IN ('aguardando','vencido')").bind(pedido.id).run();
    // sem o Melhor Envio, o pedido fica 'pago' e a equipe envia por fora
    if (r.meta.changes) ctx.waitUntil((env.MELHORENVIO_TOKEN ? prepararEnvio(env, pedido) : Promise.resolve()).finally(() => notificarPedido(env, 'pedido.pago', pedido.id)));
  } else if (ev.event === 'PAYMENT_OVERDUE') {
    const r = await env.DB.prepare("UPDATE pedidos SET status = 'vencido' WHERE id = ?1 AND status = 'aguardando'").bind(pedido.id).run();
    if (r.meta.changes) ctx.waitUntil(notificarPedido(env, 'pagamento.vencido', pedido.id));
  } else if (['PAYMENT_REFUNDED', 'PAYMENT_PARTIALLY_REFUNDED'].includes(ev.event)) {
    const r = await env.DB.prepare("UPDATE pedidos SET status = 'reembolsado' WHERE id = ?1 AND status <> 'reembolsado'").bind(pedido.id).run();
    if (r.meta.changes) ctx.waitUntil(notificarPedido(env, 'pedido.reembolsado', pedido.id, { valor_reembolso: Number(pg.refundedValue || pg.value) || undefined }));
  }
  return json({ ok: true });
}

// Melhor Envio: configure em Integrações → Área Dev → seu app → Webhooks, com a URL
// https://SEU-DOMINIO/api/webhook/melhorenvio. A assinatura (X-ME-Signature) é o HMAC-SHA256
// do corpo com o "secret" do app, em base64.
async function webhookMelhorEnvio(req, env, ctx) {
  const corpo = await req.text();
  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.MELHORENVIO_WEBHOOK_SECRET || ''), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const assinatura = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', chave, new TextEncoder().encode(corpo)))));
  if (!env.MELHORENVIO_WEBHOOK_SECRET || !iguaisSeguro(assinatura, req.headers.get('x-me-signature') || '')) return json({ erro: 'não autorizado' }, 401);
  const ev = JSON.parse(corpo);
  const d = ev.data || {};
  const pedido = d.id && await env.DB.prepare('SELECT * FROM pedidos WHERE me_cart_id = ?1').bind(String(d.id)).first();
  if (!pedido) return json({ ok: true });
  if (ev.event === 'order.posted') {
    const codigo = d.tracking || d.self_tracking || null;
    const r = await env.DB.prepare("UPDATE pedidos SET status = 'enviado', rastreio = COALESCE(?2, rastreio) WHERE id = ?1 AND status IN ('pago','separar')").bind(pedido.id, codigo).run();
    if (r.meta.changes) ctx.waitUntil(notificarPedido(env, 'pedido.enviado', pedido.id));
  } else if (ev.event === 'order.delivered') {
    const r = await env.DB.prepare("UPDATE pedidos SET status = 'entregue', entregue_em = datetime('now') WHERE id = ?1 AND status <> 'entregue'").bind(pedido.id).run();
    if (r.meta.changes) ctx.waitUntil(notificarPedido(env, 'pedido.entregue', pedido.id));
  }
  return json({ ok: true });
}

// o n8n consulta o pedido antes do lembrete de pagamento
async function pedidoInterno(req, env, id) {
  if (!env.N8N_TOKEN || !iguaisSeguro(req.headers.get('x-loja-token') || '', env.N8N_TOKEN)) return json({ erro: 'não autorizado' }, 401);
  const p = await env.DB.prepare('SELECT * FROM pedidos WHERE id = ?1').bind(id).first();
  if (!p) return json({ erro: 'pedido não encontrado' }, 404);
  return json({ pedido: dadosPedido(p) });
}

// ---------------------------------------------------------------- impresso
async function prepararEnvio(env, pedido) {
  // Coloca a etiqueta no carrinho do Melhor Envio. A compra da etiqueta (que debita o saldo
  // do Melhor Envio) fica manual no painel, de propósito: alguém confere o pedido antes de pagar o frete.
  const end = JSON.parse(pedido.endereco);
  // frete grátis para o comprador: a loja usa o serviço mais barato disponível para o CEP
  const [servico] = await cotarFrete(env, end.cep);
  if (servico) await env.DB.prepare('UPDATE pedidos SET frete_servico = ?2, frete_nome = ?3, frete_valor = ?4 WHERE id = ?1').bind(pedido.id, servico.id, servico.nome, servico.preco).run();
  pedido.frete_nome = servico ? servico.nome : 'Correios';
  const r = await melhorEnvio(env, '/api/v2/me/cart', {
    service: Number(servico ? servico.id : 1),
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
}

// ---------------------------------------------------------------- lead
async function lead(req, env, ctx) {
  const { email: e, soma, fragil } = await req.json();
  if (!emailValido(e)) return json({ erro: 'E-mail inválido.' }, 400);
  await env.DB.prepare("INSERT INTO leads (email, soma, fragil, consentimento, criado_em) VALUES (?1, ?2, ?3, 1, datetime('now')) ON CONFLICT(email) DO UPDATE SET soma = ?2, fragil = ?3")
    .bind(e.toLowerCase(), Number(soma) || null, String(fragil || '').slice(0, 20)).run();
  const area = AREAS[fragil];
  ctx.waitUntil(notificar(env, 'lead.balanco', { email: e.toLowerCase(), soma: Number(soma) || null, fragil_nome: area?.[0], fragil_pagina: area?.[1] }));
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

// ---------------------------------------------------------------- avisos ao n8n (e-mails)
export function dadosPedido(p) {
  let endereco = null;
  try { endereco = p.endereco ? JSON.parse(p.endereco) : null; } catch (e) {}
  return {
    id: p.id, numero: p.id.slice(0, 8).toUpperCase(), status: p.status,
    nome: p.nome, email: p.email, celular: p.celular,
    valor_total: p.valor_total, frete_nome: p.frete_nome, endereco,
    pagamento_url: p.pagamento_url, vencimento: p.vencimento, pago_em: p.pago_em,
    rastreio: p.rastreio, rastreio_url: p.rastreio ? 'https://melhorrastreio.com.br/rastreio/' + encodeURIComponent(p.rastreio) : null,
  };
}

async function notificarPedido(env, evento, id, extra = {}) {
  const p = await env.DB.prepare('SELECT * FROM pedidos WHERE id = ?1').bind(id).first();
  if (p) await notificar(env, evento, { ...dadosPedido(p), ...extra });
}

async function notificar(env, evento, dados) {
  if (!env.N8N_WEBHOOK_URL || !env.N8N_TOKEN) { console.log('n8n não configurado; evento não enviado:', evento); return; }
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    try {
      const r = await fetch(env.N8N_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-loja-token': env.N8N_TOKEN },
        body: JSON.stringify({ evento, dados }),
      });
      if (r.ok) return;
      console.error('n8n', evento, r.status, await r.text());
    } catch (e) { console.error('n8n', evento, e.message); }
    await new Promise((ok) => setTimeout(ok, tentativa * 1000));
  }
}

// ---------------------------------------------------------------- utilidades
function json(d, status = 200, headers = {}) { return new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers } }); }
function corsHeaders(req, env) {
  const origem = req.headers.get('origin');
  const ok = origem && (origem === env.SITE_URL || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origem));
  return ok ? { 'access-control-allow-origin': origem, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', vary: 'origin' } : {};
}

