# Spectra Workspace — v2 (agência agente)

Plataforma interna da Spectra, redesenhada em torno de uma ideia: **os agentes de IA fazem o trabalho; a equipe decide, ensina e mede.**

## O que tem

- **Operação**: Quartel-general (missões do dia, KPIs, energia dos clientes), Fila de aprovação, CRM & oportunidades, Clientes (onboarding, cérebro da marca, briefing, visual, datas, central criativa, conteúdo em 5 fases, entregas, redes, mensagens), Conteúdo diário, Tarefas & rotina (recorrentes por competência, caixa de entrada, lembretes .ics), Arquivos (captações + material finalizado).
- **Agentes**: Central de agentes (autonomia por ação, limite de gasto, placar), Automações (playbooks), Execuções e custos, Editor de vídeos (pedidos e diretrizes), Designer (em breve).
- **Negócio**: Margem por cliente (mensalidade × custo de IA × horas), Sistema de jogo, Equipe.
- **Portal do cliente** em `/p/<token>`: aprova, pede ajuste e comenta.

### Autonomia dos agentes
Cada ação de cada agente tem um nível: **Faz sozinho** · **Faz e avisa** (cai na caixa de entrada) · **Pede aprovação** (cai na fila) · **Só sugere**. O que vai para o cliente passa antes pelo **Revisor de compliance**. Ajustes explicados na fila viram regras no **cérebro da marca**, que todos os agentes leem.

### Gamificação
XP por supervisionar (aprovar, aprovar rápido, pegar erro, zerar a fila), ensinar (regras no cérebro, playbooks) e por resultado (aprovado pelo cliente de primeira, metas, oportunidades ganhas). Níveis: Faísca → Prisma → Feixe → Espectro → Supernova.

## Stack

- React 18 + TypeScript + Vite, react-router, lucide-react
- Supabase (`lqlnsbnafbccyesdaqhj`, São Paulo): Auth, Postgres com RLS, Realtime, Storage (`midias`), Edge Functions
- Cloudflare Workers (arquivos estáticos): `npm run build` → `dist`, publicado com `npx wrangler deploy` (veja `wrangler.jsonc`, `public/_redirects` e `public/_headers`).
- A versão anterior (HTML único) continua em `/legacy` (`public/legacy`).

## Rodar localmente

```bash
npm install
npm run dev        # http://localhost:5173
npm run typecheck
npm run build
```

Variáveis opcionais (`.env.local`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY` (sem elas, usa o projeto da Spectra).

## Agentes (Edge Function `agente`)

`supabase/functions/agente` monta o contexto (cliente, cérebro da marca, briefing), chama o modelo, passa pelo revisor quando a ação vai para o cliente, registra custo em `agente_execucoes` e aplica a autonomia configurada.

Segredos da função (Supabase → Edge Functions → Secrets):

| Segredo | Para quê |
|---|---|
| `ANTHROPIC_API_KEY` ou `OPENAI_API_KEY` | **obrigatório** para os agentes trabalharem |
| `IA_MODELO` | opcional, modelo a usar |
| `IA_PRECO_ENTRADA` / `IA_PRECO_SAIDA` | opcional, US$ por milhão de tokens (padrão 3 / 15, estimativa) |

## Acesso

O primeiro cadastro vira administrador; os seguintes ficam pendentes até serem aprovados em **Equipe**.

## Ainda não ligado (honesto)

- Conexão oficial com Meta (Instagram/Facebook) para publicar e ler métricas — botões aparecem desativados.
- Gatilhos por agenda/portal das automações precisam de um agendador no servidor; hoje rodam por evento no app ou em "Executar agora".
- Permissões por área são salvas, mas ainda não restringem o acesso.
- Fila do editor de vídeo ainda não está ligada ao app do Mac.
- 4 recompensas do jogo marcadas "em breve" ainda não contam sozinhas.
- Dados do app antigo (workers.dev) não foram migrados.
