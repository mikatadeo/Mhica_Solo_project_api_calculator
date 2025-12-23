/* ========= CONFIG ========= */
const API_KEY = "c78977dcb32cac75266a691c57e3cc4f"; // <-- replace
const BASE = "https://api.openweathermap.org/data/2.5";
const GEO  = "https://api.openweathermap.org/geo/1.0";
const UNITS = "metric";
const DEFAULT_CITY = "Manila";

/* ========= DOM ========= */
const bg = document.getElementById("bg");
const app = document.getElementById("app");

const themeBtn = document.getElementById("themeBtn");
const goBtn = document.getElementById("goBtn");
const cityInput = document.getElementById("cityInput");
const statusPill = document.getElementById("statusPill");

const dropdown = document.getElementById("dropdown");

const currentPlace = document.getElementById("currentPlace");
const currentDesc  = document.getElementById("currentDesc");
const currentTemp  = document.getElementById("currentTemp");
const currentHum   = document.getElementById("currentHum");
const currentFeels = document.getElementById("currentFeels");
const currentWind  = document.getElementById("currentWind");
const currentEmoji = document.getElementById("currentEmoji");
const localTimeEl  = document.getElementById("localTime");

const forecastGrid = document.getElementById("forecastGrid");

/* ========= Helpers ========= */
function setStatus(msg, tone = "neutral"){
  statusPill.textContent = msg;

  // small tone hint via text (no color dependency)
  if (tone === "ok") statusPill.textContent = `✅ ${msg}`;
  else if (tone === "bad") statusPill.textContent = `⚠️ ${msg}`;
  else statusPill.textContent = msg;
}

function clampStr(s, max=60){
  if (!s) return "";
  return s.length > max ? s.slice(0, max-1) + "…" : s;
}

function toLocalTimeString(unixSeconds, tzOffsetSeconds){
  // unixSeconds is "now" in UTC seconds; tzOffsetSeconds is city offset
  const ms = (unixSeconds + tzOffsetSeconds) * 1000;
  const d = new Date(ms);
  // Format like "Sun 2:05 PM"
  return d.toLocaleString(undefined, {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit"
  });
}

function weatherEmojiById(id){
  // OpenWeather condition id groups
  if (id >= 200 && id < 300) return "⛈️"; // thunder
  if (id >= 300 && id < 400) return "🌦️"; // drizzle
  if (id >= 500 && id < 600) return "🌧️"; // rain
  if (id >= 600 && id < 700) return "❄️"; // snow
  if (id >= 700 && id < 800) return "🌫️"; // atmosphere
  if (id === 800) return "☀️";           // clear
  if (id > 800 && id < 900) return "☁️"; // clouds
  return "✨";
}

function isNightByIcon(iconCode){
  // icon ends with "n" for night
  return String(iconCode || "").endsWith("n");
}

function setSky(isNight){
  bg.setAttribute("data-sky", isNight ? "night" : "day");
  // We keep the same mystical background (per your request). If you want the sky
  // to darken at night, tell me and I’ll add a safe night tint.
}

/* ========= API ========= */
async function fetchJSON(url){
  const res = await fetch(url);
  if (!res.ok){
    const text = await res.text().catch(()=> "");
    throw new Error(`HTTP ${res.status} ${clampStr(text, 80)}`);
  }
  return res.json();
}

async function geocodeCities(q, limit=7){
  const url = `${GEO}/direct?q=${encodeURIComponent(q)}&limit=${limit}&appid=${API_KEY}`;
  return fetchJSON(url);
}

async function getCurrentByCoords(lat, lon){
  const url = `${BASE}/weather?lat=${lat}&lon=${lon}&units=${UNITS}&appid=${API_KEY}`;
  return fetchJSON(url);
}

async function getForecastByCoords(lat, lon){
  const url = `${BASE}/forecast?lat=${lat}&lon=${lon}&units=${UNITS}&appid=${API_KEY}`;
  return fetchJSON(url);
}

/* ========= Rendering ========= */
function renderCurrent(data){
  const name = data?.name ?? "Unknown";
  const country = data?.sys?.country ? `, ${data.sys.country}` : "";
  const desc = data?.weather?.[0]?.description ?? "—";
  const temp = Math.round(data?.main?.temp ?? 0);
  const hum = Math.round(data?.main?.humidity ?? 0);
  const feels = Math.round(data?.main?.feels_like ?? 0);
  const wind = data?.wind?.speed ?? 0;

  const wid = data?.weather?.[0]?.id ?? 0;
  const icon = data?.weather?.[0]?.icon ?? "";
  const night = isNightByIcon(icon);

  currentPlace.textContent = `${name}${country}`;
  currentDesc.textContent = desc.replace(/\b\w/g, c => c.toUpperCase());
  currentTemp.textContent = `${temp}`;
  currentHum.textContent = `${hum}%`;
  currentFeels.textContent = `${feels}°C`;
  currentWind.textContent = `${wind} m/s`;
  currentEmoji.textContent = weatherEmojiById(wid);

  // local time display
  const nowUtc = Math.floor(Date.now() / 1000);
  const tz = data?.timezone ?? 0;
  localTimeEl.textContent = toLocalTimeString(nowUtc, tz);

  setSky(night);
}

function pickDailyFrom3HourList(list){
  // OpenWeather /forecast gives 3-hour steps for 5 days.
  // For a clean daily forecast: choose entries around 12:00 local time if possible.
  // Fallback: first entry of each day.
  const byDate = new Map();

  for (const item of list){
    const dt = item.dt_txt; // "YYYY-MM-DD HH:MM:SS"
    if (!dt) continue;

    const [dateStr, timeStr] = dt.split(" ");
    if (!dateStr || !timeStr) continue;

    if (!byDate.has(dateStr)) byDate.set(dateStr, []);
    byDate.get(dateStr).push(item);
  }

  const days = Array.from(byDate.keys()).slice(0, 5);
  const picks = [];

  for (const day of days){
    const items = byDate.get(day) || [];
    // try to find ~12:00:00
    let best = items.find(x => (x.dt_txt || "").includes("12:00:00"));
    if (!best) best = items.find(x => (x.dt_txt || "").includes("15:00:00"));
    if (!best) best = items.find(x => (x.dt_txt || "").includes("09:00:00"));
    if (!best) best = items[0];
    if (best) picks.push(best);
  }

  return picks;
}

function renderForecast(forecastData){
  forecastGrid.innerHTML = "";

  const cityName = forecastData?.city?.name ?? "";
  const list = forecastData?.list ?? [];
  const picks = pickDailyFrom3HourList(list);

  for (const item of picks){
    const dtTxt = item.dt_txt || "";
    const date = new Date(dtTxt.replace(" ", "T") + "Z"); // best-effort
    const dayLabel = date.toLocaleDateString(undefined, { weekday:"short" });
    const monDay = date.toLocaleDateString(undefined, { month:"short", day:"numeric" });

    const t = Math.round(item?.main?.temp ?? 0);
    const hum = Math.round(item?.main?.humidity ?? 0);
    const wid = item?.weather?.[0]?.id ?? 0;
    const emoji = weatherEmojiById(wid);
    const short = item?.weather?.[0]?.main ?? "—";

    const card = document.createElement("div");
    card.className = "day";
    card.innerHTML = `
      <div class="day__top">
        <div>
          <div class="day__date">${dayLabel} • ${monDay}</div>
        </div>
        <div class="day__emoji" aria-hidden="true">${emoji}</div>
      </div>

      <div class="day__mid">
        <div class="day__t">${t}°C</div>
      </div>

      <div class="day__small">${short} • 💧 ${hum}%</div>
    `;
    forecastGrid.appendChild(card);
  }

  if (cityName){
    setStatus(`Loaded forecast for ${cityName}`, "ok");
  }
}

/* ========= Dropdown (custom typeahead) ========= */
let suggestions = [];
let activeIndex = -1;
let dropdownOpen = false;
let debounceT = null;

function closeDropdown(){
  dropdown.classList.remove("is-open");
  dropdown.innerHTML = "";
  suggestions = [];
  activeIndex = -1;
  dropdownOpen = false;
}

function openDropdown(){
  dropdown.classList.add("is-open");
  dropdownOpen = true;
}

function renderDropdown(items){
  dropdown.innerHTML = "";
  if (!items.length){
    closeDropdown();
    return;
  }

  items.forEach((c, idx) => {
    const name = c.name || "Unknown";
    const state = c.state ? `, ${c.state}` : "";
    const country = c.country ? `, ${c.country}` : "";
    const labelMain = `${name}${state}${country}`;
    const right = `${c.lat.toFixed(2)}, ${c.lon.toFixed(2)}`;

    const row = document.createElement("div");
    row.className = "dd-item" + (idx === activeIndex ? " is-active" : "");
    row.setAttribute("role", "option");
    row.innerHTML = `
      <div>
        <div class="dd-main">${labelMain}</div>
        <div class="dd-sub">Click to load weather</div>
      </div>
      <div class="dd-right">${right}</div>
    `;

    row.addEventListener("mousedown", (e) => {
      // mousedown so it triggers before input blur
      e.preventDefault();
      chooseSuggestion(idx);
    });

    dropdown.appendChild(row);
  });

  openDropdown();
}

function chooseSuggestion(idx){
  const c = suggestions[idx];
  if (!c) return;
  const name = c.name || "";
  const state = c.state ? `, ${c.state}` : "";
  const country = c.country ? `, ${c.country}` : "";
  const label = `${name}${state}${country}`;

  cityInput.value = label;
  closeDropdown();
  loadWeatherByCoords(c.lat, c.lon, label);
}

async function updateSuggestions(q){
  if (!q || q.trim().length < 2){
    closeDropdown();
    return;
  }
  try{
    const list = await geocodeCities(q.trim(), 7);
    suggestions = Array.isArray(list) ? list : [];
    activeIndex = -1;
    renderDropdown(suggestions);
  }catch(e){
    closeDropdown();
  }
}

/* ========= Main Flow ========= */
async function loadWeatherByCityText(cityText){
  const q = (cityText || "").trim();
  if (!q){
    setStatus("Type a city name.", "bad");
    return;
  }
  try{
    setStatus("Searching city…");
    const list = await geocodeCities(q, 1);
    if (!list || !list.length){
      setStatus("City not found. Try a more specific name.", "bad");
      return;
    }
    const c = list[0];
    const label = `${c.name}${c.state ? ", " + c.state : ""}${c.country ? ", " + c.country : ""}`;
    await loadWeatherByCoords(c.lat, c.lon, label);
  }catch(err){
    setStatus("Error searching city (check API key).", "bad");
    console.error(err);
  }
}

async function loadWeatherByCoords(lat, lon, label=""){
  try{
    setStatus("Loading weather…");
    const [cur, fc] = await Promise.all([
      getCurrentByCoords(lat, lon),
      getForecastByCoords(lat, lon),
    ]);
    renderCurrent(cur);
    renderForecast(fc);
    if (label) setStatus(`Loaded ${label}`, "ok");
  }catch(err){
    setStatus("Failed to load weather (API key / network).", "bad");
    console.error(err);
  }
}

/* ========= Theme Toggle ========= */
function toggleTheme(){
  const isDark = app.getAttribute("data-theme") === "dark";
  app.setAttribute("data-theme", isDark ? "light" : "dark");
}

/* ========= Events ========= */
themeBtn.addEventListener("click", toggleTheme);

goBtn.addEventListener("click", () => {
  closeDropdown();
  loadWeatherByCityText(cityInput.value);
});

cityInput.addEventListener("input", () => {
  clearTimeout(debounceT);
  debounceT = setTimeout(() => updateSuggestions(cityInput.value), 180);
});

cityInput.addEventListener("focus", () => {
  if (suggestions.length) openDropdown();
});

cityInput.addEventListener("blur", () => {
  // delay so click can register
  setTimeout(() => closeDropdown(), 120);
});

cityInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter"){
    e.preventDefault();
    closeDropdown();
    loadWeatherByCityText(cityInput.value);
    return;
  }

  if (!dropdownOpen) return;

  if (e.key === "ArrowDown"){
    e.preventDefault();
    activeIndex = Math.min(activeIndex + 1, suggestions.length - 1);
    renderDropdown(suggestions);
  } else if (e.key === "ArrowUp"){
    e.preventDefault();
    activeIndex = Math.max(activeIndex - 1, 0);
    renderDropdown(suggestions);
  } else if (e.key === "Tab"){
    // let tab work normally
    closeDropdown();
  } else if (e.key === "Escape"){
    closeDropdown();
  }
});

document.addEventListener("click", (e) => {
  // click outside closes dropdown
  const inside = e.target.closest("#searchbox");
  if (!inside) closeDropdown();
});

/* ========= Boot: Default Manila ========= */
(function init(){
  setStatus("Loading Manila…");
  cityInput.value = DEFAULT_CITY;
  loadWeatherByCityText(DEFAULT_CITY);
})();
