// Checkout do livro impresso (frete grátis): cria a cobrança no Asaas pela API e leva o
// comprador à fatura do Asaas, onde ele paga com Pix, cartão ou boleto. O e-book é só no Kindle.
(() => {
  const dlg = document.getElementById('checkout');
  const form = dlg && dlg.querySelector('[data-checkout]');
  if (!form) return;
  const cfg = window.ADL_CONFIG || {};
  const api = cfg.api || '/api';
  const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const so = (s) => (s || '').replace(/\D/g, '');

  const total = form.querySelector('[data-total]');
  const msg = form.querySelector('[data-msg]');
  const pagar = form.querySelector('[data-pagar]');
  const atualizar = () => { total.textContent = brl(cfg.precos.impresso); };
  const aviso = (t, erro) => { msg.textContent = t || ''; msg.classList.toggle('is-erro', !!erro); };

  // abrir
  document.querySelectorAll('[data-comprar]').forEach((b) => b.addEventListener('click', () => {
    aviso('');
    atualizar();
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    form.nome.focus();
  }));
  dlg.querySelector('[data-fechar]').addEventListener('click', () => dlg.close());

  // CEP → endereço (ViaCEP)
  form.cep.addEventListener('blur', async () => {
    const cep = so(form.cep.value);
    if (cep.length !== 8) return;
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const d = await r.json();
      if (!d.erro) {
        form.rua.value ||= d.logradouro || '';
        form.bairro.value ||= d.bairro || '';
        form.cidade.value = d.localidade || form.cidade.value;
        form.uf.value = d.uf || form.uf.value;
        form.numero.focus();
      }
    } catch (e) { /* o visitante preenche à mão */ }
  });

  // enviar
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const faltando = [...form.querySelectorAll('input[required]:not(:disabled)')].find((i) => !i.value.trim());
    if (faltando) { aviso('Preencha todos os campos obrigatórios.', true); faltando.focus(); return; }
    if (so(form.cpf.value).length !== 11) { aviso('Confira o CPF: são 11 números.', true); form.cpf.focus(); return; }

    const pedido = {
      formato: 'impresso',
      cliente: { nome: form.nome.value.trim(), email: form.email.value.trim(), celular: so(form.celular.value), cpf: so(form.cpf.value) },
      endereco: { cep: so(form.cep.value), rua: form.rua.value.trim(), numero: form.numero.value.trim(), complemento: form.complemento.value.trim(), bairro: form.bairro.value.trim(), cidade: form.cidade.value.trim(), uf: form.uf.value.trim().toUpperCase() },
    };
    pagar.disabled = true;
    aviso('Criando o seu pedido…');
    try {
      const r = await fetch(`${api}/checkout`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(pedido) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.pagamentoUrl) throw new Error(d.erro || 'falha');
      aviso('Levando você ao pagamento…');
      location.href = d.pagamentoUrl;
    } catch (err) {
      aviso(err.message && err.message !== 'falha' ? err.message : 'O pagamento ainda não está ativo nesta versão da página. Nenhum valor foi cobrado.', true);
      pagar.disabled = false;
    }
  });
})();
