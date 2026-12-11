# Change note: Houston map accuracy

## What was checked
1. The projection (lat/lng to world units) matches the road data. Downtown City Hall sits 0.05 mi from Walker Street, real IAH sits 0.06 mi from JFK Boulevard, and real Hobby sits 0.59 mi from Telephone Road.
2. The airports were the main error. IAH and Hobby were placed about 1 to 2 miles from their real positions, and Sugar Land Regional was about 5 miles off.
3. 82 landmark coordinates were checked against the road network. The 11 flagged are either outside the road data (Galveston, Brenham, the far west edge) or rural, so no other coordinate fix was needed.

## What changed
1. IAH corrected to 29.9844, -95.3414 in src/app-main.js, src/tour.js and src/cities/hazard-packs.js. The old value was 29.9902, -95.3368.
2. Every airport is now placed at its true lat/lng. Before, this only happened in metre mode, so Houston used hard-coded positions.

## Known limits
1. The road, building and water data come from the upload. The build environment cannot reach OpenStreetMap, so the data was not refreshed.
2. Airport pads may now sit closer to real roads, because they are at their real locations.

## Checks run
1. npx vite build: passes.
2. npm test: 102 of 103 pass. The failing check is the El Paso building data (a 176 byte placeholder in the original upload), which was already failing.
