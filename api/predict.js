const { predictPrice, meta } = require('./_lib/model');

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

module.exports = (req, res) => {
  setCors(res);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Use POST' });
    return;
  }

  try {
    let data = req.body;
    if (typeof data === 'string') {
      try {
        data = JSON.parse(data);
      } catch {
        data = null;
      }
    }

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      res.status(400).json({
        error: 'No valid JSON received. Check that Content-Type is application/json.',
      });
      return;
    }

    const { price, priceLow, priceHigh } = predictPrice(data);

    res.status(200).json({
      'Predicted Price': Math.round(price),
      'Price (low)': Math.round(priceLow),
      'Price (high)': Math.round(priceHigh),
      Model: meta.model_name,
      'R2 Score': meta.r2_score,
      MAPE: meta.mape,
      MAE: Math.round(meta.mae_price),
    });
  } catch (err) {
    if (err.isValidation) {
      res.status(400).json({ error: err.message });
      return;
    }
    console.error(err);
    res.status(500).json({ error: `Server error: ${err.message}` });
  }
};
