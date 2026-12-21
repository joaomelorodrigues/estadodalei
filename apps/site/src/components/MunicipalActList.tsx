import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  MUNICIPAL_CATEGORIES,
  municipalPhaseLabel,
  type MunicipalActDetailDTO,
  type MunicipalActSummaryDTO,
  type Paginated,
} from "@estadodalei/shared";
import { X } from "lucide-react";
import { formatDate, formatDayMonthYear } from "@/lib/format";
import { actReference, deadlineNote, suggestionMailto } from "@/lib/municipal";

interface Props {
  /** Primeira página, já vinda do servidor. */
  initial: Paginated<MunicipalActSummaryDTO>;
  /** Endereço da API para as páginas seguintes, já com os filtros (ex.: /api/municipal/open?concelho=1101). */
  endpoint: string;
  hideMunicipality?: boolean;
  emptyText: string;
}

/** Lista de regulamentos e planos: algumas de cada vez, com "Carregar mais"; cada uma abre uma janela. */
export function MunicipalActList({ initial, endpoint, hideMunicipality = false, emptyText }: Props) {
  const [items, setItems] = useState(initial.items);
  const [page, setPage] = useState(initial.page);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<MunicipalActSummaryDTO | null>(null);
  const remaining = initial.total - items.length;

  async function loadMore() {
    setLoading(true);
    setFailed(false);
    try {
      const sep = endpoint.includes("?") ? "&" : "?";
      const res = await fetch(`${endpoint}${sep}page=${page + 1}&pageSize=${initial.pageSize}`);
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json()) as Paginated<MunicipalActSummaryDTO>;
      setItems((prev) => [...prev, ...body.items.filter((i) => !prev.some((p) => p.id === i.id))]);
      setPage(body.page);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  if (!items.length) {
    return <p className="mt-4 rounded-2xl border border-border bg-card px-5 py-6 text-sm text-muted-foreground">{emptyText}</p>;
  }

  return (
    <>
      <ul className="mt-4 overflow-hidden rounded-2xl border border-border bg-card">
        {items.map((act) => (
          <Row key={act.id} act={act} hideMunicipality={hideMunicipality} onOpen={() => setOpen(act)} />
        ))}
      </ul>
      {remaining > 0 && (
        <div className="mt-4 flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={loadMore}
            disabled={loading}
            className="inline-flex cursor-pointer items-center rounded-full border border-border bg-card px-5 py-2.5 text-sm font-bold text-foreground hover:border-foreground/40 disabled:cursor-wait disabled:opacity-60"
          >
            {loading ? "A carregar…" : `Carregar mais (${remaining})`}
          </button>
          {failed && <p className="text-xs text-destructive">Não foi possível carregar. Tenta outra vez.</p>}
        </div>
      )}
      {open && <MunicipalActModal act={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function Row({ act, hideMunicipality, onOpen }: { act: MunicipalActSummaryDTO; hideMunicipality: boolean; onOpen: () => void }) {
  const open = act.participation?.open ?? false;
  return (
    <li className="border-b border-border last:border-b-0">
      <a
        href={`/autarquias/${act.id}`}
        onClick={(e) => {
          // Ctrl/Cmd-clique e o botão do meio continuam a abrir a página.
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
          e.preventDefault();
          onOpen();
        }}
        className="block px-4 py-4 transition-colors hover:bg-secondary/60 sm:px-5"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          {!hideMunicipality && (
            <>
              <span className="font-bold text-foreground">{act.municipality.name}</span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span>{MUNICIPAL_CATEGORIES[act.category]}</span>
          <span aria-hidden="true">·</span>
          <span>{formatDate(act.date)}</span>
        </div>
        <p className="mt-1 text-[15px] leading-snug font-semibold text-foreground">{act.summary}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          <PhaseBadge act={act} />
          {open && act.participation && (
            <span className="font-semibold text-foreground">
              até {formatDayMonthYear(act.participation.endsAt)}
              {act.participation.estimated && <span className="font-normal text-muted-foreground"> (estimativa)</span>}
            </span>
          )}
        </div>
      </a>
    </li>
  );
}

function PhaseBadge({ act }: { act: MunicipalActSummaryDTO }) {
  const open = act.participation?.open ?? false;
  const tone = open ? "bg-primary text-white" : act.phase === "approved" ? "bg-emerald-50 text-emerald-800" : "bg-secondary text-foreground/80";
  return <span className={`rounded-full px-2.5 py-0.5 font-bold ${tone}`}>{municipalPhaseLabel(act.phase, act.kind, open)}</span>;
}

/** O essencial de um ato, sem sair da lista. O texto integral fica no Diário da República. */
function MunicipalActModal({ act, onClose }: { act: MunicipalActSummaryDTO; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [detail, setDetail] = useState<MunicipalActDetailDTO | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/municipal/${encodeURIComponent(act.id)}?texto=0`, { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<MunicipalActDetailDTO>) : null))
      .then((body) => body && setDetail(body))
      .catch(() => {});
    return () => controller.abort();
  }, [act.id]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  const p = act.participation;
  const mailto = detail ? suggestionMailto(detail) : null;

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-6">
      <button type="button" aria-label="Fechar" className="absolute inset-0 cursor-pointer bg-[#0A1D56]/45" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="municipal-act-title"
        className="relative flex max-h-[min(88vh,40rem)] w-full max-w-xl flex-col overflow-hidden rounded-t-[28px] bg-white text-[#0A1D56] shadow-[0_24px_80px_rgba(10,29,86,0.28)] sm:rounded-[28px]"
      >
        <div className="flex items-start gap-3 border-b border-[#E4ECFC] px-5 py-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold tracking-wider text-[#135BFF] uppercase">
              {act.municipality.name} · {MUNICIPAL_CATEGORIES[act.category]}
            </p>
            <h2 id="municipal-act-title" className="mt-1 font-editorial text-xl leading-snug font-extrabold">
              {act.summary}
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            aria-label="Fechar"
            onClick={onClose}
            className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#0A1D56] hover:bg-[#F1F5FF]"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4 text-sm">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <PhaseBadge act={act} />
            <span className="text-[#4C5D85]">
              {actReference(act)}, Diário da República de {formatDayMonthYear(act.date)}
            </span>
          </div>

          {p?.open && (
            <section>
              <h3 className="text-base font-extrabold">Podes participar até {formatDayMonthYear(p.endsAt)}</h3>
              <p className="mt-1 leading-relaxed text-[#4C5D85]">{deadlineNote(p)}</p>
            </section>
          )}
          {p && !p.open && (
            <p className="text-[#4C5D85]">
              {p.stage === "preventive" ? "O período para sugestões" : "A consulta pública"} terminou a {formatDayMonthYear(p.endsAt)}
              {p.estimated && " (data estimada)"}.
            </p>
          )}

          {detail?.participationSentence && (
            <blockquote className="border-l-4 border-[#E4ECFC] pl-3 leading-relaxed text-[#0A1D56]/85">
              <span className="mb-1 block text-xs font-bold tracking-wider text-[#4C5D85] uppercase">O que diz o edital</span>
              {detail.participationSentence}
            </blockquote>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            {mailto && (
              <a href={mailto} className="inline-flex items-center rounded-full bg-[#135BFF] px-4 py-2.5 font-bold text-white hover:bg-[#0A4AE0]">
                Enviar sugestão por email
              </a>
            )}
            <a
              href={act.drUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center rounded-full border border-[#DCE5F8] px-4 py-2.5 font-bold hover:border-[#0A1D56]/40"
            >
              Ler no Diário da República
            </a>
          </div>
          {mailto && detail && (
            <p className="text-xs text-[#4C5D85]">
              O email abre no teu programa de email, dirigido a {detail.contactEmail}, o contacto que o edital indica.
            </p>
          )}
          {detail && p?.open && !detail.contactEmail && (
            <p className="text-xs text-[#4C5D85]">O edital não indica um email: vê no Diário da República como enviar as sugestões.</p>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
