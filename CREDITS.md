# Credits

**Own Opus** — alpha build.

## Data

- **Earth elevation** (pseudo-real terrain): NASA Earth Observatory, *Blue Marble: Next Generation* topography
  (`gebco_08_rev_elev_5400x2700.jpg`). Imagery by Jesse Allen, NASA's Earth Observatory, using data from the General
  Bathymetric Chart of the Oceans (GEBCO) produced by the British Oceanographic Data Centre.
  https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/topography-bathymetry-maps
- **Mars elevation** (pseudo-real terrain): Mars Global Surveyor, Mars Orbiter Laser Altimeter (MOLA) Mission
  Experiment Gridded Data Record, 4 pixels per degree (`megt90n000cb.img`), MOLA Science Team (Smith et al.), NASA
  Planetary Data System, Geosciences Node.
  https://pds-geosciences.wustl.edu/missions/mgs/megdr.html

Both are public domain: works of NASA, not subject to copyright in the United States, and the Earth image is drawn
from the GEBCO grid, which GEBCO places in the public domain. They are downsampled to 512 × 256 height maps
(`scripts/heightmapToTs.py`). No endorsement by NASA or GEBCO is implied; the data must not be used for navigation.

## Story and music

- The premise borrows an idea, not a text, from James Blish's story "A Work of Art" (1956); with thanks.
- Wolfgang Amadeus Mozart's music and life are in the public domain. All sound in the game is synthesised.
