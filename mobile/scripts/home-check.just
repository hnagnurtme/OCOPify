set working-directory := ".."

typecheck:
    ./node_modules/.bin/tsc --noEmit

lint:
    ./node_modules/.bin/eslint metro.config.js src/features/home src/features/order/order-flow-screens.tsx src/features/products/product-card.tsx src/features/vendor-dashboard/dashboard-screen.tsx src/features/vendors/vendor-registration-screen.tsx src/services/catalog.ts --max-warnings=0

bundle:
    ./node_modules/.bin/expo export --platform ios --output-dir /private/tmp/ocopify-home-export

dev:
    ./node_modules/.bin/expo start --clear --lan
