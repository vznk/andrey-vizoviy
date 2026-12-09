# Коротка зведена таблиця з JSON-звіту Playwright: python3 tests/summary.py report.json
import json, re, sys
from collections import Counter
d = json.load(open(sys.argv[1]))
res = {'passed': [], 'failed': []}
def walk(s):
    for sp in s.get('specs', []):
        r = sp['tests'][0]['results'][-1]
        st = 'passed' if r['status'] == 'passed' else 'failed'
        msg = re.sub(r'\x1b\[[0-9;]*m', '', (r.get('error') or {}).get('message', '')).split('\n')
        res[st].append((sp['title'], ' | '.join(x.strip() for x in msg if x.strip())[:300]))
    for c in s.get('suites', []): walk(c)
for s in d['suites']: walk(s)
print(len(res['passed']), 'passed,', len(res['failed']), 'failed')
for t, m in res['failed']: print('✘', t, '::', m)
