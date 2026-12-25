const T = (id, name, where, mood, rows) => ({ id, name, where, mood, rows });
export const THEMES = Object.freeze([
    T('street-cover', 'Street cover', 'crates on 130 of 144 generated maps, barrels on 124, sandbags on 117', 'an ordinary American town street that soldiers have fought over: sun-faded, scuffed, dusty at the base', [
        ['crates', 'a pair of military supply crates: pale pine planks, dark steel corner straps, rope handles, a stencilled white triangle, chipped edges'],
        ['barrel', 'a steel oil drum in faded red paint: rolled ribs, rust along the rims, a scraped band, an oil stain running down'],
        ['sandbags', 'stacked hessian sandbags: coarse woven sacking, stitched ends, damp dark bags at the bottom, sand spilling from one torn seam'],
        ['barrier', 'two concrete road barriers: cast grey concrete, form marks, tyre scuffs, a faded red and white stripe, small chips showing gravel']]),
    T('roofs-and-pavement', 'Roofs and pavement', 'roof units on 107 maps, planters on 108, benches on 94', 'the roofs and pavements of the same worn town', [
        ['hvac', 'a rooftop air-conditioning unit: painted sheet-metal panels, louvred grilles on the sides, a round fan guard on top, rust at the screws, a yellow service sticker without letters'],
        ['planter', 'two concrete street planters with low flowering bushes: stained concrete, dark soil, dense green leaves, small orange and white flowers'],
        ['bench', 'a park bench: worn varnished slats, black cast-iron legs, a few pale scratches'],
        ['spool', 'a wooden cable drum: raw pine boards, steel bolts, black cable still wound round the core']]),
    T('vehicles', 'Vehicles', 'cars, pickups and lorries on 70 of 72 sites and worlds', 'parked for weeks in the open: pale dust, a few dents, dull chrome. All bodywork is plain light grey-white so the game can recolour it', [
        ['sedan', 'an eighties four-door saloon car: light grey-white paint, dark glass with soft sky reflections, chrome bumpers, red tail lamps, grey hubcaps, black tyres'],
        ['pickup', 'an old American pickup: light grey-white paint, dark glass, a scratched steel load bed, black tyres, mud along the sills'],
        ['truck', 'a delivery lorry: light grey-white cab, canvas-covered load area with straps and seams, dark glass, black tyres, steel fuel tank'],
        ['bus', 'a city bus: light grey-white body, a long row of dark windows, folding doors, rubber seals, dust on the lower panels']]),
    T('living-room', 'Living room', 'sofas, armchairs and tables on 105 to 110 maps', 'a nineteen-nineties family home left in one afternoon: soft, ordinary, a little worn', [
        ['sofa', 'a two-seat sofa: woven green-grey cloth, piped seams, sagging cushions, a folded knitted blanket, short dark wooden feet'],
        ['armchair', 'an armchair of the same green-grey cloth: worn pale on the arms, one button missing'],
        ['coffee_table', 'a low wooden coffee table: oak veneer, ring marks from cups, a folded newspaper without readable letters'],
        ['bookcase', 'a tall oak bookcase, full: worn book spines in many muted colours, a few gaps, a small framed photo of a landscape, dust on the shelves']]),
    T('office-and-desk', 'Offices and control rooms', 'desks and counters on 98 maps, server racks on 58', 'a government field office that works at night', [
        ['desk', 'an office desk with a computer monitor: scratched laminate top with papers and a mug ring, thin steel legs, a dark screen, vents on its back'],
        ['counter', 'a long reception counter: wood-panel front, worn laminate top, a scuffed kick plate, one panel replaced with a lighter one'],
        ['packing', 'a sturdy packing table: battered plywood top, steel frame, taped brown boxes and plastic tubs on top, a shelf below'],
        ['servers', 'two server racks: black steel frames, rows of drives, small green and amber lamps, ventilation mesh, bundled cables at the back']]),
    T('bedroom', 'Bedrooms and motel', 'beds on 82 maps, wardrobes on 74', 'a motel room and a family bedroom, both slept in last night', [
        ['bed', 'a single bed: white sheet, folded grey-blue blanket, a dented pillow, a simple wooden headboard'],
        ['double_bed', 'a double bed: rumpled cream sheets, a quilt with a small flower pattern, two pillows, a walnut headboard'],
        ['wardrobe', 'a two-door wardrobe: walnut veneer, brass handles, one door not quite shut, scuffs at the base'],
        ['nightstand', 'a bedside table with a small lamp on it: walnut, one drawer with a brass knob, a cream lampshade']]),
    T('kitchen-and-diner', 'Kitchen and diner', 'kitchens, fridges and diner furniture on 50 to 60 maps', 'a roadside diner and a small home kitchen: grease, steel and faded enamel', [
        ['kitchen', 'a kitchen run with cooker, sink and cupboards: cream enamel doors above and below, steel worktop, four black gas rings, a steel sink with a tap'],
        ['fridge', 'a tall old fridge-freezer: rounded cream enamel, chrome handles, a few magnets and a child’s drawing, rust at the bottom edge'],
        ['bar', 'a diner bar with three stools: ribbed steel front, red vinyl edge, laminate top, chrome stools with red seats, an old till'],
        ['booth', 'a diner booth bench: red vinyl with white piping, one taped tear, a chrome kick rail']]),
    T('stores-and-workshop', 'Stores and workshop', 'racks on 63 maps, pallets on 81, workbenches on 26', 'the back of a hardware shop and a garage at closing time', [
        ['rack', 'a warehouse rack: orange and blue steel uprights, wooden shelves, brown boxes, plastic tubs and wrapped goods in muted colours'],
        ['pallets', 'a pallet loaded with boxes: rough pale wood, brown cardboard, clear stretch wrap, packing tape'],
        ['shelving', 'supermarket shelving, half empty: white steel, tins, packets and bottles in many colours without readable brands, price strips'],
        ['pegboard', 'a workshop tool wall: perforated board, hung spanners, hammers, saws and coils of cable, painted outlines where tools are missing']]),
    T('clinic-and-lab', 'Clinic and laboratory', 'the medical district, Lab Descent and every world with a laboratory', 'a clean clinic that is running out of time: white enamel, steel, one or two brown stains', [
        ['lab_bench', 'a laboratory bench: white worktop, steel sink, a microscope, a sample reader with a teal display, glass flasks, drawers'],
        ['lab_fridge', 'a tall sample cooler: a glass cylinder between a steel base and a steel lid, frosted inside, racks of small tubes with coloured caps, a small green lamp'],
        ['lab_shelf', 'medical supply shelves: white steel, brown bottles, folded green cloth, boxes with plain red crosses, blue plastic trays'],
        ['aid', 'a first-aid station: white steel cabinet with a plain red cross on the front, a steel worktop, a drawer, scuffed corners']]),
    T('bones', 'Giant bones', 'Giant’s Rest, Whalefall, Cinder Keep, Black Harbour, Reef Street', 'the remains of something far too large, dug out of the ground', [
        ['w_skull', 'a colossal ancient skull: yellowed porous bone, suture cracks, deep black eye sockets, worn brown teeth with stained roots, soil packed into the hollows'],
        ['w_rib', 'a single giant rib standing in the ground: weathered ivory bone, long splits, a dark porous root, lichen low down'],
        ['w_coral', 'a cluster of dead coral branches: bleached bone-white with rounded rust-pink tips, tiny pores, a salt-crusted base'],
        ['w_meteor', 'a fallen meteorite: black fused crust, thumbprint hollows, cracks with a dull orange heat deep inside']]),
    T('old-stone', 'Faces, hands and old stone', 'The Sleeping Faces, The Reaching, Sunken Temple, Kneeling City, Salt Cathedral and all ruins', 'monuments that were buried for a thousand years and never carved by anyone', [
        ['w_face', 'a colossal sleeping stone face: sandstone in thin layers, closed eyelids, broad nose, calm lips, erosion lines, sand in the folds, one long crack'],
        ['w_hand', 'a giant stone hand rising from the ground: the same sandstone, palm lines, knuckle creases, fingernails, chipped fingertips, sand at the wrist'],
        ['w_statue', 'a robed stone figure raising a lamp: draped cloth folds, a worn blank face, moss in the creases, a square plinth'],
        ['w_column', 'a fluted temple column: pitted stone, chipped flutes, water stains, a carved leaf capital, a cracked base']]),
    T('flesh-and-eyes', 'Flesh and eyes', 'Flesh Market, Watching Hills, Under the Ice, Tendril Sound, Grand Aquarium, Red Tide', 'life from the other side of the rift: wet, veined, awake. Unsettling, with no blood and no wounds', [
        ['w_eyestalk', 'a tall stalk ending in one enormous eye: ridged wet skin, dark veins, a milky eyeball with fine red vessels, an amber iris with a slit pupil, roots gripping the ground'],
        ['w_tentacle', 'a huge tentacle rising from the ground: glossy mottled skin, paler underside, rows of pale suckers, fine folds at the bends'],
        ['w_mushroom', 'a man-high mushroom: a fibrous pale stem, a leathery rust-red cap with raised cream spots, deep gills underneath, faint glowing spores at the rim'],
        ['w_stump', 'a colossal tree stump: thick ridged bark, moss on one side, a pale cut top with hundreds of growth rings and one deep split, roots like walls']]),
    T('machines', 'Dead machines', 'The Old Machine, Sky Anchors, The Long Garden, Station Nine, Drowned Observatory, Bell Field', 'heavy machinery from a war nobody remembers: riveted, repainted many times, left in the rain', [
        ['w_walker', 'a crashed walking war machine: riveted olive armour plates, peeling paint, hydraulic legs, twin gun barrels, two cracked amber lamps for eyes, moss along the seams'],
        ['w_turbine', 'a great turbine lying in its cradle: ochre cast housing, bolted flanges, pressure pipes, a brass plate without letters, oil streaks'],
        ['w_tank', 'a glass specimen tank: heavy steel base and lid, thick green-blue liquid, bubbles, a dark curled shape inside, condensation'],
        ['w_dish', 'a radio dish on a concrete foot: white panels with rust at the joints, a steel lattice arm, a small red lamp at the tip']]),
    T('sky-visitors', 'Rockets and visitors', 'Red Colony, The Last Harvest, Chrome Suburb, Motor Lodge, The Landing, Parade Day, Pale Moon', 'the future as people imagined it in 1964, after sixty years outdoors', [
        ['w_rocket', 'a standing rocket: white enamel panels, rows of rivets, red fins, a round brass porthole, scorch marks at the engine, streaks of rust'],
        ['w_saucer', 'a landed flying saucer: brushed silver skin with fine panel lines, a smoked glass dome, a ring of warm round lamps, dust and one long scrape'],
        ['w_pod', 'a round escape capsule: off-white heat-scorched shell, a dark steel rim, a glowing pale green window, small thruster holes'],
        ['w_orb', 'a giant seamless metal sphere: dark brushed steel, a thin raised ring round the middle, faint engraved circles, pale mineral streaks from the rain']]),
    T('fairground', 'Fairground', 'Quiet Spring, Parade Day, Midwinter Carnival, Departed Store, Splash Kingdom, Night School', 'a fair that still runs, though nobody has sold a ticket in forty years', [
        ['w_carousel', 'a carousel: a striped faded canvas roof, gilded trim, small round bulbs, mirrored centre column, painted wooden horses with chipped enamel, a plank floor'],
        ['w_tent', 'a small fair tent: faded red and cream striped canvas, patched seams, ropes, mud splashes along the hem'],
        ['w_clock', 'a street clock tower: dark brick shaft, carved stone bands, four white clock faces with black hands and simple marks instead of numbers, a copper roof gone green'],
        ['w_slide', 'a spiral water slide: orange fibreglass worn pale inside, bolted joints, grey steel posts with rust rings, a small platform on top']]),
    T('gates-and-monoliths', 'Gates and monoliths', 'White Silence, Broken Sky, Glass Desert, Neon Monsoon, Pillar Pasture, Unfinished Gardens', 'doors to somewhere else, older than the ground they stand on', [
        ['w_gate', 'a standing ring gate: heavy carved stone segments, bronze inlays, worn glyphs that belong to no alphabet, a pale violet mirror-like surface filling the ring'],
        ['w_monolith', 'a black monolith: polished dark stone with a satin sheen, hairline cracks, a thin glowing line in the shape of a T on its front'],
        ['w_obelisk', 'a tall stone obelisk: weathered granite, shallow worn reliefs without letters, a chipped tip, a stepped base with moss'],
        ['w_broken_column', 'a fallen, broken temple column: fluted stone drums, rough grey break surfaces, moss and dry grass in the cracks']]),
    T('lanterns-and-boats', 'Lanterns, bells and boats', 'Lantern Canal, Tidewater Avenue, Bell Field, Black Harbour, Long Stacks, Soft Warrens', 'things people left lit for whoever comes home last', [
        ['w_candle', 'a man-high candle: thick cream wax with long runs, a blackened wick, a warm glowing top where light shines through the wax, soot on the foot'],
        ['w_bell', 'a great bronze bell in a timber frame: brown bronze with green patina, cast rings, a worn strike mark, dark oiled beams, iron bolts'],
        ['w_boat', 'a wooden rowing boat: faded blue paint worn to the wood, tarred seams, two bench seats, a coil of rope, dried weed along the waterline'],
        ['w_books', 'a stack of giant old books: cracked leather covers in brown, oxblood and green, raised bands, faded gilt lines, yellowed page edges']])
]);
export const RULES = `The attached picture is a sheet of plain, unpainted 3D models on a flat grey background: 4 rows and 4 columns. Each row is ONE object, turned a quarter turn from one column to the next, so you see all its sides. Paint over it, so that every blank model becomes a finished, realistic object.

Keep exactly as they are:
- the size and proportions of the picture (16:9), the 4 by 4 grid, and the place, size, angle and outline of every object
- every edge and part of the models. Add detail as surface only: nothing may stick out past the outline
- the flat grey background. No floor, no shadows on the background, no frames, no labels, no text

Paint like this:
- photorealistic materials with real wear, sharp small detail, natural muted colours
- soft, even light from all sides. No strong highlights, no dark shadow side, no coloured light
- all four views of a row are the same object: same colours, same marks, same damage, each on the correct side`;
export const promptOf = t => `${RULES}\n\nTheme: ${t.name}. ${t.mood[0].toUpperCase()}${t.mood.slice(1)}.\n\n${t.rows.map(([, text], i) => `Row ${i + 1}: ${text}.`).join('\n')}`;
