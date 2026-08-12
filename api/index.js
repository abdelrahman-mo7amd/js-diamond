const { meta } = require('./_lib/model');

module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.status(200).json({
    status: 'online',
    model: meta.model_name,
    r2_score: meta.r2_score,
    mae: meta.mae_price,
    mape: meta.mape,
    trained_on: `${meta.training_rows.toLocaleString('en-US')} diamonds`,
    endpoints: ['/api/predict', '/api/options', '/api/health'],
  });
};
