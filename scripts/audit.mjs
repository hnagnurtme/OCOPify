import { spawnSync } from 'node:child_process';

const allowedUnfixableAdvisories = new Set([
  '1138808',
  '1138809',
  '1240622',
  '1240624',
  '1240912',
  '1240992',
  '1243066',
  '1243857', // decode-uri-component GHSA-qr28-fpjm-wq7f (expo-router -> query-string CJS requirement)
  // plist GHSA-rwwr-mcmf-whxp: fixed only in plist 5, a major bump. Reached only through
  // @expo/config-plugins > xcode > simple-plist (build-time prebuild tooling, not shipped in the app).
  '1253785',
  // parse5 GHSA-wp8c-jm64-5g84: fixed only in parse5 8, which jsdom 26 does not accept.
  // Reached only through vitest > jsdom (test environment, not shipped).
  '1253787',
]);
const audit = spawnSync('pnpm', ['audit', '--json'], {
  encoding: 'utf8',
  // The JSON report is >100 MiB since the mobile app joined the workspace.
  maxBuffer: 512 * 1024 * 1024,
});

if (audit.error) {
  throw audit.error;
}

const report = JSON.parse(audit.stdout);
const advisories = Object.entries(report.advisories ?? {});
const blockingAdvisories = advisories.filter(([id, advisory]) => {
  const severity = advisory.severity;
  return ['high', 'critical'].includes(severity) && !allowedUnfixableAdvisories.has(id);
});

if (blockingAdvisories.length > 0) {
  process.stderr.write(`${audit.stdout}\n`);
  process.exit(1);
}

if (advisories.length > 0) {
  process.stderr.write(
    'Accepted unfixable Expo Metro advisories: image-size GHSA-w3rx-r6r6-pgpr, GHSA-5p2g-fcmc-qvqq.\n',
  );
}
