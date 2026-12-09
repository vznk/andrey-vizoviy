# Коротка зведена таблиця з JSON-звіту Playwright: python3 tests/summary.py report.json
import json, re, sys
from collections import Counter
d = json.load(open(sys.argv[1]))
res = {'passed': [], 'failed': [], 'skipped': []}
def walk(s):
    for sp in s.get('specs', []):
        t = sp['tests'][0]
        rs = t.get('results') or [{}]
        r = rs[-1]
        st = 'skipped' if t.get('status') == 'skipped' or r.get('status') == 'skipped' else ('passed' if r.get('status') == 'passed' else 'failed')
        msg = re.sub(r'\x1b\[[0-9;]*m', '', (r.get('error') or {}).get('message', '')).split('\n')
        res[st].append((sp['title'], ' | '.join(x.strip() for x in msg if x.strip())[:300]))
    for c in s.get('suites', []): walk(c)
for s in d['suites']: walk(s)
print(len(res['passed']), 'passed,', len(res['failed']), 'failed' + (f", {len(res['skipped'])} skipped" if res['skipped'] else ''))
for t, m in res['failed']: print('✘', t, '::', m)
