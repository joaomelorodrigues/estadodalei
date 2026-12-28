import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type React from "react";
import { initiativePath, type InitiativeSummaryDTO, type OfficialObjectDTO, type Paginated } from "@estadodalei/shared";
import type { HeroProposal } from "@/data/types";
import { OfficialObjectQuote } from "@/components/OfficialObject";
import { toHeroProposal, toProposal } from "@/lib/adapt";
import { shortAuthor } from "@/lib/authors";
import { X } from "lucide-react";

/** O que a janela mostra. O hero já traz tudo; uma lista pode trazer só o título e o artigo. */
type ProposalInfo = Pick<
  HeroProposal,
  "id" | "author" | "plainTitle" | "kidTranslation" | "citizenSummary" | "beforeAfter" | "affectedGroups"
> & { officialLinks: { parlamentoUrl: string } };

interface ProposalInfoModalProps {
  proposal: ProposalInfo;
  onClose: () => void;
  /** Artigo 1.º já conhecido (as listas trazem-no). A janela mostra-o de imediato. */
  officialObject?: OfficialObjectDTO | null;
  /** A lista não traz a explicação revista; ao abrir, pede-se o resto da lei. */
  loadExplanation?: boolean;
}

/** O mesmo botão do hero, usado também nas listas que abrem esta janela. */
export function SaberMaisButton({
  children = "saber mais",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex cursor-pointer items-center rounded-full bg-[#135BFF] px-5 py-2 text-sm font-bold text-white shadow-[0_8px_20px_rgba(19,91,255,0.28)] hover:bg-[#0A4AE0] short:py-1.5 ${className}`}
    >
      {children}
    </button>
  );
}

/** Explicação da lei por cima do hemiciclo, sem sair da página. */
export const ProposalInfoModal: React.FC<ProposalInfoModalProps> = (props) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [loaded, setLoaded] = useState<ProposalInfo | null>(null);
  const shown = loaded ?? props.proposal;
  const author = shortAuthor(shown.author);
  const clearText = shown.kidTranslation.trim() || shown.citizenSummary.trim();
  // O artigo 1.º só é pedido quando a janela abre: as props do hero ficam leves (LCP).
  const [official, setOfficial] = useState<OfficialObjectDTO | null>(props.officialObject ?? null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/initiatives?ids=${encodeURIComponent(props.proposal.id)}&pageSize=1`, { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<Paginated<InitiativeSummaryDTO>>) : null))
      .then((body) => {
        const item = body?.items[0];
        if (!item) return;
        if (item.officialObject) setOfficial(item.officialObject);
        if (props.loadExplanation) setLoaded(toHeroProposal(toProposal(item)));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [props.proposal.id, props.loadExplanation]);

  useEffect(() => {
    closeRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") props.onClose();
    }
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [props.onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-6">
      <button type="button" aria-label="Fechar" className="absolute inset-0 cursor-pointer bg-[#0A1D56]/45" onClick={props.onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="proposal-info-title"
        className="relative flex max-h-[min(88vh,40rem)] w-full max-w-xl flex-col overflow-hidden rounded-t-[28px] bg-white text-[#0A1D56] shadow-[0_24px_80px_rgba(10,29,86,0.28)] sm:rounded-[28px]"
      >
        <div className="flex items-start gap-3 border-b border-[#E4ECFC] px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 id="proposal-info-title" className="font-editorial text-xl leading-snug font-extrabold">
              {author ? (
                <>
                  <span className="text-[#135BFF]">{author}</span>
                  <span className="text-[#B4C3E6]"> · </span>
                </>
              ) : null}
              {shown.plainTitle}
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            aria-label="Fechar"
            onClick={props.onClose}
            className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#0A1D56] hover:bg-[#F1F5FF]"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto px-5 py-4">
          {clearText ? (
            <section>
              <h3 className="text-xs font-bold tracking-wider text-[#135BFF] uppercase">Em português claro</h3>
              <p className="mt-1.5 text-sm leading-relaxed">{clearText}</p>
            </section>
          ) : null}

          {official ? (
            <section aria-label="O que diz a lei">
              <OfficialObjectQuote value={official} />
            </section>
          ) : null}

          {shown.beforeAfter.length > 0 ? (
            <section>
              <h3 className="text-xs font-bold tracking-wider text-[#135BFF] uppercase">O que muda</h3>
              <ul className="mt-2 space-y-2">
                {shown.beforeAfter.map((item) => (
                  <li key={item.topic} className="rounded-2xl bg-[#FAFBFD] px-3 py-2.5">
                    <p className="text-sm font-bold">{item.topic}</p>
                    <p className="mt-1 text-[13px] leading-snug text-[#4C5D85]">{item.before}</p>
                    <p className="mt-1 text-[13px] leading-snug font-semibold">{item.after}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {shown.affectedGroups.length > 0 ? (
            <section>
              <h3 className="text-xs font-bold tracking-wider text-[#135BFF] uppercase">Quem muda</h3>
              <ul className="mt-2 space-y-2">
                {shown.affectedGroups.map((group) => (
                  <li key={group.groupId}>
                    <p className="text-sm font-bold">{group.label}</p>
                    <p className="text-[13px] leading-snug text-[#4C5D85]">{group.consequence}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <p className="flex flex-wrap gap-x-4 gap-y-2">
            <a href={initiativePath(shown.id)} className="inline-flex text-sm font-bold text-[#135BFF] hover:underline">
              Ver ficha completa
            </a>
            <a
              href={shown.officialLinks.parlamentoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex text-sm font-bold text-[#135BFF] hover:underline"
            >
              Ver no Parlamento
            </a>
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
};
