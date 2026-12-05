# Agenda — identidade r.arteiro, novo layout e anotações — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refazer o visual da agenda com a marca r.arteiro, juntar agenda e calendário na tela Início, criar tarefa rápida, tabela enxuta e anotações.

**Architecture:** Site estático (ES modules, sem build). A lógica pura (datas, agrupamentos, filtros) sai de `app.js` para `logic.js`, testada com `node --test`. O acesso a dados fica em `db.js` (Supabase) com um gêmeo `db-demo.js` (memória) ativado por `?demo`, para conferir telas com print do Chrome sem login. `app.js` só desenha e trata eventos.

**Tech Stack:** HTML/CSS/JS puro, Supabase JS v2 pelo CDN, Google Fonts (Sora, Inter), Node 26 só para testes, Chrome headless para prints.

**Spec:** `docs/superpowers/specs/2026-12-05-agenda-visual-design.md`

## Global Constraints

- Sem etapa de build; tudo servido como está pelo GitHub Pages em `/projetos/agenda/`.
- Tabela `tarefas` e seus valores não mudam: status `A fazer|Agendada|Fazendo|Feito`, prioridade `Alta|Média|Baixa`, repetir `Não|Semanal`, projetos `RioHosting|MFL|Pessoal`.
- Cores: fundo #0A0A0A, superfícies #121212/#1A1A1A, linha #242424, cinza #8A8A8A, vermelho #E10600 (só hoje, atrasadas, Alta, botão principal). Projetos: RioHosting #4C8DFF, MFL #2FBF71, Pessoal #8A8A8A.
- Fontes: Sora 600/700 títulos, Inter 400–600 texto.
- Abas: Início · Tarefas · Anotações · Concluídas. Quebra celular/computador: 760px.
- Textos da interface em português do Brasil.
- Nada de rolagem lateral no celular.

## Review Focus

1. Tarefa sem título ou sem prazo (linhas criadas e não preenchidas): não pode quebrar Início nem calendário; aparece em "Sem prazo" só se tiver título.
2. Tabela `anotacoes` ainda não criada (erro PGRST205/42P01): aba mostra aviso, resto funciona.
3. Semana que cruza mês/ano (ex.: 27/12/2026–02/01/2027): faixa e mês mostram dias certos.
4. Texto com `<`, `&`, aspas em tarefa/anotação: sempre escapado.
5. Recarregar ao voltar para a aba durante edição não pode apagar o que está sendo digitado (comportamento atual mantido, incluindo campos de anotação e criação rápida).

---

### Task 1: Lógica pura em `logic.js` com testes

**Files:**
- Create: `agenda/logic.js`, `agenda/tests/logic.test.js`

**Interfaces:**
- Produces (todas exportadas de `logic.js`):
  - `PROJETOS: {RioHosting:"#4C8DFF", MFL:"#2FBF71", Pessoal:"#8A8A8A"}`, `STATUS`, `PRIORIDADES`, `REPETIR` (arrays de valores), `DIAS = ["Dom",…,"Sáb"]`
  - `parse(s: string|null): Date|null`, `iso(d: Date): string`, `fmt(s): "dd/mm"`, `esc(s): string`
  - `doDia(tarefas, d: Date): Tarefa[]` — mesma regra atual (ignora concluídas, sem título, sem prazo, status Feito; semanal a partir do prazo no mesmo dia da semana)
  - `atrasada(t, hoje: Date): boolean` — prazo < hoje, não semanal, não Feito, não concluída
  - `semana(ref: Date): Date[]` — 7 datas Dom→Sáb contendo ref
  - `mes(ref: Date): Date[]` — 42 datas começando no domingo antes do dia 1
  - `grupos(tarefas, hoje: Date, diaSel: Date|null): {chave, titulo, tarefas, tipo: "late"|"today"|"day"|"next"|"none"}[]` — sem diaSel: Atrasadas, Hoje (sempre, mesmo vazio), cada dia restante da semana de hoje com tarefa ("Segunda · 07/12"), "Próximos dias" (8–14 dias à frente, sem repetir semanais já mostrados), "Sem prazo" (com título). Com diaSel: um único grupo do dia (`tipo:"day"`, título "Quarta · 09/12").
  - `filtrar(lista, {projeto?: string, busca?: string})` — busca sem diferenciar maiúsculas/acentos, em `tarefa`/`texto`/`obs`.

- [ ] **Step 1: Escrever testes** (`node:test` + `node:assert`), hoje fixo = sáb 2026-12-05:
  - `doDia` semanal com prazo 2026-11-02 aparece em 2026-12-07 e não em 2026-11-01; tarefa concluída nunca aparece.
  - `atrasada` verdadeiro para prazo 2026-11-25 não semanal; falso para semanal e para `status:"Feito"`.
  - `semana(new Date(2026,11,30))` vai de 27/12/2026 a 02/01/2027.
  - `mes(new Date(2026,11,1))[0]` = 29/11/2026, length 42.
  - `grupos` sem diaSel: primeiro grupo `late` com 2 itens; existe grupo `today`; tarefa sem título fora de tudo; tarefa sem prazo com título em `none`.
  - `grupos` com diaSel 2026-12-09: exatamente 1 grupo.
  - `filtrar` com busca "brinquelandia" acha "Brinquelândia"; `esc('<a&"')` = `&lt;a&amp;&quot;`.
- [ ] **Step 2:** `node --test agenda/tests/` → FAIL (módulo não existe).
- [ ] **Step 3:** Implementar `logic.js` (sem DOM, sem Supabase).
- [ ] **Step 4:** `node --test agenda/tests/` → todos PASS.
- [ ] **Step 5:** Commit `Agenda: lógica de datas e grupos em logic.js, com testes`.

### Task 2: Camada de dados `db.js` + modo demo

**Files:**
- Create: `agenda/db.js`, `agenda/db-demo.js`

**Interfaces:**
- Produces (mesmas exportações nos dois arquivos, todas `async`, lançam `Error` com `.code` do Supabase em falha):
  - `entrar(usuario, senha)`, `sair()`, `aoMudarSessao(cb: (logado: boolean) => void)`
  - `listar(tabela: "tarefas"|"anotacoes")`, `inserir(tabela, obj|obj[]) → linha(s)`, `atualizar(tabela, id, mudancas)`, `apagar(tabela, id)`
- `db.js` usa `config.js` (inclui completar `@agenda.local`), ordena tarefas por `created_at`, anotações por `created_at desc`.
- `db-demo.js`: já logado, dados de exemplo em memória (as tarefas dos modelos aprovados + 2 anotações), datas relativas a hoje.
- Seleção em `app.js`: `const db = await import(new URLSearchParams(location.search).has("demo") ? "./db-demo.js" : "./db.js")`.

- [ ] **Step 1:** Implementar os dois arquivos.
- [ ] **Step 2:** Teste rápido em node de `db-demo.js`: `inserir` → `listar` contém a linha; `apagar` remove. `node --test agenda/tests/` PASS.
- [ ] **Step 3:** Commit `Agenda: camada de dados e modo demo`.

### Task 3: Base da marca — HTML, CSS, login, navegação, ícones

**Files:**
- Modify: `agenda/index.html` (reescrever), `agenda/style.css` (reescrever), `agenda/manifest.json`, `agenda/app.js` (reescrever esqueleto)
- Create: `agenda/img/r-arteiro-branco.svg`, `agenda/img/r-a-branco.svg` (cópias de `identidade/`)
- Replace: `agenda/icons/icon-192.png`, `icon-512.png`, `apple-touch-icon.png` (de `identidade/icones/icone-r-a-preto-192/512.png`; apple-touch = 192), add `agenda/icons/favicon-32.png`

**Interfaces:**
- Consumes: Task 1, Task 2.
- Produces em `app.js`: `estado = {tarefas, anotacoes, aba, diaSel, refSemana, refMes, filtroTarefas, filtroAnot, ultimoProjeto}`, `renderTudo()`, `trocarAba(nome)`, `salvar(promise)` (indicador "Salvando…/Salvo", alerta em erro e recarrega), `carregar()`.
- HTML: seções `#inicio`, `#tarefas`, `#anotacoes`, `#concluidas`; nav com `data-tab`; barra inferior no celular; `#fab` (+ flutuante, só celular).

- [ ] **Step 1:** Escrever HTML/CSS com variáveis da marca, login (logo centralizado, botão vermelho), topo (logo + abas + "+ Nova tarefa"), barra inferior < 760px, `theme-color` #0A0A0A, manifest preto.
- [ ] **Step 2:** `app.js` esqueleto: sessão, carregar, abas, `visibilitychange` (não recarrega se foco em `input, textarea, select`).
- [ ] **Step 3:** Print Chrome headless de `index.html?demo` em 1366×900 e 390×844 (servidor local `npx http-server` ou `python`-free: `node -e` estático simples em scratchpad) → abas e topo corretos, sem rolagem lateral. Print do login (sem `?demo`).
- [ ] **Step 4:** Commit `Agenda: base visual r.arteiro, login e navegação`.

### Task 4: Tela Início (modelo B) + concluir na lista

**Files:** Modify `agenda/app.js`, `agenda/style.css`

**Interfaces:** Consumes `semana`, `mes`, `grupos`, `doDia`, `atrasada`, `PROJETOS`. Produces `renderInicio()`.

- [ ] **Step 1:** Mês pequeno (pontinhos por projeto, hoje vermelho, ‹ › mudam `refMes`), legenda; faixa da semana (‹ › mudam `refSemana`); lista por `grupos`. Clique em dia → `diaSel` (de novo → null). Bolinha ○ → `concluida_em = iso(hoje)`. Celular: mês escondido, abre ao tocar no nome do mês.
- [ ] **Step 2:** Prints demo desktop/celular; conferir semana cruzando o ano clicando › até 27/12.
- [ ] **Step 3:** Commit `Agenda: tela Início com semana, mês e lista`.

### Task 5: Criação rápida

**Files:** Modify `agenda/app.js`, `agenda/style.css`

- [ ] **Step 1:** Campo no topo da lista: placeholder "+ Nova tarefa para <hoje|dia>…", 3 bolinhas de projeto (padrão `localStorage["agenda.ultimoProjeto"]` ou "MFL"), Enter cria `{tarefa, prazo: iso(diaSel ?? hoje), projeto, status:"A fazer", prioridade:"Média", repetir:"Não"}`; texto vazio não cria. Tecla `N` fora de campos foca. `#fab` no celular abre a aba Início e foca o campo.
- [ ] **Step 2:** Print demo após criar uma tarefa via script no console headless (ou verificação manual no navegador).
- [ ] **Step 3:** Commit `Agenda: criação rápida de tarefa`.

### Task 6: Tarefas (tabela enxuta) e Concluídas

**Files:** Modify `agenda/app.js`, `agenda/style.css`

- [ ] **Step 1:** Filtros projeto + busca (`filtrar`). Tabela ○ · Tarefa · Projeto · Status · Prazo · Prioridade · ⋯ com edição na linha (inputs/selects sem borda até hover/foco). Prazo atrasado vermelho "dd/mm · atrasada"; ↻ para semanal. Menu ⋯: Repetir, Observações (textarea), Excluir (confirmar). "+ Nova tarefa" e "Importar" como hoje.
- [ ] **Step 2:** < 760px: cada linha vira cartão; tocar abre editor tela cheia com todos os campos e "Concluir"/"Excluir"/"Fechar".
- [ ] **Step 3:** Concluídas: mesma tabela só leitura + "Concluída em" + "Desfazer".
- [ ] **Step 4:** Prints demo desktop/celular das duas abas.
- [ ] **Step 5:** Commit `Agenda: tabela enxuta de tarefas e concluídas`.

### Task 7: Anotações

**Files:** Modify `agenda/supabase.sql`, `agenda/app.js`, `agenda/style.css`

- [ ] **Step 1:** SQL idempotente em `supabase.sql` (seção "Anotações"): tabela `anotacoes(id uuid pk default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade, texto text not null default '', projeto text, created_at timestamptz not null default now(), updated_at timestamptz not null default now())`, grant a `authenticated`, RLS + 4 policies (nomes com "anotações"), índice em user_id. Policies com `drop policy if exists` antes.
- [ ] **Step 2:** Início: bloco "Anotação rápida" (textarea, bolinhas opcionais, "Adicionar"; Ctrl+Enter também).
- [ ] **Step 3:** Aba: filtros projeto, cartões (data "05/12 · 14:32", texto editável salvo ao sair do campo com `updated_at`, bolinhas de projeto, "virar tarefa" cria tarefa `{tarefa: primeira linha até 120 caracteres, obs: texto completo se tiver mais linhas, prazo hoje, projeto}`, excluir com confirmação).
- [ ] **Step 4:** Erro de tabela inexistente (`code` PGRST205 ou 42P01) → aba mostra "A tabela de anotações ainda não foi criada no Supabase. Veja o passo no README." e o bloco do Início some; tarefas seguem carregando.
- [ ] **Step 5:** Prints demo; teste do aviso forçando erro no demo (`?demo&semanotas`).
- [ ] **Step 6:** Commit `Agenda: anotações`.

### Task 8: README, revisão final e publicação

**Files:** Modify `agenda/README.md`

- [ ] **Step 1:** README: abas novas, passo "rodar a seção Anotações do supabase.sql", modo `?demo`, `node --test agenda/tests/`.
- [ ] **Step 2:** `node --test agenda/tests/` PASS; prints finais das 4 abas + login, desktop e celular, conferidos.
- [ ] **Step 3:** Commit; mostrar prints ao usuário e entregar o SQL das anotações; `git push` para publicar só com o ok do usuário.
