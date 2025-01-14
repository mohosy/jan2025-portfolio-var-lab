const wTechEl = document.getElementById("wTech");
const wBondEl = document.getElementById("wBond");
const wCmdEl = document.getElementById("wCmd");
const simsEl = document.getElementById("sims");

const expEl = document.getElementById("exp");
const volEl = document.getElementById("vol");
const varEl = document.getElementById("var95");
const cvarEl = document.getElementById("cvar95");
const notesEl = document.getElementById("notes");

const histCanvas = document.getElementById("hist");
const hctx = histCanvas.getContext("2d");
const frontierCanvas = document.getElementById("frontierCanvas");
const fctx = frontierCanvas.getContext("2d");

const assets = {
  tech: { mu: 0.0012, sigma: 0.026 },
  bond: { mu: 0.00035, sigma: 0.008 },
  cmd: { mu: 0.0007, sigma: 0.018 }
};

const corr = [
  [1.0, -0.15, 0.25],
  [-0.15, 1.0, -0.08],
  [0.25, -0.08, 1.0]
];

function randn() {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function cholesky3(m) {
  const l = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0]
  ];

  for (let i = 0; i < 3; i += 1) {
    for (let j = 0; j <= i; j += 1) {
      let sum = 0;
      for (let k = 0; k < j; k += 1) sum += l[i][k] * l[j][k];
      if (i === j) l[i][j] = Math.sqrt(Math.max(m[i][i] - sum, 0));
      else l[i][j] = (1 / l[j][j]) * (m[i][j] - sum);
    }
  }

  return l;
}

const L = cholesky3(corr);

function correlated() {
  const z = [randn(), randn(), randn()];
  return [
    L[0][0] * z[0],
    L[1][0] * z[0] + L[1][1] * z[1],
    L[2][0] * z[0] + L[2][1] * z[1] + L[2][2] * z[2]
  ];
}

function weights() {
  let a = Number(wTechEl.value);
  let b = Number(wBondEl.value);
  let c = Number(wCmdEl.value);
  const sum = a + b + c || 1;
  a /= sum;
  b /= sum;
  c /= sum;
  return [a, b, c];
}

function percentile(arr, p) {
  const sorted = [...arr].sort((x, y) => x - y);
  const idx = Math.floor(p * (sorted.length - 1));
  return sorted[idx];
}

function runEngine(w = weights(), n = Number(simsEl.value)) {
  const returns = [];
  for (let i = 0; i < n; i += 1) {
    const c = correlated();
    const rTech = assets.tech.mu + assets.tech.sigma * c[0];
    const rBond = assets.bond.mu + assets.bond.sigma * c[1];
    const rCmd = assets.cmd.mu + assets.cmd.sigma * c[2];
    const p = w[0] * rTech + w[1] * rBond + w[2] * rCmd;
    returns.push(p);
  }

  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const vol = Math.sqrt(returns.reduce((a, x) => a + (x - mean) ** 2, 0) / returns.length);
  const var95 = percentile(returns, 0.05);
  const tail = returns.filter((x) => x <= var95);
  const cvar95 = tail.reduce((a, b) => a + b, 0) / Math.max(tail.length, 1);

  return { returns, mean, vol, var95, cvar95 };
}

function drawHist(returns, var95) {
  hctx.clearRect(0, 0, histCanvas.width, histCanvas.height);
  hctx.fillStyle = "#111b18";
  hctx.fillRect(0, 0, histCanvas.width, histCanvas.height);

  const pad = 24;
  const w = histCanvas.width - pad * 2;
  const h = histCanvas.height - pad * 2;
  hctx.strokeStyle = "#355146";
  hctx.strokeRect(pad, pad, w, h);

  const bins = 45;
  const min = Math.min(...returns);
  const max = Math.max(...returns);
  const hist = Array(bins).fill(0);

  returns.forEach((r) => {
    const n = (r - min) / Math.max(max - min, 1e-9);
    const idx = Math.min(bins - 1, Math.max(0, Math.floor(n * bins)));
    hist[idx] += 1;
  });

  const maxBin = Math.max(...hist, 1);
  hist.forEach((count, i) => {
    const x = pad + (w * i) / bins;
    const bw = w / bins - 1;
    const bh = (h * count) / maxBin;
    const center = min + (i / bins) * (max - min);
    hctx.fillStyle = center < var95 ? "#ff866f" : "#65e6b3";
    hctx.fillRect(x, pad + h - bh, bw, bh);
  });
}

function drawFrontier(points) {
  fctx.clearRect(0, 0, frontierCanvas.width, frontierCanvas.height);
  fctx.fillStyle = "#111b18";
  fctx.fillRect(0, 0, frontierCanvas.width, frontierCanvas.height);

  const pad = 24;
  const w = frontierCanvas.width - pad * 2;
  const h = frontierCanvas.height - pad * 2;

  fctx.strokeStyle = "#355146";
  fctx.strokeRect(pad, pad, w, h);

  const minRisk = Math.min(...points.map((p) => p.vol));
  const maxRisk = Math.max(...points.map((p) => p.vol));
  const minRet = Math.min(...points.map((p) => p.mean));
  const maxRet = Math.max(...points.map((p) => p.mean));

  points.forEach((p) => {
    const x = pad + ((p.vol - minRisk) / Math.max(maxRisk - minRisk, 1e-9)) * w;
    const y = pad + h * (1 - (p.mean - minRet) / Math.max(maxRet - minRet, 1e-9));
    fctx.fillStyle = `hsl(${140 - p.vol * 1500} 70% 58%)`;
    fctx.fillRect(x, y, 3, 3);
  });
}

function renderNotes(stats, w) {
  const [t, b, c] = w.map((x) => Math.round(x * 100));
  const points = [
    `Weight split normalized to Tech ${t}%, Bonds ${b}%, Commodities ${c}%.`,
    `95% one-period VaR indicates losses worse than ${(stats.var95 * 100).toFixed(2)}% are tail events.`,
    `CVaR tail mean at ${(stats.cvar95 * 100).toFixed(2)}% helps quantify expected extreme downside.`
  ];
  notesEl.innerHTML = points.map((x) => `<li>${x}</li>`).join("");
}

function runMain() {
  const w = weights();
  const stats = runEngine(w);

  expEl.textContent = `${(stats.mean * 100).toFixed(2)}%`;
  volEl.textContent = `${(stats.vol * 100).toFixed(2)}%`;
  varEl.textContent = `${(stats.var95 * 100).toFixed(2)}%`;
  cvarEl.textContent = `${(stats.cvar95 * 100).toFixed(2)}%`;

  drawHist(stats.returns, stats.var95);
  renderNotes(stats, w);
}

function makeFrontier() {
  const points = [];
  for (let i = 0; i < 120; i += 1) {
    let a = Math.random();
    let b = Math.random();
    let c = Math.random();
    const s = a + b + c;
    a /= s;
    b /= s;
    c /= s;

    const stats = runEngine([a, b, c], 900);
    points.push({ mean: stats.mean, vol: stats.vol });
  }
  drawFrontier(points);
}

document.getElementById("run").addEventListener("click", runMain);
document.getElementById("frontier").addEventListener("click", makeFrontier);

runMain();
makeFrontier();
