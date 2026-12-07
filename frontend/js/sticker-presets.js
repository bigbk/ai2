/**
 * Reusable cross-OEM CarMax-style vehicle option preset taxonomy and overlap-safe matcher.
 * Covers Core, Safety & ADAS, Comfort & Tech, and Capability & Utility across native and OCR PDFs.
 */

export const CATEGORY_META = Object.freeze({
    core: { label: "Core", priority: 1 },
    safety: { label: "Safety & ADAS", priority: 2 },
    comfort: { label: "Comfort & Tech", priority: 2 },
    capability: { label: "Capability & Utility", priority: 2 },
    search: { label: "Search", priority: 3 },
});

/**
 * Normalize Unicode dashes, curly quotes, and non-breaking spaces strictly 1-char-to-1-char
 * so match [start, end) indices remain exact against the unnormalized original PDF.js spans.
 */
export function normalizeForMatch(str) {
    return String(str || "")
        .replace(/[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g, "-")
        .replace(/[\u2018\u2019\u201B\u2032]/g, "'")
        .replace(/[\u201C\u201D\u201F\u2033]/g, '"')
        .replace(/[\u00A0\u2007\u202F]/g, " ");
}

const WHEEL_CONTEXT_RE = /\b(?:whls?|wheels?|alum|aluminum|alloy|forged|machined|polished|painted|steel|rims?|tires?)\b/i;

export const OPTION_PRESETS = Object.freeze([
    // --- Core ---
    {
        id: "wheel_size",
        label: "Wheel Size",
        category: "core",
        priority: 2,
        patterns: [
            /(?<!\d)(?:1[5-9]|2[0-4])\s*(?:"|''|-?\s*in(?:ch(?:es)?)?\.?(?!\s*(?:fuel|city|hwy|highway|combined|years?|miles?|total|this|a|an|the)\b)\b)(?:\s*x\s*\d+(?:\.\d+)?\s*(?:"|''|-?\s*in(?:ch(?:es)?)?\.?))?/gi,
        ],
        preferLine: (line) => WHEEL_CONTEXT_RE.test(normalizeForMatch(line)),
    },
    {
        id: "packages",
        label: "Packages",
        category: "core",
        priority: 1, // Generic bucket yields to specific feature highlights on overlap
        patterns: [
            /\bpackages?\b/gi,
            /\bpkg\b/gi,
            /\bequipment group\b/gi,
            /\bpreferred equipment group\b/gi,
            /\bquick order package\b/gi,
            /\bcustomer preferred package\b/gi,
            /\bvalue group\b/gi,
            /\bamg line\b/gi,
            /\bm sport\b/gi,
            /\bs line\b/gi,
            /\bblack optics\b/gi,
            /\br-?line\b/gi,
            /\bf sport\b/gi,
            /\btrd\b/gi,
            /\bz71\b/gi,
            /\bfx4\b/gi,
            /\bcold weather\b/gi,
            /\btechnology group\b/gi,
            /\bconvenience group\b/gi,
        ],
    },
    {
        id: "hardtop_convertible",
        label: "Hard Top / Convertible",
        category: "core",
        priority: 2,
        patterns: [
            /\bhard[- ]?tops?\b/gi,
            /\bretractable hardtop\b/gi,
            /\bpower hardtop\b/gi,
            /\bremovable hardtop\b/gi,
            /\bmodular hard[- ]?top\b/gi,
            /\bmolded-?in-?color\b/gi,
            /\bfreedom top\b/gi,
            /\bsky one-?touch\b/gi,
            /\bdual top\b/gi,
            /\bsoft[- ]?tops?\b/gi,
            /\bconvertibles?\b/gi,
            /\btarga\b/gi,
            /\bt-top\b/gi,
            /\bremovable roof\b/gi,
        ],
    },

    // --- Safety & ADAS ---
    {
        id: "adaptive_cruise",
        label: "Adaptive Cruise",
        category: "safety",
        priority: 2,
        patterns: [
            /\badaptive cruise\b/gi,
            /\bacc\b/gi,
            /\bdynamic radar cruise\b/gi,
            /\bdrcc\b/gi,
            /\bintelligent cruise\b/gi,
            /\bicc\b/gi,
            /\bsmart cruise\b/gi,
            /\bscc\b/gi,
            /\bdistronic\b/gi,
            /\bactive cruise\b/gi,
            /\bradar cruise\b/gi,
            /\btraffic-?aware cruise\b/gi,
            /\btacc\b/gi,
            /\binnodrive\b/gi,
            /\bpropilot\b/gi,
            /\bbluecruise\b/gi,
            /\bsuper cruise\b/gi,
            /\bpilot assist\b/gi,
            /\bhighway driving assist\b/gi,
            /\bhda\b/gi,
            /\btravel assist\b/gi,
            /\biq\.?drive\b/gi,
            /\beyesight\b/gi,
            /\bhonda sensing\b/gi,
            /\bacurawatch\b/gi,
            /\btoyota safety sense\b/gi,
            /\bco-?pilot360\b/gi,
            /\bstop\s*(?:&|and)\s*go\b/gi,
            /\blow-?speed follow\b/gi,
            /\bautopilot\b/gi,
            /\bmazda radar cruise\b/gi,
            /\bmrcc\b/gi,
            /\bi-?activsense\b/gi,
            /\bfollowing distance indicator\b/gi,
            /\btraffic jam assist\b/gi,
            /\btja\b/gi,
            /\bdriver assistance\b/gi,
            /\bdriving assistant\b/gi,
            /\bhands[- ]?free active driving\b/gi,
        ],
    },
    {
        id: "lane_keep",
        label: "Lane Departure / Keep",
        category: "safety",
        priority: 2,
        patterns: [
            /\blane departure\b/gi,
            /\bldw\b/gi,
            /\blda\b/gi,
            /\blane keep(?:ing)?\b/gi,
            /\blka\b/gi,
            /\blkas\b/gi,
            /\blane centering\b/gi,
            /\blca\b/gi,
            /\blane tracing\b/gi,
            /\blta\b/gi,
            /\blane assist\b/gi,
            /\blanesense\b/gi,
            /\blane intervention\b/gi,
            /\broad departure mitigation\b/gi,
            /\brdm\b/gi,
            /\blane following\b/gi,
            /\blfa\b/gi,
            /\bactive steering assist\b/gi,
            /\bautosteer\b/gi,
            /\bactive lane[- ]?management\b/gi,
            /\blane[- ]?management\b/gi,
            /\bhands[- ]?free active driving assist\b/gi,
            /\bactive driving assist\b/gi,
            /\bevasive steering assist\b/gi,
            /\blane keep assist w\/lane\b/gi,
        ],
    },
    {
        id: "blind_spot",
        label: "Blind Spot",
        category: "safety",
        priority: 2,
        patterns: [
            /\bblind[- ]?spot\b/gi,
            /\bbsm\b/gi,
            /\bbsw\b/gi,
            /\bbsi\b/gi,
            /\bbsd\b/gi,
            /\bbca\b/gi,
            /\bblis\b/gi,
            /\bside blind zone\b/gi,
            /\bsbza\b/gi,
            /\blane change alert\b/gi,
            /\blane change assist\b/gi,
            /\bside assist\b/gi,
            /\bcross[- ]?traffic\b/gi,
            /\brcta\b/gi,
            /\bcross[- ]?path(?: detection)?\b/gi,
            /\brear cross[- ]?traffic braking\b/gi,
            /\btrailer side blind zone\b/gi,
            /\bsafe exit (?:assist|warning)\b/gi,
        ],
    },
    {
        id: "park_assist",
        label: "Park Assist / Sensors",
        category: "safety",
        priority: 2,
        patterns: [
            /\bpark(?:ing)? sensors?\b/gi,
            /\bpark(?:ing)? assist\b/gi,
            /\bactive park\b/gi,
            /\bauto(?:matic|mated)? park\b/gi,
            /\bautopark\b/gi,
            /\bself-?parking\b/gi,
            /\bremote smart parking\b/gi,
            /\brspa\b/gi,
            /\bparktronic\b/gi,
            /\bpark distance control\b/gi,
            /\bpdc\b/gi,
            /\bparkpilot\b/gi,
            /\bparksense\b/gi,
            /\bparking aid\b/gi,
            /\bclearance sonar\b/gi,
            /\breverse sensing\b/gi,
            /\bultrasonic\b/gi,
            /\bparallel (?:and|&) perpendicular park[- ]?assist\b/gi,
            /\bpark[- ]?assist(?: with stop)?\b/gi,
            /\b(?:front and )?rear park[- ]?assist\b/gi,
            /\btrailer reverse guidance\b/gi,
            /\bpro trailer backup\b/gi,
        ],
    },
    {
        id: "camera_360_mirror",
        label: "360° / Digital Mirror",
        category: "safety",
        priority: 2,
        patterns: [
            /(?<!\$|\.)\b360(?:°)?\b/gi,
            /\bsurround view\b/gi,
            /\bsurround vision\b/gi,
            /\baround view\b/gi,
            /\bbird'?s? eye\b/gi,
            /\bmulti-?terrain monitor\b/gi,
            /\btop view\b/gi,
            /\baerial view\b/gi,
            /\brear camera mirror\b/gi,
            /\bdigital rearview mirror\b/gi,
            /\bclearview\b/gi,
        ],
    },
    {
        id: "emergency_braking",
        label: "Emergency Braking",
        category: "safety",
        priority: 2,
        patterns: [
            /\bautomatic emergency braking\b/gi,
            /\baeb\b/gi,
            /\bforward collision\b/gi,
            /\bfcw\b/gi,
            /\bpre-?collision\b/gi,
            /\bpcs\b/gi,
            /\bcollision mitigation\b/gi,
            /\bcmbs\b/gi,
            /\bpedestrian detection\b/gi,
            /\brear automatic braking\b/gi,
            /\brab\b/gi,
            /\bfull[- ]?speed forward[- ]?collision\b/gi,
            /\bforward[- ]?collision alert\b/gi,
            /\bfca\b/gi,
            /\bfront pedestrian braking\b/gi,
            /\brear pedestrian alert\b/gi,
            /\bpedestrian\s*\/\s*cyclist emergency braking\b/gi,
            /\bsmart brake support\b/gi,
            /\bsbs\b/gi,
            /\badvanced brake assist\b/gi,
            /\bintersection collision assist\b/gi,
            /\bcity safety\b/gi,
            /\bpre sense\b/gi,
            /\bactive brake assist\b/gi,
        ],
    },
    {
        id: "lighting_driver_assist",
        label: "Lighting & Driver Assist",
        category: "safety",
        priority: 2,
        patterns: [
            /\bintellibeam\b/gi,
            /\bauto(?:matic)? high[- ]?beam\b/gi,
            /\bhigh beam control\b/gi,
            /\bhbc\b/gi,
            /\bmatrix led\b/gi,
            /\badaptive (?:led|headlights?|headlamps?)\b/gi,
            /\blaserlight\b/gi,
            /\btraffic sign recognition\b/gi,
            /\broad sign assist\b/gi,
            /\bnight vision\b/gi,
            /\bdrowsy driver\b/gi,
            /\bdriver attention\b/gi,
        ],
    },

    // --- Comfort & Tech ---
    {
        id: "smart_key",
        label: "Smart Key / Keyless",
        category: "comfort",
        priority: 2,
        patterns: [
            /\bsmart key\b/gi,
            /\bintelligent key\b/gi,
            /\bproximity key\b/gi,
            /\bkeyless entry\b/gi,
            /\bkeyless start\b/gi,
            /\bkeyless[- ]?go\b/gi,
            /\bkeyless access\b/gi,
            /\bkeyless open\b/gi,
            /\bpush[- ]?button (?:start|ignition)\b/gi,
            /\bpassive entry\b/gi,
            /\bcomfort access\b/gi,
            /\badvanced key\b/gi,
            /\bentry\s*(?:&|and)\s*drive\b/gi,
            /\bintelligent access\b/gi,
            /\bsmart entry\b/gi,
            /\bkessy\b/gi,
            /\bphone as a key\b/gi,
            /\bdigital key\b/gi,
        ],
    },
    {
        id: "carplay_android",
        label: "CarPlay / Android Auto",
        category: "comfort",
        priority: 2,
        patterns: [
            /\bapple carplay\b/gi,
            /\bcarplay\b/gi,
            /\bandroid auto\b/gi,
            /\bsmartphone integration\b/gi,
            /\bphone projection\b/gi,
            /\bapp-?connect\b/gi,
        ],
    },
    {
        id: "navigation",
        label: "Navigation",
        category: "comfort",
        priority: 2,
        patterns: [
            /\bnavigation\b/gi,
            /\bnavi\b/gi,
            /\bnav system\b/gi,
            /\bgps\b/gi,
            /\broute guidance\b/gi,
            /\bmmi navigation\b/gi,
            /\bmbux navigation\b/gi,
            /\blive cockpit\b/gi,
            /\bsatellite-?linked\b/gi,
            /\bgoogle built-in\b/gi,
            /\buconnect[^\n\r]{0,40}\bnav(?:igation)?\b/gi,
            /\bpcm\b/gi,
        ],
    },
    {
        id: "sunroof",
        label: "Sunroof / Glass Roof",
        category: "comfort",
        priority: 2,
        patterns: [
            /\bsunroof\b/gi,
            /\bmoonroof\b/gi,
            /\bskylight\b/gi,
            /\bsky light\b/gi,
            /\bfixed glass roof\b/gi,
            /\b(?:all[- ]?|tinted |panoramic |power )?glass roof\b/gi,
            /\bpanoramic\b/gi,
            /\bpano\b/gi,
            /\btwin[- ]?panel\b/gi,
            /\bdual[- ]?pane\b/gi,
            /\bvista roof\b/gi,
            /\bskyview\b/gi,
            /\bcommandview\b/gi,
            /\bsolar roof\b/gi,
            /\belectrochromic\b/gi,
            /\bmagic sky\b/gi,
            /\bsky lounge\b/gi,
        ],
    },
    {
        id: "third_row",
        label: "3rd Row",
        category: "comfort",
        priority: 2,
        patterns: [
            /\b3rd[- ]?row\b/gi,
            /\bthird[- ]?row\b/gi,
            /\b[78][- ]?passenger\b/gi,
            /\b[78][- ]?seat(?:er|ing)?\b/gi,
            /\bseven[- ]?passenger\b/gi,
            /\beight[- ]?passenger\b/gi,
            /\b50\/50 split\b/gi,
            /\bpowerfold\b/gi,
            /\bcaptain'?s? chairs?\b/gi,
            /\bquad seating\b/gi,
            /\bstow\s*'?n\s*go\b/gi,
            /\bmagic slide\b/gi,
            /\b(?:2nd|second)[- ]?row captain\b/gi,
            /\b6[- ]?passenger\b/gi,
            /\btip[- ]?and[- ]?slide\b/gi,
            /\bpower[- ]?folding 3rd\b/gi,
        ],
    },
    {
        id: "leather",
        label: "Leather / Upholstery",
        category: "comfort",
        priority: 2,
        patterns: [
            /\bleather\b/gi,
            /\bnappa\b/gi,
            /\bmerino\b/gi,
            /\bvernasca\b/gi,
            /\bvalcona\b/gi,
            /\bsemi-?aniline\b/gi,
            /\balcantara\b/gi,
            /\bsuede\b/gi,
            /\bmb-?tex\b/gi,
            /\bsensatec\b/gi,
            /\bnuluxe\b/gi,
            /\bsoftex\b/gi,
            /\bsyntex\b/gi,
            /\bactivex\b/gi,
            /\bleatherette\b/gi,
        ],
    },
    {
        id: "heated_cooled",
        label: "Heated / Cooled",
        category: "comfort",
        priority: 2,
        patterns: [
            /\bheated seats?\b/gi,
            /\bheated front\b/gi,
            /\bheated rear\b/gi,
            /\bheated steering\b/gi,
            /\bheated (?:front|rear|first|1st|second|2nd|third|3rd|outboard)[- ]?(?:row )?(?:seats?)?\b/gi,
            /\bheated\/ventilated\b/gi,
            /\bhtd\b/gi,
            /\bseat heaters?\b/gi,
            /\bwarmth\s*(?:&|and)\s*comfort\b/gi,
            /\bventilated (?:front|rear|second|2nd)[- ]?(?:row )?seats?\b/gi,
            /\bventilated\b/gi,
            /\bcooled seats?\b/gi,
            /\bclimate controlled\b/gi,
            /\bmassag(?:e|ing)\b/gi,
            /\bmulticontour\b/gi,
        ],
    },
    {
        id: "power_memory_seats",
        label: "Power & Memory Seats",
        category: "comfort",
        priority: 2,
        patterns: [
            /\bmemory seats?\b/gi,
            /\bdriver memory\b/gi,
            /\bmemory package\b/gi,
            /\bpower driver seat\b/gi,
            /\bpower passenger seat\b/gi,
            /\b(?:8|10|12|14|16|18)[- ]?way\b/gi,
            /\bpower lumbar\b/gi,
            /\bpwr\/htd\b/gi,
            /\bdrv\/mem\b/gi,
            /\bdriver seat memory\b/gi,
            /\bmemory for radio\b/gi,
            /\blumbar adjust\b/gi,
            /\bergoactive\b/gi,
        ],
    },
    {
        id: "premium_audio",
        label: "Premium Audio",
        category: "comfort",
        priority: 2,
        patterns: [
            /\bbose\b/gi,
            /\bharman\s*[/&]?\s*kardon\b/gi,
            /\bbang\s*(?:&|and)\s*olufsen\b/gi,
            /\bb&o\b/gi,
            /\bburmester\b/gi,
            /\bmeridian\b/gi,
            /\bmark levinson\b/gi,
            /\bbowers\s*(?:&|and)\s*wilkins\b/gi,
            /\bmcintosh\b/gi,
            /\bjbl\b/gi,
            /\balpine\b/gi,
            /\bbeats\b/gi,
            /\bfender\b/gi,
            /\bdynaudio\b/gi,
            /\blexicon\b/gi,
            /\bels studio\b/gi,
            /\brevel\b/gi,
            /\bakg\b/gi,
            /\bklipsch\b/gi,
            /\bsubwoofer\b/gi,
            /\bpremium audio\b/gi,
        ],
    },
    {
        id: "hud",
        label: "Heads-Up Display",
        category: "comfort",
        priority: 2,
        patterns: [
            /\bhead[s]?[- ]?up\b/gi,
            /\bhud\b/gi,
        ],
    },
    {
        id: "wireless_tech",
        label: "Wireless Charge / Tech",
        category: "comfort",
        priority: 2,
        patterns: [
            /\bwireless charg\w*\b/gi,
            /\binductive charg\w*\b/gi,
            /\bqi charg\w*\b/gi,
            /\bcharging pad\b/gi,
            /\bwi-?fi hotspot\b/gi,
            /\brear (?:seat )?entertainment\b/gi,
            /\bblu-?ray\b/gi,
            /\bdvd\b/gi,
            /\bfire tv\b/gi,
        ],
    },

    // --- Capability & Utility ---
    {
        id: "awd_4wd",
        label: "AWD / 4WD",
        category: "capability",
        priority: 2,
        patterns: [
            /\bawd\b/gi,
            /\ball[- ]?wheel drive\b/gi,
            /\b4wd\b/gi,
            /\b4x4\b/gi,
            /\bfour[- ]?wheel drive\b/gi,
            /\bquattro\b/gi,
            /\bxdrive\b/gi,
            /\b4matic\b/gi,
            /\bsh-?awd\b/gi,
            /\bsymmetrical\b/gi,
            /\bhtrac\b/gi,
            /\b4motion\b/gi,
            /\bquadra-?(?:trac|drive)\b/gi,
            /\be-?four\b/gi,
        ],
    },
    {
        id: "tow_trailer",
        label: "Tow / Trailer",
        category: "capability",
        priority: 2,
        patterns: [
            /\btow(?:ing)?\b/gi,
            /\btrailer\b/gi,
            /\bhitch\b/gi,
            /\bclass\s*(?:iii|iv|3|4)\b/gi,
            /\bbrake controller\b/gi,
            /\bpro trailer\b/gi,
            /\bmax trailering\b/gi,
            /\bgooseneck\b/gi,
            /\b5th wheel\b/gi,
            /\btrailer camera provisions\b/gi,
            /\baxle ratio\b/gi,
            /\bgvwr package\b/gi,
        ],
    },
    {
        id: "liftgate_remote",
        label: "Liftgate / Remote Start",
        category: "capability",
        priority: 2,
        patterns: [
            /\bpower liftgate\b/gi,
            /\bhands-?free liftgate\b/gi,
            /\bpower tailgate\b/gi,
            /\bremote (?:engine )?start\b/gi,
        ],
    },
    {
        id: "performance_suspension",
        label: "Performance / Suspension",
        category: "capability",
        priority: 2,
        patterns: [
            /\bair suspension\b/gi,
            /\badaptive suspension\b/gi,
            /\badaptive damper\b/gi,
            /\bmagnetic ride\b/gi,
            /\bmagneride\b/gi,
            /\bpasm\b/gi,
            /\bsport chrono\b/gi,
            /\bbrembo\b/gi,
            /\blimited slip\b/gi,
            /\blsd\b/gi,
            /\blocking differential\b/gi,
            /\bsport exhaust\b/gi,
            /\bactive exhaust\b/gi,
            /\bpaddle shifters?\b/gi,
            /\boff-?road\b/gi,
            /\bskid plates?\b/gi,
            /\bquadra[- ]?lift\b/gi,
            /\bselec[- ]?terrain\b/gi,
            /\bterrain response\b/gi,
            /\bcrawl control\b/gi,
            /\bmulti[- ]?terrain select\b/gi,
            /\be[- ]?locker\b/gi,
            /\badaptive damping\b/gi,
            /\bdcc\b/gi,
            /\b4xe\b/gi,
        ],
    },
    {
        id: "truck_cargo",
        label: "Truck & Cargo Utility",
        category: "capability",
        priority: 2,
        patterns: [
            /\bbed[- ]?liner\b/gi,
            /\bspray-?in\b/gi,
            /\btonneau\b/gi,
            /\bbed cover\b/gi,
            /\brunning boards?\b/gi,
            /\bpower deployable\b/gi,
            /\bside steps?\b/gi,
            /\broof rack\b/gi,
            /\broof rails?\b/gi,
            /\bcrossbars?\b/gi,
            /\bsliding rear window\b/gi,
            /\bpro power onboard\b/gi,
            /\btailgate step\b/gi,
            /\bmulti-?pro\b/gi,
            /\bmultiflex\b/gi,
            /\brambox\b/gi,
            /\b120[- ]?volt\b/gi,
            /\bpower outlet\b/gi,
        ],
    },
]);

export const PRESET_BY_ID = Object.freeze(
    Object.fromEntries(OPTION_PRESETS.map((p) => [p.id, p])),
);

export function escapeRegExp(text) {
    return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Scan a single line of text (using 1:1 normalized copy) for all active presets and optional search terms.
 * Returns exact match intervals aligned cleanly to the unnormalized input string.
 */
export function findRawLineMatches(lineText, { activePresetIds = null, searchTerms = [] } = {}) {
    const rawHits = [];
    if (!lineText) return rawHits;
    const normalized = normalizeForMatch(lineText);

    for (const preset of OPTION_PRESETS) {
        if (activePresetIds && !activePresetIds.has(preset.id)) continue;
        const preferred = typeof preset.preferLine === "function" ? preset.preferLine(normalized) : false;

        for (const pattern of preset.patterns) {
            const rx = new RegExp(pattern.source, pattern.flags);
            let m;
            while ((m = rx.exec(normalized)) !== null) {
                if (!m[0]) {
                    rx.lastIndex += 1;
                    continue;
                }
                rawHits.push({
                    start: m.index,
                    end: m.index + m[0].length,
                    presetId: preset.id,
                    label: preset.label,
                    category: preset.category,
                    priority: preset.priority ?? 2,
                    preferred,
                    matchedText: lineText.slice(m.index, m.index + m[0].length),
                });
            }
        }
    }

    for (const term of searchTerms) {
        const needle = normalizeForMatch(String(term || "")).trim();
        if (needle.length < 2) continue;
        const rx = new RegExp(escapeRegExp(needle), "gi");
        let m;
        while ((m = rx.exec(normalized)) !== null) {
            if (!m[0]) {
                rx.lastIndex += 1;
                continue;
            }
            rawHits.push({
                start: m.index,
                end: m.index + m[0].length,
                presetId: `search:${needle.toLowerCase()}`,
                label: `Search: "${term.trim()}"`,
                category: "search",
                priority: CATEGORY_META.search.priority,
                preferred: true,
                matchedText: lineText.slice(m.index, m.index + m[0].length),
            });
        }
    }

    return rawHits;
}

/**
 * Merge/deduplicate overlapping character ranges within a single span.
 * Prefers higher-priority feature categories over generic "Packages", and collects
 * every overlapping preset label onto each non-overlapping segment for tooltip display.
 */
export function mergeSpanRanges(ranges) {
    if (!ranges || !ranges.length) return [];

    const cuts = new Set();
    for (const r of ranges) {
        if (r.end > r.start) {
            cuts.add(r.start);
            cuts.add(r.end);
        }
    }
    const points = Array.from(cuts).sort((a, b) => a - b);
    const segments = [];

    for (let i = 0; i < points.length - 1; i += 1) {
        const segStart = points[i];
        const segEnd = points[i + 1];
        const covering = ranges.filter((r) => r.start <= segStart && r.end >= segEnd);
        if (!covering.length) continue;

        covering.sort((a, b) => {
            if ((b.priority ?? 0) !== (a.priority ?? 0)) {
                return (b.priority ?? 0) - (a.priority ?? 0);
            }
            return (a.end - a.start) - (b.end - b.start);
        });
        const winner = covering[0];
        const labels = [];
        const seenLabels = new Set();
        for (const item of covering) {
            if (!seenLabels.has(item.label)) {
                seenLabels.add(item.label);
                labels.push(item.label);
            }
        }

        const prev = segments[segments.length - 1];
        if (
            prev
            && prev.end === segStart
            && prev.category === winner.category
            && prev.labelsKey === labels.join("|")
        ) {
            prev.end = segEnd;
        } else {
            segments.push({
                start: segStart,
                end: segEnd,
                category: winner.category,
                labels,
                labelsKey: labels.join("|"),
            });
        }
    }

    return segments;
}
