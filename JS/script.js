// script.js 

// Elementos
const screen = document.getElementById("screen");
const history = document.getElementById("history");
const powerBtn = document.getElementById("powerBtn");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");
const downloadHistoryBtn = document.getElementById("downloadHistoryBtn");

// Estado
let powerOn = true;
let resetNext = false;

// === Wrappers seguros (visíveis pro eval) ===
function _sin_deg(x){ x = Number(x); if(!isFinite(x)) return NaN; return Math.sin(x*Math.PI/180); }
function _cos_deg(x){ x = Number(x); if(!isFinite(x)) return NaN; return Math.cos(x*Math.PI/180); }
function _tan_deg(x){ x = Number(x); if(!isFinite(x)) return NaN; const cosv = Math.cos(x*Math.PI/180); if(Math.abs(cosv) < 1e-12) return NaN; return Math.tan(x*Math.PI/180); }
function _safeSqrt(x){ x = Number(x); if(!isFinite(x) || x < 0) return NaN; return Math.sqrt(x); }
function _safeLog10(x){ x = Number(x); if(!isFinite(x) || x <= 0) return NaN; return (Math.log10)? Math.log10(x): Math.log(x)/Math.LN10; }
function _fact(n){ n = Math.floor(Number(n)); if(!isFinite(n) || n < 0) return NaN; let r=1; for(let i=2;i<=n;i++) r*=i; return r; }

// === utilidades ===
function erro(){ screen.value = "Erro"; resetNext = true; }
function setPowerState(on){
  powerOn = !!on;
  document.querySelectorAll('.btns button').forEach(btn => {
    if (btn === powerBtn) return;
    btn.disabled = !powerOn;
  });
  if(!powerOn) screen.value = '';
  if (powerBtn) powerBtn.innerText = powerOn ? 'ON' : 'OFF';
}
function togglePower(){ setPowerState(!powerOn); }

// Helpers para operadores
const OP_CHARS = new Set(['+','-','*','/','^','%','×','÷']);

// retorna último caractere não-espaco
function lastChar(str){
  if(!str) return '';
  return str[str.length - 1];
}

// determina se um caractere é operador (considera × e ÷)
function isOperatorChar(ch){
  return OP_CHARS.has(ch);
}

// verifica se podemos inserir um operador no contexto atual
function handleOperatorInput(opChar){
  // opChar é o caractere que será inserido, tal como '+', '-', '×', '÷', '^', '%'
  // regras:
  // - se tela vazia: permite apenas '-' (unário). Não permite '+' '*' '/' '^' '%'
  // - se último char for '(': permite '-' (unário) ou '('? (não faz sentido) -> só '-'
  // - se último char for operador: substitui pelo novo (evita ++, --, +-, etc.)
  // - se último char for '.', impede (não queremos "1.+")
  // - casos especiais: permitir '%' somente após número (se último for operador, não inserir)
  if (!screen) return;

  const val = screen.value || '';
  const last = lastChar(val);

  // allow unary minus at start or after '('
  if ((val === '' || last === '(') && opChar === '-') {
    screen.value += '-';
    return;
  }

  // if empty and trying to insert anything else other than '-' -> ignore
  if (val === '' && opChar !== '-') return;

  // if last is operator
  if (isOperatorChar(last)) {
    // if same operator, do nothing (prevents ++, --)
    if (last === opChar) return;
    // allow replacing previous operator with new one
    // exception: if previous is '^' displayed as '^' and new is '^' -> do nothing (handled above)
    // replace last char with new operator
    screen.value = val.slice(0, -1) + opChar;
    return;
  }

  // if last is '.' don't allow operator
  if (last === '.') return;

  // allow '%' only if previous is digit or ')'
  if (opChar === '%') {
    if (/\d|\)$/.test(last)) {
      screen.value += opChar;
    }
    return;
  }

  // otherwise append operator
  screen.value += opChar;
}

// === Preprocess e avaliação segura ===
function preprocessExpression(raw){
  if(typeof raw !== "string") raw = String(raw);
  let expr = raw.trim();

  // normalize × ÷ and commas
  expr = expr.replace(/×/g,'*').replace(/÷/g,'/').replace(/,/g,'.');

  // allow π and pi
  expr = expr.replace(/π/g, `(${Math.PI})`);
  expr = expr.replace(/\bpi\b/gi, `(${Math.PI})`);

  // porcentagem: 50% -> (50/100)
  expr = expr.replace(/(\d+(\.\d+)?)%/g, "($1/100)");

  // funções seguras
  expr = expr.replace(/\bsin\s*\(/gi, "_sin_deg(");
  expr = expr.replace(/\bcos\s*\(/gi, "_cos_deg(");
  expr = expr.replace(/\btan\s*\(/gi, "_tan_deg(");
  expr = expr.replace(/\bsqrt\s*\(/gi, "_safeSqrt(");
  expr = expr.replace(/\blog\s*\(/gi, "_safeLog10(");

  // factorial simple: 5! -> _fact(5)
  expr = expr.replace(/(\d+(\.\d+)?)!/g, "_fact($1)");

  // caret ^ -> exponent operator **
  expr = expr.replace(/\^/g, "**");

  // remove accidental operator duplicates that slipped through (like "+*" or "*/")
  // After input-level prevention it's unlikely, but sanitize just in case:
  // replace sequences of different binary operators with the last one, preserving unary minus after '('
  expr = expr.replace(/([+\-*/%]){2,}/g, function(m){
    // keep only the last char (if it's '-') allow only if it's unary? we just reduce to last
    return m[m.length - 1];
  });

  // remove operators/trailing dots at the end
  expr = expr.replace(/[+\-*/. ,]+$/,'');

  return expr;
}

function safeEval(rawExpr){
  const expr = preprocessExpression(rawExpr);
  if(!expr) return {ok:false, reason:'vazio'};
  try{
    const result = Function('"use strict"; return ('+expr+')')();
    if(!isFinite(result) || isNaN(result)) return {ok:false, reason:'math'};
    return {ok:true, value: result};
  }catch(err){
    return {ok:false, reason:'syntax', error:err};
  }
}

// === cálculo com '=' ===
function calculate(){
  if(!powerOn) return;
  const raw = screen.value;
  if(!raw || raw.trim()==='') return;
  const out = safeEval(raw);
  if(!out.ok){
    console.error('Calc fail:', raw, out);
    return erro();
  }
  screen.value = out.value;
  if(history){
    const li = document.createElement('li');
    li.textContent = `${raw} = ${out.value}`;
    history.prepend(li);
  }
  resetNext = true;
}

// === funções que atuam sobre o valor atual ===
function sin(){ if(!powerOn) return; const out = safeEval(screen.value); if(!out.ok) return erro(); const r=_sin_deg(out.value); if(!isFinite(r)) return erro(); screen.value=r; if(history) history.prepend(Object.assign(document.createElement('li'),{textContent:`sin(${out.value}) = ${r}`})); resetNext=true; }
function cos(){ if(!powerOn) return; const out = safeEval(screen.value); if(!out.ok) return erro(); const r=_cos_deg(out.value); if(!isFinite(r)) return erro(); screen.value=r; if(history) history.prepend(Object.assign(document.createElement('li'),{textContent:`cos(${out.value}) = ${r}`})); resetNext=true; }
function tan(){ if(!powerOn) return; const out = safeEval(screen.value); if(!out.ok) return erro(); const r=_tan_deg(out.value); if(!isFinite(r)) return erro(); screen.value=r; if(history) history.prepend(Object.assign(document.createElement('li'),{textContent:`tan(${out.value}) = ${r}`})); resetNext=true; }
function sqrt(){ if(!powerOn) return; const out = safeEval(screen.value); if(!out.ok) return erro(); const r=_safeSqrt(out.value); if(!isFinite(r)) return erro(); screen.value=r; if(history) history.prepend(Object.assign(document.createElement('li'),{textContent:`√(${out.value}) = ${r}`})); resetNext=true; }
function log(){ if(!powerOn) return; const out = safeEval(screen.value); if(!out.ok) return erro(); const r=_safeLog10(out.value); if(!isFinite(r)) return erro(); screen.value=r; if(history) history.prepend(Object.assign(document.createElement('li'),{textContent:`log(${out.value}) = ${r}`})); resetNext=true; }
function pow(){ if(!powerOn) return; if(resetNext){ screen.value=''; resetNext=false; } handleOperatorInput('^'); screen.focus(); }
function fact(){ if(!powerOn) return; const out = safeEval(screen.value); if(!out.ok) return erro(); const r=_fact(out.value); if(!isFinite(r)) return erro(); screen.value=r; if(history) history.prepend(Object.assign(document.createElement('li'),{textContent:`${out.value}! = ${r}`})); resetNext=true; }
function pi(){ if(!powerOn) return; if(screen.value === "" || /[+\-*/(]$/.test(screen.value)) screen.value += String(Math.PI); else screen.value += "*"+String(Math.PI); }
function e(){ if(!powerOn) return; if(screen.value === "" || /[+\-*/(]$/.test(screen.value)) screen.value += String(Math.E); else screen.value += "*"+String(Math.E); }
function backspc(){ if(!powerOn) return; screen.value = screen.value.slice(0,-1); }

// === liga eventos dos botões .btn (números e operadores) ===
document.addEventListener('DOMContentLoaded', () => {
  // click on numeric/operator buttons
  document.querySelectorAll(".btn").forEach(b=>{
    b.addEventListener("click",(ev)=>{
      if(!powerOn) return;
      if(resetNext){ screen.value=''; resetNext=false; }

      let txt = b.innerText.trim();
      // if it's an operator char (includes × ÷ %)
      if (isOperatorChar(txt)) {
        handleOperatorInput(txt);
        return;
      }
      // else append normally (digits, parentheses, dot)
      screen.value += txt;
    });
  });

  // histórico - limpar
  if (clearHistoryBtn) {
    clearHistoryBtn.addEventListener('click', () => {
      if (history) history.innerHTML = '';
    });
  }

  // histórico - baixar
  if (downloadHistoryBtn) {
    downloadHistoryBtn.addEventListener('click', () => {
      if (!history) return;
      const items = Array.from(history.querySelectorAll('li')).map(li => li.textContent);
      if (items.length === 0) return alert('Histórico vazio');
      const blob = new Blob([items.join('\n')], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'calculadora-historico.txt';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    });
  }
});

// === teclado ===
document.addEventListener("keydown",(e)=>{
  if(!powerOn) return; // quando OFF, teclado ignorado
  if(resetNext){
    if(e.key === 'Enter'){ e.preventDefault(); calculate(); return; }
    screen.value = ''; resetNext=false;
  }

  // allow digits
  if((e.key >= "0" && e.key <= "9")){
    screen.value += e.key;
    return;
  }

  // operators via keyboard: + - * / . ( ) ^ and %
  if(["+", "-", "*", "/", ".", "(", ")", "^", "%"].includes(e.key)){
    e.preventDefault();
    // handle operator typed
    if (isOperatorChar(e.key) || e.key === '%') {
      handleOperatorInput(e.key);
      return;
    }
    // dot or parentheses append normally
    screen.value += e.key;
    return;
  }

  if(e.key === "Enter"){ e.preventDefault(); calculate(); return; }
  if(e.key === "Backspace"){ backspc(); return; }
  if(e.key === "Delete"){ screen.value = ''; return; }

  // atalhos: s/c/t/l/r/p/e
  const k = e.key.toLowerCase();
  if(k === 's'){ sin(); return; }
  if(k === 'c'){ cos(); return; }
  if(k === 't'){ tan(); return; }
  if(k === 'l'){ log(); return; }
  if(k === 'r'){ sqrt(); return; }
  if(k === 'p'){ pi(); return; }
  if(e.key === 'E'){ e(); return; }
});

// ==== inicialização: garante botões habilitados e power ON ====
window.addEventListener('load', () => {
  setPowerState(true);
});
