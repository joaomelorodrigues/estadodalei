/**
 * "Como votam os partidos", só com dados oficiais: escolhes um partido e vês as leis que votou
 * a favor, contra ou em que se absteve; escolhes dois ou mais e vês aquelas em que votaram
 * juntos ou divididos. Secção da página inicial, logo a seguir ao hero. Conta a
 * votação decisiva de cada lei (a mesma do balanço). A escolha fica no endereço
 * (/?partidos=PS,PSD#como-votam), para se poder partilhar.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, RotateCcw } from "lucide-react";
import {
  bySeating,
  PARTIES,
  PARTY_VOTE_OUTCOMES,
  initiativePath,
  parlamentoInitiativeUrl,
  type PartyAgreementDTO,
  type PartyVoteLawDTO,
  type PartyVoteOutcome,
  type PartyVotePosition,
  type PartyVotesDTO,
  type VotePosition,
} from "@estadodalei/shared";
import { Button } from "@/components/ui/button";
import { ProposalInfoModal, SaberMaisButton } from "@/components/ProposalInfoModal";
import { PartyChip } from "@/components/PartyChip";
import { partyMeta } from "@/data/groups";
import { shortAuthor } from "@/lib/authors";
import { formatDate } from "@/lib/format";

/* ───────────────────────── Estado e endereço ───────────────────────── */

export interface PartyVotesState {
  parties: string[];
  position: PartyVotePosition;
  outcome: PartyVoteOutcome;
}

const PAGE_SIZE = 10;

/** Âncora da secção na página inicial. */
export const PARTY_VOTES_ANCHOR = "como-votam";

/** Com um partido mostram-se todas as votações; com vários, aquelas em que votaram juntos. */
const defaultPosition = (n: number): PartyVotePosition => (n >= 2 ? "juntos" : "todas");

/** Sentidos de voto que fazem sentido para o número de partidos escolhidos. */
function positionsFor(n: number): PartyVotePosition[] {
  if (n === 0) return [];
  if (n === 1) return ["todas", "favor", "contra", "abstencao"];
  return ["juntos", "favor", "contra", "abstencao", "divididos", "todas"];
}

/** ?partidos=PS,PSD&sentido=favor&estado=aprovadas → estado (ignora o que não for válido). */
export function stateFromSearch(search: URLSearchParams, known: string[] = Object.keys(PARTIES)): PartyVotesState {
  const wanted = (search.get("partidos") ?? "").split(",").map((p) => p.trim().toLowerCase());
  const parties = bySeating(known.filter((k) => wanted.includes(k.toLowerCase())));
  const sentido = search.get("sentido") as PartyVotePosition | null;
  const estado = search.get("estado") as PartyVoteOutcome | null;
  return {
    parties,
    position: sentido && positionsFor(parties.length).includes(sentido) ? sentido : defaultPosition(parties.length),
    outcome: estado && PARTY_VOTE_OUTCOMES.includes(estado) ? estado : "todas",
  };
}

function searchFromState(s: PartyVotesState): string {
  const params = new URLSearchParams();
  if (s.parties.length) params.set("partidos", s.parties.join(","));
  if (s.parties.length && s.position !== defaultPosition(s.parties.length)) params.set("sentido", s.position);
  if (s.outcome !== "todas") params.set("estado", s.outcome);
  const text = params.toString().replace(/%2C/g, ",");
  return text ? `?${text}` : "";
}

/** Caminho na API (sem /api) da lista para um estado e página. */
export function partyVotesQuery(s: PartyVotesState, page = 1): string {
  const params = new URLSearchParams({ position: s.position, outcome: s.outcome, page: String(page), pageSize: String(PAGE_SIZE) });
  if (s.parties.length) params.set("parties", s.parties.join(","));
  return `/party-votes?${params}`;
}

/* ───────────────────────── Textos ───────────────────────── */

const partyName = (code: string) => partyMeta(code).name;

/** "PS", "PS e PSD", "PS, Livre e BE". */
function partyList(codes: string[]): string {
  const names = codes.map(partyName);
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} e ${names.at(-1)}`;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const pct = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

const POSITION_META: Record<VotePosition, { label: string; dot: string }> = {
  favor: { label: "A favor", dot: "#059669" },
  abstencao: { label: "Abstenção", dot: "#F59E0B" },
  contra: { label: "Contra", dot: "#F43F5E" },
  ausente: { label: "Ausente", dot: "#CBD5E1" },
};
const POSITION_ORDER: VotePosition[] = ["favor", "abstencao", "contra", "ausente"];

function positionLabel(p: PartyVotePosition, n: number): string {
  const together = n >= 2;
  switch (p) {
    case "todas":
      return "Todas";
    case "juntos":
      return "Juntos";
    case "divididos":
      return "Divididos";
    case "favor":
      return together ? "Juntos a favor" : "A favor";
    case "contra":
      return together ? "Juntos contra" : "Contra";
    case "abstencao":
      return together ? "Juntos na abstenção" : "Abstenção";
  }
}

const OUTCOME_LABEL: Record<PartyVoteOutcome, string> = {
  todas: "Todas",
  aprovadas: "Aprovadas",
  "em-curso": "Em discussão",
  chumbadas: "Chumbadas",
};
/** "das 143 leis aprovadas" */
const OUTCOME_SUFFIX: Record<PartyVoteOutcome, string> = {
  todas: "",
  aprovadas: " aprovadas",
  "em-curso": " em discussão",
  chumbadas: " chumbadas",
};

/* ───────────────────────── Lista de leis ───────────────────────── */

/** Autor antes do título, como no hero: "BE · …", "Governo · …". */
function titleAuthor(law: PartyVoteLawDTO): string | null {
  if (law.authorGroups.length > 0) return law.authorGroups.join(", ");
  return shortAuthor(law.authorType);
}

function VoteLine({ law, parties }: { law: PartyVoteLawDTO; parties: string[] }) {
  const groups = POSITION_ORDER.map((pos) => [pos, parties.filter((p) => law.positions[p] === pos)] as const).filter(
    ([, list]) => list.length > 0,
  );
  return (
    <dl className="flex flex-col gap-1.5 text-xs">
      {groups.map(([pos, list]) => (
        <div key={pos} className="flex flex-wrap items-center gap-1">
          <dt className="mr-0.5 inline-flex items-center gap-1.5 font-semibold text-[#4C5D85]">
            <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: POSITION_META[pos].dot }} />
            {POSITION_META[pos].label}
          </dt>
          {list.map((p) => (
            <dd key={p} className="flex">
              <PartyChip
                code={p}
                size="sm"
                colors="text-[#0A1D56]"
              />
            </dd>
          ))}
        </div>
      ))}
    </dl>
  );
}

/** Os três estados do hero: Por aprovar, Aprovada (inclui publicada) e Chumbada. */
const HERO_STATUS: Record<string, { label: string; className: string }> = {
  "em-curso": { label: "Por aprovar", className: "bg-[#135BFF] text-white" },
  aprovada: { label: "Aprovada", className: "bg-[#047857] text-white" },
  publicada: { label: "Aprovada", className: "bg-[#047857] text-white" },
  rejeitada: { label: "Chumbada", className: "bg-[#DC2626] text-white" },
  retirada: { label: "Retirada", className: "bg-[#F1F5FF] text-[#4C5D85]" },
  vetada: { label: "Vetada", className: "bg-[#F1F5FF] text-[#4C5D85]" },
};

const TITLE_TYPE = "font-editorial text-base font-semibold leading-snug break-words sm:text-lg";

/** Título da lei como no hero: duas linhas, e «ver mais» só quando o texto não cabe. */
function LawTitle({ author, title }: { author: string | null; title: string }) {
  const [open, setOpen] = useState(false);
  const [clamped, setClamped] = useState(false);
  const measureRef = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    const el = measureRef.current;
    if (!el || open) return;
    const measure = () => {
      const line = parseFloat(getComputedStyle(el).lineHeight);
      setClamped(el.scrollHeight > line * 2 + 1);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [author, title, open]);

  const text = (
    <>
      {author ? (
        <>
          <span className="text-[#135BFF]">{author}</span>
          <span className="text-[#B4C3E6]"> · </span>
        </>
      ) : null}
      {title}
    </>
  );

  return (
    <div className="relative mt-2 grid">
      <p ref={measureRef} aria-hidden className={`pointer-events-none invisible absolute inset-x-0 top-0 ${TITLE_TYPE}`}>
        {text}
      </p>
      {/* h3 a seguir ao h2 da secção. tracking-normal: os h3 levam tracking-tight (global.css), e o título tem de medir o mesmo que o <p> acima. */}
      <h3 className={`${TITLE_TYPE} tracking-normal text-foreground ${open ? "" : "line-clamp-2"}`}>{text}</h3>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={`mt-1 cursor-pointer justify-self-start text-sm font-bold text-[#135BFF] hover:underline ${
          clamped || open ? "" : "invisible"
        }`}
      >
        {open ? "ver menos" : "ver mais"}
      </button>
    </div>
  );
}

function LawItem({ law, parties }: { law: PartyVoteLawDTO; parties: string[] }) {
  const voteDate = formatDate(law.vote.date);
  const author = titleAuthor(law);
  const status = HERO_STATUS[law.status];
  const [infoOpen, setInfoOpen] = useState(false);
  return (
    <li className="h-full rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40 sm:p-5">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        {status ? (
          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${status.className}`}>
            {status.label}
          </span>
        ) : null}
        {voteDate ? <span className="text-xs text-muted-foreground">{voteDate}</span> : null}
      </div>
      <LawTitle author={author} title={law.plainTitle ?? law.title} />
      <div className="mt-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <VoteLine law={law} parties={parties} />
        <a href={initiativePath(law.id)} className="whitespace-nowrap text-xs font-medium text-primary hover:underline">
          Ver ficha
        </a>
        {law.officialObject ? null : (
          <a
            href={parlamentoInitiativeUrl(law.id)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 whitespace-nowrap text-xs font-medium text-primary hover:underline"
          >
            Ver na Assembleia da República
            <ArrowUpRight className="size-3" aria-hidden="true" />
          </a>
        )}
      </div>
      {law.officialObject ? (
        <SaberMaisButton className="mt-3" onClick={() => setInfoOpen(true)} />
      ) : null}
      {infoOpen ? (
        <ProposalInfoModal
          proposal={{
            id: law.id,
            author: author ?? "",
            plainTitle: law.plainTitle ?? law.title,
            kidTranslation: "",
            citizenSummary: "",
            beforeAfter: [],
            affectedGroups: [],
            officialLinks: { parlamentoUrl: parlamentoInitiativeUrl(law.id) },
          }}
          officialObject={law.officialObject}
          loadExplanation
          onClose={() => setInfoOpen(false)}
        />
      ) : null}
    </li>
  );
}

/* ───────────────────────── Resumo da escolha ───────────────────────── */

function Summary({ data, votedLaws }: { data: PartyVotesDTO; votedLaws: number }) {
  const { parties, positionCounts: c, outcome } = data;
  const suffix = OUTCOME_SUFFIX[outcome];

  if (parties.length === 0) {
    return (
      <>
        <p className="font-editorial text-xl font-extrabold text-[#0A1D56] sm:text-2xl">
          {plural(c.todas, "lei", "leis")}
          {suffix} {c.todas === 1 ? "foi" : "foram"} a votos
        </p>
        {outcome !== "todas" ? (
          <p className="mt-1 text-sm text-[#4C5D85]">
            De {plural(votedLaws, "lei votada", "leis votadas")} nesta legislatura.
          </p>
        ) : null}
      </>
    );
  }

  if (parties.length === 1) {
    const absent = c.todas - c.favor - c.contra - c.abstencao;
    return (
      <>
        <p className="font-editorial text-xl font-extrabold text-[#0A1D56] sm:text-2xl">
          {partyList(parties)} votou a favor de <span className="text-[#047857]">{c.favor}</span>, contra{" "}
          <span className="text-[#BE123C]">{c.contra}</span> e absteve-se em{" "}
          <span className="text-[#B45309]">{c.abstencao}</span>
        </p>
        <p className="mt-1 text-sm text-[#4C5D85]">
          Das {plural(c.todas, "lei", "leis")}
          {suffix} com o sentido de voto publicado.{absent > 0 ? ` Ausente em ${absent}.` : ""}
        </p>
      </>
    );
  }

  const voted = c.juntos + c.divididos;
  const parts = [
    c.favor ? `${c.favor} a favor` : "",
    c.contra ? `${c.contra} contra` : "",
    c.abstencao ? plural(c.abstencao, "abstenção", "abstenções") : "",
  ].filter(Boolean);
  return (
    <>
      <p className="font-editorial text-xl font-extrabold text-[#0A1D56] sm:text-2xl">
        {partyList(parties)} votaram juntos em {c.juntos} de {plural(voted, "lei", "leis")}
        {suffix} <span className="text-[#135BFF]">({pct(c.juntos, voted)}%)</span>
      </p>
      <p className="mt-1 text-sm text-[#4C5D85]">
        {parts.length ? `No mesmo sentido: ${parts.join(", ")}. ` : ""}
        Em {plural(c.divididos, "lei votaram", "leis votaram")} em sentidos diferentes.
      </p>
    </>
  );
}

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  showLabel = true,
}: {
  label: string;
  options: { id: T; text: string; count: number }[];
  value: T;
  onChange: (id: T) => void;
  showLabel?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
      {showLabel ? <span className="text-xs font-bold text-[#4C5D85]">{label}</span> : null}
      <div className="inline-flex flex-wrap rounded-2xl bg-secondary p-1 sm:rounded-full" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={value === o.id}
            onClick={() => onChange(o.id)}
            className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-bold transition-colors sm:text-sm ${
              value === o.id ? "bg-[#0A1D56] text-white" : "text-[#4C5D85] hover:text-[#0A1D56]"
            }`}
          >
            {o.text}
            <span className={`ml-1.5 font-semibold tabular-nums ${value === o.id ? "opacity-75" : ""}`}>{o.count}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ───────────────────────── Secção ───────────────────────── */

export function PartyVotes({ agreement, initial }: { agreement: PartyAgreementDTO; initial: PartyVotesDTO }) {
  const [state, setState] = useState<PartyVotesState>({
    parties: initial.parties,
    position: initial.position,
    outcome: initial.outcome,
  });
  const [data, setData] = useState<PartyVotesDTO>(initial);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const request = useRef(0);
  const mounted = useRef(false);

  const load = useCallback(async (s: PartyVotesState, page: number) => {
    const id = ++request.current;
    setLoading(true);
    setFailed(false);
    try {
      const res = await fetch(`/api${partyVotesQuery(s, page)}`);
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json()) as PartyVotesDTO;
      if (id !== request.current) return; // já há um pedido mais recente
      setData((prev) => (page === 1 ? body : { ...body, items: [...prev.items, ...body.items] }));
    } catch {
      if (id === request.current) setFailed(true);
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, []);

  // A primeira página veio do servidor; as escolhas seguintes pedem a lista e atualizam o endereço.
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    void load(state, 1);
    // Com uma escolha feita, o endereço leva diretamente a esta secção.
    const url = new URL(window.location.href);
    url.search = searchFromState(state);
    url.hash = url.search ? PARTY_VOTES_ANCHOR : "";
    window.history.replaceState(window.history.state, "", url);
  }, [state, load]);

  const choose = (next: string[]) =>
    setState((s) => {
      const parties = bySeating(next);
      const sameMode = (parties.length >= 2) === (s.parties.length >= 2);
      const keep = sameMode && positionsFor(parties.length).includes(s.position);
      return { ...s, parties, position: keep ? s.position : defaultPosition(parties.length) };
    });
  const toggle = (p: string) => choose(state.parties.includes(p) ? state.parties.filter((x) => x !== p) : [...state.parties, p]);

  const n = state.parties.length;
  const { positionCounts, outcomeCounts } = data;

  return (
    <section
      id={PARTY_VOTES_ANCHOR}
      aria-labelledby="como-votam-titulo"
      className="scroll-mt-16 bg-[#F5F8FF] text-[#0A1D56]"
    >
      <div className="mx-auto w-full max-w-6xl px-3 py-12 sm:px-6 sm:py-16 lg:px-8">
        <h2 id="como-votam-titulo" className="text-center font-editorial text-2xl font-extrabold sm:text-3xl">
          Como votam os partidos
        </h2>
        <p className="mx-auto mt-2 max-w-2xl text-center text-sm leading-relaxed text-[#4C5D85] sm:text-base">
          Escolhe um partido para ver as leis que votou a favor e contra. Escolhe dois ou mais para ver em que leis
          votaram juntos, e em quais se dividiram.
        </p>
        <section aria-label="Leis por partido" className="mt-6 min-w-0 space-y-5">
            <div className="rounded-[24px] bg-white px-4 py-5 civic-capsule sm:px-6">
              <div className="flex flex-wrap items-center justify-center gap-3">
                <div className="flex flex-wrap gap-2" role="group" aria-label="Partidos">
                  {agreement.parties.map((p) => {
                    const on = state.parties.includes(p);
                    return (
                      <label
                        key={p}
                        className={`inline-flex cursor-pointer items-center gap-2 rounded-full py-1 pl-2.5 pr-1 ring-1 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#135BFF] ${
                          on ? "bg-[#E8F0FF] ring-[#135BFF]" : "bg-white ring-[#C9D4EA] hover:ring-[#135BFF]/50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={() => toggle(p)}
                          aria-label={partyMeta(p).name}
                          className="peer sr-only"
                        />
                        <span
                          aria-hidden="true"
                          className="flex size-5 shrink-0 items-center justify-center rounded-[5px] border-2 border-[#5C6F96] bg-white text-transparent peer-checked:border-[#135BFF] peer-checked:bg-[#135BFF] peer-checked:text-white"
                        >
                          <Check className="size-3.5" strokeWidth={3} />
                        </span>
                        <PartyChip code={p} colors="bg-transparent text-[#0A1D56]" className="!py-0 !pl-0 !pr-3" />
                      </label>
                    );
                  })}
                </div>
                {n > 0 ? (
                  <button
                    type="button"
                    onClick={() => choose([])}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    <RotateCcw className="size-3" aria-hidden="true" />
                    Limpar
                  </button>
                ) : null}
              </div>
              <div className="mt-5 space-y-3 border-t border-[#E4ECFC] pt-4">
                {n > 0 ? (
                  <Segmented
                    label="Sentido de voto"
                    value={state.position}
                    onChange={(position) => setState((s) => ({ ...s, position }))}
                    options={positionsFor(n).map((id) => ({ id, text: positionLabel(id, n), count: positionCounts[id] }))}
                  />
                ) : null}
                <Segmented
                  label="Estado da lei"
                  showLabel={false}
                  value={state.outcome}
                  onChange={(outcome) => setState((s) => ({ ...s, outcome }))}
                  options={PARTY_VOTE_OUTCOMES.map((id) => ({ id, text: OUTCOME_LABEL[id], count: outcomeCounts[id] }))}
                />
              </div>
              <div aria-live="polite" className="mt-5 border-t border-[#E4ECFC] pt-4 text-center">
                <Summary data={data} votedLaws={agreement.votedLaws} />
              </div>
            </div>

            {failed ? (
              <div className="rounded-xl border border-border bg-card p-8 text-center">
                <p className="text-sm text-muted-foreground">Não foi possível carregar as leis.</p>
                <Button variant="outline" size="sm" className="mt-3" onClick={() => load(state, 1)}>
                  Tentar outra vez
                </Button>
              </div>
            ) : data.items.length === 0 && !loading ? (
              <div className="rounded-xl border border-border bg-card p-8 text-center">
                <p className="text-sm text-muted-foreground">Não há leis com esta escolha.</p>
              </div>
            ) : (
              <ul className={`grid grid-cols-1 gap-3 transition-opacity sm:grid-cols-2 ${loading && data.page === 1 ? "opacity-60" : ""}`} aria-busy={loading}>
                {data.items.map((law) => (
                  <LawItem key={law.id} law={law} parties={agreement.parties} />
                ))}
              </ul>
            )}

            {!failed && data.items.length > 0 && data.items.length < data.total ? (
              <div className="flex justify-center pt-1">
                <Button variant="outline" onClick={() => load(state, data.page + 1)} disabled={loading}>
                  {loading ? "A carregar…" : `Ver mais (${data.total - data.items.length})`}
                </Button>
              </div>
            ) : null}
        </section>
      </div>
    </section>
  );
}
