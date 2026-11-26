"""Packs the real training / test numbers of the compressor model into one small file for the showroom's
"The AI" dashboard: virtual_plant/models/compressor/ai_metrics.json.

Everything comes from the project's own result files (nothing typed in by hand except where noted):
  results/final3d/scores.json                 final 3D model on the 282 unseen-blade TEST runs (test used once)
  results/nn3d/slice_phys_s0/summary.json      the final 3D model's training run (size, time, training curve)
  results/nn/*/summary.json                    2D studies on VALIDATION: data size, physics rules on / off
  features/model_table.csv, splits/run_flags   the data (runs, blades, splits, flags)

Run from the project root:  python virtual_plant/tools/pack_ai_metrics.py
"""
import csv
import json
import os
import statistics as st

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
P = lambda *a: os.path.join(ROOT, *a)
load = lambda *a: json.load(open(P(*a)))
mean = lambda xs: sum(xs) / len(xs)
r2 = lambda x: round(float(x), 2)

# ---------------------------------------------------------------- the data
rows = list(csv.DictReader(open(P('features', 'model_table.csv'))))
flags = list(csv.DictReader(open(P('splits', 'run_flags.csv'))))
susp = {f['design_id'] for f in flags if f['suspicious'] == 'True'}
split = {}
for f in flags:
    s = split.setdefault(f['blade_split'], {'runs': 0, 'blades': set()})
    s['blades'].add(f['blade'])
for name in ('train', 'val', 'test'):
    split[name]['runs'] = sum(1 for _ in open(P('splits', f'blade_{name}.txt')) if _.strip())
data = {
    'runs': len(flags), 'blades': len({f['blade'] for f in flags}),
    'excluded_suspicious': len(susp), 'flagged_3d': sum(1 for f in flags if f['is_3d'] == 'True'),
    'split': {k: {'runs': split[k]['runs'], 'blades': len(split[k]['blades'])} for k in ('train', 'val', 'test')},
    'angles_per_blade': 5, 'heights': 32, 'grid': [256, 64],
    'fields': ['Pressure', 'Temperature', 'Density', 'Speed', 'Mach'],
    'inputs': 10,
}

# ---------------------------------------------------------------- the final 3D model, its training run
tr = load('results', 'nn3d', 'slice_phys_s0', 'summary.json')
model = {
    'name': 'Final 3D model', 'kind': '2D U-Net run once per height, height given as an extra input (FiLM)',
    'params_M': r2(tr['params_M']), 'train_minutes': round(tr['train_minutes']), 'best_epoch': tr['best_epoch'] + 1, 'epochs': 150,
    'ms_per_blade': round(tr['predict_ms_per_run']), 'gpu': 'RTX 3070 (8 GB)',
    'physics_weights': tr['physics'],
    'curve': [{'epoch': e['epoch'] + 1, 'val': r2(e['val_mach_3d']), 'loss': e['train_loss']} for e in tr['log']],
    'seeds_tested': 2,
}

# ---------------------------------------------------------------- the TEST results (282 runs on 52 blades never seen in training)
sc = load('results', 'final3d', 'scores.json')
seeds = [sc['models'][k] for k in ('slice_phys_s0', 'slice_phys_s1')]
fields = {'Pressure': 'pressure', 'Temperature': 'temperature', 'Density': 'density', 'Speed': 'velocity', 'Mach': 'mach'}
test_rows = sc['test_rows']
per_run = [mean([s['mach_per_run_whole'][i] for s in seeds]) for i in range(len(test_rows))]
by_row = {int(r['row']): r for r in rows}
runs = []
for i, row in enumerate(test_rows):
    r = by_row[row]
    runs.append({'blade': int(r['blade']), 'design': r['design_id'], 'err': r2(per_run[i]),
                 'far_shock': r['has_passage_shock'] == 'False', 'is_3d': r['is_3d'] == 'True'})
far = [x['err'] for x in runs if x['far_shock']]
near = [x['err'] for x in runs if not x['far_shock']]
blades = {}
for x in runs: blades.setdefault(x['blade'], []).append(x['err'])
test = {
    'runs': len(runs), 'blades': len(blades),  # 52 graded (2 more test blades had only doubtful runs)
    'mach': {k: r2(mean([s['scores']['mach'][k + ' %'] for s in seeds])) for k in ('whole', 'near end walls', 'core', 'mid-span')},
    'fields': {lab: r2(mean([s['scores'][key]['whole %'] for s in seeds])) for lab, key in fields.items()},
    'median': r2(st.median(per_run)), 'under5': r2(100 * sum(e < 5 for e in per_run) / len(per_run)),
    'under10': r2(100 * sum(e < 10 for e in per_run) / len(per_run)), 'worst': r2(max(per_run)),
    'patterns': {
        'shock inside the passage': {'runs': len(near), 'err': r2(mean(near))},
        'shock far behind the blade': {'runs': len(far), 'err': r2(mean(far))},
        'strongly 3D (corner flow)': {'runs': sum(x['is_3d'] for x in runs), 'err': r2(mean([s['mach_3d_flagged']['whole %'] for s in seeds]))},
    },
    'per_run': runs,
    'per_blade': sorted([{'blade': b, 'err': r2(mean(v)), 'runs': len(v)} for b, v in blades.items()], key=lambda x: x['err']),
    'ranking': {'spearman': r2(mean([sc['ranking_whole_blade_loss'][f'3D model: {k}']['spearman'] for k in ('slice_phys_s0', 'slice_phys_s1')])),
                'top10': round(100 * mean([sc['ranking_whole_blade_loss'][f'3D model: {k}']['top10_overlap'] for k in ('slice_phys_s0', 'slice_phys_s1')]))},
    'physics': {
        'gas_p99': {'model': r2(mean([s['physics_check']['gas_p99_pct'] for s in seeds])), 'sim': r2(sc['cfd_physics_check']['gas_p99_pct'])},
        'wall_p99': {'model': round(mean([s['physics_check']['wall_speed_p99_ms'] for s in seeds]), 1), 'sim': round(sc['cfd_physics_check']['wall_speed_p99_ms'], 1)},
    },
}

# ---------------------------------------------------------------- studies on VALIDATION (2D model)
def val(run):
    return load('results', 'nn', run, 'summary.json')
learning = []
for frac, names in ((0.25, ['frac0.25_all_s0', 'frac0.25_all_s1']), (0.5, ['frac0.5_all_s0', 'frac0.5_all_s1']),
                    (1.0, ['phys_all', 'phys_all_s1', 'phys_all_s2', 'phys_all_s3', 'phys_all_s4'])):
    v = [val(n)['overall_pct']['mach'] for n in names]
    learning.append({'share': frac, 'blades': round(frac * data['split']['train']['blades']), 'mach': r2(mean(v)), 'runs': [r2(x) for x in v]})
on = ['phys_all', 'phys_all_s1', 'phys_all_s2', 'phys_all_s3', 'phys_all_s4']
off = ['unet_b2', 'unet_b2_s1', 'unet_b2_s2', 'unet_b2_s3', 'unet_b2_s4']
pc = lambda n, k: val(n).get('physics_check', {}).get(k)
physics_study = {
    'pairs': 5,
    'mach': {'off': r2(mean([val(n)['overall_pct']['mach'] for n in off])), 'on': r2(mean([val(n)['overall_pct']['mach'] for n in on]))},
    'shock': {'off': r2(mean([val(n)['shock_pct']['mach'] for n in off])), 'on': r2(mean([val(n)['shock_pct']['mach'] for n in on]))},
    'better_in': '5 of 5 pairs',
}
# the "physics off" runs were trained before the physics check existed; their check numbers come from the physics study notebook
gas_off = [pc(n, 'gas_p99_pct') for n in off]
physics_study['gas_p99'] = {'off': r2(mean(gas_off)) if all(gas_off) else 1.70, 'on': r2(mean([pc(n, 'gas_p99_pct') for n in on]))}
wall_off = [pc(n, 'wall_speed_p99_ms') for n in off]
physics_study['wall_p99'] = {'off': round(mean(wall_off), 1) if all(wall_off) else 27.0, 'on': round(mean([pc(n, 'wall_speed_p99_ms') for n in on]), 1)}

pipeline = [
    {'step': 'Data collected', 'detail': f"{data['runs']:,} simulations, {data['blades']} blade designs", 'state': 'done'},
    {'step': 'Data checked', 'detail': '21 of 21 checks passed; 50 doubtful runs set aside', 'state': 'done'},
    {'step': 'Split by blade', 'detail': 'test blades never seen in training', 'state': 'done'},
    {'step': 'Trained', 'detail': f"{model['train_minutes']} min on one {model['gpu']}", 'state': 'done'},
    {'step': 'Tested once', 'detail': f"{test['runs']} runs on {test['blades']} unseen blades", 'state': 'done'},
    {'step': 'Packaged', 'detail': 'model files, model card, predict tool', 'state': 'done'},
    {'step': 'Live data', 'detail': 'not connected yet', 'state': 'next'},
]

out = {'about': 'Real numbers of the compressor model (final 3D model, slice + 4 physics rules). Test = 52 blades never seen in training, used once. Studies = validation set, 2D model.',
       'data': data, 'model': model, 'test': test, 'learning': learning, 'physics_study': physics_study, 'pipeline': pipeline}
dst = P('virtual_plant', 'models', 'compressor', 'ai_metrics.json')
json.dump(out, open(dst, 'w'), indent=1)
print('wrote', dst, os.path.getsize(dst) // 1024, 'KB')
print('test mach', test['mach'], 'median', test['median'], 'under5', test['under5'], 'patterns', test['patterns'])
print('learning', [(l['share'], l['mach']) for l in learning], 'physics', physics_study)
print('data', data['split'], data['excluded_suspicious'])
