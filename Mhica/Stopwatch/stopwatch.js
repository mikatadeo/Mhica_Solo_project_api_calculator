const timeEl   = document.getElementById("time");
const startBtn = document.getElementById("startBtn");
const stopBtn  = document.getElementById("stopBtn");
const resetBtn = document.getElementById("resetBtn");

let startTime = 0;
let elapsed = 0;
let rafId = null;
let running = false;

function pad2(n){ return String(n).padStart(2, "0"); }

function format(ms){
  const centis = Math.floor(ms / 10) % 100;
  const seconds = Math.floor(ms / 1000) % 60;
  const minutes = Math.floor(ms / 60000);
  return `${pad2(minutes)}:${pad2(seconds)}.${pad2(centis)}`;
}

function render(ms){
  timeEl.textContent = format(ms);
}

function tick(now){
  render(elapsed + (now - startTime));
  rafId = requestAnimationFrame(tick);
}

function setButtons(){
  startBtn.disabled = running;
  stopBtn.disabled = !running;
}

startBtn.addEventListener("click", () => {
  if (running) return;
  running = true;
  startTime = performance.now();
  rafId = requestAnimationFrame(tick);
  setButtons();
});

stopBtn.addEventListener("click", () => {
  if (!running) return;
  running = false;
  cancelAnimationFrame(rafId);
  rafId = null;
  elapsed += performance.now() - startTime;
  render(elapsed);
  setButtons();
});

resetBtn.addEventListener("click", () => {
  running = false;
  if (rafId) cancelAnimationFrame(rafId);
  rafId = null;
  startTime = 0;
  elapsed = 0;
  render(0);
  setButtons();
});

render(0);
setButtons();
