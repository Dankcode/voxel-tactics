import batonRougeThirdStreet from '../../../client/public/places/baton-rouge-third-street/layers.json' with { type: 'json' };
import batonRougeSherwoodFlorida from '../../../client/public/places/baton-rouge-sherwood-florida/layers.json' with { type: 'json' };
import batonRougeOldStateCapitol from '../../../client/public/places/baton-rouge-old-state-capitol/layers.json' with { type: 'json' };
import philadelphiaIndependenceHall from '../../../client/public/places/philadelphia-independence-hall/layers.json' with { type: 'json' };

export const PLACE_MAPS = Object.freeze([
    { id: "baton-rouge-third-street", name: "Third Street · Baton Rouge", theme: "Downtown", objectiveName: "Fuqua Hardware Store Building",
      text: "Downtown Baton Rouge built by Geo-voxel from OpenStreetMap and USGS 3DEP: the Third Street storefront row, Florida and 4th Street, the surface lot and the Capitol City Press building.",
      reference: "/places/baton-rouge-third-street/reference.png", layers: batonRougeThirdStreet,
      build: {}, bakeSeeds: [1] },
    { id: "baton-rouge-sherwood-florida", name: "Sherwood & Florida · Baton Rouge", theme: "Strip centre", objectiveName: "Asian Supermarket",
      text: "The Sherwood Forest Blvd × Florida Blvd crossing in Baton Rouge, built by Geo-voxel from OpenStreetMap and USGS 3DEP: the divided boulevards and their slip lanes, the Sherwood Plaza car park, the corner pad and the Asian Supermarket / Dollar Tree building at 11244 Florida Blvd.",
      reference: "/places/baton-rouge-sherwood-florida/reference.png", layers: batonRougeSherwoodFlorida,
      build: {}, bakeSeeds: [1] },
    { id: "baton-rouge-old-state-capitol", name: "Old State Capitol · Baton Rouge", theme: "Landmark", objectiveName: "Old State Capitol",
      text: "Louisiana's Gothic Revival Old State Capitol (1847–52) on North Boulevard, its square and neighbours, built by Geo-voxel from OpenStreetMap, Wikidata and USGS 3DEP.",
      reference: "/places/baton-rouge-old-state-capitol/reference.png", layers: batonRougeOldStateCapitol,
      build: {}, bakeSeeds: [1] },
    { id: "philadelphia-independence-hall", name: "Independence Hall · Philadelphia", theme: "Landmark", objectiveName: "Independence Hall",
      text: "Independence Hall (1753) on Chestnut Street and Independence Square, Philadelphia, built by Geo-voxel from OpenStreetMap, Wikidata and USGS 3DEP.",
      reference: "/places/philadelphia-independence-hall/reference.png", layers: philadelphiaIndependenceHall,
      build: {}, bakeSeeds: [1] }
]);
