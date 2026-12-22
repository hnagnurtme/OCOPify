set working-directory := ".."

expo-install package:
    ./node_modules/.bin/expo install --pnpm {{package}}

typecheck:
    ./node_modules/.bin/tsc --noEmit

lint:
    ./node_modules/.bin/eslint src/app src/features/vendor-dashboard src/features/auth/login-screen.tsx src/navigation --max-warnings=0

test:
    node --test scripts/check-vendor-routing.cjs

verify: typecheck lint test

bundle:
    ./node_modules/.bin/expo export --platform ios --output-dir /tmp/ocopify-vendor-export

format:
    ../node_modules/.bin/prettier --write 'src/app/(vendor)' src/app/_layout.tsx src/app/index.tsx src/features/auth/login-screen.tsx src/features/vendor-dashboard src/navigation/session-routing.ts scripts/check-vendor-routing.cjs docs/ai/decisions/vendor-dashboard-routing.md
