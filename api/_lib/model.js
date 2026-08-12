// Diamond price model — ported from the original Python/LightGBM pipeline.
//
// The gradient-boosted trees were trained in Python (see /training/main.ipynb
// in this repo for the original notebook). model-data.json is a flattened
// export of that booster's 500 trees (split features, thresholds, child
// pointers and leaf values) produced once, offline — nothing here calls out
// to Python at request time. This file just walks those trees, which is all
// LightGBM's own C++ predictor does under the hood.

const model = require('./model-data.json');
const meta = require('./metadata.json');

const FEATURE_ORDER = model.feature_order;

const REQUIRED_FIELDS = ['carat', 'cut', 'color', 'clarity', 'depth', 'table', 'x', 'y', 'z'];

function ordinalIndex(list, value) {
  return list.indexOf(value);
}

// Mirrors build_features() in the original Flask app: turns the 9 numbers
// and letters a person can type into the 13-column row the booster expects.
function buildFeatureRow(data) {
  const carat = Number(data.carat);
  const depth = Number(data.depth);
  const table = Number(data.table);
  const x = Number(data.x);
  const y = Number(data.y);
  const z = Number(data.z);
  const cut = String(data.cut).trim();
  const color = String(data.color).trim();
  const clarity = String(data.clarity).trim();

  const volume = x * y * z;
  const logCarat = Math.log1p(carat);
  const logVolume = Math.log1p(volume);
  const depthRatio = z / ((x + y) / 2 + 1e-9);

  const row = {
    'Carat(Weight_of_Daimond)': carat,
    log_carat: logCarat,
    Depth: depth,
    Table: table,
    'X(length)': x,
    'Y(width)': y,
    'Z(Depth)': z,
    volume,
    log_volume: logVolume,
    depth_ratio: depthRatio,
    cut_enc: ordinalIndex(meta.cut_enc_order, cut),
    color_enc: ordinalIndex(meta.color_enc_order, color),
    clarity_enc: ordinalIndex(meta.clarity_enc_order, clarity),
  };

  return FEATURE_ORDER.map((f) => row[f]);
}

// Walks every tree in the booster and sums each one's leaf contribution —
// exactly what LightGBM's Booster.predict() does for a GBDT regressor.
// The leaf values already have the per-tree learning rate baked in, so
// there's no extra shrinkage step here.
function predictRaw(features) {
  let total = 0;
  for (const t of model.trees) {
    if (t.leaf !== undefined) {
      total += t.leaf;
      continue;
    }
    let node = 0;
    while (node >= 0) {
      const f = t.sf[node];
      const thr = t.th[node];
      node = features[f] <= thr ? t.lc[node] : t.rc[node];
    }
    const leafIdx = -node - 1;
    total += t.lv[leafIdx];
  }
  return total;
}

function validate(data) {
  const missing = REQUIRED_FIELDS.filter(
    (f) => !(f in data) || data[f] === '' || data[f] === null || data[f] === undefined
  );
  if (missing.length) return `Missing fields: ${missing.join(', ')}`;

  const carat = Number(data.carat);
  if (!Number.isFinite(carat) || carat < 0.1 || carat > 10.0) {
    return 'Carat must be between 0.1 and 10.0';
  }

  const depth = Number(data.depth);
  if (!Number.isFinite(depth) || depth < 40.0 || depth > 85.0) {
    return 'Depth % must be between 40 and 85';
  }

  const table = Number(data.table);
  if (!Number.isFinite(table) || table < 40.0 || table > 100.0) {
    return 'Table % must be between 40 and 100';
  }

  for (const dim of ['x', 'y', 'z']) {
    const v = Number(data[dim]);
    if (!Number.isFinite(v) || v <= 0) return `${dim} must be greater than 0`;
  }

  if (!meta.cut_options.includes(data.cut)) {
    return `Invalid cut '${data.cut}'. Valid: ${meta.cut_options.join(', ')}`;
  }
  if (!meta.color_options.includes(data.color)) {
    return `Invalid color '${data.color}'. Valid: ${meta.color_options.join(', ')}`;
  }
  if (!meta.clarity_options.includes(data.clarity)) {
    return `Invalid clarity '${data.clarity}'. Valid: ${meta.clarity_options.join(', ')}`;
  }

  return null;
}

function predictPrice(data) {
  const err = validate(data);
  if (err) {
    const e = new Error(err);
    e.isValidation = true;
    throw e;
  }

  const featureRow = buildFeatureRow(data);
  const logPred = predictRaw(featureRow);
  const price = Math.expm1(logPred);
  const mae = meta.mae_price;

  return {
    price,
    priceLow: Math.max(0, price - mae),
    priceHigh: price + mae,
  };
}

module.exports = {
  predictPrice,
  validate,
  meta,
  REQUIRED_FIELDS,
};
