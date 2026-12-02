# Agenda

Lista de tarefas com Agenda, Calendário e Concluídas. Os dados ficam no Supabase, sincronizados entre todos os aparelhos. A página fica hospedada no GitHub Pages.

## Arquivos

| Arquivo | O que é |
| --- | --- |
| `index.html`, `style.css`, `app.js` | A página |
| `config.js` | Onde vão a URL e a chave do Supabase |
| `supabase.sql` | Cria a tabela e as regras de segurança |
| `manifest.json`, `icons/` | Nome e ícone quando a agenda é adicionada à tela inicial do celular |

## Configuração (uma vez)

### 1. Supabase
1. Crie uma conta e um projeto em https://supabase.com (plano grátis).
2. **SQL Editor → New query**: cole o conteúdo de `supabase.sql` e clique em **Run**.
3. **Authentication → Users → Add user → Create new user**: em e-mail, coloque `arteiro@agenda.local` (o usuário + o final definido em `config.js`) e a sua senha. Marque "Auto Confirm User". Na tela de login, você digita só `arteiro` e a senha.
4. **Authentication → Sign In / Providers**: desligue **"Allow new users to sign up"**, para ninguém mais criar conta.
5. **Project Settings → API**: copie a **Project URL** e a chave **anon public** e cole em `config.js`.

### 2. GitHub
1. O código está no repositório `projetos`, na pasta `agenda/`.
2. No repositório, vá em **Settings → Pages → Source: Deploy from a branch → `main` / root → Save**.
3. Em 1 ou 2 minutos, a agenda fica disponível em `https://arteirorodrigo.github.io/projetos/agenda/`.

### 3. Primeiro uso
1. Abra o link e entre com o usuário e a senha do passo 1.3.
2. Na aba **Tarefas**, clique em **"Importar tarefas da planilha"** para trazer as tarefas atuais. O botão só aparece com a lista vazia.
3. No celular, use "Adicionar à tela inicial" para abrir a agenda como um app.

## Como funciona
- **Tarefas**: você adiciona e edita aqui. Marcar a caixa envia a tarefa para **Concluídas**.
- **Calendário**: mostra as tarefas "Agendada" e "A fazer" no dia do prazo. Com Repetir = Semanal, mostra toda semana.
- **Agenda**: tarefas atrasadas, hoje, amanhã e os próximos 7 dias.
- Tudo é salvo na hora. Quando você volta para a aba, ela busca o que mudou nos outros aparelhos.

## Segurança
A chave `anon` pode ficar pública no repositório. Quem protege os dados são as regras do `supabase.sql`: cada usuário só lê e altera as próprias tarefas. Com o cadastro desligado (passo 1.4), só você entra.
