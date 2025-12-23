/* =========================================================
   RandomDog Retriever — script.js

   Rubric highlights covered:
   - fetch() with async/await
   - DOM: cards + grid gallery + images/videos
   - Error handling:
     * No results found (after retries)
     * Invalid input
     * Failed API call
     * Loading message/spinner
   - Input validation:
     * Check empty fields (allowed, but validated by mode)
     * Check invalid characters
     * Disable button while loading
     * Auto-trim whitespace
   - Code organization: API functions, DOM functions, utilities
   - Bonus: favorites in localStorage, load more, theme toggle
   - Fun: bark emoji animation behind hovered media
   - NEW: auto-fetch random results on load + optional auto-refresh
   ========================================================= */

/* =============== CONFIG =============== */
const API_BASE_URL = "https://random.dog";              // Base URL
const ENDPOINT_WOOF_JSON = "/woof.json";               // JSON endpoint
const ENDPOINT_WOOF = "/woof";                         // filename endpoint (not required for UI, but documented)
const ENDPOINT_DOGGOS = "/doggos";                     // list endpoint (documented)

const MAX_RETRIES_PER_ITEM = 10;                       // for "no results found" handling
const FAVORITES_KEY = "randomdog_favorites_v1";

/* =========================
   AUTO-FETCH SETTINGS (ADDED)
   ========================= */
const AUTO_FETCH_ON_LOAD = true;     // fetch immediately on page open
const AUTO_REFRESH_ENABLED = true;   // keep fetching repeatedly
const AUTO_REFRESH_MS = 20000;       // every 20 seconds
const AUTO_REFRESH_APPEND = false;   // false = replace results, true = keep adding

/* =============== DOM REFS =============== */
const themeBtn = document.getElementById("themeBtn");

const extInput = document.getElementById("extInput");
const modeSelect = document.getElementById("modeSelect");
const typeSelect = document.getElementById("typeSelect");
const countInput = document.getElementById("countInput");

const fetchBtn = document.getElementById("fetchBtn");
const moreBtn = document.getElementById("moreBtn");
const clearBtn = document.getElementById("clearBtn");

const loadingEl = document.getElementById("loading");
const errorBox = document.getElementById("errorBox");

const resultsGrid = document.getElementById("resultsGrid");
const resultsMeta = document.getElementById("resultsMeta");

const favList = document.getElementById("favList");
const clearFavBtn = document.getElementById("clearFavBtn");

/* =============== APP STATE =============== */
const state = {
  theme: "dark",
  isLoading: false,
  lastQuery: null,
  resultsCount: 0,
  favorites: new Set()
};

/* =========================================================
   UTILITIES
   ========================================================= */

/**
 * Trim and normalize user input for extensions.
 * - Auto-trims whitespace (rubric)
 * - Converts to lowercase
 * - Removes duplicate commas/spaces
 */
function normalizeExtInput(raw) {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")            // remove all inner whitespace
    .replace(/,+/g, ",")            // collapse multiple commas
    .replace(/^,|,$/g, "");         // trim leading/trailing commas
}

/**
 * Validate extensions input:
 * - Allows empty input (meaning "no include/filter param")
 * - Disallows invalid characters (rubric: invalid chars)
 * Valid format: letters/numbers only, separated by commas (e.g., jpg,png,mp4)
 */
function validateExtString(extStr) {
  if (extStr === "") return { ok: true, value: "" };

  const isValid = /^[a-z0-9]+(,[a-z0-9]+)*$/.test(extStr);
  if (!isValid) {
    return {
      ok: false,
      message: "Invalid input. Use comma-separated extensions only (letters/numbers). Example: jpg,png,gif"
    };
  }
  return { ok: true, value: extStr };
}

/**
 * Decide if a URL is image or video based on file extension.
 */
function getMediaKind(url) {
  const lower = url.toLowerCase();
  const ext = lower.split(".").pop()?.split("?")[0] || "";
  const videoExts = new Set(["mp4", "webm"]);
  const imageExts = new Set(["jpg", "jpeg", "png", "gif", "bmp", "webp"]);

  if (videoExts.has(ext)) return "video";
  if (imageExts.has(ext)) return "image";
  return "unknown";
}

/**
 * Build query string for RandomDog endpoints.
 * RandomDog supports include/filter on woof.json / woof / doggos.
 */
function buildQueryParams(mode, extStr) {
  if (!extStr) return "";
  const params = new URLSearchParams();
  params.set(mode, extStr);
  return `?${params.toString()}`;
}

/**
 * Buttons disabled while loading (rubric).
 */
function setLoading(isLoading) {
  state.isLoading = isLoading;

  loadingEl.hidden = !isLoading;
  fetchBtn.disabled = isLoading;
  moreBtn.disabled = isLoading;
  clearBtn.disabled = isLoading;

  extInput.disabled = isLoading;
  modeSelect.disabled = isLoading;
  typeSelect.disabled = isLoading;
  countInput.disabled = isLoading;

  if (isLoading) {
    clearError();
  }
}

/* =========================================================
   ERROR + STATUS (DOM)
   ========================================================= */

/**
 * Show an error message in the required error container.
 */
function showError(msg) {
  errorBox.textContent = msg;
  errorBox.hidden = false;
}

/**
 * Clear error container.
 */
function clearError() {
  errorBox.textContent = "";
  errorBox.hidden = true;
}

/**
 * Update results metadata (count, filters, etc.).
 */
function updateMeta() {
  if (state.resultsCount === 0) {
    resultsMeta.textContent = "No results yet.";
    return;
  }
  resultsMeta.textContent = `Showing ${state.resultsCount} item(s). Hover a card to see 🐶 bark effect.`;
}

/* =========================================================
   API FUNCTIONS
   ========================================================= */

/**
 * Fetch a random dog URL from /woof.json using fetch() + async/await.
 * Includes:
 * - Failed API call handling
 * - Returns a URL string
 */
async function fetchRandomDogUrl(mode, extStr) {
  // API call explanation:
  // We call: https://random.dog/woof.json with optional ?include=... or ?filter=...
  const qs = buildQueryParams(mode, extStr);
  const url = `${API_BASE_URL}${ENDPOINT_WOOF_JSON}${qs}`;

  let res;
  try {
    res = await fetch(url, { method: "GET" });
  } catch (err) {
    // Network error (failed API call)
    throw new Error("Failed API call: network error. Check your internet connection.");
  }

  if (!res.ok) {
    throw new Error(`Failed API call: HTTP ${res.status} ${res.statusText}`);
  }

  const data = await res.json();
  if (!data || !data.url) {
    throw new Error("Failed API call: unexpected JSON format (missing url).");
  }
  return data.url;
}

/**
 * Fetch a single dog URL that matches the selected media type (image/video/any),
 * retrying several times. This supports "No results found" rubric requirement.
 */
async function fetchMatchingDogUrl({ mode, extStr, mediaType }) {
  for (let attempt = 1; attempt <= MAX_RETRIES_PER_ITEM; attempt++) {
    const dogUrl = await fetchRandomDogUrl(mode, extStr);

    const kind = getMediaKind(dogUrl);
    if (mediaType === "any") return dogUrl;
    if (mediaType === kind) return dogUrl;

    // otherwise retry
  }

  // If we exhausted retries, treat as "no results found"
  throw new Error("No results found for your selection. Try changing extensions or media type.");
}

/* =========================================================
   DOM FUNCTIONS (RESULTS)
   ========================================================= */

/**
 * Create the bark overlay: multiple emoji spans positioned randomly.
 * These are placed behind the media and animated via CSS.
 */
function createBarkOverlay() {
  const bark = document.createElement("div");
  bark.className = "bark";

  const emojis = ["🐶", "💥", "🗯️", "🐾", "WOOF"];
  const count = 10;

  for (let i = 0; i < count; i++) {
    const s = document.createElement("span");

    // random left/top placement
    const left = Math.floor(Math.random() * 90) + 5;   // 5%..95%
    const top = Math.floor(Math.random() * 70) + 20;   // 20%..90%

    // stagger the animation
    const delay = (Math.random() * 0.9).toFixed(2);
    const duration = (0.9 + Math.random() * 0.9).toFixed(2);

    s.textContent = emojis[Math.floor(Math.random() * emojis.length)];
    s.style.left = `${left}%`;
    s.style.top = `${top}%`;
    s.style.animationDelay = `${delay}s`;
    s.style.animationDuration = `${duration}s`;

    bark.appendChild(s);
  }

  return bark;
}

/**
 * Build a result card for an image or video URL.
 * Includes:
 * - Hover effect
 * - Favorite toggle button
 * - Bark overlay behind media
 */
function createResultCard(dogUrl) {
  const kind = getMediaKind(dogUrl);

  const card = document.createElement("article");
  card.className = "card";
  card.setAttribute("data-url", dogUrl);

  // Bark overlay (behind media)
  card.appendChild(createBarkOverlay());

  // Media element
  let mediaEl;
  if (kind === "video") {
    mediaEl = document.createElement("video");
    mediaEl.src = dogUrl;
    mediaEl.className = "media";
    mediaEl.muted = true;
    mediaEl.loop = true;
    mediaEl.playsInline = true;

    // Play/pause preview on hover for a nicer UX
    card.addEventListener("mouseenter", () => mediaEl.play().catch(() => {}));
    card.addEventListener("mouseleave", () => mediaEl.pause());
  } else {
    mediaEl = document.createElement("img");
    mediaEl.src = dogUrl;
    mediaEl.alt = "Random dog media";
    mediaEl.className = "media";
    mediaEl.loading = "lazy";
  }

  card.appendChild(mediaEl);

  // Footer (URL + favorite)
  const footer = document.createElement("div");
  footer.className = "card__footer";

  const urlLabel = document.createElement("div");
  urlLabel.className = "card__url";
  urlLabel.title = dogUrl;
  urlLabel.textContent = dogUrl;

  const favBtn = document.createElement("button");
  favBtn.className = "iconbtn star";
  favBtn.type = "button";
  favBtn.setAttribute("aria-label", "Toggle favorite");
  favBtn.textContent = "★";

  if (state.favorites.has(dogUrl)) {
    favBtn.classList.add("active");
  }

  favBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleFavorite(dogUrl);
    favBtn.classList.toggle("active", state.favorites.has(dogUrl));
  });

  footer.appendChild(urlLabel);
  footer.appendChild(favBtn);
  card.appendChild(footer);

  // Click opens media in new tab (simple UX)
  card.addEventListener("click", () => {
    window.open(dogUrl, "_blank", "noreferrer");
  });

  return card;
}

/**
 * Render multiple cards into the results grid.
 */
function addResults(urls) {
  const fragment = document.createDocumentFragment();
  for (const u of urls) {
    fragment.appendChild(createResultCard(u));
  }
  resultsGrid.appendChild(fragment);
  state.resultsCount += urls.length;
  updateMeta();
}

/**
 * Clear results.
 */
function clearResults() {
  resultsGrid.innerHTML = "";
  state.resultsCount = 0;
  updateMeta();
}

/* =========================================================
   FAVORITES (BONUS)
   ========================================================= */

function loadFavorites() {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return;
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      state.favorites = new Set(arr);
    }
  } catch {
    state.favorites = new Set();
  }
}

function saveFavorites() {
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(Array.from(state.favorites)));
}

function toggleFavorite(url) {
  if (state.favorites.has(url)) state.favorites.delete(url);
  else state.favorites.add(url);

  saveFavorites();
  renderFavorites();
}

function removeFavorite(url) {
  state.favorites.delete(url);
  saveFavorites();
  renderFavorites();
}

function clearFavorites() {
  state.favorites.clear();
  saveFavorites();
  renderFavorites();

  // also update any visible star buttons
  document.querySelectorAll(".card .iconbtn.star").forEach(btn => {
    const card = btn.closest(".card");
    const url = card?.getAttribute("data-url");
    btn.classList.toggle("active", url && state.favorites.has(url));
  });
}

function renderFavorites() {
  favList.innerHTML = "";

  if (state.favorites.size === 0) {
    const empty = document.createElement("div");
    empty.className = "hint";
    empty.textContent = "No favorites yet. Click ★ on a card to save it.";
    favList.appendChild(empty);
    return;
  }

  const fragment = document.createDocumentFragment();

  for (const url of state.favorites) {
    const pill = document.createElement("div");
    pill.className = "pill";

    const a = document.createElement("a");
    a.href = url;
    a.target = "_blank";
    a.rel = "noreferrer";
    a.textContent = url;

    const x = document.createElement("button");
    x.type = "button";
    x.setAttribute("aria-label", "Remove favorite");
    x.textContent = "✕";
    x.addEventListener("click", () => removeFavorite(url));

    pill.appendChild(a);
    pill.appendChild(x);
    fragment.appendChild(pill);
  }

  favList.appendChild(fragment);
}

/* =========================================================
   THEME (DARK/LIGHT)
   ========================================================= */

function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute("data-theme", theme);
}

function toggleTheme() {
  applyTheme(state.theme === "dark" ? "light" : "dark");
}

/* =========================================================
   MAIN ACTIONS
   ========================================================= */

/* ===============================
   AUTO-FETCH (ADDED)
   - Fetches dogs automatically on load
   - Optionally refreshes every AUTO_REFRESH_MS
   =============================== */

/**
 * Auto-fetch wrapper:
 * - Respects loading lock (won't overlap calls)
 * - Uses current UI settings (ext/mode/type/count)
 */
function startAutoFetch() {
  if (!AUTO_FETCH_ON_LOAD) return;

  // First fetch on load
  safeAutoFetchOnce();

  // Optional periodic refresh
  if (AUTO_REFRESH_ENABLED) {
    setInterval(() => safeAutoFetchOnce(), AUTO_REFRESH_MS);
  }
}

async function safeAutoFetchOnce() {
  if (state.isLoading) return; // do not overlap calls
  await fetchAndRender({ append: AUTO_REFRESH_APPEND });
}

/**
 * Read + validate inputs (rubric: validation & trimming).
 * Returns a normalized query object or throws an error with a user-friendly message.
 */
function getQueryFromUI() {
  const mode = modeSelect.value;      // include | filter
  const mediaType = typeSelect.value; // any | image | video

  const rawExt = extInput.value;
  const normalized = normalizeExtInput(rawExt);
  extInput.value = normalized;        // auto-trim (rubric)

  const extValidation = validateExtString(normalized);
  if (!extValidation.ok) {
    throw new Error(extValidation.message); // invalid input (rubric)
  }

  // count validation
  const count = Number(countInput.value);
  if (!Number.isFinite(count) || count < 1 || count > 24) {
    throw new Error("Invalid input: 'How many to fetch' must be between 1 and 24.");
  }

  return { mode, extStr: extValidation.value, mediaType, count };
}

/**
 * Fetch N items and render them.
 */
async function fetchAndRender({ append }) {
  const q = getQueryFromUI();
  state.lastQuery = q;

  // If not append, clear previous results
  if (!append) clearResults();

  setLoading(true);

  try {
    const urls = [];

    // Fetch multiple items sequentially to keep logic simple and stable for beginners
    for (let i = 0; i < q.count; i++) {
      const u = await fetchMatchingDogUrl(q);
      urls.push(u);
    }

    addResults(urls);
  } catch (err) {
    // No results found, failed API, etc.
    showError(err.message || "Something went wrong.");
  } finally {
    setLoading(false);
  }
}

/* =========================================================
   EVENT WIRING
   ========================================================= */

themeBtn.addEventListener("click", toggleTheme);

fetchBtn.addEventListener("click", () => fetchAndRender({ append: false }));
moreBtn.addEventListener("click", () => fetchAndRender({ append: true }));

clearBtn.addEventListener("click", () => {
  clearError();
  clearResults();
});

clearFavBtn.addEventListener("click", clearFavorites);

/**
 * Optional: Press Enter in the search bar to fetch.
 */
extInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !state.isLoading) {
    fetchAndRender({ append: false });
  }
});

/* =========================================================
   INIT
   ========================================================= */

(function init(){
  // Default theme
  applyTheme("dark");

  // Load favorites from localStorage
  loadFavorites();
  renderFavorites();

  updateMeta();

  // Auto-fetch random results on load + optional refresh (ADDED)
  startAutoFetch();
})();
