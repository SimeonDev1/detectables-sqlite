import { Database } from "bun:sqlite";
import { unlink } from "node:fs/promises";
import process from "node:process";

interface DiscordExecutable {
  name: string;
  os: string;
}

interface DiscordApplication {
  id: string;
  name: string;
  icon_hash?: string | null;
  executables?: DiscordExecutable[] | null;
}

const URL = "https://discord.com/api/applications/detectable";
const DB_FILE = "detectables.db";

let db: Database | undefined;

try {
  console.log("Downloading Discord detectables...");

  const response = await fetch(URL, {
    headers: {
      "Accept": "application/json",
      "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36"
    },
  });

  if (!response.ok) {
    throw new Error(`HTTP error! Status: ${response.status}`);
  }

  const data = (await response.json()) as DiscordApplication[];

  if (!Array.isArray(data)) {
    throw new Error("Invalid API response: Data is not an array.");
  }

  console.log(`Pulled ${data.length} applications.`);

  // Delete existing database if it exists.
  try {
    await unlink(DB_FILE);
  } catch (err: any) {
    if (err.code !== "ENOENT") {
      throw err;
    }
  }

  db = new Database(DB_FILE);
  db.run("PRAGMA foreign_keys = ON;");

  db.transaction(() => {
    db!.run(`
      CREATE TABLE detectables (
        application_id TEXT PRIMARY KEY,
        application_name TEXT NOT NULL,
        icon_hash TEXT
      );
    `);

    db!.run(`
      CREATE TABLE detectable_executables (
        application_id TEXT NOT NULL,
        executable_name TEXT NOT NULL,
        PRIMARY KEY (application_id, executable_name),
        FOREIGN KEY (application_id)
          REFERENCES detectables(application_id)
          ON DELETE CASCADE
      );
    `);

    db!.run(
      "CREATE INDEX idx_application_name ON detectables(application_name);"
    );
    db!.run(
      "CREATE INDEX idx_executable_name ON detectable_executables(executable_name);"
    );
    db!.run(
      "CREATE INDEX idx_executable_application ON detectable_executables(application_id);"
    );
  })();

  const insertApp = db.prepare(`
    INSERT OR IGNORE INTO detectables
      (application_id, application_name, icon_hash)
    VALUES
      ($id, $name, $icon);
  `);

  const insertExe = db.prepare(`
    INSERT OR IGNORE INTO detectable_executables
      (application_id, executable_name)
    VALUES
      ($id, $exe_name);
  `);

  const transaction = db.transaction((apps: DiscordApplication[]) => {
    for (const app of apps) {
      insertApp.run({
        $id: app.id,
        $name: app.name,
        $icon: app.icon_hash ?? null,
      });

      if (!Array.isArray(app.executables)) continue;

      for (const exe of app.executables) {
        const cleanedName = exe.name.replace(/^>/, "").trim();

        if (!cleanedName) continue;

        insertExe.run({
          $id: app.id,
          $exe_name: cleanedName,
        });
      }
    }
  });

  console.log("Build database...");
  transaction(data);

  console.log("🔍 Verifying database...");

  const integrity = db.query("PRAGMA integrity_check;").get() as Record<
    string,
    string
  >;

  const integrityResult = Object.values(integrity)[0];

  const appCount = (
    db.query("SELECT COUNT(*) AS count FROM detectables;").get() as {
      count: number;
    }
  ).count;

  const exeCount = (
    db
      .query("SELECT COUNT(*) AS count FROM detectable_executables;")
      .get() as {
      count: number;
    }
  ).count;

  console.log(
    `Result - Applications: ${appCount} | Executables: ${exeCount} | Integrity: ${integrityResult}`
  );

  if (integrityResult !== "ok" || appCount === 0 || exeCount === 0) {
    throw new Error("Database verification failed.");
  }

  console.log("🎉 Database successfully built and verified!");
} catch (error) {
  console.error("Error running build script:", error);
  process.exitCode = 1;
} finally {
  db?.close();
}
