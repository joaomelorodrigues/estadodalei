/**
 * Como votam os partidos: o sentido de voto de cada partido na votação decisiva de cada lei.
 * Serve para listar as leis que um partido votou a favor, contra ou em que se absteve, e as
 * leis em que vários partidos votaram juntos (ou divididos).
 *
 * Mesmas regras do balanço por partido (partyRecord.ts): uma votação por lei (a final global
 * ou, nas chumbadas, a votação na generalidade), só com o sentido de voto publicado pela AR.
 * Nada é estimado.
 */
import {
  bySeating,
  initiativeCode,
  TYPE_GROUPS,
  type InitiativeStage,
  type InitiativeStatus,
  type PartyAgreementDTO,
  type PartyPairDTO,
  type PartyVoteLawDTO,
  type PartyVoteOutcome,
  type PartyVotePosition,
  type PartyVotesDTO,
  type VotePosition,
} from "@estadodalei/shared";
import { Composition, Initiative } from "./models.js";
import { decisiveVote, groupPositions } from "./partyRecord.js";
import { toExplanation, toOfficialObject } from "./serializers.js";

type Lean = Record<string, any>;

const LAW_TYPES = TYPE_GROUPS.leis!.codes;

interface VotedLaws {
  /** Partidos com deputados, pela ordem da bancada. */
  parties: string[];
  /** Da votação mais recente para a mais antiga. */
  laws: PartyVoteLawDTO[];
  votesUntil: string | null;
}

async function computeVotedLaws(legislature: string): Promise<VotedLaws> {
  const [composition, docs] = await Promise.all([
    Composition.findById(legislature).lean(),
    Initiative.find(
      { legislature, typeCode: { $in: LAW_TYPES }, "votes.0": { $exists: true } },
      {
        typeCode: 1,
        number: 1,
        legislature: 1,
        title: 1,
        authorGroups: 1,
        authorType: 1,
        status: 1,
        stage: 1,
        votes: 1,
        explanation: 1,
        officialText: 1,
      },
    ).lean(),
  ]);

  const seats = (composition?.seats as unknown as Record<string, number> | undefined) ?? {};
  const parties = bySeating(Object.keys(seats).filter((p) => (seats[p] ?? 0) > 0));
  const laws: PartyVoteLawDTO[] = [];
  let votesUntil: string | null = null;

  for (const doc of docs as Lean[]) {
    const vote = decisiveVote(doc.votes);
    if (!vote) continue;
    const found = groupPositions(vote, parties);
    const positions: Record<string, VotePosition> = {};
    for (const p of parties) {
      const pos = found.get(p);
      if (pos) positions[p] = pos;
    }
    if (Object.keys(positions).length === 0) continue; // sentido de voto ainda não publicado
    if (vote.date && (!votesUntil || vote.date > votesUntil)) votesUntil = vote.date;
    laws.push({
      id: doc._id,
      code: initiativeCode(doc.typeCode, doc.number ?? null, doc.legislature),
      title: doc.title,
      plainTitle: toExplanation(doc)?.plainTitle ?? null,
      authorGroups: doc.authorGroups ?? [],
      authorType: typeof doc.authorType === "string" && doc.authorType ? doc.authorType : null,
      status: doc.status as InitiativeStatus,
      stage: doc.stage as InitiativeStage,
      vote: { date: vote.date, phase: vote.phase, result: vote.result, unanimous: vote.unanimous },
      positions,
      officialObject: toOfficialObject(doc),
    });
  }

  laws.sort((a, b) => (b.vote.date ?? "").localeCompare(a.vote.date ?? "") || Number(b.id) - Number(a.id));
  return { parties, laws, votesUntil };
}

/** Memória curta: o cálculo percorre todas as leis da legislatura com as votações. */
let memo: { key: string; at: number; value: Promise<VotedLaws> } | null = null;

function getVotedLaws(legislature: string): Promise<VotedLaws> {
  if (memo && memo.key === legislature && Date.now() - memo.at < 5 * 60_000) return memo.value;
  const value = computeVotedLaws(legislature);
  memo = { key: legislature, at: Date.now(), value };
  // Se falhar, o próximo pedido tenta outra vez.
  value.catch(() => {
    if (memo?.value === value) memo = null;
  });
  return value;
}

/** Partidos com deputados nesta legislatura, pela ordem da bancada. */
export async function getVotingParties(legislature: string): Promise<string[]> {
  return (await getVotedLaws(legislature)).parties;
}

// --- Quem vota com quem --------------------------------------------------------------

export async function getPartyAgreement(legislature: string): Promise<PartyAgreementDTO> {
  const { parties, laws, votesUntil } = await getVotedLaws(legislature);
  const pairs: PartyPairDTO[] = [];
  for (let i = 0; i < parties.length; i++) {
    for (let j = i + 1; j < parties.length; j++) {
      const pair: PartyPairDTO = { a: parties[i]!, b: parties[j]!, both: 0, same: 0, favor: 0, contra: 0, abstencao: 0 };
      for (const law of laws) {
        const pa = law.positions[pair.a];
        const pb = law.positions[pair.b];
        if (!pa || !pb || pa === "ausente" || pb === "ausente") continue;
        pair.both++;
        if (pa === pb) {
          pair.same++;
          pair[pa]++;
        }
      }
      pairs.push(pair);
    }
  }
  return {
    legislature,
    parties,
    pairs,
    votedLaws: laws.length,
    unanimous: laws.filter((l) => l.vote.unanimous).length,
    votesUntil,
  };
}

// --- Leis por sentido de voto -----------------------------------------------------------

/**
 * Uma lei entra na seleção quando todos os partidos escolhidos têm o voto publicado.
 * "Juntos" e "divididos" só contam quem votou (as ausências ficam só em "todas").
 */
function matchesPosition(law: PartyVoteLawDTO, parties: string[], position: PartyVotePosition): boolean {
  if (parties.length === 0) return position === "todas";
  const ps = parties.map((p) => law.positions[p]);
  if (ps.some((p) => !p)) return false;
  const first = ps[0]!;
  switch (position) {
    case "todas":
      return true;
    case "juntos":
      return first !== "ausente" && ps.every((p) => p === first);
    case "divididos":
      return ps.every((p) => p !== "ausente") && ps.some((p) => p !== first);
    default:
      return ps.every((p) => p === position);
  }
}

function matchesOutcome(law: PartyVoteLawDTO, outcome: PartyVoteOutcome): boolean {
  switch (outcome) {
    case "todas":
      return true;
    case "aprovadas":
      return law.status === "aprovada" || law.status === "publicada";
    case "em-curso":
      return law.status === "em-curso";
    case "chumbadas":
      return law.status === "rejeitada";
  }
}

const POSITIONS: PartyVotePosition[] = ["todas", "juntos", "favor", "contra", "abstencao", "divididos"];
const OUTCOMES: PartyVoteOutcome[] = ["todas", "aprovadas", "em-curso", "chumbadas"];

export interface PartyVotesQuery {
  parties: string[];
  position: PartyVotePosition;
  outcome: PartyVoteOutcome;
  page: number;
  pageSize: number;
}

export async function getPartyVotes(legislature: string, q: PartyVotesQuery): Promise<PartyVotesDTO> {
  const { parties: known, laws, votesUntil } = await getVotedLaws(legislature);
  const parties = bySeating(q.parties.filter((p) => known.includes(p)));
  // Sem partidos escolhidos não há sentido de voto a filtrar.
  const position: PartyVotePosition = parties.length === 0 ? "todas" : q.position;

  const positionCounts = Object.fromEntries(POSITIONS.map((p) => [p, 0])) as Record<PartyVotePosition, number>;
  const outcomeCounts = Object.fromEntries(OUTCOMES.map((o) => [o, 0])) as Record<PartyVoteOutcome, number>;
  const items: PartyVoteLawDTO[] = [];

  for (const law of laws) {
    const inOutcome = matchesOutcome(law, q.outcome);
    if (inOutcome) for (const p of POSITIONS) if (matchesPosition(law, parties, p)) positionCounts[p]++;
    if (matchesPosition(law, parties, position)) {
      for (const o of OUTCOMES) if (matchesOutcome(law, o)) outcomeCounts[o]++;
      if (inOutcome) items.push(law);
    }
  }

  const start = (q.page - 1) * q.pageSize;
  return {
    legislature,
    parties,
    position,
    outcome: q.outcome,
    positionCounts,
    outcomeCounts,
    items: items.slice(start, start + q.pageSize),
    total: items.length,
    page: q.page,
    pageSize: q.pageSize,
    votesUntil,
  };
}
