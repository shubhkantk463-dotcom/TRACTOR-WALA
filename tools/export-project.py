#!/usr/bin/env python3
"""
TRACTOR WALA — project data export (Supabase REST se)
पुराने प्रोजेक्ट का सारा डेटा निकालो → JSON + CSV (हर टेबल) → zip।

चलाना:
    python3 tools/export-project.py                       # config.js से (डिफ़ॉल्ट)
    python3 tools/export-project.py --url ... --key ... --out data-export.zip
"""
import argparse, csv, io, json, os, re, sys, urllib.error, urllib.request, zipfile

TABLES = [
    'tw_households', 'tw_members', 'tw_farmers', 'tw_seasons', 'tw_rates', 'tw_entries',
    'tw_payments', 'tw_payment_allocations', 'tw_openings', 'tw_expenses', 'tw_drivers',
    'tw_attendance', 'tw_salary_payments', 'tw_bookings', 'tw_settings', 'tw_rows',
]


def cfg_from_repo():
    p = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'config.js')
    if not os.path.exists(p):
        return None, None
    s = open(p, encoding='utf-8').read()
    m = re.search(r"url:\s*'([^']+)'", s)
    k = re.search(r"anonKey:\s*'([^']+)'", s)
    return (m.group(1) if m else None, k.group(1) if k else None)


def get_rows(url, key, table, page=500):
    rows, start = [], 0
    while True:
        req = urllib.request.Request(
            '%s/rest/v1/%s?select=*' % (url.rstrip('/'), table),
            headers={'apikey': key, 'Authorization': 'Bearer ' + key,
                     'Range': '%d-%d' % (start, start + page - 1)})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                body = r.read().decode('utf-8')
                content_range = r.headers.get('Content-Range', '')
        except urllib.error.HTTPError as e:
            msg = e.read().decode('utf-8', 'replace')[:200]
            return None, '%s: HTTP %s %s' % (table, e.code, msg)
        chunk = json.loads(body or '[]')
        rows.extend(chunk)
        if len(chunk) < page:
            break
        start += page
        if start > 200000:
            break
    return rows, None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--url')
    ap.add_argument('--key')
    ap.add_argument('--out', default='TRACTOR-WALA-data-export.zip')
    ap.add_argument('--dir', default=None, help='zip ke bajaye folder mein likho')
    a = ap.parse_args()
    url, key = a.url, a.key
    if not url or not key:
        url, key = cfg_from_repo()
    if not url or not key:
        print('URL/key chahiye: --url/--key do ya config.js bharo')
        return 2
    print('project:', url)
    data, errs, counts = {}, [], {}
    for t in TABLES:
        rows, err = get_rows(url, key, t)
        if err:
            errs.append(err); print('  ✗', err); continue
        data[t] = rows; counts[t] = len(rows)
        print('  ✓ %-22s %d rows' % (t, len(rows)))
    meta = {'source_url': url, 'exported_at': __import__('datetime').datetime.now().isoformat(),
            'counts': counts, 'errors': errs}
    payload = json.dumps({'meta': meta, 'tables': data}, ensure_ascii=False, indent=1)
    if a.dir:
        os.makedirs(a.dir, exist_ok=True)
        open(os.path.join(a.dir, 'TRACTOR-WALA-data.json'), 'w', encoding='utf-8').write(payload)
        for t, rows in data.items():
            if not rows:
                continue
            cols = []
            for r in rows:
                for kk in r.keys():
                    if kk not in cols:
                        cols.append(kk)
            with open(os.path.join(a.dir, t + '.csv'), 'w', encoding='utf-8', newline='') as f:
                w = csv.DictWriter(f, fieldnames=cols, extrasaction='ignore')
                w.writeheader()
                for r in rows:
                    w.writerow(r)
        print('folder:', a.dir)
        return 0
    zf = zipfile.ZipFile(a.out, 'w', zipfile.ZIP_DEFLATED)
    zf.writestr('TRACTOR-WALA-data.json', payload)
    for t, rows in data.items():
        if not rows:
            continue
        cols = []
        for r in rows:
            for kk in r.keys():
                if kk not in cols:
                    cols.append(kk)
        buf = io.StringIO()
        w = csv.DictWriter(buf, fieldnames=cols, extrasaction='ignore')
        w.writeheader()
        for r in rows:
            w.writerow(r)
        zf.writestr('csv/' + t + '.csv', '\ufeff' + buf.getvalue())
    zf.close()
    print('zip bana:', a.out, os.path.getsize(a.out), 'bytes')
    print('TOTAL rows:', sum(counts.values()))
    return 0


if __name__ == '__main__':
    sys.exit(main())
