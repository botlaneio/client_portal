// Refreshes the demo client's activity (six weeks, relative to now) without touching its people or sign-ins.
// Usage: npm run db:demo:local   or   npm run db:demo:remote   (the live database has only the labelled demo org)
import { demoDataSql } from "./demo-data.mjs";

const { statements, counts } = demoDataSql();
console.error(`demo data: ${counts.automations} automations, ${counts.events} events, ${counts.approvals} approvals`);
console.log(statements.join("\n"));
