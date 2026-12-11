# Change note: home-lot marker

## What changed
1. The house model and house pin now appear only when the GPS fix is on the home lot: 16623 Red Gully Dr, Sugar Land, TX 77498. The coordinates live in src/core/home-lot.js.
2. Every other location you allow shows the plain blue location pin with no house.
3. The house is no longer clickable away from home.
4. The "My place" card text now matches this behaviour.

## Files
1. src/core/home-lot.js (new): HOME_LOT, isAtHomeLot(), metersBetween()
2. src/app-main.js: updateUserMarker() and flyToMyLocation() rewired, tower-pick guard for the hidden house, POI text.
3. tests/home-lot.test.js (new): 8 checks for the at-home rule.

## Checks run
1. node --test tests/home-lot.test.js: 8 of 8 pass.
2. npx vite build: passes.
3. npm test: 102 of 103 pass. The failing check is osm-buildings.test.js ("elpaso: expected hundreds of buildings"). The elpaso data file is a 176 byte placeholder in the original upload, so this was already failing before this change.

## Notes
The home coordinates (29.640889, -95.671661) were already in the code. They could not be re-checked against the street address from the build environment. Please confirm they sit on your lot.
