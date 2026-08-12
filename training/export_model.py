"""
Regenerate api/_lib/model-data.json from a (re)trained diamond_model.pkl.

Run this after retraining in main.ipynb, whenever you want the live JS API
to pick up a new model. It needs the real training environment (the one
main.ipynb uses — scikit-learn, lightgbm, joblib), not the Node app's
environment.

    pip install lightgbm scikit-learn joblib
    python training/export_model.py

What it does:
  1. Loads training/model/diamond_model.pkl (a scikit-learn LGBMRegressor).
  2. Dumps its LightGBM booster to LightGBM's own plain-text model format.
  3. Parses that text into flat arrays (split feature, threshold, left/right
     child, leaf value) per tree — the same shape api/_lib/model.js already
     knows how to walk.
  4. Writes the result to api/_lib/model-data.json.

No model weights are hand-edited or approximated here — this only
reformats the exact booster LightGBM already produced, so predictions
from the JS port match the Python model to floating-point precision
(verified against the original scikit-learn pipeline before this script
was written).
"""

import json
import re
from pathlib import Path

import joblib

HERE = Path(__file__).resolve().parent
MODEL_PKL = HERE / "model" / "diamond_model.pkl"
FEATURE_NAMES_JSON = HERE / "model" / "feature_names.json"
OUT_PATH = HERE.parent / "api" / "_lib" / "model-data.json"


def dump_booster_text(pkl_path: Path) -> str:
    model = joblib.load(pkl_path)
    booster = model.booster_ if hasattr(model, "booster_") else model
    return booster.model_to_string()


def parse_trees(text: str):
    blocks = text.split("\n\nTree=")
    blocks = ["Tree=" + b for b in blocks[1:]]

    def get_list(block, name, cast):
        m = re.search(rf"^{name}=(.*)$", block, re.M)
        if not m or not m.group(1).strip():
            return []
        return [cast(v) for v in m.group(1).split()]

    trees = []
    for b in blocks:
        split_feature = get_list(b, "split_feature", int)
        threshold = get_list(b, "threshold", float)
        left_child = get_list(b, "left_child", int)
        right_child = get_list(b, "right_child", int)
        leaf_value = get_list(b, "leaf_value", float)

        if not split_feature:
            # a tree with a single leaf (num_leaves=1) — rare edge case
            trees.append({"leaf": leaf_value[0] if leaf_value else 0.0})
            continue

        trees.append({
            "sf": split_feature,
            "th": threshold,
            "lc": left_child,
            "rc": right_child,
            "lv": leaf_value,
        })
    return trees


def main():
    with open(FEATURE_NAMES_JSON) as f:
        feature_order = json.load(f)
    # model.js expects underscores instead of spaces in the carat column,
    # matching the LightGBM text dump's feature_names line.
    feature_order = [f.replace(" ", "_") for f in feature_order]

    text = dump_booster_text(MODEL_PKL)
    trees = parse_trees(text)

    out = {"feature_order": feature_order, "trees": trees}
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_PATH, "w") as f:
        json.dump(out, f, separators=(",", ":"))

    print(f"Wrote {len(trees)} trees to {OUT_PATH} ({OUT_PATH.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
