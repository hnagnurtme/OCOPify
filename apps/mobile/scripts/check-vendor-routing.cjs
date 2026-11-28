const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const source = readFileSync('src/navigation/session-routing.ts', 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
});
const routing = { exports: {} };
new Function('exports', compiled.outputText)(routing.exports);
const { getSessionHome, isVendorSession } = routing.exports;

test('password, Google and restored Vendor sessions select the Vendor dashboard', () => {
  assert.equal(getSessionHome('access-token', 'VENDOR_ADMIN'), '/(vendor)/dashboard');
  assert.equal(isVendorSession('access-token', 'VENDOR_ADMIN'), true);
});

test('a stale role without authentication cannot grant Vendor navigation', () => {
  for (const token of [null, '']) {
    assert.equal(isVendorSession(token, 'VENDOR_ADMIN'), false);
    assert.equal(getSessionHome(token, 'VENDOR_ADMIN'), '/home');
  }
});

test('other roles and missing users retain the existing Customer entry point', () => {
  for (const role of ['CUSTOMER', 'VENDOR_STAFF', 'PLATFORM_ADMIN', 'vendor_admin', undefined]) {
    assert.equal(getSessionHome('access-token', role), '/home');
    assert.equal(isVendorSession('access-token', role), false);
  }
});

test('every current Customer route is inside the non-Vendor guard', () => {
  const layout = readFileSync('src/app/_layout.tsx', 'utf8');
  const customerGuard = layout
    .split('<Stack.Protected guard={!isVendor}>')[1]
    ?.split('</Stack.Protected>')[0];
  assert.ok(customerGuard);
  function visit(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.name === '(vendor)') continue;
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) visit(fullPath);
      else if (entry.name.endsWith('.tsx') && entry.name !== '_layout.tsx') {
        const route = path.relative('src/app', fullPath).replace(/\.tsx$/, '');
        if (['index', 'support'].includes(route)) continue;
        assert.ok(
          customerGuard.includes(`name="${route}"`),
          `${route} must not bypass the role guard`,
        );
      }
    }
  }
  visit('src/app');
  assert.match(layout, /<Stack.Protected guard={isVendor}>\s*<Stack.Screen name="\(vendor\)"/);
});
