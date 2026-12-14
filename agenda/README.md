# Agenda

Agenda pessoal com a identidade r.arteiro: tarefas, calendário e anotações. Os dados ficam no Supabase, sincronizados entre todos os aparelhos. A página fica hospedada no GitHub Pages.

## Arquivos

| Arquivo | O que é |
| --- | --- |
| `index.html`, `style.css`, `app.js` | A página |
| `logic.js` | Datas, semanas, grupos e filtros (sem tela) |
| `db.js`, `db-demo.js` | Acesso ao Supabase / dados de exemplo do modo demonstração |
| `img/` | Logo r.arteiro |
| `tests/` | Testes automáticos |
| `config.js` | Onde vão a URL e a chave do Supabase |
| `supabase.sql` | Cria as tabelas e as regras de segurança |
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

## Anotações (passo único, dez/2026)
A aba Anotações precisa de uma tabela nova. Uma vez só:
1. Abra `supabase.sql` e copie o arquivo inteiro (pode rodar de novo: o que já existe não é afetado).
2. No Supabase: **SQL Editor → New query**, cole e clique em **Run**.
3. Recarregue a agenda. Enquanto isso não for feito, a aba mostra um aviso e o resto funciona normal.

## Clientes (passo único, dez/2026)
O menu ☰ → **Clientes** precisa de uma tabela nova (e de uma coluna nova nas tarefas). Uma vez só:
1. Abra `supabase.sql` e copie o arquivo inteiro (pode rodar de novo: o que já existe não é afetado).
2. No Supabase: **SQL Editor → New query**, cole e clique em **Run**.
3. Recarregue a agenda. Enquanto isso não for feito, a página Clientes mostra um aviso e o resto funciona normal.

## Como funciona
- **Início**: a semana (com as tarefas de cada dia), o mês pequeno ao lado e a lista: atrasadas, hoje, resto da semana, próximos dias e sem prazo. Clique num dia para ver só ele; clique de novo para voltar.
- **Campo do topo (tarefa ou anotação)**: no Início, escolha na chave **Tarefa** ou **Anotação**, escreva e aperte Enter. Tarefa vai para o dia selecionado (ou hoje) com o projeto das bolinhas; anotação vai para a aba Anotações (Shift+Enter pula linha). A bolinha tracejada deixa sem projeto. A chave abre sempre em Anotação. Tecla **N** leva direto para o campo; no celular, use o botão vermelho **+**.
- **Bolinha ○** conclui a tarefa; ela vai para **Concluídas** (no menu ☰, onde dá para desfazer).
- **Tarefas**: campo "Nova tarefa" no topo (com data e projeto; Enter ou Adicionar) e tabela para editar tudo na própria linha. O **⋯** abre todos os campos (Repetir, Observações, Excluir). No celular, toque na tarefa.
- **Anotações**: na aba, adicione pelo campo "Nova anotação" (Enter salva, Shift+Enter pula linha), edite o texto, escolha o projeto, transforme em tarefa ou exclua.
- **Clientes** (menu ☰): cadastre, renomeie (as tarefas acompanham o nome novo) ou exclua (as tarefas ficam no MFL, sem cliente). O botão com o número de tarefas abre a aba Tarefas filtrada pelo cliente. Ao escolher a bolinha MFL numa tarefa nova, aparece a escolha do cliente; no editor (⋯) aparece o campo Cliente, e na tabela o projeto vira "MFL · Suri". No calendário a tarefa aparece como MFL (verde), e o filtro MFL mostra todas elas.
- **Tema claro ou escuro**: no menu ☰. A agenda lembra a escolha em cada aparelho.
- Tudo é salvo na hora. Quando você volta para a aba, ela busca o que mudou nos outros aparelhos.
- Endereço com `#tarefas`, `#anotacoes`, `#clientes` ou `#concluidas` abre direto naquela aba.

## Para conferir mudanças (desenvolvimento)
- **Versão dos arquivos:** o GitHub Pages guarda cada arquivo por 10 minutos no navegador. Para a página e o código chegarem juntos, `index.html`, `app.js`, `db.js` e `db-demo.js` pedem os arquivos com `?v=AAAAMMDD` + letra. A cada publicação, troque esse texto em todos eles (o mesmo valor).
- `index.html?demo` abre com dados de exemplo, sem login e sem tocar no Supabase (`?demo&semanotas` e `?demo&semclientes` simulam as tabelas de anotações e de clientes ainda não criadas).
- Testes da lógica: `node --test agenda/tests/` (na pasta Projetos).
- Testes de clique: sirva a pasta `agenda` num servidor local e abra `/tests/ui.html`; deve terminar em "TUDO OK".

## Segurança
A chave `anon` pode ficar pública no repositório. Quem protege os dados são as regras do `supabase.sql`: cada usuário só lê e altera as próprias tarefas. Com o cadastro desligado (passo 1.4), só você entra.
