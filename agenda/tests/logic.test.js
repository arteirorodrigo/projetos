import { test } from "node:test";
import assert from "node:assert/strict";
import { doDia, atrasada, semana, mes, grupos, filtrar, esc, iso, fmt, rotulo, PROJETOS, PROJETO_CLIENTES, REPETIR } from "../logic.js";

const HOJE = new Date(2026, 11, 5); // sáb 05/12/2026
const t = (o) => ({ id: Math.random().toString(36).slice(2), projeto: "MFL", tarefa: "x", status: "A fazer", prazo: null, repetir: "Não", prioridade: "Média", obs: "", concluida_em: null, ...o });

test("cores dos projetos", () => {
  assert.deepEqual(PROJETOS, { RioHosting: "#4C8DFF", MFL: "#2FBF71", Pessoal: "#8A8A8A" });
});

test("doDia: semanal aparece no mesmo dia da semana a partir do prazo", () => {
  const rep = t({ prazo: "2026-11-02", repetir: "Semanal" });
  assert.equal(doDia([rep], new Date(2026, 11, 7)).length, 1);
  assert.equal(doDia([rep], new Date(2026, 10, 1)).length, 0);
  assert.equal(doDia([rep], new Date(2026, 11, 8)).length, 0);
});

test("REPETIR inclui Mensal", () => {
  assert.ok(REPETIR.includes("Mensal"));
});

test("doDia: mensal aparece todo mês no mesmo dia, a partir do prazo", () => {
  const m = t({ prazo: "2026-11-10", repetir: "Mensal" });
  assert.equal(doDia([m], new Date(2026, 11, 10)).length, 1);
  assert.equal(doDia([m], new Date(2027, 0, 10)).length, 1);
  assert.equal(doDia([m], new Date(2026, 11, 11)).length, 0);
  assert.equal(doDia([m], new Date(2026, 9, 10)).length, 0, "antes do prazo não aparece");
});

test("doDia: mensal no dia 31 cai no último dia dos meses mais curtos", () => {
  const m = t({ prazo: "2026-12-31", repetir: "Mensal" });
  assert.equal(doDia([m], new Date(2027, 1, 28)).length, 1, "fevereiro: dia 28");
  assert.equal(doDia([m], new Date(2027, 3, 30)).length, 1, "abril: dia 30");
  assert.equal(doDia([m], new Date(2027, 2, 30)).length, 0, "março tem 31: dia 30 não");
  assert.equal(doDia([m], new Date(2027, 2, 31)).length, 1);
});

test("atrasada: mensal não fica atrasada", () => {
  assert.equal(atrasada(t({ prazo: "2026-11-25", repetir: "Mensal" }), HOJE), false);
});

test("grupos: próximos dias mostram a data do mês seguinte para mensal", () => {
  const m = t({ tarefa: "Pagar", prazo: "2026-11-15", repetir: "Mensal" });
  const g = grupos([m], HOJE, null).find((x) => x.tipo === "next");
  assert.equal(g.quando[m.id], "2026-12-15");
});

test("doDia: concluída, Feito, sem título nunca aparecem", () => {
  const d = new Date(2026, 11, 9);
  const base = { prazo: "2026-12-09" };
  assert.equal(doDia([t({ ...base, concluida_em: "2026-12-01" }), t({ ...base, status: "Feito" }), t({ ...base, tarefa: "" })], d).length, 0);
  assert.equal(doDia([t(base)], d).length, 1);
});

test("atrasada", () => {
  assert.equal(atrasada(t({ prazo: "2026-11-25" }), HOJE), true);
  assert.equal(atrasada(t({ prazo: "2026-11-25", repetir: "Semanal" }), HOJE), false);
  assert.equal(atrasada(t({ prazo: "2026-11-25", status: "Feito" }), HOJE), false);
  assert.equal(atrasada(t({ prazo: "2026-12-05" }), HOJE), false);
  assert.equal(atrasada(t({ prazo: null }), HOJE), false);
});

test("semana cruzando o ano vai de dom 27/12/2026 a sáb 02/01/2027", () => {
  const s = semana(new Date(2026, 11, 30));
  assert.equal(s.length, 7);
  assert.equal(iso(s[0]), "2026-12-27");
  assert.equal(iso(s[6]), "2027-01-02");
});

test("mes começa no domingo antes do dia 1 e tem 42 dias", () => {
  const m = mes(new Date(2026, 11, 1));
  assert.equal(m.length, 42);
  assert.equal(iso(m[0]), "2026-11-29");
});

test("grupos sem dia selecionado", () => {
  const ts = [
    t({ tarefa: "PriceLabs", prazo: "2026-11-25" }),
    t({ tarefa: "Criar Suri", prazo: "2026-11-25" }),
    t({ tarefa: "", prazo: "2026-11-20" }),
    t({ tarefa: "Sem data" }),
    t({ tarefa: "", prazo: null }),
    t({ tarefa: "Próx", prazo: "2026-12-10" }),
  ];
  const g = grupos(ts, HOJE, null);
  assert.equal(g[0].tipo, "late");
  assert.equal(g[0].tarefas.length, 2);
  assert.ok(g.some((x) => x.tipo === "today"));
  const none = g.find((x) => x.tipo === "none");
  assert.deepEqual(none.tarefas.map((x) => x.tarefa), ["Sem data"]);
  const todas = g.flatMap((x) => x.tarefas);
  assert.ok(!todas.some((x) => x.tarefa === ""));
  assert.ok(g.find((x) => x.tipo === "next").tarefas.some((x) => x.tarefa === "Próx"));
});

test("grupos: dia restante da semana com tarefa ganha grupo próprio", () => {
  // hoje é sábado: a semana acaba hoje; com hoje = qua 02/12, quinta 03/12 tem grupo
  const g = grupos([t({ tarefa: "Fotos", prazo: "2026-12-03" })], new Date(2026, 11, 2), null);
  const dia = g.find((x) => x.tipo === "day");
  assert.equal(dia.titulo, "Quinta · 03/12");
});

test("grupos: próximos dias informam a data em que a tarefa acontece (semanal)", () => {
  const rep = t({ tarefa: "REPORTAR", prazo: "2026-11-02", repetir: "Semanal" });
  const g = grupos([rep], HOJE, null).find((x) => x.tipo === "next");
  assert.equal(g.quando[rep.id], "2026-12-07");
});

test("grupos com dia selecionado: um grupo só", () => {
  const g = grupos([t({ tarefa: "Manual", prazo: "2026-12-09" })], HOJE, new Date(2026, 11, 9));
  assert.equal(g.length, 1);
  assert.equal(g[0].titulo, "Quarta · 09/12");
  assert.equal(g[0].tarefas.length, 1);
});

test("filtrar ignora acentos e maiúsculas e filtra projeto", () => {
  const ts = [t({ tarefa: "REPORTAR Brinquelândia" }), t({ tarefa: "outra", projeto: "Pessoal" })];
  assert.equal(filtrar(ts, { busca: "brinquelandia" }).length, 1);
  assert.equal(filtrar(ts, { projeto: "Pessoal" }).length, 1);
  assert.equal(filtrar([{ texto: "Ideia CAFÉ" }], { busca: "cafe" }).length, 1);
});

test("esc e fmt", () => {
  assert.equal(esc('<a&"'), "&lt;a&amp;&quot;");
  assert.equal(esc(null), "");
  assert.equal(fmt("2026-12-09"), "09/12");
  assert.equal(fmt(null), "");
});

test("clientes ficam dentro do MFL: rótulo MFL · cliente", () => {
  assert.equal(PROJETO_CLIENTES, "MFL");
  assert.equal(rotulo("MFL", "Suri"), "MFL · Suri");
  assert.equal(rotulo("MFL", null), "MFL");
  assert.equal(rotulo("RioHosting", "Suri"), "RioHosting", "cliente só vale no MFL");
  assert.equal(rotulo(null, "Suri"), "");
});

test("filtrar: MFL inclui as tarefas de cliente e a busca acha pelo cliente", () => {
  const l = [t({ tarefa: "Post", cliente: "Brinquelândia" }), t({ tarefa: "Outra" }), t({ projeto: "Pessoal", tarefa: "Casa" })];
  assert.equal(filtrar(l, { projeto: "MFL" }).length, 2);
  assert.deepEqual(filtrar(l, { busca: "brinquelandia" }).map((x) => x.tarefa), ["Post"]);
});
