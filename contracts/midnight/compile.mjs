// Compile src/complaints.compact with the Compact compiler in Docker (no native Windows build).
//   node compile.mjs            full build incl. proving keys (slow, needed to deploy / prove)
//   node compile.mjs --skip-zk  TypeScript output only (fast, enough for tests)
import { execFileSync } from "node:child_process";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const VERSION = "0.37.0";
const IMAGE = `jobsafe/compactc:${VERSION}`;
const here = dirname(fileURLToPath(import.meta.url));
const run = (args, opts = {}) => execFileSync("docker", args, { stdio: "inherit", ...opts });

try {
  execFileSync("docker", ["image", "inspect", IMAGE], { stdio: "ignore" });
} catch {
  console.log(`Building ${IMAGE} (one time)…`);
  run(["build", "--build-arg", `COMPACTC_VERSION=${VERSION}`, "-t", IMAGE, `${here}/docker`]);
}

const extra = process.argv.slice(2);
run(["run", "--rm", "-v", `${here}:/work`, IMAGE, ...extra, "src/complaints.compact", "src/managed/complaints"]);
console.log("Compiled → src/managed/complaints");
