/**
 * Diário da República: a API interna que o próprio site diariodarepublica.pt usa (OutSystems).
 *
 * Não é uma API pública nem documentada. Cada pedido leva a versão do módulo e a versão da ação;
 * quando o DR publica uma nova versão do site, as antigas deixam de dar dados (resposta com
 * `hasApiVersionChanged`). Por isso as versões são descobertas a partir dos scripts do próprio site
 * e descobertas de novo quando deixam de servir.
 *
 * Três ações:
 *  - edições publicadas numa data (calendário da página inicial);
 *  - atos de uma edição, com emissor, tipo e sumário;
 *  - detalhe de um ato, com o texto integral e o endereço do PDF.
 */
import { config } from "../config.js";
import { logger } from "../logger.js";
import { HttpError, fetchJson } from "./http.js";

const log = logger("dr-api");

const BASE = "https://diariodarepublica.pt/dr/";
/** Token CSRF fixo que o OutSystems usa para visitantes sem sessão. */
const ANONYMOUS_CSRF = "T6C+9iB49TLra4jEsMeSckDMNhQ=";

interface ActionDef {
  path: string;
  viewName: string;
  /** Script do site onde está a versão da ação. */
  script: string;
}

const ACTIONS = {
  editionsByDate: {
    path: "screenservices/dr/Home/home/DataActionGetDRByDataCalendarioAndCheckUserLog",
    viewName: "Home.home",
    script: "/dr/scripts/dr.Home.home.mvc.js",
  },
  editionActs: {
    path: "screenservices/dr/Legislacao_Conteudos/Conteudo_Det_Diario/DataActionGetDadosAndApplicationSettings",
    viewName: "Legislacao_Conteudos.Conteudo_Detalhe",
    script: "/dr/scripts/dr.Legislacao_Conteudos.Conteudo_Det_Diario.mvc.js",
  },
  actDetail: {
    path: "screenservices/dr/Legislacao_Conteudos/Conteudo_Detalhe/DataActionGetAllConteudoDetalheData",
    viewName: "Legislacao_Conteudos.Conteudo_Detalhe",
    script: "/dr/scripts/dr.Legislacao_Conteudos.Conteudo_Detalhe.mvc.js",
  },
} satisfies Record<string, ActionDef>;

type ActionName = keyof typeof ACTIONS;

interface Versions {
  moduleVersion: string;
  api: Record<ActionName, string>;
}

let versions: Versions | null = null;

/** Lê a versão do módulo e, de cada script, a versão da ação que nos interessa. */
async function discoverVersions(): Promise<Versions> {
  const info = await fetchJson<{ manifest: { versionToken: string; urlVersions: Record<string, string> } }>(
    `${BASE}moduleservices/moduleinfo`,
  );
  const { versionToken, urlVersions } = info.manifest;
  const api = {} as Record<ActionName, string>;
  for (const [name, def] of Object.entries(ACTIONS) as [ActionName, ActionDef][]) {
    const res = await fetch(`https://diariodarepublica.pt${def.script}${urlVersions[def.script] ?? ""}`, {
      headers: { "User-Agent": config.SYNC_USER_AGENT },
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new HttpError(`HTTP ${res.status}`, res.status, def.script);
    const js = await res.text();
    const escaped = def.path.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
    const version = new RegExp(`"${escaped}",\\s*"([^"]+)"`).exec(js)?.[1];
    if (!version) throw new Error(`DR: versão da ação ${name} não encontrada em ${def.script}`);
    api[name] = version;
  }
  log.info(`versões do site do DR: módulo ${versionToken}`);
  return { moduleVersion: versionToken, api };
}

interface OsResponse<T> {
  versionInfo?: { hasModuleVersionChanged?: boolean; hasApiVersionChanged?: boolean };
  data?: T;
}

async function post<T>(action: ActionName, body: { screenData: unknown; clientVariables?: unknown }): Promise<T> {
  for (let attempt = 1; attempt <= 2; attempt++) {
    versions ??= await discoverVersions();
    const def = ACTIONS[action];
    const res = await fetch(BASE + def.path, {
      method: "POST",
      headers: {
        "User-Agent": config.SYNC_USER_AGENT,
        Accept: "application/json",
        "Content-Type": "application/json; charset=UTF-8",
        "X-CSRFToken": ANONYMOUS_CSRF,
      },
      body: JSON.stringify({
        versionInfo: { moduleVersion: versions.moduleVersion, apiVersion: versions.api[action] },
        viewName: def.viewName,
        ...body,
      }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new HttpError(`HTTP ${res.status}`, res.status, def.path);
    const json = (await res.json()) as OsResponse<T>;
    const stale = json.versionInfo?.hasApiVersionChanged || json.versionInfo?.hasModuleVersionChanged;
    if (!stale && json.data && Object.keys(json.data).length > 0) return json.data;
    // O site do DR mudou de versão: descobrir as novas e tentar outra vez.
    versions = null;
    if (attempt === 2) throw new Error(`DR: a ação ${action} não devolveu dados (versão do site mudou?)`);
  }
  throw new Error("inalcançável");
}

// --- Edições de uma data ---------------------------------------------------------------

export interface DrEdition {
  id: string;
  title: string;
  number: string;
  date: string;
  serie: "I" | "II";
}

/** Edições (e suplementos) publicadas numa data (YYYY-MM-DD). */
export async function fetchEditions(date: string): Promise<DrEdition[]> {
  const data = await post<{ Json_Out: string }>("editionsByDate", {
    screenData: { variables: { DataPublicacaoDRToShow: date } },
    clientVariables: { Data: date },
  });
  const parsed = JSON.parse(data.Json_Out) as {
    hits?: { hits?: { _source: { conteudoTitle: string; dataPublicacao: string; dbId: number; numero: string } }[] };
  };
  return (parsed.hits?.hits ?? [])
    .map(({ _source: s }) => ({
      id: String(s.dbId),
      title: s.conteudoTitle,
      number: s.numero,
      date: s.dataPublicacao,
      serie: /Série II\b/.test(s.conteudoTitle) ? ("II" as const) : ("I" as const),
    }))
    .filter((e) => e.date === date);
}

// --- Atos de uma edição -------------------------------------------------------------------

export interface DrListedAct {
  id: string;
  title: string;
  actType: string;
  number: string;
  issuer: string;
  summary: string;
  /** Caminho no site do DR, ex.: /dr/detalhe/edital/1611-2026-1206586567 */
  path: string;
}

interface RawListedAct {
  Titulo: string;
  Emissor: string;
  Sumario: string;
  DiplomaLegisId: string;
  TipoDiploma: string;
  Numero: string;
  LinkSitemap: string;
}

export async function fetchEditionActs(editionId: string): Promise<DrListedAct[]> {
  const data = await post<{ DetalheConteudo?: { List?: RawListedAct[] } }>("editionActs", {
    screenData: {
      variables: {
        DiarioId: editionId,
        DiarioIdAux: editionId,
        _diarioIdInDataFetchStatus: 1,
        ParteId: "0",
        ParteIdAux: "0",
        _parteIdInDataFetchStatus: 1,
        IsSerieI: false,
        _isSerieIInDataFetchStatus: 1,
        StartIndex: 0,
        MaxRecords: 25,
        IsFinished: false,
        SumarioCompleto: false,
      },
    },
  });
  return (data.DetalheConteudo?.List ?? [])
    .filter((a) => a.DiplomaLegisId && a.DiplomaLegisId !== "0")
    .map((a) => ({
      id: a.DiplomaLegisId,
      title: a.Titulo.trim(),
      actType: a.TipoDiploma.trim(),
      number: a.Numero.trim(),
      issuer: a.Emissor.trim(),
      summary: a.Sumario.replace(/\s+/g, " ").trim(),
      path: a.LinkSitemap,
    }));
}

// --- Detalhe de um ato ---------------------------------------------------------------------

export interface DrActDetail {
  id: string;
  title: string;
  issuer: string;
  summary: string;
  /** Texto integral, em texto simples, com parágrafos separados por linhas em branco. */
  text: string;
  date: string;
  publication: string;
  pdfUrl: string | null;
  actType: string;
  number: string;
}

/** `path` como vem na lista da edição: /dr/detalhe/<tipo>/<chave>. */
export async function fetchActDetail(path: string): Promise<DrActDetail> {
  const m = /\/detalhe\/([^/]+)\/([^/?#]+)/.exec(path);
  if (!m) throw new Error(`DR: caminho de ato inesperado: ${path}`);
  const data = await post<{ DetalheConteudo?: Record<string, unknown> }>("actDetail", {
    screenData: {
      variables: {
        Tipo: m[1],
        _tipoInDataFetchStatus: 1,
        Key: m[2],
        _keyInDataFetchStatus: 1,
        ParteId: "",
        _parteIdInDataFetchStatus: 1,
      },
    },
  });
  const d = data.DetalheConteudo as
    | {
        Id: string;
        Titulo: string;
        Emissor: string;
        Sumario: string;
        Texto: string;
        DataPublicacao: string;
        Publicacao: string;
        URL_PDF: string;
        TipoDiploma: string;
        Numero: string;
      }
    | undefined;
  if (!d?.Id || d.Id === "0") throw new Error(`DR: ato sem dados: ${path}`);
  return {
    id: d.Id,
    title: d.Titulo.trim(),
    issuer: d.Emissor.trim(),
    summary: d.Sumario.replace(/\s+/g, " ").trim(),
    text: d.Texto.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim(),
    date: d.DataPublicacao,
    publication: d.Publicacao.trim(),
    pdfUrl: d.URL_PDF || null,
    actType: d.TipoDiploma.trim(),
    number: d.Numero.trim(),
  };
}

export function drUrl(path: string): string {
  return new URL(path, "https://diariodarepublica.pt").toString();
}
