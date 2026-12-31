# Credits

**Own Opus** — alpha build.

## Data

- **Earth elevation and sea floor** (pseudo-real terrain, `earthRelief.bin`): NOAA National Centers for Environmental
  Information, *ETOPO 2022 15 Arc-Second Global Relief Model* (2022), the 60 arc-second ice-surface grid.
  https://doi.org/10.25921/fd45-gt74. NOAA's metadata record names CC0 1.0 (read on 2026-12-26). Made smaller to 5400 × 2700
  points, summits and deeps kept, and packed (`scripts/relief/`).
- **Earth climate zones** (the coarse map they are worked out on): NASA Earth Observatory, *Blue Marble: Next Generation*
  topography (`gebco_08_rev_elev_5400x2700.jpg`). Imagery by Jesse Allen, NASA's Earth Observatory, using data from the
  General Bathymetric Chart of the Oceans (GEBCO) produced by the British Oceanographic Data Centre.
  https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/topography-bathymetry-maps
- **Earth's land colour from space** (pseudo-real, `earthPictures.bin`): NASA Earth Observatory, *Blue Marble: Next
  Generation*, July 2004 (`world.200407.3x21600x10800.jpg`), produced by Reto Stöckli. Its sea is taken out and it is
  packed in pieces (`scripts/earth/`).
  https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-map/
  Terms as read on 2026-12-25: that page states none; the Blue Marble's main page asks whoever uses or republishes the
  maps to credit "NASA Earth Observatory"
  (https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/).
- **Earth's city lights from space** (the same file): NASA Earth Observatory, *Black Marble* 2016
  (`BlackMarble_2016_3km_gray.jpg`), made smaller to 10800 × 5400.
  https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps
  Credit: NASA Earth Observatory images by Joshua Stevens, using Suomi NPP VIIRS data from Miguel Román, NASA's Goddard
  Space Flight Center
  (https://science.nasa.gov/earth/earth-observatory/night-light-maps-open-up-new-applications-90008/, read on 2026-12-26).
  Neither page states terms.
- **The Moon's ground** (pseudo-real, `moonPicture.webp`): NASA's Scientific Visualization Studio, *CGI Moon Kit* (2019), the colour
  map `lroc_color_poles_8k.tif`, 8192 × 4096, made grey and packed (`scripts/moon/picture.py`). Visualizer Ernie Wright (USRA),
  scientist Noah Petro (NASA/GSFC); from the LROC WAC Color Mosaic (NASA/GSFC/Arizona State University) and the laser altimeter
  (LOLA) of the Lunar Reconnaissance Orbiter.
  https://science.nasa.gov/svs/cgi-moon-kit
  Fetched on 2026-12-28, sha256 `4af8b0cd4d50c308…edb4ef`. Read that day: the page states no
  terms and asks for no particular credit line.
- **NASA's general terms**, for these pictures (https://www.nasa.gov/nasa-brand-center/images-and-media/, read on
  2026-12-25): NASA's pictures are generally not subject to copyright in the United States; NASA is to be named as the
  source; nothing may suggest that it endorses a product; its logos are not free to use; a picture of someone else's is
  marked with the holder's name (none of the pages above was seen to mark one). That these general terms cover them: not verified,
  their own pages do not say so.
- **The Oka's and the Volga's course** (`src/universe/realRivers.json`): made with Natural Earth 5.0.0, public domain; smoothed
  and cut to the part below Moscow (`scripts/rivers/cityRivers.mjs`). https://www.naturalearthdata.com/
- **Outlines of lakes** (`src/universe/lakes.ts`): Natural Earth 5.0.0, public domain; simplified. https://www.naturalearthdata.com/
- **Places of the great landmarks of Mars** (`src/universe/landmarks.ts`): USGS, Gazetteer of Planetary Nomenclature. https://planetarynames.wr.usgs.gov/
- **Mars elevation** (pseudo-real terrain): Mars Global Surveyor, Mars Orbiter Laser Altimeter (MOLA) Mission
  Experiment Gridded Data Record, 4 pixels per degree (`megt90n000cb.img`), MOLA Science Team (Smith et al.), NASA
  Planetary Data System, Geosciences Node.
  https://pds-geosciences.wustl.edu/missions/mgs/megdr.html

- **Streets, houses, trees, squares and shores of New York, London, Moscow and Paris** (`assets/city-map-*.json` of the page):
  © OpenStreetMap contributors, https://www.openstreetmap.org/copyright, under the Open Database License (ODbL) 1.0,
  https://opendatacommons.org/licenses/odbl/1-0/. Cut to the middle of each city, simplified and turned into metres round it
  (`scripts/cities/`). That file is a derived database and is offered to everybody under the same licence. Shops, brands and people in the
  streets are invented.
- **Cape Canaveral's shores** (`src/universe/shores/`): US Census Bureau, 2024
  TIGER/Line Shapefiles, area water; simplified, and drawn together for the 1:100 Earth. A work of the US government, free to use. No endorsement by the Census Bureau is implied.

The NASA height data is public domain: works of NASA, not subject to copyright in the United States, and the Blue Marble
topography image is drawn from the GEBCO grid, which GEBCO places in the public domain. They are downsampled to
512 × 256 height maps. No endorsement by NOAA, NASA or GEBCO is implied; the data must not
be used for navigation.

## People

Bodies, heads and movement of the people near you, where the free ones are drawn (`scripts/bodies/free/`). Skin, brows, lashes, hair and clothes
are our own, made in code. All of them are invented.

- **Shapes of body and head, skeleton, eyes**: MakeHuman's own assets (base mesh hm08, its shapes, weights and eyes), released under CC0 1.0.
  http://www.makehumancommunity.org
- **Her walk, the run, and the poses the skin is fitted by**: Mesh2Motion, CC0 1.0. https://github.com/Mesh2Motion/mesh2motion-app
- **His walk**: the CMU Graphics Lab Motion Capture Database, subject 137, take 26, a piece of 1.2 s fitted to our
  skeleton, from the BVH files made of it by B. Hahne. The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

## Libraries

three.js, Vue, Vue Router and Pinia (MIT); Rapier (Apache 2.0). The page has the full texts in `licences.txt`.

## Story and music

- The premise borrows an idea, not a text, from James Blish's story "A Work of Art" (1956); with thanks.
- Wolfgang Amadeus Mozart's music and life are in the public domain. All sound in the game is synthesised.
- **Apollo 11**: two radio lines are quoted from NASA, *Apollo 11 Technical Air-to-Ground Voice Transcription* (GOSS NET 1), 1969. NASA does not endorse this game.
