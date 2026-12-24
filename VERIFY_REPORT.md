# Subtext Verification Report

- **Date**: 2026-12-24
- **Workspace**: `/home/antigravity/subtext` (note: `./workspace` does not exist; all work was executed in `/home/antigravity/subtext`)
- **Deliverable Archive**: `/home/antigravity/subtext-improved.zip`

## Architecture & Monetization Scope Shipped

1. **Single-Funnel Conversion Flow (multi-tab `Capture | Ledger` exploration removed)**:
   - `Free Hook → Blurred Contradiction Receipt / Classified Subtext Vault → Upgrade Sheet ($119/yr Pro Annual, $14.99/mo Pro Monthly, $29 Deep Audit)` with tracked `checkoutIntent` (`src/lib/checkoutIntent.ts`, `src/components/UpgradeModal.tsx`).
   - Preserves `h-dvh overflow-hidden overflow-x-clip flex flex-col`, fixed `56px` (`h-14`) header and mobile bottom bar, and `min-h-[44px]` tap targets.
   - Added 1-tap non-polluting **Preview Sample Case** toggle (`src/data/sampleCase.ts`, 5 linked fictional entries + synthesis, Free Paywall vs. Pro Unlocked views strictly in React state without modifying `localStorage`).
   - Omitted multi-tab `SubtextShell.tsx` and `FirstCaseFileOnboarding.tsx` in favor of the conversion-focused single funnel in `src/App.tsx`.
   - Deleted obsolete multi-tab components: `AnalysisView.tsx`, `LedgerView.tsx`, `PatternTelemetry.tsx`, `ArchetypeLightboxModal.tsx`.

2. **Static Archetype Assets & Audio Fallbacks (`/api/score` disabled)**:
   - Converted all 16 Canva PNG exports into WebP under `public/images/archetypes/*.webp` (8 × `1080×1080`) and `public/images/dossier-bg/*.webp` (8 × `1080×1920`), verified `RIFF....WEBP` magic headers, and removed redundant `src/assets/archetypes/`.
   - Single source of truth in `src/lib/archetypeAssets.ts` (with thin compatibility adapter at `src/data/archetypes.ts`).
   - `CaseScorePlayer.tsx` uses static `/audio/archetypes/<slug>.mp3` paths with a local Web Audio API drone fallback and smooth volume ducking while recording (`isDucked`). Zero `/api/score` client calls.
   - Server route `ALL /api/score` returns HTTP `403` (`SCORE_API_DISABLED`, `staticFallbackOnly: true`).

3. **Server-Authoritative Entitlements & Tiered Per-IP/Session Rate Limiting**:
   - `server/middleware/rateLimit.ts`: independent sliding-window buckets keyed on **both** client IP and session ID (`subtext_sid` HttpOnly cookie / `x-subtext-session` header).
     - Free limits: `6` `/api/analyze` requests / 15 min, `3` `/api/synthesize` requests / 15 min → HTTP `429` (`FREE_RATE_LIMITED`, `upgradeRequired: true`, `recommendedIntent: 'pro_annual'`).
     - Pro limits: `40` `/api/analyze` requests / 10 min, `20` `/api/synthesize` requests / 10 min.
     - Leads limit: `10` `/api/leads` requests / hour.
   - `server/routes/analysisRouter.ts`: enforces server-authoritative `resolveUserEntitlement` (ignores `req.body.userTier`), runs rate limiting before payload/AI execution, maps `TierGateError` → HTTP `402` and `PayloadLimitError` → HTTP `413`.

4. **Post-First-Case-File Lead Capture & Shareable Dossier Footer URL**:
   - `POST /api/leads`: validates email (`400 INVALID_EMAIL` / `201 ok: true`), stores hashed records in a bounded in-memory ring (or forwards to `LEAD_WEBHOOK_URL` if set), never accepts journal text, never logs raw email.
   - `LeadCaptureCard.tsx`: displayed post-First-Case-File (hidden on crisis entries, submitted, or dismissed). Raw email is never persisted in `localStorage`.
   - `src/utils/export.ts` & `src/components/ShareCardModal.tsx`: stamps `subtext.app` footer URL across all 3 PNG aspect ratios (`9:16 Story`, `4:5 Portrait`, `1:1 Square`) and copy text, adds optional `Include Arc Question` (`overarching_question`), and uses procedural monogram fallback medallions if WebP loading fails.

5. **Bugs Caught & Fixed During Verification**:
   - **Strict TS (`"strict": true`)**: Fixed generic return cast in `stripEphemeralAudio` (`src/utils/storage.ts`) and literal union typing in `segmentContradictionHighlights` (`src/utils/textHighlight.ts`).
   - **Blacklist scrubber mismatch**: `scripts/verify-subtext.mjs` caught that `scrubText` in `server/analyzer.ts` used word boundaries (`\b...\b`) while `findProhibitedTerms` used substring matching (leaving `"Manifesting"` intact). Updated `scrubText` to strip inflected suffixes (`[a-z]*`) so both agree.
   - **Comment-aware verify check**: Updated `scripts/verify-subtext.mjs` to strip single-line `//` comments before asserting `analyzer.ts` code never emits `[redacted phrase]`.
   - **Mobile 56px header label wrap**: Shortened `"Preview Sample Case"` to `"Sample"` (and `"Exit Sample"` to `"Exit"`) below `sm` breakpoint in `src/App.tsx`.

---

## Automated Verification Results (Final State)

| Command | Result | Key Output |
| --- | --- | --- |
| `npm run typecheck` (`tsc -b --noEmit`) | **PASS** (exit `0`) | Zero errors across `tsconfig.app.json`, `tsconfig.node.json`, `tsconfig.test.json` (`strict`, `noUncheckedIndexedAccess`, `noImplicitReturns`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`, `verbatimModuleSyntax`, `forceConsistentCasingInFileNames`) |
| `npm run lint` (`tsc -b --noEmit`) | **PASS** (exit `0`) | Zero TypeScript errors |
| `npm test` (`tsx --test server/__tests__/*.test.ts`) | **PASS** (exit `0`) | `53/53` tests passing across `17` suites (`1203.46ms`) |
| `npm run verify` (`node scripts/verify-subtext.mjs`) | **PASS** (exit `0`) | `VERIFY_SUBTEXT: PASS` (static guardrails, split tsconfig checks, `archetypeCard.ts` crisis/footer checks, 16 WebP magic headers, runtime scrubbing, grounded `matched_prior_ids`, `applyTierGating`, storage fail-closed + `audioBase64` stripping, rate limiter, 5-entry `sampleCase.ts` verbatim/safety check) |
| `npm run build` (`vite build`) | **PASS** (exit `0`) | Built in `716ms`; `dist/index.html 1.81 kB`, `dist/assets/index-B0gGaveS.css 35.09 kB`, `dist/assets/index-B9KaYnMT.js 384.55 kB`; `dist/images/archetypes/*.webp` = `8`, `dist/images/dossier-bg/*.webp` = `8` |
| `rg -n "as any" src/ server/ server.ts` | **PASS** | Zero `as any` casts introduced |

### Split TypeScript Project References, `textHighlight.ts` & Viral Card Renderer

- Replaced single `tsconfig.json` with solution references:
  - `tsconfig.json`: `"files": []`, references `tsconfig.app.json`, `tsconfig.node.json`, `tsconfig.test.json`.
  - `tsconfig.app.json`: client `src/` (`ES2022`, `DOM`, `DOM.Iterable`, `types: ["vite/client"]`, `@/* → ./src/*`).
  - `tsconfig.node.json`: server runtime & Vite config (`vite.config.ts`, `server.ts`, `server`, excluding `server/__tests__`; `ES2022` only, `types: ["node"]`, zero DOM globals).
  - `tsconfig.test.json`: `server/__tests__` (`ES2022`, `DOM`, `DOM.Iterable`, `types: ["node"]`).
- Fixed all `noUncheckedIndexedAccess` errors with proper undefined guards (zero `as any`, zero `!` assertions) across `server/analyzer.ts`, `server/middleware/rateLimit.ts`, `src/App.tsx`, `src/components/EntryComposer.tsx`, `src/components/LedgerArcMap.tsx`, `src/components/SynthesisView.tsx`, `src/components/UpgradeModal.tsx`, `src/lib/checkoutIntent.ts`, `src/utils/audioCapture.ts`, `src/utils/export.ts`, `server/__tests__/analyzer.test.ts`, `server/__tests__/monetization.test.ts`, and `server/__tests__/utils.test.ts`.
- Upgraded `src/utils/textHighlight.ts` with smart-quote/dash/collapsed-whitespace normalization, 1:1 `indexMap` sliced cleanly after `trimEnd()`, and `options?: { crisisFlag?: boolean }` wired from `src/components/AnalysisResultCard.tsx` with unit test coverage in `server/__tests__/monetization.test.ts`.
- Added minimal matte-grain viral card renderer `src/utils/archetypeCard.ts` (`4:5 Feed 1080×1350`, `9:16 Story 1080×1920`, `FORENSIC DOSSIER  //  ENTRY #XX`, `#D9383A` crimson divider, stat pill, pull quote, `RUN YOUR 60-SECOND BLIND-SPOT READ  →  SUBTEXT.APP`, `crisisFlag` guard, download/copy helpers) and wired an **Editorial Plate / Viral Dossier** toggle into `src/components/ShareCardModal.tsx` with proper blob URL cleanup and a crisis-mode rejection test in `server/__tests__/monetization.test.ts`.

---

## Live HTTP Smoke Checks (`http://127.0.0.1:3000`, Daemon Server)

| Check | Status | Verified Payload / Behavior |
| --- | --- | --- |
| `GET /api/health` | **200** | `ok: true`, `configured: true`, `scoreApiDisabled: true`, `freeRateLimit: { analyzePer15Min: 6, synthesizePer15Min: 3 }` |
| `GET /images/{archetypes,dossier-bg}/*.webp` | **200** | `WEBP_OK=16/16` (`Content-Type: image/webp`) |
| `POST /api/score` | **403** | `code: "SCORE_API_DISABLED"`, `staticFallbackOnly: true`, `fallbackAudioSrc: "/audio/archetypes/the-shadow.mp3"` |
| `POST /api/leads` (invalid email) | **400** | `code: "INVALID_EMAIL"` |
| `POST /api/leads` (valid email) | **201** | `ok: true`, `recorded: true`, `message: "Briefing saved. You can unsubscribe anytime."` |
| `POST /api/synthesize` (Free spoof `userTier: "pro"`) | **402** | `code: "TIER_REQUIRED"`, `upgradeRequired: true`, `recommendedIntent: "deep_audit_29"` |
| `POST /api/analyze` (Free, 12,001 chars ×6) | **413** | `code: "PAYLOAD_TOO_LARGE"`, `upgradeRequired: true`, `recommendedIntent: "pro_monthly"` |
| `POST /api/analyze` (Free, 7th req in 15m) | **429** | `code: "FREE_RATE_LIMITED"`, `upgradeRequired: true`, `recommendedIntent: "pro_annual"`, `retryAfterSec: 900` |

---

## Browser Visual Verification (`1440×900` Desktop & `390×844` Mobile)

Verified with zero POST submissions (`Run Read` / `Save Briefing` not submitted):
- **Single-funnel empty hero**: `56px` header (`Subtext`, `Preview Sample Case`, `UPGRADE`, `CASE #01 · 0 LOOPS`, clock); old `Capture | Ledger` tab bar removed; zero horizontal overflow; clean desktop screenshot captured (`final_step_154.png`).
- **Sample Case (Free Paywall View)**: Archetype header, charge bar (`7.4/10`), Surface Summary, blurred `CONTRADICTION CAUGHT` (`Unlock Receipt`), blurred `CLASSIFIED SUBTEXT VAULT` (`6 withheld`, `30 words of hidden subtext`, `2 cues flagged`, `Prior pattern link found`, `24-hr watch cue`), `CASE SCORE` player (`STATIC AUDIO`), `SHAREABLE DOSSIER` (`subtext.app`), and collapsible `ARC & LOOP MAP` SVG (`17` primitives).
- **Upgrade Sheet**: Opening `Unlock Receipt` displays `$119/yr` Pro Annual, `$14.99/mo` Pro Monthly, and `$29` Deep Audit with initial `checkoutIntent: pro_annual · trigger: contradiction_receipt`; clicking `Deep Audit` updates CTA to `Unlock Deep Audit · $29` and `checkoutIntent: deep_audit_29`.
- **Sample Case (Pro Unlocked View)**: Unlocked verbatim Exhibit A/B receipt + highlighted source passage, side-by-side `Compare` view (`DETECTIVE MODE` vs. `CLINICAL MODE`), `Mark 24h Watch Noticed` toggle (`CHECKED OFF`), slide-up `FollowUpDrawer`, `POST-FIRST-CASE BRIEFING` lead capture card, and `ShareCardModal` (`Include Arc Question`, `Footer URL stamped on card: subtext.app`, stacked `9:16` / `4:5` / `1:1` buttons).
- **Non-polluting Exit Sample**: Cleanly returned to `CASE #01 · 0 LOOPS` empty state (`0` real entries stored).
- **Mobile (`390×844`)**: Zero horizontal overflow on empty state and Sample Case; crisp bottom bar (`Capture | Case (N) | Upgrade`); header Sample button label tightened afterward to prevent 2-line wrap.
- **Note on browser sandbox `.webp` 403s**: Inside the remote headless browser sandbox proxy, 5 `/images/archetypes/*.webp` requests and `/images/dossier-bg/the-sovereign.webp` returned HTTP `403`, triggering the UI's clean monogram badges and procedural darkroom `9:16` card fallback with zero broken icons. Direct VM `curl` verified all `16/16` `.webp` assets return `200|image/webp`.

---

## Remaining Manual Checks

1. **Stripe / Billing Checkout URLs**: Set `VITE_CHECKOUT_URL_PRO_ANNUAL`, `VITE_CHECKOUT_URL_PRO_MONTHLY`, and `VITE_CHECKOUT_URL_DEEP_AUDIT` in production env config so the Upgrade Sheet CTA launches live checkout.
2. **Production Auth & Entitlements**: Replace the stub lookup in `resolveUserEntitlement` (`server/routes/analysisRouter.ts`) with verified session/billing DB lookup and ensure `ALLOW_DEV_TIER_HEADER` is unset in production.
3. **Persistent Lead Webhook**: Set `LEAD_WEBHOOK_URL` (e.g., Resend/ConvertKit/CRM endpoint) so `POST /api/leads` forwards beyond the bounded 500-entry in-memory ring.
4. **Real Android Device Audio Test**: Test live mic recording, the 1-tap `Record with device mic` native recorder fallback (`<input accept="audio/*" capture>`), and `Upload audio` on an Android device over HTTPS.
5. **Optional Static Audio Stems**: Drop bespoke royalty-free ambient stems into `public/audio/archetypes/<slug>.mp3` if you want pre-rendered audio files instead of the built-in Web Audio harmonic drone fallback.
6. **Persistent Rate Limiter Store (multi-instance prod)**: Move `createTieredRateLimiter` buckets from in-memory `Map` to Redis/Upstash if deploying across multiple server instances.
