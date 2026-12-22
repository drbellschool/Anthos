# Paraclete 2.0 — Discovery pilot integration

The existing private Discovery route and authenticated couple row remain the source of
truth. No alternate customer account, token, planner or frontend is introduced.
The production deployment source is feature/anthos-5-fidelity, not main.

## Deployment

1. Apply the additive Paraclete migration to the intended Supabase project. The
   existing RLS/service-role-only permissions on anthos_discovery_pilots are preserved.
   The separate private memory bucket accepts only JPEG with a 220 KB maximum; no
   anonymous/authenticated storage policies should grant access to it.
2. In the threefold-preview Vercel project, add **GOOGLE_MAPS_API_KEY** as a
   server-only sensitive production environment variable. Enable billing,
   Places API (New) and Geocoding API in the Google Cloud project.
   Routes API and Maps JavaScript API are not needed.
   Restrict the key to those APIs; configure Google Cloud quotas and billing alerts.
   Do not use a NEXT_PUBLIC key. Use a distinct restricted preview key with the
   isolated QA database if enabling provider-backed preview tests.
3. Deploy the existing production branch after tests pass. Without the Google key,
   the at-home workflow is available and the UI explicitly reports local research
   is unconfigured. No sample venue or fabricated booking is shown.
4. Verify the provider with an approved test couple: agree on a date, save any
   missing constraints, search, match cuisines, choose venues, edit actual estimates,
   approve each part and check the schedule, radius and budget. Confirm a restaurant and activity directly.
   API calls reserve a maximum per-pilot allowance before requesting Google; rejected
   or failed calls still count conservatively. The pilot's cap is 60 requests, not
   a dollar-denominated billing cap. Configure a provider-side quota as well.
5. Test mobile view, consent withdrawal, both distinct tokens, a stale proposal and
   concurrent votes. Test photo upload/read with a harmless synthetic photograph.

## Data and constraints

- Discovery's existing conservative budget and duration, overlapping dates, theme,
  survey answers, task preferences/completions and childcare are reused.
- Account ZIP is reused if consistent. Newly structured logistics include a common
  ZIP or city/state if needed (both spouses agree on the same area), per-spouse time window, search radius, dietary and access needs
  and an estimated childcare amount. The old survey remains readable. New pilot links
  last 35 days; existing links retain the expiry already communicated.
- Cuisines are private until both spouses vote. Restaurant options use local
  provider results, estimated price bands, published hours and known access/diet
  fields. Dietary needs Google cannot verify require explicit direct confirmation
  by both spouses, rather than invented provider support.
- Research uses Places Text Search and Geocoding only. The provider receives
  coarse ZIP or city/state location data and generic activity categories, not names or marriage
  answers. Persist only provider place IDs (permitted cache), independent user
  inputs, approval versions, applicability/verification status and request counts.
  Fresh provider details are transient, with Google Maps attribution. No
  bulk prefetch, cached names/reviews, device GPS, driving directions or routing API calls.
- All estimates are for two; meal estimate includes a 30% tax/tip allowance;
  the couple enters a transportation allowance and total travel time buffer for the schedule.
  Distance is straight-line mileage from the chosen ZIP/city center, not a driving distance or ETA.
  Verify published hours on the chosen weekday; venue availability, actual travel time,
  admission fees, menu prices, dietary safety and childcare require human confirmation.
- Both spouses vote on each version of dinner, activity, logistics and romantic
  moment. Replacement invalidates the changed part and dependent logistics only.
  Finalization requires the shared/solo stage gates, agreed date, both approvals,
  and a verification less than 24 hours old. Confirm actual travel arrangements before
  leaving. There is an explicit home fallback, not an invented local result.
- A private reflection and one device-resized JPEG per spouse can be saved on/after
  the agreed date after finalization. Memory photos are accessed through the same
  invitation authorization, not a public URL. Withdrawal hides the memory and retains
  its archived reference. The yearly cord is currently a design preview without a
  customer-authenticated memory reader; a future integration should use the saved
  group ID, petal, finalized date and consent state, never expose invitation hashes.

## Deliberate pilot limits

Discovery currently launches Money & Stewardship. This planner is theme-aware using
the saved theme and question reflections, but the existing survey/episode launcher
has not been generalized to the other eleven petals. Week 2 research is on demand
after Discovery, Week 3 co-planning can begin early, and Week 4 finalization follows
existing chapter completion gates. No paid automated background Places prefetch,
live ticket inventory, reservation creation, babysitter booking or automatic SMS
new reminders are included. Photos and reflections are durable now; the annual
dashboard presentation is not yet connected. AI is not required for venue discovery
or budget safety; theme-specific conversation prompts come from Discovery to avoid
a new model dependency or fabricated locations.

## Tests

`node --test tests/discovery-pilot.test.mjs tests/paraclete-planner.test.mjs`
Provider requests in unit tests are mocked, not billable live results.
