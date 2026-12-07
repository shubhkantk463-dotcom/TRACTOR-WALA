#!/usr/bin/env python3
"""
TRACTOR WALA — project migration (पुराना Supabase → आपका नया Supabase)

दो तरीका:
  1) सीधे:  --from-url ... --from-key ... --to-url ... --to-key ...
  2) फ़ाइल से:  --from-json data-export.json --to-url ... --to-key ...

सारी टेबल की पंक्तियाँ ID सहित कॉपी होती हैं (household_id वही रहता है), इसलिए
नए प्रोजेक्ट में ऐप का हिसाब ज्यों का त्यों चलेगा।

सुरक्षा: पहले --dry-run चलाएँ। पुराना प्रोजेक्ट कभी DELETE नहीं होता —
आप चाहें तो बाद में वहाँ से डेटा हटा सकते हैं (अपनी मर्ज़ी से)।
"""
import argparse, json, os, re, sys, urllib.error, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_project import TABLES, get_rows, cfg_from_repo  # noqa: E402

SKIP_DEFAULT = ['tw_members']

def target_household(url, key):
    """Target project ka घर (household_id) — anon se padh kar."""
    for t in ['tw_farmers', 'tw_rows', 'tw_entries']:
        req = urllib.request.Request(
            '%s/rest/v1/%s?select=household_id&limit=1' % (url.rstrip('/'), t),
            headers={'apikey': key, 'Authorization': 'Bearer ' + key})
        try:
            with urllib.request.urlopen(req, timeout=45) as r:
                d = json.loads(r.read().decode('utf-8') or '[]')
            if d and d[0].get('household_id'):
                return d[0]['household_id']
        except Exception:
            continue
    return None


def remap_household(url, key, tables, old_id, new_id):
    """Target project me rows ka household_id badal do (agar alag hai)."""
    changed = 0
    for t in tables:
        req = urllib.request.Request(
            '%s/rest/v1/%s?household_id=eq.%s' % (url.rstrip('/'), t, old_id),
            headers={'apikey': key, 'Authorization': 'Bearer ' + key})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                rows = json.loads(r.read().decode('utf-8') or '[]')
        except Exception:
            continue
        for row in rows:
            body = json.dumps({'household_id': new_id}).encode('utf-8')
            u = urllib.request.Request(
                '%s/rest/v1/%s?id=eq.%s' % (url.rstrip('/'), t, row['id']),
                data=body, method='PATCH',
                headers={'apikey': key, 'Authorization': 'Bearer ' + key,
                         'Content-Type': 'application/json'})
            try:
                with urllib.request.urlopen(u, timeout=60) as r:
                    r.read()
                changed += 1
            except Exception:
                pass
    return changed



def upsert(url, key, table, rows):
    """rows ko batch mein upsert karta hai (on_conflict=id)."""
    done, err = 0, None
    for i in range(0, len(rows), 200):
        batch = rows[i:i + 200]
        body = json.dumps(batch, ensure_ascii=False).encode('utf-8')
        req = urllib.request.Request(
            '%s/rest/v1/%s?on_conflict=id' % (url.rstrip('/'), table),
            data=body, method='POST',
            headers={'apikey': key, 'Authorization': 'Bearer ' + key,
                     'Content-Type': 'application/json', 'Prefer': 'resolution=merge-duplicates,return=minimal'})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                r.read()
            done += len(batch)
        except urllib.error.HTTPError as e:
            msg = e.read().decode('utf-8', 'replace')[:300]
            err = '%s: HTTP %s %s' % (table, e.code, msg)
            break
    return done, err


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--from-url'); ap.add_argument('--from-key')
    ap.add_argument('--from-json')
    ap.add_argument('--to-url'); ap.add_argument('--to-key')
    ap.add_argument('--tables', default=','.join(TABLES))
    ap.add_argument('--skip', default=','.join(SKIP_DEFAULT))
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--replace', action='store_true', help='target pehle se purana data ho to usse replace karo')
    a = ap.parse_args()

    if not a.to_url or not a.to_key:
        tu, tk = cfg_from_repo()
        a.to_url = a.to_url or tu
        a.to_key = a.to_key or tk
    if not a.to_url or not a.to_key:
        print('target URL/key chahiye (--to-url/--to-key)'); return 2

    tables = [t.strip() for t in a.tables.split(',') if t.strip()]
    skip = set(x.strip() for x in a.skip.split(',') if x.strip())

    # source data
    src = {}
    if a.from_json:
        d = json.load(open(a.from_json, encoding='utf-8'))
        src = d.get('tables', d)
        print('source: file', a.from_json)
    else:
        su, sk = a.from_url, a.from_key
        if not su or not sk:
            print('source URL/key chahiye ya --from-json'); return 2
        print('source project:', su)
        for t in tables:
            rows, err = get_rows(su, sk, t)
            if err:
                print('  ✗', err); continue
            src[t] = rows

    print('target project:', a.to_url)
    total = 0
    for t in tables:
        rows = src.get(t) or []
        if t in skip and rows:
            print('  – %-22s skip (default)' % t); continue
        if not rows:
            print('  · %-22s khaali' % t); continue
        if a.dry_run:
            print('  ~ %-22s %d rows (dry-run)' % (t, len(rows))); total += len(rows); continue
        if a.replace:
            ureq = urllib.request.Request('%s/rest/v1/%s?id=gt.0' % (a.to_url.rstrip('/'), t),
                                          method='DELETE',
                                          headers={'apikey': a.to_key, 'Authorization': 'Bearer ' + a.to_key})
            try:
                with urllib.request.urlopen(ureq, timeout=60) as r:
                    r.read()
            except urllib.error.HTTPError as e:
                print('  ! replace delete nahi hua (%s) — insert/upsert se aage badh raha hoon' % e.code)
        done, err = upsert(a.to_url, a.to_key, t, rows)
        if err:
            print('  ✗ %-22s %s' % (t, err)); continue
        print('  ✓ %-22s %d/%d rows' % (t, done, len(rows)))
        total += done
    if not a.dry_run and total:
        # घर (household) ID match — naye project me rows turant dikhein
        src_h = None
        for t in tables:
            rows = src.get(t) or []
            if rows and rows[0].get('household_id'):
                src_h = rows[0]['household_id']; break
        tgt_h = target_household(a.to_url, a.to_key)
        print('घर: source=%s target=%s' % (src_h, tgt_h))
        if src_h and tgt_h and src_h != tgt_h:
            n = remap_household(a.to_url, a.to_key, tables, src_h, tgt_h)
            print('  household_id सही किया:', n, 'rows')
        elif src_h and tgt_h:
            print('  household_id पहले से मेल खाती है ✅')
    print('TOTAL migrated rows:', total)
    return 0


if __name__ == '__main__':
    sys.exit(main())
