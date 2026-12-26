# City fee weekly checklist

Do not publish if any answer below is no. No new metro. No new sample address. No permit total.

Rotation, two cities a week: Dallas, Plano, Austin, Round Rock, Fort Worth, Frisco, McKinney, Irving, Arlington, Garland, Richardson, Carrollton, Houston, San Antonio, Phoenix, Mesa, Atlanta, Loudoun County, Prince William County, New Albany, Columbus, Hillsboro, Dallas, Austin.

## Steps

1. Open the official URL for the two cities due this week. Write Source, that URL, and today's date. If the city has no URL below, look up the city building-permit fee schedule and mark the fee Unverified. Delete any dollar that is not on the schedule opened today. Copying a dollar from the current page does not count.
2. Draft the city page from `frontend/scripts/emit-city-html.ts`. Title: `{City} commercial permit fee schedule`. H1 stays `{City} commercial permit fees`. Keep the existing "Run a free {City} site lookup" button.
3. Make that city's bullet in `frontend/public/seo/permit-fees.html` match the city page on the fee fact.
4. Fort Worth week only: re-check the HOLD for 9999 Chapin School Road in `frontend/public/sample/dc-chapin-card.html`. Any other week: no sample change.

## Human check

1. Does every dollar in this draft appear on the official schedule opened today, with that URL and today's date?
2. Does this draft stay a planning aid labeled Source or Unverified, with no permit total, no ESA, no interconnection study, no AHJ filing, no legal advice, and no city outside the 22?
3. Is the only next action the existing free city lookup, and on the Fort Worth week the existing Chapin HOLD?

## Official URLs

- Dallas: https://dallascityhall.com/departments/sustainabledevelopment/buildinginspection/DCH%20documents/DSDFees%20%281%29.pdf
- Plano: https://content.civicplus.com/api/assets/465fd3b7-2f75-4bb6-9044-6a62da9fd3ba
- Austin portal: https://www.austintexas.gov/development-services/fees
- Austin commercial schedule: https://austin.widen.net/s/jwhpzhhrnp/fees_commercial
- Round Rock: https://www.roundrocktexas.gov/wp-content/uploads/2025/11/pds-fees-summary.pdf
- Fort Worth: https://www.fortworthtexas.gov/files/assets/public/v/11/development-services/documents/resources-applications-forms-videos/f/fee-schedule-oct-2026.pdf
- San Antonio: https://docsonline.sanantonio.gov/DSDUploads/CurrentFeeSchedule.pdf
- Phoenix: https://www.phoenix.gov/content/dam/phoenix/pddsite/documents/impact-fees/fee-schedule.pdf
- Mesa: https://www.mesaaz.gov/files/assets/public/v/7/government/omb/fees-charges/development-services-fees.pdf
- Atlanta: https://www.atlantaga.gov/government/departments/city-planning/zoning-development-permitting-services/getting-started-with-our-zd-p-services
- Hillsboro: https://www.hillsboro-oregon.gov/home/showpublisheddocument/30163/638378997346170000
- Loudoun County: https://www.loudoun.gov/DocumentCenter/View/170206/Fee-Schedule_2022-Update
- Prince William County: https://www.pwcva.gov/assets/2021-04/12288.pdf
- New Albany: https://newalbanyohio.org/wp-content/uploads/2026/10/Commercial-Fees-Schedule.pdf
- Columbus: https://www.columbus.gov/files/sharedassets/city/v/13/building-and-zoning/fee-schedule/2026-combined-development-related-fee-schedule.pdf

No URL yet. Mark the fee Unverified until the schedule is opened: Frisco, Arlington, Irving, Garland, McKinney, Richardson, Carrollton, Houston.

## Refusals

No paid affiliates, fake reviews, or purchased backlinks. No SMS or email to people who did not ask. No claim that Reg Guard files permits, replaces an ESA, or studies interconnection. No blanket refund.
