import "dotenv/config";
import {
  formatSetupReport,
  runSetupChecks,
} from "../t3/setup-validator.js";
import { modeBanner } from "../t3/mode.js";

console.log(modeBanner());
const report = runSetupChecks();
console.log(formatSetupReport(report));
process.exitCode = report.failed.length > 0 ? 1 : 0;
