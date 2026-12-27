import { build } from "vite";
import pkg from "../package.json" with { type: "json" };
import { cp, mkdir, writeFile, copyFile, readdir } from "node:fs/promises";
await mkdir("extension", { recursive: true });
await build({
  configFile: false,
  publicDir: false,
  build: {
    target: "es2022",
    outDir: "extension",
    emptyOutDir: true,
    lib: {
      entry: "src/engine.ts",
      name: "AccessLensEngine",
      formats: ["iife"],
      fileName: () => "engine.js",
    },
  },
});
await mkdir("extension/assets");
for (const file of await readdir("dist/assets"))
  if (!file.startsWith("sample-") && !file.startsWith("axe.min-"))
    await copyFile(`dist/assets/${file}`, `extension/assets/${file}`);
for (const file of ["licenses", "index.html", "mark.svg"])
  await cp(`dist/${file}`, `extension/${file}`, { recursive: true });
await copyFile("node_modules/axe-core/axe.min.js", "extension/axe.min.js");
await copyFile("scripts/worker.js", "extension/worker.js");
await writeFile(
  "extension/manifest.json",
  JSON.stringify(
    {
      manifest_version: 3,
      name: "AccessLens",
      description: "열린 페이지의 접근성 문제를 찾고 수정 전후를 비교합니다.",
      version: pkg.version,
      minimum_chrome_version: "116",
      permissions: ["activeTab", "scripting", "sidePanel"],
      action: { default_title: "AccessLens 열기" },
      side_panel: { default_path: "index.html" },
      background: { service_worker: "worker.js" },
    },
    null,
    2,
  ),
);
