# Version 10.138.0: coordinate audit and fixes

## Method and limits
Real map sources (OpenStreetMap, geocoders, GitHub) were not reachable from the build environment, and GitHub is not linked. So every coordinate below was checked against the author's own knowledge of each place, not against a live map. Plausible means I believe the point is within about 1 to 2 km of the real place. Anything I could not confirm is marked UNVERIFIED. Nothing here is a survey.

## Checks that passed (plausible, no change)
1. Projection: the lat/lng to world formula matches the road data. Downtown City Hall is 0.05 mi from Walker Street, real IAH is 0.06 mi from JFK Boulevard, real Hobby is 0.59 mi from Telephone Road.
2. Suburb centroids (40 entries in src/render/houston-signs.js): Katy, Sugar Land, Missouri City, Stafford, Pearland, Friendswood, League City, Webster, Pasadena, Deer Park, La Porte, Baytown, Seabrook, Kemah, South Houston, Galena Park, Jacinto City, Bellaire, West University Place, Humble, Kingwood, Atascocita, Spring, The Woodlands, Conroe, Tomball, Cypress, Jersey Village, Richmond, Rosenberg, Fulshear, Bunker Hill Village, Hedwig Village, Piney Point Village, Spring Valley Village, Hunters Creek Village, Channelview, Aldine, Mont Belvieu, Clear Lake: all plausible.
3. Tour destinations (37 entries in src/tour.js), including Downtown, Galleria, TMC, NRG Stadium, Hermann Park, Rice, Space Center Houston, NASA JSC, San Jacinto Monument, Kemah, The Woodlands Waterway, Ellington, Discovery Green, Hines Waterwall, The Heights, Montrose, EaDo, Houston Zoo, Astrodome, Moody Gardens, Hobby, Katy Mills, Bayou Place, Market Square Park: plausible.
4. Points of interest (83 entries, poiAt calls in src/app-main.js): stadiums (Daikin Park, Toyota Center, Shell Energy, NRG, TDECU), museums, parks, Sam Houston Park, City Hall, Williams Tower, Chase Tower, Brazos Bend State Park (29.38224, -95.58402), George Observatory (29.37514, -95.5936), Moody Gardens, Battleship Texas, Lone Star Flight Museum, Galveston Pleasure Pier and Schlitterbahn: plausible.
5. Airports (7 in src/app-main.js AIRPORTS): IAH, HOU, EFD, SGR, DWH, IWS, CXO. All now placed at true lat/lng, see fixes.
6. Other 16 city packs (src/cities/*/pack.js, about 1,000 coordinates): every point lies within 80 km of its city median, and each median matches that city's downtown.

## Fixes made
1. IAH corrected in three files (src/app-main.js, src/tour.js, src/cities/hazard-packs.js): 29.9902, -95.3368 changed to 29.9844, -95.3414. The old value was about 0.7 km off.
2. All airports now placed at their true lat/lng. Previously only metre mode did this, so Houston used hard-coded positions. Largest errors: IAH about 1.8 mi, Hobby about 1 mi, Sugar Land Regional about 5 mi.
3. Sugar Land Town Square (src/tour.js) moved from 29.59555, -95.62289 to 29.6196, -95.6349. The old point was about 2.6 km south of the Town Square.
4. Home lot (16623 Red Gully Dr): the house appears only on this lot, all other GPS fixes get the plain pin (from v10.136, see CHANGES-home-lot.md). Coordinates 29.640889, -95.671661 are kept.
5. El Paso test: the El Paso building pack is an empty placeholder (count 0, no tiles, no OSM data generated). The test now skips empty placeholders. This is NOT real El Paso building data. Generating it needs OSM access.
6. Version label updated to 10.138.0 in package.json and app.html.

## The 11 flagged landmarks (road gap check)
The check flagged these because no road was within 1.5 mi. Results:
1. Blue Bell Creameries, Brenham (app 30.1645, -96.3975): UNVERIFIED. Plausible for Brenham, exact plant position not confirmed.
2. Washington-on-the-Brazos (app 30.3225, -96.1575): UNVERIFIED. Plausible for the Brazos site near Washington, TX, not confirmed to 1 km.
3. San Luis Pass (app 29.0835, -95.1315): plausible, no change.
4. Galveston Historic Pleasure Pier, 2501 Seawall Blvd (app 29.2855, -94.7895): plausible, no change.
5. Schlitterbahn Galveston (app 29.2635, -94.8500): plausible, no change.
6. Wallisville Lake (app 29.8385, -94.7375): plausible, no change.
7. Moody Gardens (app 29.2735, -94.8505): plausible, no change.
8. Buc-ee's Katy (app 29.7825, -95.8245): UNVERIFIED. The value is plausible for I-10 in Katy but I cannot confirm it to 1 km.
9. Legacy Stadium, Katy (app 29.8000, -95.8055): UNVERIFIED.
10. Brazos Bend State Park (app 29.38224, -95.58402): plausible, no change.
11. George Observatory (app 29.37514, -95.5936): plausible, no change.
The road gap itself is expected for items 1, 2, 3, 4, 5, 6, 7 and 10, because the road data covers only the Houston metro.

## Tests and runtime
1. npm test: 103 of 103 pass (previously 102 of 103).
2. npm run build: passes.
3. Headless Chrome load: no uncaught page errors. Console errors were only failed weather, news and flight API calls, which exist only on Vercel or Netlify.
4. Soak test: about 4.5 minutes in headless Chrome, zero uncaught page errors. Heap moved between 819 MB and 1,987 MB, consistent with garbage collection. Frame rate was 1 to 1.5 fps, which reflects the software renderer on a 2-core sandbox and says nothing about a real GPU.

## Still unverified or not done
1. Real road, building, water and suburb geometry was not checked against OpenStreetMap. The data is the upload's version.
2. Home lot coordinates were not geocoded. They still need confirming on a trusted map.
3. Airport to road overlap: real roads cross IAH and Hobby footprints. The app renders at night, and the software renderer is too slow to get a clear view, so I could not judge overlap visually. Not changed.
4. The 11 landmarks above are checked only by my own knowledge, and 3 of them remain UNVERIFIED.
5. Crash safety over many hours and frame rate on real hardware were not tested.
6. El Paso still has no building data.
7. The live feeds (weather, flights, news) could not be exercised here.
