# Agenda — identidade r.arteiro, novo layout e anotações

Data: 2026-12-05 · App: `agenda/` (GitHub Pages + Supabase)

## Por quê

A agenda funciona, mas o visual é genérico (azul padrão, etiquetas pastel, tabela de 10 colunas) e não tem nada da marca pessoal r.arteiro. O usuário quer a cara da marca, um layout mais rico, agenda e calendário na mesma tela, um atalho para criar tarefa rápida e um lugar para anotações.

## Objetivos

- Visual da marca: fundo preto, Sora (títulos) + Inter (texto), vermelho #E10600 só para o que pede atenção.
- Tela **Início** que junta agenda e calendário (modelo B escolhido).
- Criar tarefa rápida digitando só o título.
- Aba **Tarefas** como tabela enxuta (modelo C escolhido).
- **Anotações**: campo na tela Início + aba própria.
- Funcionar bem no celular (é instalado na tela inicial como app).

## Não-objetivos

- Tema claro.
- Entender datas/projetos escritos no texto ("amanhã 13h #MFL") — rejeitado, o usuário escolheu o simples.
- Trocar Supabase, GitHub Pages ou o login.
- Quadro kanban ou arrastar tarefas.

## Antiobjetivos (seria um fracasso mesmo funcionando)

- Perder ou alterar tarefas já salvas.
- Usar vermelho como cor de projeto (o vermelho perde o sentido de alerta).
- Tela de celular com rolagem para o lado.

## Restrições

- Site estático, sem etapa de build: HTML/CSS/JS puro, módulo ES, Supabase pelo CDN. Publica com `git push` na `main`.
- Mesma tabela `tarefas` e mesmos campos (projeto, tarefa, status, prazo, repetir, prioridade, obs, concluida_em). Valores de status/prioridade/repetir não mudam.
- Anotações exigem tabela nova; o usuário roda o SQL no SQL Editor do Supabase (com `grant` para `authenticated` e RLS, como a de tarefas).
- O usuário não é técnico: instruções de qualquer passo manual em português simples.

## Abordagens

1. **Refazer o visual nos mesmos arquivos (escolhida).** Reescreve `index.html` e `style.css`, ajusta as funções de desenho em `app.js`. Dados, login e publicação ficam iguais.
2. Reescrever com um framework (React etc.) — descartado: exige build antes de publicar, sem ganho para um app deste tamanho.
3. Só trocar cores e fontes por cima do layout atual — descartado: não resolve o "layout pobre" nem junta agenda e calendário.

## O que foi decidido

### Marca
- Cores: preto #0A0A0A (fundo), superfícies #121212 / #1A1A1A, linhas #242424, branco, cinza #8A8A8A, vermelho #E10600.
- Vermelho só em: hoje, atrasadas, prioridade Alta, botão principal (+ Nova tarefa / Entrar), pontos do logo.
- Fontes: Sora 600/700 nos títulos, Inter 400–600 no texto (Google Fonts).
- Projetos viram **bolinha** colorida, não etiqueta: RioHosting azul #4C8DFF, MFL verde #2FBF71, Pessoal cinza #8A8A8A.
- Status e prioridade Média/Baixa em cinza/neutro; "Alta" em texto vermelho.
- Logo `r-arteiro-branco.svg` no topo (computador) e no login; símbolo `r-a-branco.svg` no topo do celular. Ícones do app (favicon, 192, 512, apple-touch) trocados pelo ícone r.a de `identidade/icones/`. `theme_color`/`background_color` pretos no manifest e no `<meta>`.

### Navegação
- Abas: **Início · Tarefas · Anotações · Concluídas**. As abas Agenda e Calendário somem (moram no Início).
- Computador: abas no topo, ao lado do logo; botão vermelho "+ Nova tarefa" à direita.
- Celular: barra de abas fixa embaixo; botão vermelho redondo "+" flutuante abre a criação rápida.

### Início (modelo B)
- Coluna estreita à esquerda: mês pequeno (pontinhos coloridos nos dias com tarefa, hoje em vermelho), setas ‹ › trocam o mês, legenda dos projetos.
- Área principal: título "Esta semana.", faixa de 7 dias (Dom–Sáb) com as tarefas de cada dia, depois a lista agrupada: Atrasadas (vermelho), Hoje, dias seguintes da semana com tarefa, Próximos dias, Sem prazo.
- Tocar num dia (no mês ou na faixa) seleciona o dia: a lista mostra as tarefas daquele dia; tocar de novo (ou em "Esta semana") volta à visão normal. Setas trocam de semana na faixa.
- Bolinha ○ em cada tarefa conclui ali mesmo (`concluida_em` = hoje).
- Regras de quem aparece em cada dia iguais às de hoje (`doDia`: prazo no dia ou semanal no mesmo dia da semana a partir do prazo; atrasadas não incluem semanais).
- Celular: só a faixa da semana em cima (mês abre ao tocar no nome do mês), lista embaixo.

### Criação rápida
- Campo fixo no topo da lista do Início: "+ Nova tarefa para <dia selecionado ou hoje>…". Enter cria.
- Padrões: prazo = dia selecionado (ou hoje), projeto = último usado (guardado no aparelho), status "A fazer", prioridade "Média", repetir "Não". Três bolinhas ao lado trocam o projeto antes de criar.
- Tecla **N** (fora de campo de texto) leva ao campo. No celular, o "+" flutuante abre o campo.

### Tarefas (modelo C)
- Filtros por projeto (Todas / RioHosting / MFL / Pessoal) e busca por texto no topo.
- Tabela: ○ concluir · Tarefa · Projeto · Status · Prazo · Prioridade · ⋯
- Edição na própria linha, como hoje (texto, selects, data). Atrasadas com prazo em vermelho "dd/mm · atrasada"; semanal mostra ↻.
- Menu ⋯: Repetir, Observações, Excluir.
- "+ Nova tarefa" cria linha vazia e foca o título (como hoje). Botão "Importar tarefas da planilha" continua só com a lista vazia.
- Celular: cada tarefa vira um cartão de lista (título; embaixo projeto, prazo, prioridade); tocar abre a edição de tela cheia com todos os campos.

### Anotações
- Tabela nova `anotacoes`: id, user_id, texto, projeto (opcional), created_at, updated_at. RLS e grant iguais à `tarefas`. SQL adicionado a `supabase.sql` (seção nova, idempotente) e entregue ao usuário para rodar.
- Início: bloco "Anotação rápida" (caixa de texto de várias linhas + bolinhas opcionais de projeto + "Adicionar"). Ao adicionar, limpa o campo e a anotação vai para a aba.
- Aba Anotações: filtros por projeto, mais novas primeiro, cada uma com data, texto editável na hora, projeto, "virar tarefa" (cria tarefa com o texto como título, prazo hoje, mesmo projeto; a anotação continua) e excluir (com confirmação).

### Concluídas
- Mesma tabela enxuta, só leitura, com "Concluída em" e "Desfazer"; mais recentes primeiro.

### Login
- Tela preta, logo r.arteiro centralizado, campos usuário e senha, botão Entrar vermelho. Mesmo fluxo de login (usuário + `@agenda.local`).

## Fica com quem constrói

- Medidas exatas, espaçamentos, animações e estados de hover/foco, seguindo os modelos aprovados (`.superpowers/brainstorm/agenda/layout.html`, opção B; `.superpowers/brainstorm/244-1796446307/content/tarefas.html`, opção C).
- Ponto de quebra celular/computador (sugestão: 760px).
- Como carregar o SVG do logo (arquivo copiado para `agenda/` ou embutido).
- Comportamento se a tabela `anotacoes` ainda não existir: mostrar aviso amigável na aba em vez de erro, e o resto da agenda funciona normal.
- Atualizar o `README.md` da agenda (abas novas e passo do SQL das anotações).
