import { config } from "dotenv";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: join(__dirname, "..", ".env") });

export const APP_ID = process.env.HELPSCOUT_APP_ID;
export const APP_SECRET = process.env.HELPSCOUT_APP_SECRET;

if (!APP_ID || !APP_SECRET) {
  console.error(
    JSON.stringify({
      ok: false,
      error:
        "HELPSCOUT_APP_ID and HELPSCOUT_APP_SECRET are required. Copy .env.example to .env and fill in credentials.",
      code: "CONFIG_ERROR",
    })
  );
  process.exit(1);
}
