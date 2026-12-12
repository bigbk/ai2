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
        .replace(/ /g, "-");
}

export function slugifyAutoTempest(val) {
    return String(val || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function slugifyCarComplaints(val) {
    const keepUpper = new Set(["BMW", "GMC", "VW"]);
    return String(val || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((w) =>
            w
                .split("-")
                .map((part) => {
                    const upper = part.toUpperCase();
                    if (keepUpper.has(upper) || /^[A-Z]?\d+[A-Z]*$/i.test(part) || part.length <= 2) {
                        return upper;
                    }
                    return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
                })
                .join("-"),
        )
        .join("_");
}

export function buildVehicleSearchUrl(site, vehicleState, activeVin = "", selectedOptions = []) {
    const { year = "", make = "", model = "", trim = "", cylinders = "" } = vehicleState || {};
    const cleanVin = String(activeVin || vehicleState?.vin || "").trim().toUpperCase();

    if (site === "carmax") {
        const cyl = cylinders ? `cylinders-${cylinders}` : "";
        const segments = [
            slugifyCarMax(year),
            slugifyCarMax(make),
            slugifyCarMax(model),
            slugifyCarMax(trim),
            cyl,
            ...selectedOptions,
        ].filter(Boolean);
        return segments.length
            ? `https://www.carmax.com/cars/${segments.join("/")}?zip=21162&sort=4&distance=all`
            : "https://www.carmax.com/cars";
    }
    if (site === "carvana") {
        const ms = slugifyHyphen(make);
        const mds = slugifyHyphen(model);
        const ts = slugifyHyphen(trim);
        if (ms && mds && ts) return `https://www.carvana.com/cars/${ms}-${mds}-${ts}`;
        if (ms && mds) return `https://www.carvana.com/cars/${ms}-${mds}`;
        if (ms) return `https://www.carvana.com/cars/${ms}`;
        return "https://www.carvana.com/cars/filters/";
    }
    if (site === "autotempest") {
        const atMake = slugifyAutoTempest(make);
        const atModel = slugifyAutoTempest(model);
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
        if (trim) qs.set("trim_kw", trim);
        return `https://www.autotempest.com/results?${qs.toString()}`;
    }
    if (site === "truecar") {
        const ms = slugifyHyphen(make);
        const mds = slugifyHyphen(model);
        const ts = slugifyHyphen(trim);
        if (ms && mds) {
            const base = year
                ? `https://www.truecar.com/used-cars-for-sale/listings/${ms}/${mds}/year-${encodeURIComponent(year)}/`
                : `https://www.truecar.com/used-cars-for-sale/listings/${ms}/${mds}/`;
            return ts ? `${base}?trimSlug=${encodeURIComponent(ts)}` : base;
        }
        return "https://www.truecar.com/";
    }
    if (site === "ebay") {
        const terms = [year, make, model, trim].filter(Boolean).join(" ").trim();
        return terms
            ? `https://www.ebay.com/sch/Cars-Trucks/6001/i.html?_nkw=${encodeURIComponent(terms)}`
            : "https://www.ebay.com/b/Cars-Trucks/6001/bn_1865117";
    }
    if (site === "etrailer") {
        if (year && make && model) {
            const ms = make.trim().toLowerCase().replace(/\s+/g, "-");
            const mds = model.trim().toLowerCase().replace(/\s+/g, "-");
            return `https://www.etrailer.com/hitch-${encodeURIComponent(year)}_${ms}_${mds}.htm`;
        }
        return "https://www.etrailer.com/fitguide.htm";
    }
    if (site === "ford_trucks") {
        return cleanVin.length === 17
            ? `https://www.ford-trucks.com/forums/vindecoder.php?vin=${encodeURIComponent(cleanVin)}`
            : "https://www.ford-trucks.com/forums/vindecoder.php";
    }
    if (site === "carcomplaints") {
        const ms = slugifyCarComplaints(make);
        let normalizedModel = String(model || "").trim();
        if (/^(?:CHEVROLET|GMC)$/i.test(make)) {
            normalizedModel = normalizedModel.replace(/\s+(?:1500|2500|3500)$/i, "").trim();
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
    return "#";
}
