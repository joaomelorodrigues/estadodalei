/**
 * Roteiro de um vídeo: o texto explicativo mais os factos,
 * que vêm sempre dos dados oficiais (API do estadodalei.pt) e nunca do roteiro.
 *
 * - Cenas editoriais (hook, proposal, point, compare): o texto vem do roteiro.
 * - Cenas factuais (vote, status, cta): a narração é montada a partir dos dados oficiais;
 *   o roteiro só pode acrescentar uma nota.
 */
import { STATUS_META, type InitiativeDetailDTO, type VoteDTO, type VoteSideDTO } from "@estadodalei/shared";
import { z } from "zod";
import { longDate } from "../src/format";
import type { Draft } from "../src/types";

/** Texto obrigatório: o modelo deixa-o vazio, para ser escrito. */
const text = z.string().trim().min(1, "falta escrever este texto");
/** Texto opcional: vazio conta como ausente. */
const optional = z
  .string()
  .trim()
  .optional()
  .transform((s) => s || undefined);

const SceneInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("hook"), headline: text, punch: optional, punchAt: optional, say: text }),
  z.object({ kind: z.literal("proposal"), title: optional, text, twist: optional, twistAt: optional, say: text }),
  z.object({ kind: z.literal("point"), title: text, text, ref: optional, say: text }),
  z.object({ kind: z.literal("compare"), topic: text, before: text, after: text, say: optional }),
  z.object({
    kind: z.literal("vote"),
    /** Só para corrigir à mão: substitui o título grande, a linha por baixo e/ou a narração. */
    headline: optional,
    context: optional,
    say: optional,
  }),
  z.object({
    kind: z.literal("status"),
    note: optional,
    sayAfter: optional,
    /**
     * Promulgação já anunciada pela Presidência, com a data e a nota oficial. A API do Parlamento
     * só mostra o envio para promulgação; deixa de contar assim que a lei aparece como publicada.
     */
    promulgated: z.object({ date: z.iso.date(), source: z.url() }).optional(),
  }),
  z.object({ kind: z.literal("cta"), tagline: optional, say: optional }),
]);

export const PublishedSchema = z.object({ date: z.iso.date(), instagram: z.url() });

export const RoteiroSchema = z.object({
  id: z.string(),
  /** Quando e onde foi publicado (escrito por `pnpm video:publicacoes --marcar`). Sem isto, ainda não saiu. */
  published: PublishedSchema.optional(),
  voice: z.string().default("pt-PT-RaquelNeural"),
  /** Ritmo natural da voz. Um valor positivo acelera (ex.: "+10%"). */
  rate: z.string().default("+0%"),
  /** Documento em que o texto se baseia (por omissão, o decreto ou o próprio projeto). */
  source: optional,
  /** Parágrafo extra para a legenda do post. */
  caption: optional,
  scenes: z.array(SceneInput).min(1),
});

export type Roteiro = z.output<typeof RoteiroSchema>;

/** Como se diz cada partido na narração (as siglas que a voz lê mal vão por extenso). */
export const SPOKEN: Record<string, string> = {
  PSD: "PSD",
  PS: "PS",
  CH: "Chega",
  IL: "Iniciativa Liberal",
  L: "Livre",
  PCP: "PCP",
  "CDS-PP": "CDS",
  BE: "Bloco",
  PAN: "PAN",
  JPP: "JPP",
};

/** Partido com artigo, para frases como "O que o PAN propôs". */
const WITH_ARTICLE: Record<string, string> = {
  PSD: "o PSD",
  PS: "o PS",
  CH: "o Chega",
  IL: "a Iniciativa Liberal",
  L: "o Livre",
  PCP: "o PCP",
  "CDS-PP": "o CDS",
  BE: "o Bloco",
  PAN: "o PAN",
  JPP: "o JPP",
};

const PHASE_INTRO: Record<string, string> = {
  "Votação final global": "Na votação final global",
  "Votação na generalidade": "Na primeira votação, na generalidade",
  "Votação na especialidade": "Na votação artigo a artigo",
};

const stop = (s: string) => (/[.!?…]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);
const plain = (s: string) => s.replace(/\*\*/g, "");
const listPt = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} e ${items.at(-1)}`);

/** Rótulo fiel ao que a AR publicou: grupo, contagem parcial (1-PS) ou nome do deputado. */
function sideLabel(s: VoteSideDTO): string {
  if (s.deputy) return s.deputy;
  if (s.count != null) return `${s.count}-${s.group}`;
  return s.group;
}

/** Como se diz esse rótulo. Não trata um voto parcial como o grupo inteiro. */
function spokenSide(label: string): string {
  if (SPOKEN[label]) return SPOKEN[label];
  const partial = /^(\d+)-(.+)$/.exec(label);
  if (partial) {
    const n = Number(partial[1]);
    const g = SPOKEN[partial[2]!] ?? partial[2]!;
    return n === 1 ? `um deputado do ${g}` : `${n} deputados do ${g}`;
  }
  if (label === "Ninsc") return "não inscrito";
  return label;
}

/** Quem votou neste sentido: grupos, votos parciais e deputados à parte. */
const groups = (side: VoteSideDTO[]) => [...new Set(side.map(sideLabel))];

export const isApproved = (v: Pick<VoteDTO, "result">) => /aprovad/i.test(v.result);

/** Data por extenso, com o ano só quando não é o ano corrente. */
const spokenDate = (iso: string) => longDate(iso, Number(iso.slice(0, 4)) !== new Date().getFullYear());

/** A votação numa linha, com as siglas: "Votação final global, 28 de outubro de 2026: aprovada (a favor: …)". */
export function voteSummary(v: VoteDTO): string {
  const sides = v.unanimous
    ? " por unanimidade"
    : ` (${[
        groups(v.inFavour).length ? `a favor: ${groups(v.inFavour).join(", ")}` : "",
        groups(v.against).length ? `contra: ${groups(v.against).join(", ")}` : "",
        groups(v.abstention).length ? `abstenção: ${groups(v.abstention).join(", ")}` : "",
      ]
        .filter(Boolean)
        .join("; ")})`;
  return `${v.phase}${v.date ? `, ${longDate(v.date)}` : ""}: ${isApproved(v) ? "aprovada" : "chumbada"}${sides}`;
}

function voteSay(v: VoteDTO): string {
  const intro = PHASE_INTRO[v.phase] ?? `Na ${v.phase.charAt(0).toLowerCase()}${v.phase.slice(1)}`;
  const when = v.date ? `, a ${spokenDate(v.date)}` : "";
  const outcome = isApproved(v) ? "aprovada" : "chumbada";
  if (v.unanimous) return `${intro}${when}, foi ${outcome} por unanimidade.`;
  const say = (side: VoteSideDTO[]) => listPt(groups(side).map(spokenSide));
  return [
    `${intro}${when}, foi ${outcome}.`,
    groups(v.inFavour).length ? `A favor: ${say(v.inFavour)}.` : "",
    groups(v.against).length ? `Contra: ${say(v.against)}.` : "",
    groups(v.abstention).length ? `Abstenção: ${say(v.abstention)}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * Votações que decidem a própria iniciativa (na generalidade, artigo a artigo, final global,
 * e as votações únicas das resoluções e deliberações). Tudo o resto (parecer de recurso de
 * admissibilidade, requerimentos, baixas à comissão…) é uma votação processual: o resultado
 * não diz se a iniciativa foi aprovada.
 */
const LAW_VOTE = /^votacao (na generalidade|na especialidade|final global|final$|final |global|deliberacao|novo decreto)/;
export const isLawVote = (v: Pick<VoteDTO, "phase">) => LAW_VOTE.test(norm(v.phase).trim());

/** Recurso de admissibilidade: votou-se o parecer sobre a (não) admissão, não a iniciativa. */
const isAdmissibilityVote = (v: Pick<VoteDTO, "phase">) => /admissibilidade/.test(norm(v.phase));

/** Iniciativas com nome feminino ("a proposta", "a apreciação"); as outras são masculinas ("o projeto"). */
const feminine = (ini: InitiativeDetailDTO) => /^(proposta|apreciacao)/.test(norm(ini.type));

/** Depois desta votação do recurso, a iniciativa ficou admitida? */
function admittedAfterAppeal(v: VoteDTO, ini: InitiativeDetailDTO): boolean {
  const day = (d: string | null | undefined) => d ?? "";
  const after = ini.events.filter((e) => day(e.date) >= day(v.date) && day(v.date) !== "");
  if (after.some((e) => /^admissao/.test(norm(e.phase)))) return true;
  if (after.some((e) => /^nao admissao/.test(norm(e.phase)))) return false;
  // Sem evento de admissão registado: o parecer aprovado dá razão ao recurso.
  return isApproved(v);
}

type VotePresentation = { headline?: string; context?: string; tone?: "neutral"; say?: string };

/** Título, linha de contexto e narração da cena da votação, conforme o que foi votado. */
function votePresentation(v: VoteDTO, ini: InitiativeDetailDTO): VotePresentation {
  if (isLawVote(v)) return {};
  const when = v.date ? ` a ${longDate(v.date)}` : "";
  const sides = (lead: string) => {
    if (v.unanimous) return `${lead} por unanimidade.`;
    const say = (side: VoteSideDTO[]) => listPt(groups(side).map(spokenSide));
    return [
      lead,
      groups(v.inFavour).length ? ` Votaram a favor ${say(v.inFavour)}` : "",
      groups(v.against).length ? `${groups(v.inFavour).length ? ";" : " Votaram"} contra ${say(v.against)}` : "",
      groups(v.abstention).length ? `${groups(v.inFavour).length || groups(v.against).length ? ";" : ""} com abstenção de ${say(v.abstention)}` : "",
      ".",
    ].join("");
  };

  if (isAdmissibilityVote(v)) {
    const fem = feminine(ini);
    const subject = fem ? "A proposta" : "O projeto";
    const admitted = admittedAfterAppeal(v, ini);
    const headline = admitted ? (fem ? "Admitida" : "Admitido") : fem ? "Não admitida" : "Não admitido";
    const context = `Recurso de admissibilidade ${isApproved(v) ? "aprovado" : "rejeitado"}${when}`;
    const lead = admitted
      ? `${subject} foi ${fem ? "admitida" : "admitido"} no Parlamento depois de um recurso.`
      : `O recurso de admissibilidade foi ${isApproved(v) ? "aprovado" : "rejeitado"}${v.date ? `, a ${spokenDate(v.date)}` : ""}, e ${subject.toLowerCase()} não foi ${fem ? "admitida" : "admitido"}.`;
    return { headline, context, say: sides(lead) };
  }

  // Outra votação processual (requerimento, baixa à comissão…): diz-se o que foi votado, nunca "Aprovada".
  const phase = v.phase.charAt(0).toLowerCase() + v.phase.slice(1);
  const req = /^requerimento/.test(norm(v.phase));
  const subject = req ? "O requerimento" : `A ${phase}`;
  const headline = req ? (isApproved(v) ? "Requerimento aprovado" : "Requerimento rejeitado") : "Votação intercalar";
  const context = `${v.phase}${when}${req ? "" : `: ${isApproved(v) ? "aprovada" : "rejeitada"}`}`;
  const base = `${subject} foi ${isApproved(v) ? "aprovado" : "rejeitado"}${v.date ? `, a ${spokenDate(v.date)}` : ""}`;
  const tail = " Esta votação não decidiu a iniciativa.";
  return { headline, context, tone: "neutral", say: v.unanimous ? `${base} por unanimidade.${tail}` : sides(base + ".") + tail };
}

const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Data da promulgação indicada no roteiro, enquanto os dados oficiais ainda dão a lei só como aprovada. */
function promulgatedAt(roteiro: Roteiro, ini: InitiativeDetailDTO): string | null {
  if (ini.status !== "aprovada") return null;
  const status = roteiro.scenes.find((s) => s.kind === "status");
  return status?.promulgated?.date ?? null;
}

function statusSay(ini: InitiativeDetailDTO, promulgated: string | null): string {
  const intro = "Em que estado está?";
  if (promulgated) return `${intro} Foi promulgada a ${spokenDate(promulgated)}. Falta sair em Diário da República.`;
  switch (ini.status) {
    case "aprovada": {
      const sent = ini.events.findLast((e) => /envio para promulgacao/.test(norm(e.phase)) && e.date);
      return sent?.date
        ? `${intro} A ${spokenDate(sent.date)} seguiu para o Presidente da República, que a pode promulgar ou vetar.`
        : `${intro} Já foi aprovada no Parlamento. Falta o Presidente da República, que a pode promulgar ou vetar.`;
    }
    case "publicada":
      return `${intro} Já foi publicada em Diário da República.`;
    case "rejeitada":
      return `${intro} Foi chumbada, por isso não avança.`;
    case "vetada":
      return `${intro} O Presidente da República vetou-a. O Parlamento pode alterá-la ou confirmá-la.`;
    case "retirada":
      return `${intro} Os autores retiraram-na.`;
    case "em-curso":
      if (ini.stage === "votacao-final") return `${intro} Já foi discutida artigo a artigo. Falta a votação final global.`;
      if (ini.stage === "especialidade")
        return `${intro} Já passou na generalidade e está a ser discutida artigo a artigo. Ainda falta a votação final global.`;
      return `${intro} Ainda está no início: falta ser votada no Parlamento.`;
  }
}

/** "O que o PAN propôs", "O que o Governo propôs", "O que os cidadãos propuseram"… */
function proposalTitle(ini: InitiativeDetailDTO): string {
  const g = ini.authorGroups;
  if (g.length === 1) return `O que ${WITH_ARTICLE[g[0]!] ?? g[0]} propôs`;
  if (g.length > 1) return `O que propuseram ${listPt(g.map((x) => SPOKEN[x] ?? x))}`;
  if (ini.authorType === "Governo") return "O que o Governo propôs";
  if (ini.authorType === "Cidadãos") return "O que os cidadãos propuseram";
  return "A proposta inicial";
}

/** Documento em que o vídeo se baseia: o decreto aprovado, se existir; senão, a iniciativa. */
export function defaultSource(ini: InitiativeDetailDTO): string {
  const d = ini.diplomas[0];
  if (d?.number) return `${d.type} n.º ${d.number}/${ini.legislature}`;
  return `${ini.type} ${ini.code}`;
}

/** Junta o roteiro com os factos oficiais. */
export function buildScenes(roteiro: Roteiro, ini: InitiativeDetailDTO): Draft[] {
  const points = roteiro.scenes.filter((s) => s.kind === "point").length;
  const compares = roteiro.scenes.filter((s) => s.kind === "compare").length;
  let point = 0;
  let compare = 0;
  const out: Draft[] = [];

  for (const s of roteiro.scenes) {
    switch (s.kind) {
      case "hook":
        out.push({ kind: "hook", headline: s.headline, punch: s.punch ?? null, punchAt: s.punchAt ?? null, say: s.say });
        break;
      case "proposal":
        out.push({
          kind: "proposal",
          title: s.title ?? proposalTitle(ini),
          text: s.text,
          authors: ini.authorGroups,
          meta: [
            ini.enteredAt ? `Entrou no Parlamento a ${longDate(ini.enteredAt)}` : "",
            ini.status === "rejeitada" && (ini.keyVote?.date ?? ini.lastEvent?.date)
              ? `Chumbada a ${longDate((ini.keyVote?.date ?? ini.lastEvent?.date)!)}`
              : "",
          ]
            .filter(Boolean)
            .join(" · "),
          twist: s.twist ?? (ini.status === "rejeitada" ? "Foi chumbada. Não avança." : null),
          twistAt: s.twistAt ?? (ini.status === "rejeitada" ? "chumbada" : null),
          say: s.say,
        });
        break;
      case "point":
        out.push({ kind: "point", index: ++point, total: points, title: s.title, text: s.text, ref: s.ref ?? null, say: s.say });
        break;
      case "compare":
        out.push({
          kind: "compare",
          index: ++compare,
          total: compares,
          topic: s.topic,
          before: s.before,
          after: s.after,
          say: s.say ?? `${stop(plain(s.topic))} Antes: ${stop(s.before)} Depois: ${stop(s.after)}`,
        });
        break;
      case "vote": {
        const v = ini.keyVote;
        if (!v) {
          console.warn(`  ${ini.id}: ainda não há votação decisiva; a cena da votação fica de fora.`);
          break;
        }
        const pres = votePresentation(v, ini);
        const headline = s.headline ?? pres.headline;
        const context = s.context ?? pres.context;
        out.push({
          kind: "vote",
          phase: v.phase,
          date: v.date,
          approved: isApproved(v),
          unanimous: v.unanimous,
          inFavour: groups(v.inFavour),
          against: groups(v.against),
          abstention: groups(v.abstention),
          spoken: {
            ...SPOKEN,
            ...Object.fromEntries(
              [...groups(v.inFavour), ...groups(v.against), ...groups(v.abstention)].map((l) => [l, spokenSide(l)]),
            ),
          },
          ...(headline ? { headline } : {}),
          ...(context ? { context } : {}),
          ...(pres.tone ? { tone: pres.tone } : {}),
          say: s.say ?? pres.say ?? voteSay(v),
        });
        break;
      }
      case "status": {
        const promulgated = promulgatedAt(roteiro, ini);
        out.push({
          kind: "status",
          stage: promulgated ? "publicacao" : ini.stage,
          status: ini.status,
          detail: promulgated
            ? `Promulgada a ${longDate(promulgated)}. Falta publicar.`
            : ini.lastEvent?.date ? `${ini.lastEvent.phase} · ${longDate(ini.lastEvent.date)}` : null,
          note: s.note ?? null,
          say: [statusSay(ini, promulgated), s.sayAfter].filter(Boolean).join(" "),
        });
        break;
      }
      case "cta":
        out.push({
          kind: "cta",
          tagline: s.tagline ?? (ini.status === "rejeitada" ? "Foi chumbada. Não avança." : "Em que estado está cada lei."),
          action: "Segue para mais leis →",
          footer: "Dados oficiais da Assembleia da República",
          say: s.say ?? (ini.status === "rejeitada"
            ? "Segue o Estado da Lei para saberes o que foi aprovado e o que foi chumbado."
            : "Segue o Estado da Lei para saberes em que estado está cada lei."),
        });
        break;
    }
  }
  return out;
}

/**
 * Roteiro automático a partir da explicação revista da iniciativa (campo `explanation`,
 * que a API só devolve depois de aprovada). É o caminho para gerar vídeos em massa.
 */
export function roteiroFromExplanation(ini: InitiativeDetailDTO): Roteiro | null {
  const e = ini.explanation;
  if (!e) return null;
  const compares = e.beforeAfter.slice(0, 3).map((b) => ({ kind: "compare" as const, topic: b.topic, before: b.before, after: b.after }));
  return RoteiroSchema.parse({
    id: ini.id,
    scenes: [
      { kind: "hook", headline: e.plainTitle, say: e.shortHook ? `${stop(e.plainTitle)} ${stop(e.shortHook)}` : stop(e.plainTitle) },
      ...(compares.length ? compares : [{ kind: "point", title: "O que muda", text: e.summary, say: e.summary }]),
      { kind: "vote" },
      { kind: "status" },
      { kind: "cta" },
    ],
  });
}

/**
 * Modelo de roteiro para uma lei (o template): a estrutura do vídeo com os textos por escrever
 * e, em `official`, os factos e as ligações para os documentos, só para consulta de quem escreve.
 * `official` e as chaves `_dica` são ignoradas no render.
 */
export function roteiroTemplate(ini: InitiativeDetailDTO) {
  const approved = ini.diplomas.find((d) => d.textUrl);
  return {
    id: ini.id,
    voice: "pt-PT-RaquelNeural",
    rate: "+0%",
    source: approved?.number ? `${approved.type} n.º ${approved.number}/${ini.legislature}` : "",
    caption: "",
    official: {
      code: ini.code,
      title: ini.title,
      authors: ini.authorGroups.length ? ini.authorGroups.join(", ") : (ini.authorType ?? ""),
      status: `${STATUS_META[ini.status].label}${ini.lastEvent?.date ? ` (${ini.lastEvent.phase}, ${longDate(ini.lastEvent.date)})` : ""}`,
      vote: ini.keyVote ? voteSummary(ini.keyVote) : "ainda sem votação",
      article1: ini.officialObject ? `${ini.officialObject.article}: ${ini.officialObject.text}` : "",
      initialText: ini.textUrl ?? "",
      approvedText: approved?.textUrl ?? "",
      parlamento: ini.parlamentoUrl,
    },
    scenes: [
      {
        _dica: "Abertura (até 4 s): uma pergunta ou um facto que prenda. **Palavras** entre asteriscos levam marca-texto. punch é a resposta curta, que entra quando a voz diz punchAt.",
        kind: "hook",
        headline: "",
        punch: "",
        punchAt: "",
        say: "",
      },
      {
        _dica: "O que os autores propuseram (o título é automático). Se o texto final mudou, twist diz o que mudou e o texto proposto é riscado quando a voz diz twistAt. Apaga esta cena se não fizer falta.",
        kind: "proposal",
        text: "",
        twist: "",
        twistAt: "",
        say: "",
      },
      ...[1, 2, 3].map(() => ({
        _dica: "Uma mudança concreta, confirmada no texto aprovado; ref é o artigo. Entre 2 e 4 pontos.",
        kind: "point",
        title: "",
        text: "",
        ref: "",
        say: "",
      })),
      { _dica: "Automático: a votação decisiva, a partir dos dados oficiais.", kind: "vote" },
      { _dica: "Automático: a fase atual. note e sayAfter: o que acontece a seguir (ex.: quando entra em vigor).", kind: "status", note: "", sayAfter: "" },
      { _dica: "Automático: o fecho com o endereço do site.", kind: "cta" },
    ],
  };
}

/** Texto para a legenda do post no Instagram: o gancho e os factos, com a fonte oficial. */
export function instagramCaption(ini: InitiativeDetailDTO, roteiro: Roteiro, drafts: Draft[]): string {
  const hook = drafts.find((d) => d.kind === "hook");
  const promulgated = promulgatedAt(roteiro, ini);
  const lines: string[] = [];
  if (hook?.kind === "hook") lines.push([plain(hook.headline), hook.punch].filter(Boolean).join(" "), "");
  if (roteiro.caption) lines.push(roteiro.caption, "");
  lines.push(`${ini.code}: ${ini.title}`);
  if (ini.keyVote) lines.push(`${voteSummary(ini.keyVote)}.`);
  lines.push(
    promulgated
      ? `Estado: Promulgada a ${longDate(promulgated)}; falta a publicação em Diário da República.`
      : `Estado: ${STATUS_META[ini.status].label}${ini.lastEvent?.date ? ` (${ini.lastEvent.phase}, ${longDate(ini.lastEvent.date)})` : ""}.`,
    `Texto: ${roteiro.source ?? defaultSource(ini)}.`,
    "",
    `Fonte oficial: ${ini.parlamentoUrl}`,
    "Acompanha todas as leis em estadodalei.pt",
    "",
    "#estadodalei #leis #parlamento #assembleiadarepublica #portugal",
  );
  return lines.join("\n");
}
