"""Pack the team's final 3D compressor-blade model for the virtual plant, so the plant can run it in the browser.

    python virtual_plant/tools/pack_compressor.py          (from the project folder; needs models/ and features/)

Writes virtual_plant/models/compressor/:
    blade_model.onnx   the frozen final 3D model (slice U-Net + 4 physics rules, models/unet3d_slice_physics.pt), weights stored
                       at half precision (half the size) and turned back to full precision when the page loads it
    blades.json        for each compressor in the plant: its blade (a real unseen TEST blade), shape numbers, the conditions it
                       was simulated at, input scaling, and the performance numbers of the scalar model on a fine grid
    blades.bin         the blade maps the model reads (float16) and the grid coordinates used to draw the passage (float32)

Same inputs and scaling as bladenet_pinn/predict.py; the check at the end runs the packed ONNX file and PyTorch on the same blade.
"""
import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / "virtual_plant" / "models" / "compressor"
OUT.mkdir(parents=True, exist_ok=True)
sys.path.insert(0, str(ROOT / "bladenet_pinn"))

import onnx  # noqa: E402
import torch  # noqa: E402
from onnx import helper, numpy_helper, TensorProto  # noqa: E402
from predict import Surrogate, Blade, GEOM_MAPS  # noqa: E402

# the machines in the plant that carry the compressor model, and the unseen test blade each one uses
# (the five demo designs: error rank 20-80th percentile, passage shock, >= 5 simulated angles)
MACHINES = [("C-101", 394), ("C-102", 115), ("C-103", 121), ("K-101", 383), ("K-102", 140)]

S = Surrogate(device="cpu")
man, norm = S.man, S.norm

# ---- 1. model -> ONNX, weights at half precision + a Cast node each (ONNX Runtime folds them away at load)
src = ROOT / "presentation" / "demo" / "slice3d.onnx"
if not src.exists():
    torch.onnx.export(S.net3d, (torch.randn(2, 6, 256, 64), torch.randn(2, 11)), str(src), input_names=["maps", "cond"],
                      output_names=["fields"], opset_version=17, dynamic_axes={"maps": {0: "n"}, "cond": {0: "n"}, "fields": {0: "n"}}, dynamo=False)
m = onnx.load(str(src))
casts, keep = [], []
for t in m.graph.initializer:
    w = numpy_helper.to_array(t)
    if w.dtype == np.float32 and w.size > 64:
        keep.append(numpy_helper.from_array(w.astype(np.float16), t.name + "_h"))
        casts.append(helper.make_node("Cast", [t.name + "_h"], [t.name], to=TensorProto.FLOAT))
    else:
        keep.append(t)
del m.graph.initializer[:]
m.graph.initializer.extend(keep)
nodes = list(m.graph.node)
del m.graph.node[:]
m.graph.node.extend(casts + nodes)
onnx.checker.check_model(m)
onnx.save(m, str(OUT / "blade_model.onnx"))

# ---- 2. blades
import pandas as pd  # noqa: E402
t = pd.read_csv(ROOT / "features" / "model_table.csv")
blob = bytearray()


def put(a, dtype):
    a = np.ascontiguousarray(np.asarray(a, dtype))
    off = len(blob); blob.extend(a.tobytes())
    while len(blob) % 4: blob.append(0)
    return {"off": off, "len": int(a.size), "dtype": np.dtype(dtype).name}


p_lo, p_hi = man["input_ranges_train"]["outlet_static_pressure_p2"]
P_GRID = np.round(np.linspace(np.floor(p_lo / 1000) * 1000, np.ceil(p_hi / 1000) * 1000, 36))
blades = []
for mid, bid in MACHINES:
    bl = Blade.from_dataset(bid)
    runs = t[t.blade == bid].sort_values("inlet_angle_deg")
    assert (runs.blade_split == "test").all()
    angles = runs.inlet_angle_deg.to_numpy()
    a_grid = np.round(np.arange(angles.min() - 3, angles.max() + 3 + 1e-6, 0.25), 2)
    _, maps, _ = S._inputs(bl, angles[len(angles) // 2], runs.outlet_static_pressure_p2.iloc[0])
    # performance numbers of the scalar model on a fine grid of (inlet angle, exit pressure); the page interpolates
    X = []
    for a in a_grid:
        for p in P_GRID:
            x, _, c = S._inputs(bl, a, p)
            X.append(c[0].numpy())
    perf = S.gp.predict(np.array(X, np.float64)).reshape(len(a_grid), len(P_GRID), -1)
    s = bl.shape
    blades.append({
        "machine": mid, "blade": bid, "pitch": float(s["pitch"]),
        "shape": {k: float(s[k]) for k in ["stagger_deg", "max_thickness", "max_thickness_pos", "max_camber", "max_camber_pos", "pitch", "solidity"]},
        "bladeInletAngle": float(s["blade_inlet_angle_deg"]),
        "simAngles": angles.round(2).tolist(), "simPressure": float(runs.outlet_static_pressure_p2.iloc[0]),
        "start": {"angle": float(angles[len(angles) // 2]), "pressure": float(runs.outlet_static_pressure_p2.iloc[0])},
        "maps": put(maps[0].numpy(), np.float16),
        "coords": put(bl.coords_yz, np.float32),
        "wall": put(bl.maps["wall_mask"] > 0.5, np.uint8),
        "perf": {"angles": a_grid.tolist(), "pressures": P_GRID.tolist(), "values": put(perf, np.float32)},
    })

meta = {
    "about": "Final 3D compressor-blade model (slice U-Net + 4 physics rules) of the BladeNet surrogate project. Blades are unseen TEST blades.",
    "inputs": man["inputs"], "table": {k: norm["table"][k] for k in man["inputs"]}, "ranges": man["input_ranges_train"],
    "outMean": man["model_3d"]["norm_mean"], "outStd": man["model_3d"]["norm_std"], "fields": man["fields"],
    "targets": man["targets"], "farShockLimit": man["far_shock_limit"], "heights": 32,
    "testError": man["model_3d"]["test_mach_error_pct"], "testError2d": man["model_2d"]["test_mach_error_pct"],
    "nTrainRuns": man["n_train_runs"], "grid": [256, 64], "bladeCols": None, "blades": blades,
}
(OUT / "blades.json").write_text(json.dumps(meta), encoding="utf-8")
(OUT / "blades.bin").write_bytes(bytes(blob))

# ---- 3. check: packed ONNX vs PyTorch on the first blade at its starting conditions (all 32 heights)
import onnxruntime as ort  # noqa: E402
b0 = blades[0]; bl = Blade.from_dataset(b0["blade"])
x, maps, cond = S._inputs(bl, b0["start"]["angle"], b0["start"]["pressure"])
h = torch.linspace(-1, 1, 32)[:, None]
feed = {"maps": maps.expand(32, -1, -1, -1).numpy(), "cond": torch.cat([cond.expand(32, -1), h], 1).numpy()}
got = ort.InferenceSession(str(OUT / "blade_model.onnx"), providers=["CPUExecutionProvider"]).run(None, feed)[0]
with torch.no_grad():
    ref = S.net3d(torch.from_numpy(feed["maps"]), torch.from_numpy(feed["cond"])).numpy()
sm = man["model_3d"]["norm_std"][4]
print(f"-> {OUT}: blade_model.onnx {(OUT / 'blade_model.onnx').stat().st_size / 1e6:.1f} MB, blades.bin {len(blob) / 1e6:.2f} MB")
print(f"half-precision weights vs PyTorch: largest Mach difference {np.abs(got - ref)[:, 4].max() * sm:.4f}, typical {np.abs(got - ref)[:, 4].mean() * sm:.5f}")
