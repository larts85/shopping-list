import { readFileSync } from "node:fs";

const [reportPath, rawExitCode] = process.argv.slice(2);
const auditExitCode = Number(rawExitCode);

if (!reportPath || !Number.isInteger(auditExitCode) || auditExitCode < 0) {
  throw new Error("Expected a Yarn audit JSONL report path and exit code.");
}

const events = readFileSync(reportPath, "utf8")
  .split(/\r?\n/)
  .filter(Boolean)
  .map((line) => JSON.parse(line));
const summary = events.find((event) => event.type === "auditSummary")?.data;

if (!summary?.vulnerabilities) {
  throw new Error(
    `Yarn audit did not return a vulnerability summary (exit ${auditExitCode}).`,
  );
}

const counts = summary.vulnerabilities;
const expectedExitCode =
  (counts.info > 0 ? 1 : 0) |
  (counts.low > 0 ? 2 : 0) |
  (counts.moderate > 0 ? 4 : 0) |
  (counts.high > 0 ? 8 : 0) |
  (counts.critical > 0 ? 16 : 0);

if (auditExitCode !== expectedExitCode) {
  throw new Error(
    `Yarn audit returned exit ${auditExitCode}, expected ${expectedExitCode} from its summary.`,
  );
}

console.log(
  `Dependency audit: ${counts.high} high, ${counts.critical} critical, ${counts.moderate} moderate, ${counts.low} low, ${counts.info} info.`,
);

if (counts.high + counts.critical > 0) {
  console.error("::error::High or critical dependency vulnerabilities found.");
  process.exitCode = 1;
} else if (counts.moderate + counts.low + counts.info > 0) {
  console.warn(
    "::warning::Dependency vulnerabilities below high severity remain.",
  );
}
