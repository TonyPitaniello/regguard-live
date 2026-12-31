# City fee weekly checklist

Do not publish if any answer below is no. No new metro. No new sample address. No permit total.

Rotation, two cities a week: Dallas, Plano, Austin, Round Rock, Fort Worth, Frisco, McKinney, Irving, Arlington, Garland, Richardson, Carrollton, Houston, San Antonio, Phoenix, Mesa, Atlanta, Loudoun County, Prince William County, New Albany, Columbus, Hillsboro, Dallas, Austin.

## Steps

1. Open the official URL for the two cities due this week. Write Source, that URL, and today's date. If the city has no URL below, look up the city building-permit fee schedule and mark the fee Unverified. Delete any dollar that is not on the schedule opened today. Copying a dollar from the current page does not count.
2. Edit that city in `frontend/scripts/city-schedules.json` and set `checked` to today. Title is `{City}, {ST} commercial permit fee schedule | Reg Guard`. H1 stays `{City} commercial permit fees`.
3. Run `npx tsx scripts/emit-city-html.ts` in `frontend/`. It rebuilds the city page, the comparison on `/permit-fees`, `llms.txt`, and the sitemap. If you edit a hand-written page, pass its path so its sitemap date moves. If a figure quoted in the hub FAQ changes, update `hubFaq` too.
4. Fort Worth week only: re-check the HOLD for 9999 Chapin School Road in `frontend/public/sample/dc-chapin-card.html`. Any other week: no sample change.

## Human check

1. Does every dollar in this draft appear on the official schedule opened today, with that URL and today's date?
2. Does this draft stay a planning aid labeled Source or Unverified, with no permit total, no ESA, no interconnection study, no AHJ filing, no legal advice, and no city outside the 22?
3. Is the only next action the existing free city lookup, and on the Fort Worth week the existing Chapin HOLD?

## Official URLs

- Arlington: https://www.arlingtontx.gov/files/assets/city/v/1/planning-and-development-services/documents/permit-applications-amp-forms/planning-development-services-fee-schedule_10.1.2026_1.pdf
- Atlanta: https://www.atlantaga.gov/government/departments/city-planning/zoning-development-permitting-services/getting-started-with-our-zd-p-services
- Austin: https://austin.widen.net/s/jwhpzhhrnp/fees_commercial
- Carrollton: https://ecode360.com/45829496
- Columbus: https://www.columbus.gov/files/sharedassets/city/v/14/bzs/fee-schedule/2026-combined-development-related-fee-schedule.pdf
- Dallas: https://dallascityhall.com/departments/sustainabledevelopment/buildinginspection/DCH%20documents/DSDFees%20%281%29.pdf
- Fort Worth: https://www.fortworthtexas.gov/files/assets/public/v/11/development-services/documents/resources-applications-forms-videos/f/fee-schedule-oct-2026.pdf
- Frisco: https://www.friscotexas.gov/DocumentCenter/View/864/Permit-Fee-Schedule-PDF
- Hillsboro: https://www.hillsboro-oregon.gov/home/showpublisheddocument/10640/639229164552200000
- Houston: https://cohweb.houstontx.gov/FIN_FeeSchedule/default.aspx
- Irving: https://irvingtx.gov/gov-rates-fees
- Loudoun County: https://www.loudoun.gov/DocumentCenter/View/170206/Fee-Schedule_2022-Update
- McKinney: https://www.mckinneytexas.org/DocumentCenter/View/358/Fee-Schedule
- Mesa: https://www.mesaaz.gov/files/assets/public/v/7/government/omb/fees-charges/development-services-fees.pdf
- New Albany: https://newalbanyohio.org/wp-content/uploads/2026/10/Commercial-Fees-Schedule.pdf
- Phoenix: https://www.phoenix.gov/content/dam/phoenix/pddsite/documents/impact-fees/fee-schedule.pdf
- Plano: https://content.civicplus.com/api/assets/465fd3b7-2f75-4bb6-9044-6a62da9fd3ba
- Prince William County: https://www.pwcva.gov/assets/2021-04/12288.pdf
- Richardson: https://library.municode.com/tx/richardson/codes/code_of_ordinances?nodeId=PTIICOOR_APXBMAFESC
- Round Rock: https://www.roundrocktexas.gov/wp-content/uploads/2025/11/pds-fees-summary.pdf
- San Antonio: https://docsonline.sanantonio.gov/DSDUploads/CurrentFeeSchedule.pdf

Due soon:

- Columbus: the 2027 schedule takes effect January 13, 2027. Replace the 2026 lines then: https://www.columbus.gov/files/sharedassets/city/v/2/bzs/fee-schedule/2027-fee-schedule.pdf
- Garland: https://www.garlandtx.gov/2152/Building-Permit did not open on December 31, 2026. The page is noindex until an entry is added to `city-schedules.json`.

## Refusals

No paid affiliates, fake reviews, or purchased backlinks. No SMS or email to people who did not ask. No claim that Reg Guard files permits, replaces an ESA, or studies interconnection. No blanket refund.
