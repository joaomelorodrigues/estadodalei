/**
 * Capturas do site publicado, em formato de telemóvel, para o vídeo de apresentação.
 * Usa o Chrome que vem com o Remotion, comandado pelo protocolo de depuração (CDP).
 */
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ensureBrowser } from "@remotion/renderer";

/** Ecrã de um telemóvel comum (em píxeis CSS) e densidade das capturas. */
const VIEWPORT = { width: 430, height: 932, scale: 2.5 };
const USER_AGENT =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

type Rect = { x: number; y: number; width: number; height: number };

export type Capture = {
  /** Nome do ficheiro, sem extensão. */
  name: string;
  /** Caminho no site (ex.: "/para-mim"). */
  path: string;
  /**
   * Expressão avaliada na página depois de carregada: pode fazer scroll e devolve a zona a
   * capturar, em píxeis CSS a contar do topo da página.
   */
  region: string;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Fecha o aviso de cookies, para não tapar a página. */
const DISMISS_COOKIES = `[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Rejeitar")?.click()`;

/**
 * Captura cada zona para `<dir>/<name>.png` e devolve o tamanho de cada imagem (em píxeis).
 */
export async function captureSite(site: string, dir: string, captures: Capture[]) {
  const browser = await ensureBrowser();
  if (browser.type !== "local-puppeteer-browser" && browser.type !== "user-defined-path") throw new Error("Não encontrei o Chrome do Remotion.");
  const profile = mkdtempSync(path.join(tmpdir(), "estadodalei-capturas-"));
  const chrome = spawn(
    browser.path,
    [
      "--headless=new",
      "--no-sandbox",
      "--no-zygote",
      "--single-process",
      "--enable-unsafe-swiftshader",
      "--hide-scrollbars",
      "--no-first-run",
      "--mute-audio",
      "--disable-background-timer-throttling",
      "--disable-renderer-backgrounding",
      `--user-data-dir=${profile}`,
      "--remote-debugging-port=0",
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  try {
    const cdp = await connect(profile);
    await cdp.send("Page.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: VIEWPORT.width, height: VIEWPORT.height, deviceScaleFactor: VIEWPORT.scale, mobile: true });
    await cdp.send("Emulation.setUserAgentOverride", { userAgent: USER_AGENT });

    const out: Record<string, { width: number; height: number }> = {};
    for (const c of captures) {
      await cdp.send("Page.navigate", { url: new URL(c.path, site).href });
      for (let i = 0; i < 60; i++) {
        await sleep(250);
        if ((await cdp.evaluate<string>("document.readyState")) === "complete") break;
      }
      await sleep(3000); // hidratação dos componentes e primeiras animações
      await cdp.evaluate(DISMISS_COOKIES);
      await sleep(600);
      const rect = await cdp.evaluate<Rect>(c.region);
      if (!rect || !(rect.width > 0 && rect.height > 0)) throw new Error(`Não encontrei a zona a capturar em ${c.path} (${c.name}).`);
      await sleep(1500);
      const shot = await cdp.send<{ data: string }>("Page.captureScreenshot", { format: "png", clip: { ...rect, scale: 1 } });
      writeFileSync(path.join(dir, `${c.name}.png`), Buffer.from(shot.data, "base64"));
      out[c.name] = { width: Math.round(rect.width * VIEWPORT.scale), height: Math.round(rect.height * VIEWPORT.scale) };
    }
    cdp.close();
    return out;
  } finally {
    chrome.kill();
    rmSync(profile, { recursive: true, force: true });
  }
}

/** Liga-se ao separador aberto do Chrome (o porto fica escrito no perfil quando arranca). */
async function connect(profile: string) {
  let wsUrl: string | undefined;
  for (let i = 0; i < 100 && !wsUrl; i++) {
    await sleep(100);
    try {
      const port = readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0];
      const targets = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
      wsUrl = targets.find((t) => t.type === "page")?.webSocketDebuggerUrl;
    } catch {
      // ainda a arrancar
    }
  }
  if (!wsUrl) throw new Error("O Chrome não arrancou.");

  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  let next = 0;
  const pending = new Map<number, (msg: { result?: unknown; error?: { message: string } }) => void>();
  ws.addEventListener("message", (e) => {
    const msg = JSON.parse(String(e.data)) as { id?: number; result?: unknown; error?: { message: string } };
    if (msg.id !== undefined) pending.get(msg.id)?.(msg);
    if (msg.id !== undefined) pending.delete(msg.id);
  });

  const send = <T = unknown>(method: string, params: Record<string, unknown> = {}) =>
    new Promise<T>((resolve, reject) => {
      const id = ++next;
      const timer = setTimeout(() => reject(new Error(`${method}: sem resposta do Chrome`)), 30_000);
      pending.set(id, (msg) => {
        clearTimeout(timer);
        if (msg.error) reject(new Error(`${method}: ${msg.error.message}`));
        else resolve(msg.result as T);
      });
      ws.send(JSON.stringify({ id, method, params }));
    });

  const evaluate = async <T = unknown>(expression: string) => {
    const r = await send<{ result: { value?: T }; exceptionDetails?: { text: string } }>("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (r.exceptionDetails) throw new Error(`Erro na página: ${r.exceptionDetails.text}`);
    return r.result.value as T;
  };

  return { send, evaluate, close: () => ws.close() };
}
