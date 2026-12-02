# E2E tests

Real app + real SQL Server (same engine as Azure SQL). Auth is faked with the
`x-ms-client-principal` header Azure Easy Auth injects in prod.

```bash
docker run -d --name billing-e2e-sql --platform linux/amd64 -e ACCEPT_EULA=Y -e MSSQL_SA_PASSWORD='E2e-Local-Only-1' -p 14333:1433 mcr.microsoft.com/mssql/server:2022-latest
npm run test:e2e
```

Each run drops and recreates the `billing_e2e` database. GitHub Actions runs the
same suite against a SQL Server service container (`.github/workflows/ci.yml`, e2e job).
