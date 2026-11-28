// Comportamento da página: preços, entradas das seções, troca de formatos no hero,
// o zoom da balança e o sumário que lembra o balanço do visitante.
(() => {
  const cfg = window.ADL_CONFIG || {};
  const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  // ---- preços e links vindos da configuração ----
  document.querySelectorAll('[data-preco]').forEach((el) => {
    const v = cfg.precos && cfg.precos[el.dataset.preco];
    if (typeof v === 'number') el.textContent = brl(v);
  });
  // preço "de" (riscado), definido em config.js
  document.querySelectorAll('[data-preco-de]').forEach((el) => {
    if (typeof cfg.precoDe === 'number') el.textContent = brl(cfg.precoDe);
  });
  // gatilhos de valor: quanto economiza e quanto custa por página
  if (cfg.precos && typeof cfg.precos.impresso === 'number') {
    const v = cfg.precos.impresso; const de = Math.round((v / (1 - (cfg.desconto ?? 0.3))) * 100) / 100;
    document.querySelectorAll('[data-economia]').forEach((el) => { el.textContent = brl(de - v); });
    document.querySelectorAll('[data-por-pagina]').forEach((el) => { el.textContent = brl(Math.ceil((v / (cfg.paginas || 108)) * 100) / 100); });
  }
  const kindle = document.querySelector('[data-kindle]');
  if (kindle) {
    if (cfg.kindleUrl) { kindle.href = cfg.kindleUrl; kindle.target = '_blank'; kindle.rel = 'noopener'; }
    else kindle.addEventListener('click', (e) => { e.preventDefault(); kindle.textContent = 'E-book no Kindle: em breve na Amazon'; });
  }
  if (cfg.contato) document.querySelectorAll('[data-contato-link]').forEach((a) => { a.href = 'mailto:' + cfg.contato; if (a.hasAttribute('data-contato-texto')) a.textContent = cfg.contato; });
  if (cfg.contato) document.querySelectorAll('[data-contato]').forEach((a) => {
    a.href = 'mailto:' + cfg.contato;
    const [u, d] = cfg.contato.split('@');
    a.replaceChildren(Object.assign(document.createElement('span'), { textContent: u }), Object.assign(document.createElement('span'), { textContent: '@' + d }));
  });

  // ---- entradas: título, texto, imagem, em sequência ----
  const alvos = document.querySelectorAll('[data-reveal]');
  const porPai = new Map();
  alvos.forEach((el) => {
    const pai = el.parentElement;
    const n = porPai.get(pai) || 0;
    el.style.setProperty('--atraso', Math.min(n, 6) * 80 + 'ms');
    porPai.set(pai, n + 1);
  });
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((ents) => {
      for (const e of ents) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.08 });
    alvos.forEach((el) => io.observe(el));
    addEventListener('load', () => setTimeout(() => alvos.forEach((el) => {
      const r = el.getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0) el.classList.add('is-in');
    }), 2500));
  } else alvos.forEach((el) => el.classList.add('is-in'));

  // ---- o sumário lembra o balanço ----
  const marcarBalanco = () => {
    let b = null;
    try { b = JSON.parse(localStorage.getItem('adl_balanco') || 'null'); } catch (e) {}
    const refazer = document.querySelector('[data-refazer]');
    if (refazer) refazer.hidden = !b;
    if (!b) return;
    const linha = document.querySelector(`.sumario__lista tr[data-area="${b.fragil}"]`);
    const aviso = document.querySelector('[data-seu-balanco]');
    if (!linha || !aviso) return;
    document.querySelectorAll('.sumario__lista tr.is-sua').forEach((t) => t.classList.remove('is-sua'));
    linha.classList.add('is-sua');
    const cap = linha.querySelector('th').textContent;
    const pag = linha.querySelector('td.nums').textContent;
    aviso.textContent = `No seu balanço, a conta mais frágil foi esta: ${cap}. Ela começa na página ${pag}.`;
    aviso.hidden = false;
  };
  marcarBalanco();
  addEventListener('adl:balanco-fim', marcarBalanco);

  // ---- vídeos gerados (Higgsfield): tocam só quando visíveis, nunca com movimento reduzido ----
  const videos = document.querySelectorAll('video[data-loop]:not(.cena__video)');
  if (videos.length) {
    if (reduz || (navigator.connection && navigator.connection.saveData)) {
      videos.forEach((v) => { v.removeAttribute('autoplay'); v.pause(); });
    } else if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((ents) => {
        for (const e of ents) {
          const v = e.target;
          if (e.isIntersecting) { if (v.preload === 'none') v.preload = 'auto'; v.play().catch(() => {}); }
          else v.pause();
        }
      }, { threshold: 0.15 });
      videos.forEach((v) => io.observe(v));
    }
  }

})();
