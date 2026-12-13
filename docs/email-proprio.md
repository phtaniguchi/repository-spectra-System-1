# E-mail próprio da Spectra (Resend + Supabase)

Hoje os e-mails da plataforma (confirmação de cadastro e "Esqueci minha senha") saem pelo envio padrão do Supabase:
remetente genérico, poucos envios por hora e, no plano gratuito, entrega só para quem é da equipe do projeto no
Supabase. Com o e-mail próprio, eles saem de um endereço da Spectra, com a marca e em português.

**Falta um domínio.** Sem domínio verificado, o Resend só entrega para o dono da conta. Quando a Spectra tiver um
domínio (ex.: registrar um `.com.br` no Registro.br), siga os passos abaixo. O mesmo domínio serve para o site
da plataforma na virada oficial.

## Passo a passo (feito pelo Pedro)

1. **Domínio** — registrar o domínio (Registro.br ou Cloudflare). Se possível, usar a Cloudflare para o DNS:
   ela já hospeda a plataforma.
2. **Conta no Resend** — criar em resend.com (gratuito até 3.000 e-mails por mês, 100 por dia).
3. **Verificar o domínio** — no Resend: Domains → Add domain → usar um subdomínio de envio, por exemplo
   `envio.seudominio.com.br`. O Resend mostra 3 registros de DNS (MX, TXT/SPF e TXT/DKIM): copiar cada um no
   painel de DNS e esperar o "Verified".
4. **Chave** — no Resend: API Keys → Create (permissão "Sending access", só para esse domínio). Copiar a chave.
   **Ela é uma senha:** não mandar no chat, não colocar no repositório.
5. **Ligar no Supabase** — painel do projeto → Authentication → Emails → SMTP Settings → Enable custom SMTP:
   - Sender email: `nao-responda@envio.seudominio.com.br`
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
