# Além do Lucro — site de vendas

```
site/            a página (HTML, CSS, JS, imagens, vídeos). Estática: sobe em qualquer hospedagem.
api/             o servidor de pagamento e envio (Cloudflare Worker): Asaas e Melhor Envio.
PLANO-PAGINA-DE-VENDAS.md   o plano completo (conceito, roteiro da abertura, arquitetura).
```

## Ver a página no seu computador

```bash
cd site && python3 -m http.server 8000
```

Abra `http://localhost:8000`. A abertura em tela preta aparece só na primeira visita. Para vê-la de novo use `http://localhost:8000/?balanco=1`; para pular, `?balanco=0`.

## O que ainda precisa de vocês antes de lançar

| O quê | Onde mexer |
|---|---|
| Preço real do impresso | `site/assets/js/config.js` **e** `api/wrangler.toml` (`PRECO_IMPRESSO`) |
| Link do Kindle na Amazon | `site/assets/js/config.js` → `kindleUrl` |
| E-mail de contato e domínio | `config.js` → `contato`; `wrangler.toml` → `SITE_URL`; links nas páginas de privacidade/trocas |
| Licença web da fonte Braynerd (a fonte da capa) | Comprar a licença de webfont do autor (Bangkit Tri Setiadi). O arquivo atual só permite impressão. |
| Aprovação do Diogo: foto reiluminada em fundo creme | `site/assets/img/diogo-recorte.webp` (rosto e roupa originais; só o fundo e a luz mudaram) |
| Textos de privacidade, trocas e termos | `site/privacidade.html`, `site/trocas.html`, `site/termos.html` (rascunhos para o jurídico) |
| Depoimentos reais (se houver) | Não há nenhum na página; nada foi inventado. |

## Colocar no ar

**1. A página** (Cloudflare Pages, gratuito):

```bash
npx wrangler pages deploy site --project-name alem-do-lucro
```

Depois aponte o domínio (ex.: `eusoudiogofaria.com.br`) no painel do Cloudflare.

**2. A API** (Cloudflare Worker, no mesmo domínio em `/api/*`):

```bash
cd api && npm install
```

```bash
npx wrangler d1 create alem-do-lucro
```

Cole o `database_id` que aparecer em `wrangler.toml`, e então:

```bash
npx wrangler d1 execute alem-do-lucro --remote --file=schema.sql
```

Cadastre cada chave (lista em `api/.dev.vars.example`) com `npx wrangler secret put NOME`, descomente `routes` no `wrangler.toml` e publique:

```bash
npx wrangler deploy
```

**3. Contas que o vendedor (CNPJ de quem vende) precisa abrir**

- **Asaas** (recebe Pix, cartão e boleto). Gere a chave de API. Crie um webhook apontando para `https://SEU-DOMINIO/api/webhook/asaas` com os eventos de cobrança e um token, o mesmo que vai em `ASAAS_WEBHOOK_TOKEN`. Cadastre o domínio do site em Minha Conta para o redirecionamento depois do pagamento funcionar. Teste primeiro no sandbox (`ASAAS_AMBIENTE = "sandbox"`).
- **Melhor Envio** (frete dos Correios sem contrato). Gere um token com as permissões de cotação e carrinho e coloque saldo para comprar etiquetas. Preencha o endereço do remetente em `wrangler.toml`.
- **E-mails**: saem pelo n8n da VPS + Resend (domínio já verificado). Veja `infra/n8n/LEIA-ME.md`. A API só avisa o n8n de cada etapa (`N8N_TOKEN`).
- **Melhor Envio → webhooks**: aponte para `/api/webhook/melhorenvio` (rastreio e entrega viram e-mail).
- **Amazon KDP** (Kindle). Suba o arquivo `Diogo Faria/Livro Além do Lucro/Kindle/*.kpf` e cole o link da página do livro em `config.js`.

**Formatos:** livro impresso vendido no site, com **frete grátis** para todo o Brasil. O e-book é vendido **só no Kindle (Amazon)**; não há venda de PDF.

**Como funciona uma venda:** checkout na página (só o impresso) → a API confere se os Correios entregam no CEP e cria a cobrança no Asaas pelo preço do livro → o comprador paga na fatura do Asaas → o webhook confirma → a API escolhe o frete mais barato e põe a etiqueta no carrinho do Melhor Envio; alguém da equipe confere e compra a etiqueta no painel (o frete é custo da loja) → ao postar e ao entregar, o Melhor Envio avisa a API. Em cada etapa o cliente recebe um e-mail (n8n).

## Domínio e DNS (Cloudflare)

Zona `eusoudiogofaria.com.br` criada em 19/12/2026 na Cloudflare do Diogo (conta `09b3d3180121e960d1adbcb37813c732`, zona `b383e8f412c0aab48339ddbcfea48ec6`), pelo mesmo motivo do site da Laiz: alguns aparelhos não abriam o site. Registros copiados da Hostinger e conferidos um a um: site (A raiz `216.198.79.1` e CNAME `www` para a Vercel, **com proxy**), e-mail Hostinger (MX, SPF, DKIM `hostingermail1`, `autoconfig`), Resend (`send`, `resend._domainkey`), DMARC, `ftp` e `mail` (antigo, sem proxy). SSL "Full"; "Always Use HTTPS", Email Obfuscation e Rocket Loader desligados (a Vercel já redireciona e precisa do HTTP para renovar o certificado).

Falta: trocar os servidores DNS no registro.br de `ns1/ns2.dns-parking.com` para `greg.ns.cloudflare.com` e `thea.ns.cloudflare.com`. Quando a zona ficar ativa, mudar a emissora do certificado para **Google Trust Services** (aceita por aparelhos antigos). Depois disso, registro novo no domínio se cria na Cloudflare, não na Hostinger.

### adaptservice.api.br (Adapt Service, aparece no comprovante do Asaas)

Zona criada em 20/12/2026 na mesma conta Cloudflare (zona `879be3cd1de4a733cd0fb1f09b9dc682`). Registros copiados do Registro.br: e-mail Hostinger (MX `mx1`/`mx2`, SPF, DKIM `hostingermail-a/b/c` como CNAME sem proxy, `autoconfig`), DMARC e o TXT de verificação da Hostinger. Configurações iguais às de `eusoudiogofaria.com.br` (SSL "Full", "Always Use HTTPS", Email Obfuscation e Rocket Loader desligados). Site: Worker `adaptservice-site` (código em `infra/adaptservice/`), com rotas `adaptservice.api.br/*` e `www.adaptservice.api.br/*` e registros AAAA `100::` com proxy. Mostra uma página preta com "Adapt Service · Integradora de soluções" e faz o **retorno do Asaas**: `/retorno?loja=diogo|laiz&pedido=ID` redireciona para `/obrigado` da loja certa (só aceita as duas lojas).

Zona ativa desde 21/12/2026 (servidores DNS trocados no registro.br), com certificado Google Trust Services. Página e os dois retornos conferidos no navegador.

E-mail (Hostinger, plano com 1 caixa): caixa `suporte@adaptservice.api.br`, com o alias `contato@adaptservice.api.br`. Recebimento testado.

No Asaas, o e-mail da conta passou a ser `contato@adaptservice.api.br` e o site da conta passou a ser `adaptservice.api.br`. O Asaas aceita um único site por conta e recusa a cobrança se o retorno (`successUrl`) não for nesse domínio. Por isso as duas APIs (`alem-do-lucro-api` e `amarternidade-api`) mandam o comprador para `https://adaptservice.api.br/retorno?loja=...&pedido=...` (`RETORNO_URL` e `LOJA` no `wrangler.toml`).

## Painel de vendas

`https://www.eusoudiogofaria.com.br/painel`: lista de pedidos com status, busca (nome, e-mail, CPF, nº), resumo (pagos para enviar, vendidos, valor bruto recebido, aguardando pagamento), endereço para copiar, link da fatura no Asaas e planilha (CSV). Enquanto o Melhor Envio está desligado, o envio é manual: postou nos Correios, abra o pedido, digite o rastreio e clique em **Marcar como enviado** (o cliente recebe o e-mail com o rastreio). Quando o rastreio mostrar entregue, **Marcar como entregue** (e-mail de entrega e, 10 dias depois, o de acompanhamento da leitura).

A senha fica no secret `PAINEL_SENHA` do Worker (`npx wrangler secret put PAINEL_SENHA`, na pasta `api`). A sessão dura 12 h; trocar a senha derruba todas. A página não aparece no Google (`noindex`) e não tem dado nenhum sem a senha: os pedidos só vêm da API depois do login.

**Transportadora (remessa diária).** As entregas são feitas por uma transportadora, não pela API dos Correios. Todo dia às 00:01 o n8n (fluxo **Loja · Remessa**) pede à API os pedidos pagos que ainda não foram em nenhuma remessa e manda o arquivo, no modelo padrão da transportadora (`infra/transportadora/modelo-padrao.csv`: CSV com ponto e vírgula, 56 colunas), para o e-mail dela, com cópia para o contato@. Quando o envio é confirmado, os pedidos passam para **Com a transportadora**. Na aba **Remessas** do painel: o e-mail da transportadora (sem ele, o arquivo vai só para a equipe, com aviso), quantos pagos estão fora de remessa, **Gerar e enviar agora**, e em cada remessa **Baixar arquivo** e **Reenviar** para qualquer endereço. Remessa que falhou volta sozinha na próxima virada do dia, sem repetir pedido. Os valores fixos do arquivo (`SERIE_NOTA` 10000, `VALOR DO ITEM 1` 100, "LIVRO") copiam a linha de exemplo do modelo e estão em `api/src/util.js` (`REMESSA_FIXOS`).

Para ligar (uma vez): `npx wrangler d1 execute alem-do-lucro --remote --file=migracoes/001-remessas.sql` e `npx wrangler deploy` na pasta `api`; importar `infra/n8n/fluxos/loja-remessa.json` no n8n (comando em `infra/n8n/LEIA-ME.md`) e publicar o fluxo; preencher o e-mail da transportadora no painel.

## Movimento (GSAP)

`site/assets/vendor/` traz GSAP 3.15 (com ScrollTrigger e SplitText, licença gratuita) e Lenis 1.3 (rolagem suave, só no computador). O movimento todo está em `site/assets/js/movimento.js`:

- **Topo:** o título sobe letra por letra e o livro surge. Ao rolar, as linhas se afastam e o livro cresce.
- **Livro 3D:** montado em CSS com a capa, a lombada e a contracapa reais da gráfica. Gira com a rolagem e pode ser girado arrastando (mouse ou dedo) ou com as setas.
- **História:** um palco fixo com 4 cenas em vídeo de tela cheia. A legenda sai, a nova cena entra com cortina e o novo título sobe.
- **Diogo:** o nome em bronze entra letra por letra e as duas linhas correm em sentidos opostos com o Diogo na frente, como o boneco da capa na frente do "LUCRO". Uma faixa de números conta 12, 4h30, 4 e 20+.
- **Dedicatória:** campo bronze com a frase aos filhos (p. 6). As palavras acendem uma a uma com a rolagem.
- **Trajetória:** linha do tempo horizontal fixa na tela, com 11 fases, fotos com parallax e barra de progresso.
- **Balança em tela cheia:** a rolagem controla o vídeo, para frente e para trás. "É consequência" aparece quando ela volta ao equilíbrio.
- **Abertura:** uma vinheta de moedas caindo, depois a balança em camadas que pende conforme as respostas e reage ao mouse.
- **Movimento reduzido:** quem ativa essa opção no sistema vê tudo parado, legível e completo.

## Vídeos e imagens gerados com IA (Higgsfield)

| Arquivo | Onde aparece | Feito a partir de |
|---|---|---|
| `video/livro.mp4` | topo: o livro com luz passando pela capa | foto de produto gerada a partir da capa real |
| `video/abertura-moedas.mp4` | vinheta da abertura | ilustração da capa recriada sem letras |
| `img/balanca/*.webp` | a balança interativa da abertura (5 camadas) | idem, recortada com fundo transparente |
| `video/balanca.mp4`, `video/balanca-scrub.mp4` | fim da abertura, "Lucro não é destino" e a frase final | idem |
| `video/cena-mangueira.mp4`, `cena-lanhouse.mp4`, `cena-cabo.mp4`, `cena-fibra.mp4` | as 4 cenas da história, marcadas como IA | só texto |
| `img/trajetoria/fase-*.jpg` | as 11 fases da linha do tempo horizontal (7 imagens novas + quadros das cenas), marcadas como IA | só texto |
| `img/diogo-recorte.webp` | seção do Diogo | a foto oficial dele, reiluminada em fundo creme (Seedream) e recortada. O rosto e a roupa são os originais. **Mostrar ao Diogo antes de publicar.** |

O livro 3D não usa IA: são as artes da gráfica (`img/livro3d/`).

## Extras (fora do site)

`extras/3d/` guarda uma versão em 3D real (Three.js) da seção "Eu não tinha dinheiro…", com a balança e a moeda geradas no Higgsfield. Ela não está em uso: o site usa o vídeo das moedas.

## Testes

```bash
cd api && npm test
```
