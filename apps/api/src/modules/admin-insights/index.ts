/**
 * The only public surface of the module. The repository is not exported: a
 * repository reachable from outside is one another module will query without
 * going through the checks above it (`docs/rules/02-backend-nestjs.md`).
 */
export { AdminInsightsModule } from './admin-insights.module.js';
