/**
 * Shared Vehicle Search URL builder, trim normalizer, and CarMax option filter taxonomy.
 * Imported by both index.html (v2-app.js) and auction-scanner.html (auction-scanner.js)
 * so Vehicle Search & CarMax filters always stay in sync across both apps.
 */

export const CARMAX_OPTIONS = Object.freeze([
    { value: "navigation-system", label: "Navigation" },
    { value: "no-navigation-system", label: "No Nav" },
    { value: "dvd-video-system", label: "DVD" },
    { value: "no-dvd-video-system", label: "No DVD" },
    { value: "blu-ray-video-system", label: "Blu-Ray" },
    { value: "premium-sound", label: "Premium Sound" },
    { value: "sunroof(s)", label: "Sunroof" },
    { value: "no-sunroof(s)", label: "No Sunroof" },
    { value: "panoramic-sunroof", label: "Pano Sunroof" },
    { value: "no-panoramic-sunroof", label: "No Pano" },
    { value: "skylight(s)", label: "Skylight" },
    { value: "alloy-wheels", label: "Alloy Wheels" },
    { value: "no-alloy-wheels", label: "Steel Wheels" },
    { value: "20-inch-plus-wheels", label: '20"+ Wheels' },
    { value: "no-20-inch-plus-wheels", label: 'Under 20"' },
    { value: "soft-top", label: "Soft Top" },
    { value: "hard-top", label: "Hard Top" },
    { value: "2wd", label: "2WD" },
    { value: "4wdawd", label: "4WD/AWD" },
    { value: "manual-transmission", label: "Manual" },
    { value: "automatic-transmission", label: "Automatic" },
    { value: "diesel-engine", label: "Diesel" },
    { value: "turbo-charged-engine", label: "Turbocharged" },
    { value: "3rd-rear-seat", label: "3rd Row" },
    { value: "cloth-seats", label: "Cloth" },
    { value: "leatherette-seats", label: "Leatherette" },
    { value: "leatherette-&-cloth", label: "Leatherette/Cloth" },
    { value: "leather-seats", label: "Leather" },
    { value: "leather-&-suede-seats", label: "Leather/Suede" },
    { value: "2d-coupe", label: "2D Coupe" },
    { value: "2d-convertible", label: "2D Conv" },
    { value: "2d-regular-cab", label: "2D Reg Cab" },
    { value: "2d-extended-cab", label: "2D Ext Cab" },
    { value: "4d-extended-cab", label: "4D Ext Cab" },
    { value: "4d-crew-cab", label: "4D Crew Cab" },
    { value: "4d-extended-crew-cab", label: "4D Ext Crew" },
]);

export function renderCarMaxOptions(container, onChange = null) {
    if (!container) return;
    container.replaceChildren();
    const frag = document.createDocumentFragment();
    for (const opt of CARMAX_OPTIONS) {
        const label = document.createElement("label");
        const input = document.createElement("input");
        input.type = "checkbox";
        input.name = "options";
        input.value = opt.value;
        if (typeof onChange === "function") {
            input.addEventListener("change", onChange);
        }
        label.append(input, document.createTextNode(` ${opt.label}`));
        frag.appendChild(label);
    }
    container.appendChild(frag);
}

export function getSelectedCarMaxOptions(root = document) {
    return [...root.querySelectorAll("input[name='options']:checked")].map((el) => el.value);
}

/**
 * Strip leading/trailing runs of 4+ identical filler characters (e.g. 'XXXX124379N500001'
 * or '7R01C100001XXXXXX') used to pad pre-1981 classic VINs in 17-character auction fields.
 * Preserves I/O/Q (valid in pre-1981 VINs) and preserves real trailing numeric serials on <=13-char VINs.
 */
export function stripClassicVinFillers(rawVin) {
    const cleaned = String(rawVin || "")
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "");
    if (!cleaned) {
        return { vin: "", originalVin: "", fillerStripped: false };
    }
    let cur = cleaned;
    const leadMatch = cur.match(/^([A-Z0-9])\1{3,}/);
    if (leadMatch && cur.length - leadMatch[0].length >= 5) {
        cur = cur.slice(leadMatch[0].length);
    }
    const trailAlpha = cur.match(/([A-Z])\1{3,}$/);
    if (trailAlpha && cur.length - trailAlpha[0].length >= 5) {
        cur = cur.slice(0, -trailAlpha[0].length);
    } else if (cur.length > 13) {
        const trailDigit = cur.match(/(\d)\1{3,}$/);
        if (trailDigit && cur.length - trailDigit[0].length >= 5) {
            cur = cur.slice(0, -trailDigit[0].length);
        }
    }
    return {
        vin: cur,
        originalVin: cleaned,
        fillerStripped: cur !== cleaned,
    };
}

export function extractDefinitiveTrim(rawTrim, modelName = "") {
    if (!rawTrim) return "";
    let t = String(rawTrim).trim();
    t = t.replace(/\s+\b(?:2WD|4WD|AWD|FWD|RWD|4x4|4x2)\b.*$/i, "").trim();
    t = t
        .replace(
            /\s+\b(?:\d+[\s-]+Speed(?:\s+(?:Automatic|Manual|Dual[\s-]*Clutch|DCT))?|Continuously Variable Transmission|CVT|E-CVT|Direct Drive|Automatic|Manual)\b.*$/i,
            "",
        )
        .trim();
    if (modelName) {
        const escapedModel = modelName.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        t = t.replace(new RegExp(`^(?:XV\\s+)?${escapedModel}\\s+`, "i"), "").trim();
    }
    t = t.replace(/^\d+\.\d+[A-Za-z]?\s+/, "").trim();
    return t || String(rawTrim).trim();
}

const SEARCH_TRIM_WORD_EXPANSIONS = Object.freeze({
    prem: "Premium",
    lmtd: "Limited",
    ltd: "Limited",
    ult: "Ultimate",
    plat: "Platinum",
    tour: "Touring",
    perf: "Performance",
    exec: "Executive",
    conv: "Convenience",
    sig: "Signature",
    dlx: "Deluxe",
});

const AUDI_SEARCH_TIERS = new Set(["premium", "prestige", "progressiv", "komfort", "technik"]);
const AUDI_SEARCH_POWER = new Set(["40", "45", "50", "55", "60", "50e", "55e", "60e"]);

/**
 * Convert an on-screen display trim (which may use J.D. Power / ChromeData shorthand
 * like 'e-SC Prestige Black', 'S-Line Prem Plus 45', 'Touring w/Navigation DVD',
 * 'EX-L Nav', 'LT Cloth', 'Ti Lusso', or BMW bare '40i') into a clean search-query
 * trim that matches CarMax, AutoTempest, Carvana, TrueCar, eBay, and Auction Browser.
 */
export function normalizeTrimForSearch(rawTrim, { make = "", model = "", rawNhtsaTrim = "" } = {}) {
    const base = extractDefinitiveTrim(rawTrim, model);
    if (!base) return "";

    const makeUp = String(make || "").trim().toUpperCase();
    const modelLow = String(model || "").trim().toLowerCase();
    let s = base.replace(/\s+/g, " ").trim();

    // 1. Strip trailing 'w/...' option/PEG clauses ('Touring w/Navigation DVD' -> 'Touring', 'LT w/1LT' -> 'LT')
    const noWith = s.replace(/\s+\bw\/\s*.+$/i, "").trim();
    if (noWith) s = noWith;

    // 2. Expand compound shorthand badges ('e-SC' -> 'e-Supercharger', 'S/C' -> 'Supercharged', 'JCW' -> 'John Cooper Works')
    s = s
        .replace(/\be[\s\-_/]*sc\b/gi, "e-Supercharger")
        .replace(/\be[\s\-_/]*supercharged\b/gi, "e-Supercharger")
        .replace(/\bs\/c\b/gi, "Supercharged")
        .replace(/\bjcw\b/gi, "John Cooper Works")
        .replace(/\btech\s+(?:pkg\.?|package)\b/gi, "Technology");

    // 3. Expand ChromeData truncated words ('Prem' -> 'Premium', 'Ult' -> 'Ultimate', etc.) without touching Cadillac 'Tech'
    s = s
        .split(/\s+/)
        .map((tok) => {
            const low = tok.toLowerCase().replace(/^[.,]+|[.,]+$/g, "");
            if (low === "ltd" && modelLow === "ltd") return tok;
            return SEARCH_TRIM_WORD_EXPANSIONS[low] || tok;
        })
        .join(" ")
        .trim();

    // 4. Strip trailing option/seat qualifiers when preceded by a real core trim ('EX-L Nav' -> 'EX-L', 'LT Cloth' -> 'LT')
    let prev = "";
    while (s && s !== prev) {
        prev = s;
        const cand = s
            .replace(
                /\s+(?:(?:&|\+|and)\s+)?\b(?:Nav|Navi|Navigation|DVD|RES|Rear\s+Entertainment(?:\s+System)?)\b\s*$/i,
                "",
            )
            .replace(/^[\s\-/,]+|[\s\-/,]+$/g, "");
        if (cand) s = cand;
    }
    const noCloth = s.replace(/\s+\bCloth\b\s*$/i, "").replace(/^[\s\-/,]+|[\s\-/,]+$/g, "");
    if (noCloth) s = noCloth;

    // 5. Strip cosmetic theme/package words & Jeep Wrangler leading 'Unlimited'
    const noCosm = s
        .replace(/\b(?:Bright\s+Theme|Dark\s+Theme|Appearance\s+Package|Package|Pkg\.?)\b/gi, " ")
        .replace(/\s+/g, " ")
        .replace(/^[\s\-/,]+|[\s\-/,]+$/g, "");
    if (noCosm) s = noCosm;
    if (modelLow.includes("wrangler")) {
        const noUnl = s.replace(/^\s*unlimited\s+/i, "").trim();
        if (noUnl) s = noUnl;
    }

    // 6. Audi US retail normalization: drop metric torque badges (40/45/50/55/60/50e/55e/60e) and redundant 'S-Line' on Premium/Prestige tiers
    const normToks = new Set(
        s
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, " ")
            .trim()
            .split(/\s+/)
            .filter(Boolean),
    );
    const hasAudiTier = [...normToks].some((t) => AUDI_SEARCH_TIERS.has(t));
    const hasAudiPwr = [...normToks].some((t) => AUDI_SEARCH_POWER.has(t));
    if (makeUp === "AUDI" || (hasAudiTier && hasAudiPwr)) {
        let candAudi = s.replace(/\b(?:40|45|50|55|60|50e|55e|60e)\b/gi, " ");
        if (hasAudiTier) {
            candAudi = candAudi.replace(/\bS[\s\-]*Line\b/gi, " ");
        }
        candAudi = candAudi.replace(/\s+/g, " ").replace(/^[\s\-/,]+|[\s\-/,]+$/g, "");
        if (candAudi) s = candAudi;
    }

    // 7. BMW glued drivetrain badge restoration ('40i' -> 'xDrive40i', '50' -> 'xDrive50') when NHTSA decoded a single unambiguous badge
    if (makeUp === "BMW" && /^\d{2,3}[a-z]{0,2}$/i.test(s) && rawNhtsaTrim) {
        const esc = s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const matches = [...String(rawNhtsaTrim).matchAll(new RegExp(`\\b(xDrive|sDrive|eDrive)${esc}\\b`, "gi"))];
        const prefixes = new Set(matches.map((m) => m[1].toLowerCase()));
        if (prefixes.size === 1) {
            const pfx = [...prefixes][0];
            const canonPfx = pfx === "xdrive" ? "xDrive" : pfx === "sdrive" ? "sDrive" : "eDrive";
            s = `${canonPfx}${s}`;
        }
    }

    // 8. Alfa Romeo J.D. Power 'Ti Lusso' -> retail 'Ti'
    if (makeUp === "ALFA ROMEO" && /^ti\s+lusso$/i.test(s)) {
        s = "Ti";
    }

    return s.replace(/\s+/g, " ").trim() || base;
}

export function slugifyHyphen(val) {
    return String(val || "")
        .trim()
        .toLowerCase()
        .replace(/ & /g, "-and-")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

export function slugifyCarMax(val) {
    return String(val || "")
        .trim()
        .replace(/ & /g, "-and-")
        .replace(/[\/\s]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-+|-+$/g, "");
}

export function slugifyAutoTempest(val) {
    return String(val || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function canonicalizeAutotempestTruckSlug(mkSlug, mdSlug) {
    if (mkSlug === "ford" && ["f250", "f250sd", "superdutyf250", "f250superduty"].includes(mdSlug)) {
        return "f250superduty";
    }
    if (mkSlug === "ford" && ["f350", "f350sd", "superdutyf350", "f350superduty"].includes(mdSlug)) {
        return "f350superduty";
    }
    if (mkSlug === "ford" && ["f450", "f450sd", "superdutyf450", "f450superduty"].includes(mdSlug)) {
        return "f450superduty";
    }
    if (mkSlug === "chevrolet" && ["silverado2500hd", "silverado2500"].includes(mdSlug)) {
        return "silverado2500";
    }
    if (mkSlug === "chevrolet" && ["silverado3500hd", "silverado3500"].includes(mdSlug)) {
        return "silverado3500";
    }
    if (mkSlug === "gmc" && mdSlug === "sierra") {
        return "sierra1500";
    }
    if (mkSlug === "gmc" && ["sierra2500", "sierra2500hd"].includes(mdSlug)) {
        return "sierra2500hd";
    }
    if (mkSlug === "gmc" && ["sierra3500", "sierra3500hd"].includes(mdSlug)) {
        return "sierra3500hd";
    }
    if ((mkSlug === "ram" || mkSlug === "dodge") && /^(?:ram)?(1500|2500|3500)(?:classic)?$/.test(mdSlug)) {
        const mRam = mdSlug.match(/^(?:ram)?(1500|2500|3500)/);
        if (mRam) return mRam[1];
    }
    return mdSlug;
}

const CAR_COMPLAINTS_UPPER_TOKENS = new Set([
    "BMW", "GMC", "VW",
    "CR", "HR", "BR", "FR", "WR", "CX", "MX",
    "RX", "IS", "ES", "GS", "LS", "NX", "GX", "LX", "UX", "RZ", "TX", "RC", "LC", "SC", "HS",
    "CT", "XT", "ATS", "CTS", "XTS", "CT4", "CT5", "CT6", "XT4", "XT5", "XT6",
    "MDX", "RDX", "TLX", "ILX", "NSX", "RLX", "TSX", "RSX", "ZDX",
    "GLC", "GLE", "GLS", "GLA", "GLB", "CLA", "CLS", "SLK", "SLC", "AMG", "EQB", "EQE", "EQS",
    "GT", "SE", "LE", "CE", "XL", "XLT", "SL", "SV", "SR", "EX", "DX", "LT", "WT", "SS", "RS",
    "EV", "ID", "IQ", "TC", "XB", "XA", "XD", "FJ", "GR",
]);

export function slugifyCarComplaints(val) {
    return String(val || "")
        .trim()
        .replace(/\/+/g, "-")
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => {
            const hasHyphen = w.includes("-");
            return w
                .split("-")
                .filter(Boolean)
                .map((part) => {
                    const upper = part.toUpperCase();
                    if (
                        CAR_COMPLAINTS_UPPER_TOKENS.has(upper) ||
                        /^[A-Z]*\d+[A-Z]*$/i.test(part) ||
                        (hasHyphen && part.length <= 2)
                    ) {
                        return upper;
                    }
                    return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
                })
                .join("-");
        })
        .filter(Boolean)
        .join("_");
}

export function buildVehicleSearchUrl(site, vehicleState, activeVin = "", selectedOptions = []) {
    const { year = "", make = "", model = "", trim = "", cylinders = "" } = vehicleState || {};
    const cleanVin = String(activeVin || vehicleState?.vin || "").trim().toUpperCase();
    const isTruck = isPickupTruckVehicle(vehicleState);
    const truckCab = isTruck ? resolveTruckCabInfo(vehicleState) : null;
    const truckEng = isTruck ? resolveTruckEngineInfo(vehicleState) : null;
    const effCyl = String(truckEng?.cylinders || cylinders || "").replace(/[^0-9]/g, "");
    const queryTrim = trim
        ? normalizeTrimForSearch(trim, {
              make,
              model,
              rawNhtsaTrim: vehicleState?.nhtsaTrim || vehicleState?.rawTrim || "",
          })
        : "";
    const isMercedesClassModel =
        /^MERCEDES(?:-BENZ)?$/i.test(String(make || "").trim()) && /-Class$/i.test(String(model || "").trim());
    const mbClassPrefix = isMercedesClassModel
        ? String(model || "")
              .trim()
              .replace(/-Class$/i, "")
              .trim()
        : "";
    const trimHasMbPrefix =
        Boolean(mbClassPrefix && queryTrim) &&
        new RegExp(`^${mbClassPrefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\d{2,3}`, "i").test(queryTrim);
    const searchModel = isMercedesClassModel ? (trimHasMbPrefix ? "" : mbClassPrefix) : model;

    if (site === "carmax") {
        const cleanYear = String(year || "").replace(/[^0-9]/g, "");
        const cyl = effCyl ? `cylinders-${effCyl}` : "";
        const cleanTerm = (val) => String(val || "").trim().replace(/\s+/g, " ");
        const optList = Array.isArray(selectedOptions) ? [...selectedOptions] : [];
        const hasCabOpt = optList.some((o) => /-cab$/i.test(String(o || "")));
        if (isTruck && truckCab?.carmaxToken && !hasCabOpt) {
            optList.push(truckCab.carmaxToken);
        }
        if (isTruck && truckEng?.fuel === "diesel" && !optList.includes("diesel-engine")) {
            optList.push("diesel-engine");
        }
        const dispTerm = isTruck && truckEng?.displacementL ? `${truckEng.displacementL}L` : "";
        const searchTerms = [
            cleanYear,
            cleanTerm(make),
            cleanTerm(searchModel),
            cleanTerm(queryTrim),
            dispTerm,
            cyl,
            ...optList.map((opt) => cleanTerm(opt)),
        ].filter(Boolean);
        if (!searchTerms.length) {
            return "https://www.carmax.com/cars";
        }
        const qs = new URLSearchParams();
        qs.set("search", searchTerms.join(" "));
        qs.set("zip", "21162");
        qs.set("sort", "4");
        qs.set("distance", "all");
        if (/^\d{4}$/.test(cleanYear)) {
            qs.set("Year", `${cleanYear}-${cleanYear}`);
        }
        return `https://www.carmax.com/cars?${qs.toString()}`;
    }
    if (site === "carvana") {
        const ms = slugifyHyphen(make);
        const mds = slugifyHyphen(model);
        const ts = slugifyHyphen(queryTrim);
        if (ms && mds && ts) return `https://www.carvana.com/cars/${ms}-${mds}-${ts}`;
        if (ms && mds) return `https://www.carvana.com/cars/${ms}-${mds}`;
        if (ms) return `https://www.carvana.com/cars/${ms}`;
        return "https://www.carvana.com/cars/filters/";
    }
    if (site === "autotempest") {
        const rawMk = String(make || "").trim().toLowerCase();
        const atMake = AUTOTEMPEST_MAKE_MAP[rawMk] || slugifyAutoTempest(make);
        const atModel = canonicalizeAutotempestTruckSlug(atMake, slugifyAutoTempest(model));
        if (!atMake && !atModel && !year) return "https://www.autotempest.com/";
        const qs = new URLSearchParams();
        if (atMake) qs.set("make", atMake);
        if (atModel) qs.set("model", atModel);
        qs.set("zip", "21162");
        qs.set("localization", "country");
        if (year) {
            qs.set("minyear", year);
            qs.set("maxyear", year);
        }
        if (effCyl && ["3", "4", "5", "6", "8", "10", "12"].includes(effCyl) && isTruck) {
            qs.set("cylinders", effCyl);
        }
        if (isTruck && truckEng?.fuel && ["diesel", "hybrid", "electric"].includes(truckEng.fuel)) {
            qs.set("fuel", truckEng.fuel);
        }
        if (queryTrim) qs.set("trim_kw", queryTrim);
        if (isTruck) {
            const kwParts = [
                truckCab?.searchKeyword || "",
                truckEng?.displacementL ? `${truckEng.displacementL}L` : "",
            ].filter(Boolean);
            if (kwParts.length) qs.set("keywords", kwParts.join(" "));
        }
        return `https://www.autotempest.com/results?${qs.toString()}`;
    }
    if (site === "truecar") {
        const ms = slugifyHyphen(make);
        const mds = slugifyHyphen(model);
        const ts = slugifyHyphen(queryTrim);
        if (ms && mds) {
            const base = year
                ? `https://www.truecar.com/used-cars-for-sale/listings/${ms}/${mds}/year-${encodeURIComponent(year)}/`
                : `https://www.truecar.com/used-cars-for-sale/listings/${ms}/${mds}/`;
            return ts ? `${base}?trimSlug=${encodeURIComponent(ts)}` : base;
        }
        return "https://www.truecar.com/";
    }
    if (site === "ebay") {
        const terms = [year, make, searchModel, queryTrim].filter(Boolean).join(" ").trim();
        return terms
            ? `https://www.ebay.com/sch/Cars-Trucks/6001/i.html?_nkw=${encodeURIComponent(terms)}`
            : "https://www.ebay.com/b/Cars-Trucks/6001/bn_1865117";
    }
    if (site === "etrailer") {
        const ms = slugifyHyphen(make);
        const mds = slugifyHyphen(model);
        if (year && ms && mds) {
            return `https://www.etrailer.com/hitch-${encodeURIComponent(year)}_${ms}_${mds}.htm`;
        }
        return "https://www.etrailer.com/fitguide.htm";
    }
    const DATAONE_FORUM_DECODERS = {
        ford_trucks: "https://www.ford-trucks.com/forums/vindecoder.php",
        rennlist: "https://rennlist.com/forums/vindecoder.php",
        mbworld: "https://mbworld.org/forums/vindecoder.php",
        audiworld: "https://www.audiworld.com/forums/vindecoder.php",
        gm_decoder: "https://www.corvetteforum.com/forums/vindecoder.php",
        clublexus: "https://www.clublexus.com/forums/vindecoder.php",
        jk_forum: "https://www.jk-forum.com/forums/vindecoder.php",
    };
    if (Object.prototype.hasOwnProperty.call(DATAONE_FORUM_DECODERS, site)) {
        const base = DATAONE_FORUM_DECODERS[site];
        return cleanVin.length === 17 ? `${base}?vin=${encodeURIComponent(cleanVin)}` : base;
    }
    if (site === "carcomplaints") {
        const rawMake = String(make || "").trim();
        const normalizedMake = /^MERCEDES$/i.test(rawMake) ? "Mercedes-Benz" : rawMake;
        const ms = slugifyCarComplaints(normalizedMake);
        let normalizedModel = String(model || "").trim();
        if (/^(?:CHEVROLET|GMC)$/i.test(rawMake)) {
            normalizedModel = normalizedModel.replace(/\s+(?:1500|2500|3500)$/i, "").trim();
        } else if (/^LAND\s+ROVER$/i.test(rawMake)) {
            normalizedModel = normalizedModel.replace(/\/+/g, " ").replace(/\s+/g, " ").trim();
        } else if (/^MERCEDES(?:-BENZ)?$/i.test(rawMake) && /-Class$/i.test(normalizedModel)) {
            const badgeSrc = `${trim || ""} ${vehicleState?.rawTrim || ""}`.trim();
            const badgeMatch = badgeSrc.match(/\b([A-Z]{1,3})\s*[-]?\s*(\d{2,3}[A-Za-z]?)\b/i);
            if (badgeMatch) {
                normalizedModel = `${badgeMatch[1].toUpperCase()}${badgeMatch[2].toUpperCase()}`;
            } else {
                return `https://www.carcomplaints.com/${encodeURIComponent(ms)}/`;
            }
        }
        const mds = slugifyCarComplaints(normalizedModel);
        return year && ms && mds
            ? `https://www.carcomplaints.com/${encodeURIComponent(ms)}/${encodeURIComponent(mds)}/${encodeURIComponent(year)}/`
            : "https://www.carcomplaints.com/";
    }
    if (site === "repairpal") {
        const ms = slugifyHyphen(make);
        const mds = slugifyHyphen(model);
        return ms && mds ? `https://repairpal.com/estimator/${ms}/${mds}` : "https://repairpal.com/estimator";
    }
    if (site === "motortrend") {
        const ms = slugifyHyphen(make);
        const mds = slugifyHyphen(model);
        return year && ms && mds
            ? `https://www.motortrend.com/cars/${ms}/${mds}/${encodeURIComponent(year)}`
            : "https://www.motortrend.com/cars/";
    }
    if (site === "carsdirect") {
        const ms = slugifyHyphen(make);
        const mds = slugifyHyphen(model);
        if (ms && mds && year) return `https://www.carsdirect.com/${ms}/${mds}/${encodeURIComponent(year)}`;
        return ms && mds ? `https://www.carsdirect.com/${ms}/${mds}` : "https://www.carsdirect.com/";
    }
    if (site === "jdpower") {
        const ms = slugifyHyphen(make);
        const mds = slugifyHyphen(model);
        return year && ms && mds
            ? `https://www.jdpower.com/cars/${encodeURIComponent(year)}/${ms}/${mds}`
            : "https://www.jdpower.com/cars";
    }
    if (site === "autobrochures") {
        const ms = slugifyHyphen(make);
        return ms ? `https://www.auto-brochures.com/${ms}.html` : "https://www.auto-brochures.com/";
    }
    if (site === "lotvision_bcmp" || site === "lotvision_nade" || site === "lotvision_maa") {
        const slug = site.slice("lotvision_".length);
        const base = `https://xt.lotvision.cognosos.net/${slug}`;
        return /^[A-HJ-NPR-Z0-9]{17}$/.test(cleanVin) ? `${base}/assets?q=${encodeURIComponent(cleanVin)}` : base;
    }
    return "#";
}

/**
 * Build an internal navigation URL (e.g. ./auction-scanner.html, ./index.html, ./pdf-viewer.html)
 * carrying over the currently active VIN and decoded/entered vehicle search fields.
 */
export function buildCarryOverAppUrl(basePath, vehicleState = {}, activeVin = "") {
    const cleanBase = String(basePath || "").split("?")[0] || "./auction-scanner.html";
    const cleanVin = String(activeVin || vehicleState?.vin || "")
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "");
    const params = new URLSearchParams();
    if (cleanVin) {
        params.set("vin", cleanVin);
    }
    if (!cleanBase.endsWith("pdf-viewer.html")) {
        const year = String(vehicleState?.year || "").trim();
        const make = String(vehicleState?.make || "").trim();
        const model = String(vehicleState?.model || "").trim();
        const trim = String(vehicleState?.trim || "").trim();
        const cyl = String(vehicleState?.cylinders || "").trim();
        if (year) params.set("year", year);
        if (make) params.set("make", make);
        if (model) params.set("model", model);
        if (trim) params.set("trim", trim);
        if (cyl) params.set("cyl", cyl);
    }
    const qs = params.toString();
    return qs ? `${cleanBase}?${qs}` : cleanBase;
}

/**
 * Format OEM engine/turbo/drivetrain/transmission specs cleanly without duplicate "L" suffixes
 * or orphan "L" units when engine displacement is absent.
 */
export function formatOemPowertrain(data = {}) {
    const rawEngine = String(data?.engine || "").trim();
    let engineLabel = "";
    if (rawEngine) {
        engineLabel = /^\d+(?:\.\d+)?$/.test(rawEngine) ? `${rawEngine}L` : rawEngine;
    }
    const turboLabel = data?.turbo && !/\bturbo\b/i.test(engineLabel) ? "Turbo" : "";
    return [engineLabel, turboLabel, String(data?.drivetrain || "").trim(), String(data?.transmission || "").trim()]
        .filter(Boolean)
        .join(" ");
}

/**
 * Create a validated HTTPS `<img>` element for OEM service modals that hides itself cleanly on load failure.
 */
export function createSafeModalImage(rawUrl, altText = "Vehicle Image", doc = globalThis.document) {
    const candidate = typeof rawUrl === "string" ? rawUrl.trim() : "";
    if (!candidate || !doc || typeof doc.createElement !== "function") return null;
    let safeHref = "";
    try {
        const parsed = new URL(candidate);
        if (parsed.protocol === "https:") safeHref = parsed.href;
    } catch {
        return null;
    }
    if (!safeHref) return null;
    const img = doc.createElement("img");
    img.src = safeHref;
    img.alt = altText;
    img.className = "hud-modal-img";
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    img.addEventListener("error", () => img.remove(), { once: true });
    return img;
}

function safeExternalHttpUrl(raw) {
    const candidate = typeof raw === "string" ? raw.trim() : "";
    if (!candidate) return "";
    try {
        const parsed = new URL(candidate);
        return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : "";
    } catch {
        return "";
    }
}

function sanitizeDealerStatusMessage(msg) {
    const raw = typeof msg === "string" ? msg.trim() : "";
    if (!raw) return "";
    if (/private\/|\.txt\b/i.test(raw)) {
        if (/rejected|auth/i.test(raw)) {
            return "Auto.dev API authentication is unavailable on the server.";
        }
        return "Auto.dev dealer lookup is not configured on the server.";
    }
    return raw;
}

/**
 * Render the backend dealer-listing lookup response (Auto.dev + Visor.VIN + CarMax)
 * into a DocumentFragment shared by both index.html and auction-scanner.html modals.
 */
export function buildDealerListingFragment(data, createSpecList, { onRefresh } = {}) {
    const frag = document.createDocumentFragment();
    const listings = Array.isArray(data?.listings) ? data.listings : [];
    const primary = data?.primary || listings[0] || null;
    const sources = data?.sources || {};
    const autodevSrc = sources.autodev || {};
    const visorSrc = sources.visor || {};
    const autodevMessage = sanitizeDealerStatusMessage(autodevSrc.message);

    const badge = document.createElement("span");
    if (primary) {
        badge.className = "hud-badge hud-badge-ok";
        const pricePart = primary.price_display ? ` // ${primary.price_display}` : "";
        badge.textContent = `LISTED (${primary.source || "DEALER"})${pricePart}`;
    } else if (!data?.api_key_configured) {
        badge.className = "hud-badge hud-badge-warn";
        badge.textContent = "AUTO.DEV API KEY NOT CONFIGURED";
    } else {
        badge.className = "hud-badge hud-badge-muted";
        badge.textContent = "NO ACTIVE DEALER LISTING FOUND";
    }
    frag.appendChild(badge);

    const rawPhotoUrls = Array.isArray(primary?.photo_urls)
        ? primary.photo_urls.map((u) => safeExternalHttpUrl(u)).filter(Boolean)
        : [];
    const primaryImgUrl = safeExternalHttpUrl(primary?.image_url) || rawPhotoUrls[0] || "";
    const galleryUrls = rawPhotoUrls.length ? rawPhotoUrls : (primaryImgUrl ? [primaryImgUrl] : []);
    if (primaryImgUrl) {
        let imgIdx = 0;
        const heroLink = document.createElement("a");
        heroLink.href = primaryImgUrl;
        heroLink.target = "_blank";
        heroLink.rel = "noopener";
        heroLink.title = "Click to open full-size photo";
        heroLink.style.display = "block";
        heroLink.style.alignSelf = "center";
        heroLink.style.maxWidth = "100%";

        const img = document.createElement("img");
        img.src = primaryImgUrl;
        img.alt = `${primary.vehicle_label || data?.vin || "Vehicle"} Listing Photo`;
        img.className = "hud-modal-img";
        img.loading = "lazy";
        img.addEventListener("error", () => {
            imgIdx += 1;
            if (imgIdx < galleryUrls.length) {
                img.src = galleryUrls[imgIdx];
                heroLink.href = galleryUrls[imgIdx];
            } else {
                heroLink.style.display = "none";
            }
        });
        heroLink.appendChild(img);
        frag.appendChild(heroLink);

        if (galleryUrls.length > 1) {
            const thumbStrip = document.createElement("div");
            thumbStrip.style.display = "flex";
            thumbStrip.style.justifyContent = "center";
            thumbStrip.style.gap = "6px";
            thumbStrip.style.overflowX = "auto";
            thumbStrip.style.margin = "6px 0 8px";
            galleryUrls.slice(0, 6).forEach((u, idx) => {
                const thumbBtn = document.createElement("button");
                thumbBtn.type = "button";
                thumbBtn.style.padding = "0";
                thumbBtn.style.border = idx === 0 ? "2px solid var(--accent-cyan)" : "1px solid var(--border-subtle)";
                thumbBtn.style.borderRadius = "4px";
                thumbBtn.style.background = "transparent";
                thumbBtn.style.cursor = "pointer";
                thumbBtn.style.flexShrink = "0";
                thumbBtn.title = `View photo ${idx + 1}`;
                const tImg = document.createElement("img");
                tImg.src = u;
                tImg.alt = `Photo ${idx + 1}`;
                tImg.loading = "lazy";
                tImg.style.width = "64px";
                tImg.style.height = "44px";
                tImg.style.objectFit = "cover";
                tImg.style.display = "block";
                tImg.style.borderRadius = "3px";
                tImg.addEventListener("error", () => {
                    thumbBtn.style.display = "none";
                });
                thumbBtn.addEventListener("click", () => {
                    img.src = u;
                    heroLink.href = u;
                    heroLink.style.display = "";
                    Array.from(thumbStrip.children).forEach((el) => {
                        el.style.border = "1px solid var(--border-subtle)";
                    });
                    thumbBtn.style.border = "2px solid var(--accent-cyan)";
                });
                thumbBtn.appendChild(tImg);
                thumbStrip.appendChild(thumbBtn);
            });
            frag.appendChild(thumbStrip);
        }
    }

    if (listings.length) {
        listings.forEach((item, idx) => {
            if (idx > 0) {
                const sep = document.createElement("div");
                sep.className = "hud-cell-sub";
                sep.style.marginTop = "6px";
                sep.textContent = `Additional Match (${item.source || "Source"})`;
                frag.appendChild(sep);
            }
            const rows = [];
            if (item.dealer) rows.push(["Listed At", item.dealer, true]);
            if (item.price_display) rows.push(["Asking Price", item.price_display, true]);
            if (item.location) rows.push(["Location", item.location]);
            if (item.mileage_display) rows.push(["Mileage", item.mileage_display]);
            if (item.condition) rows.push(["Condition", item.condition]);
            if (item.vehicle_label) rows.push(["Vehicle", item.vehicle_label]);
            if (item.stock_number) rows.push(["Stock #", item.stock_number]);
            if (typeof item.photo_count === "number" && item.photo_count > 0) {
                rows.push(["Photos", `${item.photo_count} listed`]);
            }
            if (item.source) rows.push(["Source", item.source]);
            if (rows.length) frag.appendChild(createSpecList(rows));

            const actionRow = document.createElement("div");
            actionRow.style.display = "flex";
            actionRow.style.flexWrap = "wrap";
            actionRow.style.gap = "8px";
            actionRow.style.marginTop = "4px";

            const vdpUrl = safeExternalHttpUrl(item.vdp_url);
            if (vdpUrl) {
                const aVdp = document.createElement("a");
                aVdp.href = vdpUrl;
                aVdp.target = "_blank";
                aVdp.rel = "noopener";
                aVdp.className = "hud-btn hud-btn-primary hud-btn-xs";
                aVdp.dataset.trackId = "modal:dealer_vdp";
                aVdp.dataset.trackType = "modal_action";
                aVdp.textContent = `Open ${item.source === "CarMax" ? "CarMax" : "Dealer"} VDP ↗`;
                actionRow.appendChild(aVdp);
            }
            const cfxUrl = safeExternalHttpUrl(item.cfx_url);
            if (cfxUrl) {
                const aCf = document.createElement("a");
                aCf.href = cfxUrl;
                aCf.target = "_blank";
                aCf.rel = "noopener";
                aCf.className = "hud-btn hud-btn-secondary hud-btn-xs";
                aCf.dataset.trackId = "modal:dealer_cfx";
                aCf.dataset.trackType = "modal_action";
                aCf.textContent = "Dealer CFX ↗";
                actionRow.appendChild(aCf);
            }
            const historyUrl = safeExternalHttpUrl(item.history_url);
            if (historyUrl) {
                const aAc = document.createElement("a");
                aAc.href = historyUrl;
                aAc.target = "_blank";
                aAc.rel = "noopener";
                aAc.className = "hud-btn hud-btn-secondary hud-btn-xs";
                aAc.dataset.trackId = "modal:dealer_ac";
                aAc.dataset.trackType = "modal_action";
                aAc.textContent = "AC History ↗";
                actionRow.appendChild(aAc);
            }
            if (actionRow.childElementCount > 0) {
                frag.appendChild(actionRow);
            }
        });
    } else {
        const empty = document.createElement("div");
        empty.className = "text-muted-hud";
        empty.textContent =
            autodevMessage ||
            "No active retail dealership listing was returned for this VIN.";
        frag.appendChild(empty);
    }

    // Source status + Visor.VIN direct cross-check strip
    const foot = document.createElement("div");
    foot.style.display = "flex";
    foot.style.flexDirection = "column";
    foot.style.gap = "6px";
    foot.style.marginTop = "8px";
    foot.style.paddingTop = "8px";
    foot.style.borderTop = "1px solid var(--border-subtle)";

    if (autodevMessage && listings.length > 0 && autodevSrc.status !== "listed") {
        const note = document.createElement("div");
        note.className = "hud-cell-sub";
        note.textContent = `Auto.dev: ${autodevMessage}`;
        foot.appendChild(note);
    }

    const visorUrl = safeExternalHttpUrl(visorSrc.url);
    if (visorUrl) {
        const visorRow = document.createElement("div");
        visorRow.style.display = "flex";
        visorRow.style.flexWrap = "wrap";
        visorRow.style.alignItems = "center";
        visorRow.style.justifyContent = "space-between";
        visorRow.style.gap = "8px";

        const visorNote = document.createElement("span");
        visorNote.className = "hud-cell-sub";
        visorNote.textContent =
            visorSrc.status === "listed"
                ? "Visor.VIN match included above."
                : "Cross-check historical & active listings directly on Visor.VIN:";

        const aVisor = document.createElement("a");
        aVisor.href = visorUrl;
        aVisor.target = "_blank";
        aVisor.rel = "noopener";
        aVisor.className = "hud-btn hud-btn-xs";
        aVisor.dataset.trackId = "modal:visor_crosscheck";
        aVisor.dataset.trackType = "modal_action";
        aVisor.textContent = "Open Visor.VIN ↗";

        visorRow.append(visorNote, aVisor);
        foot.appendChild(visorRow);
    }

    if (data?.checked_at_utc || typeof onRefresh === "function") {
        const cacheRow = document.createElement("div");
        cacheRow.style.display = "flex";
        cacheRow.style.flexWrap = "wrap";
        cacheRow.style.alignItems = "center";
        cacheRow.style.justifyContent = "space-between";
        cacheRow.style.gap = "8px";

        const tsNote = document.createElement("span");
        tsNote.className = "hud-cell-sub";
        if (data?.checked_at_utc) {
            const parsed = new Date(data.checked_at_utc);
            const fmt = Number.isNaN(parsed.getTime())
                ? String(data.checked_at_utc).slice(0, 16).replace("T", " ")
                : parsed.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
            tsNote.textContent = `72h Cache • Checked ${fmt}`;
        } else {
            tsNote.textContent = "72h Cache to save API lookups";
        }
        cacheRow.appendChild(tsNote);

        if (typeof onRefresh === "function") {
            const btnRefresh = document.createElement("button");
            btnRefresh.type = "button";
            btnRefresh.className = "hud-btn hud-btn-xs";
            btnRefresh.textContent = "Refresh Live";
            btnRefresh.title = "Bypass cache and run a fresh live check against Auto.dev & CarMax";
            btnRefresh.addEventListener("click", () => onRefresh());
            cacheRow.appendChild(btnRefresh);
        }
        foot.appendChild(cacheRow);
    }

    if (foot.childElementCount > 0) {
        frag.appendChild(foot);
    }
    return frag;
}

/**
 * Render the backend Shelby Registry (shelby.com/ivinchecker) validation payload.
 */
export function buildShelbyFragment(data, createSpecList) {
    const frag = document.createDocumentFragment();
    const status = String(data?.status || "unknown");

    const badge = document.createElement("span");
    if (status === "verified") {
        badge.className = "hud-badge hud-badge-ok";
        badge.textContent = "SHELBY REGISTRY // VIN VERIFIED";
    } else if (status === "not_verified") {
        badge.className = "hud-badge hud-badge-warn";
        badge.textContent = "SHELBY REGISTRY // NOT VERIFIED";
    } else {
        badge.className = "hud-badge hud-badge-muted";
        badge.textContent = "SHELBY REGISTRY // NO DEFINITIVE RESULT";
    }
    frag.appendChild(badge);

    const rows = [];
    if (data?.vin) rows.push(["VIN Checked", data.vin, true]);
    if (data?.message) rows.push(["Registry Response", data.message]);
    if (rows.length) frag.appendChild(createSpecList(rows));

    const note = document.createElement("div");
    note.className = "hud-cell-sub";
    note.textContent =
        data?.note || "Shelby VIN validation covers 2005 and later Shelby Mustangs and Trucks only.";
    frag.appendChild(note);

    const actions = document.createElement("div");
    actions.style.display = "flex";
    actions.style.flexWrap = "wrap";
    actions.style.gap = "8px";
    actions.style.marginTop = "8px";

    const aReg = document.createElement("a");
    aReg.href = safeExternalHttpUrl(data?.registry_url) || "https://shelby.com/Registry";
    aReg.target = "_blank";
    aReg.rel = "noopener";
    aReg.className = "hud-btn hud-btn-primary hud-btn-xs";
    aReg.dataset.trackId = "modal:shelby_registry";
    aReg.dataset.trackType = "modal_action";
    aReg.textContent = "Open Shelby Registry \u2197";
    if (data?.vin) {
        aReg.addEventListener("click", () => {
            navigator.clipboard?.writeText(String(data.vin)).catch(() => {});
        });
    }
    actions.appendChild(aReg);

    if (status !== "verified") {
        const aContact = document.createElement("a");
        aContact.href = safeExternalHttpUrl(data?.contact_url) || "https://shelby.com/contact-us/registry";
        aContact.target = "_blank";
        aContact.rel = "noopener";
        aContact.className = "hud-btn hud-btn-secondary hud-btn-xs";
        aContact.textContent = "Submit VIN Request \u2197";
        actions.appendChild(aContact);
    }

    frag.appendChild(actions);
    return frag;
}

/**
 * Render the backend VINwiz (1960–1980 Classic VIN) decode payload into a dark-HUD DocumentFragment.
 */
export function buildVinwizFragment(data, createSpecList) {
    const frag = document.createDocumentFragment();
    const decoded = Boolean(data?.decoded);

    const badge = document.createElement("span");
    badge.className = decoded ? "hud-badge hud-badge-ok" : "hud-badge hud-badge-warn";
    badge.textContent = decoded
        ? `CLASSIC VIN DECODED${data?.vin_format ? ` // ${data.vin_format}` : ""}`
        : "CLASSIC VIN FORMAT NOT RECOGNIZED";
    frag.appendChild(badge);

    const rows = [];
    if (data?.filler_stripped && data?.original_vin && data?.vin) {
        rows.push(["Filler Stripped", `${data.original_vin} → ${data.vin}`, true]);
    } else if (data?.vin) {
        rows.push(["Queried VIN", data.vin, true]);
    }
    if (data?.vin_format) rows.push(["Era / Format", data.vin_format]);
    if (data?.vehicle) rows.push(["Vehicle", data.vehicle, true]);
    if (data?.year) rows.push(["Model Year", data.year]);
    if (data?.make) rows.push(["Make", data.make]);
    if (data?.model) rows.push(["Model / Series", data.model]);
    if (data?.price_class) rows.push(["Price Class", data.price_class]);
    if (data?.body) rows.push(["Body Style", data.body]);
    if (data?.engine) rows.push(["Engine", data.engine, true]);
    if (data?.plant) rows.push(["Assembly Plant", data.plant]);
    if (data?.serial) rows.push(["Serial #", data.serial]);
    if (rows.length) {
        frag.appendChild(createSpecList(rows));
    }

    if (!decoded && data?.message) {
        const msg = document.createElement("div");
        msg.className = "text-muted-hud";
        msg.textContent = data.message;
        frag.appendChild(msg);
    }

    const digits = Array.isArray(data?.digits) ? data.digits : [];
    if (digits.length > 0) {
        const sub = document.createElement("div");
        sub.className = "hud-cell-sub";
        sub.style.marginTop = "6px";
        sub.textContent = "Digit-by-Digit Breakdown";
        frag.appendChild(sub);

        const digitRows = digits.map((d) => [
            `Pos ${d.digit} (${d.usage || "Field"})`,
            `${d.code ? `[${d.code}] ` : ""}${d.decoded || ""}`.trim(),
        ]);
        frag.appendChild(createSpecList(digitRows));
    }

    const actions = document.createElement("div");
    actions.style.display = "flex";
    actions.style.flexWrap = "wrap";
    actions.style.gap = "8px";
    actions.style.marginTop = "8px";

    const vinwizUrl = safeExternalHttpUrl(data?.vinwiz_url) || "http://www.vinwiz.com/";
    const aVwz = document.createElement("a");
    aVwz.href = vinwizUrl;
    aVwz.target = "_blank";
    aVwz.rel = "noopener";
    aVwz.className = "hud-btn hud-btn-primary hud-btn-xs";
    aVwz.dataset.trackId = "modal:vinwiz_open";
    aVwz.dataset.trackType = "modal_action";
    aVwz.textContent = "Open on VINwiz.com ↗";
    actions.appendChild(aVwz);

    const backupUrl = safeExternalHttpUrl(data?.backup_url) || "https://classicdecoder.com/";
    const aBackup = document.createElement("a");
    aBackup.href = backupUrl;
    aBackup.target = "_blank";
    aBackup.rel = "noopener";
    aBackup.className = "hud-btn hud-btn-secondary hud-btn-xs";
    aBackup.dataset.trackId = "modal:vinwiz_open";
    aBackup.dataset.trackType = "modal_action";
    aBackup.textContent = "ClassicDecoder (Backup) ↗";
    if (data?.vin) {
        aBackup.addEventListener("click", () => {
            navigator.clipboard?.writeText(String(data.vin)).catch(() => {});
        });
    }
    actions.appendChild(aBackup);

    frag.appendChild(actions);
    return frag;
}

const ALLOWED_MANHEIM_CR_HOSTS = ["manheim.com", "ove.com"];

export function sanitizeManheimCrUrl(rawUrl) {
    const candidate = typeof rawUrl === "string" ? rawUrl.trim() : "";
    if (!candidate || candidate.length > 1024) return "";
    try {
        const parsed = new URL(candidate);
        if (parsed.protocol !== "https:") return "";
        const host = parsed.hostname.toLowerCase().replace(/\.+$/, "");
        const allowed = ALLOWED_MANHEIM_CR_HOSTS.some((sfx) => host === sfx || host.endsWith(`.${sfx}`));
        return allowed ? parsed.href : "";
    } catch {
        return "";
    }
}

function parseCrQueryFields(crUrl) {
    const out = {
        conditionOrderId: "",
        workOrderNumber: "",
        disclosureId: "",
        locationCode: "",
        listingId: "",
        channel: "",
    };
    if (!crUrl) return out;
    try {
        const qs = new URL(crUrl).searchParams;
        out.conditionOrderId = (qs.get("conditionOrderId") || "").trim();
        out.workOrderNumber = (qs.get("workOrderNumber") || "").trim();
        out.disclosureId = (qs.get("disclosureid") || qs.get("disclosureId") || "").trim();
        out.locationCode = (qs.get("locationCode") || "").trim().toUpperCase();
        out.listingId = (qs.get("listingId") || "").trim();
        out.channel = (qs.get("channel") || "").trim().toUpperCase();
    } catch {
        // Ignore malformed URLs
    }
    return out;
}

/**
 * Merge stored Manheim Condition/Work Order CR data from LinksAI backend (`/api/v1/stored_cr/{vin}`)
 * and optional localhost Auction Browser bridge (`http://127.0.0.1:8787/api/v1/market/vin/{vin}`).
 */
export function mergeStoredCrPayloads(vin, serverData = null, bridgeData = null) {
    const cleanVin = String(vin || serverData?.vin || bridgeData?.vin || "")
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "");

    const srv = serverData && typeof serverData === "object" ? serverData : {};
    const br = bridgeData && typeof bridgeData === "object" && !bridgeData._http_status ? bridgeData : null;
    const brCr = br?.conditionReport && typeof br.conditionReport === "object" ? br.conditionReport : {};
    const brApps = Array.isArray(br?.appearances) ? br.appearances : [];
    const brAppWithCr = brApps.find((a) => a && sanitizeManheimCrUrl(a.crUrl || a.cr_url)) || brApps[0] || {};

    const srvCrUrl = sanitizeManheimCrUrl(srv.cr_url || srv.crUrl);
    const brInsightUrl = sanitizeManheimCrUrl(
        brCr.insightCrUrl || brCr.crUrl || brAppWithCr.crUrl || brAppWithCr.cr_url || br?.crUrl || br?.cr_url,
    );
    const srvSimUrl = sanitizeManheimCrUrl(srv.cr_simulcast_url || srv.crSimulcastUrl);
    const brSimUrl = sanitizeManheimCrUrl(brCr.crSimulcastUrl || brAppWithCr.crSimulcastUrl);

    const srvQ = parseCrQueryFields(srvCrUrl);
    const brQ = parseCrQueryFields(brInsightUrl);

    const workOrderNumber = String(
        srv.work_order_number || srv.workOrderNumber || brCr.workOrderNumber || srvQ.workOrderNumber || brQ.workOrderNumber || "",
    ).trim();
    const conditionOrderId = String(
        srv.condition_order_id ||
            srv.conditionOrderId ||
            brCr.conditionOrderId ||
            srvQ.conditionOrderId ||
            brQ.conditionOrderId ||
            "",
    ).trim();
    const disclosureId = String(
        srv.disclosure_id || srv.disclosureId || brCr.disclosureId || srvQ.disclosureId || brQ.disclosureId || "",
    ).trim();
    const locationCode = String(
        srv.location_code || srv.locationCode || brCr.locationCode || srvQ.locationCode || brQ.locationCode || "",
    )
        .trim()
        .toUpperCase();
    const auctionCode = String(
        srv.auction_code ||
            srv.auctionCode ||
            brAppWithCr.auctionCode ||
            brAppWithCr.auction_code ||
            locationCode ||
            "",
    )
        .trim()
        .toUpperCase();
    const listingId = String(
        srv.listing_id || srv.listingId || brCr.listingId || srvQ.listingId || brQ.listingId || "",
    ).trim();
    const channel = String(srv.channel || brCr.channel || srvQ.channel || brQ.channel || "")
        .trim()
        .toUpperCase();

    let crUrl = "";
    if (srvCrUrl && srvCrUrl.includes("workOrderNumber=")) {
        crUrl = srvCrUrl;
    } else if (brInsightUrl && brInsightUrl.includes("workOrderNumber=")) {
        crUrl = brInsightUrl;
    } else if (conditionOrderId && workOrderNumber) {
        const qs = new URLSearchParams({ conditionOrderId, workOrderNumber });
        if (locationCode || auctionCode) qs.set("locationCode", locationCode || auctionCode);
        if (listingId) qs.set("listingId", listingId);
        if (channel) qs.set("channel", channel);
        crUrl = `https://insightcr.manheim.com/cr-display?${qs.toString()}`;
    } else if (srvCrUrl) {
        crUrl = srvCrUrl;
    } else if (brInsightUrl) {
        crUrl = brInsightUrl;
    } else if (conditionOrderId) {
        const qs = new URLSearchParams({ conditionOrderId });
        if (locationCode || auctionCode) qs.set("locationCode", locationCode || auctionCode);
        if (listingId) qs.set("listingId", listingId);
        if (channel) qs.set("channel", channel);
        crUrl = `https://insightcr.manheim.com/cr-display?${qs.toString()}`;
    } else if (disclosureId) {
        const qs = new URLSearchParams({ disclosureid: disclosureId });
        if (listingId) qs.set("listingId", listingId);
        if (channel) qs.set("channel", channel);
        crUrl = `https://inspectionreport.manheim.com/?${qs.toString()}`;
    }

    const crSimulcastUrl = srvSimUrl || brSimUrl || "";
    const rawScore = srv.cr_score || brCr.crScore || brAppWithCr.crScore || brAppWithCr.cr_score || "";
    let crScore = "";
    if (rawScore !== null && rawScore !== undefined && String(rawScore).trim() !== "") {
        const numScore = Number(rawScore);
        crScore = Number.isFinite(numScore) && numScore > 0 && numScore <= 5.5 ? numScore.toFixed(1) : String(rawScore).trim();
    }

    const rawHammer =
        srv.hammer_price ?? brAppWithCr.hammerPrice ?? brAppWithCr.hammer_price ?? null;
    const numHammer = rawHammer !== null && rawHammer !== "" ? Number(rawHammer) : NaN;
    const hammerPrice = Number.isFinite(numHammer) && numHammer > 0 ? Math.round(numHammer) : null;

    const found = Boolean(crUrl);
    const hasServerHit = Boolean(srv.found || srvCrUrl);
    const hasBridgeHit = Boolean(brInsightUrl || brCr.conditionOrderId || brCr.workOrderNumber);
    const source =
        hasServerHit && hasBridgeHit
            ? "local_bridge+sync"
            : hasBridgeHit
              ? "local_bridge"
              : "auction_browser_sync";

    return {
        vin: cleanVin,
        found,
        source,
        work_order_number: workOrderNumber,
        condition_order_id: conditionOrderId,
        disclosure_id: disclosureId,
        cr_url: crUrl,
        cr_simulcast_url: crSimulcastUrl,
        cr_score: crScore,
        vehicle: String(srv.vehicle || brAppWithCr.vehicle || br?.vehicle || "").trim(),
        auction_code: auctionCode,
        location_code: locationCode,
        sale_date: String(srv.sale_date || brAppWithCr.saleDate || brAppWithCr.sale_date || "").trim(),
        lane: String(srv.lane || brAppWithCr.lane || "").trim(),
        run_number: String(srv.run_number || brAppWithCr.runNumber || brAppWithCr.run_number || "").trim(),
        status: String(srv.status || brAppWithCr.status || "").trim().toUpperCase(),
        hammer_price: hammerPrice,
        listing_id: listingId,
        channel,
        updated_at: String(srv.updated_at || "").trim(),
        total_stored_crs: Number(srv.total_stored_crs) || 0,
    };
}

/**
 * Query LinksAI backend `/api/v1/stored_cr/{vin}` and (on desktop workstations) localhost
 * `127.0.0.1:8787/api/v1/market/vin/{vin}` in parallel, returning merged stored CR metadata.
 */
export async function fetchStoredCrLookup(vin, fetchApiJsonFn, { signal } = {}) {
    const cleanVin = String(vin || "").trim().toUpperCase();
    let probeLocalBridge = false;
    if (typeof window !== "undefined") {
        const isTouchHttpsDevice =
            window.location?.protocol === "https:" &&
            (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "") ||
                (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ||
                Boolean(window.matchMedia?.("(pointer: coarse)")?.matches));
        let forceBridge = false;
        try {
            forceBridge = localStorage.getItem("linksai_enable_local_bridge") === "1";
        } catch {
            forceBridge = false;
        }
        probeLocalBridge = !isTouchHttpsDevice || forceBridge;
    }

    const bridgePromise = probeLocalBridge
        ? (async () => {
              const bCtrl = new AbortController();
              const onAbort = () => bCtrl.abort();
              signal?.addEventListener?.("abort", onAbort, { once: true });
              const timer = setTimeout(() => bCtrl.abort(), 900);
              try {
                  const resp = await fetch(
                      `http://127.0.0.1:8787/api/v1/market/vin/${encodeURIComponent(cleanVin)}`,
                      { signal: bCtrl.signal, mode: "cors" },
                  );
                  if (!resp.ok) return null;
                  return await resp.json();
              } catch {
                  return null;
              } finally {
                  clearTimeout(timer);
                  signal?.removeEventListener?.("abort", onAbort);
              }
          })()
        : Promise.resolve(null);

    let serverData = null;
    let serverErr = null;
    const [srvRes, bridgeData] = await Promise.all([
        fetchApiJsonFn(`/api/v1/stored_cr/${encodeURIComponent(cleanVin)}`, 20000, { signal }).catch((err) => {
            serverErr = err;
            return null;
        }),
        bridgePromise,
    ]);
    serverData = srvRes;
    const merged = mergeStoredCrPayloads(cleanVin, serverData, bridgeData);
    if (serverErr && !merged.found) {
        throw serverErr;
    }
    return merged;
}

/**
 * Render the Stored Manheim Order # Condition Report modal fragment for sold/unlisted vehicles.
 */
export function buildStoredCrFragment(data, createSpecList) {
    const frag = document.createDocumentFragment();
    const crUrl = sanitizeManheimCrUrl(data?.cr_url);
    const simUrl = sanitizeManheimCrUrl(data?.cr_simulcast_url);
    const found = Boolean(data?.found && crUrl);
    const workOrder = String(data?.work_order_number || "").trim();
    const condOrder = String(data?.condition_order_id || "").trim();
    const discId = String(data?.disclosure_id || "").trim();
    const cleanVin = String(data?.vin || "").trim().toUpperCase();

    const badge = document.createElement("span");
    if (found) {
        badge.className = "hud-badge hud-badge-ok";
        badge.textContent = workOrder
            ? `ARCHIVED CR FOUND // ORDER #${workOrder}`
            : condOrder
              ? "ARCHIVED CR FOUND // CONDITION ORDER"
              : "ARCHIVED CR FOUND // MANHEIM ARCHIVE";
    } else {
        badge.className = "hud-badge hud-badge-warn";
        badge.textContent = "NO ARCHIVED CR ON FILE";
    }
    frag.appendChild(badge);

    if (found) {
        const topActions = document.createElement("div");
        topActions.style.display = "flex";
        topActions.style.flexWrap = "wrap";
        topActions.style.gap = "8px";
        topActions.style.margin = "8px 0";

        const aOpen = document.createElement("a");
        aOpen.href = crUrl;
        aOpen.target = "_blank";
        aOpen.rel = "noopener";
        aOpen.className = "hud-btn hud-btn-primary";
        aOpen.dataset.trackId = "modal:stored_cr_open";
        aOpen.dataset.trackType = "modal_action";
        aOpen.textContent = workOrder
            ? `Open Manheim CR (Order #${workOrder}) ↗`
            : "Open Manheim CR ↗";
        topActions.appendChild(aOpen);

        if (workOrder) {
            const btnCopyOrder = document.createElement("button");
            btnCopyOrder.type = "button";
            btnCopyOrder.className = "hud-btn hud-btn-secondary hud-btn-xs";
            btnCopyOrder.textContent = `Copy Order #${workOrder}`;
            btnCopyOrder.addEventListener("click", () => {
                navigator.clipboard?.writeText(workOrder).catch(() => {});
                btnCopyOrder.textContent = `Copied #${workOrder}`;
            });
            topActions.appendChild(btnCopyOrder);
        }

        if (simUrl && simUrl !== crUrl) {
            const aSim = document.createElement("a");
            aSim.href = simUrl;
            aSim.target = "_blank";
            aSim.rel = "noopener";
            aSim.className = "hud-btn hud-btn-secondary hud-btn-xs";
            aSim.dataset.trackId = "modal:stored_cr_sim";
            aSim.dataset.trackType = "modal_action";
            aSim.textContent = "Simulcast Details ↗";
            topActions.appendChild(aSim);
        }
        frag.appendChild(topActions);

        const rows = [];
        if (cleanVin) rows.push(["VIN", cleanVin]);
        if (workOrder) rows.push(["Manheim Work Order #", workOrder, true]);
        if (condOrder) rows.push(["Condition Order ID", condOrder, !workOrder]);
        if (discId && !condOrder) rows.push(["Disclosure ID", discId, !workOrder]);
        if (data?.cr_score) rows.push(["CR Grade", String(data.cr_score), true]);
        if (data?.vehicle) rows.push(["Vehicle", String(data.vehicle)]);
        const saleMeta = [data?.auction_code || data?.location_code || "", data?.sale_date || ""]
            .filter(Boolean)
            .join(" • ");
        if (saleMeta) rows.push(["Auction / Sale Date", saleMeta]);
        const laneRun = [
            data?.lane ? `Lane ${data.lane}` : "",
            data?.run_number ? `Run ${data.run_number}` : "",
        ]
            .filter(Boolean)
            .join(" • ");
        if (laneRun) rows.push(["Lane / Run", laneRun]);
        if (data?.status || data?.hammer_price) {
            const hpStr =
                typeof data?.hammer_price === "number" && data.hammer_price > 0
                    ? `$${data.hammer_price.toLocaleString()}`
                    : "";
            rows.push(["Last Recorded Status", [data?.status || "", hpStr].filter(Boolean).join(" // ")]);
        }
        const srcLabel =
            data?.source === "local_bridge+sync"
                ? "Auction Browser (Live Bridge + Synced Registry)"
                : data?.source === "local_bridge"
                  ? "Auction Browser (Local Bridge)"
                  : "Auction Browser (Synced Server Registry)";
        rows.push(["Source", srcLabel]);
        if (rows.length) {
            frag.appendChild(createSpecList(rows));
        }

        const note = document.createElement("div");
        note.className = "hud-cell-sub";
        note.style.marginTop = "6px";
        note.textContent =
            "Opens Manheim's direct Condition Report by archived Work/Condition Order # (Manheim login required), even after post-sale VDP links expire.";
        frag.appendChild(note);
    } else {
        const msg = document.createElement("div");
        msg.className = "text-muted-hud";
        msg.style.marginTop = "6px";
        const countPart =
            Number(data?.total_stored_crs) > 0
                ? ` (${Number(data.total_stored_crs).toLocaleString()} archived Manheim CR orders checked)`
                : "";
        msg.textContent = `No archived Manheim Condition/Work Order CR link was found for ${cleanVin || "this VIN"}${countPart}.`;
        frag.appendChild(msg);

        const actions = document.createElement("div");
        actions.style.display = "flex";
        actions.style.flexWrap = "wrap";
        actions.style.gap = "8px";
        actions.style.marginTop = "8px";

        const aSearch = document.createElement("a");
        aSearch.href = cleanVin
            ? `https://search.manheim.com/results?deeplink=%2F%3Ffilters%3DKeyword~%22${encodeURIComponent(cleanVin)}%22`
            : "https://search.manheim.com/results";
        aSearch.target = "_blank";
        aSearch.rel = "noopener";
        aSearch.className = "hud-btn hud-btn-secondary hud-btn-xs";
        aSearch.textContent = "Try Manheim Keyword Search ↗";
        actions.appendChild(aSearch);
        frag.appendChild(actions);
    }

    return frag;
}

function sanitizeAutotempestUrl(rawUrl) {
    const u = String(rawUrl || "").trim();
    if (!u) return "https://www.autotempest.com/";
    try {
        const parsed = new URL(u);
        if (parsed.protocol === "https:" && /(?:^|\.)autotempest\.com$/i.test(parsed.hostname)) {
            return parsed.toString();
        }
    } catch {
        // Fall through
    }
    return "https://www.autotempest.com/";
}

function sanitizeExternalHttpUrl(rawUrl) {
    const u = String(rawUrl || "").trim();
    if (!u) return "";
    try {
        const parsed = new URL(u);
        if (parsed.protocol === "https:" || parsed.protocol === "http:") {
            return parsed.toString();
        }
    } catch {
        // Ignore invalid URL
    }
    return "";
}

/**
 * Snap a raw dollar figure onto the standard clean-title retail pricing ladder:
 *   - >= $13,998: $1,000 increments ending in 998 ($13,998, $14,998, ...)
 *   - < $13,998: alternating $X,599 / $X,998 steps ($13,599, $12,998, $12,599, ...)
 */
export function snapToRetailPriceTier(rawPrice) {
    const val = Number(rawPrice);
    if (!Number.isFinite(val) || val <= 0) return 0;
    if (val >= 13998) {
        const kLow = Math.max(0, Math.floor((val - 13998) / 1000));
        const lowPt = 13998 + 1000 * kLow;
        const highPt = lowPt + 1000;
        return val - lowPt <= highPt - val ? lowPt : highPt;
    }
    const baseK = Math.max(0, Math.floor(val / 1000));
    const candidates = [13998];
    for (let b = Math.max(0, baseK - 1); b <= baseK + 1; b += 1) {
        const pt599 = b * 1000 + 599;
        const pt998 = b * 1000 + 998;
        if (pt599 < 13998 && pt599 >= 998) candidates.push(pt599);
        if (pt998 <= 13998 && pt998 >= 998) candidates.push(pt998);
    }
    const uniq = Array.from(new Set(candidates)).sort((a, b) => a - b);
    let best = uniq[0];
    for (const c of uniq) {
        const dCur = Math.abs(val - c);
        const dBest = Math.abs(val - best);
        if (dCur < dBest || (dCur === dBest && c < best)) best = c;
    }
    return best;
}

/**
 * Convert an Auction Browser wholesale `predictedHammer` into `{ snappedRetail, rawRetail }`
 * using the empirical wholesale-to-retail spread curve calibrated across 3,088 matched
 * sold-auction + retail VIN pairs in Auction Browser.
 */
export function calibrateRetailFromWholesaleHammer(hammerUsd) {
    const h = Number(hammerUsd);
    if (!Number.isFinite(h) || h <= 0) return { snappedRetail: 0, rawRetail: 0 };
    let raw;
    if (h < 15000) {
        raw = h + Math.max(3600, Math.min(4900, h * 0.33));
    } else if (h < 40000) {
        raw = h * 1.135 + 1450;
    } else {
        raw = h * 1.105 + 2650;
    }
    return {
        snappedRetail: snapToRetailPriceTier(raw),
        rawRetail: Math.round(raw),
    };
}

function synthesizeRetailEstimateFromWarehouse(whPayload, query, fallbackAtUrl = "") {
    const wh = whPayload?.estimate && typeof whPayload.estimate === "object" ? whPayload.estimate : null;
    const hammer = Number(wh?.predictedHammer) || 0;
    const compCount = Number(wh?.compCount) || 0;
    if (hammer <= 0 || compCount < 1) return null;

    const { snappedRetail, rawRetail } = calibrateRetailFromWholesaleHammer(hammer);
    if (snappedRetail <= 0) return null;
    const cap85 = Math.round(snappedRetail * 0.85);
    const slope10kWh = Number(wh?.slopePer10kMiles) || 0;
    const slopeYrWh = Number(wh?.slopePerYear) || 0;
    const optAdd = Number(wh?.optionAddUsd) || 0;
    const topComps = Array.isArray(wh?.topComps) ? wh.topComps.slice(0, 6) : [];

    const projSample = [];
    const compPrices = [];
    const compMiles = [];
    for (const wc of topComps) {
        const rawH = Number(wc?.hammerPrice) || 0;
        const adjH = Number(wc?.adjustedHammer) || rawH || 0;
        const rawRet = rawH > 0 ? calibrateRetailFromWholesaleHammer(rawH).snappedRetail : 0;
        const adjRet = adjH > 0 ? calibrateRetailFromWholesaleHammer(adjH).snappedRetail : rawRet;
        const mi = Number(wc?.mileage) || 0;
        if (rawRet > 0) compPrices.push(rawRet);
        if (mi > 0) compMiles.push(mi);
        const vehLbl = String(
            wc?.vehicle || [wc?.year, query?.make, query?.model, wc?.trim].filter(Boolean).join(" "),
        ).trim();
        const aucTag = [wc?.auctionCode, wc?.saleDate].filter(Boolean).join(" ").trim();
        projSample.push({
            price: rawRet || adjRet,
            adjustedPrice: adjRet || rawRet,
            hammerPrice: rawH,
            adjustedHammer: adjH,
            year: Number(wc?.year) || Number(query?.year) || 0,
            mileage: mi,
            title: aucTag ? `${vehLbl} (${aucTag})` : vehLbl,
            drivetrain: String(wc?.driveTrain || ""),
            url: "",
        });
    }

    const lowH = Number(wh?.lowHammer) || hammer;
    const highH = Number(wh?.highHammer) || hammer;
    return {
        vin: String(query?.vin || "").trim().toUpperCase(),
        status: "OK",
        targetModel: String(query?.model || ""),
        targetTrim: String(query?.trim || ""),
        estimatedRetail: snappedRetail,
        rawEstimatedRetail: rawRetail,
        retail85Cap: cap85,
        inconclusive: false,
        needsReview: false,
        compCount,
        totalRawComps: compCount,
        minCompPrice: compPrices.length ? Math.min(...compPrices) : 0,
        maxCompPrice: compPrices.length ? Math.max(...compPrices) : 0,
        minCompMiles: compMiles.length ? Math.min(...compMiles) : 0,
        maxCompMiles: compMiles.length ? Math.max(...compMiles) : 0,
        residualSpread: Math.max(0, Math.round((highH - lowH) * 0.56)),
        slopePer10k: Math.round((slope10kWh || -1400) * 1.12),
        slopePerYear: Math.round(Math.abs(slopeYrWh || 1800) * 1.12),
        optionAddUsd: optAdd,
        refinementStep: `warehouse_calibrated:${wh?.tierUsed || "sold_comps"}`,
        widened: true,
        searchUrl: fallbackAtUrl,
        autotempestUrl: fallbackAtUrl,
        source: "auction_warehouse_calibrated",
        warehouseCalibration: {
            predictedHammer: hammer,
            calibratedRetailBenchmark: snappedRetail,
            rawCalibratedRetail: rawRetail,
            warehouseCompCount: compCount,
            confidence: String(wh?.confidence || ""),
            slopePer10kMiles: Math.round(slope10kWh),
            slopePerYear: Math.round(slopeYrWh),
            optionAddUsd: optAdd,
        },
        compsSample: projSample,
    };
}

/**
 * Query AutoTempest clean-title dealer retail pricing:
 *   1) On desktop workstations, probes Auction Browser's localhost bridge (`127.0.0.1:8787/health`, 750ms)
 *      and calls `127.0.0.1:8787/api/v1/retail/autotempest` directly when running.
 *   2) If the local bridge returned an empty/0-comp response (e.g. Chrome session closed on an un-reloaded
 *      bridge) or on mobile/remote devices, queries LinksAI backend `/api/v1/autotempest_retail` (which relays
 *      to `local_ai_agent.py`'s stored Auction Browser retail comp pool + warehouse hedonic adjuster).
 *   3) If `estimatedRetail` is still 0 while `127.0.0.1:8787` is reachable, falls back directly to
 *      `POST http://127.0.0.1:8787/api/v1/market/estimate` and calibrates retail from Auction Browser's
 *      70,800-vehicle auction warehouse.
 */
export async function fetchAutotempestRetailLookup(query, fetchApiJsonFn, { signal } = {}) {
    const q = query && typeof query === "object" ? query : {};
    const cleanVin = String(q.vin || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    const rawOpts = Array.isArray(q.options)
        ? q.options.map((o) => String(o || "").trim()).filter(Boolean)
        : typeof q.options === "string"
          ? q.options.split(",").map((o) => o.trim()).filter(Boolean)
          : [];
    const cleanQueryTrim = q.trim
        ? normalizeTrimForSearch(q.trim, { make: q.make, model: q.model })
        : "";
    const params = new URLSearchParams();
    if (/^[A-HJ-NPR-Z0-9]{17}$/.test(cleanVin)) params.set("vin", cleanVin);
    if (q.year) params.set("year", String(q.year).trim());
    if (q.make) params.set("make", String(q.make).trim());
    if (q.model) params.set("model", String(q.model).trim());
    if (cleanQueryTrim) params.set("trim", cleanQueryTrim);
    if (q.mileage) params.set("mileage", String(q.mileage).trim());
    if (q.drivetrain) params.set("drivetrain", String(q.drivetrain).trim());
    if (q.cabType) params.set("cabType", String(q.cabType).trim());
    if (q.cabKeyword) params.set("cabKeyword", String(q.cabKeyword).trim());
    if (q.engine) params.set("engine", String(q.engine).trim());
    if (q.cylinders) params.set("cylinders", String(q.cylinders).trim());
    if (q.fuelType) params.set("fuelType", String(q.fuelType).trim());
    if (q.displacementL) params.set("displacementL", String(q.displacementL).trim());
    if (rawOpts.length > 0) params.set("options", rawOpts.join(","));
    if (q.force) params.set("force", "1");
    const qs = params.toString();

    let probeLocalBridge = false;
    let bridgeHeaders = {};
    if (typeof window !== "undefined") {
        const isTouchHttpsDevice =
            window.location?.protocol === "https:" &&
            (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "") ||
                (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ||
                Boolean(window.matchMedia?.("(pointer: coarse)")?.matches));
        let forceBridge = false;
        try {
            forceBridge = localStorage.getItem("linksai_enable_local_bridge") === "1";
            const bKey = (localStorage.getItem("linksai_bridge_key") || "").trim();
            if (bKey) bridgeHeaders = { "X-Bridge-Key": bKey };
        } catch {
            forceBridge = false;
        }
        probeLocalBridge = !isTouchHttpsDevice || forceBridge;
    }

    const hasReqTruck = Boolean(q.cabType || q.cabKeyword || q.fuelType || q.displacementL || q.engine);
    let localPartial = null;
    let bridgeHealthy = false;
    let hasRetailCap = false;
    if (probeLocalBridge) {
        const hCtrl = new AbortController();
        const onAbortH = () => hCtrl.abort();
        signal?.addEventListener?.("abort", onAbortH, { once: true });
        const hTimer = setTimeout(() => hCtrl.abort(), 750);
        try {
            const hResp = await fetch("http://127.0.0.1:8787/health", {
                signal: hCtrl.signal,
                mode: "cors",
                headers: bridgeHeaders,
            });
            if (hResp.ok) {
                const hData = await hResp.json();
                bridgeHealthy = Boolean(hData?.ok);
                hasRetailCap =
                    Array.isArray(hData?.capabilities) && hData.capabilities.includes("autotempest_retail");
            }
        } catch {
            bridgeHealthy = false;
            hasRetailCap = false;
        } finally {
            clearTimeout(hTimer);
            signal?.removeEventListener?.("abort", onAbortH);
        }

        if (hasRetailCap && !signal?.aborted) {
            const rCtrl = new AbortController();
            const onAbortR = () => rCtrl.abort();
            signal?.addEventListener?.("abort", onAbortR, { once: true });
            const rTimer = setTimeout(() => rCtrl.abort(), 30000);
            try {
                const rResp = await fetch(`http://127.0.0.1:8787/api/v1/retail/autotempest?${qs}`, {
                    signal: rCtrl.signal,
                    mode: "cors",
                    headers: bridgeHeaders,
                });
                if (rResp.ok) {
                    const bJson = await rResp.json();
                    if (bJson?.ok) {
                        const wrapped = { ...bJson, via: "local_bridge" };
                        const bridgeAppliedTruck = Boolean(
                            bJson?.vehicle?.cabType ||
                                bJson?.vehicle?.cabKeyword ||
                                bJson?.vehicle?.fuelType ||
                                bJson?.vehicle?.displacementL ||
                                bJson?.vehicle?.engine,
                        );
                        if (Number(wrapped?.estimate?.estimatedRetail) > 0 && (!hasReqTruck || bridgeAppliedTruck)) {
                            return wrapped;
                        }
                        if (!hasReqTruck || bridgeAppliedTruck) {
                            localPartial = wrapped;
                        }
                    }
                }
            } catch {
                // Fall back to LinksAI backend + warehouse calibration
            } finally {
                clearTimeout(rTimer);
                signal?.removeEventListener?.("abort", onAbortR);
            }
        }
    }

    let srv = null;
    let srvErr = null;
    try {
        srv = await fetchApiJsonFn(`/api/v1/autotempest_retail?${qs}`, 42000, { signal });
        if (Number(srv?.estimate?.estimatedRetail) > 0) {
            return srv;
        }
    } catch (err) {
        if (err?.code === "pricing_pin_required" || err?.code === "pricing_pin_not_configured") {
            throw err;
        }
        srvErr = err;
    }

    // Direct local Auction Browser warehouse calibration fallback when 127.0.0.1:8787 is running
    // (covers pre-reload Auction Browser sessions where Chrome is closed and agent hasn't reloaded yet)
    if (bridgeHealthy && !signal?.aborted) {
        const wCtrl = new AbortController();
        const onAbortW = () => wCtrl.abort();
        signal?.addEventListener?.("abort", onAbortW, { once: true });
        const wTimer = setTimeout(() => wCtrl.abort(), 5000);
        try {
            const wBody = {
                vin: cleanVin,
                year: q.year ? String(q.year).trim() : "",
                make: q.make ? String(q.make).trim() : "",
                model: q.model ? String(q.model).trim() : "",
                trim: cleanQueryTrim,
                drivetrain: q.drivetrain ? String(q.drivetrain).trim() : "",
                cabType: q.cabType ? String(q.cabType).trim() : "",
                engine: q.engine ? String(q.engine).trim() : "",
                cylinders: q.cylinders ? String(q.cylinders).trim() : "",
                fuelType: q.fuelType ? String(q.fuelType).trim() : "",
                displacementL: q.displacementL ? String(q.displacementL).trim() : "",
                mileage: q.mileage ? String(q.mileage).trim() : "",
                options: rawOpts,
            };
            const wResp = await fetch("http://127.0.0.1:8787/api/v1/market/estimate", {
                method: "POST",
                signal: wCtrl.signal,
                mode: "cors",
                headers: { "Content-Type": "application/json", ...bridgeHeaders },
                body: JSON.stringify(wBody),
            });
            if (wResp.ok) {
                const wJson = await wResp.json();
                const baseAtUrl =
                    localPartial?.autotempestUrl ||
                    srv?.autotempestUrl ||
                    buildAutotempestCleanDealerUrl({
                        year: q.year,
                        make: q.make,
                        model: q.model,
                        trim: q.trim,
                        mileage: parseMileageInput(q.mileage),
                        drivetrain: q.drivetrain,
                        cabKeyword: q.cabKeyword,
                        cylinders: q.cylinders,
                        fuelType: q.fuelType,
                        displacementL: q.displacementL,
                    });
                const synthEst = synthesizeRetailEstimateFromWarehouse(
                    wJson,
                    { ...q, vin: cleanVin },
                    baseAtUrl,
                );
                if (synthEst) {
                    const effMi =
                        parseMileageInput(q.mileage) ||
                        Number(wJson?.input?.mileage) ||
                        Number(localPartial?.mileage) ||
                        Number(srv?.mileage) ||
                        0;
                    const whH = Number(synthEst.warehouseCalibration?.predictedHammer) || 0;
                    return {
                        ...(srv || {}),
                        ...(localPartial || {}),
                        ok: true,
                        via: "local_bridge",
                        bridgeConnected: true,
                        vin: cleanVin,
                        mileage: effMi,
                        mileageSource: q.mileage ? "input" : localPartial?.mileageSource || srv?.mileageSource || "auction_browser",
                        autotempestUrl: baseAtUrl,
                        estimate: synthEst,
                        message: `Calibrated from ${synthEst.compCount} Auction Browser sold auction comps ($${whH.toLocaleString()} est. wholesale hammer${effMi > 0 ? ` @ ${effMi.toLocaleString()} mi` : ""}). Click 'Open AutoTempest Comps' to cross-check live listings.`,
                    };
                }
            }
        } catch {
            // Fall through to best partial response
        } finally {
            clearTimeout(wTimer);
            signal?.removeEventListener?.("abort", onAbortW);
        }
    }

    if (srv) {
        if (localPartial && !srv.estimate && localPartial.cachedRetail && !srv.cachedRetail) {
            return {
                ...srv,
                bridgeConnected: true,
                cachedRetail: localPartial.cachedRetail,
                mileage: localPartial.mileage || srv.mileage,
                mileageSource:
                    localPartial.mileageSource === "auction_browser"
                        ? localPartial.mileageSource
                        : srv.mileageSource,
                vehicle: { ...(srv.vehicle || {}), ...(localPartial.vehicle || {}) },
                message: localPartial.message || srv.message,
            };
        }
        return srv;
    }
    if (localPartial) return localPartial;
    throw srvErr || new Error("AutoTempest retail pricing unavailable.");
}

/**
 * Render the AutoTempest Retail Pricing modal fragment with inline mileage refinement,
 * clean-title dealer comps, 85% wholesale cap, and 1-click AutoTempest launch.
 */
export function buildAutotempestRetailFragment(data, createSpecList, { onRecheck } = {}) {
    const frag = document.createDocumentFragment();
    const est = data?.estimate && typeof data.estimate === "object" ? data.estimate : null;
    const cached = data?.cachedRetail && typeof data.cachedRetail === "object" ? data.cachedRetail : null;
    const dealerHint = data?.dealerListingHint && typeof data.dealerListingHint === "object" ? data.dealerListingHint : null;
    const veh = data?.vehicle && typeof data.vehicle === "object" ? data.vehicle : {};
    const atUrl = sanitizeAutotempestUrl(
        est?.autotempestUrl || est?.searchUrl || data?.autotempestUrl,
    );

    const estRetail = Number(est?.estimatedRetail) || 0;
    const compCount = Number(est?.compCount) || 0;
    const isInconclusive = Boolean(est?.inconclusive);
    const estSource = String(est?.source || "");
    const cachedRetailVal = Number(cached?.estimatedRetail) || 0;
    const whCal = est?.warehouseCalibration && typeof est.warehouseCalibration === "object" ? est.warehouseCalibration : null;

    const badge = document.createElement("span");
    if (estRetail > 0 && !isInconclusive) {
        badge.className = "hud-badge hud-badge-ok";
        if (estSource === "autotempest") {
            badge.textContent = `AUTOTEMPEST LIVE RETAIL (ADJUSTED) // $${estRetail.toLocaleString()} (${compCount} COMPS)`;
        } else if (estSource === "auction_browser_retail_comps") {
            badge.textContent = `ADJUSTED RETAIL (AUCTION BROWSER COMPS) // $${estRetail.toLocaleString()} (${compCount} COMPS)`;
        } else if (estSource === "auction_warehouse_calibrated") {
            badge.textContent = `MARKET-CALIBRATED RETAIL (AUCTION WAREHOUSE) // $${estRetail.toLocaleString()} (${compCount} SOLD COMPS)`;
        } else {
            badge.textContent = `AUTOTEMPEST RETAIL // $${estRetail.toLocaleString()} (${compCount} COMPS)`;
        }
    } else if (estRetail > 0 && isInconclusive) {
        badge.className = "hud-badge hud-badge-warn";
        badge.textContent = `WIDE SPREAD ESTIMATE // ~$${estRetail.toLocaleString()} (${compCount} COMPS)`;
    } else if (data?.blocked) {
        badge.className = "hud-badge hud-badge-warn";
        badge.textContent = "VERIFICATION GATE // OPEN AUTOTEMPEST IN BROWSER";
    } else if (cachedRetailVal > 0) {
        badge.className = "hud-badge hud-badge-info";
        badge.textContent = `ARCHIVED RETAIL CACHE // $${cachedRetailVal.toLocaleString()}`;
    } else if (data?.timedOut) {
        badge.className = "hud-badge hud-badge-warn";
        badge.textContent = "LIVE SEARCH TIMED OUT // CLICK GET PRICING TO RETRY";
    } else if (data?.bridgeConnected && !data?.controllerRunning) {
        badge.className = "hud-badge hud-badge-warn";
        badge.textContent = "AUCTION BROWSER IDLE // DIRECT SEARCH READY";
    } else if (est && compCount === 0) {
        badge.className = "hud-badge hud-badge-warn";
        badge.textContent = "NO MATCHING COMPS // ADJUST MILEAGE OR OPEN SEARCH";
    } else {
        badge.className = "hud-badge hud-badge-warn";
        badge.textContent = "AUCTION BROWSER OFFLINE // DIRECT SEARCH READY";
    }
    frag.appendChild(badge);

    const controls = document.createElement("div");
    controls.style.display = "flex";
    controls.style.flexWrap = "wrap";
    controls.style.alignItems = "center";
    controls.style.gap = "8px";
    controls.style.margin = "8px 0";

    const miInput = document.createElement("input");
    miInput.type = "text";
    miInput.inputMode = "numeric";
    miInput.className = "hud-input font-mono";
    miInput.style.width = "145px";
    miInput.style.minHeight = "30px";
    miInput.style.padding = "4px 8px";
    miInput.style.fontSize = "12px";
    miInput.placeholder = "Mileage (e.g. 45k)";
    miInput.setAttribute("aria-label", "Target Mileage");
    const curMileage = Number(data?.mileage) || 0;
    if (curMileage > 0) {
        miInput.value = curMileage.toLocaleString();
    }
    controls.appendChild(miInput);

    if (typeof onRecheck === "function") {
        const btnRecheck = document.createElement("button");
        btnRecheck.type = "button";
        btnRecheck.className = "hud-btn hud-btn-secondary hud-btn-xs";
        btnRecheck.textContent = estRetail > 0 ? "Re-Price" : "Get Pricing";
        const triggerRecheck = () => {
            const rawMi = String(miInput.value || "").trim();
            onRecheck({ mileage: rawMi, force: true });
        };
        btnRecheck.addEventListener("click", triggerRecheck);
        miInput.addEventListener("keydown", (ev) => {
            if (ev.key === "Enter") {
                ev.preventDefault();
                triggerRecheck();
            }
        });
        controls.appendChild(btnRecheck);
    }

    const aOpen = document.createElement("a");
    aOpen.href = atUrl;
    aOpen.target = "_blank";
    aOpen.rel = "noopener";
    aOpen.className = "hud-btn hud-btn-primary hud-btn-xs";
    aOpen.dataset.trackId = "modal:autotempest_open";
    aOpen.dataset.trackType = "modal_action";
    aOpen.textContent = "Open AutoTempest Comps ↗";
    controls.appendChild(aOpen);
    frag.appendChild(controls);

    const rows = [];
    const vehTitle = [veh.year, veh.make, veh.model, veh.trim].filter(Boolean).join(" ").trim();
    if (vehTitle) rows.push(["Vehicle", vehTitle]);
    const truckSpecParts = [
        veh.cabKeyword || (veh.cabType ? `${String(veh.cabType).toUpperCase()} Cab` : ""),
        veh.engine || (veh.displacementL ? `${veh.displacementL}L` : ""),
    ].filter(Boolean);
    if (truckSpecParts.length) {
        rows.push(["Truck Cab & Engine", truckSpecParts.join(" • "), true]);
    }
    if (data?.vin || veh.vin) rows.push(["VIN", String(data?.vin || veh.vin)]);

    if (curMileage > 0) {
        const srcMap = {
            input: "entered",
            auction_browser: "Auction Browser",
            cached_dealer_listing: "cached Dealer Listing",
            estimated_12k_per_yr: "assumed ~12k/yr — enter exact mi above",
        };
        const miNote = srcMap[data?.mileageSource] || "";
        rows.push([
            "Target Mileage",
            `${curMileage.toLocaleString()} mi${miNote ? ` (${miNote})` : ""}`,
            data?.mileageSource === "input" || data?.mileageSource === "auction_browser",
        ]);
    }

    if (estRetail > 0) {
        const rawEst = Number(est?.rawEstimatedRetail) || 0;
        const estText =
            rawEst > 0 && rawEst !== estRetail
                ? `$${estRetail.toLocaleString()} (raw $${rawEst.toLocaleString()})`
                : `$${estRetail.toLocaleString()}`;
        rows.push(["Est. Retail Price", estText, true]);

        const cap85 = Number(est?.retail85Cap) || Math.round(estRetail * 0.85);
        if (cap85 > 0) {
            rows.push(["85% Wholesale Cap", `$${cap85.toLocaleString()}`]);
        }
    }

    if (whCal && Number(whCal.predictedHammer) > 0) {
        const whCnt = Number(whCal.warehouseCompCount) || 0;
        const whConf = whCal.confidence ? `, ${whCal.confidence} conf.` : "";
        rows.push([
            "Wholesale Benchmark",
            `$${Number(whCal.predictedHammer).toLocaleString()} est. hammer${whCnt > 0 ? ` (${whCnt} sold comps${whConf})` : ""}`,
        ]);
    }

    if (est && compCount > 0) {
        const minP = Number(est.minCompPrice) || 0;
        const maxP = Number(est.maxCompPrice) || 0;
        const pSpan =
            minP > 0 && maxP > 0 ? ` ($${minP.toLocaleString()} – $${maxP.toLocaleString()})` : "";
        const compRowLabel =
            estSource === "auction_warehouse_calibrated"
                ? "Matched Auction Sold Comps"
                : estSource === "auction_browser_retail_comps"
                  ? "Auction Browser Retail Comps"
                  : "Clean-Title Dealer Comps";
        rows.push([compRowLabel, `${compCount} matched${pSpan}`]);

        const minM = Number(est.minCompMiles) || 0;
        const maxM = Number(est.maxCompMiles) || 0;
        if (minM > 0 || maxM > 0) {
            rows.push(["Comp Mileage Range", `${minM.toLocaleString()} – ${maxM.toLocaleString()} mi`]);
        }
        const slope10k = Number(est.slopePer10k) || 0;
        if (slope10k !== 0) {
            rows.push(["Mileage Adjustment", `-$${Math.abs(slope10k).toLocaleString()} / 10k mi`]);
        }
        const slopeYr = Number(est.slopePerYear) || 0;
        if (slopeYr > 0) {
            rows.push(["Model-Year Adjustment", `±$${Math.abs(slopeYr).toLocaleString()} / yr`]);
        }
        const optAdd = Number(est.optionAddUsd) || 0;
        if (optAdd !== 0) {
            const sign = optAdd > 0 ? "+" : "-";
            rows.push(["Tracked Options Adj.", `${sign}$${Math.abs(optAdd).toLocaleString()}`]);
        }
        const spread = Number(est.residualSpread) || 0;
        if (spread > 0) {
            rows.push(["Price Spread (MAE)", `±$${spread.toLocaleString()}`]);
        }
    }

    if (cachedRetailVal > 0 && (!est || cachedRetailVal !== estRetail)) {
        const cSrc = String(cached?.source || "cached").replace(/_/g, " ");
        rows.push(["Archived Retail Cache", `$${cachedRetailVal.toLocaleString()} (${cSrc})`, estRetail === 0]);
    }

    if (dealerHint?.found && Number(dealerHint.price) > 0) {
        const dlMi = Number(dealerHint.mileage) > 0 ? ` @ ${Number(dealerHint.mileage).toLocaleString()} mi` : "";
        const dlWho = dealerHint.dealer_name ? ` — ${dealerHint.dealer_name}` : "";
        rows.push(["Active Listing (Cached)", `$${Number(dealerHint.price).toLocaleString()}${dlMi}${dlWho}`]);
    }

    const viaLabel =
        estSource === "auction_browser_retail_comps"
            ? "Auction Browser (Stored Clean-Title Retail Comps + Hedonic Adjuster)"
            : estSource === "auction_warehouse_calibrated"
              ? "Auction Browser (70k+ Sold-Comp Warehouse Calibration)"
              : data?.via === "local_bridge"
                ? data?.controllerRunning
                    ? "Auction Browser (Local Live Session)"
                    : "Auction Browser (Local Bridge)"
                : data?.via === "local_agent_bridge"
                  ? data?.controllerRunning
                      ? "Auction Browser (Workstation Agent Relay)"
                      : "Auction Browser (Workstation Archive)"
                  : "LinksAI Clean-Title Search Builder";
    rows.push(["Source", viaLabel]);

    if (rows.length) {
        frag.appendChild(createSpecList(rows));
    }

    const sample = Array.isArray(est?.compsSample) ? est.compsSample.slice(0, 6) : [];
    if (sample.length) {
        const hdr = document.createElement("div");
        hdr.className = "hud-sidebar-label";
        hdr.style.marginTop = "8px";
        hdr.textContent =
            estSource === "auction_warehouse_calibrated"
                ? `Closest Sold Comps Calibrated to Retail (${sample.length})`
                : estSource === "auction_browser_retail_comps"
                  ? `Closest Adjusted Clean-Title Comps (${sample.length})`
                  : `Closest Clean-Title Dealer Comps (${sample.length})`;
        frag.appendChild(hdr);

        const listWrap = document.createElement("div");
        listWrap.style.display = "flex";
        listWrap.style.flexDirection = "column";
        listWrap.style.gap = "4px";
        listWrap.style.marginTop = "4px";

        sample.forEach((c) => {
            const p = Number(c?.price) || 0;
            const adjP = Number(c?.adjustedPrice) || 0;
            const hammerP = Number(c?.hammerPrice) || 0;
            const m = Number(c?.mileage) || 0;
            const title = String(c?.title || [c?.year, veh.make, veh.model].filter(Boolean).join(" ") || "Comp").trim();
            const safeCompUrl = sanitizeExternalHttpUrl(c?.url);
            const rowEl = document.createElement(safeCompUrl ? "a" : "div");
            if (safeCompUrl) {
                rowEl.href = safeCompUrl;
                rowEl.target = "_blank";
                rowEl.rel = "noopener";
                rowEl.style.textDecoration = "none";
            }
            rowEl.className = "hud-safety-card font-mono";
            rowEl.style.padding = "5px 8px";
            rowEl.style.fontSize = "11.5px";
            rowEl.style.display = "flex";
            rowEl.style.justifyContent = "space-between";
            rowEl.style.gap = "8px";

            const leftSpan = document.createElement("span");
            leftSpan.style.color = "var(--text-main)";
            leftSpan.textContent = safeCompUrl ? `${title} ↗` : title;

            const rightSpan = document.createElement("span");
            rightSpan.style.color = "var(--accent-cyan)";
            rightSpan.style.whiteSpace = "nowrap";
            if (hammerP > 0 && adjP > 0) {
                rightSpan.textContent = [
                    `Sold $${hammerP.toLocaleString()} → Retail $${adjP.toLocaleString()}`,
                    m > 0 ? `${m.toLocaleString()} mi` : "",
                ]
                    .filter(Boolean)
                    .join(" • ");
            } else {
                const pricePart =
                    p > 0 && adjP > 0 && Math.abs(adjP - p) >= 150
                        ? `$${p.toLocaleString()} → adj $${adjP.toLocaleString()}`
                        : p > 0
                          ? `$${p.toLocaleString()}`
                          : "";
                rightSpan.textContent = [pricePart, m > 0 ? `${m.toLocaleString()} mi` : ""]
                    .filter(Boolean)
                    .join(" • ");
            }

            rowEl.append(leftSpan, rightSpan);
            listWrap.appendChild(rowEl);
        });
        frag.appendChild(listWrap);
    }

    if (data?.message) {
        const note = document.createElement("div");
        note.className = "hud-cell-sub";
        note.style.marginTop = "6px";
        note.textContent = String(data.message);
        frag.appendChild(note);
    }

    return frag;
}

const AUTOTEMPEST_MAKE_MAP = Object.freeze({
    chevy: "chevrolet",
    mercedes: "mercedesbenz",
    "mercedes-benz": "mercedesbenz",
    "mercedes benz": "mercedesbenz",
    "mercedes-b": "mercedesbenz",
    "mercedes b": "mercedesbenz",
    vw: "volkswagen",
    "land rover": "landrover",
    "alfa romeo": "alfaromeo",
    "aston martin": "astonmartin",
    "rolls-royce": "rollsroyce",
    "rolls royce": "rollsroyce",
});

export const WHOLESALE_TRACKED_OPTIONS = Object.freeze([
    { id: "panoramic_roof", label: "Panoramic Sunroof" },
    { id: "sunroof", label: "Sunroof / Moonroof" },
    { id: "leather", label: "Leather / Suede" },
    { id: "third_row", label: "3rd Row / Quad Seats" },
    { id: "tech_pkg", label: "Tech / 360° Cam / HUD" },
    { id: "driver_assist", label: "Adaptive Cruise / Driver Assist" },
    { id: "navigation", label: "Navigation" },
    { id: "ventilated_seats", label: "Heated / Cooled Seats" },
    { id: "premium_audio", label: "Premium Audio" },
    { id: "sport_package", label: "Sport / Appearance Pkg" },
    { id: "wheels", label: "Upgraded Wheels" },
    { id: "tow_package", label: "Tow Package" },
    { id: "hardtop_softtop", label: "Hard Top / Convertible" },
    { id: "rear_entertainment", label: "Rear Entertainment / DVD" },
    { id: "air_suspension", label: "Air Suspension" },
    { id: "seat_massagers", label: "Massaging Seats" },
]);

const CARMAX_OPT_TO_WHOLESALE_OPT = Object.freeze({
    "panoramic-sunroof": "panoramic_roof",
    "sunroof(s)": "sunroof",
    "leather-seats": "leather",
    "leather-&-suede-seats": "leather",
    "3rd-rear-seat": "third_row",
    "navigation-system": "navigation",
    "premium-sound": "premium_audio",
    "20-inch-plus-wheels": "wheels",
    "hard-top": "hardtop_softtop",
    "soft-top": "hardtop_softtop",
    "dvd-video-system": "rear_entertainment",
    "blu-ray-video-system": "rear_entertainment",
});

/**
 * Parse user mileage text ('45000', '45,000', '45k', '45.5k') into a positive integer (0 if invalid).
 */
export function parseMileageInput(raw) {
    const s = String(raw ?? "").trim();
    if (!s) return 0;
    const kMatch = s.match(/^(\d+(?:\.\d+)?)\s*k$/i);
    if (kMatch) {
        const val = Math.round(parseFloat(kMatch[1]) * 1000);
        return Number.isFinite(val) && val > 0 && val < 900000 ? val : 0;
    }
    const digits = s.replace(/[^0-9.]/g, "");
    if (!digits) return 0;
    const val = Math.round(parseFloat(digits));
    return Number.isFinite(val) && val > 0 && val < 900000 ? val : 0;
}

/**
 * Detect whether NHTSA / OEM decoding unambiguously resolved the vehicle's drivetrain.
 * Ambiguous strings like NHTSA truck '2WD/4WD' or 'Not Applicable' return `decoded: false`
 * so the pop-up asks the user whether the vehicle is AWD/4WD vs 2WD.
 */
export function normalizeDecodedDrivetrain(driveType = "", trim = "", model = "") {
    const checkBlob = (raw) => {
        const txt = String(raw || "").trim();
        if (!txt || /^not\s+applicable$/i.test(txt)) return null;
        const hasAwd =
            /\b(?:AWD|All[\s-]*Wheel|4MATIC|xDrive|quattro|SH-AWD|4MOTION|S-AWC|Symmetrical\s+AWD|e-?AWD|ALL4)\b/i.test(
                txt,
            );
        const has4wd = /\b(?:4WD|4[\s-]*Wheel\s+Drive|4x4|e-?4WD)\b/i.test(txt);
        const hasFwd = /\b(?:FWD|Front[\s-]*Wheel)\b/i.test(txt);
        const hasRwd = /\b(?:RWD|Rear[\s-]*Wheel|sDrive)\b/i.test(txt);
        const has2wd = /\b(?:2WD|4x2|Two[\s-]*Wheel)\b/i.test(txt);
        const anyAwd4wd = hasAwd || has4wd;
        const any2wd = hasFwd || hasRwd || has2wd;
        if (anyAwd4wd && any2wd) {
            return { ambiguous: true };
        }
        if (has4wd) return { decoded: true, code: "4wd", bucket: "awd", label: "4WD" };
        if (hasAwd) return { decoded: true, code: "awd", bucket: "awd", label: "AWD" };
        if (hasFwd) return { decoded: true, code: "fwd", bucket: "2wd", label: "FWD" };
        if (hasRwd) return { decoded: true, code: "rwd", bucket: "2wd", label: "RWD" };
        if (has2wd) return { decoded: true, code: "2wd", bucket: "2wd", label: "2WD" };
        return null;
    };

    const fromDrive = checkBlob(driveType);
    if (fromDrive && !fromDrive.ambiguous) return fromDrive;
    const fromTrimModel = checkBlob(`${trim || ""} ${model || ""}`);
    if (fromTrimModel && !fromTrimModel.ambiguous) return fromTrimModel;
    return { decoded: false, code: "", bucket: "", label: "" };
}

const PICKUP_MODEL_RE =
    /\b(?:f[\s\-]?(?:150|250|350|450)|super\s+duty|ranger|maverick|silverado(?:\s+\d{4}|\s+hd|\s+ev)?|sierra(?:\s+\d{4}|\s+hd|\s+ev)?|colorado|canyon|avalanche|hummer\s+ev\s+pickup|dakota|gladiator|tundra|tacoma|frontier|titan(?:\s+xd)?|ridgeline|santa\s+cruz|cybertruck|r1t)\b/i;

/**
 * Return true when `state` represents a pickup truck / chassis-cab truck where Cab Size
 * and Exact Engine materially drive retail and wholesale valuation.
 */
export function isPickupTruckVehicle(state = {}) {
    const bodyCls = String(state?.bodyClass || "").trim();
    if (/\b(?:pickup|chassis\s+cab)\b/i.test(bodyCls)) return true;
    const cabRaw = String(state?.bodyCabType || "").trim();
    if (cabRaw && !/^(?:not\s+applicable|n\/?a|unknown|none)$/i.test(cabRaw)) return true;
    const mk = String(state?.make || "").trim().toUpperCase();
    const md = String(state?.model || "").trim();
    if (!md) return false;
    if (/promaster|transit|savana|express|sprinter|metris|nv\d/i.test(md)) return false;
    if (PICKUP_MODEL_RE.test(md)) return true;
    if ((mk === "RAM" || mk === "DODGE") && /\b(?:1500|2500|3500)\b/.test(md)) return true;
    return false;
}

export function getTruckCabSearchKeyword(cabCode, make = "", model = "", year = "") {
    const c = String(cabCode || "").trim().toLowerCase();
    if (!c) return "";
    const mk = String(make || "").trim().toUpperCase();
    const md = String(model || "").trim().toLowerCase();
    const yr = parseInt(String(year || "").replace(/[^0-9]/g, ""), 10) || 0;
    const isTacoma = md.includes("tacoma");
    const isTundra = md.includes("tundra");

    if (c === "mega") return "Mega Cab";
    if (c === "regular") return "Regular Cab";
    if (c === "crew") {
        if (isTacoma) return "Double Cab";
        if (isTundra) return "CrewMax";
        if (mk === "FORD" && (md.includes("150") || md.includes("ranger"))) return "SuperCrew";
        return "Crew Cab";
    }
    if (c === "extended") {
        if (isTacoma) return yr >= 2024 ? "XtraCab" : "Access Cab";
        if (isTundra) return "Double Cab";
        if (mk === "FORD") return "SuperCab";
        if (mk === "RAM" || mk === "DODGE") return "Quad Cab";
        if (mk === "NISSAN") return "King Cab";
        if ((mk === "CHEVROLET" || mk === "GMC") && (md.includes("silverado") || md.includes("sierra")) && (yr === 0 || yr >= 2014)) {
            return "Double Cab";
        }
        return "Extended Cab";
    }
    return "";
}

function cabCodeToCarMaxToken(cabCode) {
    if (cabCode === "crew") return "4d-crew-cab";
    if (cabCode === "mega") return "4d-extended-crew-cab";
    if (cabCode === "extended") return "4d-extended-cab";
    if (cabCode === "regular") return "2d-regular-cab";
    return "";
}

export function getTruckCabChoices(make = "", model = "", year = "") {
    const mk = String(make || "").trim().toUpperCase();
    const md = String(model || "").trim().toLowerCase();
    const isTacoma = md.includes("tacoma");
    const isTundra = md.includes("tundra");
    const isRamHd = (mk === "RAM" || mk === "DODGE") && /\b(?:2500|3500)\b/.test(md);
    const crewKw = getTruckCabSearchKeyword("crew", make, model, year) || "Crew Cab";
    const extKw = getTruckCabSearchKeyword("extended", make, model, year) || "Extended Cab";

    const list = [{ code: "", label: "Any Cab" }];
    if (isTacoma) {
        list.push({ code: "crew", label: "Double Cab (4D)" });
        list.push({ code: "extended", label: `${extKw} (Ext)` });
        list.push({ code: "regular", label: "Regular Cab" });
        return list;
    }
    list.push({
        code: "crew",
        label: crewKw === "Crew Cab" ? "Crew Cab" : `${crewKw} (Crew)`,
    });
    if (isRamHd) {
        list.push({ code: "mega", label: "Mega Cab" });
    }
    list.push({
        code: "extended",
        label: isTundra ? "Double Cab (Ext)" : extKw === "Extended Cab" ? "Extended Cab" : `${extKw} (Ext)`,
    });
    list.push({ code: "regular", label: "Regular Cab" });
    return list;
}

/**
 * Resolve decoded or manually chosen pickup truck Cab Size (`crew`, `mega`, `extended`, `regular`).
 */
export function resolveTruckCabInfo(state = {}) {
    const make = state?.make || "";
    const model = state?.model || "";
    const year = state?.year || "";
    const isTacoma = /tacoma/i.test(String(model));
    const manual = String(state?.manualCabType || state?.cabType || "").trim().toLowerCase();
    const finish = (code, decoded) => {
        const kw = getTruckCabSearchKeyword(code, make, model, year);
        return {
            decoded: Boolean(code && decoded),
            code,
            label: kw || (code ? `${code.charAt(0).toUpperCase()}${code.slice(1)} Cab` : ""),
            searchKeyword: kw,
            carmaxToken: cabCodeToCarMaxToken(code),
        };
    };
    if (["crew", "mega", "extended", "regular"].includes(manual)) {
        return finish(manual, false);
    }

    // 1. Check J.D. Power heading + trim + model for explicit OEM cab wording first
    const textBlob = `${state?.jdpDescription || ""} ${state?.rawTrim || ""} ${state?.trim || ""} ${model}`.trim();
    if (/\b(?:mega\s+cab|extended\s+crew)\b/i.test(textBlob)) return finish("mega", true);
    if (/\b(?:super\s*crew|crew\s*max|crew\s+cab)\b/i.test(textBlob)) return finish("crew", true);
    if (isTacoma) {
        if (/\bdouble\s+cab\b/i.test(textBlob)) return finish("crew", true);
        if (/\b(?:access\s+cab|xtra\s*cab)\b/i.test(textBlob)) return finish("extended", true);
    } else if (/\b(?:super\s*cab|quad\s+cab|double\s+cab|king\s+cab|access\s+cab|xtra\s*cab|extended\s+cab)\b/i.test(textBlob)) {
        return finish("extended", true);
    }
    if (/\b(?:regular\s+cab|single\s+cab|standard\s+cab)\b/i.test(textBlob)) return finish("regular", true);

    // 2. Check NHTSA BodyCabType + BodyClass + Doors
    const cabNhtsa = `${state?.bodyCabType || ""} ${state?.bodyClass || ""}`;
    if (/\bmega\b/i.test(cabNhtsa)) return finish("mega", true);
    if (/\bcrew\b/i.test(cabNhtsa)) return finish("crew", true);
    if (/\b(?:regular|single|standard)\b/i.test(cabNhtsa)) return finish("regular", true);
    if (/\b(?:extra|super|quad|double|king|extended)\b/i.test(cabNhtsa)) {
        if (isTacoma) {
            // NHTSA groups Tacoma 4-door Double Cab AND Access Cab under 'Extra/Super/Quad/Double/King/Extended'
            const doors = String(state?.doors || "").trim();
            const vinPos4 = /^[A-HJ-NPR-Z0-9]{17}$/i.test(String(state?.vin || "")) ? String(state.vin)[3].toUpperCase() : "";
            if (doors === "4" || ["L", "M", "C", "D", "B"].includes(vinPos4)) return finish("crew", true);
            if (["U", "T", "S", "X", "J", "K"].includes(vinPos4)) return finish("extended", true);
            return finish("", false);
        }
        return finish("extended", true);
    }

    // 3. Crew-only pickup models
    if (/\b(?:ridgeline|gladiator|maverick|santa\s+cruz|cybertruck|r1t|hummer\s+ev)\b/i.test(String(model))) {
        return finish("crew", true);
    }
    return finish("", false);
}

export function getTruckEnginePresets(make = "", model = "") {
    const mk = String(make || "").trim().toUpperCase();
    const md = String(model || "").trim().toLowerCase();

    if (mk === "FORD" && (md.includes("250") || md.includes("350") || md.includes("450") || md.includes("super duty"))) {
        return [
            { id: "6.7_diesel_8", label: "6.7L Power Stroke Diesel", displacementL: "6.7", cylinders: "8", fuel: "diesel" },
            { id: "7.3_gas_8", label: "7.3L V8 Gas", displacementL: "7.3", cylinders: "8", fuel: "gas" },
            { id: "6.8_gas_8", label: "6.8L V8 Gas", displacementL: "6.8", cylinders: "8", fuel: "gas" },
            { id: "6.2_gas_8", label: "6.2L V8 Gas", displacementL: "6.2", cylinders: "8", fuel: "gas" },
        ];
    }
    if (mk === "FORD" && md.includes("150")) {
        if (md.includes("lightning")) {
            return [{ id: "ev_0", label: "Dual-Motor Electric", displacementL: "", cylinders: "0", fuel: "electric" }];
        }
        return [
            { id: "3.5_gas_6", label: "3.5L V6 EcoBoost", displacementL: "3.5", cylinders: "6", fuel: "gas" },
            { id: "5.0_gas_8", label: "5.0L V8", displacementL: "5.0", cylinders: "8", fuel: "gas" },
            { id: "2.7_gas_6", label: "2.7L V6 EcoBoost", displacementL: "2.7", cylinders: "6", fuel: "gas" },
            { id: "3.5_hybrid_6", label: "3.5L PowerBoost Hybrid", displacementL: "3.5", cylinders: "6", fuel: "hybrid" },
            { id: "3.0_diesel_6", label: "3.0L Power Stroke Diesel", displacementL: "3.0", cylinders: "6", fuel: "diesel" },
        ];
    }
    if (mk === "FORD" && md.includes("ranger")) {
        return [
            { id: "2.3_gas_4", label: "2.3L EcoBoost 4-Cyl", displacementL: "2.3", cylinders: "4", fuel: "gas" },
            { id: "2.7_gas_6", label: "2.7L V6 EcoBoost", displacementL: "2.7", cylinders: "6", fuel: "gas" },
            { id: "3.0_gas_6", label: "3.0L V6 EcoBoost", displacementL: "3.0", cylinders: "6", fuel: "gas" },
        ];
    }
    if ((mk === "CHEVROLET" || mk === "GMC") && (md.includes("2500") || md.includes("3500") || md.includes("hd"))) {
        return [
            { id: "6.6_diesel_8", label: "6.6L Duramax Diesel", displacementL: "6.6", cylinders: "8", fuel: "diesel" },
            { id: "6.6_gas_8", label: "6.6L V8 Gas", displacementL: "6.6", cylinders: "8", fuel: "gas" },
            { id: "6.0_gas_8", label: "6.0L V8 Gas", displacementL: "6.0", cylinders: "8", fuel: "gas" },
        ];
    }
    if ((mk === "CHEVROLET" || mk === "GMC") && (md.includes("silverado") || md.includes("sierra"))) {
        return [
            { id: "5.3_gas_8", label: "5.3L V8", displacementL: "5.3", cylinders: "8", fuel: "gas" },
            { id: "6.2_gas_8", label: "6.2L V8", displacementL: "6.2", cylinders: "8", fuel: "gas" },
            { id: "2.7_gas_4", label: "2.7L Turbo 4-Cyl", displacementL: "2.7", cylinders: "4", fuel: "gas" },
            { id: "3.0_diesel_6", label: "3.0L Duramax Diesel", displacementL: "3.0", cylinders: "6", fuel: "diesel" },
            { id: "4.3_gas_6", label: "4.3L V6", displacementL: "4.3", cylinders: "6", fuel: "gas" },
        ];
    }
    if ((mk === "CHEVROLET" || mk === "GMC") && (md.includes("colorado") || md.includes("canyon"))) {
        return [
            { id: "2.7_gas_4", label: "2.7L Turbo 4-Cyl", displacementL: "2.7", cylinders: "4", fuel: "gas" },
            { id: "3.6_gas_6", label: "3.6L V6", displacementL: "3.6", cylinders: "6", fuel: "gas" },
            { id: "2.8_diesel_4", label: "2.8L Duramax Diesel", displacementL: "2.8", cylinders: "4", fuel: "diesel" },
            { id: "2.5_gas_4", label: "2.5L 4-Cyl", displacementL: "2.5", cylinders: "4", fuel: "gas" },
        ];
    }
    if ((mk === "RAM" || mk === "DODGE") && /\b(?:2500|3500)\b/.test(md)) {
        return [
            { id: "6.7_diesel_6", label: "6.7L Cummins Diesel", displacementL: "6.7", cylinders: "6", fuel: "diesel" },
            { id: "6.4_gas_8", label: "6.4L HEMI V8 Gas", displacementL: "6.4", cylinders: "8", fuel: "gas" },
        ];
    }
    if ((mk === "RAM" || mk === "DODGE") && md.includes("1500")) {
        return [
            { id: "5.7_gas_8", label: "5.7L HEMI V8", displacementL: "5.7", cylinders: "8", fuel: "gas" },
            { id: "3.0_gas_6", label: "3.0L Hurricane I6", displacementL: "3.0", cylinders: "6", fuel: "gas" },
            { id: "3.6_gas_6", label: "3.6L V6", displacementL: "3.6", cylinders: "6", fuel: "gas" },
            { id: "3.0_diesel_6", label: "3.0L EcoDiesel", displacementL: "3.0", cylinders: "6", fuel: "diesel" },
        ];
    }
    if (mk === "TOYOTA" && md.includes("tundra")) {
        return [
            { id: "3.4_gas_6", label: "3.4L Twin-Turbo V6", displacementL: "3.4", cylinders: "6", fuel: "gas" },
            { id: "3.4_hybrid_6", label: "3.4L i-FORCE MAX Hybrid", displacementL: "3.4", cylinders: "6", fuel: "hybrid" },
            { id: "5.7_gas_8", label: "5.7L V8", displacementL: "5.7", cylinders: "8", fuel: "gas" },
            { id: "4.6_gas_8", label: "4.6L V8", displacementL: "4.6", cylinders: "8", fuel: "gas" },
        ];
    }
    if (mk === "TOYOTA" && md.includes("tacoma")) {
        return [
            { id: "2.4_gas_4", label: "2.4L Turbo 4-Cyl", displacementL: "2.4", cylinders: "4", fuel: "gas" },
            { id: "2.4_hybrid_4", label: "2.4L i-FORCE MAX Hybrid", displacementL: "2.4", cylinders: "4", fuel: "hybrid" },
            { id: "3.5_gas_6", label: "3.5L V6", displacementL: "3.5", cylinders: "6", fuel: "gas" },
            { id: "2.7_gas_4", label: "2.7L 4-Cyl", displacementL: "2.7", cylinders: "4", fuel: "gas" },
        ];
    }
    if (mk === "NISSAN" && md.includes("titan")) {
        return [
            { id: "5.6_gas_8", label: "5.6L V8", displacementL: "5.6", cylinders: "8", fuel: "gas" },
            { id: "5.0_diesel_8", label: "5.0L Cummins Diesel", displacementL: "5.0", cylinders: "8", fuel: "diesel" },
        ];
    }
    if (mk === "NISSAN" && md.includes("frontier")) {
        return [
            { id: "3.8_gas_6", label: "3.8L V6", displacementL: "3.8", cylinders: "6", fuel: "gas" },
            { id: "4.0_gas_6", label: "4.0L V6", displacementL: "4.0", cylinders: "6", fuel: "gas" },
            { id: "2.5_gas_4", label: "2.5L 4-Cyl", displacementL: "2.5", cylinders: "4", fuel: "gas" },
        ];
    }
    if (mk === "JEEP" && md.includes("gladiator")) {
        return [
            { id: "3.6_gas_6", label: "3.6L V6", displacementL: "3.6", cylinders: "6", fuel: "gas" },
            { id: "3.0_diesel_6", label: "3.0L EcoDiesel", displacementL: "3.0", cylinders: "6", fuel: "diesel" },
        ];
    }
    return [
        { id: "gas_8", label: "V8 Gas", displacementL: "", cylinders: "8", fuel: "gas" },
        { id: "diesel", label: "Turbo-Diesel", displacementL: "", cylinders: "", fuel: "diesel" },
        { id: "gas_6", label: "V6 Gas", displacementL: "", cylinders: "6", fuel: "gas" },
        { id: "gas_4", label: "4-Cyl Turbo / Gas", displacementL: "", cylinders: "4", fuel: "gas" },
        { id: "hybrid", label: "Hybrid", displacementL: "", cylinders: "", fuel: "hybrid" },
    ];
}

/**
 * Resolve decoded or manually chosen pickup truck Exact Engine (`displacementL`, `cylinders`, `fuel`, `label`).
 * Treats Ram 48V eTorque (`Mild HEV`) as standard `gas` so queries aren't mistakenly locked to `fuel=hybrid`.
 */
export function resolveTruckEngineInfo(state = {}) {
    const presets = getTruckEnginePresets(state?.make, state?.model);
    const manualId = String(state?.manualEngineId || "").trim();
    if (manualId === "any") {
        return { decoded: false, id: "", label: "", displacementL: "", cylinders: "", fuel: "" };
    }
    if (manualId) {
        const hit = presets.find((p) => p.id === manualId);
        if (hit) return { decoded: false, ...hit };
    }

    const rawDisp = String(state?.displacementL || "").trim();
    const dispNum = parseFloat(rawDisp);
    const disp = Number.isFinite(dispNum) && dispNum > 0 ? dispNum.toFixed(1) : "";
    const cyl = String(state?.cylinders || "").replace(/[^0-9]/g, "");
    const fuelBlob = `${state?.fuelType || ""} ${state?.fuelTypeSecondary || ""} ${state?.jdpDescription || ""}`;
    const elec = String(state?.electrificationLevel || "");

    let fuel = "";
    if (/\b(?:diesel|duramax|cummins|power\s*stroke|ecodiesel)\b/i.test(fuelBlob)) {
        fuel = "diesel";
    } else if (/\belectric\b/i.test(String(state?.fuelType || "")) && !/\b(?:gasoline|hybrid)\b/i.test(fuelBlob)) {
        fuel = "electric";
    } else if (
        (/\b(?:powerboost|i[\s\-]*force\s+max|strong\s+hev|full\s+hybrid)\b/i.test(`${fuelBlob} ${elec}`) ||
            (/\b(?:hybrid|hev)\b/i.test(`${fuelBlob} ${elec}`) && !/\bmild\s+hev\b/i.test(elec) && !/\betorque\b/i.test(fuelBlob)))
    ) {
        fuel = "hybrid";
    } else if (/\b(?:gasoline|gas|flex|ffv|e85)\b/i.test(fuelBlob) || disp || cyl) {
        fuel = "gas";
    }

    if (!disp && !cyl && !fuel) {
        return { decoded: false, id: "", label: "", displacementL: "", cylinders: "", fuel: "" };
    }

    // Match against OEM preset when (displacement, fuel, cylinders) align
    const matchedPreset =
        presets.find(
            (p) =>
                (!p.displacementL || p.displacementL === disp) &&
                (!p.fuel || !fuel || p.fuel === fuel) &&
                (!p.cylinders || !cyl || p.cylinders === cyl) &&
                Boolean(p.displacementL ? disp : fuel || cyl),
        ) || null;
    if (matchedPreset) {
        return { decoded: true, ...matchedPreset };
    }

    const cylLbl = cyl === "8" ? "V8" : cyl === "6" ? "6-Cyl" : cyl === "4" ? "4-Cyl" : cyl ? `${cyl}-Cyl` : "";
    const fuelLbl = fuel === "diesel" ? "Diesel" : fuel === "hybrid" ? "Hybrid" : fuel === "electric" ? "Electric" : "Gas";
    const builtLabel = [disp ? `${disp}L` : "", cylLbl, fuelLbl].filter(Boolean).join(" ").trim();
    const synthId = `${disp || "x"}_${fuel || "x"}_${cyl || "x"}`;
    return {
        decoded: true,
        id: synthId,
        label: builtLabel,
        displacementL: disp,
        cylinders: cyl,
        fuel,
    };
}

/**
 * Normalize (make, model, trim) and build a CarMax-comparable clean-title dealer AutoTempest search URL
 * synchronously on the client so direct browser redirects open cleanly inside user click gestures.
 */
export function buildAutotempestCleanDealerUrl({
    year = "",
    make = "",
    model = "",
    trim = "",
    mileage = 0,
    drivetrain = "",
    cabKeyword = "",
    cylinders = "",
    fuelType = "",
    displacementL = "",
    keywords = "",
    radiusMiles = 35000,
    zip = "21162",
} = {}) {
    const rawMk = String(make || "").trim().toLowerCase();
    const mkSlug = AUTOTEMPEST_MAKE_MAP[rawMk] || rawMk.replace(/[^a-z0-9]/g, "");

    const rawMd = String(model || "").trim();
    const cleanTr = normalizeTrimForSearch(trim, { make, model: rawMd });

    const mdWords = rawMd
        .split(/\s+/)
        .filter(
            (w) =>
                w &&
                ![
                    "FWD", "AWD", "RWD", "4WD", "2WD", "4X4", "4X2",
                    "4C", "6C", "8C", "V6", "V8", "4D", "2D", "SUV", "SEDAN",
                    "CR", "CC", "MG", "QD", "EX", "RG", "KC",
                ].includes(w.toUpperCase()),
        )
        .filter((w) => !(/tacoma|tundra/i.test(rawMd) && w.toUpperCase() === "DB"));
    const mdBase = mdWords.join(" ").trim();
    const mdLow = mdBase.toLowerCase();
    let mdSlug = canonicalizeAutotempestTruckSlug(mkSlug, mdLow.replace(/[^a-z0-9]/g, ""));
    let extraTrimPrefix = "";

    if (mkSlug === "bmw") {
        const mBmw = mdLow.match(/^m?([234578])\d{2}[a-z]*\b/);
        if (mBmw) {
            mdSlug = `${mBmw[1]}series`;
            extraTrimPrefix = mdWords[0] || "";
        }
    } else if (mkSlug === "mercedesbenz") {
        const mMb = mdLow.match(/^(gla|glb|glc|gle|gls|cla|cls|slc|slk|eqb|eqe|eqs|[acegs])(?:[\s-]*\d{2,3}[a-z0-9]*)?\b/);
        if (mMb) {
            const cls = mMb[1];
            mdSlug = cls.startsWith("eq") ? cls : `${cls}class`;
            if (/\d{2,3}/.test(mdBase)) extraTrimPrefix = mdBase;
        }
    } else if (mkSlug === "lexus") {
        const mLx = mdLow.match(/^(rx|nx|es|is|gs|ls|gx|lx|tx|ux|rc|lc)[\s-]*(\d{3}[a-z]*)\b/);
        if (mLx) {
            mdSlug = mLx[1];
            const numTok = mLx[2].toUpperCase();
            if (!cleanTr.toLowerCase().includes(numTok.toLowerCase())) {
                extraTrimPrefix = numTok;
            }
        }
    }

    const trimKw =
        extraTrimPrefix && !cleanTr.toLowerCase().includes(extraTrimPrefix.toLowerCase())
            ? `${extraTrimPrefix} ${cleanTr}`.trim()
            : cleanTr;

    if (!mkSlug && !mdSlug) return "https://www.autotempest.com/";

    const params = new URLSearchParams();
    if (mkSlug) params.set("make", mkSlug);
    if (mdSlug) params.set("model", mdSlug);
    params.set("zip", String(zip || "21162"));
    params.set("localization", "country");

    const cleanYear = String(year || "").replace(/[^0-9]/g, "");
    if (/^\d{4}$/.test(cleanYear)) {
        params.set("minyear", cleanYear);
        params.set("maxyear", cleanYear);
    }

    const miNum = typeof mileage === "number" ? Math.round(mileage) : parseMileageInput(mileage);
    if (miNum > 0) {
        const rad = Math.max(5000, Number(radiusMiles) || 35000);
        const floorM = miNum >= 2500 ? 1000 : 0;
        const loM = Math.max(floorM, miNum - rad);
        const hiM = miNum + rad;
        params.set("minmiles", String(loM));
        params.set("maxmiles", String(hiM));
    }

    params.set("title", "clean");
    params.set("saleby", "dealer");
    params.set("saletype", "classified");

    const drvLow = String(drivetrain || "").trim().toLowerCase();
    if (["fwd", "rwd", "awd", "4wd"].includes(drvLow)) {
        params.set("drive", drvLow);
    }
    const cleanCyl = String(cylinders || "").replace(/[^0-9]/g, "");
    if (["2", "3", "4", "5", "6", "8", "10", "12"].includes(cleanCyl)) {
        params.set("cylinders", cleanCyl);
    }
    const fuelLow = String(fuelType || "").trim().toLowerCase();
    if (fuelLow.includes("diesel")) {
        params.set("fuel", "diesel");
    } else if (fuelLow.includes("electric") && !fuelLow.includes("hybrid")) {
        params.set("fuel", "electric");
    } else if (fuelLow.includes("hybrid") && !fuelLow.includes("mild")) {
        params.set("fuel", "hybrid");
    }
    if (trimKw) {
        params.set("trim_kw", trimKw);
    }
    const dispMatch = String(displacementL || "").match(/\b([2-7]\.\d)\b/);
    const kwCombined =
        String(keywords || "").trim() ||
        [String(cabKeyword || "").trim(), dispMatch ? `${dispMatch[1]}L` : ""].filter(Boolean).join(" ").trim();
    if (kwCombined) {
        params.set("keywords", kwCombined);
    }
    return `https://www.autotempest.com/results?${params.toString()}`;
}

function createHudFieldLabel(text, required = false) {
    const lbl = document.createElement("div");
    lbl.className = "hud-sidebar-label";
    lbl.style.marginBottom = "4px";
    lbl.textContent = required ? `${text} *` : text;
    return lbl;
}

function createTogglePillButton(label, active = false) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `hud-btn hud-btn-xs ${active ? "hud-btn-primary" : "hud-btn-secondary"}`;
    btn.style.fontSize = "11px";
    btn.style.padding = "3px 8px";
    btn.textContent = label;
    btn.setAttribute("aria-pressed", active ? "true" : "false");
    return btn;
}

function setTogglePillActive(btn, active) {
    btn.className = `hud-btn hud-btn-xs ${active ? "hud-btn-primary" : "hud-btn-secondary"}`;
    btn.setAttribute("aria-pressed", active ? "true" : "false");
}

function createTruckCabAndEngineSelector(state, formBox) {
    if (!isPickupTruckVehicle(state)) {
        return {
            getSelection: () => ({
                cabType: "",
                cabKeyword: "",
                engineId: "",
                engine: "",
                cylinders: String(state?.cylinders || "").replace(/[^0-9]/g, ""),
                fuelType: "",
                displacementL: "",
            }),
        };
    }

    const cabInfo = resolveTruckCabInfo(state);
    const engInfo = resolveTruckEngineInfo(state);
    const cabChoices = getTruckCabChoices(state?.make, state?.model, state?.year);
    const basePresets = getTruckEnginePresets(state?.make, state?.model);
    const engineChoices = [{ id: "", label: "Any Engine", displacementL: "", cylinders: "", fuel: "" }];
    if (engInfo.id && !basePresets.some((p) => p.id === engInfo.id)) {
        engineChoices.push({
            id: engInfo.id,
            label: `${engInfo.label} (VIN)`,
            displacementL: engInfo.displacementL,
            cylinders: engInfo.cylinders,
            fuel: engInfo.fuel,
        });
    }
    basePresets.forEach((p) => engineChoices.push(p));

    let selectedCab = cabInfo.code || "";
    let selectedEngId = engInfo.id || "";

    // Cab Size Pill Row
    const cabGroup = document.createElement("div");
    cabGroup.appendChild(
        createHudFieldLabel(
            cabInfo.decoded ? `Truck Cab Size (VIN Decoded: ${cabInfo.label})` : "Truck Cab Size",
        ),
    );
    const cabRow = document.createElement("div");
    cabRow.style.display = "flex";
    cabRow.style.flexWrap = "wrap";
    cabRow.style.gap = "6px";
    const cabBtns = new Map();
    cabChoices.forEach((ch) => {
        const btn = createTogglePillButton(ch.label, selectedCab === ch.code);
        btn.addEventListener("click", () => {
            selectedCab = ch.code;
            cabBtns.forEach((b, k) => setTogglePillActive(b, k === selectedCab));
        });
        cabBtns.set(ch.code, btn);
        cabRow.appendChild(btn);
    });
    cabGroup.appendChild(cabRow);
    formBox.appendChild(cabGroup);

    // Exact Engine Pill Row
    const engGroup = document.createElement("div");
    engGroup.appendChild(
        createHudFieldLabel(
            engInfo.decoded ? `Truck Exact Engine (VIN Decoded: ${engInfo.label})` : "Truck Exact Engine",
        ),
    );
    const engRow = document.createElement("div");
    engRow.style.display = "flex";
    engRow.style.flexWrap = "wrap";
    engRow.style.gap = "6px";
    const engBtns = new Map();
    engineChoices.forEach((ch) => {
        const btn = createTogglePillButton(ch.label, selectedEngId === ch.id);
        btn.addEventListener("click", () => {
            selectedEngId = ch.id;
            engBtns.forEach((b, k) => setTogglePillActive(b, k === selectedEngId));
        });
        engBtns.set(ch.id, btn);
        engRow.appendChild(btn);
    });
    engGroup.appendChild(engRow);
    formBox.appendChild(engGroup);

    return {
        getSelection: () => {
            const chosenEng = engineChoices.find((e) => e.id === selectedEngId) || engineChoices[0];
            const cabKw = getTruckCabSearchKeyword(selectedCab, state?.make, state?.model, state?.year);
            return {
                cabType: selectedCab,
                cabKeyword: cabKw,
                engineId: selectedEngId || "any",
                engine: chosenEng.id ? chosenEng.label.replace(/\s*\(VIN\)$/, "") : "",
                cylinders: chosenEng.id ? chosenEng.cylinders : "",
                fuelType: chosenEng.id ? chosenEng.fuel : "",
                displacementL: chosenEng.id ? chosenEng.displacementL : "",
            };
        },
    };
}

/**
 * Pre-redirect / pre-estimate pop-up form for AutoTempest Retail Pricing.
 * Prompts for required Mileage (plus Truck Cab Size & Exact Engine on pickups, and
 * Drivetrain/Trim only if not already decoded from VIN).
 */
export function buildAutotempestRetailPromptFragment(
    state,
    createSpecList,
    { onOpenRedirect, onFetchEstimate } = {},
) {
    const frag = document.createDocumentFragment();
    const s = state && typeof state === "object" ? state : {};
    const drvInfo = normalizeDecodedDrivetrain(s.driveType, s.trim, s.model);

    const summaryRows = [];
    const shownTrim = s.displayTrim || s.trim;
    const vehTitle = [s.year, s.make, s.model, shownTrim].filter(Boolean).join(" ").trim();
    if (vehTitle) summaryRows.push(["Decoded Vehicle", vehTitle, true]);
    if (s.vin && /^[A-HJ-NPR-Z0-9]{17}$/.test(s.vin)) summaryRows.push(["VIN", s.vin]);
    if (drvInfo.decoded) summaryRows.push(["Decoded Drivetrain", drvInfo.label]);
    if (summaryRows.length) {
        frag.appendChild(createSpecList(summaryRows));
    }

    const formBox = document.createElement("div");
    formBox.style.display = "flex";
    formBox.style.flexDirection = "column";
    formBox.style.gap = "10px";
    formBox.style.marginTop = "8px";

    // 1. Required Mileage Input + quick presets
    const miGroup = document.createElement("div");
    miGroup.appendChild(createHudFieldLabel("Vehicle Mileage (mi)", true));
    const miRow = document.createElement("div");
    miRow.style.display = "flex";
    miRow.style.flexWrap = "wrap";
    miRow.style.gap = "6px";
    miRow.style.alignItems = "center";

    const miInput = document.createElement("input");
    miInput.type = "text";
    miInput.inputMode = "numeric";
    miInput.className = "hud-input font-mono";
    miInput.style.width = "165px";
    miInput.placeholder = "e.g. 42,500 or 42.5k";
    miInput.setAttribute("aria-label", "Vehicle Mileage");
    const initMi = parseMileageInput(s.mileage);
    if (initMi > 0) miInput.value = initMi.toLocaleString();
    miRow.appendChild(miInput);

    ["20k", "40k", "60k", "80k", "100k"].forEach((preset) => {
        const chip = createTogglePillButton(preset, false);
        chip.addEventListener("click", () => {
            const pVal = parseMileageInput(preset);
            if (pVal > 0) miInput.value = pVal.toLocaleString();
            errMsg.style.display = "none";
        });
        miRow.appendChild(chip);
    });
    miGroup.appendChild(miRow);
    formBox.appendChild(miGroup);

    // 2. Trim input ONLY when Trim was not already decoded/verified
    let trimInput = null;
    if (!String(s.trim || "").trim()) {
        const trGroup = document.createElement("div");
        trGroup.appendChild(createHudFieldLabel("Trim (Not Verified from VIN — Optional)"));
        trimInput = document.createElement("input");
        trimInput.type = "text";
        trimInput.className = "hud-input";
        trimInput.style.maxWidth = "260px";
        trimInput.placeholder = s.rawTrim ? `e.g. ${String(s.rawTrim).slice(0, 36)}` : "e.g. SV, Limited, R/T";
        trGroup.appendChild(trimInput);
        formBox.appendChild(trGroup);
    }

    // 3. Drivetrain selector ONLY when Drivetrain was not decoded from VIN
    let selectedDrv = drvInfo.decoded ? drvInfo.code : String(s.manualDrivetrain || "").toLowerCase();
    if (!drvInfo.decoded) {
        const drvGroup = document.createElement("div");
        drvGroup.appendChild(createHudFieldLabel("Drivetrain (Not Decoded from VIN)"));
        const drvRow = document.createElement("div");
        drvRow.style.display = "flex";
        drvRow.style.flexWrap = "wrap";
        drvRow.style.gap = "6px";
        const drvChoices = [
            { code: "", label: "Any / Unknown" },
            { code: "awd", label: "AWD" },
            { code: "4wd", label: "4WD / 4x4" },
            { code: "fwd", label: "FWD" },
            { code: "rwd", label: "RWD" },
        ];
        const drvBtns = new Map();
        drvChoices.forEach((ch) => {
            const btn = createTogglePillButton(ch.label, selectedDrv === ch.code);
            btn.addEventListener("click", () => {
                selectedDrv = ch.code;
                drvBtns.forEach((b, k) => setTogglePillActive(b, k === selectedDrv));
            });
            drvBtns.set(ch.code, btn);
            drvRow.appendChild(btn);
        });
        drvGroup.appendChild(drvRow);
        formBox.appendChild(drvGroup);
    }

    // 4. Truck Cab Size & Exact Engine selectors (shown automatically on pickup trucks)
    const truckCtrl = createTruckCabAndEngineSelector(s, formBox);

    const errMsg = document.createElement("div");
    errMsg.className = "font-mono";
    errMsg.style.color = "#ff6b81";
    errMsg.style.fontSize = "11.5px";
    errMsg.style.display = "none";
    formBox.appendChild(errMsg);

    const collectValues = () => {
        const miles = parseMileageInput(miInput.value);
        if (miles <= 0) {
            errMsg.textContent = "Please enter the vehicle's mileage (e.g. 42,500 or 42.5k).";
            errMsg.style.display = "block";
            miInput.focus();
            return null;
        }
        errMsg.style.display = "none";
        const effTrim = String((trimInput ? trimInput.value : s.trim) || "").trim();
        const truckVals = truckCtrl.getSelection();
        return {
            mileage: miles,
            trim: effTrim,
            drivetrain: selectedDrv,
            ...truckVals,
        };
    };

    const actions = document.createElement("div");
    actions.style.display = "flex";
    actions.style.flexWrap = "wrap";
    actions.style.gap = "8px";
    actions.style.marginTop = "4px";

    const btnRedirect = document.createElement("button");
    btnRedirect.type = "button";
    btnRedirect.className = "hud-btn hud-btn-primary";
    btnRedirect.textContent = "Open AutoTempest Comps ↗";
    btnRedirect.addEventListener("click", () => {
        const vals = collectValues();
        if (!vals) return;
        onOpenRedirect?.(vals);
    });
    actions.appendChild(btnRedirect);

    if (typeof onFetchEstimate === "function") {
        const btnEst = document.createElement("button");
        btnEst.type = "button";
        btnEst.className = "hud-btn hud-btn-secondary";
        btnEst.textContent = "Estimate via Auction Browser";
        btnEst.addEventListener("click", () => {
            const vals = collectValues();
            if (!vals) return;
            onFetchEstimate(vals);
        });
        actions.appendChild(btnEst);
    }

    miInput.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
            ev.preventDefault();
            const vals = collectValues();
            if (!vals) return;
            if (typeof onOpenRedirect === "function") onOpenRedirect(vals);
        }
    });

    formBox.appendChild(actions);

    const hint = document.createElement("div");
    hint.className = "hud-cell-sub";
    hint.textContent =
        "Filters AutoTempest to nationwide clean-title dealer listings within ±35,000 miles, or estimates snapped retail price & 85% wholesale cap via your Auction Browser server.";
    formBox.appendChild(hint);

    frag.appendChild(formBox);
    setTimeout(() => miInput.focus(), 40);
    return frag;
}

/**
 * Query Auction Browser's Wholesale Market Value estimator:
 *   1) On desktop workstations, probes `127.0.0.1:8787/health` (750ms) and posts directly to
 *      `127.0.0.1:8787/api/v1/market/estimate`.
 *   2) Otherwise posts to LinksAI backend `/api/v1/wholesale_estimate`, which relays via
 *      `local_ai_agent.py` to `127.0.0.1:8787` or evaluates directly against `auction_warehouse.db`.
 */
export async function fetchWholesaleMarketEstimate(query, fetchApiJsonFn, { signal } = {}) {
    const q = query && typeof query === "object" ? query : {};
    const cleanVin = String(q.vin || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    const cleanWhTrim = q.trim
        ? normalizeTrimForSearch(q.trim, { make: q.make, model: q.model })
        : "";
    const payload = {
        vin: /^[A-HJ-NPR-Z0-9]{17}$/.test(cleanVin) ? cleanVin : "",
        year: String(q.year || "").trim(),
        make: String(q.make || "").trim(),
        model: String(q.model || "").trim(),
        trim: cleanWhTrim,
        drivetrain: String(q.drivetrain || "").trim(),
        cabType: String(q.cabType || "").trim(),
        cabKeyword: String(q.cabKeyword || "").trim(),
        engine: String(q.engine || "").trim(),
        cylinders: String(q.cylinders || "").trim(),
        fuelType: String(q.fuelType || "").trim(),
        displacementL: String(q.displacementL || "").trim(),
        mileage: String(q.mileage || "").trim(),
        crScore:
            q.crScore !== null && q.crScore !== undefined && String(q.crScore).trim() !== ""
                ? Number(q.crScore)
                : null,
        acGroup: String(q.acGroup || "Clean").trim() || "Clean",
        adjMmr:
            q.adjMmr !== null && q.adjMmr !== undefined && Number(q.adjMmr) > 0
                ? Number(q.adjMmr)
                : null,
        cmbg:
            q.cmbg !== null && q.cmbg !== undefined && Number(q.cmbg) > 0
                ? Number(q.cmbg)
                : null,
        options: Array.isArray(q.options) ? q.options : [],
        customOptionUsd: Number(q.customOptionUsd) || 0,
        scope: String(q.scope || "auto").trim() || "auto",
    };

    let probeLocalBridge = false;
    let bridgeHeaders = { "Content-Type": "application/json" };
    if (typeof window !== "undefined") {
        const isTouchHttpsDevice =
            window.location?.protocol === "https:" &&
            (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "") ||
                (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ||
                Boolean(window.matchMedia?.("(pointer: coarse)")?.matches));
        let forceBridge = false;
        try {
            forceBridge = localStorage.getItem("linksai_enable_local_bridge") === "1";
            const bKey = (localStorage.getItem("linksai_bridge_key") || "").trim();
            if (bKey) bridgeHeaders["X-Bridge-Key"] = bKey;
        } catch {
            forceBridge = false;
        }
        probeLocalBridge = !isTouchHttpsDevice || forceBridge;
    }

    if (probeLocalBridge) {
        const hCtrl = new AbortController();
        const onAbortH = () => hCtrl.abort();
        signal?.addEventListener?.("abort", onAbortH, { once: true });
        const hTimer = setTimeout(() => hCtrl.abort(), 750);
        let bridgeAlive = false;
        try {
            const hHeaders = bridgeHeaders["X-Bridge-Key"] ? { "X-Bridge-Key": bridgeHeaders["X-Bridge-Key"] } : {};
            const hResp = await fetch("http://127.0.0.1:8787/health", {
                signal: hCtrl.signal,
                mode: "cors",
                headers: hHeaders,
            });
            bridgeAlive = hResp.ok;
        } catch {
            bridgeAlive = false;
        } finally {
            clearTimeout(hTimer);
            signal?.removeEventListener?.("abort", onAbortH);
        }

        if (bridgeAlive && !signal?.aborted) {
            const eCtrl = new AbortController();
            const onAbortE = () => eCtrl.abort();
            signal?.addEventListener?.("abort", onAbortE, { once: true });
            const eTimer = setTimeout(() => eCtrl.abort(), 18000);
            try {
                const eResp = await fetch("http://127.0.0.1:8787/api/v1/market/estimate", {
                    method: "POST",
                    signal: eCtrl.signal,
                    mode: "cors",
                    headers: bridgeHeaders,
                    body: JSON.stringify(payload),
                });
                if (eResp.ok) {
                    const eJson = await eResp.json();
                    const hasReqTruckWh = Boolean(
                        payload.cabType || payload.fuelType || payload.displacementL || payload.engine,
                    );
                    if (eJson?.ok && (!hasReqTruckWh || eJson?.estimate?.truckSpecsApplied)) {
                        return { ...eJson, bridgeConnected: true, via: "local_bridge" };
                    }
                }
            } catch {
                // Fall back to LinksAI backend relay
            } finally {
                clearTimeout(eTimer);
                signal?.removeEventListener?.("abort", onAbortE);
            }
        }
    }

    return await fetchApiJsonFn("/api/v1/wholesale_estimate", 28000, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal,
    });
}

/**
 * Pre-lookup pop-up form for Auction Browser Wholesale Market Value.
 * Asks ONLY for un-decoded vehicle specs (Mileage, Drivetrain if not decoded, Trim if not verified,
 * CR Grade, AutoCheck Accidents) plus value-adding options tracked in Auction Browser.
 */
export function buildWholesaleValuePromptFragment(
    state,
    createSpecList,
    { selectedCarMaxOpts = [], onSubmit } = {},
) {
    const frag = document.createDocumentFragment();
    const s = state && typeof state === "object" ? state : {};
    const drvInfo = normalizeDecodedDrivetrain(s.driveType, s.trim, s.model);

    const summaryRows = [];
    const shownTrim = s.displayTrim || s.trim;
    const vehTitle = [s.year, s.make, s.model, shownTrim].filter(Boolean).join(" ").trim();
    if (vehTitle) summaryRows.push(["Decoded Vehicle", vehTitle, true]);
    if (s.vin && /^[A-HJ-NPR-Z0-9]{17}$/.test(s.vin)) summaryRows.push(["VIN", s.vin]);
    const decodedBadges = [
        drvInfo.decoded ? `Drivetrain: ${drvInfo.label}` : "",
        s.cylinders ? `${s.cylinders} cyl` : "",
        s.fuelType ? s.fuelType : "",
    ].filter(Boolean);
    if (decodedBadges.length) {
        summaryRows.push(["VIN Specs", decodedBadges.join(" • ")]);
    }
    if (summaryRows.length) {
        frag.appendChild(createSpecList(summaryRows));
    }

    const formBox = document.createElement("div");
    formBox.style.display = "flex";
    formBox.style.flexDirection = "column";
    formBox.style.gap = "9px";
    formBox.style.marginTop = "8px";

    // 1. Mileage (Required) + CR Score row
    const topGrid = document.createElement("div");
    topGrid.style.display = "flex";
    topGrid.style.flexWrap = "wrap";
    topGrid.style.gap = "10px";

    const miCol = document.createElement("div");
    miCol.style.flex = "1 1 165px";
    miCol.appendChild(createHudFieldLabel("Mileage (mi)", true));
    const miInput = document.createElement("input");
    miInput.type = "text";
    miInput.inputMode = "numeric";
    miInput.className = "hud-input font-mono";
    miInput.style.width = "100%";
    miInput.placeholder = "e.g. 42,500 or 42.5k";
    miInput.setAttribute("aria-label", "Vehicle Mileage");
    const initMi = parseMileageInput(s.mileage);
    if (initMi > 0) miInput.value = initMi.toLocaleString();
    miCol.appendChild(miInput);
    topGrid.appendChild(miCol);

    const crCol = document.createElement("div");
    crCol.style.flex = "1 1 180px";
    crCol.appendChild(createHudFieldLabel("CR Grade (1.0–5.0)"));
    const crWrap = document.createElement("div");
    crWrap.style.display = "flex";
    crWrap.style.flexWrap = "wrap";
    crWrap.style.gap = "5px";
    crWrap.style.alignItems = "center";

    const crInput = document.createElement("input");
    crInput.type = "text";
    crInput.inputMode = "decimal";
    crInput.className = "hud-input font-mono";
    crInput.style.width = "72px";
    crInput.placeholder = "4.0";
    crInput.setAttribute("aria-label", "Condition Report Grade");
    if (s.crScore) crInput.value = String(s.crScore);
    crWrap.appendChild(crInput);

    ["4.5", "4.0", "3.5", "3.0", "2.5"].forEach((grade) => {
        const gBtn = createTogglePillButton(grade, String(s.crScore || "") === grade);
        gBtn.addEventListener("click", () => {
            crInput.value = grade;
        });
        crWrap.appendChild(gBtn);
    });
    crCol.appendChild(crWrap);
    topGrid.appendChild(crCol);
    formBox.appendChild(topGrid);

    // 2. Ask Drivetrain ONLY if not decoded from VIN
    let selectedDrv = drvInfo.decoded ? drvInfo.code : String(s.manualDrivetrain || "").toLowerCase();
    if (!drvInfo.decoded && !selectedDrv) {
        if (selectedCarMaxOpts.includes("4wdawd")) selectedDrv = "awd";
        else if (selectedCarMaxOpts.includes("2wd")) selectedDrv = "2wd";
    }
    if (!drvInfo.decoded) {
        const drvGroup = document.createElement("div");
        drvGroup.appendChild(createHudFieldLabel("Drivetrain (Not Decoded from VIN — Value Impact)"));
        const drvRow = document.createElement("div");
        drvRow.style.display = "flex";
        drvRow.style.flexWrap = "wrap";
        drvRow.style.gap = "6px";
        const drvChoices = [
            { code: "", label: "Unknown / Base" },
            { code: "awd", label: "AWD / 4WD" },
            { code: "2wd", label: "2WD (FWD / RWD)" },
        ];
        const drvBtns = new Map();
        drvChoices.forEach((ch) => {
            const btn = createTogglePillButton(ch.label, selectedDrv === ch.code);
            btn.addEventListener("click", () => {
                selectedDrv = ch.code;
                drvBtns.forEach((b, k) => setTogglePillActive(b, k === selectedDrv));
            });
            drvBtns.set(ch.code, btn);
            drvRow.appendChild(btn);
        });
        drvGroup.appendChild(drvRow);
        formBox.appendChild(drvGroup);
    }

    // 3. Ask Trim ONLY if not already verified/entered
    let trimInput = null;
    if (!String(s.trim || "").trim()) {
        const trGroup = document.createElement("div");
        trGroup.appendChild(createHudFieldLabel("Trim (Not Verified from VIN — Optional)"));
        trimInput = document.createElement("input");
        trimInput.type = "text";
        trimInput.className = "hud-input";
        trimInput.style.maxWidth = "260px";
        trimInput.placeholder = s.rawTrim ? `e.g. ${String(s.rawTrim).slice(0, 36)}` : "e.g. SV, Limited, R/T";
        trGroup.appendChild(trimInput);
        formBox.appendChild(trGroup);
    }

    // 4. AutoCheck / Accident History
    let selectedAc = String(s.acGroup || "Clean");
    const acGroupEl = document.createElement("div");
    acGroupEl.appendChild(createHudFieldLabel("AutoCheck / Accident History"));
    const acRow = document.createElement("div");
    acRow.style.display = "flex";
    acRow.style.flexWrap = "wrap";
    acRow.style.gap = "6px";
    const acBtns = new Map();
    [
        { id: "Clean", label: "Clean (0 Acc)" },
        { id: "1 Acc", label: "1 Accident" },
        { id: "2+ Acc", label: "2+ Accidents" },
    ].forEach((ch) => {
        const btn = createTogglePillButton(ch.label, selectedAc === ch.id);
        btn.addEventListener("click", () => {
            selectedAc = ch.id;
            acBtns.forEach((b, k) => setTogglePillActive(b, k === selectedAc));
        });
        acBtns.set(ch.id, btn);
        acRow.appendChild(btn);
    });
    acGroupEl.appendChild(acRow);
    formBox.appendChild(acGroupEl);

    // 5. Value-Added Options Tracked in Auction Browser
    const activeOpts = new Set(Array.isArray(s.wholesaleOptions) ? s.wholesaleOptions : []);
    if (!activeOpts.size && Array.isArray(selectedCarMaxOpts)) {
        selectedCarMaxOpts.forEach((cmOpt) => {
            const mapped = CARMAX_OPT_TO_WHOLESALE_OPT[cmOpt];
            if (mapped) activeOpts.add(mapped);
        });
    }
    if (activeOpts.has("panoramic_roof")) activeOpts.delete("sunroof");

    // 5. Value-Added Options tracked in Auction Browser (+ Truck Cab Size & Exact Engine right above options on pickups)
    const truckWhCtrl = createTruckCabAndEngineSelector(s, formBox);

    const optsGroup = document.createElement("div");
    optsGroup.appendChild(createHudFieldLabel("Value-Added Options (Tracked in Auction Browser)"));
    const optsGrid = document.createElement("div");
    optsGrid.style.display = "flex";
    optsGrid.style.flexWrap = "wrap";
    optsGrid.style.gap = "5px";
    const optBtns = new Map();

    WHOLESALE_TRACKED_OPTIONS.forEach((opt) => {
        const btn = createTogglePillButton(opt.label, activeOpts.has(opt.id));
        btn.addEventListener("click", () => {
            if (activeOpts.has(opt.id)) {
                activeOpts.delete(opt.id);
            } else {
                activeOpts.add(opt.id);
                if (opt.id === "panoramic_roof" && activeOpts.has("sunroof")) {
                    activeOpts.delete("sunroof");
                    const sBtn = optBtns.get("sunroof");
                    if (sBtn) setTogglePillActive(sBtn, false);
                } else if (opt.id === "sunroof" && activeOpts.has("panoramic_roof")) {
                    activeOpts.delete("panoramic_roof");
                    const pBtn = optBtns.get("panoramic_roof");
                    if (pBtn) setTogglePillActive(pBtn, false);
                }
            }
            setTogglePillActive(btn, activeOpts.has(opt.id));
        });
        optBtns.set(opt.id, btn);
        optsGrid.appendChild(btn);
    });
    optsGroup.appendChild(optsGrid);
    formBox.appendChild(optsGroup);

    // 6. Optional MMR & Max Bid / CMBG anchors
    const anchorRow = document.createElement("div");
    anchorRow.style.display = "flex";
    anchorRow.style.flexWrap = "wrap";
    anchorRow.style.gap = "10px";

    const mmrCol = document.createElement("div");
    mmrCol.style.flex = "1 1 135px";
    mmrCol.appendChild(createHudFieldLabel("Adj. MMR $ (Optional)"));
    const mmrInput = document.createElement("input");
    mmrInput.type = "text";
    mmrInput.inputMode = "numeric";
    mmrInput.className = "hud-input font-mono";
    mmrInput.style.width = "100%";
    mmrInput.placeholder = "e.g. 21,400";
    if (s.adjMmr) mmrInput.value = String(s.adjMmr);
    mmrCol.appendChild(mmrInput);

    const cmbgCol = document.createElement("div");
    cmbgCol.style.flex = "1 1 135px";
    cmbgCol.appendChild(createHudFieldLabel("Max Bid / CMBG $ (Opt.)"));
    const cmbgInput = document.createElement("input");
    cmbgInput.type = "text";
    cmbgInput.inputMode = "numeric";
    cmbgInput.className = "hud-input font-mono";
    cmbgInput.style.width = "100%";
    cmbgInput.placeholder = "Win % check";
    if (s.cmbg) cmbgInput.value = String(s.cmbg);
    cmbgCol.appendChild(cmbgInput);

    anchorRow.append(mmrCol, cmbgCol);
    formBox.appendChild(anchorRow);

    const errMsg = document.createElement("div");
    errMsg.className = "font-mono";
    errMsg.style.color = "#ff6b81";
    errMsg.style.fontSize = "11.5px";
    errMsg.style.display = "none";
    formBox.appendChild(errMsg);

    const submitForm = () => {
        const miles = parseMileageInput(miInput.value);
        if (miles <= 0) {
            errMsg.textContent = "Please enter the vehicle's mileage (e.g. 42,500 or 42.5k).";
            errMsg.style.display = "block";
            miInput.focus();
            return;
        }
        let crVal = null;
        const rawCr = String(crInput.value || "").trim();
        if (rawCr) {
            const parsedCr = parseFloat(rawCr);
            if (!Number.isFinite(parsedCr) || parsedCr < 0.5 || parsedCr > 5.5) {
                errMsg.textContent = "CR Grade should be between 1.0 and 5.0 (or leave blank).";
                errMsg.style.display = "block";
                crInput.focus();
                return;
            }
            crVal = Number(parsedCr.toFixed(1));
        }
        errMsg.style.display = "none";
        const parseUsd = (txt) => {
            const n = parseMileageInput(txt);
            return n > 0 ? n : null;
        };
        const effTrim = String((trimInput ? trimInput.value : s.trim) || "").trim();
        const truckVals = truckWhCtrl.getSelection();
        onSubmit?.({
            mileage: miles,
            trim: effTrim,
            drivetrain: selectedDrv,
            ...truckVals,
            crScore: crVal,
            acGroup: selectedAc,
            options: [...activeOpts],
            adjMmr: parseUsd(mmrInput.value),
            cmbg: parseUsd(cmbgInput.value),
        });
    };

    const actions = document.createElement("div");
    actions.style.display = "flex";
    actions.style.flexWrap = "wrap";
    actions.style.gap = "8px";
    actions.style.marginTop = "4px";

    const btnCalc = document.createElement("button");
    btnCalc.type = "button";
    btnCalc.className = "hud-btn hud-btn-primary";
    btnCalc.textContent = "Get Market Data";
    btnCalc.addEventListener("click", submitForm);
    actions.appendChild(btnCalc);
    formBox.appendChild(actions);

    [miInput, crInput, mmrInput, cmbgInput].forEach((inp) => {
        inp.addEventListener("keydown", (ev) => {
            if (ev.key === "Enter") {
                ev.preventDefault();
                submitForm();
            }
        });
    });

    frag.appendChild(formBox);

    // Optional silent background pre-fill from local Auction Browser bridge if this exact VIN is in warehouse
    if (
        typeof window !== "undefined" &&
        s.vin &&
        /^[A-HJ-NPR-Z0-9]{17}$/.test(s.vin) &&
        (!initMi || !s.crScore)
    ) {
        const isTouchHttpsDevice =
            window.location?.protocol === "https:" &&
            (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "") ||
                Boolean(window.matchMedia?.("(pointer: coarse)")?.matches));
        if (!isTouchHttpsDevice) {
            const pCtrl = new AbortController();
            const pTimer = setTimeout(() => pCtrl.abort(), 750);
            fetch(`http://127.0.0.1:8787/api/v1/market/vin/${encodeURIComponent(s.vin)}`, {
                signal: pCtrl.signal,
                mode: "cors",
            })
                .then((r) => (r.ok ? r.json() : null))
                .then((j) => {
                    const lead = Array.isArray(j?.appearances) && j.appearances.length ? j.appearances[0] : null;
                    if (!lead) return;
                    if (!miInput.value && Number(lead.mileage) > 0) {
                        miInput.value = Number(lead.mileage).toLocaleString();
                    }
                    const crCand = j?.conditionReport?.crScore ?? lead.cr_score;
                    if (!crInput.value && crCand !== null && crCand !== undefined && Number(crCand) > 0) {
                        crInput.value = Number(crCand).toFixed(1);
                    }
                    if (!mmrInput.value && Number(lead.adj_mmr) > 0) {
                        mmrInput.value = Math.round(Number(lead.adj_mmr)).toLocaleString();
                    }
                    if (!cmbgInput.value && Number(lead.effective_max_bid || lead.cmbg) > 0) {
                        cmbgInput.value = Math.round(Number(lead.effective_max_bid || lead.cmbg)).toLocaleString();
                    }
                })
                .catch(() => {})
                .finally(() => clearTimeout(pTimer));
        }
    }

    setTimeout(() => miInput.focus(), 40);
    return frag;
}

/**
 * Render Auction Browser's Wholesale Market Value result fragment with sold auction comps,
 * IQR range, MMR spread, value-added option breakdown, win probability, and Edit Inputs button.
 */
export function buildWholesaleValueResultFragment(data, createSpecList, { onEditInputs } = {}) {
    const frag = document.createDocumentFragment();
    const est = data?.estimate && typeof data.estimate === "object" ? data.estimate : null;
    const inp = data?.input && typeof data.input === "object" ? data.input : {};
    const hammer = Number(est?.predictedHammer) || 0;
    const compCount = Number(est?.compCount) || 0;
    const conf = String(est?.confidence || "").trim();

    const badge = document.createElement("span");
    if (hammer > 0) {
        badge.className = `hud-badge ${conf === "High" ? "hud-badge-ok" : conf === "Medium" ? "hud-badge-info" : "hud-badge-warn"}`;
        badge.textContent = `EST. MARKET VALUE // $${hammer.toLocaleString()} (${compCount} SOLD COMPS${conf ? ` • ${conf.toUpperCase()}` : ""})`;
    } else if (data?.timedOut) {
        badge.className = "hud-badge hud-badge-warn";
        badge.textContent = "LOOKUP TIMED OUT // RETRY";
    } else if (data?.bridgeConnected === false && !data?.warehouseDirect) {
        badge.className = "hud-badge hud-badge-warn";
        badge.textContent = "AUCTION BROWSER OFFLINE";
    } else {
        badge.className = "hud-badge hud-badge-warn";
        badge.textContent = "NO MATCHING MARKET COMPS";
    }
    frag.appendChild(badge);

    const topBar = document.createElement("div");
    topBar.style.display = "flex";
    topBar.style.flexWrap = "wrap";
    topBar.style.gap = "8px";
    topBar.style.margin = "8px 0";

    if (typeof onEditInputs === "function") {
        const btnEdit = document.createElement("button");
        btnEdit.type = "button";
        btnEdit.className = "hud-btn hud-btn-secondary hud-btn-xs";
        btnEdit.textContent = "← Edit Mileage / Options";
        btnEdit.addEventListener("click", onEditInputs);
        topBar.appendChild(btnEdit);
    }

    if (inp.vin && /^[A-HJ-NPR-Z0-9]{17}$/.test(inp.vin)) {
        const aMmr = document.createElement("a");
        aMmr.href = `https://mmr.manheim.com/?WT.svl=m_uni_hdr_buy&vin=${encodeURIComponent(inp.vin)}`;
        aMmr.target = "_blank";
        aMmr.rel = "noopener";
        aMmr.className = "hud-btn hud-btn-secondary hud-btn-xs";
        aMmr.textContent = "Open Manheim MMR ↗";
        topBar.appendChild(aMmr);
    }
    if (topBar.childNodes.length) {
        frag.appendChild(topBar);
    }

    const rows = [];
    const vehDesc = [inp.year, inp.make, inp.model, inp.trim].filter(Boolean).join(" ").trim();
    if (vehDesc) rows.push(["Vehicle", vehDesc]);
    const whTruckSpec = est?.truckSpecsApplied && typeof est.truckSpecsApplied === "object" ? est.truckSpecsApplied : null;
    const cabEcho =
        inp.cabKeyword ||
        getTruckCabSearchKeyword(inp.cabType || whTruckSpec?.cabType || "", inp.make, inp.model, inp.year);
    const engEcho =
        inp.engine ||
        whTruckSpec?.engine ||
        (whTruckSpec?.displacementL ? `${whTruckSpec.displacementL}L ${whTruckSpec.fuelType || ""}`.trim() : "");
    if (cabEcho || engEcho) {
        rows.push(["Truck Cab & Engine", [cabEcho, engEcho].filter(Boolean).join(" • "), true]);
    }
    const specSummary = [
        Number(inp.mileage) > 0 ? `${Number(inp.mileage).toLocaleString()} mi` : "",
        inp.drivetrain ? String(inp.drivetrain).toUpperCase() : "",
        inp.crScore ? `CR ${Number(inp.crScore).toFixed(1)}` : "",
        inp.acGroup ? `AutoCheck: ${inp.acGroup}` : "",
    ]
        .filter(Boolean)
        .join(" • ");
    if (specSummary) rows.push(["Evaluated Specs", specSummary]);

    if (hammer > 0) {
        rows.push(["Est. Wholesale Value (Hammer)", `$${hammer.toLocaleString()}`, true]);
        if (Number(est?.p25) > 0 && Number(est?.p75) > 0) {
            rows.push([
                "Expected Wholesale Range (P25–P75)",
                `$${Number(est.p25).toLocaleString()} – $${Number(est.p75).toLocaleString()}`,
            ]);
        }
        if (Number(est?.p10) > 0 && Number(est?.p90) > 0) {
            rows.push([
                "Broad Market Band (P10–P90)",
                `$${Number(est.p10).toLocaleString()} – $${Number(est.p90).toLocaleString()}`,
            ]);
        }
        if (est?.predictedVsMmr !== null && est?.predictedVsMmr !== undefined) {
            const sp = Number(est.predictedVsMmr);
            const sign = sp >= 0 ? "+" : "-";
            rows.push(["Est. Spread vs Adj. MMR", `${sign}$${Math.abs(sp).toLocaleString()}`, true]);
        }
        const optAdd = Number(est?.optionAddUsd) || 0;
        const applied = Array.isArray(est?.appliedOptions) ? est.appliedOptions : [];
        if (optAdd !== 0 || applied.length) {
            const detail = applied.map((o) => `${o.label} +$${Number(o.addUsd).toLocaleString()}`).join(", ");
            rows.push([
                "Tracked Options Value Add",
                `+$${optAdd.toLocaleString()}${detail ? ` (${detail})` : ""}`,
                optAdd > 0,
            ]);
        }
        if (est?.winProbAtCmbg !== null && est?.winProbAtCmbg !== undefined) {
            rows.push([
                `Win Probability @ $${Number(inp.cmbg || 0).toLocaleString()}`,
                `${Number(est.winProbAtCmbg).toFixed(1)}%`,
                true,
            ]);
        }

        const slopes = [];
        if (est?.slopePer10kMiles !== null && est?.slopePer10kMiles !== undefined) {
            const sm = Number(est.slopePer10kMiles);
            slopes.push(`${sm >= 0 ? "+" : "-"}$${Math.abs(sm).toLocaleString()} / 10k mi`);
        }
        if (est?.slopePerHalfCr !== null && est?.slopePerHalfCr !== undefined) {
            const sc = Number(est.slopePerHalfCr);
            slopes.push(`${sc >= 0 ? "+" : "-"}$${Math.abs(sc).toLocaleString()} / 0.5 CR`);
        }
        if (est?.accidentImpact !== null && est?.accidentImpact !== undefined) {
            const sa = Number(est.accidentImpact);
            slopes.push(`Acc: ${sa >= 0 ? "+" : "-"}$${Math.abs(sa).toLocaleString()}`);
        }
        if (slopes.length) {
            rows.push(["Market Adjustments", slopes.join(" • ")]);
        }
        if (est?.scopeLabel) {
            rows.push(["Comp Pool Scope", `${est.scopeLabel} (${compCount} sold)`]);
        }
        if (est?.method) {
            rows.push(["Valuation Method", String(est.method)]);
        }
    }

    const srcLabel =
        data?.via === "local_bridge"
            ? "Auction Browser (Local Bridge — Live Warehouse)"
            : data?.via === "local_agent_warehouse"
              ? "Auction Browser (Workstation SQLite Warehouse)"
              : data?.via === "local_agent_bridge"
                ? "Auction Browser (Workstation Agent Relay)"
                : "Auction Browser Offline";
    rows.push(["Source", srcLabel]);

    if (rows.length) {
        frag.appendChild(createSpecList(rows));
    }

    const topComps = Array.isArray(est?.topComps) ? est.topComps.slice(0, 6) : [];
    if (topComps.length) {
        const hdr = document.createElement("div");
        hdr.className = "hud-sidebar-label";
        hdr.style.marginTop = "8px";
        hdr.textContent = `Closest Sold Auction Comps (${topComps.length})`;
        frag.appendChild(hdr);

        const listWrap = document.createElement("div");
        listWrap.style.display = "flex";
        listWrap.style.flexDirection = "column";
        listWrap.style.gap = "4px";
        listWrap.style.marginTop = "4px";

        topComps.forEach((c) => {
            const card = document.createElement("div");
            card.className = "hud-safety-card font-mono";
            card.style.padding = "5px 8px";
            card.style.fontSize = "11.5px";
            card.style.display = "flex";
            card.style.justifyContent = "space-between";
            card.style.gap = "8px";

            const left = document.createElement("span");
            left.style.color = "var(--text-main)";
            const aucMeta = [c.saleDate, c.auctionCode].filter(Boolean).join(" ");
            const vehTxt = String(c.vehicle || c.vin || "Sold Comp").trim();
            const crTxt = c.crScore !== null && c.crScore !== undefined ? `CR ${Number(c.crScore).toFixed(1)}` : "";
            const acTxt = c.acGroup && c.acGroup !== "Clean" && c.acGroup !== "Unknown" ? c.acGroup : "";
            left.textContent = [aucMeta ? `[${aucMeta}]` : "", vehTxt, crTxt, acTxt].filter(Boolean).join(" • ");

            const right = document.createElement("span");
            right.style.color = "var(--accent-cyan)";
            right.style.whiteSpace = "nowrap";
            const hp = Number(c.hammerPrice) || 0;
            const mi = Number(c.mileage) || 0;
            const vMmr =
                c.hammerVsMmr !== null && c.hammerVsMmr !== undefined
                    ? `(${Number(c.hammerVsMmr) >= 0 ? "+" : "-"}$${Math.abs(Math.round(Number(c.hammerVsMmr))).toLocaleString()} MMR)`
                    : "";
            right.textContent = [
                hp > 0 ? `$${Math.round(hp).toLocaleString()}` : "",
                vMmr,
                mi > 0 ? `${mi.toLocaleString()} mi` : "",
            ]
                .filter(Boolean)
                .join(" ");

            card.append(left, right);
            listWrap.appendChild(card);
        });
        frag.appendChild(listWrap);
    }

    const msgText = est?.message || data?.message || "";
    if (msgText) {
        const note = document.createElement("div");
        note.className = "hud-cell-sub";
        note.style.marginTop = "6px";
        note.textContent = String(msgText);
        frag.appendChild(note);
    }

    return frag;
}

/**
 * Render the 1-time-per-session 8-digit Access PIN unlock prompt inside `#serviceModal`.
 */
export function buildPricingPinPromptFragment({
    onVerify,
    initialError = "",
    pinConfigured = true,
} = {}) {
    const frag = document.createDocumentFragment();

    const badge = document.createElement("span");
    badge.className = pinConfigured ? "hud-badge hud-badge-info" : "hud-badge hud-badge-warn";
    badge.textContent = pinConfigured
        ? "SESSION PIN // 1-TIME UNLOCK"
        : "ACCESS PIN NOT SET";
    frag.appendChild(badge);

    const formBox = document.createElement("div");
    formBox.style.display = "flex";
    formBox.style.flexDirection = "column";
    formBox.style.gap = "10px";
    formBox.style.marginTop = "8px";

    const desc = document.createElement("div");
    desc.className = "hud-cell-sub";
    desc.textContent = pinConfigured
        ? "Enter your Access PIN once to unlock for this browser session."
        : "No Access PIN is configured yet. Send 'ai2 pin <8-digit PIN>' in Telegram to set it, then enter it below.";
    formBox.appendChild(desc);

    const row = document.createElement("div");
    row.style.display = "flex";
    row.style.flexWrap = "wrap";
    row.style.alignItems = "center";
    row.style.gap = "8px";

    const pinInput = document.createElement("input");
    pinInput.type = "password";
    pinInput.inputMode = "numeric";
    pinInput.pattern = "[0-9]{8}";
    pinInput.autocomplete = "off";
    pinInput.maxLength = 8;
    pinInput.className = "hud-input font-mono";
    pinInput.style.flex = "1 1 180px";
    pinInput.style.maxWidth = "260px";
    pinInput.placeholder = "Enter Access PIN...";
    pinInput.setAttribute("aria-label", "Session Access PIN");

    const btnUnlock = document.createElement("button");
    btnUnlock.type = "button";
    btnUnlock.className = "hud-btn hud-btn-primary";
    btnUnlock.textContent = "Unlock";

    row.append(pinInput, btnUnlock);
    formBox.appendChild(row);

    const errMsg = document.createElement("div");
    errMsg.className = "hud-cell-sub";
    errMsg.style.color = "var(--status-err, #ff6b6b)";
    errMsg.style.display = initialError ? "block" : "none";
    errMsg.textContent = initialError || "";
    formBox.appendChild(errMsg);

    let busy = false;
    const submitPin = async () => {
        if (busy) return;
        const val = String(pinInput.value || "").trim();
        if (!val) {
            errMsg.textContent = "Enter your Access PIN to continue.";
            errMsg.style.display = "block";
            pinInput.focus();
            return;
        }
        busy = true;
        btnUnlock.disabled = true;
        btnUnlock.textContent = "Verifying...";
        errMsg.style.display = "none";
        try {
            await onVerify?.(val);
        } catch (err) {
            errMsg.textContent = err?.message || "Incorrect Access PIN.";
            errMsg.style.display = "block";
            pinInput.value = "";
            pinInput.focus();
        } finally {
            busy = false;
            btnUnlock.disabled = false;
            btnUnlock.textContent = "Unlock";
        }
    };

    btnUnlock.addEventListener("click", submitPin);
    pinInput.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
            ev.preventDefault();
            submitPin();
        }
    });

    frag.appendChild(formBox);
    setTimeout(() => pinInput.focus(), 40);
    return frag;
}
