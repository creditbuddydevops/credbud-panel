import { BigQuery } from "@google-cloud/bigquery";
import * as fs from "fs";
import * as path from "path";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf-8");
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx !== -1) {
      const key = trimmed.substring(0, eqIdx).trim();
      let val = trimmed.substring(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.substring(1, val.length - 1);
      }
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

loadEnvLocal();

async function createSummaryDataset() {
  const projectId = process.env.BQ_PROJECT_ID || process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  let privateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (!projectId || !clientEmail || !privateKey) {
    console.error("❌ Missing BigQuery credentials in .env.local");
    process.exit(1);
  }

  if (privateKey.includes("\\n")) {
    privateKey = privateKey.replace(/\\n/g, "\n");
  }

  const bq = new BigQuery({
    projectId,
    credentials: {
      client_email: clientEmail,
      private_key: privateKey,
    },
    location: process.env.BQ_LOCATION || "US",
  });

  console.log(`\n======================================================`);
  console.log(`📊 INITIALIZING PULSE SUMMARY DATASET FOR: ${projectId}`);
  console.log(`======================================================\n`);

  try {
    const datasetId = "pulse_summary";
    const dataset = bq.dataset(datasetId);
    const [exists] = await dataset.exists();

    if (!exists) {
      console.log(`Creating dataset: ${datasetId}...`);
      await bq.createDataset(datasetId, { location: process.env.BQ_LOCATION || "US" });
      console.log(`✅ Dataset '${datasetId}' created successfully.`);
    } else {
      console.log(`ℹ️ Dataset '${datasetId}' already exists.`);
    }

    console.log("Creating partitioned summary tables...");
    const sqlPath = path.resolve(process.cwd(), "bigquery/scheduled-queries.sql");
    if (fs.existsSync(sqlPath)) {
      const sqlContent = fs.readFileSync(sqlPath, "utf-8");
      const statements = sqlContent
        .split(";")
        .map((s) => s.trim())
        .filter((s) => s.startsWith("CREATE TABLE"));

      for (const statement of statements) {
        try {
          await bq.query({ query: statement });
          console.log(`✅ Executed: ${statement.split("\n")[0]}`);
        } catch (e: any) {
          console.warn(`⚠️ Warning executing statement: ${e.message}`);
        }
      }
    }

    console.log("\n🎉 BigQuery summary tables ready.");
  } catch (err: any) {
    console.error("❌ Error setting up BigQuery summary tables:", err.message);
  }
}

createSummaryDataset();
