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
// Painel de vendas (site/painel.html), protegido pela senha do secret PAINEL_SENHA:
//   POST /api/painel/entrar      { senha }                       → cookie de sessão (12 h)
//   POST /api/painel/sair
//   GET  /api/painel/pedidos     ?status=&q=                     → { resumo, pedidos }
//   POST /api/painel/pedidos/:id/enviado  { rastreio }           → status enviado + e-mail ao cliente
//   POST /api/painel/pedidos/:id/entregue                        → status entregue + e-mail ao cliente
//   GET  /api/painel/remessas                                    → remessas para a transportadora + e-mail dela
//   GET  /api/painel/remessas/:id/arquivo                        → o arquivo (CSV no modelo da transportadora)
//   POST /api/painel/remessas/enviar { remessa_id?, para }       → gera (sem id) ou reenvia, pelo n8n, agora
//   POST /api/painel/config      { transportadora_email }
//
// Remessa diária (transportadora): o n8n chama na virada do dia, com X-Loja-Token:
//   POST /api/interno/remessa/diaria                             → junta os pagos ainda sem remessa e devolve
//                                                                  as remessas a enviar, com o arquivo em base64
//   POST /api/interno/remessa/:id/enviada { para, email_id }     → registra o envio (pedidos → transportadora)
//
// Preços e frete são SEMPRE recalculados aqui; nada que vem do navegador é usado como valor.

import { soDigitos, round2, emailValido, cpfValido, iguaisSeguro, arquivoRemessa, base64Utf8, reembolsoAsaas } from './util.js';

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
      else if (url.pathname.startsWith('/api/interno/remessa/') && req.method === 'POST') res = await remessaInterna(req, env, url);
      else if (url.pathname === '/api/lead' && req.method === 'POST') res = await lead(req, env, ctx);
      else if (url.pathname.startsWith('/api/painel/')) { res = await painel(req, env, ctx, url); res.headers.set('cache-control', 'no-store'); }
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
    // o Asaas aceita um único site por conta (adaptservice.api.br): o comprador volta por lá e segue para /obrigado desta loja
    callback: { successUrl: `${env.RETORNO_URL || 'https://adaptservice.api.br/retorno'}?loja=${env.LOJA || 'diogo'}&pedido=${id}`, autoRedirect: true },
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
    const { parcial, valor } = reembolsoAsaas(pg, pedido.valor_total, ev.event === 'PAYMENT_PARTIALLY_REFUNDED');
    if (r.meta.changes) ctx.waitUntil(notificarPedido(env, 'pedido.reembolsado', pedido.id, { valor_reembolso: valor, ...(parcial ? { reembolso_parcial: true } : {}) }));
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

// ---------------------------------------------------------------- painel de vendas
// Entrar gera um cookie assinado (HMAC com a própria senha) que vale 12 h.
// Trocar a senha (npx wrangler secret put PAINEL_SENHA) derruba todas as sessões abertas.
const PAINEL_HORAS = 12;
// pedidos que contam como venda (pagos, em qualquer etapa da entrega)
const VENDIDOS = ['pago', 'separar', 'transportadora', 'enviado', 'entregue'];

async function painel(req, env, ctx, url) {
  const rota = url.pathname.slice('/api/painel'.length);
  if (rota === '/entrar' && req.method === 'POST') {
    if (!env.PAINEL_SENHA) return json({ erro: 'Painel ainda não configurado: falta a senha (PAINEL_SENHA).' }, 503);
    const { senha } = await req.json().catch(() => ({}));
    if (!iguaisSeguro(String(senha || ''), env.PAINEL_SENHA)) {
      await new Promise((ok) => setTimeout(ok, 800)); // atrasa quem tenta adivinhar
      return json({ erro: 'Senha incorreta.' }, 401);
    }
    const exp = Date.now() + PAINEL_HORAS * 3600e3;
    return json({ ok: true }, 200, { 'set-cookie': cookiePainel(`${exp}.${await assinaturaPainel(env, exp)}`, PAINEL_HORAS * 3600) });
  }
  if (rota === '/sair' && req.method === 'POST') return json({ ok: true }, 200, { 'set-cookie': cookiePainel('', 0) });
  if (!(await painelAutorizado(req, env))) return json({ erro: 'Entre com a senha.' }, 401);

  if (rota === '/pedidos' && req.method === 'GET') {
    const status = url.searchParams.get('status') || '';
    const q = (url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 80);
    const filtros = [];
    const args = [];
    if (status === 'vendidos') filtros.push(`status IN (${VENDIDOS.map((s) => `'${s}'`).join(',')})`);
    else if (status === 'enviar') filtros.push("status IN ('pago','separar')");
    else if (status) { args.push(status); filtros.push(`status = ?${args.length}`); }
    if (q) {
      args.push(`%${q}%`);
      const n = args.length;
      const cpf = soDigitos(q);
      let cond = `lower(nome) LIKE ?${n} OR lower(email) LIKE ?${n} OR lower(id) LIKE ?${n} OR lower(COALESCE(rastreio,'')) LIKE ?${n}`;
      if (cpf.length >= 3) { args.push(`%${cpf}%`); cond += ` OR cpf LIKE ?${args.length}`; }
      filtros.push(`(${cond})`);
    }
    const where = filtros.length ? 'WHERE ' + filtros.join(' AND ') : '';
    const lista = await env.DB.prepare(`SELECT * FROM pedidos ${where} ORDER BY criado_em DESC, rowid DESC LIMIT 300`).bind(...args).all();
    const grupos = await env.DB.prepare('SELECT status, count(*) AS n, COALESCE(sum(valor_total), 0) AS total FROM pedidos GROUP BY status').bind().all();
    const por = Object.fromEntries(grupos.results.map((g) => [g.status, g]));
    const soma = (lista, campo) => round2(lista.reduce((t, s) => t + Number(por[s]?.[campo] || 0), 0));
    return json({
      resumo: {
        vendidos: soma(VENDIDOS, 'n'), receita: soma(VENDIDOS, 'total'),
        enviar: soma(['pago', 'separar'], 'n'), aguardando: soma(['aguardando'], 'n'),
        por_status: Object.fromEntries(grupos.results.map((g) => [g.status, g.n])),
      },
      pedidos: lista.results.map((p) => ({ ...dadosPedido(p), cpf: p.cpf, criado_em: p.criado_em, entregue_em: p.entregue_em, remessa_id: p.remessa_id })),
    });
  }

  const m = rota.match(/^\/pedidos\/([\w-]{8,40})\/(enviado|entregue)$/);
  if (m && req.method === 'POST') {
    const [, id, acao] = m;
    let r;
    if (acao === 'enviado') {
      const { rastreio } = await req.json().catch(() => ({}));
      const codigo = String(rastreio || '').replace(/\s/g, '').toUpperCase().slice(0, 40);
      if (codigo && codigo.length < 5) return json({ erro: 'Confira o código de rastreio.' }, 400);
      r = await env.DB.prepare("UPDATE pedidos SET status = 'enviado', rastreio = COALESCE(?2, rastreio) WHERE id = ?1 AND status IN ('pago','separar','transportadora')").bind(id, codigo || null).run();
    } else {
      r = await env.DB.prepare("UPDATE pedidos SET status = 'entregue', entregue_em = datetime('now') WHERE id = ?1 AND status = 'enviado'").bind(id).run();
    }
    if (!r.meta.changes) return json({ erro: 'Esse pedido já não está nessa etapa. Atualize a lista.' }, 409);
    ctx.waitUntil(notificarPedido(env, acao === 'enviado' ? 'pedido.enviado' : 'pedido.entregue', id));
    const p = await env.DB.prepare('SELECT * FROM pedidos WHERE id = ?1').bind(id).first();
    return json({ pedido: { ...dadosPedido(p), cpf: p.cpf, criado_em: p.criado_em, entregue_em: p.entregue_em, remessa_id: p.remessa_id } });
  }

  if (rota === '/remessas' && req.method === 'GET') {
    const lista = await env.DB.prepare('SELECT * FROM remessas ORDER BY id DESC LIMIT 60').bind().all();
    const pend = await env.DB.prepare("SELECT count(*) AS n FROM pedidos WHERE status IN ('pago','separar') AND remessa_id IS NULL").bind().first();
    return json({ transportadora_email: await config(env, 'transportadora_email'), pendentes: pend.n, remessas: lista.results });
  }
  const arq = rota.match(/^\/remessas\/(\d+)\/arquivo$/);
  if (arq && req.method === 'GET') {
    const r = await remessaComArquivo(env, Number(arq[1]));
    if (!r) return json({ erro: 'Remessa não encontrada.' }, 404);
    return new Response(r.csv, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${r.arquivo.nome}"` } });
  }
  if (rota === '/remessas/enviar' && req.method === 'POST') {
    const b = await req.json().catch(() => ({}));
    const para = String(b.para || '').trim().toLowerCase();
    if (!emailValido(para)) return json({ erro: 'Informe um e-mail válido para enviar.' }, 400);
    let rid = Number(b.remessa_id) || null;
    if (!rid) {
      rid = await criarRemessa(env, 'manual');
      if (!rid) return json({ erro: 'Não há pedidos pagos fora de remessa para enviar agora.' }, 409);
    }
    const r = await remessaComArquivo(env, rid);
    if (!r) return json({ erro: 'Remessa não encontrada.' }, 404);
    const ok = await enviarRemessaPeloN8n(env, { remessas: [{ ...r.dados, para }], manual: true });
    const atual = await env.DB.prepare('SELECT * FROM remessas WHERE id = ?1').bind(rid).first();
    if (!ok) return json({ erro: `A remessa #${rid} está pronta, mas o e-mail não saiu (o n8n não confirmou). Tente reenviar ou baixe o arquivo.`, remessa: atual }, 502);
    return json({ remessa: atual });
  }
  if (rota === '/config' && req.method === 'POST') {
    const b = await req.json().catch(() => ({}));
    const email = String(b.transportadora_email || '').trim().toLowerCase();
    if (email && !emailValido(email)) return json({ erro: 'E-mail inválido.' }, 400);
    await env.DB.prepare('INSERT INTO config (chave, valor) VALUES (?1, ?2) ON CONFLICT(chave) DO UPDATE SET valor = ?2').bind('transportadora_email', email || null).run();
    return json({ transportadora_email: email || null });
  }
  return json({ erro: 'Rota não encontrada.' }, 404);
}

// ---------------------------------------------------------------- remessa para a transportadora
// Um pedido pago entra em UMA remessa (a próxima a ser gerada). Gerar é atômico: o UPDATE só pega quem
// ainda não tem remessa, então duas gerações ao mesmo tempo não repetem pedido.
async function criarRemessa(env, origem) {
  // confere antes, para não gastar número de remessa à toa (os números aparecem no painel e no arquivo)
  const pend = await env.DB.prepare("SELECT count(*) AS n FROM pedidos WHERE status IN ('pago','separar') AND remessa_id IS NULL").bind().first();
  if (!pend.n) return null;
  const nova = await env.DB.prepare('INSERT INTO remessas (origem) VALUES (?1)').bind(origem).run();
  const rid = nova.meta.last_row_id;
  const r = await env.DB.prepare("UPDATE pedidos SET remessa_id = ?1 WHERE status IN ('pago','separar') AND remessa_id IS NULL").bind(rid).run();
  if (!r.meta.changes) { await env.DB.prepare('DELETE FROM remessas WHERE id = ?1').bind(rid).run(); return null; }
  await env.DB.prepare('UPDATE remessas SET total = ?2 WHERE id = ?1').bind(rid, r.meta.changes).run();
  return rid;
}

async function remessaComArquivo(env, rid) {
  const rem = await env.DB.prepare('SELECT * FROM remessas WHERE id = ?1').bind(rid).first();
  if (!rem) return null;
  const pedidos = (await env.DB.prepare('SELECT * FROM pedidos WHERE remessa_id = ?1 ORDER BY pago_em, criado_em').bind(rid).all()).results;
  const csv = arquivoRemessa(pedidos);
  const dia = dataBrasilia(rem.criada_em);
  const arquivo = { nome: `remessa-alem-do-lucro-${dia.iso}-${rid}.csv`, base64: base64Utf8(csv) };
  return {
    csv, arquivo,
    dados: {
      id: rid, data: dia.br, origem: rem.origem, total: pedidos.length, arquivo,
      pedidos: pedidos.map((p) => { const d = dadosPedido(p); return { numero: d.numero, nome: d.nome, cidade: d.endereco?.cidade, uf: d.endereco?.uf }; }),
    },
  };
}

async function remessaInterna(req, env, url) {
  if (!env.N8N_TOKEN || !iguaisSeguro(req.headers.get('x-loja-token') || '', env.N8N_TOKEN)) return json({ erro: 'não autorizado' }, 401);
  if (url.pathname === '/api/interno/remessa/diaria') {
    await criarRemessa(env, 'automatica');
    // além da nova, reenvia as que ficaram sem envio (e-mail que falhou ou transportadora sem e-mail)
    const abertas = (await env.DB.prepare('SELECT id FROM remessas WHERE enviada_em IS NULL ORDER BY id').bind().all()).results;
    const para = await config(env, 'transportadora_email');
    const remessas = [];
    for (const { id } of abertas) remessas.push({ ...(await remessaComArquivo(env, id)).dados, para });
    return json({ remessas });
  }
  const m = url.pathname.match(/^\/api\/interno\/remessa\/(\d+)\/enviada$/);
  if (m) {
    const { para, email_id } = await req.json().catch(() => ({}));
    // sem "para" o arquivo foi só para a equipe (transportadora sem e-mail): continua pendente
    if (!emailValido(para)) return json({ ok: true, registrado: false });
    const rid = Number(m[1]);
    await env.DB.prepare("UPDATE remessas SET enviada_em = datetime('now'), enviada_para = ?2, email_id = ?3 WHERE id = ?1").bind(rid, String(para).toLowerCase(), email_id ? String(email_id) : null).run();
    await env.DB.prepare("UPDATE pedidos SET status = 'transportadora' WHERE remessa_id = ?1 AND status IN ('pago','separar')").bind(rid).run();
    return json({ ok: true, registrado: true });
  }
  return json({ erro: 'Rota não encontrada.' }, 404);
}

// o envio manual espera o n8n terminar (o webhook responde depois do Resend e do registro)
async function enviarRemessaPeloN8n(env, corpo) {
  if (!env.N8N_REMESSA_URL || !env.N8N_TOKEN) { console.log('n8n da remessa não configurado'); return false; }
  try {
    const r = await fetch(env.N8N_REMESSA_URL, { method: 'POST', headers: { 'content-type': 'application/json', 'x-loja-token': env.N8N_TOKEN }, body: JSON.stringify(corpo) });
    if (!r.ok) console.error('n8n remessa', r.status, await r.text());
    return r.ok;
  } catch (e) { console.error('n8n remessa', e.message); return false; }
}

async function config(env, chave) {
  const r = await env.DB.prepare('SELECT valor FROM config WHERE chave = ?1').bind(chave).first();
  return r ? r.valor : null;
}

// datas do banco estão em UTC; a remessa leva a data de Brasília
function dataBrasilia(utc) {
  const d = new Date(String(utc).replace(' ', 'T') + 'Z');
  const [dd, mm, aaaa] = d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).split('/');
  return { br: `${dd}/${mm}/${aaaa}`, iso: `${aaaa}-${mm}-${dd}` };
}

async function assinaturaPainel(env, exp) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.PAINEL_SENHA), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode('painel:' + exp)));
  return btoa(String.fromCharCode(...sig)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function painelAutorizado(req, env) {
  if (!env.PAINEL_SENHA) return false;
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)painel=(\d+)\.([\w-]+)/);
  if (!m || Number(m[1]) < Date.now()) return false;
  return iguaisSeguro(m[2], await assinaturaPainel(env, m[1]));
}

function cookiePainel(valor, maxAge) {
  return `painel=${valor}; Path=/api/painel; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;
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

