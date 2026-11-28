set working-directory := ".."

api-typecheck:
    cd ../apps/api && ../../node_modules/.bin/tsc -p tsconfig.json --noEmit

api-lint:
    cd ../apps/api && ../../node_modules/.bin/eslint src/modules/checkout/checkout.service.ts src/modules/logistics/controllers/logistics.controller.ts src/modules/payments/escrow/escrow-scheduler.service.ts src/modules/payments/escrow/__tests__/escrow-scheduler.service.spec.ts src/modules/payments/ledger/financial-ledger.service.ts src/modules/payments/providers/payos/payos-gateway.adapter.ts src/modules/payments/providers/payos/payos.config.ts src/modules/payments/providers/payos/__tests__/payos-recipient.spec.ts --max-warnings=0

api-test:
    cd ../apps/api && ./node_modules/.bin/vitest run src/modules/payments/providers/payos/__tests__/payos-recipient.spec.ts src/modules/payments/escrow/__tests__/escrow-scheduler.service.spec.ts
