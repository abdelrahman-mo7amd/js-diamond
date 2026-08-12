# Diamond Appraisal Co.

A diamond price predictor: enter the 4Cs and a stone's proportions, get a
modeled market estimate. This is a full rewrite of the original
Flask + scikit-learn project into **plain JavaScript**, so the whole thing
— frontend and API — deploys to [Vercel](https://vercel.com) with zero
Python, zero build step, and zero external dependencies at runtime.

**[Live demo →](#)** *(deploy it yourself, see below)*

## What changed from the Python version

The original project ran a scikit-learn `LGBMRegressor` behind a Flask API
(`api/app.py`), called from a static HTML/JS frontend. That meant deploying
a Python process (or a Docker image, per the old `Dockerfile`/`Procfile`)
alongside the static site.

This version ports the *trained model itself* to JavaScript, not just the
API shape:

- The booster's 500 trees were exported from the trained `.pkl` into a flat
  JSON structure (`api/_lib/model-data.json`) — split features, thresholds,
  child pointers, and leaf values.
- `api/_lib/model.js` is a from-scratch JS re-implementation of LightGBM's
  own prediction algorithm: walk each tree from the root, comparing a
  feature value to a threshold at each node, and sum the leaf values you
  land on. That's genuinely all `Booster.predict()` does for a trained GBDT
  — there's no approximation here.
- Feature engineering (log/volume/depth-ratio features, ordinal encoding of
  cut/color/clarity) was ported line-for-line from `build_features()` in
  the old `app.py`.
- The port was checked against the original Python pipeline on 500 random
  training rows before anything else was built on top of it — same inputs
  in, identical raw predictions out (see `training/export_model.py`'s
  docstring for how to re-verify this yourself after a retrain).

The result: no cold-start Python runtime, no `requirements.txt`, nothing to
containerize. `npm install` has nothing to install — the API routes are
dependency-free Node functions.

## Project layout

```
.
├── index.html          Static frontend (served from the project root)
├── style.css
├── app.js
├── api/
│   ├── predict.js      POST /api/predict  → { "Predicted Price": ..., ... }
│   ├── options.js      GET  /api/options  → valid cut/color/clarity values
│   ├── health.js       GET  /api/health   → { "status": "ok" }
│   ├── index.js         GET  /api          → model info / endpoint list
│   └── _lib/
│       ├── model.js         feature engineering + tree inference
│       ├── model-data.json  the 500-tree booster, flattened to JSON
│       └── metadata.json    valid grade options, R², MAE, feature order
├── training/            Not deployed — kept for provenance / retraining
│   ├── main.ipynb              the original training notebook
│   ├── Diamond Price Prediction.csv
│   ├── export_model.py         regenerates api/_lib/model-data.json
│   └── model/                  the original .pkl artifacts
└── vercel.json
```

## Run it locally

No dependencies to install for the app itself. If you have the
[Vercel CLI](https://vercel.com/docs/cli), it'll run the static site and
the `/api` functions together exactly as Vercel would:

```bash
npx vercel dev
```

Then open the URL it prints (typically `http://localhost:3000`).

## Deploy to Vercel

```bash
npx vercel        # first deploy, follow the prompts
npx vercel --prod # promote to production
```

Or connect the repo at [vercel.com/new](https://vercel.com/new) — Vercel's
zero-config detection will serve `index.html`/`style.css`/`app.js` as
static files and everything in `api/` as serverless functions
automatically. No environment variables or build settings are required.

## API

All endpoints live under `/api`.

**`POST /api/predict`**

```jsonc
// request body
{
  "carat": 1.0, "cut": "Ideal", "color": "E", "clarity": "VVS1",
  "depth": 61.5, "table": 55.0, "x": 6.43, "y": 6.40, "z": 4.00
}
```

```jsonc
// response
{
  "Predicted Price": 11028,
  "Price (low)": 10771,
  "Price (high)": 11286,
  "Model": "LightGBM",
  "R2 Score": 0.9931,
  "MAPE": 6.02,
  "MAE": 257
}
```

`carat` must be 0.1–10.0, `depth` 40–85, `table` 40–100, and `cut`/`color`/
`clarity` must be one of the values returned by `GET /api/options`.

## Retraining

If you retrain the model in `training/main.ipynb` and save a new
`diamond_model.pkl`, regenerate the JS-facing model data with:

```bash
cd training
pip install lightgbm scikit-learn joblib
python export_model.py
```

That overwrites `api/_lib/model-data.json` — no other files need to change.

## Notes

- The model reports **R² 0.993 / MAE ≈ $257 / MAPE ≈ 6%** on its held-out
  test set (43,152 training rows, 10,788 test rows) — see
  `api/_lib/metadata.json`. Treat its output as a starting point for
  negotiation, not a certified appraisal.
- The original Python project (`api/app.py`, Flask, `requirements.txt`,
  `Procfile`, `Dockerfile`) is no longer part of this repo — this rewrite
  replaces it rather than sitting alongside it. Pull it from your git
  history if you need it back.
