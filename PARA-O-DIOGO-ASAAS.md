# Diogo: ligar o pagamento do Asaas no site

**Atualização de 19/12/2026, fim do dia: o pagamento está no ar, na conta real do Asaas.**

- API publicada na Cloudflare (Worker `alem-do-lucro-api`), com banco D1 e rotas `eusoudiogofaria.com.br/api/*` e `www.eusoudiogofaria.com.br/api/*`.
- Chave do Asaas (produção) e senha do webhook cadastradas como **Secret** no Worker.
- Webhook do Asaas criado e ativo, apontando para `/api/webhook/asaas` (pagamento recebido, confirmado, vencido e estornado).
- Site cadastrado em Minha Conta → Informações (sem isso o Asaas recusa a cobrança).
- Preço: R$ 59,90, frete grátis para todo o Brasil. O Melhor Envio ficou **desligado** por enquanto: sem o `MELHORENVIO_TOKEN`, a compra não consulta frete e o pedido pago fica como "pago" para a equipe enviar por fora.
- Testado pelo site: a compra cria o cliente e a cobrança e leva à fatura; o aviso de pagamento muda o pedido para "pago". Os dados de teste foram apagados.

**Ainda falta:**
- `N8N_TOKEN` como Secret no Worker, para os e-mails ao cliente saírem.
- Conta bancária no Asaas (pendente de aprovação; sem ela não dá para sacar).
- Uma compra real paga por Pix e estornada, para ver o aviso do Asaas chegar de verdade.

O passo a passo abaixo fica como referência.

## 1. No painel do Asaas (você mesmo)

Comece pelo **sandbox** (ambiente de teste, em sandbox.asaas.com). Depois que um pagamento de teste funcionar, repita tudo na conta real.

1. **Chave da API:** Integrações → Chave de API → gerar. Copie e guarde, ela aparece uma vez só.
2. **Webhook:** Integrações → Webhooks → novo webhook.
   - URL: `https://eusoudiogofaria.com.br/api/webhook/asaas`
   - Eventos: os de **cobrança** (pagamento recebido, confirmado, vencido, estornado).
   - Token de autenticação: invente uma senha longa e guarde. É o `ASAAS_WEBHOOK_TOKEN`.
3. **Domínio:** Minha Conta → Informações → cadastre `eusoudiogofaria.com.br`. Sem isso, o comprador não volta para o site depois de pagar.

## 2. Publicar a API e guardar as chaves

Isso é feito na sua conta da Cloudflare. O Claude pode fazer tudo, menos digitar as chaves: essas você digita quando ele pedir.

- Criar o banco de dados (D1) e colocar o número dele em `api/wrangler.toml`.
- Publicar a API (`npx wrangler deploy` na pasta `api`).
- Cadastrar as chaves como "secret" (ficam escondidas na Cloudflare): `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`, `MELHORENVIO_TOKEN`, `MELHORENVIO_WEBHOOK_SECRET`, `N8N_TOKEN`. Pelo terminal: `npx wrangler secret put ASAAS_API_KEY` (ele pede o valor). Ou pelo painel: Workers → alem-do-lucro-api → Settings → Variables → Add → tipo **Secret**.
- Ligar a rota `eusoudiogofaria.com.br/api/*`. Ela **só funciona depois** que os servidores DNS forem trocados no registro.br para os da Cloudflare (veja "Domínio e DNS" no `LEIA-ME.md`).

**Atenção:** o checkout também consulta o Melhor Envio para conferir se os Correios entregam no CEP. Sem o `MELHORENVIO_TOKEN`, a compra não passa, mesmo com o Asaas pronto.

**Antes de vender de verdade:**
- preencher em `api/wrangler.toml` o preço real (hoje R$ 59,90 é exemplo) e os dados de quem posta o livro (`REMETENTE_*`);
- trocar `ASAAS_AMBIENTE` e `MELHORENVIO_AMBIENTE` para `"producao"`;
- cadastrar as chaves da conta real no lugar das do sandbox.

## 3. Se quiser que o seu Claude faça

Abra este projeto no Claude Code (o repositório `eusoudiogofaria/eusoudiogofaria` do GitHub), ligue o conector do **Asaas** e o da **Cloudflare** e cole:

> Leia `PARA-O-DIOGO-ASAAS.md` e `LEIA-ME.md`. Quero ligar o pagamento do Asaas no site, primeiro no sandbox. Confira no Asaas se a chave, o webhook (`/api/webhook/asaas`, eventos de cobrança, com token) e o domínio estão configurados, e configure o que faltar com a minha autorização. Na Cloudflare, crie o D1, aplique `api/schema.sql`, publique a API e me diga quando eu devo digitar cada chave secreta. Não me peça para colar chaves no chat. No fim, faça um pedido de teste no sandbox e me mostre que o webhook chegou.
