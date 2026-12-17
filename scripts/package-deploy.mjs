// Packs a VPS release after `npm run build`: npm run package → release/crysmona.tgz
// The archive holds the built webapps (dist) and the API source. node_modules is
// installed on the VPS by ops/vps/deploy.sh, and .env stays on the server.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, statSync } from "node:fs";

const files = ["dist", "server", "shared", "database", "package.json", "package-lock.json"];
const output = "release/crysmona.tgz";

if (!existsSync("dist/index.html")) {
  console.error("dist/index.html is missing. Run npm run build first.");
  process.exit(1);
}
for (const file of files)
  if (!existsSync(file)) {
    console.error(`${file} is missing.`);
    process.exit(1);
  }

mkdirSync("release", { recursive: true });
const result = spawnSync("tar", ["-czf", output, ...files], { stdio: "inherit" });
if (result.status !== 0) {
  console.error("Packing failed. tar is included in Windows 10/11, macOS and Linux.");
  process.exit(1);
}
const mb = (statSync(output).size / 1048576).toFixed(1);
console.log(`\nCreated ${output} (${mb} MB). Upload it with:`);
console.log(`  scp ${output} root@VPS_IP:/var/www/apps/crysmona/website/crysmona.tgz`);
