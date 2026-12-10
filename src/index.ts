import { createApp } from "./api/app.js";
import { config } from "./config.js";
import { loadIndex } from "./ingest/index.js";

async function main() {
  process.stderr.write("Loading knowledge index...\n");
  const chunks = await loadIndex();
  process.stderr.write(`Indexed ${chunks.length} sections.\n`);
  const app = createApp();
  app.listen(config.port, config.host, () => {
    process.stderr.write(
      `Secure Knowledge Assistant listening on http://${config.host}:${config.port}\n`,
    );
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
