/**
 * Brand-name detection for PR "Item Description" fields.
 *
 * Government procurement descriptions must be generic, so brand names and
 * brand-specific models (e.g. "HP LaserJet Pro M404dn") are not allowed.
 *
 * KEEP IN SYNC with DTS-FRONTEND/src/lib/brandDetection.ts — the backend runs the
 * same check before accepting a new request.
 */

/** Brands that are always flagged when they appear as a whole word. */
const BRANDS = [
  // Computers / IT / peripherals
  "Acer", "Asus", "Dell", "HP", "Hewlett Packard", "Lenovo", "Toshiba", "MSI", "Gigabyte", "Huawei",
  "Xiaomi", "Samsung", "LG", "Sony", "Microsoft", "Intel", "AMD", "Nvidia", "Logitech", "A4Tech",
  "Razer", "Corsair", "Kingston", "SanDisk", "Seagate", "Western Digital", "WD", "Transcend", "Crucial",
  "ADATA", "Lexar", "TP-Link", "D-Link", "Netgear", "Cisco", "Ubiquiti", "Mikrotik", "Tenda", "Linksys",
  "Ruijie", "Hikvision", "Dahua", "APC", "Eaton", "Prolink", "Rapoo", "Jabra", "Plantronics",
  "Fujitsu", "Panasonic", "Lexmark", "Kyocera", "Ricoh", "Konica Minolta", "Xerox", "Fuji Xerox",
  "Epson", "Canon", "Brother", "Oppo", "Vivo", "Realme", "Infinix", "Tecno", "Nokia", "Motorola",
  "Cherry Mobile", "Adobe", "Autodesk", "Oracle", "Kaspersky", "Norton", "McAfee", "ESET", "Avast",
  "Viewsonic", "BenQ", "AOC", "Philips", "Nikon", "Fujifilm", "GoPro", "DJI", "JBL", "Bose",
  "Sennheiser", "Edifier", "Anker", "Ugreen", "Baseus", "Orico", "Belkin", "Targus", "Wacom",
  "Honeywell", "Avision", "Plustek",
  // Office & school supplies
  "Faber-Castell", "Pentel", "Stabilo", "Mongol", "Staedtler", "Bic", "Uni-ball", "Papermate",
  "Paper Mate", "Sharpie", "Artline", "Pilot Pen", "HBW", "Dong-A", "Kangaro", "Swingline", "Scotch",
  "Post-it", "Elmer's", "UHU", "Pritt", "Casio", "Hard Copy", "PaperOne", "Paper One", "Double A",
  "Copy Paper Plus", "Veco", "Orions", "Cattleya", "Joytech", "Crayola", "Rotring", "Montblanc",
  "Stanley", "Kokuyo", "Acco", "Esselte", "Leitz", "Fellowes", "Rexel",
  // Appliances / electrical / tools
  "Koppel", "Daikin", "Kolin", "Condura", "Fujidenzo", "Hitachi", "Mitsubishi", "Midea", "Haier", "TCL",
  "Hisense", "Skyworth", "Devant", "Whirlpool", "Electrolux", "American Home", "Hanabishi", "Asahi",
  "Dowell", "Kyowa", "Imarflex", "La Germania", "Tefal", "Oster", "Kenwood", "Dyson", "Akari", "Osram",
  "Royu", "Bosch", "Makita", "Dewalt", "Black+Decker", "Black & Decker", "Milwaukee", "Ingco",
  "Total Tools", "Tolsen",
  // Vehicles
  "Hyundai", "Kawasaki", "Honda", "Yamaha", "Suzuki", "Toyota", "Nissan", "Isuzu", "Ford", "Kia",
  "Chevrolet", "Foton", "Hino", "Fuso", "Mazda", "Subaru", "Volkswagen", "BMW", "Mercedes-Benz", "Volvo",
  "Geely", "Chery", "MG", "BYD", "Jeep",
  // Cleaning / janitorial / toiletries
  "Zonrox", "Domex", "Lysol", "Clorox", "Ariel", "Downy", "Axion", "Mr. Muscle", "Glade", "Baygon",
  "Off Lotion", "Kleenex", "Sanicare", "Tisyu", "Femme", "Colgate", "Close-Up", "Hapee", "Safeguard",
  "Palmolive", "Lifebuoy", "Bioderm", "Green Cross", "Alcoplus", "Cif", "Vim", "Mr. Clean",
  "Scotch-Brite", "Rubbermaid", "Orocan",
  // Food / pantry
  "Nescafe", "Nestle", "Great Taste", "Kopiko", "Milo", "Ovaltine", "Bear Brand", "Alaska",
  "Birch Tree", "Coffee-Mate", "Coca-Cola", "Coke", "Pepsi", "Sprite", "Mountain Dew", "Wilkins",
  "Nature's Spring", "Del Monte", "Nissin", "Lucky Me", "Purefoods", "CDO", "Century Tuna", "Ligo",
  "Mega Sardines", "Datu Puti", "Silver Swan", "Marca Pina", "UFC", "Minola", "Baguio Oil",
  "San Miguel", "Selecta", "Rebisco", "Skyflakes", "Fita", "M.Y. San", "Jack 'n Jill", "Oishi",
  "Lipton", "Knorr", "Maggi", "Ajinomoto", "Spam", "Gardenia", "Tang", "Zesto", "Gatorade",
  "Pocari Sweat",
  // Construction / hardware
  "Boysen", "Davies", "Dutch Boy", "Rain or Shine", "Nippon Paint", "Sika", "Holcim", "Republic Cement",
  "Eagle Cement", "Apo Cement", "Neltex", "Moldex", "Vulcaseal", "Stikwel", "WD-40", "Phelps Dodge",
  "American Standard", "HCG", "Kohler", "Grohe", "Union Galvasteel", "Steelasia",
  // Medical / pharma
  "Biogesic", "Neozep", "Bioflu", "Alaxan", "Medicol", "Tempra", "Solmux", "Kremil-S", "Diatabs",
  "Betadine", "Band-Aid", "Omron", "Microlife", "Indoplas", "Terumo", "B. Braun", "Ansell",
]

/**
 * Brands that are also common words (fruit, adjectives, animals, places...).
 * These are only flagged when followed by a model code or product line, e.g.
 * "Apple iPhone 15" or "Sharp AR-6020", but not "apple (fresh fruit)" or
 * "sharp scissors".
 */
const AMBIGUOUS_BRANDS = [
  "Apple", "Sharp", "Smart", "Globe", "Shell", "Crown", "Eagle", "Delta", "Omega", "Puma", "Jaguar",
  "Mustang", "Corona", "Mars", "Bounty", "Dawn", "Ace", "Lion", "Star", "Sun", "Swan", "Arrow", "Atlas",
  "Sterling", "Titan", "Union", "Vision", "Victory", "Pacific", "Royal", "Prestige", "Max", "Advance",
  "Panda", "Elephant", "Omni", "Firefly", "Lotus", "Panther", "Scott", "Summit", "Absolute",
  "Pioneer", "Emerald", "Atlanta", "Columbia", "Poly", "Genius", "Tide", "Breeze", "Pride", "Champion",
  "Surf", "Dove", "Joy", "Seagull", "Zebra", "Deli", "Parker", "Pilot", "Casino", "Payless", "Jolly",
  "Carrier", "Navigator", "Magnolia", "Mercedes", "Galaxy", "Ranger", "Everest", "Legion", "Envy",
  "Omen", "Secure", "Genie", "Vulcan", "3M",
]

/**
 * Brand-specific product lines / model families. These identify a brand on
 * their own and are always flagged (plus any trailing model code).
 */
const PRODUCT_LINES = [
  "iPhone", "iPad", "MacBook", "iMac", "Mac mini", "AirPods", "Apple Watch",
  "ThinkPad", "ThinkCentre", "ThinkVision", "IdeaPad", "IdeaCentre",
  "LaserJet", "DeskJet", "OfficeJet", "PageWide", "DesignJet", "EliteBook", "ProBook", "ProDesk",
  "EliteDesk", "ZBook",
  "PIXMA", "imageCLASS", "imageRUNNER", "MAXIFY", "i-SENSYS", "EcoTank", "SureColor",
  "Inspiron", "OptiPlex", "Vostro", "XPS", "Alienware", "PowerEdge",
  "VivoBook", "ZenBook", "ExpertBook", "TUF Gaming", "ROG",
  "Chromebook", "Galaxy Tab", "Redmi", "MatePad", "MateBook",
  "Xbox", "PlayStation", "Kindle",
  "Bizhub", "TASKalfa", "ECOSYS", "AltaLink", "VersaLink", "WorkCentre", "DocuCentre", "ApeosPort",
  "Hilux", "Innova", "Fortuner", "Vios", "Hiace", "Navara", "Urvan", "Montero", "L300", "D-Max", "mu-X",
  "Traviz", "Ertiga", "Starex",
]

/** Brands that are also units of measure; ignored when a number precedes them ("1.5 HP", "500 MG"). */
const UNIT_LIKE_BRANDS = new Set(["hp", "mg"])

/** Words that can trail a brand as part of a model name (e.g. "Pro", "MFP"). */
const SERIES_WORDS = new Set([
  "pro", "plus", "max", "ultra", "mini", "air", "lite", "mfp", "se", "xl", "xs", "fe", "neo", "prime",
  "note", "series", "edge", "fold", "flip", "studio", "elite", "classic", "duo", "gen",
])

/** Spec-like tokens that are allowed and should not be consumed as a model ("8GB", "1.5HP", "A4"...). */
const SPEC_TOKEN =
  /^(?:\d+(?:[.,]\d+)?(?:gb|tb|mb|kb|mm|cm|m|km|ml|l|ltr|ltrs|kg|g|mg|w|kw|kva|va|v|mah|hz|ghz|mhz|in|inch|inches|pcs|pc|oz|lbs|lb|ft|hp|ppm|dpi|mp|k|"|'|x|s|pts|ply|gsm|mic|cu|t|tons?)|a[0-9]|b[0-9]|\d+x\d+(?:x\d+)?)$/i

/**
 * @typedef {{ start: number, end: number, brand: string, text: string }} BrandMatch
 */

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/** Turn a term into a regex source; spaces and hyphens are interchangeable/optional. */
const termToPattern = (term) =>
  term
    .trim()
    .split(/[\s-]+/)
    .map(escapeRegex)
    .join("[\\s\\-]*")


const normalizeKey = (s) => s.toLowerCase().replace(/[\s-]+/g, "")

const TERM_LOOKUP = new Map()
for (const t of AMBIGUOUS_BRANDS) TERM_LOOKUP.set(normalizeKey(t), { canonical: t, kind: "ambiguous" })
for (const t of BRANDS) TERM_LOOKUP.set(normalizeKey(t), { canonical: t, kind: "brand" })
for (const t of PRODUCT_LINES) TERM_LOOKUP.set(normalizeKey(t), { canonical: t, kind: "line" })

const ALL_TERMS = Array.from(new Set([...BRANDS, ...AMBIGUOUS_BRANDS, ...PRODUCT_LINES])).sort(
  (a, b) => b.length - a.length
)

const TERM_REGEX_SOURCE = `(?<![A-Za-z0-9])(?:${ALL_TERMS.map(termToPattern).join("|")})(?![A-Za-z0-9])`

const isProductLineWord = (token) => TERM_LOOKUP.get(normalizeKey(token))?.kind === "line"

/** Is this token part of a model name (e.g. "M404dn", "L3210", "AR-6020", "680")? */
const isModelToken = (token, allowSeriesWords) => {
  if (!token) return false
  if (SPEC_TOKEN.test(token)) return false
  if (isProductLineWord(token)) return true
  if (/\d/.test(token) && /^[a-z0-9][a-z0-9\-/.+]*$/i.test(token)) return true
  if (allowSeriesWords && SERIES_WORDS.has(token.toLowerCase())) return true
  return false
}

/**
 * Starting at `from`, consume whitespace-separated tokens that look like a
 * model name. Returns the new end index and whether a "strong" model token
 * (one containing a digit or a product-line name) was found.
 */
const consumeModel = (text, from) => {
  let end = from
  let strong = false
  const tokenRe = /^([ \t]+)([^\s,;()[\]]+)/
  for (;;) {
    const m = tokenRe.exec(text.slice(end))
    if (!m) break
    const token = m[2].replace(/[.:]+$/, "")
    const isStrong = isModelToken(token, false)
    if (!isStrong && !isModelToken(token, true)) break
    if (isStrong) strong = true
    end += m[1].length + token.length
  }
  return { end, strong }
}

/** Find every brand name / brand-specific model in `text`. */
function detectBrands(text) {
  const value = String(text || "")
  if (!value.trim()) return []

  const re = new RegExp(TERM_REGEX_SOURCE, "gi")
  const matches = []
  let m

  while ((m = re.exec(value))) {
    const start = m.index
    const key = normalizeKey(m[0])
    const info = TERM_LOOKUP.get(key)

    // "1.5 HP aircon", "500 MG" -> unit of measure, not the brand.
    if (UNIT_LIKE_BRANDS.has(key) && /\d[.,]?\d*\s*$/.test(value.slice(0, start))) continue

    const { end, strong } = consumeModel(value, start + m[0].length)
    if (info?.kind === "ambiguous" && !strong) continue

    // Highlight only the brand / product-line word itself; the trailing model
    // is skipped (not re-scanned) so words inside it aren't flagged separately.
    const brandEnd = start + m[0].length
    matches.push({ start, end: brandEnd, brand: info?.canonical ?? m[0], text: value.slice(start, brandEnd) })
    re.lastIndex = Math.max(re.lastIndex, end)
  }

  return matches
}

/** Split text into plain / flagged segments for highlighting. */
function splitByBrandMatches(text, matches) {
  const segments = []
  let cursor = 0
  for (const mt of matches) {
    if (mt.start > cursor) segments.push({ text: text.slice(cursor, mt.start), flagged: false })
    segments.push({ text: text.slice(mt.start, mt.end), flagged: true })
    cursor = mt.end
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), flagged: false })
  return segments
}

const PR_PAGE_BREAK_MARKER = '__PR_PAGE_BREAK__';

/**
 * Check PR items for brand names. Returns one entry per offending item.
 * @param {Array<{ itemNo?: string, description?: string }>} prItems
 */
function findBrandViolations(prItems) {
  if (!Array.isArray(prItems)) return [];
  const violations = [];
  let itemIndex = 0;
  for (const item of prItems) {
    const description = String((item && item.description) || '');
    if (description.trim() === PR_PAGE_BREAK_MARKER) continue;
    itemIndex++;
    const matches = detectBrands(description);
    if (matches.length) {
      violations.push({
        itemNo: String((item && item.itemNo) || itemIndex),
        terms: Array.from(new Map(matches.map((m) => [m.text.toLowerCase(), m.text])).values()),
      });
    }
  }
  return violations;
}

module.exports = { detectBrands, splitByBrandMatches, findBrandViolations };
