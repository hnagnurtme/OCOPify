set working-directory := ".."

typecheck:
    ./node_modules/.bin/tsc --noEmit

lint:
    ./node_modules/.bin/eslint src/app/_layout.tsx src/app/home.tsx src/app/messages.tsx src/app/search.tsx src/app/support.tsx src/app/profile src/app/cart src/app/checkout src/app/order src/app/chat src/features/auth src/features/chat src/features/home src/features/order src/features/products src/features/profile src/features/search src/features/vendors src/services src/shared/hooks src/types --max-warnings=0

layout:
    node scripts/check-responsive-layout.cjs

verify: typecheck lint layout
