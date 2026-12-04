import { fetchApiJson, getActionUrl, getServiceUrl } from "./api.js";
import { initTimer } from "./timer.js";
import { decodeVinBatch, getMakeFromVin, MAKE_TO_DIV_ID } from "./vin-decoder.js";

const ALL_MAKE_DIV_IDS = [...new Set(Object.values(MAKE_TO_DIV_ID))];

let currentNHTSAMake = "";
let lastVinFetched = "";
let lastSuccessfulOutputText = "";

const vehicleState = {
    vin: "",
    year: "",
    make: "",
    model: "",
    trim: "",
    rawTrim: "",
    trimDefinitive: false,
    cylinders: "",
};
window.vehicleSearchState = vehicleState;

function extractDefinitiveTrim(rawTrim, modelName = "") {
    if (!rawTrim) return "";
    let t = String(rawTrim).trim();
    // Strip trailing drivetrain / transmission tokens (e.g., Honda "Sport 2WD Continuously Variable Transmission")
    t = t.replace(/\s+\b(?:2WD|4WD|AWD|FWD|RWD|4x4|4x2)\b.*$/i, "").trim();
    t = t.replace(/\s+\b(?:Continuously Variable Transmission|CVT|Automatic|Manual|\d+-Speed)\b.*$/i, "").trim();
    // Strip leading model / displacement prefix (e.g., Subaru "XV Crosstrek 2.0i Premium")
    if (modelName) {
        const escapedModel = modelName.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        t = t.replace(new RegExp(`^(?:XV\\s+)?${escapedModel}\\s+`, "i"), "").trim();
    }
    t = t.replace(/^\d+\.\d+[A-Za-z]?\s+/, "").trim();
    return t || String(rawTrim).trim();
}

function slugifyHyphen(val) {
    return String(val || "")
        .trim()
        .toLowerCase()
        .replace(/ & /g, "-and-")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

function slugifyCarMax(val) {
    return String(val || "")
        .trim()
        .replace(/ & /g, "-and-")
        .replace(/ /g, "-");
}

function slugifyAutoTempest(val) {
    return String(val || "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
}

function slugifyCarComplaints(val) {
    const keepUpper = new Set(["BMW", "GMC", "RAM", "MINI", "VW"]);
    const words = String(val || "").trim().split(/\s+/).filter(Boolean);
    return words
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
                .join("-")
        )
        .join("_");
}

document.addEventListener("DOMContentLoaded", () => {
    if (typeof window.particlesJS === "function") {
        window.particlesJS.load("particles-js", "./assets/particles.json");
    }

    const timerDisplay = document.getElementById("timerDisplay");
    if (timerDisplay) {
        initTimer(timerDisplay, document.title);
    }

    const vinBar = document.getElementById("VINbar");
    const submitBtn = document.getElementById("btn_submit");
    const outputBox = document.getElementById("outputbox");
    const outputEl = document.getElementById("output");
    const identifiedMakeEl = document.getElementById("identifiedMake");
    const txtResults = document.getElementById("txt_results");
    const nhtsaDataEl = document.getElementById("nhtsa_data");

    const resultModalEl = document.getElementById("resultModal");
    const resultModal = resultModalEl ? new window.bootstrap.Modal(resultModalEl) : null;
    const resultModalTitle = document.getElementById("resultModalTitle");
    const resultModalBody = document.getElementById("resultModalBody");

    const iyearEl = document.getElementById("iyear");
    const imakeEl = document.getElementById("imake");
    const imodelEl = document.getElementById("imodel");
    const itrimEl = document.getElementById("itrim");
    const icylEl = document.getElementById("icyl");

    function buildSearchUrl(site) {
        const { year, make, model, trim, cylinders } = vehicleState;
        if (site === "carmax") {
            const options = [...document.querySelectorAll("input[name='options']:checked")].map((el) => el.value);
            const cyl = cylinders ? `cylinders-${cylinders}` : "";
            const segments = [
                slugifyCarMax(year),
                slugifyCarMax(make),
                slugifyCarMax(model),
                slugifyCarMax(trim),
                cyl,
                ...options,
            ].filter(Boolean);
            if (!segments.length) return "https://www.carmax.com/cars";
            return `https://www.carmax.com/cars/${segments.join("/")}?zip=21162&sort=4&distance=all`;
        }
        if (site === "carvana") {
            const mSlug = slugifyHyphen(make);
            const modSlug = slugifyHyphen(model);
            if (mSlug && modSlug) return `https://www.carvana.com/cars/${mSlug}-${modSlug}`;
            if (mSlug) return `https://www.carvana.com/cars/${mSlug}`;
            return "https://www.carvana.com/cars/filters/";
        }
        if (site === "autotempest") {
            const atMake = slugifyAutoTempest(make);
            const atModel = slugifyAutoTempest(model);
            if (!atMake && !atModel && !year) return "https://www.autotempest.com/";
            const qs = new URLSearchParams();
            if (atMake) qs.set("make", atMake);
            if (atModel) qs.set("model", atModel);
            if (year) {
                qs.set("minyear", year);
                qs.set("maxyear", year);
            }
            if (trim) qs.set("trim_kw", trim);
            return `https://www.autotempest.com/results?${qs.toString()}`;
        }
        if (site === "truecar") {
            const mSlug = slugifyHyphen(make);
            const modSlug = slugifyHyphen(model);
            if (year && mSlug && modSlug) {
                return `https://www.truecar.com/used-cars-for-sale/listings/${mSlug}/${modSlug}/year-${encodeURIComponent(year)}/`;
            }
            return "https://www.truecar.com/";
        }
        if (site === "ebay") {
            const terms = [year, make, model, trim].filter(Boolean).join(" ").trim();
            if (!terms) return "https://www.ebay.com/b/Cars-Trucks/6001/bn_1865117";
            return `https://www.ebay.com/sch/Cars-Trucks/6001/i.html?_nkw=${encodeURIComponent(terms)}`;
        }
        if (site === "etrailer") {
            if (year && make && model) {
                const mSlug = make.trim().toLowerCase().replace(/\s+/g, "-");
                const modSlug = model.trim().toLowerCase().replace(/\s+/g, "-");
                return `https://www.etrailer.com/hitch-${encodeURIComponent(year)}_${mSlug}_${modSlug}.htm`;
            }
            return "https://www.etrailer.com/fitguide.htm";
        }
        if (site === "ford_trucks") {
            const activeVin = (vinBar?.value || vehicleState.vin || "").trim().toUpperCase();
            if (activeVin.length === 17) {
                return `https://www.ford-trucks.com/forums/vindecoder.php?vin=${encodeURIComponent(activeVin)}`;
            }
            return "https://www.ford-trucks.com/forums/vindecoder.php";
        }
        if (site === "carcomplaints") {
            const mSlug = slugifyCarComplaints(make);
            const modSlug = slugifyCarComplaints(model);
            if (year && mSlug && modSlug) {
                return `https://www.carcomplaints.com/${encodeURIComponent(mSlug)}/${encodeURIComponent(modSlug)}/${encodeURIComponent(year)}/`;
            }
            return "https://www.carcomplaints.com/";
        }
        if (site === "repairpal") {
            const mSlug = slugifyHyphen(make);
            const modSlug = slugifyHyphen(model);
            if (mSlug && modSlug) {
                return `https://repairpal.com/estimator/${mSlug}/${modSlug}`;
            }
            return "https://repairpal.com/estimator";
        }
        if (site === "motortrend") {
            const mSlug = slugifyHyphen(make);
            const modSlug = slugifyHyphen(model);
            if (year && mSlug && modSlug) {
                return `https://www.motortrend.com/cars/${mSlug}/${modSlug}/${encodeURIComponent(year)}`;
            }
            return "https://www.motortrend.com/cars/";
        }
        if (site === "carsdirect") {
            const mSlug = slugifyHyphen(make);
            const modSlug = slugifyHyphen(model);
            if (mSlug && modSlug) {
                return `https://www.carsdirect.com/${mSlug}/${modSlug}`;
            }
            return "https://www.carsdirect.com/";
        }
        if (site === "jdpower") {
            const mSlug = slugifyHyphen(make);
            const modSlug = slugifyHyphen(model);
            if (year && mSlug && modSlug) {
                return `https://www.jdpower.com/cars/${encodeURIComponent(year)}/${mSlug}/${modSlug}`;
            }
            return "https://www.jdpower.com/cars";
        }
        if (site === "autobrochures") {
            const mSlug = slugifyHyphen(make);
            if (mSlug) {
                return `https://www.auto-brochures.com/${mSlug}.html`;
            }
            return "https://www.auto-brochures.com/";
        }
        return "#";
    }

    function updateSearchLinks() {
        document.querySelectorAll("[data-search-site]").forEach((anchor) => {
            const site = anchor.getAttribute("data-search-site");
            anchor.setAttribute("href", buildSearchUrl(site));
        });
    }

    function syncInputsFromState() {
        if (iyearEl) iyearEl.value = vehicleState.year;
        if (imakeEl) imakeEl.value = vehicleState.make;
        if (imodelEl) imodelEl.value = vehicleState.model;
        if (itrimEl) itrimEl.value = vehicleState.trim;
        if (icylEl) icylEl.value = vehicleState.cylinders;
        updateSearchLinks();
    }

    function syncStateFromInputs() {
        vehicleState.year = iyearEl?.value.trim() || "";
        vehicleState.make = imakeEl?.value.trim() || "";
        vehicleState.model = imodelEl?.value.trim() || "";
        vehicleState.trim = itrimEl?.value.trim() || "";
        vehicleState.cylinders = icylEl?.value.trim() || "";
        updateSearchLinks();
    }

    function resetVehicleState() {
        vehicleState.vin = "";
        vehicleState.year = "";
        vehicleState.make = "";
        vehicleState.model = "";
        vehicleState.trim = "";
        vehicleState.rawTrim = "";
        vehicleState.trimDefinitive = false;
        vehicleState.cylinders = "";
        syncInputsFromState();
    }

    [iyearEl, imakeEl, imodelEl, itrimEl, icylEl].forEach((el) => {
        el?.addEventListener("input", syncStateFromInputs);
    });
    document.querySelectorAll("input[name='options']").forEach((el) => {
        el.addEventListener("change", updateSearchLinks);
    });

    function showOutputMessage(text, autoHideMs = 0) {
        if (!outputEl || !outputBox) return;
        outputEl.textContent = text;
        outputBox.style.display = "block";
        if (autoHideMs > 0) {
            setTimeout(() => {
                if (lastSuccessfulOutputText) {
                    outputEl.textContent = lastSuccessfulOutputText;
                    outputBox.style.display = "block";
                } else {
                    outputBox.style.display = "none";
                }
            }, autoHideMs);
        }
    }

    function formatServiceName(service) {
        const names = { honda: "Honda", acura: "Acura", subaru: "Subaru", hyundai: "Hyundai" };
        return names[service] || service.toUpperCase();
    }

    function getVinOrAlert() {
        const vin = (vinBar?.value || "").trim().toUpperCase();
        if (vin.length === 17) {
            return vin;
        }
        showOutputMessage("Please enter a valid 17-character VIN first.");
        return null;
    }

    function showMakeSpecificDiv(make) {
        ALL_MAKE_DIV_IDS.forEach((id) => document.getElementById(id)?.classList.add("d-none"));
        const divId = MAKE_TO_DIV_ID[make.toUpperCase()];
        const commonDivId = MAKE_TO_DIV_ID.COMMON;

        document.getElementById("general_links_div")?.classList.remove("d-none");
        if (divId) {
            document.getElementById(divId)?.classList.remove("d-none");
            identifiedMakeEl.textContent = `Make: ${make} — showing brand & universal tools`;
            if (commonDivId && divId !== commonDivId) {
                document.getElementById(commonDivId)?.classList.remove("d-none");
            }
        } else {
            identifiedMakeEl.textContent = `Make "${make}" has no brand section — showing universal tools.`;
            if (commonDivId) {
                document.getElementById(commonDivId)?.classList.remove("d-none");
            }
        }
    }

    function updateDisplay(makeKey) {
        const commonDivId = MAKE_TO_DIV_ID.COMMON;
        if (!makeKey || makeKey === "ALL") {
            ALL_MAKE_DIV_IDS.forEach((id) => {
                if (id !== commonDivId) document.getElementById(id)?.classList.add("d-none");
            });
            document.getElementById("general_links_div")?.classList.remove("d-none");
            if (commonDivId) document.getElementById(commonDivId)?.classList.remove("d-none");
            identifiedMakeEl.textContent = "Showing universal tools — enter a VIN or pick a make above";
        } else {
            showMakeSpecificDiv(makeKey);
        }
    }

    async function runNhtsaDecode(vin) {
        if (!vin || vin === lastVinFetched) {
            if (vin === lastVinFetched && currentNHTSAMake) {
                showMakeSpecificDiv(currentNHTSAMake);
                showOutputMessage(
                    `Showing ${currentNHTSAMake} tools (VIN already decoded).`,
                    2500
                );
            }
            return;
        }

        lastVinFetched = vin;
        lastSuccessfulOutputText = "";
        if (txtResults) txtResults.value = `Decoding ${vin} via NHTSA...`;
        showOutputMessage(`Decoding ${vin} via NHTSA...`);

        try {
            const result = await decodeVinBatch(vin);
            const vehicle = result?.Results?.[0];
            if (!vehicle) {
                throw new Error("No detailed NHTSA results.");
            }

            currentNHTSAMake = vehicle.Make || "";
            const disp = vehicle.DisplacementL ? `${parseFloat(vehicle.DisplacementL).toFixed(1)}L` : "";
            const cylRaw = vehicle.EngineCylinders || "";
            const cyl = cylRaw ? `${cylRaw}cyl` : "";
            const doors = vehicle.Doors ? `${vehicle.Doors}D` : "";

            vehicleState.vin = vin;
            vehicleState.year = vehicle.ModelYear || "";
            vehicleState.make = vehicle.Make || "";
            vehicleState.model = vehicle.Model || "";
            vehicleState.cylinders = cylRaw;
            // NHTSA trims are often ambiguous/combined; clear until a definitive OEM trim lookup runs.
            vehicleState.trim = "";
            vehicleState.rawTrim = "";
            vehicleState.trimDefinitive = false;
            syncInputsFromState();

            const fuelTypes = [vehicle.FuelTypePrimary, vehicle.FuelTypeSecondary].filter(Boolean).join(" / ");
            const summaryParts = [
                [vehicle.ModelYear, vehicle.Make, vehicle.Model, vehicle.Series, vehicle.Trim].filter(Boolean).join(" "),
                [disp, fuelTypes].filter(Boolean).join(" "),
                cyl,
            ].filter(Boolean);
            const bodyParts = [
                [`${doors}${vehicle.BodyCabType || ""}`.trim(), vehicle.BodyClass].filter(Boolean).join(" "),
                vehicle.DriveType || "",
            ].filter(Boolean);
            lastSuccessfulOutputText = [
                summaryParts.join(", "),
                bodyParts.join(", "),
                "Source: NHTSA — verify trim and options independently.",
            ]
                .filter(Boolean)
                .join("\n");

            showOutputMessage(lastSuccessfulOutputText);

            if (txtResults) {
                const lines = [];
                for (const [k, v] of Object.entries(vehicle)) {
                    if (v !== "" && v !== null && v !== undefined) {
                        lines.push(`${k}: ${v}`);
                    }
                }
                txtResults.value = lines.join("\n");
            }
            if (nhtsaDataEl) nhtsaDataEl.style.display = "block";

            if (currentNHTSAMake) {
                updateDisplay(currentNHTSAMake);
            } else {
                updateDisplay("ALL");
            }
        } catch (err) {
            currentNHTSAMake = "";
            lastSuccessfulOutputText = "";
            if (txtResults) {
                txtResults.value = `Could not retrieve NHTSA data for VIN: ${vin}.\n${err.message}`;
            }
            showOutputMessage(`Couldn't reach NHTSA for ${vin}. Check the VIN or your connection.`, 5000);
            updateDisplay("ALL");
        }
    }

    function handleVinInput() {
        const vinValue = (vinBar?.value || "").trim().toUpperCase();
        document.getElementById("general_links_div")?.classList.remove("d-none");

        if (vinValue.length === 0) {
            updateDisplay("ALL");
            if (txtResults) txtResults.value = "";
            if (outputBox) outputBox.style.display = "none";
            if (outputEl) outputEl.textContent = "";
            currentNHTSAMake = "";
            lastVinFetched = "";
            lastSuccessfulOutputText = "";
            resetVehicleState();
            return;
        }

        if (vinValue.length >= 3) {
            const make = getMakeFromVin(vinValue);
            if (make) {
                showMakeSpecificDiv(make);
            } else {
                identifiedMakeEl.textContent = `Checking WMI (${vinValue.substring(0, 3)}...) — finish entering 17 characters to decode`;
                updateDisplay("ALL");
            }
        } else {
            identifiedMakeEl.textContent = "Enter at least 3 characters to detect make (17 to decode)";
            updateDisplay("ALL");
        }

        if (vinValue.length === 17) {
            updateSearchLinks();
            runNhtsaDecode(vinValue);
        } else {
            updateSearchLinks();
        }
    }

    function processVinAndDisplay() {
        const vinValue = (vinBar?.value || "").trim().toUpperCase();
        if (vinBar) vinBar.value = vinValue;
        if (vinValue.length !== 17) {
            showOutputMessage("Please enter a complete 17-character VIN.", 3000);
            updateDisplay("ALL");
            return;
        }
        const make = getMakeFromVin(vinValue);
        if (make) showMakeSpecificDiv(make);
        runNhtsaDecode(vinValue);
    }

    vinBar?.addEventListener("input", handleVinInput);
    vinBar?.addEventListener("keypress", (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            processVinAndDisplay();
        }
    });
    submitBtn?.addEventListener("click", processVinAndDisplay);

    // Manual make dropdown delegation
    document.querySelectorAll("[data-make-select]").forEach((el) => {
        el.addEventListener("click", (e) => {
            e.preventDefault();
            updateDisplay(el.getAttribute("data-make-select"));
        });
    });

    // Safe DOM renderer for backend JSON modal
    function renderServiceResult(service, data) {
        if (!resultModalBody || !resultModalTitle) return;
        resultModalBody.replaceChildren();

        if (service === "subaru") {
            resultModalTitle.textContent = `Subaru Details — ${data.vin || ""}`;
            const extLabel = data.exteriorColorName
                ? `${data.exteriorColorName} (${data.exteriorColorCode || ""})`
                : (data.exteriorColorCode || "N/A");
            if (data.image_url) {
                const img = document.createElement("img");
                img.src = data.image_url;
                img.alt = "Subaru Factory Color Image";
                img.className = "img-fluid rounded mb-3";
                resultModalBody.appendChild(img);
            }
            const list = document.createElement("ul");
            list.className = "list-group list-group-flush text-start";
            const rows = [
                ["Vehicle", `${data.year || ""} ${data.model || ""}`.trim()],
                ["Trim / Option", `${data.trim || ""} ${data.option || ""}`.trim()],
                [
                    "Powertrain",
                    `${data.engine || ""}L ${data.turbo ? "Turbo" : ""} ${data.drivetrain || ""} ${data.transmission || ""}`.trim(),
                ],
                ["Colors", `Ext: ${extLabel} | Int: ${data.interiorColorCode || "N/A"}`],
            ];
            rows.forEach(([label, val]) => {
                const li = document.createElement("li");
                li.className = "list-group-item";
                const strong = document.createElement("strong");
                strong.textContent = `${label}: `;
                li.append(strong, document.createTextNode(val));
                list.appendChild(li);
            });
            resultModalBody.appendChild(list);
            return;
        }

        resultModalTitle.textContent = `${formatServiceName(service)} Vehicle Details — ${data.vin || ""}`;
        if (data.color_label) {
            const colorP = document.createElement("p");
            colorP.className = "fw-bold mb-2";
            colorP.textContent = `Exterior Color: ${data.color_label}`;
            resultModalBody.appendChild(colorP);
        }
        if (data.image_url) {
            const img = document.createElement("img");
            img.src = data.image_url;
            img.alt = "Vehicle Image";
            img.className = "img-fluid rounded mb-3";
            resultModalBody.appendChild(img);
        }
        if (data.vehicle || data.trim) {
            if (data.vehicle) {
                const vehP = document.createElement("p");
                vehP.className = "fw-bold mb-1";
                vehP.textContent = data.vehicle;
                resultModalBody.appendChild(vehP);
            }
            if (data.trim) {
                const trimP = document.createElement("p");
                trimP.className = "fs-5 text-primary fw-semibold mb-0";
                trimP.textContent = data.trim;
                resultModalBody.appendChild(trimP);
            }
        } else {
            const pre = document.createElement("p");
            pre.className = "mb-0";
            pre.textContent = data.details || JSON.stringify(data, null, 2);
            resultModalBody.appendChild(pre);
        }
    }

    function copyActiveVinNotice() {
        const vin = (vinBar?.value || vehicleState.vin || "").trim().toUpperCase();
        if (vin.length !== 17) return;
        navigator.clipboard?.writeText(vin).catch(() => {});
        showOutputMessage(`Copied VIN ${vin} to clipboard — paste on the opened page.`, 3500);
    }

    function renderNhtsaSafetyModal(year, make, model, recallsData, complaintsData) {
        if (!resultModalBody || !resultModalTitle) return;
        const recalls = Array.isArray(recallsData?.results) ? recallsData.results : [];
        const complaints = Array.isArray(complaintsData?.results) ? complaintsData.results : [];

        resultModalTitle.textContent = `NHTSA Safety — ${year} ${make} ${model}`.trim();
        resultModalBody.replaceChildren();

        const wrapper = document.createElement("div");
        wrapper.className = "text-start";
        wrapper.style.maxHeight = "65vh";
        wrapper.style.overflowY = "auto";

        const badgeBar = document.createElement("div");
        badgeBar.className = "mb-3 d-flex gap-2 flex-wrap";
        const recallBadge = document.createElement("span");
        recallBadge.className = `badge ${recalls.length ? "bg-danger" : "bg-success"} fs-6`;
        recallBadge.textContent = `Recalls: ${recalls.length}`;
        const complaintBadge = document.createElement("span");
        complaintBadge.className = "badge bg-secondary fs-6";
        complaintBadge.textContent = `Owner Complaints: ${complaints.length}`;
        badgeBar.append(recallBadge, complaintBadge);
        wrapper.appendChild(badgeBar);

        const recallHeading = document.createElement("h6");
        recallHeading.className = "fw-bold mb-2";
        recallHeading.textContent = "Safety Recalls";
        wrapper.appendChild(recallHeading);

        if (!recalls.length) {
            const p = document.createElement("p");
            p.className = "text-muted small mb-3";
            p.textContent = "No NHTSA safety recalls listed for this model year.";
            wrapper.appendChild(p);
        } else {
            recalls.forEach((rec) => {
                const item = document.createElement("div");
                item.className = "border rounded p-2 mb-2 bg-light";
                const title = document.createElement("div");
                title.className = "fw-semibold small text-danger";
                title.textContent = `${rec.NHTSACampaignNumber || "Recall"} — ${rec.Component || "Component"}`;
                const sum = document.createElement("p");
                sum.className = "small mb-1";
                sum.textContent = rec.Summary || "";
                item.append(title, sum);
                if (rec.Remedy) {
                    const rem = document.createElement("p");
                    rem.className = "small text-muted mb-0";
                    rem.textContent = `Remedy: ${rec.Remedy}`;
                    item.appendChild(rem);
                }
                wrapper.appendChild(item);
            });
        }

        const compHeading = document.createElement("h6");
        compHeading.className = "fw-bold mt-3 mb-2";
        compHeading.textContent = complaints.length
            ? `Recent Owner Complaints (Showing ${Math.min(5, complaints.length)} of ${complaints.length})`
            : "Owner Complaints";
        wrapper.appendChild(compHeading);

        if (!complaints.length) {
            const p = document.createElement("p");
            p.className = "text-muted small mb-0";
            p.textContent = "No NHTSA owner complaints filed for this model year.";
            wrapper.appendChild(p);
        } else {
            complaints.slice(0, 5).forEach((comp) => {
                const item = document.createElement("div");
                item.className = "border rounded p-2 mb-2";
                const meta = document.createElement("div");
                meta.className = "fw-semibold small";
                meta.textContent = `${comp.components || "General"} (${comp.dateComplaintFiled || comp.dateOfIncident || "Date N/A"})`;
                const sum = document.createElement("p");
                sum.className = "small mb-0";
                const text = String(comp.summary || "").trim();
                sum.textContent = text.length > 260 ? `${text.slice(0, 257)}...` : text;
                item.append(meta, sum);
                wrapper.appendChild(item);
            });
        }

        resultModalBody.appendChild(wrapper);
    }

    async function handleNhtsaSafetyClick() {
        syncStateFromInputs();
        const { year, make, model } = vehicleState;
        if (!year || !make || !model) {
            showOutputMessage("Enter a 17-character VIN (or fill Year, Make, Model under Vehicle Search) for NHTSA Recalls & Complaints.", 4000);
            return;
        }
        if (!resultModal || !resultModalTitle || !resultModalBody) return;
        resultModalTitle.textContent = `Checking NHTSA Safety — ${year} ${make} ${model}`;
        resultModalBody.textContent = "Loading official NHTSA recalls & complaints...";
        resultModal.show();

        const qs = new URLSearchParams({ make, model, modelYear: year }).toString();
        try {
            const [recResp, compResp] = await Promise.all([
                fetch(`https://api.nhtsa.gov/recalls/recallsByVehicle?${qs}`),
                fetch(`https://api.nhtsa.gov/complaints/complaintsByVehicle?${qs}`),
            ]);
            if (!recResp.ok && !compResp.ok) {
                throw new Error("NHTSA safety database could not be reached.");
            }
            const [recData, compData] = await Promise.all([
                recResp.ok ? recResp.json() : Promise.resolve({ results: [] }),
                compResp.ok ? compResp.json() : Promise.resolve({ results: [] }),
            ]);
            renderNhtsaSafetyModal(year, make, model, recData, compData);
        } catch (err) {
            resultModalTitle.textContent = "NHTSA Safety Lookup Unavailable";
            resultModalBody.textContent = err.message || "Could not load NHTSA safety records.";
        }
    }

    async function handleServiceClick(service) {
        if (service === "nhtsa_safety") {
            await handleNhtsaSafetyClick();
            return;
        }

        const vin = getVinOrAlert();
        if (!vin) return;

        if (service === "hyundai") {
            const decodedModel = document.getElementById("imodel")?.value.trim();
            const model = decodedModel || prompt("Enter the Hyundai or Genesis model (e.g., Elantra, Tucson, GV70):", "Venue");
            if (!model) return;
            window.open(getServiceUrl("hyundai", vin, { model }), "_blank", "noopener");
            return;
        }

        if (service === "invoice") {
            window.open(getServiceUrl("invoice", vin), "_blank", "noopener");
            return;
        }

        if (resultModal && resultModalTitle && resultModalBody) {
            const serviceLabel = formatServiceName(service);
            resultModalTitle.textContent = `Looking up ${serviceLabel} Details...`;
            resultModalBody.textContent = "Checking factory records (usually takes 1–3 seconds)...";
            resultModal.show();
            try {
                const data = await fetchApiJson(`/api/v1/${encodeURIComponent(service)}/${encodeURIComponent(vin)}`);
                if (data && data.trim) {
                    const modelForTrim = data.model || (data.vehicle ? data.vehicle.replace(/^\d{4}\s+/, "") : vehicleState.model);
                    vehicleState.vin = vin;
                    if (!vehicleState.year && data.year) vehicleState.year = String(data.year);
                    if (!vehicleState.year && data.vehicle) {
                        const ym = data.vehicle.match(/^(\d{4})\s+(.+)$/);
                        if (ym) {
                            vehicleState.year = ym[1];
                            if (!vehicleState.model) vehicleState.model = ym[2];
                        }
                    }
                    if (!vehicleState.make) {
                        vehicleState.make = service === "subaru" ? "SUBARU" : service === "acura" ? "ACURA" : "HONDA";
                    }
                    if (!vehicleState.model && data.model) vehicleState.model = data.model;
                    vehicleState.rawTrim = data.trim;
                    vehicleState.trim = extractDefinitiveTrim(data.trim, modelForTrim);
                    vehicleState.trimDefinitive = true;
                    syncInputsFromState();
                }
                renderServiceResult(service, data);
            } catch (err) {
                resultModalTitle.textContent = `${serviceLabel} Lookup Unavailable`;
                resultModalBody.textContent = err.message;
            }
        }
    }

    function handleActionClick(actionId, requireVin = true) {
        let vin = "";
        if (requireVin) {
            vin = getVinOrAlert();
            if (!vin) return;
        } else {
            const candidate = (vinBar?.value || "").trim().toUpperCase();
            if (candidate.length === 17) vin = candidate;
        }

        syncStateFromInputs();

        const params = {
            vin,
            year: vehicleState.year,
            make: vehicleState.make || currentNHTSAMake || "",
            model: vehicleState.model,
            trim: vehicleState.trim,
        };

        if (actionId === "mini_order_guide") {
            const myear = document.getElementById("myear")?.value.trim() || params.year;
            const mmodel = document.getElementById("mmodel")?.value.trim() || params.model;
            if (!myear || !mmodel) {
                alert("Enter both Year and Model to search MINI order & pricing guides.");
                return;
            }
            params.year = myear;
            params.model = mmodel;
        } else if (actionId === "tesla_packages") {
            params.year = params.year || prompt("Enter Tesla model year (e.g., 2023):") || "";
            params.model = params.model || prompt("Enter Tesla model (e.g., 3, Y, S, X, Cybertruck):") || "";
            if (!params.year || !params.model) {
                alert("Year and Model are required for Tesla trim search.");
                return;
            }
        } else if (actionId === "tesla_manual") {
            params.model = params.model || prompt("Enter Tesla model (e.g., 3, Y, S, X, Cybertruck):") || "";
            if (!params.model) {
                alert("Tesla model is required for the owner's manual.");
                return;
            }
        } else if (actionId === "hitcher") {
            if (!params.year || !params.make || !params.model) {
                alert("Year, Make, and Model are needed for eTrailer hitch lookup. Enter a VIN or fill them in under Vehicle Search above.");
                return;
            }
        }

        window.open(getActionUrl(actionId, params), "_blank", "noopener");
    }

    // Delegated click handler for all [data-service], [data-action], and [data-copy-vin] cards/links
    document.addEventListener("click", (e) => {
        const copyTarget = e.target.closest("[data-copy-vin='true']");
        const serviceTarget = e.target.closest("[data-service]");
        if (serviceTarget) {
            e.preventDefault();
            handleServiceClick(serviceTarget.getAttribute("data-service"));
            return;
        }
        const actionTarget = e.target.closest("[data-action]");
        if (actionTarget) {
            e.preventDefault();
            if (copyTarget) copyActiveVinNotice();
            const requireVin = actionTarget.getAttribute("data-no-vin") !== "true";
            handleActionClick(actionTarget.getAttribute("data-action"), requireVin);
            return;
        }
        if (copyTarget) {
            copyActiveVinNotice();
        }
    });

    // CarMax search builder
    document.getElementById("kmxbutton")?.addEventListener("click", () => {
        syncStateFromInputs();
        window.open(buildSearchUrl("carmax"), "_blank", "noopener");
    });

    // Dynamic search link handler (keeps href synced and respects manual edits)
    document.querySelectorAll("[data-search-site]").forEach((anchor) => {
        anchor.addEventListener("click", (e) => {
            e.preventDefault();
            syncStateFromInputs();
            const site = anchor.getAttribute("data-search-site");
            window.open(buildSearchUrl(site), "_blank", "noopener");
        });
    });

    // Updates overlay
    const infoButton = document.getElementById("infoButton");
    const infoOverlay = document.getElementById("infoOverlay");
    const closeOverlay = document.getElementById("closeOverlay");
    const updatesContent = document.getElementById("updatesContent");

    async function loadUpdates() {
        if (!updatesContent) return;
        try {
            const resp = await fetch("./updates.json");
            if (!resp.ok) throw new Error("Failed to load updates.json");
            const items = await resp.json();
            updatesContent.replaceChildren();
            const ul = document.createElement("ul");
            ul.className = "list-unstyled mb-0";
            items.forEach((item) => {
                const li = document.createElement("li");
                li.className = "mb-2";
                const strong = document.createElement("strong");
                strong.textContent = `[${item.date}] `;
                li.append(strong, document.createTextNode(item.note));
                ul.appendChild(li);
            });
            updatesContent.appendChild(ul);
        } catch {
            updatesContent.textContent = "Could not load updates.";
        }
    }

    infoButton?.addEventListener("click", () => {
        if (infoOverlay) infoOverlay.style.display = "flex";
        loadUpdates();
    });
    closeOverlay?.addEventListener("click", () => {
        if (infoOverlay) infoOverlay.style.display = "none";
    });
    infoOverlay?.addEventListener("click", (e) => {
        if (e.target === infoOverlay) infoOverlay.style.display = "none";
    });

    updateDisplay("ALL");
});
