# E-mail próprio da Spectra (Resend + Supabase)

Hoje os e-mails da plataforma (confirmação de cadastro e "Esqueci minha senha") saem pelo envio padrão do Supabase:
remetente genérico, poucos envios por hora e, no plano gratuito, entrega só para quem é da equipe do projeto no
Supabase. Com o e-mail próprio, eles saem de um endereço da Spectra, com a marca e em português.

**Domínio:** `aceleradoraspectra.com.br` (comprado em 13/12/2026 no Registro.br). O mesmo domínio serve para o
site da plataforma na virada oficial.

## Passo a passo (feito pelo Pedro)

1. **DNS na Cloudflare** — a plataforma roda na Cloudflare, e para ela usar o domínio o DNS precisa estar lá.
   Cloudflare → Add a domain → `aceleradoraspectra.com.br` → plano Free. Ela mostra 2 servidores de nome
   (`…ns.cloudflare.com`). No Registro.br: domínio → DNS → "Alterar servidores DNS" → colar os dois. A troca leva
   de minutos a algumas horas; a Cloudflare avisa por e-mail quando o domínio estiver ativo.
2. **Conta no Resend** — criar em resend.com (gratuito até 3.000 e-mails por mês, 100 por dia).
3. **Verificar o domínio** — no Resend: Domains → Add domain → `aceleradoraspectra.com.br`, região São Paulo
   (sa-east-1) se aparecer. O Resend mostra os registros de DNS (DKIM, e MX e SPF no subdomínio `send`).
   Com o DNS já na Cloudflare, o Resend oferece o botão de configurar sozinho na Cloudflare; senão, copiar cada
   registro em Cloudflare → DNS → Records (nos registros, deixar a nuvem laranja **desligada**, "DNS only").
   Esperar o "Verified". Não mexe em nenhuma caixa de e-mail futura do domínio.
4. **Chave** — no Resend: API Keys → Create (permissão "Sending access", só para esse domínio). Copiar a chave.
   **Ela é uma senha:** não mandar no chat, não colocar no repositório.
5. **Ligar no Supabase** — painel do projeto → Authentication → Emails → SMTP Settings → Enable custom SMTP:
   - Sender email: `nao-responda@aceleradoraspectra.com.br`
   - Sender name: `Spectra Workspace`
   - Host: `smtp.resend.com` · Port: `465` · Username: `resend` · Password: a chave do passo 4
6. **Limite** — Authentication → Rate Limits → "Rate limit for sending emails": subir para 30 por hora.
7. **Modelos** — Authentication → Emails → Templates: para cada tipo, colar o assunto e o HTML do arquivo
   correspondente em `supabase/templates/` (o assunto está no comentário do topo de cada arquivo):

   | Tipo no Supabase | Arquivo |
   |---|---|
   | Confirm signup | `confirmacao.html` |
   | Reset password | `recuperacao.html` |
   | Invite user | `convite.html` |
   | Change email address | `troca-email.html` |
   | Magic link | `link-magico.html` |

8. **Testar** — na tela de login, "Esqueci minha senha" com o seu e-mail. Conferir remetente, visual e se o link
   abre a tela "Crie sua senha nova". Não criar contas de teste.

Depois de ligado, avisar o Claude para conferir e atualizar o HANDOFF.

## Receber e-mail: contato@aceleradoraspectra.com.br
Ligado em 13/12/2026 pelo **Email Routing da Cloudflare** (gratuito): o que chega em `contato@` é encaminhado para o
e-mail pessoal do Pedro (destino verificado na Cloudflare; o endereço não fica neste repositório público).
- DNS: 3 registros MX `route1/2/3.mx.cloudflare.net`, TXT `cf2024-1._domainkey` (DKIM da Cloudflare) e o SPF da raiz
  trocado de `v=spf1 -all` para `v=spf1 include:_spf.mx.cloudflare.net ~all`.
- O envio pelo Resend não depende desse SPF (usa o DKIM `resend._domainkey` e o subdomínio `send`).
- Qualquer outro endereço do domínio é descartado (regra "Catch-all → Drop").
- `contato@` é o e-mail citado nas páginas de privacidade, termos e exclusão de dados (exigidas pela Meta).
