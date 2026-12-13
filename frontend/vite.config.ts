import { cpSync, createReadStream, existsSync } from "node:fs";
import { join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";
import wasm from "vite-plugin-wasm";

const root = fileURLToPath(new URL("..", import.meta.url));
const zkDir = join(root, "contracts/midnight/src/managed/complaints");

/**
 * Serves the Midnight proving files at /zk/complaints. They come from `pnpm midnight compact`
 * (54 MB, not in git). Without them everything works except filing an anonymous report.
 */
function zkFiles(): Plugin {
  let outDir = "dist";
  return {
    name: "jobsafe-zk-files",
    configResolved: (c) => void (outDir = join(c.root, c.build.outDir)),
    configureServer(server) {
      server.middlewares.use("/zk/complaints", (req, res) => {
        const file = normalize(join(zkDir, decodeURIComponent((req.url ?? "/").split("?")[0]!)));
        // A real 404: the dev server's usual index.html answer would look like a broken key file.
        if (!file.startsWith(zkDir + sep) || !/\.(prover|verifier|bzkir|zkir|json)$/.test(file) || !existsSync(file)) return void res.writeHead(404).end();
        res.setHeader("content-type", file.endsWith(".json") ? "application/json" : "application/octet-stream");
        createReadStream(file).pipe(res);
      });
    },
    closeBundle() {
      // Workers only ever prove fileComplaint; the SLBFE circuits' big proving keys stay out of the website.
      for (const d of ["keys", "zkir", "compiler"])
        if (existsSync(join(zkDir, d))) cpSync(join(zkDir, d), join(outDir, "zk/complaints", d), { recursive: true, filter: (f) => !/(register|addAgency)\.prover$/.test(f) });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Read the shared .env for the proxy target only. Nothing else from it reaches the browser:
  // Vite exposes only names that start with VITE_.
  const proxy = { "/api": loadEnv(mode, root, "BACKEND_URL").BACKEND_URL || "http://localhost:4000" };
  return {
    envDir: root,
    plugins: [react(), tailwindcss(), wasm(), zkFiles()],
    build: { target: "es2023" },
    server: { port: 5173, strictPort: true, proxy },
    preview: { port: 5173, strictPort: true, proxy },
  };
});
