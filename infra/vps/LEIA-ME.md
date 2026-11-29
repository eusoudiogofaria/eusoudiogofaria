# VPS — atendimento e automações

Hostinger KVM 8 (8 vCPU, 32 GB, 400 GB), Ubuntu 24.04 + Easypanel, IP `179.197.239.1`.

| Endereço | O quê |
|---|---|
| https://chat.eusoudiogofaria.xyz | Chatwoot v4.20.2 (WhatsApp, atendimento, campanhas) |
| https://n8n.eusoudiogofaria.xyz | n8n 2.49.8 em modo fila |
| https://painel.eusoudiogofaria.xyz | Easypanel (também em `http://179.197.239.1:3000`) |

## Como está montado

Tudo roda em `/opt/stack` no servidor, com Docker Compose (`docker-compose.yml` desta pasta). O roteamento e o SSL (Let's Encrypt, renovação automática) ficam com o Traefik do Easypanel, pela rede `easypanel`. Os serviços **não aparecem como projetos no Easypanel**, mas o painel continua funcionando para outras coisas.

- **postgres**: Postgres 16 com pgvector. Bancos `chatwoot` e `n8n`.
- **redis**: Redis 7 com senha. Base 0 é do Chatwoot, base 1 é a fila do n8n.
- **chatwoot** + **chatwoot-sidekiq**: o app e os jobs em segundo plano (envio de mensagens, campanhas).
- **n8n**: editor e agendador.
- **n8n-webhook**: recebe `https://n8n.eusoudiogofaria.xyz/webhook/...` e põe na fila.
- **n8n-worker** ×2: executam os fluxos, 10 por vez cada. Para mais capacidade, mude `replicas`.
- **Backup**: todo dia às 03:30 vai um `pg_dumpall` para `/opt/backups`, guardado por 14 dias. A Hostinger faz também o backup semanal da VPS inteira.

Os segredos (senhas do banco, chave de criptografia do n8n, chave do Rails) foram gerados no próprio servidor e estão só em `/opt/stack/.env`, com permissão 600. **Guarde uma cópia da `N8N_ENCRYPTION_KEY`**: sem ela as credenciais salvas no n8n não abrem.

## O que falta vocês fazerem

1. **Criar as contas de administrador, já.** As três telas estão abertas para o primeiro que chegar:
   - **Chatwoot**: abra `chat.` e crie a conta do super admin. O cadastro público fica desligado depois.
   - **n8n**: abra `n8n.` e crie o usuário dono.
   - **Easypanel**: abra `painel.` e crie o admin.
2. **Resend** (e-mails), **feito em 28/11/2026**: domínio verificado em São Paulo (sa-east-1), registros DNS criados e chave no servidor.
   - Crie a conta e adicione o domínio `eusoudiogofaria.com.br`.
   - Os registros DNS que o Resend mostrar (DKIM e o subdomínio `send`) vão na zona da Hostinger. Eu posso criá-los se me passarem os valores.
   - Cole a chave da API em `RESEND_API_KEY` no `/opt/stack/.env` e rode `docker compose up -d`.
   - Chatwoot e n8n passam a enviar como `contato@eusoudiogofaria.com.br`. No plano gratuito são 3.000 e-mails por mês e 100 por dia.
3. **WhatsApp (API oficial)**:
   - No Meta for Developers, crie o app e o WhatsApp Business Account, depois o número e um token permanente de usuário do sistema.
   - No Chatwoot, vá em *Caixas de entrada → WhatsApp → WhatsApp Cloud* e informe o Phone Number ID, o WABA ID e o token.
   - Copie a URL de webhook e o token de verificação que o Chatwoot mostrar para o painel da Meta.
   - Mensagens que o cliente não iniciou (confirmação de compra, campanhas) precisam de **modelos aprovados** pela Meta.
4. **Notas fiscais**: o livro é produto, então a nota é uma NF-e. O Asaas emite só NFS-e (serviço). Escolham um emissor de NF-e com API (Bling, Tiny, Focus NFe, eNotas…). O n8n busca o PDF/XML e envia por e-mail (Resend) e por WhatsApp.

## Fluxos no n8n

Os e-mails da loja já estão prontos e ativos: veja `infra/n8n/LEIA-ME.md`.

Ainda planejados:

- **Pagamento confirmado no Asaas** → mensagem de confirmação no WhatsApp (modelo) e e-mail → contato criado no Chatwoot.
- **Etiqueta comprada no Melhor Envio** → código de rastreio para o cliente.
- **Nota emitida** → e-mail com o PDF e o XML.
- **Campanhas**: pelo próprio Chatwoot (*Campanhas*) ou pelo n8n com lista e modelo aprovado.

## Comandos úteis (no servidor)

Para entrar no servidor (o Mac deste projeto tem a chave `~/.ssh/diogo_vps`):

```bash
ssh diogo-vps
```

Para ver o estado dos serviços:

```bash
cd /opt/stack && docker compose ps
```

Para ver os logs de um serviço:

```bash
cd /opt/stack && docker compose logs -f --tail 100 chatwoot
```

Para atualizar, troque a versão da imagem no `docker-compose.yml` e rode:

```bash
cd /opt/stack && docker compose pull && docker compose up -d
```

A chave SSH `claude-diogo-vps` está no root. Para removê-la, vá no hPanel → VPS → Chaves SSH.
