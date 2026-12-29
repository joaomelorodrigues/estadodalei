import assert from "node:assert/strict";
import { test } from "node:test";
import type { NEvent, NVote } from "../sources/types.js";
import { deriveState } from "./status.js";

const ev = (id: string, phase: string, date: string): NEvent => ({
  id, phase, date, code: null, observation: null, committees: [], publications: [], approvedTextIds: [],
});
const vote = (eventId: string, phase: string, date: string, result: string): NVote => ({
  id: eventId, eventId, phase, date, result, body: "plenary", committee: null, meeting: null, unanimous: false,
  description: null, inFavour: [], against: [], abstention: [], absent: [], publications: [],
});

const entry = ev("1", "Entrada", "2026-01-05");
const general = ev("2", "Votação na generalidade", "2026-02-01");
const final = ev("3", "Votação final global", "2026-03-01");
const generalOk = vote("2", general.phase, "2026-02-01", "Aprovado");
const finalOk = vote("3", final.phase, "2026-03-01", "Aprovado");

const status = (events: NEvent[], votes: NVote[], type = "J") => deriveState(type, events, votes).status;

test("lei aprovada só na generalidade continua em curso", () => {
  assert.equal(status([entry, general], [generalOk]), "em-curso");
});

test("resolução votada uma só vez fica aprovada", () => {
  const e = ev("2", "Votação Deliberação", "2026-02-01");
  assert.equal(status([entry, e], [vote("2", e.phase, "2026-02-01", "Aprovado")], "R"), "aprovada");
});

test("aprovada em votação final global", () => {
  assert.equal(status([entry, general, final], [generalOk, finalOk]), "aprovada");
});

test("chumbada na generalidade", () => {
  assert.equal(status([entry, general], [vote("2", general.phase, "2026-02-01", "Rejeitado")]), "rejeitada");
});

test("votação final sem resultado publicado fica pendente", () => {
  const s = deriveState("J", [entry, general, final], [generalOk]);
  assert.equal(s.status, "em-curso");
  assert.equal(s.voteResultPending, true);
});

test("vetada, e aprovada outra vez depois de o decreto ser confirmado", () => {
  const veto = ev("4", "Veto (Leitura)", "2026-04-01");
  const confirmed = ev("5", "Confirmação do Decreto", "2026-05-01");
  assert.equal(status([entry, general, final, veto], [generalOk, finalOk]), "vetada");
  assert.equal(status([entry, general, final, veto, confirmed], [generalOk, finalOk]), "aprovada");
});

test("publicada no Diário da República", () => {
  assert.equal(status([entry, general, final, ev("6", "Lei (Publicação DR)", "2026-04-10")], [generalOk, finalOk]), "publicada");
});
