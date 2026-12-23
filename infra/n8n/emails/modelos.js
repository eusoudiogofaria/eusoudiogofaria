// Modelos dos e-mails da loja "Além do Lucro".
//
// Este arquivo é a fonte: o gerador (`gerar-fluxo.mjs`) copia o código para o nó
// "Montar e-mail" do n8n, e `previa.mjs` gera as prévias em `previas/`.
// Sem dependências: roda igual no Node e no nó Code do n8n.
//
// montarEmail(evento, dados) → { para, assunto, html, texto, tags } | null
//
// Eventos (enviados pela API da loja ao webhook do n8n):
//   pedido.criado        pedido feito, aguardando pagamento (com o link da fatura)
//   pagamento.lembrete   o pagamento ainda não caiu (o n8n manda ~20 h depois do pedido)
//   pedido.pago          pagamento confirmado
//   equipe.novo_pedido   aviso interno para a equipe separar o livro
//   pedido.enviado       saiu para entrega (transportadora), com o rastreio quando houver
//   pedido.entregue      entregue
//   leitura.acompanhamento  10 dias depois da entrega: como está a leitura
//   pagamento.vencido    a fatura venceu sem pagamento
//   pedido.reembolsado   o valor foi devolvido
//   nota.emitida         nota fiscal (NF-e) com o PDF e o XML
//   lead.balanco         quem fez o balanço da abertura e deixou o e-mail

const MARCA = {
  site: 'https://www.eusoudiogofaria.com.br',
  contato: 'contato@eusoudiogofaria.com.br',
  preto: '#050505',
  tinta: '#161412',
  creme: '#F2ECE2',
  papel: '#FAF7F1',
  bronze: '#C98A50',
  bronzeEscuro: '#8A5A2E',
  cinza: '#6B645B',
  linha: '#DDD3C4',
};
const IMG = {
  monograma: MARCA.site + '/assets/icones/icone-192.png',
  capa: MARCA.site + '/assets/img/capa-700.jpg',
};
const FONTE_TITULO = "Anton, Impact, 'Arial Narrow Bold', 'Helvetica Neue', Arial, sans-serif";
const FONTE_TEXTO = "'Instrument Sans', 'Helvetica Neue', Helvetica, Arial, sans-serif";

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = (v) => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const primeiroNome = (n) => String(n || '').trim().split(/\s+/)[0] || 'leitor';
const numero = (p) => String(p.numero || p.id || '').slice(0, 8).toUpperCase();
const dataBR = (iso) => { if (!iso) return ''; const [a, m, d] = String(iso).slice(0, 10).split('-'); return `${d}/${m}/${a}`; };
const rastreioUrl = (p) => p.rastreio_url || (p.rastreio ? 'https://melhorrastreio.com.br/rastreio/' + encodeURIComponent(p.rastreio) : '');
const enderecoLinha = (e) => e ? `${e.rua}, ${e.numero}${e.complemento ? ' — ' + e.complemento : ''} · ${e.bairro ? e.bairro + ' · ' : ''}${e.cidade}/${e.uf} · CEP ${String(e.cep || '').replace(/(\d{5})(\d{3})/, '$1-$2')}` : '';

// ------------------------------------------------------------------ blocos
function paragrafo(t) {
  return `<p style="margin:0 0 16px;font-family:${FONTE_TEXTO};font-size:16px;line-height:1.6;color:${MARCA.tinta};">${t}</p>`;
}
function botao(rotulo, href) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;"><tr><td bgcolor="${MARCA.bronze}" style="border-radius:2px;">
  <a href="${esc(href)}" target="_blank" style="display:inline-block;padding:16px 28px;font-family:${FONTE_TEXTO};font-size:15px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:${MARCA.preto};text-decoration:none;">${esc(rotulo)}&nbsp;&rarr;</a>
  </td></tr></table>`;
}
function rotulo(t) {
  return `<p style="margin:0 0 8px;font-family:${FONTE_TEXTO};font-size:12px;font-weight:700;letter-spacing:2.5px;text-transform:uppercase;color:${MARCA.bronzeEscuro};">${t}</p>`;
}
// as etapas do pedido: Reservado · Pago · A caminho · Entregue
function etapas(atual) {
  const nomes = ['Reservado', 'Pago', 'A caminho', 'Entregue'];
  const cel = nomes.map((n, i) => {
    const feito = i <= atual;
    const cor = feito ? MARCA.bronzeEscuro : '#B5AC9F';
    return `<td width="25%" valign="top" style="padding:0 4px;">
      <div style="height:4px;background:${feito ? MARCA.bronze : MARCA.linha};font-size:0;line-height:0;">&nbsp;</div>
      <p class="etapa" style="margin:8px 0 0;font-family:${FONTE_TEXTO};font-size:12px;font-weight:${i === atual ? 700 : 500};letter-spacing:1px;text-transform:uppercase;color:${cor};">${n}</p></td>`;
  }).join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 28px;"><tr>${cel}</tr></table>`;
}
// quadro com o resumo do pedido
function resumo(p, extras = []) {
  const linhas = [
    ['Pedido', '#' + numero(p)],
    ['Livro', 'Além do Lucro — impresso, 108 páginas'],
    ['Frete', 'Grátis para todo o Brasil'],
    ['Total', brl(p.valor_total)],
    ...extras,
  ];
  if (p.endereco) linhas.push(['Entrega', enderecoLinha(p.endereco)]);
  const tr = linhas.map(([k, v], i) => `<tr>
    <td valign="top" style="padding:12px 0;${i ? `border-top:1px solid ${MARCA.linha};` : ''}width:96px;font-family:${FONTE_TEXTO};font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:${MARCA.cinza};">${k}</td>
    <td valign="top" style="padding:12px 0;${i ? `border-top:1px solid ${MARCA.linha};` : ''}font-family:${FONTE_TEXTO};font-size:15px;line-height:1.5;color:${MARCA.tinta};">${esc(v)}</td></tr>`).join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 28px;border-top:2px solid ${MARCA.tinta};border-bottom:2px solid ${MARCA.tinta};">${tr}</table>`;
}
// o livro ao lado de uma frase
function comCapa(textoHtml) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 28px;"><tr>
    <td width="120" valign="top" style="padding-right:20px;"><img src="${IMG.capa}" width="120" alt="Capa do livro Além do Lucro" style="display:block;width:120px;height:auto;border:0;box-shadow:0 8px 20px rgba(0,0,0,.25);"></td>
    <td valign="middle">${textoHtml}</td></tr></table>`;
}
function citacao(frase, fonte) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 28px;"><tr>
    <td style="border-left:3px solid ${MARCA.bronze};padding:4px 0 4px 18px;">
      <p style="margin:0;font-family:${FONTE_TITULO};font-size:24px;line-height:1.2;text-transform:uppercase;color:${MARCA.tinta};">${frase}</p>
      ${fonte ? `<p style="margin:8px 0 0;font-family:${FONTE_TEXTO};font-size:13px;color:${MARCA.cinza};">${fonte}</p>` : ''}
    </td></tr></table>`;
}

// ------------------------------------------------------------------ moldura
function moldura({ previa, chapeu, titulo, corpo, rodapeExtra = '' }) {
  return `<!doctype html>
<html lang="pt-BR" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light">
<title>${esc(titulo.replace(/<[^>]+>/g, ' '))}</title>
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Instrument+Sans:wght@400;500;700&display=swap" rel="stylesheet">
<style>
  body{margin:0;padding:0;background:${MARCA.creme};-webkit-text-size-adjust:100%;}
  a{color:${MARCA.bronzeEscuro};}
  @media (max-width:620px){
    .casca{width:100%!important;}
    .pad{padding-left:24px!important;padding-right:24px!important;}
    .titulo{font-size:40px!important;}
    .etapa{font-size:10px!important;letter-spacing:.5px!important;}
  }
</style>
</head>
<body style="margin:0;padding:0;background:${MARCA.creme};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(previa)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${MARCA.creme}" style="background:${MARCA.creme};">
<tr><td align="center" style="padding:24px 12px 40px;">
  <table role="presentation" class="casca" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;">
    <!-- topo -->
    <tr><td bgcolor="${MARCA.preto}" class="pad" style="background:${MARCA.preto};padding:24px 40px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td valign="middle"><a href="${MARCA.site}" target="_blank"><img src="${IMG.monograma}" width="40" height="40" alt="DF" style="display:block;border:0;"></a></td>
        <td valign="middle" align="right" style="font-family:${FONTE_TEXTO};font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:${MARCA.bronze};">Além do Lucro</td>
      </tr></table>
    </td></tr>
    <!-- título -->
    <tr><td bgcolor="${MARCA.preto}" class="pad" style="background:${MARCA.preto};padding:24px 40px 44px;">
      <p style="margin:0 0 12px;font-family:${FONTE_TEXTO};font-size:12px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:${MARCA.bronze};">${chapeu}</p>
      <h1 class="titulo" style="margin:0;font-family:${FONTE_TITULO};font-weight:400;font-size:52px;line-height:1.02;text-transform:uppercase;color:${MARCA.creme};">${titulo}</h1>
    </td></tr>
    <tr><td style="height:4px;background:${MARCA.bronze};font-size:0;line-height:0;">&nbsp;</td></tr>
    <!-- corpo -->
    <tr><td bgcolor="${MARCA.papel}" class="pad" style="background:${MARCA.papel};padding:40px 40px 16px;">
      ${corpo}
      <p style="margin:8px 0 32px;font-family:${FONTE_TEXTO};font-size:16px;line-height:1.6;color:${MARCA.tinta};">Um abraço,<br><strong>Diogo Faria</strong></p>
    </td></tr>
    <!-- rodapé -->
    <tr><td bgcolor="${MARCA.preto}" class="pad" style="background:${MARCA.preto};padding:28px 40px;">
      <p style="margin:0 0 10px;font-family:${FONTE_TEXTO};font-size:13px;line-height:1.6;color:#B9B0A3;">Este endereço só envia avisos e não recebe respostas. Precisa de ajuda? Escreva para <a href="mailto:${MARCA.contato}" style="color:${MARCA.bronze};">${MARCA.contato}</a>.</p>
      ${rodapeExtra}
      <p style="margin:0;font-family:${FONTE_TEXTO};font-size:12px;line-height:1.6;color:#7D766C;">
        <a href="${MARCA.site}" style="color:#7D766C;">eusoudiogofaria.com.br</a> &nbsp;·&nbsp;
        <a href="${MARCA.site}/privacidade" style="color:#7D766C;">Privacidade</a> &nbsp;·&nbsp;
        <a href="${MARCA.site}/trocas" style="color:#7D766C;">Trocas e devoluções</a><br>
        Rio de Janeiro · Pagamentos processados pela Adapt Service.
      </p>
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
}

// texto simples (versão sem HTML, melhora a entrega e a leitura em relógios etc.)
function textoSimples(linhas) {
  return [...linhas, '', 'Um abraço,', 'Diogo Faria', '', `Este endereço não recebe respostas. Ajuda: ${MARCA.contato}`, MARCA.site].join('\n');
}

// ------------------------------------------------------------------ modelos
const MODELOS = {
  'pedido.criado'(p) {
    const nome = primeiroNome(p.nome);
    return {
      assunto: `Seu exemplar está reservado, ${nome}`,
      previa: `Pedido #${numero(p)} · falta só o pagamento. Pix, cartão ou boleto.`,
      chapeu: `Pedido #${numero(p)}`,
      titulo: 'Seu exemplar<br>está reservado.',
      corpo: etapas(0)
        + paragrafo(`Olá, ${esc(nome)}. Recebemos o seu pedido de <strong>Além do Lucro</strong>. Falta só o pagamento: Pix, cartão ou boleto, na página segura da fatura.`)
        + (p.pagamento_url ? botao('Pagar agora', p.pagamento_url) : '')
        + (p.vencimento ? paragrafo(`<span style="color:${MARCA.cinza};font-size:14px;">O link vale até <strong>${dataBR(p.vencimento)}</strong>. Pelo Pix a confirmação sai na hora.</span>`) : '')
        + resumo(p),
      texto: [`Olá, ${nome}. Recebemos o seu pedido #${numero(p)} de Além do Lucro (impresso, frete grátis).`, `Total: ${brl(p.valor_total)}.`, p.pagamento_url ? `Pague aqui (Pix, cartão ou boleto): ${p.pagamento_url}` : '', p.vencimento ? `O link vale até ${dataBR(p.vencimento)}.` : ''],
    };
  },

  'pagamento.lembrete'(p) {
    const nome = primeiroNome(p.nome);
    return {
      assunto: `${nome}, seu livro ainda está separado`,
      previa: 'O pagamento ainda não apareceu por aqui. O link continua valendo.',
      chapeu: `Pedido #${numero(p)}`,
      titulo: 'Ainda está<br>separado para você.',
      corpo: comCapa(paragrafo(`Olá, ${esc(nome)}. O pagamento do seu exemplar ainda não apareceu por aqui. Se foi só a correria do dia, o link continua valendo${p.vencimento ? ` até <strong>${dataBR(p.vencimento)}</strong>` : ''}.`)
          + paragrafo('Se já pagou, pode ignorar esta mensagem: às vezes o boleto leva até 3 dias úteis para compensar.'))
        + (p.pagamento_url ? botao('Concluir o pagamento', p.pagamento_url) : '')
        + citacao('Lucro não é destino.<br>É consequência.', 'Além do Lucro'),
      texto: [`Olá, ${nome}. O pagamento do pedido #${numero(p)} ainda não apareceu.`, p.pagamento_url ? `O link continua valendo: ${p.pagamento_url}` : '', 'Se já pagou, ignore esta mensagem (boleto pode levar até 3 dias úteis).'],
    };
  },

  'pedido.pago'(p) {
    const nome = primeiroNome(p.nome);
    return {
      assunto: `Pagamento confirmado · pedido #${numero(p)}`,
      previa: 'Está pago. Agora o livro vai para a embalagem, e avisamos quando sair para entrega.',
      chapeu: 'Pagamento confirmado',
      titulo: 'Está pago.<br>Agora é com a gente.',
      corpo: etapas(1)
        + comCapa(paragrafo(`Obrigado, ${esc(nome)}. Seu pagamento foi confirmado e o seu exemplar de <strong>Além do Lucro</strong> já está sendo preparado.`)
          + paragrafo('Assim que ele sair para entrega, você recebe um aviso por aqui.'))
        + resumo(p, p.pago_em ? [['Pago em', dataBR(p.pago_em)]] : []),
      texto: [`Obrigado, ${nome}. O pagamento do pedido #${numero(p)} foi confirmado (${brl(p.valor_total)}).`, `Entrega: ${enderecoLinha(p.endereco)}.`, 'Quando o livro sair para entrega, avisamos por aqui.'],
    };
  },

  'equipe.novo_pedido'(p, cfg) {
    if (!cfg.equipe) return null;
    return {
      para: cfg.equipe,
      assunto: `[Loja] Novo pedido pago #${numero(p)} · ${p.endereco ? p.endereco.cidade + '/' + p.endereco.uf : ''}`,
      previa: `${p.nome} · ${brl(p.valor_total)}`,
      chapeu: 'Aviso interno',
      titulo: 'Novo pedido<br>para separar.',
      corpo: paragrafo(`<strong>${esc(p.nome)}</strong> · ${esc(p.email)}${p.celular ? ' · ' + esc(p.celular) : ''}`)
        + resumo(p, p.frete_nome ? [['Serviço', p.frete_nome]] : [])
        + paragrafo('O pedido entra na remessa da transportadora que sai na virada do dia. Para acompanhar ou enviar antes, use o painel de vendas.')
        + botao('Abrir o painel de vendas', MARCA.site + '/painel'),
      texto: [`Novo pedido pago #${numero(p)}`, `${p.nome} · ${p.email} · ${p.celular || ''}`, `Entrega: ${enderecoLinha(p.endereco)}`, `Entra na remessa da transportadora da virada do dia. Painel: ${MARCA.site}/painel`],
      tags: [{ name: 'tipo', value: 'interno' }],
    };
  },

  'pedido.enviado'(p) {
    const nome = primeiroNome(p.nome);
    const url = rastreioUrl(p);
    return {
      assunto: p.rastreio ? `Seu livro saiu para entrega · rastreio ${p.rastreio}` : 'Seu livro saiu para entrega',
      previa: p.rastreio ? `Seu livro está a caminho. Acompanhe pelo código ${p.rastreio}.` : 'Seu livro está a caminho.',
      chapeu: `Pedido #${numero(p)}`,
      titulo: 'Seu livro<br>está a caminho.',
      corpo: etapas(2)
        + paragrafo(`${esc(nome)}, o seu exemplar saiu para entrega${p.frete_nome ? ` por <strong>${esc(p.frete_nome)}</strong>` : ''}.`)
        + (p.rastreio ? `${rotulo('Código de rastreio')}<p style="margin:0 0 20px;font-family:${FONTE_TITULO};font-size:30px;letter-spacing:2px;color:${MARCA.tinta};">${esc(p.rastreio)}</p>` : '')
        + (url ? botao('Acompanhar a entrega', url) : '')
        + (p.rastreio ? paragrafo(`<span style="color:${MARCA.cinza};font-size:14px;">O código pode levar algumas horas para aparecer no sistema de rastreio.</span>`) : '')
        + (p.endereco ? resumo(p) : ''),
      texto: [`${nome}, seu livro saiu para entrega${p.frete_nome ? ' por ' + p.frete_nome : ''}.`, p.rastreio ? `Rastreio: ${p.rastreio}` : '', url ? `Acompanhe: ${url}` : ''],
    };
  },

  'pedido.entregue'(p) {
    const nome = primeiroNome(p.nome);
    return {
      assunto: 'Chegou. Agora é a sua vez.',
      previa: 'O livro foi entregue. Uma sugestão para começar a leitura.',
      chapeu: 'Entregue',
      titulo: 'Chegou.<br>Agora é a<br>sua vez.',
      corpo: etapas(3)
        + paragrafo(`${esc(nome)}, a entrega do seu exemplar de <strong>Além do Lucro</strong> foi confirmada.`)
        + paragrafo('Uma sugestão: antes de começar, faça o balanço da abertura do site. Ele mostra qual área da sua vida está pedindo atenção, e o sumário indica em que página começa esse capítulo.')
        + botao('Fazer o meu balanço', MARCA.site + '/?balanco=1')
        + paragrafo(`<span style="color:${MARCA.cinza};font-size:14px;">Se algo chegou diferente do esperado, escreva para <a href="mailto:${MARCA.contato}">${MARCA.contato}</a>. As regras de troca estão em <a href="${MARCA.site}/trocas">eusoudiogofaria.com.br/trocas</a>.</span>`),
      texto: [`${nome}, o seu exemplar de Além do Lucro foi entregue.`, `Sugestão: faça o balanço do site antes de começar: ${MARCA.site}/?balanco=1`, `Algum problema? Escreva para ${MARCA.contato}. Trocas: ${MARCA.site}/trocas`],
    };
  },

  'leitura.acompanhamento'(p) {
    const nome = primeiroNome(p.nome);
    return {
      assunto: `${nome}, como está a leitura?`,
      previa: 'Uma pergunta só, e eu leio as respostas.',
      chapeu: 'Depois da entrega',
      titulo: 'Como está<br>a leitura?',
      corpo: paragrafo(`Olá, ${esc(nome)}. Já faz alguns dias que o livro chegou, e eu queria saber uma coisa só:`)
        + citacao('Qual página fez você parar e pensar?', '')
        + paragrafo(`Conte a página e o que ela mexeu em você escrevendo para <a href="mailto:${MARCA.contato}">${MARCA.contato}</a>. Eu leio as mensagens.`)
        + paragrafo(`Se o livro fez sentido para você, pense em alguém que precisa dele agora. O link é <a href="${MARCA.site}">eusoudiogofaria.com.br</a>.`),
      texto: [`Olá, ${nome}. Já faz alguns dias que o livro chegou.`, `Qual página fez você parar e pensar? Conte para ${MARCA.contato}, eu leio as mensagens.`, `Se fez sentido, indique para alguém: ${MARCA.site}`],
      tags: [{ name: 'tipo', value: 'relacionamento' }],
    };
  },

  'pagamento.vencido'(p) {
    const nome = primeiroNome(p.nome);
    return {
      assunto: 'O link do seu pedido venceu',
      previa: 'Sem problema: dá para fazer um pedido novo em um minuto.',
      chapeu: `Pedido #${numero(p)}`,
      titulo: 'O link<br>venceu.',
      corpo: paragrafo(`Olá, ${esc(nome)}. O prazo para pagar o pedido #${numero(p)} acabou e ele foi cancelado. Nenhum valor foi cobrado.`)
        + paragrafo('Se ainda quiser o livro, é só fazer um pedido novo. O frete continua grátis.')
        + botao('Fazer um novo pedido', MARCA.site + '/#oferta'),
      texto: [`Olá, ${nome}. O prazo para pagar o pedido #${numero(p)} acabou e ele foi cancelado. Nada foi cobrado.`, `Para pedir de novo: ${MARCA.site}/#oferta`],
    };
  },

  'pedido.reembolsado'(p) {
    const nome = primeiroNome(p.nome);
    // no parcial sem valor (a API não soube quanto foi), o e-mail não diz número nenhum
    const parcial = !!p.reembolso_parcial;
    const valor = p.valor_reembolso || !parcial ? brl(p.valor_reembolso || p.valor_total) : '';
    const feito = (v) => (parcial ? 'um reembolso parcial' : 'o reembolso') + (v ? ` de ${v}` : '');
    return {
      assunto: `Reembolso ${parcial ? 'parcial ' : ''}feito · pedido #${numero(p)}`,
      previa: `${valor ? `Devolvemos ${valor}${parcial ? ', uma parte do pedido' : ''}` : 'Fizemos um reembolso parcial'}. Veja quando o valor aparece.`,
      chapeu: `Pedido #${numero(p)}`,
      titulo: parcial ? 'Reembolso<br>parcial.' : 'Reembolso<br>feito.',
      corpo: paragrafo(`Olá, ${esc(nome)}. Fizemos ${feito(valor && `<strong>${valor}</strong>`)} referente ao pedido #${numero(p)}.`)
        + paragrafo('No Pix, o valor volta para a conta de origem em instantes. No cartão, o estorno aparece na fatura em até duas faturas, conforme o banco emissor.')
        + paragrafo(`Se ficou alguma dúvida, escreva para <a href="mailto:${MARCA.contato}">${MARCA.contato}</a>.`),
      texto: [`Olá, ${nome}. Fizemos ${feito(valor)} ${valor ? 'do' : 'referente ao'} pedido #${numero(p)}.`, 'Pix: volta em instantes. Cartão: aparece em até duas faturas.'],
    };
  },

  'nota.emitida'(p) {
    const nome = primeiroNome(p.nome);
    const n = p.nota || {};
    return {
      assunto: `Nota fiscal do pedido #${numero(p)}`,
      previa: `NF-e ${n.numero || ''} emitida. PDF e XML em anexo.`,
      chapeu: `Pedido #${numero(p)}`,
      titulo: 'Sua nota<br>fiscal.',
      corpo: paragrafo(`Olá, ${esc(nome)}. A nota fiscal da sua compra foi emitida${n.numero ? ` (NF-e nº <strong>${esc(n.numero)}</strong>)` : ''}. O PDF (DANFE) e o XML seguem em anexo.`)
        + (n.chave ? `${rotulo('Chave de acesso')}<p style="margin:0 0 20px;font-family:'Courier New',monospace;font-size:14px;letter-spacing:1px;word-break:break-all;color:${MARCA.tinta};">${esc(n.chave.replace(/(\d{4})(?=\d)/g, '$1 '))}</p>` : '')
        + (n.pdf_url ? botao('Ver a nota', n.pdf_url) : '')
        + resumo(p),
      texto: [`Olá, ${nome}. A nota fiscal do pedido #${numero(p)} foi emitida${n.numero ? ' (NF-e ' + n.numero + ')' : ''}.`, n.chave ? `Chave: ${n.chave}` : '', n.pdf_url ? `PDF: ${n.pdf_url}` : ''],
      // o n8n baixa os arquivos destes endereços e envia como anexo
      anexos: [n.pdf_url && { url: n.pdf_url, nome: `nfe-${n.numero || numero(p)}.pdf` }, n.xml_url && { url: n.xml_url, nome: `nfe-${n.numero || numero(p)}.xml` }].filter(Boolean),
    };
  },

  'lead.balanco'(l) {
    const area = l.fragil_nome || '';
    return {
      assunto: 'O seu balanço, como prometido',
      previa: area ? `A conta mais frágil foi: ${area}.` : 'O resultado do seu balanço.',
      chapeu: 'Seu balanço',
      titulo: 'Sua vida é o seu<br>maior negócio.',
      corpo: paragrafo('Obrigado por responder ao balanço do início do site. Poucas pessoas param para fazer essas contas.')
        + (area ? `${rotulo('A conta mais frágil')}<p style="margin:0 0 20px;font-family:${FONTE_TITULO};font-size:34px;line-height:1.1;text-transform:uppercase;color:${MARCA.tinta};">${esc(area)}</p>`
          + (l.fragil_pagina ? paragrafo(`No livro, esse capítulo começa na <strong>página ${esc(l.fragil_pagina)}</strong>.`) : '') : '')
        + comCapa(paragrafo('<strong>Além do Lucro</strong> é sobre essas contas: família, saúde, força emocional, intelecto e fé. Porque lucro não é destino. É consequência.'))
        + botao('Conhecer o livro', MARCA.site + '/#oferta'),
      rodapeExtra: `<p style="margin:0 0 10px;font-family:${FONTE_TEXTO};font-size:12px;line-height:1.6;color:#7D766C;">Você recebeu este e-mail porque deixou o seu endereço no balanço do site. Não quer mais receber? Escreva “sair” para <a href="mailto:${MARCA.contato}">${MARCA.contato}</a>.</p>`,
      texto: ['Obrigado por responder ao balanço do site.', area ? `A conta mais frágil foi: ${area}.` : '', l.fragil_pagina ? `No livro, esse capítulo começa na página ${l.fragil_pagina}.` : '', `Conheça o livro: ${MARCA.site}/#oferta`, '', `Não quer mais receber? Escreva "sair" para ${MARCA.contato}.`],
      tags: [{ name: 'tipo', value: 'lead' }],
    };
  },
};

function montarEmail(evento, dados, cfg = {}) {
  const fn = MODELOS[evento];
  if (!fn) return null;
  const d = dados || {};
  const m = fn(d, cfg);
  if (!m) return null;
  return {
    para: m.para || d.email,
    assunto: m.assunto,
    html: moldura(m),
    texto: textoSimples(m.texto.filter(Boolean)),
    tags: [{ name: 'evento', value: evento.replace(/\./g, '_') }, ...(m.tags || [])],
    anexos: m.anexos || [],
  };
}

if (typeof module !== 'undefined') module.exports = { montarEmail, MODELOS };
