import { useMemo } from "react";
import { MUNICIPALITIES } from "@estadodalei/shared";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";

export const CONCELHO_KEY = "estadodalei:concelho";

/** Escolha do concelho na página das autarquias: guarda a escolha e abre a página desse concelho. */
export function ConcelhoPicker({ value }: { value: string }) {
  const options = useMemo<ComboboxOption[]>(() => {
    // Por distrito; Açores e Madeira no fim.
    const islands = (r: string) => (r === "Açores" || r === "Madeira" ? 1 : 0);
    const sorted = [...MUNICIPALITIES].sort(
      (a, b) => islands(a.region) - islands(b.region) || a.region.localeCompare(b.region, "pt") || a.name.localeCompare(b.name, "pt"),
    );
    return [{ value: "", label: "Todos os concelhos" }, ...sorted.map((m) => ({ value: m.code, label: m.name, group: m.region }))];
  }, []);

  return (
    <Combobox
      label="Concelho"
      options={options}
      value={value}
      searchPlaceholder="Procurar concelho"
      emptyText="Nenhum concelho com esse nome"
      onChange={(code) => {
        try {
          localStorage.setItem(CONCELHO_KEY, code);
        } catch {
          // Sem armazenamento (modo privado): só não fica guardado.
        }
        location.assign(code ? `/autarquias?concelho=${code}` : "/autarquias?concelho=");
      }}
    />
  );
}
