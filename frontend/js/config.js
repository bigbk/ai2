const hostname = globalThis.location?.hostname || "";
const isLocalDev = hostname === "localhost" || hostname === "127.0.0.1";

export const API_BASE_URL = isLocalDev
    ? "http://127.0.0.1:8000"
    : "https://bigbklinks.duckdns.org";

export const NHTSA_BATCH_URL =
    "https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVINValuesBatch/";
