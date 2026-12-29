import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyMunicipalAct, parseParticipation } from "./municipal.js";

const period = (sentence: string, publishedAt = "2026-12-10") => {
  const p = parseParticipation(sentence, publishedAt);
  return p && { days: p.days, startsAt: p.startsAt, endsAt: p.endsAt, estimated: p.estimated };
};

test("datas explícitas que passam o ano, com e sem o ano no início", () => {
  const expected = { days: 25, startsAt: "2026-12-15", endsAt: "2027-01-20", estimated: false };
  assert.deepEqual(period("A consulta pública decorre de 15 de dezembro a 20 de janeiro de 2027."), expected);
  assert.deepEqual(period("A consulta pública decorre de 15 de dezembro de 2026 a 20 de janeiro de 2027."), expected);
});

test("datas explícitas no mesmo mês", () => {
  const expected = { days: 20, startsAt: "2027-01-04", endsAt: "2027-01-29", estimated: false };
  assert.deepEqual(period("A consulta pública decorre de 4 a 29 de janeiro de 2027."), expected);
  assert.deepEqual(period("A consulta pública decorre entre 4 e 29 de janeiro de 2027."), expected);
});

test("prazo em dias úteis salta fins de semana e feriados", () => {
  // 1 de janeiro é feriado.
  assert.deepEqual(period("O projeto está em consulta pública pelo prazo de 5 dias úteis.", "2026-12-29"), {
    days: 5, startsAt: "2026-12-30", endsAt: "2027-01-06", estimated: true,
  });
});

test("consulta que já aconteceu não abre prazo", () => {
  assert.equal(period("O projeto foi submetido a consulta pública pelo prazo de 30 dias úteis."), null);
});

test("um edital com prazo passa a consulta, um regulamento aprovado não", () => {
  const act = { summary: "Regulamento Municipal de Taxas", actType: "Edital", category: "regulamento" as const, date: "2026-12-10" };
  assert.equal(classifyMunicipalAct(act, "Está em consulta pública pelo prazo de 30 dias úteis.").phase, "consultation");
  assert.equal(classifyMunicipalAct(act, "Foi aprovado pela Assembleia Municipal.").phase, "approved");
});
