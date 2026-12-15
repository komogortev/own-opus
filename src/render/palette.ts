/**
 * The palette (slice E1 = inventory M1; ART-PROFILE P1, Spec B §3.1): the one toon ramp and named colour slots.
 *
 * Slots are named by role and filled 1:1 from the hexes that lived in the four source files (`venueDressings.ts`,
 * `cassetteDevice.ts`, `zooDrops.ts`, `dayCycle.ts`): 36 distinct values. Two roles with the same value stay two slots
 * (deduped only where the role is the same, Spec B §3.1), so a mood swap can move one without the other.
 * `accent` is reserved (P2): nothing paints with it yet; its value is the amber talk marker's, the candidate `[proposal]`.
 *
 * Colour literals outside `src/render/` are counted by `src/render/palette.guard.test.ts` (an allow-list that only
 * shrinks). No value changed in E1: the scene is the same colour for colour.
 */
import { DataTexture, NearestFilter, RedFormat, UnsignedByteType } from 'three'

/** The one 3-step ramp (P4: 2–3 step `NearestFilter`). Value identical to the two copies it replaces. */
export const TOON_RAMP_STEPS: readonly number[] = [90, 170, 255]

/**
 * The bodies' ramp, seen from space (owner 2026-12-14: "How come the rear side of the moon is that bright? Doesn't it
 * have to be darker?"): black across the dark half, so the night side keeps only its scene's faint fill (the system's
 * ambient 0.08 against 3.08 by day, 2.6 %: standing in for earthshine). Six texels so the day half keeps
 * `TOON_RAMP_STEPS`'s bands exactly (170 below N·L ⅓, 255 above). three's toon
 * shading looks N·L up in the ramp on the dark half too: on `TOON_RAMP_STEPS` the night side had 90–170/255 of the sun.
 */
export const BODY_RAMP_STEPS: readonly number[] = [0, 0, 0, 170, 255, 255]

/**
 * The station exterior's ramp (Q123, `docs/research/exterior-material-analysis.md` option 2 step 0): in vacuum nothing
 * fills the away side, so it goes near-black (24) where the shared ramp keeps 90/255 of the key and the white core
 * shaded only mid-grey to beige. Still 3 `NearestFilter` steps (P4).
 */
export const EXTERIOR_RAMP_STEPS: readonly number[] = [24, 150, 255]

/**
 * A fresh ramp texture. A factory, not a shared instance: each owner (station layer, surface, a planet mesh) disposes
 * its own, as it did before E1, so one owner's dispose cannot blank another's materials.
 */
export function createToonRamp(steps: readonly number[] = TOON_RAMP_STEPS): DataTexture {
  const tex = new DataTexture(new Uint8Array(steps), steps.length, 1, RedFormat, UnsignedByteType)
  tex.minFilter = NearestFilter
  tex.magFilter = NearestFilter
  tex.generateMipmaps = false
  tex.needsUpdate = true
  return tex
}

/**
 * The figures' ramp (figures v2, 2026-12-04): two steps, lit and shade, as the reference's people read (flat colour per
 * part, one hard terminator). P4 allows 2–3 steps; the station keeps its three. `[proposal]` values, owner's eye pending.
 */
export const FIGURE_RAMP_STEPS: readonly number[] = [125, 255]

/** The reserved attention/danger slot (P2). */
export const ACCENT = 'accent'

export const PALETTE = {
  // the lab (Opening): bed bay, monitor, IV pole, cabinet, exam table, curtain
  'lab.bed': 0xe2e8f0,
  'lab.pillow': 0x93c5fd,
  'lab.blanket': 0x60a5fa,
  'lab.monitorStand': 0x64748b,
  'lab.monitorScreen': 0x22d3ee,
  'lab.ivPole': 0xcbd5e1,
  'lab.cabinet': 0xf8fafc,
  'lab.cross': 0xef4444,
  'lab.examTable': 0xd1d5db,
  'lab.curtain': 0xa7f3d0,
  // the street: stalls, planters, benches, lamps
  'street.counter': 0xf59e0b,
  'street.awning': 0xfef3c7,
  'street.awningPost': 0x78716c,
  'street.planter': 0x16a34a,
  'street.bench': 0x92400e,
  'street.lampPost': 0x52525b,
  'street.lamp': 0xfff3d6,
  'street.stone': 0xb8b2a7,
  'street.water': 0x4fa3c7,
  'street.trunk': 0x6b4a2b,
  'street.canopy': 0x3f8a3a,
  'street.canopyB': 0x56a548,
  // Round 2 (owner playthrough 2026-12-05) [proposal]: the hall's green floor (O69), the drink stands (O70 / Q38).
  'street.grass': 0x5c9a4a,
  'street.dispenser': 0xd6d3d1,
  'street.juice': 0xf97316,
  'street.juiceB': 0xe2554f,
  'street.cup': 0xfafaf9,
  'street.reader': 0x27272a,
  'street.menu': 0x1f2937,
  // Interior round 2 (owner playthrough 2026-12-05) [proposal]: the hall park's grass, bark and leaves, the chapel, the bandstand.
  'park.grassA': 0x63a34f,
  'park.grassB': 0x4d8a3c,
  'park.grassC': 0x7fb35a,
  'park.flowerA': 0xf4d35e,
  'park.flowerB': 0xe07a9a,
  'park.barkB': 0x5a3d24,
  'park.leafC': 0x2f6f35,
  'park.chapelWall': 0xf3efe6,
  'park.chapelRoof': 0x8a4b3a,
  'park.chapelTrim': 0xc9b79c,
  'park.bell': 0xd4a84a,
  'park.glassA': 0x5b8fd9,
  'park.glassB': 0xd96b5b,
  'park.post': 0xf8f8f4,
  'park.boards': 0xa0764e,
  'park.bandRoof': 0x2f8f83,
  'park.bandRoofB': 0xe9e4d8,
  // the public elevator (Q160): car frame, car floor, its ceiling light, the door leaves' smoked glass
  'elev.frame': 0xd6dde6,
  'elev.floor': 0x3a4250,
  'elev.glow': 0xfff3d6,
  'elev.glass': 0x9fb8c8,
  // the Reception
  'reception.table': 0xf5f5f4,
  'reception.cloth': 0xfde68a,
  'reception.buffet': 0xb45309,
  // scene pass 2026-12-04 (S-A, L-A): glasses, plates, the buffet's cloth, the lit button; the evening light
  'reception.glass': 0xe6f0f5,
  'reception.wine': 0x8e2a3a,
  'reception.plate': 0xfafaf9,
  'reception.buffetCloth': 0xf3eee4,
  'reception.button.lit': 0xff6b4a,
  'reception.mood.sky': 0xe9c79c,
  'reception.mood.ground': 0x2b221d,
  'reception.mood.sun': 0xffd6a0,
  'reception.mood.spot': 0xffe0b0,
  'reception.mood.haze': 0x2c241f,
  // The Opening's waking light (scene pass L-A, 2026-12-04) [proposal]: clinical and cool, the haze a dark blue-green.
  'opening.mood.sky': 0xb8d4dc,
  'opening.mood.ground': 0x1c2628,
  'opening.mood.sun': 0xdbe8ee,
  'opening.mood.spot': 0xf4fbff,
  'opening.mood.haze': 0x152022,
  // the two buttons (Reception dismiss, Zoo stop-arrivals): same role, one slot each part
  'button.pedestal': 0x334155,
  'button.cap': 0xdc2626,
  // the Concert stage
  'concert.stage': 0x334155,
  // scene pass 2026-12-03 (owner pick L-A): the backdrop is the lighter warm band he reads against (P6), not near-black
  'concert.backdrop': 0xb8a58a,
  'concert.speaker': 0x0f172a,
  'concert.plinth': 0x78350f,
  // the seated house (owner pick S-A) [proposal]: muted wood, the back a step darker so the rows read
  'concert.bench': 0x6b5844,
  'concert.benchBack': 0x4f4134,
  // the Concert's mood (P2/P3, `render/episodeMood.ts`) [proposal]: house down = cool and dim; the light on him warm;
  // confirm = the house warms back up; defy = the hall stays cold
  'concert.mood.houseSky': 0x7d8aa6,
  'concert.mood.houseGround': 0x1c1f27,
  'concert.mood.sun': 0xb9c4e0,
  'concert.mood.spot': 0xffe2b0,
  'concert.mood.haze': 0x1d2230,
  'concert.mood.warmSky': 0xffe6c4,
  'concert.mood.warmGround': 0x3a2f28,
  'concert.mood.coldSky': 0x6f7f9e,
  // the confirm ending's golden evening (polish pass P4, 2026-12-04): amber against the Zoo's cool exhibit spot and grey haze [proposal]
  'concert.mood.goldSky': 0xffc98a,
  'concert.mood.goldGround': 0x3a2618,
  'concert.mood.goldSun': 0xffd29a,
  'concert.mood.goldSpot': 0xffbe6e,
  'concert.mood.goldHaze': 0x3b2817,
  // the Zoo core's glass walls
  'zoo.glass': 0x9ad7ff,
  // scene pass 2026-12-04 (owner pick S-A) [proposal]: the vitrine's frame dark and cool so the box reads against the
  // hall; the floor line pale; the button's cap once pressed (lit, a warmer red)
  'zoo.frame': 0x232a36,
  'zoo.line': 0xd9dee6,
  'zoo.button.lit': 0xff6b4a,
  // the Zoo's mood (L-A, `render/episodeMood.ts`) [proposal]: the exhibit = the inside of the glass lit cool and even,
  // the hall outside a step dimmer and warmer (the public in a half-light), a warm-grey haze closing the far hall
  'zoo.mood.sky': 0xd9c9b4,
  'zoo.mood.ground': 0x262229,
  'zoo.mood.sun': 0xf2e2c8,
  'zoo.mood.spot': 0xeaf4ff,
  'zoo.mood.haze': 0x2e2c33,
  // the cassette player (EPISODES §4i)
  'cassette.body': 0x3f3f46,
  'cassette.grille': 0x18181b,
  'cassette.cone': 0x71717a,
  'cassette.window': 0xd4d4d8,
  'cassette.reel': 0xfafafa,
  'cassette.label': 0xf59e0b,
  'cassette.key': 0xa1a1aa,
  'cassette.handle': 0x27272a,
  // his quarters
  'quarters.table': 0x92400e,
  'quarters.bed': 0xe2e8f0,
  // what Zoo visitors drop
  'drop.wrapper': 0xf472b6,
  'drop.coin': 0xfacc15,
  'drop.flower': 0xf87171,
  'drop.note': 0xf8fafc,
  'drop.ticket': 0x60a5fa,
  // toy-mode station props (slice toy-assets, `entities/defs/stationProps.ts`) [proposal]: muted, mid-to-dark so the
  // silhouette reads against a lighter band (P6); none is the accent (P2). Slice asset-quality moved seven of them off
  // grey (owner 2026-12-03: "they read flat-lit and grey"): painted metal a cooler blue-grey, trim brass, counter wood.
  // guard post (the gate)
  'prop.post.plinth': 0x3d4450,
  'prop.post.body': 0x4f6478,
  'prop.post.frame': 0x2c323b,
  'prop.post.glass': 0x9fb4c4,
  'prop.post.roof': 0x3b4a5c,
  'prop.post.counter': 0x7a5f3e,
  'prop.post.barrier': 0x8a7d5c,
  'prop.post.lamp': 0xc9c2a8,
  // archive shelf (the archive)
  'prop.archive.frame': 0x4a3f36,
  'prop.archive.board': 0x6b5a48,
  'prop.archive.back': 0x3a332d,
  'prop.archive.boxA': 0x7d7466,
  'prop.archive.boxB': 0x56706c,
  'prop.archive.boxC': 0x8c7b6a,
  'prop.archive.label': 0xb5ab95,
  // viewing scope (the observation deck)
  'prop.scope.base': 0x30353d,
  'prop.scope.body': 0x5d7686,
  'prop.scope.trim': 0x6c5a3d,
  'prop.scope.lens': 0x1d2228,
  // cargo stack (the public route: arrivals and supplies)
  'prop.cargo.crate': 0x7a6a52,
  'prop.cargo.slat': 0x5e5141,
  'prop.cargo.case': 0x4f6470,
  'prop.cargo.pallet': 0x4d4438,
  'prop.cargo.strap': 0x3f4a3f,
  // the medical suite (scene detail grade slice 1, `entities/defs/medical.ts`) [proposal]: clinical whites and cool
  // greys against the lab's frosted blue-green; the wood and the mug are the room's only warm notes (the Doctor's own)
  'prop.med.dark': 0x2f363d,
  'prop.med.frame': 0x8b98a3,
  'prop.med.chrome': 0xc3ccd3,
  'prop.med.panel': 0xd5dde2,
  'prop.med.paper': 0xf1efe6,
  'prop.med.paperB': 0xc9d6dc,
  'prop.med.trace': 0x7ee8a8,
  'prop.med.bag': 0xd9eef2,
  'prop.med.glass': 0xa9cfd6,
  'prop.med.wood': 0x8a6a4a,
  'prop.med.seat': 0x3f5a66,
  'prop.med.screen': 0x6fb6c9,
  'prop.med.mug': 0xb8553c,
  'prop.med.coffee': 0x3a2418,
  'prop.med.lampShade': 0x4d6b73,
  'prop.med.drape': 0x7fb7a8,
  'prop.med.bottle': 0xe8f0f2,
  'prop.med.amber': 0x9a5a22,
  'prop.med.worktop': 0xb7c4c9,
  'prop.med.gloveBox': 0x6f8fb0,
  'prop.med.glove': 0x9fc3e3,
  'prop.med.sharps': 0xd9b23a,
  'prop.med.sharpsLid': 0x8f3b2f,
  'prop.med.box': 0xa9b8a6,
  // his quarters and the lodgings (scene detail grade slice 2) [proposal]: warm wood, pale linen, a muted blue duvet
  'prop.lodge.wood': 0x9a7450,
  'prop.lodge.frame': 0x6e5640,
  'prop.lodge.linen': 0xece6da,
  'prop.lodge.duvet': 0x5d7590,
  'prop.lodge.shade': 0xe6d3a8,
  'prop.lodge.cover': 0x3e5a4a,
  'prop.lodge.cover2': 0x7a3e36,
  'prop.lodge.ceramic': 0xe9eef0,
  'prop.lodge.tile': 0xb9c7cc,
  'prop.lodge.mirror': 0x9fb6c0,
  'prop.lodge.light': 0xf4ead2,
  'prop.lodge.towel': 0xd8c9b0,
  // the guest lodgings (slice 3): the second duvet and the rugs of the seeded pairs, the partition's frosted panel
  'prop.lodge.duvetB': 0x7f8a5e,
  'prop.lodge.rug': 0x6b4f47,
  'prop.lodge.rugB': 0x4f6470,
  'prop.lodge.frost': 0xcdd8da,
  // washrooms (O44, 2026-12-05): stall partitions and doors, toilet seats, the vacant tab and soap
  'prop.wash.partition': 0xd6dde3,
  'prop.wash.door': 0x8fa3b3,
  'prop.wash.seat': 0xf1f5f9,
  'prop.wash.vacant': 0x4ade80,
  // the rest of deck 2 (slice 4) [proposal]: office steel and card, plants, the booth's felt, books, server racks
  'prop.office.steel': 0x8d969c,
  'prop.office.steelB': 0x9fa8ad,
  'prop.office.coat': 0x4a4f63,
  'prop.office.pot': 0xb06a45,
  'prop.office.stem': 0x5a4a32,
  'prop.office.leaf': 0x4f7a4a,
  'prop.office.leafB': 0x6a9157,
  'prop.office.photo': 0x8fa6b8,
  'prop.office.card': 0xb89b6e,
  'prop.office.cardB': 0xa88c60,
  'prop.office.panel': 0x7b6f63,
  'prop.office.felt': 0x4b4f58,
  'prop.office.amber': 0xe0a040,
  'prop.lib.bookA': 0x7a3e36,
  'prop.lib.bookB': 0x3e5a4a,
  'prop.lib.bookC': 0x2f4a6b,
  'prop.tech.rack': 0x2b3036,
  'prop.tech.mesh': 0x3c444c,
  'prop.tech.led': 0x5fe08a,
  'prop.tech.ledAmber': 0xf0b040,
  'prop.tech.tray': 0x6b7178,
  // deck 1 amenities (`entities/defs/amenity.ts`, scene detail grade deck 1) [proposal]
  'prop.amen.counter': 0x5b4636,
  'prop.amen.counterB': 0x7a5f48,
  'prop.amen.brass': 0xc9a45a,
  'prop.amen.screen': 0x7fd0c0,
  'prop.amen.leather': 0x6b3b2e,
  'prop.amen.bottleA': 0x3f7a5a,
  'prop.amen.bottleB': 0x8a5a2b,
  'prop.amen.bottleC': 0xb8c4c9,
  'prop.amen.steel': 0x9aa3a9,
  'prop.amen.red': 0xb5453a,
  'prop.amen.fridgeLight': 0xe8f4f2,
  'prop.amen.tabletop': 0xe9e2d4,
  'prop.amen.chairFrame': 0x2f3a3f,
  'prop.amen.cane': 0xc8a874,
  'prop.amen.canvas': 0xf3ecd8,
  'prop.amen.canvasB': 0x3f8a8c,
  'prop.amen.slate': 0x2a302e,
  'prop.amen.goodA': 0x4f86b8,
  'prop.amen.goodB': 0xe0b040,
  'prop.amen.goodC': 0x8a6bb0,
  'prop.amen.plush': 0xb08a5e,
  'prop.amen.plushB': 0x6e5238,
  'prop.amen.velvet': 0x7a2f3a,
  'prop.amen.screenWhite': 0xeef2f4,
  'prop.amen.felt': 0x2b2f36,
  'prop.amen.locker': 0x55606a,
  'prop.amen.lockerB': 0x6d7a85,
  'prop.amen.feed': 0x5fa0b0,
  'prop.amen.feedB': 0x8fb8a0,
  'prop.amen.padded': 0xd8d4c8,
  'prop.amen.sofa': 0x52707a,
  'prop.amen.sofaB': 0x9a7a58,
  'prop.amen.shade': 0xf6e7c4,
  'prop.amen.planter': 0x6a6258,
  'prop.amen.carpet': 0x7a2f3a,
  'prop.amen.case': 0x3f5a7a,
  'prop.amen.caseB': 0x6a4a32,
  'prop.amen.pegboard': 0xa88f6a,
  'prop.amen.tank': 0x7f9aa6,
  'prop.amen.pipe': 0x8a9298,
  'prop.amen.pipeB': 0x4f7aa0,
  // the dock door (O59, `entities/defs/stationProps.ts` `dockDoor`) [proposal]
  'prop.dock.frame': 0x39414b,
  'prop.dock.leaf': 0x6c7782,
  'prop.dock.seal': 0x22272d,
  'prop.dock.port': 0x9fc3d6,
  'prop.dock.stripe': 0xe0b030,
  'prop.dock.stripeB': 0x26292e,
  'prop.dock.lamp': 0xe0483a,
  'prop.dock.panel': 0x4a5560,
  'prop.dock.glow': 0xfff1d0,
  // the dev asset gallery: dark sky and floor, the lighter band the props stand against (P6), the turntable
  'gallery.sky': 0x1b2129,
  'gallery.band': 0xb9c3cc,
  'gallery.floor': 0x262c34,
  'gallery.plinth': 0x353c46,
  // the gallery's lights (slice asset-quality): a warm key over a cool sky / warm-dark ground split [proposal]
  'gallery.light.key': 0xffe2bd,
  'gallery.light.sky': 0xa9c4e6,
  'gallery.light.ground': 0x4a3d32,
  // figures v2 (`src/characters`, 2026-12-04) [proposal]: the face's dark marks, the cheek tint, shoes, the straw of
  // a sun hat and its default band
  'figure.eye': 0x1c1917,
  'figure.blush': 0xe07a6a,
  'figure.shoe.tan': 0xc8a27a,
  'figure.shoe.brown': 0x5b3a26,
  'figure.shoe.dark': 0x27272a,
  'figure.shoe.white': 0xe7e5e4,
  'figure.straw': 0xe6c98a,
  'figure.hatBand': 0x5fb3a8,
  // the prop look (slice asset-quality, `render/propLook.ts`): the rim a lighter band lends a form's edge (P6)
  'look.rim': 0xc8d6e2,
  // the station's key light (slice asset-t2, `station/stationShadow.ts`): interior daylight, the hard shadow's source
  'look.key': 0xfff1d0,
  // the gallery's trial colour grade (post pass): shadows pulled cool, highlights warm [proposal]
  'grade.shadow': 0x2b3a52,
  'grade.highlight': 0xffd9a8,
  // the episode grade (polish pass 2026-12-04, G1 picks, `render/grade.ts`): split-tone shadow / highlight per mood [proposal]
  'grade.opening.shadow': 0x2f8a8a,
  'grade.opening.high': 0xe8f4ff,
  'grade.zoo.shadow': 0x3a8f7a,
  'grade.zoo.high': 0xeaf7f0,
  'grade.reception.shadow': 0x8a5a3a,
  'grade.reception.high': 0xffd9a0,
  'grade.concert.shadow': 0x1d2a5a,
  'grade.concert.high': 0xffe2b0,
  'grade.confirm.shadow': 0x7a5a3a,
  'grade.confirm.high': 0xffe0a8,
  'grade.defy.shadow': 0x2a3550,
  'grade.defy.high': 0xc8d4e8,
  // the painted sky (polish pass 2026-12-04, P3, `render/paintedSky.ts`): day colours per mood family [proposal]
  'sky.street.zenith': 0x1b2a55,
  'sky.street.band': 0x8fb3d9,
  'sky.street.cloud': 0xc9d8ec,
  'sky.opening.zenith': 0x10242a,
  'sky.opening.band': 0x6f9fa6,
  'sky.opening.cloud': 0xa9c6c8,
  'sky.zoo.zenith': 0x16304a,
  'sky.zoo.band': 0x9cc8c0,
  'sky.zoo.cloud': 0xd5e8e2,
  'sky.reception.zenith': 0x2a1d3a,
  'sky.reception.band': 0xe0a070,
  'sky.reception.cloud': 0xf0c8a0,
  'sky.concert.zenith': 0x0a0f24,
  'sky.concert.band': 0x2f3d6e,
  'sky.concert.cloud': 0x46527e,
  'sky.confirm.zenith': 0x2a2140,
  'sky.confirm.band': 0xf0b878,
  'sky.confirm.cloud': 0xf6d6a8,
  // haze per place (P3), the fog colour; near/far live in `render/haze.ts`
  'haze.gate': 0x8e99a6,
  'haze.archive': 0x9a8f80,
  'haze.observation': 0x7f93ad,
  'haze.route': 0x98a1a9,
  'haze.lab': 0x7fa3a0,
  'haze.quarters': 0x9a8a78,
  'haze.office': 0x8e9890,
  'haze.server': 0x6d8490,
  // the sliding doors (O40, `station/doorMesh.ts`): glass leaf, the locked leaf (office 3), the header over each opening
  'door.leaf': 0xdbeafe,
  'door.locked': 0x7f1d1d,
  'door.header': 0x475569,
  // the crew's clothing (O73 O76 O78, `characters/outfit.ts`): receptionist blazer, mechanic coverall, clerk polo
  'figure.receptionist.blazer': 0x7f1d1d,
  'figure.receptionist.legs': 0x1f2937,
  'figure.crew.shirt': 0xfafafa,
  'figure.receptionist.badge': 0xd4a017,
  'figure.mechanic.coverall': 0x4d5b2a,
  'figure.mechanic.belt': 0x52525b,
  'figure.mechanic.rag': 0xb91c1c,
  'figure.clerk.polo': 0x15803d,
  'figure.clerk.legs': 0xa18a5e,
  // The art-template prototypes (2026-12-05, `docs/ART-STYLE-OBJECTS.md`) [proposal]: used only by
  // `entities/defs/artTemplate.ts` in the asset gallery until the owner picks. Materials first, then function codes.
  // Each function code has one meaning; the talk-marker amber (`accent`) stays apart from all of them (Q80).
  'tmpl.panel': 0xe6e9ec, // panel white: shells, frames, slabs
  'tmpl.panelB': 0xc3cad1, // panel grey: second shell tone, leaves, trays
  'tmpl.recess': 0x272c33, // recess dark: seams, reveals, spines, kick plates
  'tmpl.metal': 0x8a95a0, // hardware grey: hinges, rails, wheels' hubs, chassis
  'tmpl.glass': 0xb9dde6, // glass (with shader 'glass')
  'tmpl.code.caution': 0xf0c419, // caution yellow: structure, vehicles, floor signs, STORE
  'tmpl.code.fire': 0xe2512b, // fire orange: fire doors and fire kit only
  'tmpl.code.hazard': 0x1d2025, // the dark stripe of a hazard band
  'tmpl.code.atmos': 0x5f6873, // section ATMOS (life support): slate
  'tmpl.code.hydro': 0x3aa54a, // section HYDRO (garden, water): green
  'tmpl.code.med': 0x2bb3a6, // section MED (the lab): teal
  'tmpl.code.glyph': 0x15181c, // stencil letters on a light plate
  'tmpl.code.glyphLight': 0xf4f6f7, // stencil letters on a dark plate
  'tmpl.glow.cyan': 0x8eeaff, // emissive line: power on, passage open (shader 'unlit')
  'tmpl.glow.red': 0xff4a3d, // emissive line: alarm, locked, fault (shader 'unlit')
  'tmpl.glow.green': 0x5ee08a, // status lamp: ready (shader 'unlit')
  'tmpl.smoke': 0x3d5661, // the slab door's smoked glass leaf (Q130, with shader 'glass') [proposal]
  'tmpl.smoke.alarm': 0x7f1d1d, // the slab door's locked leaf: dark red smoked glass (Q130) [proposal]
  'tmpl.glow.warm': 0xffe6bd, // the slab door's light in the territory (Q130): warm white, kept apart from the talk-marker amber [proposal]
  'tmpl.glow.white': 0xeef5ff, // the slab door's light in the public hall (Q130): cool white [proposal]
  'tmpl.glow.spill': 0xc9dbe4, // the flat light spill a strip lays on the floor (shader 'unlit')
  'tmpl.fluid.cyan': 0x63d3e6, // growth tank: nutrient fluid
  'tmpl.fluid.yellow': 0xcfd25a, // growth tank: growth fluid, the spill
  'tmpl.tube.red': 0xb0302a, // growth tank: the feed line
  // the 1920s register (owner 2026-12-05: "lobby by elevator", "art style of 20s"): front-of-house only (Q86)
  'tmpl.deco.marble': 0x2e5a45, // green marble: counters, carpets
  'tmpl.deco.marbleDark': 0x26302c, // dark marble: plinths, pilasters, floor field
  'tmpl.deco.stone': 0xd8d3c6, // pale stone: tops, steps, floor border
  'tmpl.deco.brass': 0xc8a048, // brass: inlay lines, fluting, crowns
  // the station exterior (Q88, ref 19, `entities/defs/stationExterior.ts`) [proposal]: the ring's dark module shells
  // (a step lighter than the recess, so a module reads against black space) and the exterior scene's space and light
  'tmpl.ext.module': 0x46505b, // dark module shell on the technical ring
  'tmpl.ext.solarCell': 0x05070c, // solar cell blankets: near black, a touch of blue; they glint on the gloss shader (owner 2026-12-08)
  'tmpl.ext.inlay': 0x7a8794, // Q150 hull plating: cool metal inlay plate, between panel grey and hardware grey
  'tmpl.ext.foil': 0xb08d4a, // Q150 hull plating: gold thermal foil (a little colour on the white body)
  'tmpl.ext.space': 0x04060a, // space behind the station (scene background)
  'tmpl.ext.star': 0xcfd8e3, // the star field's points
  'tmpl.ext.planet': 0x35536b, // planet-a below the station, faceted toon
  'tmpl.ext.light.key': 0xfff1dc, // the star's key light: warm white
  'tmpl.ext.light.sky': 0x3a4656, // hemisphere fill from space above: cold, dim
  'tmpl.ext.light.ground': 0x2c4458, // hemisphere fill from the planet below: its blue
  // Earth on its real heights (outside-world 2026-12-05, `prefabs/planet/palettes.ts` 'earth') [proposal]
  'planet.earth.deep': 0x1d3b8a, // ocean floor
  'planet.earth.sea': 0x2a58b5, // open sea
  'planet.earth.shelf': 0x3f86cf, // shallow shelf: the coastline reads from orbit
  'planet.earth.low': 0x5aa84f, // lowland green
  'planet.earth.green': 0x46913f, // forest green
  'planet.earth.upland': 0x6f8a45, // uplands, olive
  'planet.earth.mountain': 0x8a7356, // mountains from ≈ 2 km, brown
  'planet.earth.high': 0xa38f78, // high plateaus
  'planet.ice': 0xf4f4f8, // snow and the polar ice caps (`polarIce`)
  // Mars on its real heights (owner 2026-12-14: "mars shares earth palette and should have own"; `prefabs/planet/palettes.ts`
  // 'mars') [proposal]: dust and rust, every band red over green over blue. Heights from MOLA, −8.1 to +21.1 km.
  'planet.mars.basin': 0xc99a74, // Hellas and the deepest basins: pale settled dust
  'planet.mars.plains': 0x8a4f35, // the northern lowlands: dark basaltic rust
  'planet.mars.rust': 0xad603c, // around the datum: rust red
  'planet.mars.highland': 0xc27c4c, // the southern highlands: butterscotch
  'planet.mars.plateau': 0xcf9665, // Tharsis and Elysium: dusty orange
  'planet.mars.summit': 0xdbb28a, // the volcano summits: pale tan
  // the orbit view's overlay on the planet (outside-world 2026-12-05, `layers/system/groundTrack.ts`) [proposal]
  'orbit.track.past': 0xffa733, // the laps flown: amber
  'orbit.track.next': 0xffffff, // the lap ahead
  'orbit.track.now': 0xfff0b0, // the point under the station now
  'orbit.grid': 0x9fd8ff, // equator, parallels, meridians
  'orbit.terminator': 0xffe9a8, // the day/night line
  // Forge F0 (2026-12-06, `src/forge/`, dev bench `/forge`) [proposal]: the bench's neutral stage and its scale figure
  'forge.bg': 0x1b1f25, // the stage backdrop: neutral dark grey, so a light form and a dark one both read
  'forge.floor': 0x3a4048, // the stage disc under the asset
  'forge.grid': 0x56606b, // the floor's metre lines (shader 'unlit')
  'forge.figure': 0xd9822b, // the 1.8 m scale figure: an orange nobody paints a yacht with
  'forge.light.key': 0xfff1dc, // the stage's key: the star's warm white, as the station exterior's
  'forge.light.sky': 0x5a6676, // hemisphere fill above
  'forge.light.ground': 0x23282f, // hemisphere fill below
  'forge.space': 0x05070b, // space lighting (`__forge.light('space')`): the dark the sails hang in
  'forge.light.sun': 0xfff6e8, // space lighting: the one hard sun
  'forge.light.rim': 0x8fb8ff, // space lighting: the cool back light that picks out edges
  // The first solar-sail yacht (Forge F0, `entities/defs/yachtTern.ts`, rules `docs/forge/yacht-refs.md`) [proposal].
  // Slots ride as vertex colour: the bake merges per shader, so the yacht is toon + unlit + lines = three draw calls.
  'yacht.hull': 0xe8e4da, // hull panels, cabin, mast: warm bone white (toon)
  'yacht.recess': 0x2b3038, // dark recesses: keel band, deck-strip channels, window band, lens bezel (toon)
  'yacht.hub': 0x8a6a3a, // the bronze ring framing the sail's hub hole (toon)
  'yacht.film': 0x4f6987, // the sail film's outer band: pale blue-silver (unlit)
  'yacht.film.deep': 0x33465e, // the sail film's inner band, round the hub hole (unlit)
  'yacht.rim': 0x9ee6ff, // the sail's rim line, what reads at distance (unlit)
  'yacht.glint': 0xfff4d8, // light ticks on the rim, the transom's edge line, cabin panes (unlit)
  'yacht.strip': 0xffb35c, // warm inset deck strips (unlit)
  'yacht.lens': 0xffd08a, // the yacht's eye: one glowing round lens per flank (unlit)
  'yacht.rig': 0x9aa6b4, // rigging lines converging on the hull (lines)
  'yacht.coat.purple': 0x7b4fc9, // one Tern's outside hull coat, the berthed one at dock 3 (owner 2026-12-08: "say purple"; a mount's `paint`, not a part's slot) [proposal shade]
  'yacht.shadow': 0x000000, // her drop shadow's fill, straight down under her (unlit, translucent; S4 H4.4 cue 2) [proposal]
  'yacht.shadowRim': 0xbfe8ff, // the drop shadow's rim line: what reads on dark ground and at night (unlit) [proposal]
  'yacht.seam': 0x7f9bbb, // structure lines on the film: radials and the band seam (lines)
  // the HUD's speed gauge (readouts R1, 2026-12-14): the toon outline, the fill in the Tern's purple family [proposal]
  'hud.outline': 0x09090b,
  'hud.gauge': 0xa78bfa,
  // the motion cue (readouts R2, 2026-12-14): wind strokes in air, dust out of it (unlit lines) [proposal]
  'hud.wind': 0xf4f4f5,
  'hud.dust': 0xc4c4cc,
  // her own orbit line (readouts R5, 2026-12-14): where she goes if he lets go, fading ahead (unlit line) [proposal]
  'hud.path': 0xc4b5fd,
  // her ground track (with R5): the point under her over that lap, on the turning ground (unlit line) [proposal]
  'hud.groundTrack': 0xe9d5ff,
  // the Tern's thruster jets (owner 2026-12-14): the flame at a firing nozzle, and its fading exhaust puffs (unlit) [proposal]
  'yacht.jet': 0x9ad8ff,
  'yacht.exhaust': 0xdbeafe,
  // reserved (P2): no part uses it yet
  [ACCENT]: 0xf59e0b,
} as const satisfies Readonly<Record<string, number>>

export type PaletteSlot = keyof typeof PALETTE

/** The colour in a slot. Typed: an unknown slot does not compile. */
export function paint(slot: PaletteSlot): number {
  return PALETTE[slot]
}

/** A slot as a CSS colour (`#rrggbb`), for DOM overlays. */
export function cssPaint(slot: PaletteSlot): string {
  return `#${PALETTE[slot].toString(16).padStart(6, '0')}`
}
