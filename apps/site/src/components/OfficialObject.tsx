import type { OfficialObjectDTO } from "@estadodalei/shared";
import { ArrowUpRight, ChevronDown } from "lucide-react";

/**
 * O artigo 1.º ("Objeto"), ou o artigo único, do texto entregue na AR, citado tal como está. É texto oficial lido
 * do documento, não uma explicação nossa; por isso aparece entre aspas e com a fonte.
 */
export function OfficialObjectQuote({ value }: { value: OfficialObjectDTO }) {
  return (
    <figure>
      <blockquote className="border-l-2 border-[#C9D6F5] pl-3 text-[13px] leading-relaxed text-foreground">
        “{value.text}”
      </blockquote>
      <figcaption className="mt-1.5 text-xs leading-snug text-muted-foreground">
        {value.article}
        {value.heading ? ` (${value.heading})` : ""} do texto entregue na Assembleia. A versão aprovada pode
        ter mudado.{" "}
        <a
          href={value.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-0.5 font-medium whitespace-nowrap text-primary hover:underline"
        >
          Texto completo
          <ArrowUpRight className="size-3" aria-hidden="true" />
        </a>
      </figcaption>
    </figure>
  );
}

/** Nas listas: fechado por omissão (nativo, sem JS e sem mexer no layout ao carregar). */
export function OfficialObjectDisclosure({ value }: { value: OfficialObjectDTO | null | undefined }) {
  if (!value) return null;
  return (
    <details className="group mt-2">
      <summary className="inline-flex min-h-6 cursor-pointer list-none items-center gap-1 text-xs font-medium text-primary hover:underline [&::-webkit-details-marker]:hidden">
        O que diz a lei
        <ChevronDown className="size-3 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="mt-1.5">
        <OfficialObjectQuote value={value} />
      </div>
    </details>
  );
}
