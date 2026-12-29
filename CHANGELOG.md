# Changelog

All notable changes to OCOPify are listed here, newest first.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). Entries come from the Conventional
Commits merged between two release tags. Pushing a `v*` tag deploys the backend to production.

## [Unreleased]

## [1.7.0] - 2026-12-30

### Added

- Shop owners and admins have a notification bell in the workspace: new orders, disputes opened,
  refunded or rejected, retrieved and undelivered goods arriving back, and payouts. It updates over
  the order SSE stream ([#95]).
- Buyers are told when a dispute is approved with a return, with the deadline to hand the goods to
  the courier ([#95]).
- A "Bản demo" notice for web and mobile, switched on by `VITE_DEMO_NOTICE` and
  `EXPO_PUBLIC_DEMO_NOTICE` ([#94]).
- `seed:demo` creates simulated orders, reviews and settlements through the real ledger, and a second
  script fills in missing shop profile fields. Both only list their changes unless `--apply` is given
  ([#94]).

### Changed

- Product cards show sold counts and ratings from the database instead of fixed numbers (migration
  `0055`). Reviews show the reviewer's photo or initials ([#94]).
- An open refund names the step it waits for, such as "Chờ gian hàng xác nhận", instead of "Đang hoàn
  tiền" ([#95]).
- The finance desk writes amounts in full, splits refunds and returned-order charges into two tabs,
  and gives the escrow chart an axis and a tooltip ([#94]).
- Dispute cases and returned parcels open on their own pages, through `GET disputes/cases/:id` and
  `GET disputes/returns/:id`. A return verdict asks for confirmation first ([#94]).
- The compliance desk lists every verified certificate, not only the expired and expiring ones
  ([#94]).

### Fixed

- The notification panel no longer runs off the left edge of a phone screen ([#95]).

## [1.6.1] - 2026-12-29

### Fixed

- Creating a payout batch for a period that already has one names that batch instead of failing with
  a 500. Other duplicate, reference and permission errors from Postgres also return their proper 4xx
  ([#92]).

## [1.6.0] - 2026-12-29

### Added

- Open order pages update by themselves within about 2 seconds of a status change, for the buyer,
  the shop, the dispute desk and the courier simulator. `GET /api/v1/realtime/orders` streams the
  signals over SSE, fed by Postgres triggers (migration `0054`), and `REALTIME_ENABLED=false` turns
  it off. The API logs the stream figures every minute, with an alert rule for a lost listener
  ([#90]).

### Changed

- The returned-parcel ruling says "Lỗi do bưu tá" instead of "Fake RTO". On a COD parcel it no longer
  promises a refund, and says the platform bears the fee when the customer is at fault ([#89]).

## [1.5.3] - 2026-12-29

### Added

- The AIPify button can be dragged, or moved with the arrow keys, off whatever it covers. The browser
  remembers the spot ([#87]).

### Changed

- The courier simulator only plays the carrier. A shop confirms, packs and hands over a parcel before
  the courier can move it, and every shipping step is written to the order history ([#87]).

### Removed

- `POST /logistics/sub-orders/:id/confirm` and `POST /logistics/sub-orders/:id/cancel-review`. Shops
  use `/vendor/orders/:subOrderCode/confirmation` and `/cancel-review` ([#87]).

### Fixed

- The courier simulator no longer delivers a prepaid order that was never paid, or a cancelled one ([#87]).
- Reporting the same shipping status twice no longer posts the COD entry twice ([#87]).
- The search box of a list in a narrow card is no longer covered by its filters ([#87]).

## [1.5.2] - 2026-12-29

### Fixed

- A complaint on a COD order can be approved only after the carrier's reconciliation is settled, so a
  refund never leaves escrow before the cash arrives. Automatic approvals wait for the same point
  ([#85]).

## [1.5.1] - 2026-12-29

First deployed build of the 1.5 line. It includes everything in 1.5.0.

### Security

- Upgrade `node-forge` to 1.5.0 in the mobile build tooling to clear two high advisories reported by
  `pnpm audit`: `GHSA-9qhm-wq3j-j774` and `GHSA-q5xr-2c22-5qfr`.

## [1.5.0] - 2026-12-29

The backend deploy of this tag failed. Its changes reached production with 1.5.1.

### Added

- The system draws a payout batch on the 1st and the 15th (Vietnam time) as a `DRAFT` for the
  accountant to lock, approve and pay ([#82]).
- A payout batch takes a shop's shipping debt off its transfer, down to zero at most. The rest waits
  for the next batch ([#82]).

### Changed

- Platform commission is 3–5% by product category instead of a flat 8%. Existing orders keep the rate
  they were placed with ([#82]).

### Fixed

- `POST vendor/orders/:code/cancel-review` refuses sub-orders that are `PENDING_PAYMENT`, `DISPUTED` or
  `RETURNED`, and refuses to approve while the escrow is not `HOLDING`. An approval there could refund
  a prepaid order twice ([#80]).
- The same endpoint refuses to approve once the parcel is `RETURNING` or `RETURNED`, COD included, so
  stock goes back only after the shop inspects the goods ([#80]).
- The storefront header no longer overflows. Below 1280px its menu opens from a button, including on
  phones, where it was missing ([#81]).
- The shop's order page shows the item count and a translated cancel button instead of `{{quantity}}`
  and `actions.cancelOrder` ([#81]).
- Outbox events left `PROCESSING` by a stopped worker are taken back after 10 minutes instead of being
  lost ([#82]).
- Buyers get an email when an order is cancelled by them, by the shop, or because payment expired
  ([#82]).
- A shop's revenue, commission and net earnings per period, and its held balance, now take partial
  refunds off ([#82]).

### Deployment

- Database migration `0053` lets `payout_batches.created_by_user_id` be empty, for batches the system
  draws. The deploy script runs it. A rollback does not revert it ([#82]).
- No new environment variables.

## [1.4.0] - 2026-12-28

### Added

- Courier phone simulator at `/dev/shipper-simulator`: pickup, delivery and done lists, shipment
  detail and a failure-reason picker, next to the shipment table ([#76]).
- COD reconciliation page on the finance desk at `/finance/reconciliation` ([#76]).

### Changed

- `payoutForecast` in `GET /finance/summary` counts every sub-order that a payout batch created now
  would include. Before, it counted only `ELIGIBLE` ones. The response shape is the same ([#76]).

### Removed

- The escrow scan and "skip 72h" buttons in the web app. The endpoint
  `POST /logistics/escrow/run-payout-cycle` is unchanged ([#76]).

### Fixed

- Payment callback URLs point to the API host instead of the web host, which rejected them with
  `405`. This affects ZaloPay orders when the buyer closes the tab before the redirect ([#78]).
- Approving a refund on `/disputes/cases` asks for confirmation, so a second click can no longer
  approve the next customer's claim ([#77]).
- Order status and payment labels on `/orders/:code` follow the real state of the packages.
  Refunded orders no longer show as awaiting payment ([#77]).

### Deployment

- New environment variable `API_PUBLIC_URL`, required in production. The API does not start without
  it. Use the API host without the `/api` suffix ([#78]).
- No database migrations.

## [1.3.2] - 2026-12-24

### Changed

- Every buyer refund claim opens a dispute case, including claims refunded as a platform voucher.
  The 90-day voucher is issued only after the claim is approved or the goods are back ([#75]).

### Security

- Refund vouchers can be used only by the buyer who owns the refunded order ([#75]).

## [1.3.1] - 2026-12-22

First deployed build of the 1.3 line. It includes everything in 1.3.0.

### Security

- Upgrade `filelock` to 4.7.0 in the AI worker to clear the advisories reported by `pip-audit`
  ([#74]).

## [1.3.0] - 2026-12-22

The backend deploy of this tag failed. Its changes reached production with 1.3.1.

### Added

- Mobile sign-in with Google through the API OAuth flow, now also on Android ([#73]).

### Fixed

- Mobile preview and production builds use the live API. Both profiles share production data
  ([#73]).
- `expo export` for the mobile app no longer fails on `Unable to resolve module invariant`. The
  duplicate root `mobile/` directory added in [#71] is removed ([#72]).

### Documentation

- User roles, feature list and flow diagrams ([#67]), final architecture and production docs
  ([#68]), specs for the AI assistant, digital map and Google sign-in ([#69]), and Windows setup
  notes ([#70]).

### Deployment

- New optional environment variable `OAUTH_APP_REDIRECT_PREFIXES`, default `ocopify://` ([#73]).
- No database migrations.

## [1.2.0] - 2026-12-05

### Added

- Analytics dashboards for vendors and platform admins, with a shared chart suite ([#65]).
- Shared table kit for admin and vendor tables: toolbar, filter chips, column visibility and row
  actions ([#65]).

### Changed

- The two certification pages of the compliance desk are merged into one page with two tabs. Old
  URLs redirect ([#65]).

### Fixed

- Public product pages serve verified OCOP certificates through signed URLs instead of a
  placeholder image ([#65]).
- The Expo web export finds the asset registry again ([#65]).

### Security

- Pin patched versions of `cross-spawn`, `node-forge`, `react-router` and `ws` ([#65]).

### Documentation

- Report diagrams and a data dictionary generated from the schema ([#64]).

## [1.1.0] - 2026-11-28

### Added

- React Native mobile app with the customer features, Goong map and AI assistant ([#57]).
- Daily Postgres backup to Cloudflare R2, with a tested restore script ([#62]).

### Changed

- CI on a pull request runs only the jobs that its changed paths need ([#62]).

### Documentation

- Production architecture diagram ([#63]).

## [1.0.0] - 2026-11-28

First production release.

### Added

- **Accounts:** sign-up, login and account lifecycle ([#3], [#11], [#17]), Google sign-in on the web
  ([#56]), user profile ([#32]).
- **Storefront:** product catalog ([#23]) with real filter counts ([#51]), product detail with
  reviews ([#27]), search ([#32]), verified-purchase photo reviews ([#41]), interactive OCOP digital
  map ([#40]), help center and platform policies ([#44]).
- **Cart and checkout:** cart, vouchers and addresses ([#29]), delivery and payment selection
  ([#30]), PayOS, VNPay and ZaloPay payments ([#35]), cash on delivery ([#38]), shipping progress and
  best voucher suggestion ([#42]).
- **Orders and refunds:** cancellation and refunds ([#38]). Returns and refunds settle only once the
  goods are back ([#52]).
- **Vendors:** onboarding and registration wizard ([#28], [#33]), catalog and self-serve screens
  ([#31], [#34]), order desk, revenue reconciliation and shop overview ([#39]), shop settings and
  certificates ([#47]).
- **Platform operations:** compliance review queue ([#28]), platform admin area and staff desks
  ([#46]), vendor and user management ([#47]).
- **Communication:** notifications ([#43]), customer-vendor chat ([#45]) and an AI assistant for
  several roles ([#49]).
- **Infrastructure:** backend on AWS Lightsail managed with Terraform and Ansible ([#54]),
  monitoring with Grafana Cloud ([#55]), production deploys only from a release tag ([#60]).

[Unreleased]: https://github.com/hnagnurtme/OCOPify/compare/v1.7.0...HEAD
[1.7.0]: https://github.com/hnagnurtme/OCOPify/compare/v1.6.1...v1.7.0
[1.6.1]: https://github.com/hnagnurtme/OCOPify/compare/v1.6.0...v1.6.1
[1.6.0]: https://github.com/hnagnurtme/OCOPify/compare/v1.5.3...v1.6.0
[1.5.3]: https://github.com/hnagnurtme/OCOPify/compare/v1.5.2...v1.5.3
[1.5.2]: https://github.com/hnagnurtme/OCOPify/compare/v1.5.1...v1.5.2
[1.5.1]: https://github.com/hnagnurtme/OCOPify/compare/v1.5.0...v1.5.1
[1.5.0]: https://github.com/hnagnurtme/OCOPify/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/hnagnurtme/OCOPify/compare/v1.3.2...v1.4.0
[1.3.2]: https://github.com/hnagnurtme/OCOPify/compare/v1.3.1...v1.3.2
[1.3.1]: https://github.com/hnagnurtme/OCOPify/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/hnagnurtme/OCOPify/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/hnagnurtme/OCOPify/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/hnagnurtme/OCOPify/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/hnagnurtme/OCOPify/releases/tag/v1.0.0
[#3]: https://github.com/hnagnurtme/OCOPify/pull/3
[#11]: https://github.com/hnagnurtme/OCOPify/pull/11
[#17]: https://github.com/hnagnurtme/OCOPify/pull/17
[#23]: https://github.com/hnagnurtme/OCOPify/pull/23
[#27]: https://github.com/hnagnurtme/OCOPify/pull/27
[#28]: https://github.com/hnagnurtme/OCOPify/pull/28
[#29]: https://github.com/hnagnurtme/OCOPify/pull/29
[#30]: https://github.com/hnagnurtme/OCOPify/pull/30
[#31]: https://github.com/hnagnurtme/OCOPify/pull/31
[#32]: https://github.com/hnagnurtme/OCOPify/pull/32
[#33]: https://github.com/hnagnurtme/OCOPify/pull/33
[#34]: https://github.com/hnagnurtme/OCOPify/pull/34
[#35]: https://github.com/hnagnurtme/OCOPify/pull/35
[#38]: https://github.com/hnagnurtme/OCOPify/pull/38
[#39]: https://github.com/hnagnurtme/OCOPify/pull/39
[#40]: https://github.com/hnagnurtme/OCOPify/pull/40
[#41]: https://github.com/hnagnurtme/OCOPify/pull/41
[#42]: https://github.com/hnagnurtme/OCOPify/pull/42
[#43]: https://github.com/hnagnurtme/OCOPify/pull/43
[#44]: https://github.com/hnagnurtme/OCOPify/pull/44
[#45]: https://github.com/hnagnurtme/OCOPify/pull/45
[#46]: https://github.com/hnagnurtme/OCOPify/pull/46
[#47]: https://github.com/hnagnurtme/OCOPify/pull/47
[#49]: https://github.com/hnagnurtme/OCOPify/pull/49
[#51]: https://github.com/hnagnurtme/OCOPify/pull/51
[#52]: https://github.com/hnagnurtme/OCOPify/pull/52
[#54]: https://github.com/hnagnurtme/OCOPify/pull/54
[#55]: https://github.com/hnagnurtme/OCOPify/pull/55
[#56]: https://github.com/hnagnurtme/OCOPify/pull/56
[#57]: https://github.com/hnagnurtme/OCOPify/pull/57
[#60]: https://github.com/hnagnurtme/OCOPify/pull/60
[#62]: https://github.com/hnagnurtme/OCOPify/pull/62
[#63]: https://github.com/hnagnurtme/OCOPify/pull/63
[#64]: https://github.com/hnagnurtme/OCOPify/pull/64
[#65]: https://github.com/hnagnurtme/OCOPify/pull/65
[#67]: https://github.com/hnagnurtme/OCOPify/pull/67
[#68]: https://github.com/hnagnurtme/OCOPify/pull/68
[#69]: https://github.com/hnagnurtme/OCOPify/pull/69
[#70]: https://github.com/hnagnurtme/OCOPify/pull/70
[#71]: https://github.com/hnagnurtme/OCOPify/pull/71
[#72]: https://github.com/hnagnurtme/OCOPify/pull/72
[#73]: https://github.com/hnagnurtme/OCOPify/pull/73
[#74]: https://github.com/hnagnurtme/OCOPify/pull/74
[#75]: https://github.com/hnagnurtme/OCOPify/pull/75
[#76]: https://github.com/hnagnurtme/OCOPify/pull/76
[#77]: https://github.com/hnagnurtme/OCOPify/pull/77
[#78]: https://github.com/hnagnurtme/OCOPify/pull/78
[#80]: https://github.com/hnagnurtme/OCOPify/pull/80
[#81]: https://github.com/hnagnurtme/OCOPify/pull/81
[#82]: https://github.com/hnagnurtme/OCOPify/pull/82
[#85]: https://github.com/hnagnurtme/OCOPify/pull/85
[#87]: https://github.com/hnagnurtme/OCOPify/pull/87
[#89]: https://github.com/hnagnurtme/OCOPify/pull/89
[#90]: https://github.com/hnagnurtme/OCOPify/pull/90
[#92]: https://github.com/hnagnurtme/OCOPify/pull/92
[#94]: https://github.com/hnagnurtme/OCOPify/pull/94
[#95]: https://github.com/hnagnurtme/OCOPify/pull/95
