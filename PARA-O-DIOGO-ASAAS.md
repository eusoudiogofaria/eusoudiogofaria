# Diogo: ligar o pagamento do Asaas no site

Situação em 19/12/2026. O pagamento pelo Asaas já está programado: a página de compra cria a cobrança e leva o comprador à fatura do Asaas, onde ele paga com Pix, cartão ou boleto. Quando o Asaas avisa que o pagamento entrou, a etiqueta vai para o Melhor Envio e o cliente recebe os e-mails.

**Ainda não funciona no site**, porque a API (o "servidor de pagamento") não foi publicada e as chaves não foram cadastradas. Hoje, quem clica em comprar recebe um erro.

A conta do Asaas é sua, então esta parte precisa da sua autorização. As chaves ficam só com você: não mande por WhatsApp, e-mail nem chat.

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
