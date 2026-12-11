# WhatsApp (API oficial)

| | |
|---|---|
| Número | +55 21 97444-7046, nome de exibição "Diogo Faria" |
| Business | Diogo Faria (797752889759326), empresa legal: Adapt Service |
| App da Meta | Site Diogo Wpp (2032890797384156), publicado |
| Conta do WhatsApp | 1164347353140648 |
| Phone Number ID | 1432223109980617 |
| Atendimento | Chatwoot, caixa "WhatsApp Cloud" em https://chat.eusoudiogofaria.xyz |
| Webhook do app | `https://chat.eusoudiogofaria.xyz/webhooks/whatsapp/+5521974447046` (mensagens, status, modelos, conta, nome) |

O token permanente (usuário do sistema) fica no Chatwoot, na credencial "WhatsApp · token da Meta" do n8n e em `WHATSAPP_TOKEN` no `/opt/stack/.env`. A chave secreta do app fica só no Chatwoot. Nenhum dos dois vai para o repositório.

## Perfil

Configurado pela API em 29/11/2026: foto (`foto-perfil.jpg`: o recorte do Diogo com a luz refeita no Higgsfield, sobre o preto da marca com um brilho bronze atrás), recado, descrição, e-mail contato@, site e "Rio de Janeiro, RJ". Para mudar, use o WhatsApp Manager ou peça para refazer pela API.

**Selo de verificado:** não se ativa pela API. Primeiro vem a verificação da empresa no [Centro de segurança](https://business.facebook.com/latest/settings/security_center/?business_id=797752889759326), com os documentos da Adapt Service. Depois disso, o selo azul vem com a assinatura Meta Verified para empresas, contratada no WhatsApp Manager.

## Envio automático (n8n)

`mensagens.js` liga cada evento da loja a um modelo (`montarWhatsApp`). O `infra/n8n/gerar-fluxo.mjs` embute esse arquivo no fluxo "Loja · E-mails". Cada evento sai por e-mail e, se o pedido tiver celular, também por WhatsApp. O lembrete de pagamento também sai pelos dois.

| Evento | Modelo |
|---|---|
| pedido.criado | pedido_recebido |
| pagamento.lembrete | pagamento_lembrete |
| pedido.pago | pagamento_confirmado |
| pedido.enviado | pedido_enviado |
| pedido.entregue | pedido_entregue |
| pagamento.vencido | pagamento_vencido |

## Modelos de mensagem

`modelos.json` tem o texto, as variáveis e o evento da loja de cada modelo. Criados em 29/11/2026 e enviados para revisão da Meta. Para acompanhar ou editar: [WhatsApp Manager → Modelos](https://business.facebook.com/wa/manage/message-templates/?waba_id=1164347353140648&business_id=797752889759326).

- `pedido_reservado` foi aprovado como marketing, por causa da urgência ("fica separado até") e do convite a pagar. Modelo aprovado não volta para utilidade, então em 11/12/2026 ele foi trocado pelo `pedido_recebido`, com texto neutro. O antigo continua na Meta, mas não é mais enviado.
- Os de serviço (`UTILITY`) não podem ter apelo de venda. Se tiverem, a Meta muda a categoria para marketing, que é mais caro.
- Responder em até 24 h depois da última mensagem do cliente é livre e gratuito. Mensagem que a empresa manda primeiro precisa de modelo aprovado.
- Campanha (`novidade_livro`) só para quem autorizou receber novidades. Quem responder SAIR sai da lista.
- Nota fiscal: falta o modelo. Ele entra quando o emissor de NF-e for escolhido.
