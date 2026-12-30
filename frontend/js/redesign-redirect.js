// Redirect any open redesign.html tab/bookmark to index.html while preserving ?vin=... query & hash
const target = "./index.html" + (window.location.search || "") + (window.location.hash || "");
window.location.replace(target);
