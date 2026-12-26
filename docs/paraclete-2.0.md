# Paraclete 2.1 — Adventure Discovery and early planning

## Current implementation

Both enrollment types use the existing private Anthos customer-experience entrypoint. The authenticated enrollment kind determines which experience is rendered, not the URL path. A Paraclete pilot starts in the existing admin Paraclete tab, generates an individual private link for each verified spouse using the same customer URL generator, and requires no Discovery survey or Deep Dive. Discovery and Paraclete can coexist for the same couple with independent status, state, consent and retirement. Previously issued Paraclete links remain valid and normalize to the common entry path after authentication; their tokens, submissions and approvals remain unchanged. The premium Paraclete layout is selected only for Paraclete enrollments. No separate customer page, alternate accounts, new database table or client secrets. The live deployment branch is `feature/anthos-5-fidelity`.

- Discovery interests remain separate from date planning. A standalone Paraclete pilot starts directly with each spouse’s time, budget, dates, childcare and Adventure Discovery preferences. Shared planning unlocks only when both explicitly share. Existing Discovery enrollments retain their saved journey and previously entered planning details. Shared budget and
  time are the more restrictive of the two spouses' limits.
- Adventure Discovery asks about scope, distance, mood, interests and an optional
  note. Existing coarse ZIP/city, time window and childcare estimate are reused.
  The distance is a straight-line geographic bound (up to 350 miles), not a
  calculated driving distance or duration. Each spouse's new interests remain
  private until both spouses submit. Saved legacy dietary/accessibility values
  are ignored; no new fields or mandatory cuisine matching. Older cuisine
  preferences can still influence ordering, not eligibility.
- Google Places searches use common activity interests and coarse area data.
  A single ranked shortlist of up to three curated adventures uses Google,
  Ticketmaster and Viator leads when enabled. The planner prefers variety
  across providers and shared interests, and reserves one extra restaurant
  search per enabled external provider if needed. Meals are paired within
  12 straight-line miles of a known venue or approximate Viator city center.
  Each proposal includes estimated transport/childcare, planned time blocks,
  activity cost (or pending price), and the existing shared approval workflow.
  Fewer than three options are shown when only fewer fit the date and budget.
  Extra options remain accessible in a collapsed section.
  Meal prices are estimates for two with tax/tip. Unknown activity costs must
  be entered before verification; all bookings are made by the couple.
- Date and budget/schedule verification plus per-component mutual approvals
  are required for finalization. No Deep Dive gate; target deadline is 14 days
  before the agreed date. Short-notice dates remain possible with a warning.
  Finalization is not a reservation or proof of current ticket availability.
- After finalization the couple sees only its relevant booking, ticket,
  childcare and budget/timing confirmations. Either spouse can check them off;
  a change to its associated proposal version or date invalidates the item.
  Memory is available on/after the date; existing private photo storage remains.
  No new SMS reminders are automatically sent by this change.
- Google data and Ticketmaster event results are transient; only provider place
  IDs, user inputs, pair IDs, progress and accounting are persisted. Every
  Google research call is reserved against the existing 60-call limit; the
  optional provider requests and regional meal searches are also counted. Add provider quotas separately.

## Credentials and affiliate rollout

Set sensitive server-side environment variables in `threefold-preview`, not
client JS, public environment variables, source control, or chat. Use isolated
preview credentials and a separate QA database; do not use live couple data
for build verification. Existing `GOOGLE_MAPS_API_KEY` uses Places API (New)
and Geocoding; no Maps JavaScript or Routes integration is required.

1. [Ticketmaster Developer Portal](https://developer.ticketmaster.com/): add
   `TICKETMASTER_API_KEY` (Consumer Key). The optional adapter searches the
   agreed date/geographic radius, filters by local date, venue start time,
   status and known minimum cost, and exposes official links in the curated
   date shortlist. Published local event start times anchor meal scheduling. No live inventory/availability guarantee. Apply separately to the
   [affiliate program](https://developer.ticketmaster.com/partners/) for approved
   tracking; referral link conversion is not enabled by this change.
2. [Viator Partner Program](https://partnerresources.viator.com/): apply for
   Affiliate API Basic Access. Set production-only `VIATOR_API_KEY`; optional
   `VIATOR_SANDBOX_API_KEY` is required for live preview testing. Credentials alone do not activate the integration. Set `PARACLETE_VIATOR_ENABLED=1` only in the intended environment after successful provider verification; production stays off until verified. Run the
   destination-cache migration before activation. The adapter uses a shared
   weekly taxonomy cache, up to four US destination cities inside the agreed
   geographic radius, selected date, duration, and conservative starting price
   ceiling (half the remaining couple budget). It ranks by shared interests;
   costs, city-center distances, availability and timing remain estimates.
   Preserves provider-returned affiliate URLs and displays a commission
   disclosure. Select a curated experience and use booking links to confirm times,
   meeting point and total cost. Standalone saved ideas remain available.
   No automatic reservations. Live authentication and affiliate credit still
   need verification; production credentials are never used in preview.
3. [Expedia Group Travel Creator Program](https://partner.expediagroup.com/en-us/solutions/build-your-travel-experience/travel-creator-program):
   apply for an account covering Expedia, Vrbo and Hotels.com. Request search
   API access and the permitted deep-link method for AI-personalized web apps.
   Lodging API, nightly availability, multi-day itinerary planning and referral
   attribution are not yet integrated. Never assume an affiliate account is
   approved for live inventory API access. Do not invent tracking codes.

Use approved affiliate links only with clear disclosure. Prioritize the best
experience for the couple whether or not it earns a commission.

## Pilot boundaries

Overnight/weekend and city/regional preferences can be saved, but current
itinerary verification is still same-day. Google searches the shared area, not
an exhaustive independent search of each city; separately discovered date-specific
Ticketmaster events and Viator experiences now support selection in the same
itinerary and couple approvals. Paraclete rechecks date-filtered provider results,
the meal's published hours, radius/city-center and budget before finalization.
It does not check live ticket inventory, exact Viator meeting points or slots.
The couple confirms the final activity price, start time and duration, then
completes the existing Week 3 booking confirmation. Travel allowances are
editable heuristic estimates (no routing or GPS); verify actual travel time.
Provider search and meal lookups have bounded request accounting. Provider IDs,
couple-accepted planning inputs, approval state and date are persisted; provider
names, URLs and raw responses are refreshed when needed.
No automatic bookings, hotel availability, AI web research, calendar reminders
or customer dashboard memory presentation are implemented here. Next: regional
exact activity inventory/meeting-point checks where partner permissions allow,
lodging integration, opt-in Week 3 reminders, and live provider tests after credentials are supplied.

## Tests

`node --test tests/discovery-pilot.test.mjs tests/paraclete-planner.test.mjs tests/paraclete-viator.test.mjs tests/paraclete-curation.test.mjs`

Provider fixtures are mocked, not billable live results. Before promoting this
update, test both spouse links, mobile layout, early finalization and shared
confirmation state in a protected QA deployment.

## Date Discovery after date agreement

The premium pilot places the discovery action before the preference review. Confirmed overnight trips can browse lodging leads, meal estimates and main-day activities/events without opting into a day-only itinerary. Venue records remain transient; only provider IDs, the agreed trip key and both spouses' favorite IDs are stored in the existing JSONB state. Favorites are shared between verified spouses, cleared when dates or planning constraints change, and do not constitute approvals or reservations. Lodging listings from Google Places do not establish nightly rates or date-specific vacancies. A full multi-day itinerary with lodging quotes remains a later planning step. The sample preview uses fictional data only; live provider access is enabled only through existing configured credentials.

## Ordered premium planning rail

The couple-facing journey now derives Dates, Explore, Plan, Confirm and Memories from saved agreement, proposal, finalization, arrangements and return-date/memory state. It opens the current accessible stage rather than appending the full planning form. Completed stages can be reopened; future stages remain locked. Overnight discovery offers one category and one lead at a time, curated day-trip adventures have a pager, and itinerary review separates meal, activity, timing, romantic moment and total. Navigation state is presentation-only. All existing server authority, approvals, budget rules and overnight scope limitations are unchanged. The compact agreed-trip header keeps the date, area and total budget visible.
