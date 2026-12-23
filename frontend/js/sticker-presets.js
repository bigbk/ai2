/**
 * CarMax-aligned cross-OEM vehicle option preset taxonomy (23 presets) and 1:1 Unicode-safe matcher.
 * Supports both native text PDFs and OCR'd window stickers with zero span index shift.
 */

export const CATEGORY_META = Object.freeze({
    core: { label: "Core", priority: 1 },
    safety: { label: "Safety & Driver Assist", priority: 2 },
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

const WHEEL_CONTEXT_RE = /\b(?:whls?|wheels?|alum|aluminum|alloy|forged|machined|polished|painted|steel|rims?)\b/i;

export const OPTION_PRESETS = Object.freeze([
    // --- Core (3) ---
    {
        id: "wheel_size",
        label: "Wheel Size",
        category: "core",
        priority: 2,
        patterns: [
            /(?<![\d.])(?:1[5-9]|2[0-4])\s*(?:"|''|-?\s*in(?:ch(?:es)?)?\b(?!\.?\s*(?:fuel|city|hwy|highway|combined|years?|miles?|total|this|a|an|the|california|all|new|order|addition|accordance)\b)\.?)(?:\s*x\s*\d+(?:\.\d+)?\s*(?:"|''|-?\s*in(?:ch(?:es)?)?\b\.?))?/gi,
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
        id: "hardtop_softtop",
        label: "Hard Top / Soft Top",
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

    // --- Safety & Driver Assist (4) ---
    {
        id: "automated_cruise",
        label: "Automated Cruise",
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
            /\bmazda radar cruise\b/gi,
            /\bmrcc\b/gi,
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
            /\bhands[- ]?free active driving\b/gi,
            /\bactive driving assist\b/gi,
            /\bautopilot\b/gi,
        ],
    },
    {
        id: "lane_departure",
        label: "Lane Departure",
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
            /\bactive lane[- ]?management\b/gi,
            /\blane[- ]?management\b/gi,
            /\blane intervention\b/gi,
            /\broad departure mitigation\b/gi,
            /\brdm\b/gi,
            /\blane following\b/gi,
            /\blfa\b/gi,
            /\bactive steering assist\b/gi,
            /\bautosteer\b/gi,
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
            /\bcross[- ]?path\b/gi,
            /\brcta\b/gi,
        ],
    },
    {
        id: "parking_sensors",
        label: "Parking Sensors / Assist",
        category: "safety",
        priority: 2,
        patterns: [
            /\bpark(?:ing)? sensors?\b/gi,
            /\bpark(?:ing)? assist\b/gi,
            /\bparallel (?:and|&) perpendicular park[- ]?assist\b/gi,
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
        ],
    },
    {
        id: "rear_view_camera",
        label: "Rear View Camera",
        category: "safety",
        priority: 2,
        patterns: [
            /\brear[- ]?view camera\b/gi,
            /\brear[- ]?view monitor\b/gi,
            /\b(?:rear )?back[- ]?up camera\b/gi,
            /\brear vision camera\b/gi,
            /\bparkview\b/gi,
            /\brevers(?:e|ing) camera\b/gi,
            /\bmulti[- ]?angle rear[- ]?view\b/gi,
            /\b(?:rear )?park assist camera\b/gi,
            /\brear camera\b/gi,
            /\bback[- ]?up monitor\b/gi,
        ],
    },

    // --- Comfort & Tech (12) ---
    {
        id: "seat_massagers",
        label: "Seat Massagers",
        category: "comfort",
        priority: 2,
        patterns: [
            /\bmassag(?:er|ing|e)\b/gi,
            /\bactive motion\b/gi,
            /\bmulti[- ]?contour\b/gi,
            /\bergoactive\b/gi,
            /\benergizing comfort\b/gi,
        ],
    },
    {
        id: "heated_ac_seats",
        label: "Heated / A/C Seats",
        category: "comfort",
        priority: 2,
        patterns: [
            /\bheated (?:front|rear|first|1st|second|2nd|third|3rd|outboard)[- ]?(?:row )?(?:seats?|buckets?|bench|cushions?|captains?)\b/gi,
            /\bheated seats?\b/gi,
            /\bheated\/ventilated\b/gi,
            /\bheated (?:and|&) ventilated\b/gi,
            /\bheated steering\b/gi,
            /\bhtd\b(?!\s*(?:mirrors?|pwr\s+mirrors?|side\s+mirrors?|exterior\s+mirrors?|glass|windshield|wiper|washer|nozzles?)\b)/gi,
            /\b(?:front|rear) seat heaters?\b/gi,
            /\bseat heaters?\b/gi,
            /(?<!cross[- ])\bventilated\b(?!\s*(?:front\s+|rear\s+|4[- ]wheel\s+)?(?:disc|brake|rotors?)\b)/gi,
            /\bcooled seats?\b/gi,
            /\ba\/c seats?\b/gi,
            /\bclimate controlled\b/gi,
        ],
    },
    {
        id: "rear_ac_climate",
        label: "Rear A/C / Multi-Zone",
        category: "comfort",
        priority: 2,
        patterns: [
            /\b(?:3|three|4|four)[- ]?zone\b/gi,
            /\btri[- ]?zone\b/gi,
            /\bquad[- ]?zone\b/gi,
            /\brear (?:a\/c|air conditioning|climate|temperature control)\b/gi,
            /\bindependent rear climate\b/gi,
            /\b(?:2nd|second)[- ]?row climate\b/gi,
        ],
    },
    {
        id: "leather_suede",
        label: "Leather / Suede",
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
            /\bnordico\b/gi,
            /\bv[- ]?tex\b/gi,
            /\b(?:vegan|synthetic|simulated|perforated) leather\b/gi,
        ],
    },
    {
        id: "power_memory_seats",
        label: "Power / Memory Seats",
        category: "comfort",
        priority: 2,
        patterns: [
            /\bmemory[- ]?seats?\b/gi,
            /\bseat[- ]?memory\b/gi,
            /\bdriver[- ]?memory\b/gi,
            /\bdriver[- ]?seat[- ]?memory\b/gi,
            /\bmemory package\b/gi,
            /\bmemory for radio\b/gi,
            /\bdrv\/mem\b/gi,
            /\bpwr\/htd\b/gi,
            /\bpower driver seat\b/gi,
            /\bpower passenger seat\b/gi,
            /\bpower[- ]?(?:adjustable )?front seats?\b/gi,
            /\bpower seats?\b/gi,
            /\bmemory for driver\b/gi,
            /\b(?:8|10|12|14|16|18)[- ]?way\b/gi,
            /\bpower lumbar\b/gi,
        ],
    },
    {
        id: "sunroof_skylight",
        label: "Sunroof / Skylight",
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
            /\bsky lounge\b/gi,
        ],
    },
    {
        id: "third_row_quad",
        label: "3rd Row / Quad Seats",
        category: "comfort",
        priority: 2,
        patterns: [
            /\b3rd[- ]?row\b/gi,
            /\bthird[- ]?row\b/gi,
            /\b[678][- ]?passenger\b/gi,
            /\b[78][- ]?seat(?:er|ing)?\b/gi,
            /\bpower[- ]?folding 3rd\b/gi,
            /\bpowerfold\b/gi,
            /\bfold[- ]?away\b/gi,
            /\bcaptain'?s? (?:chairs?|seats?)\b/gi,
            /\b(?:2nd|second)[- ]?row captain(?:s|'?s)?(?: (?:chairs?|seats?))?\b/gi,
            /\brear bucket(?: seats?)?\b/gi,
            /\b(?:2nd|second)[- ]?row bucket(?: seats?)?\b/gi,
            /\bquad[- ]?seat(?:s|ing)?\b/gi,
            /\bstow\s*'?n\s*go\b/gi,
            /\bmagic slide\b/gi,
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
            /\bgps\b(?!\s*(?:antenna\s+input|link)\b)/gi,
            /\bmmi navigation\b/gi,
            /\bmbux navigation\b/gi,
            /\blive cockpit\b/gi,
            /\bsatellite-?linked\b/gi,
            /\bgoogle built-in\b/gi,
            /\buconnect[^\n\r]{0,40}\bnav(?:igation)?\b/gi,
            /(?<!powertrain control module\s*\()\bpcm\b(?!\s*\(?powertrain)/gi,
        ],
    },
    {
        id: "head_up_display",
        label: "Head-Up Display",
        category: "comfort",
        priority: 2,
        patterns: [
            /\bhead[s]?[- ]?up\b/gi,
            /\bhud\b/gi,
        ],
    },
    {
        id: "smart_key_remote",
        label: "Smart Key / Remote Start",
        category: "comfort",
        priority: 2,
        patterns: [
            /\bsmart key\b/gi,
            /\bsmart key system\b/gi,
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
            /\bcomfort key\b/gi,
            /\badvanced key\b/gi,
            /\bentry\s*(?:&|and)\s*drive\b/gi,
            /\bintelligent access\b/gi,
            /\bsmart entry\b/gi,
            /\bkessy\b/gi,
            /\bremote (?:engine )?start\b/gi,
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
            /\bapp-?connect\b/gi,
        ],
    },
    {
        id: "premium_sound_shades",
        label: "Premium Sound & Shades",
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
            /\balpine\b(?!\s*(?:white|green|gr[ae]y|silver|blue|metallic|pearl|coat|tricot)\b)/gi,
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
            /\brear sunshades?\b/gi,
            /\bsunshades?\b/gi,
            /\bwindow shades?\b/gi,
            /\b(?:integrated |manual |power |rear )?sun curtains?\b/gi,
            /\b(?:roller |power |rear )?sunblinds?\b/gi,
            /\bsonos\b/gi,
            /\bnaim\b/gi,
        ],
    },
    {
        id: "rear_entertainment",
        label: "Rear Entertainment / DVD",
        category: "comfort",
        priority: 2,
        patterns: [
            /\brear[- ]?seat entertainment\b/gi,
            /\brear entertainment\b/gi,
            /\brse\b/gi,
            /\bdvd(?:\s+(?:entertainment|video|system))?\b/gi,
            /\bblu[- ]?ray\b/gi,
            /\buconnect theater\b/gi,
            /\brear[- ]?seat media\b/gi,
            /\bdual[- ]?screen rear\b/gi,
            /\bfire tv(?:\s+for\s+auto|\s+built[- ]?in)?\b/gi,
        ],
    },

    // --- Capability & Utility (2) ---
    {
        id: "air_suspension",
        label: "Air Suspension",
        category: "capability",
        priority: 2,
        patterns: [
            /\bair suspension\b/gi,
            /\badaptive air\b/gi,
            /\belectronic air suspension\b/gi,
            /\bactive air suspension\b/gi,
            /\bair[- ]?ride\b/gi,
            /\b(?:4|four)[- ]?corner air\b/gi,
            /\b(?:2|two|dual)[- ]?axle air\b/gi,
            /\brear air suspension\b/gi,
            /\b(?:self|load)[- ]?leveling air\b/gi,
            /\bmagneride\b/gi,
            /\bmagnetic ride(?: control)?\b/gi,
            /\bquadra[- ]?lift\b/gi,
            /\bactive[- ]?level\b/gi,
            /\bairmatic\b/gi,
            /\b(?:e-?active )?air body control\b/gi,
            /\bfour[- ]?c\b/gi,
            /\bpneumatic suspension\b/gi,
        ],
    },
    {
        id: "awd_tow_utility",
        label: "AWD / Tow / Truck Utility",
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
            /\bhtrac\b/gi,
            /\b4motion\b/gi,
            /\btow(?:ing)?\b(?!\s*hooks?\b)/gi,
            /\btrailer\b(?!\s*sway\b)/gi,
            /\bhitch\b/gi,
            /\bpower(?:ed)?[- ]?(?:operated |hands[- ]?free )?(?:smart )?(?:liftgate|tailgate|back door|rear door|rear gate|trunk(?: lid)?|deck[- ]?lid|rear hatch|hatch)\b/gi,
            /\bhands[- ]?free (?:power )?(?:liftgate|tailgate|back door|trunk|access)\b/gi,
            /\bsmart (?:power )?(?:liftgate|tailgate|trunk)\b/gi,
            /\bgesture tailgate\b/gi,
            /\bmotion[- ]?activated liftgate\b/gi,
            /\bautomatic trunk\b/gi,
            /\bbed[- ]?liner\b/gi,
            /\bspray-?in\b/gi,
            /\btonneau\b/gi,
            /\bbed cover\b/gi,
            /\brunning boards?\b/gi,
            /\bpower deployable\b/gi,
            /\bside steps?\b/gi,
            /\broof rack\b/gi,
            /\broof rails?\b/gi,
        ],
    },
]);

export const PRESET_BY_ID = Object.freeze(
    Object.fromEntries(OPTION_PRESETS.map((p) => [p.id, p])),
);

const COMPILED_PRESETS = OPTION_PRESETS.map((preset) => ({
    preset,
    regexes: preset.patterns.map((p) => new RegExp(p.source, p.flags)),
}));

export function escapeRegExp(text) {
    return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const OPTION_DELETE_LINE_RE =
    /\b(?:not\s+equipped\s+with|less\s+(?:heated|ventilated|front|rear|power|active|hands)|deletion\s+of|feature\s+delete)\b|\b(?:park\s+assist|heated|ventilated|liftgate|tailgate|steering\s+column|wi-?fi|wireless\s+charging|blind[- ]?spot|hands[- ]?free|multicontour|massage|sunroof|navigation|audio)[^\n\r]{0,40}\b(?:delete|deleted|removal|removed|omitted)\b/i;

export function isOptionDeleteLine(lineText) {
    if (!lineText) return false;
    return OPTION_DELETE_LINE_RE.test(normalizeForMatch(lineText));
}

/**
 * Scan a single line of text (using 1:1 normalized copy) for all active presets and optional search terms.
 * Returns exact match intervals aligned cleanly to the unnormalized input string.
 */
export function findRawLineMatches(lineText, { activePresetIds = null, searchTerms = [] } = {}) {
    const rawHits = [];
    if (!lineText) return rawHits;
    const normalized = normalizeForMatch(lineText);
    const suppressPresets = isOptionDeleteLine(normalized);

    if (!suppressPresets) {
        for (const { preset, regexes } of COMPILED_PRESETS) {
            if (activePresetIds && !activePresetIds.has(preset.id)) continue;
            const preferred = typeof preset.preferLine === "function" ? preset.preferLine(normalized) : false;

            for (const rx of regexes) {
                rx.lastIndex = 0;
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
