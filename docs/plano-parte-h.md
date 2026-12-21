# Plano: autarquias (DR, 2.ª série, Parte H) e consultas públicas

Decidido a 2026-12-21.

- Só **municípios** (as freguesias ficam para depois).
- Alertas por **RSS por concelho** (sem emails guardados).
- Só **autarquias** (o ConsultaLEX e o Participa.gov ficam de fora).
- UI simples, no estilo do resto do site, sem efeitos.

## O que entra

Só os **regulamentos municipais e os planos territoriais** (PDM, planos de urbanização e de pormenor), com as respetivas
consultas e discussões públicas. Os concursos, as contratações, as nomeações e os loteamentos ficam de fora.

Fases de cada ato:

| Fase | Quando |
|---|---|
| `consultation` | Projeto em consulta ou discussão pública |
| `approved` | Regulamento ou plano aprovado e publicado |
| `amended` | Alteração a um regulamento ou plano existente |
| `corrected` | Declaração de retificação |
| `other` | Outros atos sobre regulamentos ou planos (ex.: abertura do procedimento) |

## Fases de trabalho

0. **Experiência.** Obter o texto integral de cada ato sem browser e medir quantos atos por dia ficam.
1. **Recolha.** Ler o feed da Parte H, identificar o município (lista dos 308 em `packages/shared`), classificar por
   regras fixas, ler o texto, guardar o original em `rawStore` e tirar dele o prazo, o email de contacto e a data da
   deliberação. Coleção `municipalacts`, job `municipal` na sincronização.
2. **API e site.** `GET /api/municipal`, `GET /api/municipal/:id`, RSS por concelho, página `/autarquias`
   (consultas abertas primeiro) e página de cada ato com o botão "Enviar sugestão" (`mailto:` para o contacto oficial).
3. **Alertas.** RSS por concelho. Email ou notificações ficam para mais tarde.

## Riscos

- **Prazo em dias úteis:** os feriados municipais variam. Mostra-se "termina por volta de dd/mm" ao lado da frase do
  edital tal como está.
- **Juntar as fases do mesmo regulamento** pelo nome pode falhar: na dúvida, o ato fica solto.
- **Histórico:** o feed só tem os atos do dia, por isso o histórico acumula-se a partir do arranque.
- **Editais sem email:** não se mostra o botão; fica o link para o edital.
