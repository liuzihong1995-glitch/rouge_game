import fs from "node:fs";
import path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin, ResolvedConfig } from "vite";
import { defineConfig } from "vitest/config";

const MIME_TYPES: Readonly<Record<string, string>> = {
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".mp3": "audio/mpeg",
};

function collectRelativeJsonPaths(rootDir: string, currentDir: string = rootDir): string[] {
  if (!fs.existsSync(currentDir)) {
    return [];
  }
  const results: string[] = [];
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectRelativeJsonPaths(rootDir, full));
    } else if (entry.isFile() && entry.name.endsWith(".json")) {
      const rel = path.relative(rootDir, full).split(path.sep).join("/");
      results.push(rel);
    }
  }
  return results;
}

function copyDirectoryRecursive(srcDir: string, destDir: string): void {
  if (!fs.existsSync(srcDir)) {
    return;
  }
  fs.mkdirSync(destDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirectoryRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function buildDataManifestPayload(dataDir: string): string {
  const files = collectRelativeJsonPaths(dataDir);
  return JSON.stringify(
    {
      schemaVersion: "1.3.0",
      files,
    },
    null,
    2,
  );
}

function normalizeBasePrefix(base: string): string {
  if (!base || base === "/" || base === "./" || base === ".") {
    return "/";
  }
  const trimmed = base.replace(/^\.\//, "/");
  const withLead = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return withLead.endsWith("/") ? withLead : `${withLead}/`;
}

function createStaticAssetMiddleware(
  rootDir: string,
  basePrefix: string,
): (req: IncomingMessage, res: ServerResponse, next: () => void) => void {
  const dataRoot = path.resolve(rootDir, "data");
  const assetsRoot = path.resolve(rootDir, "assets");
  const webManifestPath = path.resolve(rootDir, "manifest.webmanifest");

  return (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      next();
      return;
    }

    const rawUrl = (req.url ?? "").split("?")[0] ?? "";
    let decodedPath: string;
    try {
      decodedPath = decodeURIComponent(rawUrl);
    } catch {
      next();
      return;
    }

    let relUrl = decodedPath;
    if (basePrefix !== "/") {
      if (relUrl.startsWith(basePrefix)) {
        relUrl = `/${relUrl.slice(basePrefix.length)}`;
      }
    }

    if (relUrl === "/manifest.webmanifest") {
      if (!fs.existsSync(webManifestPath) || !fs.statSync(webManifestPath).isFile()) {
        next();
        return;
      }
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache");
      if (req.method === "HEAD") {
        res.end();
        return;
      }
      fs.createReadStream(webManifestPath).pipe(res);
      return;
    }

    if (relUrl === "/data/manifest.json") {
      const payload = buildDataManifestPayload(dataRoot);
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache");
      res.end(req.method === "HEAD" ? undefined : payload);
      return;
    }

    let targetRoot: string | null = null;
    let subPath = "";
    if (relUrl.startsWith("/data/")) {
      targetRoot = dataRoot;
      subPath = relUrl.slice("/data/".length);
    } else if (relUrl.startsWith("/assets/")) {
      targetRoot = assetsRoot;
      subPath = relUrl.slice("/assets/".length);
    }

    if (!targetRoot || !subPath) {
      next();
      return;
    }

    const resolved = path.resolve(targetRoot, subPath);
    const relativeCheck = path.relative(targetRoot, resolved);
    if (relativeCheck.startsWith("..") || path.isAbsolute(relativeCheck)) {
      res.statusCode = 403;
      res.end("Forbidden");
      return;
    }

    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      next();
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    res.statusCode = 200;
    res.setHeader("Content-Type", MIME_TYPES[ext] ?? "application/octet-stream");
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    fs.createReadStream(resolved).pipe(res);
  };
}

function serveAndCopyGameAssetsPlugin(): Plugin[] {
  let resolvedConfig: ResolvedConfig;
  const MANIFEST_PLACEHOLDER = "https://rouge-game.local/__MANIFEST_PLACEHOLDER__";

  return [
    {
      name: "rouge-game-preserve-manifest-pre",
      enforce: "pre",
      apply: "build",
      transformIndexHtml: {
        order: "pre",
        handler(html) {
          return html.replace(
            /(<link\s+[^>]*rel=["']manifest["'][^>]*href=)(["'])\.\/manifest\.webmanifest\2/i,
            `$1$2${MANIFEST_PLACEHOLDER}$2`,
          );
        },
      },
    },
    {
      name: "rouge-game-data-and-assets",
      configResolved(config) {
        resolvedConfig = config;
      },
      configureServer(server) {
        const basePrefix = normalizeBasePrefix(resolvedConfig.base);
        server.middlewares.use(createStaticAssetMiddleware(resolvedConfig.root, basePrefix));
      },
      transformIndexHtml: {
        order: "post",
        handler(html) {
          return html.replace(MANIFEST_PLACEHOLDER, "./manifest.webmanifest");
        },
      },
      writeBundle(outputOptions) {
        const outDir = outputOptions.dir
          ? path.resolve(outputOptions.dir)
          : path.resolve(resolvedConfig.root, resolvedConfig.build.outDir);

        const srcDataDir = path.resolve(resolvedConfig.root, "data");
        const srcAssetsDir = path.resolve(resolvedConfig.root, "assets");
        const srcWebManifest = path.resolve(resolvedConfig.root, "manifest.webmanifest");
        const destDataDir = path.join(outDir, "data");
        const destAssetsDir = path.join(outDir, "assets");
        const destWebManifest = path.join(outDir, "manifest.webmanifest");

        copyDirectoryRecursive(srcDataDir, destDataDir);
        copyDirectoryRecursive(srcAssetsDir, destAssetsDir);

        if (fs.existsSync(srcWebManifest) && fs.statSync(srcWebManifest).isFile()) {
          fs.copyFileSync(srcWebManifest, destWebManifest);
        }

        // Emit runtime discovery manifest into dist/data/manifest.json (never touches repo data/)
        if (fs.existsSync(destDataDir)) {
          const manifestPayload = buildDataManifestPayload(srcDataDir);
          fs.writeFileSync(path.join(destDataDir, "manifest.json"), manifestPayload, "utf-8");
        }
      },
    },
  ];
}

export default defineConfig({
  base: "./",
  plugins: [...serveAndCopyGameAssetsPlugin()],
  server: {
    port: 5173,
    open: false,
  },
  build: {
    target: "es2022",
    sourcemap: true,
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globals: false,
  },
});
