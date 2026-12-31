"""Builds the models: python tools/models/build.py [names...]. Needs the bpy package (Blender as a module)."""
import inspect, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
MODULES = ['launchers', 'armour', 'aircraft', 'special', 'ships', 'monuments']
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/models/units')
NAMES = {
    'launchers': ['pinaka', 'akash', 'mrsam', 'brahmos_tel', 'pralay', 'prithvi', 'agni_p', 'agni_1', 'shaurya', 'spyder', 'smerch',
                  'hq19', 'hq16', 'a100', 'nasr', 'babur', 'fatah4', 'shaheen1', 'ghaznavi', 'abdali', 'shaheen3'],
}
# Flying models carry a word that the game knows as airborne (AIRBORNE_MODELS), so that no shadow is painted under them.
FILES = {'babur': 'babur_tel', 'heron': 'heron_mq1', 'akinci': 'akinci_reaper', 'erieye': 'erieye_awacs', 'netra': 'netra_awacs',
         'prachand': 'prachand_tiger', 'dhruv': 'dhruv_mi8', 'ah1f': 'cobra_tiger', 'ch47': 'chinook_mi8',
         'hava_soj': 'hava_soj_awacs', 'global_elint': 'global_elint_awacs', 'falcon20': 'falcon20_awacs', 'y8ew': 'y8ew_awacs', 'kj500': 'kj500_awacs',
         'shahpar2': 'shahpar2_mq1', 'shahpar3': 'shahpar3_mq1', 'ch4': 'ch4_mq1', 'mq9b': 'mq9b_reaper', 'hermes900': 'hermes900_mq1', 'yiha3': 'yiha3_harop'}

for mod in MODULES:
    try:
        m = __import__(mod)
    except ModuleNotFoundError:
        continue
    for n in getattr(m, 'NAMES', NAMES.get(mod, [])):
        if len(sys.argv) > 1 and n not in sys.argv[1:]:
            continue
        kit.reset()
        opts = getattr(m, n)() or {}
        kit.finish(os.path.abspath(os.path.join(OUT, '../monuments' if mod == 'monuments' else '', FILES.get(n, n) + '.glb')), opts, **opts.pop('finish', {}))
