const { meta } = require('./_lib/model');

module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.status(200).json({
    cut: meta.cut_options,
    color: meta.color_options,
    clarity: meta.clarity_options,
  });
};
