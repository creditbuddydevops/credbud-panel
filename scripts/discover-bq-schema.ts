import { BigQuery } from "@google-cloud/bigquery";
import * as fs from "fs";
import * as path from "path";

// Simple custom .env.local parser without external dependency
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

async function discoverBigQuerySchema() {
  const projectId = process.env.BQ_PROJECT_ID || process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  let privateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (!projectId || !clientEmail || !privateKey) {
    console.error("❌ Missing BigQuery credentials in .env.local (BQ_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY)");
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
  console.log(`🔍 DISCOVERING BIGQUERY SCHEMA FOR: ${projectId}`);
  console.log(`======================================================\n`);

  try {
    const [datasets] = await bq.getDatasets();
    console.log(`Found ${datasets.length} dataset(s):`);

    if (datasets.length === 0) {
      console.log("ℹ️ No BigQuery datasets exist yet in project '" + projectId + "'.");
      console.log("👉 If you recently linked Crashlytics or Google Analytics 4 in Firebase Console, Google Cloud exports take up to 24 hours to generate the first partitioned tables.");
      console.log("👉 The dashboard will gracefully display setup wizards until export data is created.");
      return;
    }

    for (const dataset of datasets) {
      console.log(`\n📁 Dataset: ${dataset.id}`);
      const [tables] = await dataset.getTables();
      console.log(`   Total Tables: ${tables.length}`);

      for (const table of tables.slice(0, 10)) {
        console.log(`   ├── Table: ${table.id}`);
        try {
          const [metadata] = await table.getMetadata();
          const fields = metadata.schema?.fields || [];
          console.log(`   │   Columns (${fields.length}): ${fields.slice(0, 8).map((f: any) => `${f.name} (${f.type})`).join(", ")}${fields.length > 8 ? "..." : ""}`);
        } catch (err: any) {
          console.log(`   │   (Error fetching columns: ${err.message})`);
        }
      }
      if (tables.length > 10) {
        console.log(`   └── ... and ${tables.length - 10} more tables`);
      }
    }

    console.log(`\n✅ Schema discovery complete.`);
  } catch (err: any) {
    console.error(`\n❌ Error discovering schema:`, err.message);
    if (err.message.includes("Access Denied") || err.message.includes("permission") || err.message.includes("IAM")) {
      console.log("\n💡 Hint: Ensure service account has roles 'BigQuery Job User' and 'BigQuery Data Viewer'.");
    }
  }
}

discoverBigQuerySchema();
