# E-mails da loja (n8n + Resend)

A API da loja não envia e-mail. Cada etapa do pedido vira um **evento** que a API manda para o n8n (`POST https://n8n.eusoudiogofaria.xyz/webhook/loja`, com o cabeçalho `X-Loja-Token`). O n8n monta o e-mail com a identidade do livro e envia pelo Resend, como `Além do Lucro <alemdolucro@eusoudiogofaria.com.br>`, um endereço que só envia. O suporte é o contato@, que aparece em todos os e-mails e recebe as respostas de quem clicar em "responder".

## Os e-mails

| Evento | Quando | Assunto |
|---|---|---|
| `pedido.criado` | checkout feito | Seu exemplar está reservado, {nome} (com o botão de pagar) |
| `pagamento.lembrete` | 20 h depois, **só se ainda não pagou** | {nome}, seu livro ainda está separado |
| `pedido.pago` | Asaas confirmou | Pagamento confirmado · pedido #… |
| `equipe.novo_pedido` | junto com o pago | [Loja] Novo pedido pago … (vai para o contato@) |
| `pedido.enviado` | Melhor Envio: postado | Seu livro saiu para entrega · rastreio … |
| `pedido.entregue` | Melhor Envio: entregue | Chegou. Agora é a sua vez. |
| `leitura.acompanhamento` | 10 dias depois da entrega | {nome}, como está a leitura? |
| `pagamento.vencido` | a fatura venceu | O link do seu pedido venceu |
| `pedido.reembolsado` | reembolso no Asaas | Reembolso feito · pedido #… |
| `nota.emitida` | quando o emissor de NF-e estiver ligado | Nota fiscal do pedido #… (PDF e XML anexados) |
| `lead.balanco` | alguém deixa o e-mail no balanço da abertura | O seu balanço, como prometido |

Para ver as prévias, abra `emails/previas/index.html` no navegador.

Os mesmos eventos também saem por WhatsApp quando o pedido tem celular e existe modelo aprovado. Veja `infra/whatsapp/LEIA-ME.md`.

Se um fluxo falhar (Resend fora do ar, API sem resposta), o fluxo **Loja · Erros** manda um alerta para o contato@ com o link da execução.

## Arquivos

```
emails/modelos.js   os modelos (texto, layout, cores). É aqui que se edita.
../whatsapp/mensagens.js  evento → modelo de WhatsApp
emails/previa.mjs   gera emails/previas/*.html com dados de exemplo
gerar-fluxo.mjs     gera fluxos/*.json (os fluxos do n8n) a partir dos modelos
fluxos/             Loja · E-mails e Loja · Erros, prontos para importar
```

## Mudar um texto ou o layout

1. Edite `emails/modelos.js`.
2. Confira as prévias:

```bash
node infra/n8n/emails/previa.mjs
```

3. Gere os fluxos e importe no servidor:

```bash
node infra/n8n/gerar-fluxo.mjs
```

```bash
scp infra/n8n/fluxos/*.json diogo-vps:/opt/stack/n8n-import/ && ssh diogo-vps 'cd /opt/stack && docker compose cp n8n-import n8n:/tmp/ && docker compose exec -T -u root n8n chown -R node /tmp/n8n-import && docker compose exec -T n8n n8n import:workflow --separate --input=/tmp/n8n-import'
```

4. No n8n, abra o fluxo e clique em **Publish**.

Não edite os modelos direto no n8n: a próxima importação sobrescreve.

## Credenciais no n8n

- **Loja · token da API**: o cabeçalho `X-Loja-Token`. O valor é o `LOJA_N8N_TOKEN` do `/opt/stack/.env`. A API usa o mesmo valor no secret `N8N_TOKEN`.
- **Resend**: `Authorization: Bearer <chave do Resend>`.

## Antes de vender (depende do deploy da API)

- Na Cloudflare, cadastre os secrets do Worker:
  - `N8N_TOKEN`: copie com `ssh diogo-vps "grep LOJA_N8N_TOKEN /opt/stack/.env"`;
  - `MELHORENVIO_WEBHOOK_SECRET`.
- **Asaas → Integrações → Webhooks**: marque os eventos de cobrança. Os que viram e-mail são confirmado, recebido, vencido e estornado.
- **Melhor Envio → Área Dev → seu app → Webhooks**: use a URL `https://www.eusoudiogofaria.com.br/api/webhook/melhorenvio`.
- O site está na Vercel e chama `/api`. Quando o Worker tiver um endereço, adicione uma regra de rewrite `/api/:path*` no `vercel.json` apontando para ele. O lembrete do n8n também consulta `https://www.eusoudiogofaria.com.br/api/interno/pedido/:id`.
- **Nota fiscal**: quando escolherem o emissor de NF-e, o evento `nota.emitida` já está pronto. Ele recebe `dados.nota = { numero, chave, pdf_url, xml_url }`, e o Resend baixa os arquivos e anexa.
