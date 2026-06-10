const fs = require('fs');
const values = JSON.parse(fs.readFileSync('/tmp/sku42_test.json', 'utf-8'));

function fitHoltWinters(data, m = 7) {
  const n = data.length;
  if (n < m * 2) {
    const avg = data.reduce((a, b) => a + b, 0) / n;
    return {
      level: avg,
      trend: 0,
      seasonal: Array(m).fill(1),
      alpha: 0.3,
      beta: 0.1,
      gamma: 0.3,
      m,
      rmse: avg * 0.3,
    };
  }

  let level = 0;
  for (let i = 0; i < m; i++) level += data[i];
  level /= m;

  let trend = 0;
  for (let i = 0; i < m; i++) trend += (data[m + i] - data[i]) / m;
  trend /= m;

  const seasonal = [];
  for (let i = 0; i < m; i++) {
    seasonal.push(data[i] / level);
  }

  const alpha = 0.3;
  const beta = 0.1;
  const gamma = 0.3;

  let Lt = level;
  let Tt = trend;
  let errors = 0;
  let errCount = 0;

  for (let t = m; t < n; t++) {
    const seasonalIdx = t % m;
    const prevSeasonal = seasonal[seasonalIdx];
    const forecast = (Lt + Tt) * prevSeasonal;
    const obs = data[t];
    const error = obs - forecast;
    errors += error * error;
    errCount++;

    const newLevel = alpha * (obs / prevSeasonal) + (1 - alpha) * (Lt + Tt);
    const newTrend = beta * (newLevel - Lt) + (1 - beta) * Tt;
    const newSeasonal = gamma * (obs / newLevel) + (1 - gamma) * prevSeasonal;

    Lt = newLevel;
    Tt = newTrend;
    seasonal[seasonalIdx] = newSeasonal;
  }

  const rmse = errCount > 0 ? Math.sqrt(errors / errCount) : 1;

  return { level: Lt, trend: Tt, seasonal, alpha, beta, gamma, m, rmse };
}

function predictHW(model, steps) {
  const predictions = [];
  for (let h = 1; h <= steps; h++) {
    const seasonalIdx = (model.m - ((h - 1) % model.m) - 1 + model.m) % model.m;
    const pred = (model.level + h * model.trend) * model.seasonal[seasonalIdx];
    predictions.push(Math.max(0, pred));
  }
  return predictions;
}

// Backtest: train on first 517 days, predict last 30 days
const trainValues = values.slice(0, -30);
const testValues = values.slice(-30);

const model = fitHoltWinters(trainValues, 7);
const predictions = predictHW(model, 30);

console.log('Model level:', model.level);
console.log('Model trend:', model.trend);
console.log('Model rmse:', model.rmse);
console.log('Seasonal:', model.seasonal.map(s => s.toFixed(3)));
console.log('First 5 predictions:', predictions.slice(0, 5).map(p => p.toFixed(1)));
console.log('Last 5 predictions:', predictions.slice(-5).map(p => p.toFixed(1)));

let totalError = 0;
let totalPctError = 0;
let count = 0;
for (let i = 0; i < 30; i++) {
  const actual = testValues[i];
  const predicted = predictions[i];
  totalError += (actual - predicted) ** 2;
  if (actual > 0) totalPctError += Math.abs(actual - predicted) / actual;
  count++;
}

const rmse = Math.sqrt(totalError / count);
const mape = (totalPctError / count) * 100;

console.log('Actual last 30 mean:', (testValues.reduce((a, b) => a + b, 0) / 30).toFixed(1));
console.log('Predicted mean:', (predictions.reduce((a, b) => a + b, 0) / 30).toFixed(1));
console.log('MAPE:', mape.toFixed(1) + '%');
console.log('RMSE:', rmse.toFixed(1));
