import { NHTSA_BATCH_URL } from "./config.js";

export const WMI_TO_MAKE = {
    // Volkswagen Group
    "1VW": "VOLKSWAGEN", "1V2": "VOLKSWAGEN", "3VW": "VOLKSWAGEN",
    "WAU": "AUDI", "WUA": "AUDI", "WA1": "AUDI", "TRU": "AUDI",
    "2VW": "VOLKSWAGEN", "9BW": "VOLKSWAGEN",
    "WVW": "VOLKSWAGEN", "WVG": "VOLKSWAGEN", "WV1": "VOLKSWAGEN", "WV2": "VOLKSWAGEN",
    "AAV": "VOLKSWAGEN", "8AW": "VOLKSWAGEN",
    "SAL": "LAND ROVER", "SCB": "BENTLEY",
    "WP0": "PORSCHE", "WP1": "PORSCHE", "WP9": "PORSCHE",
    "VSS": "SEAT", "TMB": "SKODA", "ZHW": "LAMBORGHINI",

    // BMW Group
    "WBA": "BMW", "WBS": "BMW", "WBX": "BMW", "WBY": "BMW", "WMW": "MINI",
    "4US": "BMW", "5UX": "BMW", "3MW": "BMW", "3AV": "BMW", "X4X": "BMW", "WBV": "BMW",

    // Stellantis
    "1C3": "CHRYSLER", "1C4": "CHRYSLER", "2C3": "CHRYSLER", "2C4": "CHRYSLER", "3C4": "CHRYSLER",
    "1B3": "DODGE", "2B3": "DODGE", "3B3": "DODGE", "1D3": "DODGE",
    "1J4": "JEEP", "1J8": "JEEP", "3J4": "JEEP", "ZAC": "JEEP",
    "1C6": "RAM", "2C6": "RAM", "3C6": "RAM", "3D7": "RAM",
    "ZFA": "FIAT", "3C3": "FIAT", "JC1": "FIAT", "1F9": "FIAT", "3F9": "FIAT",
    "ZAR": "ALFA ROMEO", "VF1": "RENAULT", "VF3": "PEUGEOT", "VF7": "CITROEN", "ZCG": "LANCIA",

    // Ford Motor Company
    "1FA": "FORD", "1FB": "FORD", "1FC": "FORD", "1FD": "FORD", "1FM": "FORD",
    "1FT": "FORD", "1ZV": "FORD", "2FA": "FORD", "2FM": "FORD", "3FA": "FORD",
    "3FM": "FORD", "3FT": "FORD", "WF0": "FORD",
    "SFA": "FORD", "NM0": "FORD", "MAJ": "FORD",
    "1LN": "LINCOLN", "5LM": "LINCOLN", "1ME": "MERCURY",

    // General Motors
    "1G1": "CHEVROLET", "1GC": "CHEVROLET", "1GN": "CHEVROLET",
    "2G1": "CHEVROLET", "2GC": "CHEVROLET", "2GN": "CHEVROLET",
    "3G1": "CHEVROLET", "3GC": "CHEVROLET", "3GN": "CHEVROLET", "KL1": "CHEVROLET", "KL7": "CHEVROLET", "KL8": "CHEVROLET",
    "1GK": "GMC", "1GT": "GMC", "2GT": "GMC", "3GT": "GMC",
    "1G6": "CADILLAC", "1GY": "CADILLAC", "2GY": "CADILLAC", "3GY": "CADILLAC",
    "1G4": "BUICK", "2G4": "BUICK", "3G4": "BUICK", "5GA": "BUICK", "KL4": "BUICK", "LSG": "BUICK",
    "1G2": "PONTIAC", "2G2": "PONTIAC", "3G2": "PONTIAC",
    "1G3": "OLDSMOBILE", "1G8": "SATURN", "6G1": "HOLDEN", "6H8": "HOLDEN", "YS3": "SAAB",

    // Honda / Acura
    "1HG": "HONDA", "1HF": "HONDA", "19X": "HONDA", "2HG": "HONDA", "2HK": "HONDA",
    "3HG": "HONDA", "3CZ": "HONDA", "5FN": "HONDA", "5FP": "HONDA", "5J6": "HONDA",
    "7FA": "HONDA", "JH2": "HONDA", "SHH": "HONDA",
    "JH4": "ACURA", "19U": "ACURA", "19V": "ACURA", "2HH": "ACURA", "2HN": "ACURA",
    "5FR": "ACURA", "5J8": "ACURA",

    // Hyundai / Kia / Genesis
    "KMH": "HYUNDAI", "KM8": "HYUNDAI", "KMC": "HYUNDAI", "5NM": "HYUNDAI", "5NP": "HYUNDAI", "MAL": "HYUNDAI",
    "KNA": "KIA", "KND": "KIA", "3KP": "KIA", "U5Y": "KIA", "5XY": "KIA",
    "KMG": "GENESIS", "KMJ": "GENESIS", "KMT": "GENESIS",

    // Nissan / Infiniti
    "1N4": "NISSAN", "1N6": "NISSAN", "3N1": "NISSAN",
    "JN1": "NISSAN", "JN6": "NISSAN", "5N1": "NISSAN", "VSK": "NISSAN", "SJN": "NISSAN",
    "JN8": "INFINITI", "5N3": "INFINITI",

    // Jaguar Land Rover
    "SAJ": "JAGUAR", "SCA": "LAND ROVER",

    // Toyota / Lexus / Scion
    "JTE": "TOYOTA", "JTL": "TOYOTA", "JTD": "TOYOTA", "JTM": "TOYOTA", "JTN": "TOYOTA",
    "4T1": "TOYOTA", "4T3": "TOYOTA", "3TM": "TOYOTA", "3TY": "TOYOTA", "5TB": "TOYOTA", "5TD": "TOYOTA",
    "5TF": "TOYOTA", "2T1": "TOYOTA", "2T3": "TOYOTA", "7MU": "TOYOTA", "7SV": "TOYOTA", "SB1": "TOYOTA",
    "JTH": "LEXUS", "JTJ": "LEXUS", "2T2": "LEXUS", "58A": "LEXUS",
    "JTK": "SCION",

    // Mazda
    "JM1": "MAZDA", "JM3": "MAZDA", "JMZ": "MAZDA", "3MD": "MAZDA", "7MM": "MAZDA",

    // Mercedes-Benz
    "W1K": "MERCEDES-BENZ", "W1N": "MERCEDES-BENZ", "W1V": "MERCEDES-BENZ",
    "WDD": "MERCEDES-BENZ", "WDB": "MERCEDES-BENZ", "WDC": "MERCEDES-BENZ",
    "4JG": "MERCEDES-BENZ", "55S": "MERCEDES-BENZ", "NMB": "MERCEDES-BENZ",

    // Mitsubishi
    "JA3": "MITSUBISHI", "JA4": "MITSUBISHI", "4A3": "MITSUBISHI", "4A4": "MITSUBISHI",

    // Subaru
    "JF1": "SUBARU", "JF2": "SUBARU", "4S3": "SUBARU", "4S4": "SUBARU",

    // Tesla
    "5YJ": "TESLA", "7SA": "TESLA", "LRW": "TESLA", "XP7": "TESLA",

    // Volvo / Polestar
    "YV1": "VOLVO", "YV4": "VOLVO", "YV2": "VOLVO", "YV3": "VOLVO",
    "LPS": "POLESTAR", "YSM": "POLESTAR",

    // Other
    "7FC": "RIVIAN", "5L1": "LUCID", "NVV": "VINFAST",
    "SDB": "PEUGEOT", "SUU": "ISUZU", "ZAM": "MASERATI",
};

export const MAKE_TO_DIV_ID = {
    "AUDI": "audi_div", "VOLKSWAGEN": "audi_div", "BENTLEY": "audi_div", "SEAT": "audi_div",
    "SKODA": "audi_div", "LAMBORGHINI": "audi_div",
    "PORSCHE": "porsche_div",
    "BMW": "bmw_div", "MINI": "bmw_div",
    "CHRYSLER": "chrysler_div", "JEEP": "chrysler_div", "DODGE": "chrysler_div", "RAM": "chrysler_div",
    "FIAT": "chrysler_div", "ALFA ROMEO": "chrysler_div", "PEUGEOT": "chrysler_div",
    "CITROEN": "chrysler_div", "LANCIA": "chrysler_div",
    "FORD": "ford_div", "LINCOLN": "ford_div", "MERCURY": "ford_div",
    "GM": "gm_div", "CHEVROLET": "gm_div", "GMC": "gm_div", "CADILLAC": "gm_div",
    "BUICK": "gm_div", "PONTIAC": "gm_div", "OLDSMOBILE": "gm_div", "SATURN": "gm_div",
    "HOLDEN": "gm_div", "SAAB": "gm_div", "ISUZU": "gm_div",
    "HONDA": "honda_div", "ACURA": "honda_div",
    "HYUNDAI": "hyundai_div", "GENESIS": "hyundai_div", "VINFAST": "hyundai_div",
    "KIA": "kia_div",
    "INFINITI": "nissaninfiniti_div", "NISSAN": "nissaninfiniti_div", "RENAULT": "nissaninfiniti_div",
    "JAGUAR": "lr_div", "LAND ROVER": "lr_div",
    "LEXUS": "lexus_div", "SCION": "toyota_div", "TOYOTA": "toyota_div",
    "MASERATI": "maserati_div", "MAZDA": "mazda_div", "MERCEDES-BENZ": "mercedes_div",
    "MITSUBISHI": "mitsubishi_div", "SUBARU": "subaru_div",
    "TESLA": "tesla_div", "RIVIAN": "tesla_div", "LUCID": "tesla_div",
    "VOLVO": "volvo_div", "POLESTAR": "volvo_div",
    "COMMON": "common_div",
};

export function getMakeFromVin(vin) {
    if (typeof vin !== "string" || vin.length < 3) return null;
    return WMI_TO_MAKE[vin.substring(0, 3).toUpperCase()] || null;
}

export async function decodeVinBatch(vin, { signal, timeoutMs = 12000 } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onExternalAbort = () => controller.abort();
    if (signal) {
        if (signal.aborted) {
            clearTimeout(timer);
            throw new DOMException("Aborted", "AbortError");
        }
        signal.addEventListener("abort", onExternalAbort, { once: true });
    }
    try {
        const body = new URLSearchParams({ format: "json", data: vin });
        const resp = await fetch(NHTSA_BATCH_URL, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body,
            signal: controller.signal,
        });
        if (!resp.ok) {
            throw new Error(`NHTSA API error (HTTP ${resp.status})`);
        }
        return await resp.json();
    } catch (err) {
        if (err?.name === "AbortError" && !signal?.aborted) {
            throw new Error("NHTSA VIN decode timed out. Check your connection and retry.");
        }
        throw err;
    } finally {
        clearTimeout(timer);
        if (signal) signal.removeEventListener("abort", onExternalAbort);
    }
}
