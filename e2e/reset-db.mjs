// Runs before the app starts (see playwright.config.ts webServer): fresh
// database every run so invoice numbers and counts are predictable.
import sql from "mssql";
const env = process.env;
const db = env.SQL_DATABASE;
if (!/^[a-z0-9_]+$/.test(db)) throw new Error(`refusing to reset database ${db}`);
const config = { server: env.SQL_SERVER, port: Number(env.SQL_PORT), user: env.SQL_USER, password: env.SQL_PASSWORD, database: "master", options: { encrypt: true, trustServerCertificate: true } };
// CI service containers start alongside the job; SQL Server needs a few seconds before it accepts logins.
let pool;
for (let attempt = 1; !pool; attempt++) {
  try { pool = await new sql.ConnectionPool(config).connect(); }
  catch (error) { if (attempt >= 40) throw error; await new Promise((resolve) => setTimeout(resolve, 3000)); }
}
await pool.request().query(`IF DB_ID('${db}') IS NOT NULL BEGIN ALTER DATABASE [${db}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [${db}]; END; CREATE DATABASE [${db}];`);
await pool.close();
console.log(`reset ${db}`);
