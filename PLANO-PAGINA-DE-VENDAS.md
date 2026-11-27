# Além do Lucro — Plano da página de vendas

**Livro:** *Além do Lucro — Sua vida é o seu maior negócio*, Diogo Faria (Palavras dos Céus, 2026, ISBN 978-65-84176-28-7, 108 páginas)
**Formatos:** impresso (envio pelos Correios), e-book (PDF, venda direta) e Kindle (Amazon)
**Status:** plano. Nada construído ainda. Pagamento e frete ficam para a Fase 4, depois da página pronta.

---

## 1. O conceito em uma frase

O livro inteiro é uma única virada: **faturamento não é lucro, nos negócios e na vida.** Diogo pega a linguagem de empresário (faturamento, lucro, DRE, CNPJ/CPF, investimento, patrimônio) e aplica em tempo, família, saúde, emoções, mente e fé.

Então a página não *vende* essa ideia. Ela **faz o visitante passar por ela**:

> Ela começa como uma reunião de resultados (tela preta, uma pergunta de cada vez, "quanto entrou?") e termina como o livro termina: **"o negócio mais importante que existe é a própria vida."**

A sequência emocional é a mesma do livro:
1. **Confronto:** você confunde faturamento com lucro (Introdução).
2. **Espelho:** como estão as suas seis áreas? (Capítulos 1 a 6.)
3. **Prova:** quem está falando saiu do zero, quebrou a saúde e reconstruiu tudo (a história do Diogo).
4. **Decisão:** "Todo resultado começa com uma decisão" (epígrafe e dedicatória), e o botão de compra.

### A ideia visual (do design-taste skill)

> Nesta página, **a balança da capa (moedas de um lado, a família e o coração do outro)** vira **o próprio instrumento de leitura**: ela aparece vazia na tela preta, vai ganhando peso com as respostas do visitante e, no fim, revela a capa.

**Teste do concorrente:** troque "Além do Lucro" por qualquer outro livro de negócios e a frase não funciona mais. A balança é desta capa; as perguntas são deste livro; as imagens (a manga aos 12 anos, o quebra-queixo na escola, a esteira do abatedouro, a lan house, o leito de hospital, as 4h30 da manhã) são só do Diogo.

### A coisa viva (o elemento interativo)

**"O Balanço"**: um diagnóstico de seis perguntas, uma por capítulo, dentro da abertura em tela preta. O resultado é uma balança que pende para o lado do faturamento ou da vida, e mostra **a área mais frágil da pessoa com o capítulo e a página exata do livro** que fala dela. As respostas ficam só no navegador (nada é salvo sem consentimento).

---

## 2. A abertura: "O Balanço" (tela preta)

**Regras de tom:** confronta sem ofender. Toda pergunta é feita na segunda pessoa, com a voz do próprio livro, e quase todas são citações ou paráfrases diretas com número de página. Nada de "você está falhando". O livro já faz isso com elegância ("Talvez você também pense assim — eu mesmo já pensei").

**Regras de experiência:**
- Botão **"Pular e ver o livro →"** visível a partir do 2º segundo, sempre no mesmo canto.
- Avança com toque, clique, rolagem ou tecla Espaço/Enter. Nenhuma cena trava a pessoa mais de 4 s.
- Duração total: **cerca de 60 a 90 s** para quem responde tudo, 20 s para quem só lê.
- Quem volta ao site pula direto para o hero, com o link "refazer o balanço" (via `localStorage`).
- `prefers-reduced-motion`: mesmas cenas, sem deslocamento, só troca de opacidade.
- Sem som automático. Sem vídeo pesado: a abertura é só texto e um SVG, então carrega instantaneamente.
- Leitor de tela: cada cena é uma região `aria-live` e os botões são reais.

### Roteiro, cena a cena

| Cena | O que aparece (creme sobre preto) | Interação | Fonte no livro |
|---|---|---|---|
| **1. Silêncio** | 1,5 s de preto absoluto. Depois, pequeno: *"Antes de qualquer coisa, uma pergunta."* | nenhuma | — |
| **2. O número** | Grande: **"Quanto entrou este mês?"** Depois de 1,2 s, embaixo: **"E quanto sobrou?"** | dois botões: *"Eu sei"* / *"Não sei de cabeça"* | Introdução, p. 8–11 |
| **3. A frase do livro** | *"Muitos empresários olham para o faturamento, mas não enxergam o lucro."* — Diogo Faria | toque para seguir | Introdução, p. 8 |
| **4. A pergunta central** | **"O que é lucro para você?"** | três respostas (abaixo) | — |
| **5. Resposta à resposta** | Uma frase diferente para cada escolha (abaixo) | toque | p. 10–11 |
| **6. "O balanço que nenhum contador faz"** | Surge a balança vazia, desenhada em linha bronze: a tábua sobre a esfera, igual à capa | — | Capa |
| **7 a 12. As seis contas** | Uma pergunta por tela, cada uma com escala de 4 pontos: *Nunca · Às vezes · Quase sempre · Sempre*. Cada resposta "pesa" um lado da balança, que se mexe na hora. | escala de 4 pontos | Caps. 1–6 (abaixo) |
| **13. A pausa** | *"Se seu filho, sua esposa ou seu marido tivesse que te descrever em uma frase curta, o que diria?"* Campo de texto opcional. A frase digitada **não sai do aparelho**. | texto livre ou "pular" | Cap. 2, exercício 1, p. 54 |
| **14. O resultado** | A balança pende. Texto conforme o resultado (abaixo) + **área mais frágil → capítulo e página** + a citação daquele capítulo. | — | — |
| **15. A decisão** | *"Todo resultado começa com uma decisão."* A linha da tábua da balança se alarga até cortar a tela; o preto se abre de cima para baixo e revela o hero com o livro. | rolagem | Epígrafe, p. 4 |

**Cena 4, as três respostas e o que a página responde:**

- *"O que sobra no caixa."* → **"Faz sentido. E o que sobra de você no fim do dia?"**
- *"Crescer. Faturar mais."* → **"Por muitos anos, Diogo pensou igual. E viu muitos empresários quebrarem justamente por isso."** (p. 10–11)
- *"Nunca parei para pensar."* → **"Quase ninguém para. A resposta que ele mais ouvia era: 'não quero pensar nisso agora.'"** (p. 11)

**Cenas 7 a 12, as seis contas:**

| Área | Pergunta na tela | De onde vem |
|---|---|---|
| Tempo | "Se você anotasse o seu dia em blocos de 30 minutos, teria orgulho do que veria?" | Cap. 1, exercício "O reflexo do seu tempo", p. 36 |
| Família | "Quando você está em casa, você está mesmo, ou está com o celular na mão?" | Cap. 2, "Falta de tempo de qualidade", p. 42 |
| Saúde | "Compromisso com os outros você cumpre. E o compromisso com você, ou é 'depois eu faço'?" | Cap. 3, "Cuidado", p. 64 |
| Emocional | "As pessoas mais próximas de você te abastecem ou te drenam?" | Cap. 4, exercício 3, p. 81 |
| Intelectual | "Quanto do que você aprendeu este ano virou ação?" | Cap. 5, "síndrome da obesidade cerebral", p. 86 |
| Espiritual | "Se hoje fosse o seu último dia, quais frutos da sua vida permaneceriam?" | Cap. 6, exercício, p. 101 |

**Cena 14, os textos de resultado:**

- **Balança pendendo para o faturamento:** *"Seu faturamento pode estar alto. Seu lucro, ainda não."*
- **Equilibrada:** *"Você já sabe o que importa. Este livro é sobre não perder isso quando a pressão aumentar."* (eco de p. 53)
- **Área mais frágil**, com a frase de abertura do capítulo correspondente:
  - Tempo: *"O tempo nunca para, não retrocede, apenas segue."* (Cap. 1, p. 32)
  - Família: *"Quer ser bem-sucedido nos negócios? Comece sendo bem-sucedido na sua família."* (Cap. 2, p. 52)
  - Saúde: *"Com saúde você pode gerar riqueza, mas com riqueza não se compra saúde."* (Cap. 3, p. 57)
  - Emocional: *"Sem equilíbrio emocional, qualquer vitória se torna pesada."* (Cap. 4, p. 73)
  - Intelectual: *"Conhecimento que não gera ação se torna apenas peso acumulado."* (Cap. 5, p. 86)
  - Espiritual: *"Ninguém leva nada daqui. O que permanece é apenas o que foi semeado e cultivado."* (Cap. 6, p. 99–100)

**Opcional (captação de lead, com consentimento LGPD):** *"Quer receber seu balanço e o primeiro capítulo por e-mail?"* Um campo de e-mail. Isso alimenta a sequência de e-mails de lançamento.

---

## 3. Arquitetura da página (o argumento, seção por seção)

Cada seção existe porque faz uma afirmação e traz uma prova. Se uma seção não tiver prova real, ela sai.

| # | Seção | Afirmação | Prova | Composição (direção de arte) |
|---|---|---|---|---|
| 0 | **Abertura: O Balanço** | Você mede a vida pelo faturamento. | As suas próprias respostas. | Tela preta, uma frase por vez, a balança da capa em SVG. |
| 1 | **Hero** | Este livro é sobre o maior negócio que você tem. | O livro físico, grande. | *Object splits the headline*: o livro em pé no centro, inclinado 8°, a base cortada pela borda inferior. Linha 1 acima, linha 2 abaixo. |
| 2 | **"Ele começou sem nada"** | Quem escreve saiu do zero. | Fotos da trajetória passando atrás da frase. | Frase fixada por 2 a 3 telas; fotos passam por trás. |
| 3 | **Quem é Diogo** | Empresário, pai de quatro, triatleta às 5h da manhã: ele vive o que escreve. | Retrato + biografia. | Retrato quadrado como capitular, biografia em texto grande. |
| 4 | **A história improvável** | Cada fase foi um teste (um MVP), não um golpe de sorte. | A linha do tempo real do livro. | Título grande à esquerda, tabela empurrada para a direita. |
| 5 | **A balança, em três distâncias** | Lucro é consequência, não destino. | A ilustração da capa, ampliada em três etapas. | Moldura fixa que dá zoom: a balança inteira, depois as moedas, depois a família e o coração. |
| 6 | **O que tem dentro** | Seis áreas, com exercícios práticos em todas. | O sumário real + uma frase de cada capítulo. | Tabela grande: capítulo, frase, página. |
| 7 | **A oferta** | Você leva o livro por R$ __. | Preço, formatos e o que inclui. | O preço dentro da frase, sobre um bloco bronze. E-book e Kindle como links de texto logo abaixo. |
| 8 | **Perguntas** | Sem letra miúda. | Respostas abertas. | Perguntas grandes à esquerda, respostas ao lado, nada recolhido. |
| 9 | **Fechamento** | Decida cuidar do que realmente importa. | — | Cores invertidas, a frase da epígrafe com uma foto dentro dela, botão. |
| 10 | **Rodapé** | Fale com o Diogo. | Instagram ou e-mail em tamanho de título. | Campo de cor cheia, o contato como título. |

### Textos de cada seção (rascunho, a revisar com o Diogo)

**1. Hero**
- Título (31 caracteres, cabe em 2 linhas no celular): **Sua vida é o / seu maior negócio.**
- Frase de apoio: *O livro de Diogo Faria sobre o lucro que não aparece na planilha.*
- Fatos à direita: *Impresso, e-book e Kindle · a partir de R$ __*
- Botão (topo direito): **Quero o livro**

**2. "Ele começou sem nada"** (afirmação, ≤ 36px)
- *"Eu não tinha dinheiro, conhecimento nem network: três elementos fundamentais para desenvolver um negócio."* (p. 10)
- Fotos que passam: mangueiras do interior → esteira de fábrica → lan house dos anos 2000 → cabo de fibra óptica.

**3. Quem é Diogo** (biografia de 50 a 80 palavras, a validar)
> **Diogo Faria** começou aos 12 anos vendendo mangas para caminhoneiros num posto do interior. Passou por lanchonete, abatedouro de frango, transporte escolar e lan house até montar, de porta em porta, um provedor de internet que hoje tem licença para operar em todo o Brasil. Casado com a sócia da primeira hora, pai de quatro filhos, acorda às 4h30 e às 6h30 leva as filhas à escola.

Fatos ao lado: *Empresário de telecom · mais de 20 anos empreendendo · cristão, triatleta.*

**4. A história improvável** — título: **Do quintal ao provedor.** Linhas da tabela (todas tiradas do Cap. 1):

| Fase | O que fez | O que aprendeu |
|---|---|---|
| 12 anos | Limpou o quintal de um vizinho em troca de mangas e vendeu no posto | Teste com propósito |
| Escola | Comprou quebra-queixo em sociedade e vendeu abaixo da cantina | Pequenas ideias viram negócio |
| Bob's | Jovem aprendiz | Ofício, que depois virou lanchonete |
| Abatedouro | Do abate para a logística, digitalizando planilhas de papel | Tecnologia gera resultado |
| Açaí | Vendeu para a fábrica inteira e escolheu largar | Aprender vale mais que o caixa |
| 20 anos | Transporte escolar de dia, lanchonete à noite | "O que eu preciso para avançar?" |
| Lan house | Sem saber crimpar um cabo de rede | A atitude de começar |
| Provedor | Trabalhou de graça para aprender; vendeu e instalou de porta em porta | Conhecimento praticado |
| Licença nacional | Folha, RH, sócios, roubos, recomeços | Visão sem pessoas é só ideia |
| O hospital | Obstrução intestinal e doença autoimune: "Não se estresse" | Não existe farmácia que venda ausência de estresse |
| Hoje | Triatlo às 5h, quatro filhos, empresa estruturada | O lucro é consequência |

**5. A balança, em três distâncias** — a frase em duas metades: **"Lucro não é destino." / "É consequência."** (adaptado da Conclusão, p. 105). Legenda na 3ª distância: *"O lucro financeiro é o reflexo de uma vida em ordem."*

**6. O que tem dentro** — título: **Seis contas para fechar.**

| Capítulo | Uma frase | Pág. |
|---|---|---|
| Minha história (+ MVP e Tempo) | "Em cada teste, ou você aprende ou você cresce." | 14 |
| Família | "Se o momento é curto, que seja inteiro." | 40 |
| Saúde Física | "Dinheiro sem saúde não vale nada." | 58 |
| Força Emocional | "Amar não é algo que se compra. É uma decisão. Uma escolha diária." | 74 |
| Intelectual | "Conhecimento absorvido deve se transformar em conhecimento compartilhado." | 84 |
| Espiritual | "A sua descrença não tem poder de anular a existência d'Ele." | 96 |

Linha de apoio: *Cada capítulo termina com exercícios práticos: mapa do tempo, 10 minutos de presença total, compromisso assinado consigo mesmo, pessoas que abastecem e que drenam.*

**7. A oferta** (frase com o preço como objeto)
- **"O livro na sua casa por [R$ __]."**
- Apoio: *Edição impressa, 108 páginas, enviada pelos Correios com código de rastreio.*
- Botão: **Comprar o impresso**
- Links de texto abaixo: *Prefere ler agora? E-book em PDF por R$ __ →* · *Ler no Kindle (Amazon) →*

**8. Perguntas** — título: **Antes de comprar**
- *É só para empresários?* Não. A linguagem é de negócios, mas o assunto é a vida: tempo, família, saúde, emoções, estudo e fé. Serve para quem trabalha muito e sente que algo ficou para trás.
- *O livro é religioso?* Diogo é cristão e isso aparece no livro todo, com um capítulo inteiro sobre espiritualidade. Ele escreve: "não estou aqui para te convencer de nada. A decisão é sua."
- *Quanto tempo leva para ler?* São 108 páginas; dá para ler num fim de semana. Os exercícios são para a semana seguinte.
- *Qual a diferença entre e-book e Kindle?* O e-book é um PDF enviado por e-mail na hora. O Kindle é comprado na Amazon e lido no app ou no aparelho Kindle.
- *Quanto custa o frete e em quanto tempo chega?* Calculado pelo CEP na hora da compra (PAC e SEDEX).
- *Posso comprar para minha equipe?* Sim. A partir de __ exemplares há condição especial. (Combina com a frase do livro: "Nenhum CNPJ prospera se os CPFs não estiverem alinhados.")
- *E se eu me arrepender?* Você tem 7 dias para desistir da compra, como garante o Código de Defesa do Consumidor.

**9. Fechamento** (fundo invertido)
- Título com foto embutida: **"Cuide do que [foto] importa."** A foto, do tamanho de uma palavra, é o Diogo levando as filhas à escola às 6h30 (se houver essa foto). Ecoa a epígrafe: *"Todo resultado começa com uma decisão: cuidar do que realmente importa."*
- Apoio: *A decisão começa com um livro de 108 páginas.*
- Botão: **Quero o livro**

**10. Rodapé** — o Instagram ou e-mail do Diogo em tamanho de título. Créditos das imagens de acervo. Editora, ISBN, CNPJ do vendedor, política de privacidade e de trocas.

**O que NÃO vai entrar até existir de verdade:** depoimentos, número de leitores, "best-seller", logos de imprensa. Nada de prova inventada. Se o Diogo tiver depoimentos reais de leitores beta, sócios ou mentorados, eles entram como uma seção própria entre a 6 e a 7.

---

## 4. Design system

**Direção de arte:** *"A frase é o layout"* (design-taste-frontend, seed 516386362). Frases curtas em escala de pôster; dentro delas, uma imagem do mundo do Diogo no lugar de uma palavra. Cada seção é uma afirmação à esquerda com a prova à direita. Arquivo salvo em `.taste-skill/direction.json`.

### Cores (tiradas da capa e do retrato)

| Papel | Nome | Hex (inicial) | Onde |
|---|---|---|---|
| Fundo da abertura | Noite | `#0A0A09` | Tela preta, hero, seção 2 |
| Tinta sobre escuro / fundo claro | Creme | `#F2ECE2` | Texto da abertura; fundo das seções "vida em ordem" |
| Tinta sobre claro | Grafite | `#161412` | Texto corrido |
| Acento (só ação e preço) | Bronze da capa | `#9A6A42` | Botões, bloco do preço, linha da balança |
| Campo de seção | Azul do retrato | `#15233A` | Fundo da seção "Quem é Diogo" (o fundo da foto dele) |

**A cor conta a história:** a página começa preta (a pergunta, o vazio) e vai clareando para o creme conforme o visitante sai do "faturamento" e entra na "vida". A virada acontece na seção 5, quando a balança se equilibra. Testar o contraste do bronze: texto creme sobre bronze só em 18px ou mais com peso médio; para texto pequeno, escurecer o bronze para cerca de `#7E5533`.

### Tipografia

- **Display:** **Braynerd**, a fonte da capa, condensada e em caixa alta. Já está no pacote da capa (`Pacote Capa/Document fonts/Braynerd Regular.otf`). ⚠️ **Confirmar a licença de uso web** com a Studio HPraxedes ou com quem comprou a fonte. Se não puder, usar uma condensada parecida, como Big Shoulders Display.
- **Texto:** uma sans limpa e humana, como Instrument Sans ou Manrope, de 16 a 20px, entrelinha 1,5.
- Cinco tamanhos no máximo: 13–14 (notas) · 17–18 (texto) · 24–36 (afirmações) · 5,8vw (títulos) · 9–11vw (frase-pôster).
- Títulos com no máximo 2 linhas em qualquer tela, cerca de 32 caracteres.

### Regras da casa (o que a página não terá)

Sem gradientes, sem sombras em repouso, sem "etiquetinhas" acima de títulos, sem numeração 01/02/03, sem fios finos dividindo seções, sem cards com ícone, sem vidro fosco, sem emoji. Separação por espaço e por mudança de cor de fundo. Botões retangulares, cantos retos, uma cor só.

### Movimento

- **Assinatura:** a balança. Ela nasce na abertura, se mexe com as respostas, reaparece no zoom da seção 5 e vira a linha que abre a tela preta.
- **Crossfade lento** no hero: o livro em três luzes diferentes, trocando a cada 5 a 6 s.
- Entrada de cada seção: título, depois texto, depois imagem, com 60 a 90 ms entre eles e subida de 16 a 32px.
- Retorno visual em todo botão e link.
- Tudo com versão para `prefers-reduced-motion`.

### Imagens: o que temos e o que falta

**Temos:**
- Retrato profissional do Diogo, fundo azul (`Pacote Capa/Links/PHOTO-2025-09-08-22-28-40.jpg.jpeg`).
- Capa completa em PDF e PSD (para gerar mockups 3D do livro: em pé, aberto, na mão).
- Ilustração da balança (está dentro do PSD da capa; precisamos dela recortada em alta resolução).

**Pedir ao Diogo (são o que vai fazer a página ser dele e de mais ninguém):**
1. Foto com a esposa e os quatro filhos.
2. Foto levando as filhas à escola, ou qualquer momento real da manhã às 6h30.
3. Foto no triatlo, ou treinando de madrugada.
4. Fotos antigas: o provedor no início, a primeira equipe, a lan house, a cidade das mangueiras.
5. Foto atual da empresa ou da equipe.
6. Fotos do livro impresso de verdade, quando a gráfica entregar.
7. Um vídeo curto de 15 a 30 s, de preferência na vertical, com o Diogo falando uma frase do livro olhando para a câmera (opcional; entra na seção 3).

**Acervos abertos (com crédito), se faltar foto própria:** mangueira carregada, esteira de fábrica, lan house dos anos 2000, cabo de rede e fibra óptica. Nunca apresentadas como se fossem do Diogo.

---

## 5. Arquitetura técnica

```
Visitante
  │
  ▼
Página estática (Astro + TypeScript, GSAP só onde precisar)
  │   abertura "O Balanço" = módulo JS próprio, sem dependências pesadas
  │   hospedagem: Cloudflare Pages (CDN, HTTPS, domínio próprio)
  │
  ├── Kindle ─────────────► link direto para a página da Amazon (ASIN)
  │
  ├── E-book ─┐
  │           ├─► Worker/API (Cloudflare Workers ou Supabase Edge Functions)
  └── Impresso┘        │
                       ├─► Asaas: cobrança (Pix, cartão parcelado, boleto)
                       ├─► Melhor Envio: cotação de frete pelo CEP (Correios PAC/SEDEX)
                       └─► Banco de pedidos (Supabase Postgres ou Cloudflare D1)

Webhook "pagamento confirmado" (Asaas → Worker)
  ├── E-book: gera um PDF com o nome e e-mail do comprador carimbados no rodapé,
  │           guarda no R2/Storage e envia o link (expira em 7 dias) por e-mail
  └── Impresso: cria o pedido no Melhor Envio → etiqueta → código de rastreio por e-mail
```

**Por que essas escolhas:**
- **Astro:** a página é quase toda conteúdo; sai estática e rápida (abertura em menos de 1 s) e o JS fica só na abertura e nas animações.
- **Asaas** para pagamento: brasileiro, tem Pix, cartão parcelado e boleto, checkout próprio ou transparente, webhooks, e as taxas costumam ser menores que as de plataformas de infoproduto. Já está conectado nesta sessão como ferramenta, o que facilita a Fase 4.
- **Melhor Envio** em vez da API dos Correios diretamente: a API oficial dos Correios exige contrato comercial. O Melhor Envio dá cotação, etiqueta com desconto e rastreio pelos Correios (e também Jadlog etc.) sem contrato, via API. Se o Diogo já tiver contrato com os Correios, dá para usar a API oficial.
- **Kindle** não se vende pela página: a Amazon cuida da venda e da entrega. O arquivo `.kpf` já está pronto em `Kindle/` para subir no KDP. A página só leva o link.
- **E-book direto** (PDF): o arquivo é `Digital/Pdf - Miolo...pdf` (página simples); o "Espelhado" é para impressão. Carimbar nome e e-mail desestimula o compartilhamento sem precisar de DRM.

**Alternativa mais simples (decidir na Fase 4):** usar Hotmart ou Kiwify para o e-book. Eles cuidam do checkout, da entrega e de afiliados, mas cobram cerca de 9 a 10% por venda. Para o impresso, eles não resolvem o frete tão bem quanto Asaas + Melhor Envio.

---

## 6. Fases

| Fase | O que sai | Depende de |
|---|---|---|
| **1. Conteúdo** | Textos aprovados pelo Diogo, preços, fotos reais, mockups do livro, licença da Braynerd | Diogo |
| **2. Protótipo da abertura** | Só a tela preta + O Balanço funcionando, para testar com 5 a 10 pessoas. Medir: quantos pulam, quanto tempo ficam, se acham que ofende. | Fase 1 (só os textos) |
| **3. Página completa** | Todas as seções, celular e desktop, passando no inspetor de design (`inspect.mjs`) e na revisão visual em 3 larguras | Fases 1 e 2 |
| **4. Pagamento** | Conta Asaas (do CNPJ de quem vende), checkout, webhooks, entrega automática do e-book, e-mails transacionais | Decisões da seção 7 |
| **5. Frete e logística** | Melhor Envio (ou Correios), cotação pelo CEP, etiqueta, rastreio, controle de estoque, nota fiscal | Fase 4 |
| **6. Kindle** | Publicação no KDP, página da Amazon, link na oferta | Conta KDP do Diogo |
| **7. Lançamento** | Domínio, pixel Meta / GA4 (com aviso de cookies), política de privacidade e trocas, testes de compra reais em todos os formatos | Tudo acima |

---

## 7. Decisões que precisamos de vocês

1. **Preços:** impresso, e-book e (definido no KDP) Kindle. Vai ter desconto no Pix? Combo impresso + e-book?
2. **Quem vende:** o CNPJ do Diogo, de uma empresa dele, ou a editora Palavras dos Céus? Define a conta do Asaas, a conta bancária e a nota fiscal. (Livro tem imunidade de impostos, mas a nota fiscal de envio continua necessária: confirmar com o contador.)
3. **Estoque e envio:** quantos exemplares impressos, onde ficam e quem embala e posta?
4. **Escassez real (só se for verdade):** primeiros __ exemplares autografados com dedicatória? Pré-venda com data de envio?
5. **Venda para empresas:** preço por lote a partir de quantos exemplares?
6. **Domínio:** algo como `alemdolucro.com.br`?
7. **Captação de e-mail na abertura:** querem fazer sequência de e-mails de lançamento?
8. **Tom da abertura:** o Diogo aprova a pergunta do "último dia" (espiritual) e a pergunta do filho? São as mais fortes e as mais delicadas.

---

## 8. Como saber se funcionou

- % de quem termina a abertura × % de quem pula
- Clique em "Quero o livro" por visitante
- Conversão por formato (impresso, e-book, Kindle)
- Área mais frágil mais comum entre os visitantes (contagem anônima, se houver consentimento): vira conteúdo para Instagram e para anúncios.

---

## 9. Atualização: vídeos com IA (Higgsfield) — 27/11/2026

O design passou a usar cinco peças geradas no Higgsfield (Seedance 2.5 para vídeo, GPT Image 2.6 para imagem), todas a partir dos materiais reais do livro:

| Peça | Onde entra | Por quê |
|---|---|---|
| Livro em pé com luz passando pela capa | Topo da página, entre as duas linhas do título | É o objeto que "parte a frase" (direção de arte); a luz que muda é o movimento-assinatura |
| A balança da capa ganhando vida | Última cena da abertura ("Todo resultado começa com uma decisão") e dentro da frase final "Cuide do que ▢ importa" | É a tese do livro em 6 segundos: o dinheiro pesa, o coração acende, a vida volta ao equilíbrio |
| A balança limpa, sem letras | Zoom "Lucro não é destino / É consequência" | O zoom na capa original pegava pedaços do título; a versão limpa deixa ver moedas e família |
| Retrato do Diogo com movimento sutil | Seção "Do quintal ao provedor" | Presença humana sem inventar falas; **depende da aprovação do Diogo** |
| Mangueira ao lado de um posto no interior | Seção "Como tudo começou" | Reconstrói a cena dos 12 anos; marcada na página como ilustração gerada por IA |

Regras seguidas: nenhum vídeo do Diogo falando (nada de colocar palavras na boca dele); toda cena reconstruída é rotulada como IA; vídeos sem som, só tocam quando aparecem na tela, e quem pede menos movimento vê a imagem parada. Créditos usados: 302 dos 1.010 disponíveis (restam 708).

### Atualização 2 — movimento em GSAP e cenas em tela cheia

- O livro abrindo foi descartado: páginas em branco não diziam nada. No lugar, um **livro 3D real** com a capa, a lombada e a contracapa da gráfica, que gira com a rolagem e com o arraste.
- A história do Diogo virou **4 cenas em vídeo de tela cheia** (mangueira, lan house, cabo de rede, fibra), trocadas por uma coreografia em GSAP.
- A seção do Diogo usa a identidade da capa: fundo creme, nome em bronze gigante e o Diogo na frente, como o boneco de papel na frente do "LUCRO".
- "Lucro não é destino" é a balança em tela cheia, controlada pela rolagem.
- A balança 2D da abertura foi trocada pela balança fotográfica em 5 camadas, com uma vinheta de moedas caindo antes da primeira pergunta.
- Créditos Higgsfield usados no total: cerca de 872 dos 1.010 (restam ~137).
