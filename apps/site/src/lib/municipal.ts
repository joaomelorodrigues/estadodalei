import type { MunicipalActDetailDTO, MunicipalActSummaryDTO } from "@estadodalei/shared";
import { formatDate } from "@/lib/format";

/** "Edital n.º 1611/2026" */
export function actReference(act: Pick<MunicipalActSummaryDTO, "actType" | "number">): string {
  return `${act.actType}${act.number ? ` n.º ${act.number}` : ""}`;
}

/**
 * Email já preenchido para o contacto que o edital indica. Quem participa escreve o resto e
 * envia do seu próprio email: nada passa pelo estadodalei.pt. null quando não dá para participar.
 */
export function suggestionMailto(act: MunicipalActDetailDTO): string | null {
  if (!act.participation?.open || !act.contactEmail) return null;
  const reference = actReference(act);
  const about = act.subject ?? act.summary;
  const query = new URLSearchParams({
    subject: `Consulta pública: ${about} (${reference})`,
    body: `Exmos. Senhores,\n\nNo âmbito da consulta pública publicada no Diário da República de ${formatDate(act.date)} (${reference}), sobre "${about}", apresento as seguintes sugestões:\n\n\n\nNome:\nMorada:\n\nCom os melhores cumprimentos,\n`,
  });
  return `mailto:${act.contactEmail}?${query.toString().replace(/\+/g, "%20")}`;
}

/** Frase curta sobre o prazo, para a janela e a página. */
export function deadlineNote(p: NonNullable<MunicipalActSummaryDTO["participation"]>): string {
  const what =
    p.stage === "preventive"
      ? "A câmara está a começar a preparar este documento e aceita sugestões de qualquer pessoa."
      : "Qualquer pessoa pode ler o projeto e enviar sugestões ou críticas por escrito. A câmara tem de as analisar antes da decisão final.";
  const estimate = p.estimated
    ? ` A data é uma estimativa: contámos ${p.days} dias ${p.unit === "working" ? "úteis" : "seguidos"} a partir da publicação, e um feriado municipal pode prolongar o prazo.`
    : "";
  return what + estimate;
}
