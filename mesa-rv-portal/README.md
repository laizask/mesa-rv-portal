# Mesa RV • Planilha Operacional (Vercel + n8n Coletores)

## Arquitetura
- **Vercel (Next.js App Router):** todo o visual, dock estilo Apple, 3 abas nativas (*Envios & Ordens*, *Vencimentos Futuros*, *Vencimento de Opções*), filtros persistentes e gravação direta de anotações no Postgres.
- **n8n (3 coletores enxutos em `n8n-workflows/`):** usam as credenciais OAuth já existentes (Outlook `LIBRA OPERACIONAL`, Dropbox `Dropbox account 2`, API BTG) apenas para gravar dados no Postgres e responder `{ ok: true }`.

## Passo 1 — Importar os 3 coletores no n8n
Importe, salve e deixe **Ativos (Active)** no n8n:
1. `n8n-workflows/1-sync-envios-outlook.json` -> Webhook `/webhook/sync-envios-mesa` (roda também a cada 3 min).
2. `n8n-workflows/2-sync-futuros-btg.json` -> Webhook `/webhook/sync-futuros-mesa`.
3. `n8n-workflows/3-sync-opcoes-dropbox.json` -> Webhook `/webhook/sync-opcoes-mesa` (roda também a cada 15 min).

## Passo 2 — Subir na Vercel
Suba esta pasta (`mesa-rv-portal`) para um repositório Git (GitHub/GitLab) e importe na Vercel, configurando as **Environment Variables** (veja `.env.example`):
- `DATABASE_URL`
- `DATABASE_SSL` (`false` ou `true`, conforme seu Postgres)
- `N8N_SYNC_ENVIOS_URL` = `https://libradatalab.com/webhook/sync-envios-mesa`
- `N8N_SYNC_FUTUROS_URL` = `https://libradatalab.com/webhook/sync-futuros-mesa`
- `N8N_SYNC_OPCOES_URL` = `https://libradatalab.com/webhook/sync-opcoes-mesa`
