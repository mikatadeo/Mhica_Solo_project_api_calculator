const displayEl = document.getElementById("display");
const miniEl = document.getElementById("mini");
const keys = document.querySelector(".keys");

let expr = "0";
let justEvaluated = false;

/* ================= HELPERS ================= */

function pretty(s){
  return s.replaceAll("*","×").replaceAll("/","÷");
}

function isOp(ch){
  return ["+","-","*","/"].includes(ch);
}

function setMini(text){
  miniEl.textContent = text || " ";
}

function setDisplay(){
  displayEl.textContent = pretty(expr);
}

function currentSegment(){
  const parts = expr.split(/[+\-*/]/);
  return parts[parts.length - 1] ?? "";
}

/* ================= INPUT ================= */

function addNum(n){
  if (justEvaluated) {
    expr = "0";
    justEvaluated = false;
  }

  if (expr === "0") {
    expr = (n === "0" || n === "00") ? "0" : n;
  } else {
    expr += n;
  }

  setMini(pretty(expr));
  setDisplay();
}

function addDot(){
  if (justEvaluated) {
    expr = "0";
    justEvaluated = false;
  }

  const seg = currentSegment();
  if (seg.includes(".")) return;

  if (isOp(expr[expr.length - 1])) expr += "0.";
  else if (expr === "0") expr = "0.";
  else expr += ".";

  setMini(pretty(expr));
  setDisplay();
}

/* ===== FIXED OPERATOR HANDLING (UNARY MINUS) ===== */
function addOp(op){
  justEvaluated = false;
  const last = expr[expr.length - 1];

  // Unary minus support
  if (op === "-") {
    // Start negative number
    if (expr === "0") {
      expr = "-";
      setMini(pretty(expr));
      setDisplay();
      return;
    }

    // After another operator → negative operand
    if (isOp(last)) {
      if (last === "-") return; // prevent "--"
      expr += "-";
      setMini(pretty(expr));
      setDisplay();
      return;
    }
  }

  // Prevent invalid state like just "-"
  if (expr === "-") return;

  // Replace operator if user presses operators repeatedly
  if (isOp(last)) {
    expr = expr.slice(0, -1) + op;
  } else {
    expr += op;
  }

  setMini(pretty(expr));
  setDisplay();
}

/* ================= ACTIONS ================= */

function clearAll(){
  expr = "0";
  justEvaluated = false;
  setMini(" ");
  setDisplay();
}

function backspace(){
  justEvaluated = false;

  if (expr.length <= 1) {
    expr = "0";
  } else {
    expr = expr.slice(0, -1);
  }

  if (expr === "" || expr === "-") expr = "0";

  setMini(pretty(expr));
  setDisplay();
}

function percent(){
  if (isOp(expr[expr.length - 1])) return;

  const lastOp = Math.max(
    expr.lastIndexOf("+"),
    expr.lastIndexOf("-"),
    expr.lastIndexOf("*"),
    expr.lastIndexOf("/")
  );

  const head = lastOp === -1 ? "" : expr.slice(0, lastOp + 1);
  const seg  = lastOp === -1 ? expr : expr.slice(lastOp + 1);

  const x = Number(seg);
  if (!Number.isFinite(x)) return;

  expr = head + String(x / 100);
  setMini(pretty(expr));
  setDisplay();
}

function equals(){
  const last = expr[expr.length - 1];

  if (expr === "-" || isOp(last)) return;

  try {
    const result = Function(`"use strict"; return (${expr});`)();
    if (!Number.isFinite(result)) throw new Error("bad");

    const out = Number.isInteger(result)
      ? String(result)
      : String(+result.toFixed(12));

    setMini(pretty(expr));
    expr = out;
    setDisplay();
    justEvaluated = true;
  } catch {
    expr = "0";
    setMini("Error");
    displayEl.textContent = "Error";
    justEvaluated = false;
  }
}

/* ================= EVENTS ================= */

keys.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;

  const num = btn.dataset.num;
  const op = btn.dataset.op;
  const action = btn.dataset.action;

  if (num != null) return addNum(num);
  if (op != null) return addOp(op);

  if (action === "dot") return addDot();
  if (action === "equals") return equals();
  if (action === "clear") return clearAll();
  if (action === "back") return backspace();
  if (action === "percent") return percent();
});

/* Keyboard support */
document.addEventListener("keydown", (e) => {
  const k = e.key;

  if (k === "Escape") return clearAll();
  if (k === "Backspace") return backspace();
  if (k === "Enter" || k === "=") return equals();

  if ("0123456789".includes(k)) return addNum(k);
  if (k === ".") return addDot();
  if (["+","-","*","/"].includes(k)) return addOp(k);
  if (k === "%") return percent();
});

/* Init */
setDisplay();
