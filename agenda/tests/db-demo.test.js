import { test } from "node:test";
import assert from "node:assert/strict";
import * as db from "../db-demo.js";

test("demo: inserir, listar, atualizar e apagar tarefas", async () => {
  const antes = (await db.listar("tarefas")).length;
  assert.ok(antes > 0, "vem com tarefas de exemplo");
  const nova = await db.inserir("tarefas", { tarefa: "Teste <x>" });
  assert.ok(nova.id);
  assert.equal(nova.status, "A fazer");
  assert.equal((await db.listar("tarefas")).length, antes + 1);
  await db.atualizar("tarefas", nova.id, { prioridade: "Alta" });
  assert.equal((await db.listar("tarefas")).find((t) => t.id === nova.id).prioridade, "Alta");
  await db.apagar("tarefas", nova.id);
  assert.equal((await db.listar("tarefas")).length, antes);
});

test("demo: inserir várias de uma vez devolve lista", async () => {
  const r = await db.inserir("tarefas", [{ tarefa: "a" }, { tarefa: "b" }]);
  assert.equal(r.length, 2);
});

test("demo: anotações mais novas primeiro", async () => {
  await db.inserir("anotacoes", { texto: "nova" });
  const ns = await db.listar("anotacoes");
  assert.equal(ns[0].texto, "nova");
});

test("demo: já começa logado", async () => {
  const logado = await new Promise((r) => db.aoMudarSessao(r));
  assert.equal(logado, true);
});

test("demo: vem com clientes e cria cliente novo", async () => {
  const antes = await db.listar("clientes");
  assert.ok(antes.some((c) => c.nome === "Suri"));
  const novo = await db.inserir("clientes", { nome: "Teste" });
  assert.equal(novo.nome, "Teste");
  assert.equal((await db.listar("clientes")).length, antes.length + 1);
});
