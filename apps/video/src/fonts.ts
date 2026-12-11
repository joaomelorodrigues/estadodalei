// As mesmas fontes do site, copiadas para public/fonts por scripts/assets.ts (o render não depende da rede).
import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

loadFont({ family: "Red Hat Display", url: staticFile("fonts/red-hat-display.woff2"), weight: "300 900" });
loadFont({ family: "Figtree", url: staticFile("fonts/figtree.woff2"), weight: "300 900" });
