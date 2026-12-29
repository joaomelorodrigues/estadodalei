/**
 * Tipos e constantes partilhados entre a API e o frontend.
 * Os factos (estado, votações, datas) vêm sempre das fontes oficiais;
 * nada aqui é conteúdo editorial.
 */

// ---------------------------------------------------------------------------
// Estado e fase de uma iniciativa
// ---------------------------------------------------------------------------

export type InitiativeStatus =
  | "em-curso"
  | "aprovada"
  | "publicada"
  | "rejeitada"
  | "retirada"
  | "vetada";

export type InitiativeStage =
  | "entrada"
  | "discussao"
  | "generalidade"
  | "especialidade"
  | "votacao-final"
  | "promulgacao"
  | "publicacao";

export const STAGES: { id: InitiativeStage; label: string; description: string }[] = [
  { id: "entrada", label: "Entrada", description: "O texto é entregue na Assembleia e admitido." },
  { id: "discussao", label: "Discussão", description: "Análise em comissão e debate em Plenário." },
  { id: "generalidade", label: "Generalidade", description: "Votação da ideia geral em Plenário." },
  { id: "especialidade", label: "Especialidade", description: "Discussão e votação artigo a artigo, normalmente em comissão." },
  { id: "votacao-final", label: "Votação final", description: "Votação final global do texto em Plenário." },
  { id: "promulgacao", label: "Promulgação", description: "O Presidente da República promulga ou veta (no caso das leis)." },
  { id: "publicacao", label: "Publicação", description: "Publicação oficial no Diário da República ou no Diário da Assembleia." },
];

export const STATUS_META: Record<
  InitiativeStatus,
  { label: string; description: string; tone: "neutral" | "positive" | "negative" | "info" | "warning" }
> = {
  "em-curso": { label: "Em curso", description: "Ainda está a ser discutida ou votada.", tone: "neutral" },
  aprovada: { label: "Aprovada", description: "Aprovada na Assembleia; aguarda promulgação ou publicação.", tone: "positive" },
  publicada: { label: "Publicada", description: "Publicada oficialmente.", tone: "info" },
  rejeitada: { label: "Rejeitada", description: "Não teve maioria na votação.", tone: "negative" },
  retirada: { label: "Retirada", description: "Os autores retiraram a iniciativa.", tone: "neutral" },
  vetada: { label: "Vetada", description: "O Presidente da República vetou o decreto.", tone: "warning" },
};

// ---------------------------------------------------------------------------
// Tipos de iniciativa (códigos usados pela AR)
// ---------------------------------------------------------------------------

export const INITIATIVE_TYPES: Record<string, { label: string; short: string; plural: string }> = {
  J: { label: "Projeto de Lei", short: "PJL", plural: "Projetos de Lei" },
  P: { label: "Proposta de Lei", short: "PPL", plural: "Propostas de Lei" },
  R: { label: "Projeto de Resolução", short: "PJR", plural: "Projetos de Resolução" },
  S: { label: "Proposta de Resolução", short: "PPR", plural: "Propostas de Resolução" },
  D: { label: "Projeto de Deliberação", short: "PJD", plural: "Projetos de Deliberação" },
  A: { label: "Apreciação Parlamentar", short: "APP", plural: "Apreciações Parlamentares" },
  I: { label: "Inquérito Parlamentar", short: "INQ", plural: "Inquéritos Parlamentares" },
  C: { label: "Projeto de Revisão Constitucional", short: "PRC", plural: "Projetos de Revisão Constitucional" },
};

/** Grupos de tipos usados nos filtros. */
export const TYPE_GROUPS: Record<string, { label: string; codes: string[] }> = {
  leis: { label: "Leis", codes: ["J", "P"] },
  resolucoes: { label: "Resoluções", codes: ["R", "S"] },
  outras: { label: "Outras", codes: ["D", "A", "I", "C"] },
};

// ---------------------------------------------------------------------------
// Grupos parlamentares (apenas identidade visual; a composição vem dos dados)
// ---------------------------------------------------------------------------

export const PARTIES: Record<string, { name: string; color: string }> = {
  PSD: { name: "Partido Social Democrata", color: "#F97316" },
  PS: { name: "Partido Socialista", color: "#E11D48" },
  CH: { name: "Chega", color: "#1E3A8A" },
  IL: { name: "Iniciativa Liberal", color: "#0EA5E9" },
  L: { name: "Livre", color: "#10B981" },
  PCP: { name: "Partido Comunista Português", color: "#DC2626" },
  "CDS-PP": { name: "CDS – Partido Popular", color: "#2563EB" },
  BE: { name: "Bloco de Esquerda", color: "#991B1B" },
  PAN: { name: "Pessoas–Animais–Natureza", color: "#0D9488" },
  JPP: { name: "Juntos pelo Povo", color: "#15803D" },
};

/** Ordem aproximada dos grupos no hemiciclo, da esquerda para a direita. */
export const SEATING_ORDER: string[] = ["PCP", "BE", "L", "PAN", "PS", "JPP", "PSD", "CDS-PP", "IL", "CH"];

/** Partidos por ordem da bancada; os que não estão na lista vão no fim, pela ordem dada. */
export function bySeating(parties: Iterable<string>): string[] {
  const list = [...new Set(parties)];
  const rank = (p: string) => {
    const i = SEATING_ORDER.indexOf(p);
    return i === -1 ? SEATING_ORDER.length + list.indexOf(p) : i;
  };
  return list.sort((a, b) => rank(a) - rank(b));
}

// ---------------------------------------------------------------------------
// DTOs da API
// ---------------------------------------------------------------------------

export interface PublicationDTO {
  type: string | null;
  number: string | null;
  date: string | null;
  url: string | null;
}

export interface VoteSideDTO {
  group: string;
  /** Número de deputados, quando a AR o indica (ex.: "1-PS"). */
  count?: number;
  /** Nome do deputado quando votou de forma diferente do grupo. */
  deputy?: string;
}

export interface VoteDTO {
  id: string;
  eventId: string | null;
  phase: string;
  date: string | null;
  body: "plenary" | "committee";
  committee: string | null;
  result: string;
  unanimous: boolean;
  description: string | null;
  inFavour: VoteSideDTO[];
  against: VoteSideDTO[];
  abstention: VoteSideDTO[];
  absent: VoteSideDTO[];
  publications: PublicationDTO[];
}

export interface EventDTO {
  id: string;
  code: string | null;
  phase: string;
  date: string | null;
  observation: string | null;
  committees: { id: string | null; name: string; competent?: boolean }[];
  publications: PublicationDTO[];
}

export interface DreActDTO {
  id: string;
  actType: string;
  number: string | null;
  title: string;
  issuer: string | null;
  summary: string;
  date: string | null;
  drNumber: string | null;
  url: string;
  diplomaId: string | null;
  initiativeIds: string[];
}

export interface DiplomaDTO {
  id: string;
  type: string;
  number: string | null;
  /** O que vem depois do hífen: "A" em "Lei n.º 11-A/2026". */
  secondNumber: string | null;
  year: number | null;
  title: string;
  textUrl: string | null;
  publications: PublicationDTO[];
  dreAct: DreActDTO | null;
}

/** Grupo de cidadãos afetado, segundo a explicação revista. */
export interface AffectedGroupDTO {
  groupId: string;
  label: string;
  sentiment: "positive" | "warning" | "mixed";
  consequence: string;
  example: string;
}

/**
 * Explicação em linguagem simples. Conteúdo editorial: só chega ao site depois de
 * revisto por uma pessoa. Os campos vazios não são mostrados.
 */
export interface ExplanationDTO {
  plainTitle: string;
  shortHook: string | null;
  summary: string;
  kidTranslation: string | null;
  officialContext: string | null;
  theme: string | null;
  impactLevel: "alto" | "medio" | "baixo" | null;
  effectiveDate: string | null;
  affectedGroups: AffectedGroupDTO[];
  beforeAfter: { topic: string; before: string; after: string }[];
  consequences: string[];
  debate: { pros: string[]; cons: string[] };
  reviewedAt: string | null;
}

/**
 * O que a lei diz que faz: o artigo 1.º ("Objeto"), ou o artigo único, do texto entregue na AR, citado tal como
 * está (encurtado com "(…)" quando é longo). Lido automaticamente do documento oficial; não é
 * uma explicação nossa. É o texto inicial: a versão aprovada pode ter mudado na especialidade.
 */
export interface OfficialObjectDTO {
  /** "Artigo 1.º" ou "Artigo único" (nas leis com um só artigo). */
  article: string;
  /** Título do artigo, ex.: "Objeto". */
  heading: string | null;
  text: string;
  /** Documento de onde foi lido. */
  sourceUrl: string;
}

export interface InitiativeSummaryDTO {
  id: string;
  legislature: string;
  session: number | null;
  typeCode: string;
  type: string;
  number: number | null;
  code: string;
  title: string;
  authorType: string | null;
  authorGroups: string[];
  status: InitiativeStatus;
  stage: InitiativeStage;
  /** Há uma votação registada nos eventos cujo resultado a AR ainda não publicou. */
  voteResultPending: boolean;
  enteredAt: string | null;
  lastActivityAt: string | null;
  lastEvent: { phase: string; date: string | null } | null;
  lastVote: { phase: string; date: string | null; result: string; unanimous: boolean } | null;
  plainTitle: string | null;
  /** Explicação revista, quando existe. */
  explanation: ExplanationDTO | null;
  /** Artigo 1.º do texto entregue, quando foi possível lê-lo. */
  officialObject: OfficialObjectDTO | null;
  /** Áreas (ids de LAW_AREAS) pela comissão competente; só nas listas filtradas por área. */
  areas?: string[];
}

export interface InitiativeDetailDTO extends InitiativeSummaryDTO {
  authorDeputies: { id: string | null; name: string; group: string | null }[];
  textUrl: string | null;
  parlamentoUrl: string;
  events: EventDTO[];
  votes: VoteDTO[];
  /** A votação em Plenário que decidiu ou fez avançar a iniciativa. */
  keyVote: VoteDTO | null;
  diplomas: DiplomaDTO[];
  related: { id: string; code: string; title: string }[];
  source: { provider: SourceProvider; syncedAt: string | null };
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface RecentVoteDTO extends VoteDTO {
  initiative: Pick<InitiativeSummaryDTO, "id" | "code" | "title" | "typeCode" | "type" | "authorGroups" | "plainTitle" | "status" | "stage">;
}

export interface TodayDTO {
  dre: { date: string | null; acts: DreActDTO[] };
  recentVotes: RecentVoteDTO[];
  recentlyApproved: InitiativeSummaryDTO[];
  recentlyPublished: InitiativeSummaryDTO[];
  newInitiatives: InitiativeSummaryDTO[];
  stats: Record<InitiativeStatus, number>;
  dataAsOf: { lastEventDate: string | null; lastVoteDate: string | null };
}

/** Iniciativa com a votação decisiva mais recente (para destaques e hemiciclo). */
export interface HighlightDTO {
  initiative: InitiativeSummaryDTO;
  keyVote: VoteDTO | null;
}

export interface HighlightsDTO {
  /** Leis em curso que já passaram na generalidade (aguardam votação final). */
  pending: HighlightDTO[];
  /** Leis aprovadas ou já publicadas. */
  approved: HighlightDTO[];
  rejected: HighlightDTO[];
  /** Totais de cada grupo (as listas trazem só os mais recentes). */
  counts: { pending: number; approved: number; rejected: number };
}

export interface CompositionDTO {
  legislature: string;
  seats: Record<string, number>;
  total: number;
  asOf: string | null;
}

/** Destino das leis apresentadas por um autor. */
export interface ProposalOutcomeCounts {
  total: number;
  /** Aprovadas em votação final global, incluindo as já publicadas em Diário da República. */
  approved: number;
  rejected: number;
  pending: number;
  /** Retiradas pelo autor ou vetadas. */
  other: number;
}

/** Sentido de voto de um partido nas votações decisivas das leis. */
export interface VotePositionCounts {
  favor: number;
  abstencao: number;
  contra: number;
  ausente: number;
  total: number;
}

export interface PartyRecordRowDTO {
  party: string;
  seats: number;
  /** Projetos de lei do grupo parlamentar (os de vários partidos contam para cada um). */
  proposed: ProposalOutcomeCounts;
  votes: VotePositionCounts;
}

/** Balanço da legislatura por partido: leis que propôs e como votou. */
export interface PartyRecordDTO {
  legislature: string;
  parties: PartyRecordRowDTO[];
  /** Autores que não são partidos (Governo, assembleias regionais, cidadãos…). */
  others: { author: string; proposed: ProposalOutcomeCounts }[];
  /** Leis com votação decisiva e sentido de voto por partido publicado. */
  votedLaws: number;
  /** Data da votação mais recente considerada (a AR publica o detalhe com atraso). */
  votesUntil: string | null;
  /** Meses da legislatura ("AAAA-MM"), do primeiro ao atual. */
  months: string[];
  /** Evolução mês a mês por partido; cada lista está alinhada com `months`. */
  monthly: PartyMonthlyRowDTO[];
}

export interface PartyMonthlyRowDTO {
  party: string;
  /** Projetos de lei do partido que deram entrada nesse mês. */
  proposed: number[];
  /** Projetos de lei do partido aprovados nesse mês (votação final global). */
  approved: number[];
  /** Projetos de lei do partido chumbados nesse mês. */
  rejected: number[];
  /** Sentido de voto do partido nas votações decisivas desse mês. */
  favor: number[];
  abstencao: number[];
  contra: number[];
  ausente: number[];
}

// ---------------------------------------------------------------------------
// Como votam os partidos: cada lei e o sentido de voto de cada partido
// ---------------------------------------------------------------------------

export type VotePosition = "favor" | "abstencao" | "contra" | "ausente";

/**
 * Filtro pelo sentido de voto dos partidos escolhidos:
 * - favor / contra / abstencao: todos votaram nesse sentido;
 * - juntos: todos votaram no mesmo sentido (qualquer um);
 * - divididos: votaram em sentidos diferentes;
 * - todas: todas as leis em que os partidos escolhidos têm o voto publicado.
 */
export const PARTY_VOTE_POSITIONS = ["todas", "juntos", "favor", "contra", "abstencao", "divididos"] as const;
export type PartyVotePosition = (typeof PARTY_VOTE_POSITIONS)[number];

/** Filtro pelo estado da lei (o mesmo vocabulário das outras listas do site). */
export const PARTY_VOTE_OUTCOMES = ["todas", "aprovadas", "em-curso", "chumbadas"] as const;
export type PartyVoteOutcome = (typeof PARTY_VOTE_OUTCOMES)[number];

/** Uma lei com o sentido de voto de cada partido na votação decisiva. */
export interface PartyVoteLawDTO {
  id: string;
  code: string;
  title: string;
  plainTitle: string | null;
  authorGroups: string[];
  authorType: string | null;
  status: InitiativeStatus;
  stage: InitiativeStage;
  /** A votação decisiva: a final global ou, nas leis chumbadas, a votação na generalidade. */
  vote: { date: string | null; phase: string; result: string; unanimous: boolean };
  positions: Record<string, VotePosition>;
  /** Artigo 1.º do texto entregue, quando foi possível lê-lo. */
  officialObject: OfficialObjectDTO | null;
}

export interface PartyVotesDTO extends Paginated<PartyVoteLawDTO> {
  legislature: string;
  /** Partidos escolhidos (pela ordem da bancada). */
  parties: string[];
  position: PartyVotePosition;
  outcome: PartyVoteOutcome;
  /** Leis em cada sentido de voto, dentro do estado escolhido. */
  positionCounts: Record<PartyVotePosition, number>;
  /** Leis em cada estado, dentro do sentido de voto escolhido. */
  outcomeCounts: Record<PartyVoteOutcome, number>;
  /** Data da votação mais recente considerada (a AR publica o detalhe com atraso). */
  votesUntil: string | null;
}

/** Concordância entre dois partidos: em quantas leis votaram no mesmo sentido. */
export interface PartyPairDTO {
  a: string;
  b: string;
  /** Leis em que os dois votaram (sem ausências). */
  both: number;
  /** Leis em que votaram no mesmo sentido; `favor + contra + abstencao`. */
  same: number;
  favor: number;
  contra: number;
  abstencao: number;
}

export interface PartyAgreementDTO {
  legislature: string;
  /** Partidos com deputados, pela ordem em que se sentam no hemiciclo (esquerda → direita). */
  parties: string[];
  pairs: PartyPairDTO[];
  /** Leis com votação decisiva e sentido de voto por partido publicado. */
  votedLaws: number;
  /** Dessas, as aprovadas por unanimidade. */
  unanimous: number;
  votesUntil: string | null;
}

export type SourceProvider = "ar" | "opendata" | "dre-rss" | "dre-api";

export type SyncJob = "parliament" | "dre" | "composition";

export interface SyncRunDTO {
  /** "texts" (artigo 1.º das leis) não conta para a frescura dos dados. */
  job: SyncJob | "texts";
  provider: SourceProvider | null;
  ok: boolean;
  startedAt: string;
  finishedAt: string | null;
  error: string | null;
  stats: Record<string, number>;
  dataAsOf: string | null;
  fallbackReason: string | null;
}

/** Frescura dos dados (GET /api/status). ok=false quando alguma fonte está atrasada. */
export interface StatusDTO {
  ok: boolean;
  legislature: string;
  checkedAt: string;
  running: boolean;
  jobs: Record<
    SyncJob,
    {
      ok: boolean;
      lastSuccessAt: string | null;
      ageHours: number | null;
      maxAgeHours: number;
      dataAsOf: string | null;
      lastError: string | null;
    }
  >;
}

export interface MetaDTO {
  legislature: string;
  lastRuns: SyncRunDTO[];
  lastSuccess: Partial<Record<SyncJob, SyncRunDTO>>;
  counts: { initiatives: number; diplomas: number; dreActs: number };
}

// ---------------------------------------------------------------------------
// Áreas ("O que muda para mim"): a comissão parlamentar competente de cada lei
// ---------------------------------------------------------------------------

/**
 * Área do dia a dia, definida pela comissão parlamentar que a AR indica como competente
 * para a lei. O padrão procura no nome da comissão, para continuar a funcionar quando
 * as comissões mudam de nome numa nova legislatura.
 */
export interface LawArea {
  id: string;
  label: string;
  committee: RegExp;
}

// Atenção a nomes contidos noutros: "Agricultura" contém "cultura", daí o \b.
export const LAW_AREAS: LawArea[] = [
  { id: "trabalho", label: "Trabalho e Segurança Social", committee: /trabalho|seguran[çc]a social/i },
  { id: "impostos", label: "Impostos e Orçamento", committee: /or[çc]amento|finan[çc]as/i },
  { id: "habitacao", label: "Habitação e transportes", committee: /habita[çc][ãa]o|infraestruturas|mobilidade|obras p[úu]blicas/i },
  { id: "saude", label: "Saúde", committee: /sa[úu]de/i },
  { id: "educacao", label: "Educação e ciência", committee: /educa[çc][ãa]o|ci[êe]ncia/i },
  { id: "direitos", label: "Direitos e justiça", committee: /assuntos constitucionais|direitos, liberdades/i },
  { id: "ambiente", label: "Ambiente e energia", committee: /ambiente|energia/i },
  { id: "economia", label: "Economia", committee: /economia/i },
  { id: "agricultura", label: "Agricultura e pescas", committee: /agricultura|pescas/i },
  { id: "cultura", label: "Cultura, juventude e desporto", committee: /\bcultura|juventude|desporto/i },
  { id: "estado", label: "Estado e autarquias", committee: /poder local|reforma do estado|autarqu/i },
];

/** Áreas a que pertencem as comissões indicadas (pela ordem de LAW_AREAS). */
export function areasForCommittees(names: string[]): string[] {
  return LAW_AREAS.filter((a) => names.some((n) => a.committee.test(n))).map((a) => a.id);
}

export interface LawAreaDTO {
  id: string;
  label: string;
  /** Nome oficial da comissão (ou comissões) desta área na legislatura, da mais frequente para a menos. */
  committees: string[];
  laws: ProposalOutcomeCounts;
}

export interface AreasDTO {
  legislature: string;
  areas: LawAreaDTO[];
  /** Contagens sem repetições para as áreas pedidas em ?select= (uma lei pode estar em duas áreas). */
  selection: ProposalOutcomeCounts | null;
  /** Leis de comissões que não correspondem a nenhuma área (ex.: Defesa Nacional). */
  otherCommittees: { name: string; laws: number }[];
  /** Leis ainda sem comissão competente indicada. */
  withoutCommittee: number;
}

// ---------------------------------------------------------------------------
// Utilitários
// ---------------------------------------------------------------------------

export function initiativeCode(typeCode: string, number: number | null, legislature: string): string {
  const short = INITIATIVE_TYPES[typeCode]?.short ?? typeCode;
  return `${short} ${number ?? "?"}/${legislature}`;
}

export function parlamentoInitiativeUrl(id: string): string {
  return `https://www.parlamento.pt/ActividadeParlamentar/Paginas/DetalheIniciativa.aspx?BID=${encodeURIComponent(id)}`;
}

/** Ficha pública da iniciativa no estadodalei.pt. */
export function initiativePath(id: string): string {
  return `/leis/${encodeURIComponent(id)}`;
}

/** Minúsculas sem acentos, para pesquisa. */
export function normalizeSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// ---------------------------------------------------------------------------
// Autarquias: regulamentos e planos municipais (DR, 2.ª série, Parte H)
// ---------------------------------------------------------------------------

export type MunicipalCategory = "regulamento" | "plano";
export type MunicipalPhase = "started" | "consultation" | "approved" | "corrected" | "other";
export type MunicipalKind = "new" | "amendment" | "revision" | "repeal";

export const MUNICIPAL_CATEGORIES: Record<MunicipalCategory, string> = {
  regulamento: "Regulamento",
  plano: "Plano urbanístico",
};

export interface MunicipalParticipationDTO {
  days: number;
  unit: "working" | "calendar";
  startsAt: string;
  endsAt: string;
  /** true: o fim é calculado (os feriados municipais não entram na conta). */
  estimated: boolean;
  stage: "consultation" | "preventive";
  /** Ainda dá para participar (o fim é hoje ou depois). */
  open: boolean;
}

export interface MunicipalActSummaryDTO {
  id: string;
  actType: string;
  number: string | null;
  summary: string;
  municipality: { code: string; name: string; region: string };
  date: string;
  category: MunicipalCategory;
  phase: MunicipalPhase;
  kind: MunicipalKind | null;
  participation: MunicipalParticipationDTO | null;
  drUrl: string;
}

export interface MunicipalActDetailDTO extends MunicipalActSummaryDTO {
  title: string | null;
  issuer: string | null;
  subject: string | null;
  /** A frase do edital sobre o prazo, tal como está. */
  participationSentence: string | null;
  contactEmail: string | null;
  projectUrl: string | null;
  deliberations: { body: "camara" | "assembleia"; date: string }[];
  /** Texto integral publicado no DR. */
  text: string | null;
  pdfUrl: string | null;
  /** Outras publicações do mesmo regulamento ou plano, da mais antiga para a mais recente. */
  related: MunicipalActSummaryDTO[];
}

/** Como mostrar a fase de um ato municipal, em linguagem simples. */
export function municipalPhaseLabel(phase: MunicipalPhase, kind: MunicipalKind | null, participationOpen: boolean): string {
  switch (phase) {
    case "consultation":
      return participationOpen ? "Em consulta pública" : "Esteve em consulta pública";
    case "started":
      return participationOpen ? "Aberto a sugestões" : "Procedimento iniciado";
    case "approved":
      if (kind === "repeal") return "Revogado";
      if (kind === "amendment") return "Alteração aprovada";
      if (kind === "revision") return "Revisão aprovada";
      return "Aprovado";
    case "corrected":
      return "Retificação";
    default:
      return "Publicação";
  }
}

export * from "./municipios";
