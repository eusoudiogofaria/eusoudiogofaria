// Mensagens de WhatsApp da loja: evento → modelo aprovado na Meta (ver modelos.json).
// montarWhatsApp(evento, dados) → corpo para POST /{phone_number_id}/messages, ou null quando não há o que enviar.
// Sem dependências: o mesmo código roda no Node (testes) e no nó Code do n8n (gerar-fluxo.mjs embute este arquivo).

const waPrimeiroNome = (n) => String(n || '').trim().split(/\s+/)[0] || 'leitor';
const waNumeroPedido = (p) => String(p.numero || p.id || '').slice(0, 8).toUpperCase();
const waValor = (v) => Number(v || 0).toFixed(2).replace('.', ',');
const waData = (v) => {
  const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}` : String(v || '');
};
// Celular salvo só com dígitos (DDD + número). WhatsApp quer o formato internacional sem "+".
const waTelefone = (cel) => {
  let d = String(cel || '').replace(/\D/g, '');
  if (d.length === 10 || d.length === 11) d = '55' + d;
  return d.length >= 12 && d.length <= 13 ? d : null;
};
// Fim do link da fatura do Asaas (https://www.asaas.com/i/XXXX → XXXX). O botão do modelo completa o resto.
const waFatura = (url) => {
  const m = String(url || '').match(/asaas\.com\/i\/([^/?#]+)/);
  return m ? m[1] : null;
};

const waTexto = (...valores) => ({ type: 'body', parameters: valores.map((v) => ({ type: 'text', text: String(v) })) });
const waBotao = (valor) => ({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: String(valor) }] });

function montarWhatsApp(evento, p) {
  p = p || {};
  const para = waTelefone(p.celular);
  if (!para) return null;
  const nome = waPrimeiroNome(p.nome);
  const num = waNumeroPedido(p);
  let modelo, componentes;

  switch (evento) {
    case 'pedido.criado': {
      const fatura = waFatura(p.pagamento_url);
      if (!fatura) return null;
      modelo = 'pedido_reservado';
      componentes = [waTexto(nome, num, waValor(p.valor_total), waData(p.vencimento)), waBotao(fatura)];
      break;
    }
    case 'pagamento.lembrete': {
      const fatura = waFatura(p.pagamento_url);
      if (!fatura) return null;
      modelo = 'pagamento_lembrete';
      componentes = [waTexto(nome, num, waData(p.vencimento)), waBotao(fatura)];
      break;
    }
    case 'pedido.pago':
      modelo = 'pagamento_confirmado';
      componentes = [waTexto(nome, num)];
      break;
    case 'pedido.enviado':
      if (!p.rastreio) return null;
      modelo = 'pedido_enviado';
      componentes = [waTexto(nome, num, p.rastreio), waBotao(p.rastreio)];
      break;
    case 'pedido.entregue':
      modelo = 'pedido_entregue';
      componentes = [waTexto(nome, num)];
      break;
    case 'pagamento.vencido':
      modelo = 'pagamento_vencido';
      componentes = [waTexto(nome, num)];
      break;
    default:
      return null; // reembolso, nota fiscal, lead: só e-mail por enquanto
  }

  return {
    chave: [evento, p.id || '', para].join(':'),
    mensagem: {
      messaging_product: 'whatsapp',
      to: para,
      type: 'template',
      template: { name: modelo, language: { code: 'pt_BR' }, components: componentes },
    },
  };
}

if (typeof module !== 'undefined') module.exports = { montarWhatsApp };
