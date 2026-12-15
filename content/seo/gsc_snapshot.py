#!/usr/bin/env python3
"""
Instantané hebdomadaire Google Search Console pour tablurio.com (gratuit, lecture seule).

- API officielle Search Console (searchanalytics.query), compte de service Google, portée webmasters.readonly.
- Données définitives uniquement (dataState=final, fin de fenêtre = aujourd'hui - 3 jours).
- Fenêtres adaptées à l'âge du domaine : 28 j si >= 56 j de données, sinon 14 j, sinon 7 j.
- Cache : si l'instantané de la même date de fin existe déjà, aucune requête n'est faite.
- Sorties dans OUT_DIR : snapshots/<fin>.json (brut, historique) et latest.md (résumé lisible par l'agent SEO).

Variables d'environnement :
  GSC_SERVICE_ACCOUNT_JSON  contenu JSON de la clé du compte de service (secret GitHub, jamais dans un dépôt)
  GSC_SITE_URL              propriété Search Console (défaut : sc-domain:tablurio.com)
  OUT_DIR                   dossier de sortie (défaut : ./gsc)
  GSC_FAKE_DATA             chemin d'un JSON de test : remplace l'API (tests hors ligne)
"""
import json
import os
import sys
from datetime import date, timedelta

SITE = os.environ.get('GSC_SITE_URL', 'sc-domain:tablurio.com')
OUT = os.environ.get('OUT_DIR', 'gsc')
SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly'
ROW_LIMIT = 5000


def client():
    """Fonction query(body) -> rows. API réelle, ou fichier de test."""
    fake = os.environ.get('GSC_FAKE_DATA')
    if fake:
        data = json.load(open(fake))
        return lambda body: fake_query(data, body)
    from google.auth.transport.requests import AuthorizedSession
    if os.environ.get('GSC_REFRESH_TOKEN'):
        # Plan B : accès en lecture seule avec le compte Google du propriétaire (jeton OAuth), quand Search Console
        # refuse d'ajouter le compte de service (« adresse e-mail introuvable »).
        from google.oauth2.credentials import Credentials
        info = {'client_email': 'compte Google du propriétaire (OAuth)'}
        creds = Credentials(None, refresh_token=os.environ['GSC_REFRESH_TOKEN'], token_uri='https://oauth2.googleapis.com/token',
                            client_id=os.environ['GSC_CLIENT_ID'], client_secret=os.environ['GSC_CLIENT_SECRET'], scopes=[SCOPE])
    else:
        from google.oauth2 import service_account
        info = json.loads(os.environ['GSC_SERVICE_ACCOUNT_JSON'])
        creds = service_account.Credentials.from_service_account_info(info, scopes=[SCOPE])
    session = AuthorizedSession(creds)
    from urllib.parse import quote
    # La propriété peut être de type Domaine (sc-domain:) ou Préfixe d'URL : on essaie les formats courants
    # et on garde le premier auquel le compte de service a accès.
    global SITE
    candidates = [SITE] + [c for c in ('sc-domain:tablurio.com', 'https://tablurio.com/', 'https://www.tablurio.com/', 'http://tablurio.com/') if c != SITE]
    url = None
    for candidate in candidates:
        test = f'https://searchconsole.googleapis.com/webmasters/v3/sites/{quote(candidate, safe="")}/searchAnalytics/query'
        r = session.post(test, json={'startDate': str(date.today() - timedelta(days=10)), 'endDate': str(date.today() - timedelta(days=3)), 'rowLimit': 1}, timeout=60)
        if r.status_code == 200:
            SITE, url = candidate, test
            print(f'Propriété Search Console utilisée : {SITE}')
            break
        print(f'{candidate} : HTTP {r.status_code}')
    if not url:
        seen = session.get('https://searchconsole.googleapis.com/webmasters/v3/sites', timeout=60)
        sites = [x.get('siteUrl') for x in (seen.json().get('siteEntry') or [])] if seen.status_code == 200 else []
        print(f"Compte de service : {info.get('client_email')} ; propriétés visibles : {sites or 'aucune'}")
        sys.exit('Le compte de service n\'a accès à aucune propriété tablurio.com. Dans Search Console → Paramètres → '
                 'Utilisateurs et autorisations, ajoute son adresse e-mail (…iam.gserviceaccount.com) avec l\'accès « limité ». '
                 'Google peut mettre quelques minutes à prendre l\'invitation en compte.')

    def query(body):
        rows, start = [], 0
        while True:
            r = session.post(url, json={**body, 'rowLimit': ROW_LIMIT, 'startRow': start, 'dataState': 'final'}, timeout=60)
            if r.status_code != 200:
                sys.exit(f'Search Console a répondu {r.status_code} : {r.text[:400]}')
            page = r.json().get('rows', [])
            rows += page
            if len(page) < ROW_LIMIT:
                return rows
            start += ROW_LIMIT
    return query


def fake_query(data, body):
    """Agrège des lignes brutes {date,page,query,country,device,clicks,impressions,position} comme le ferait l'API."""
    dims = body.get('dimensions', [])
    lo, hi = body['startDate'], body['endDate']
    acc = {}
    for r in data['rows']:
        if not lo <= r['date'] <= hi:
            continue
        key = tuple(r[d] for d in dims)
        a = acc.setdefault(key, [0, 0, 0.0])
        a[0] += r['clicks']; a[1] += r['impressions']; a[2] += r['position'] * r['impressions']
    return [{'keys': list(k), 'clicks': c, 'impressions': i, 'ctr': c / i if i else 0, 'position': p / i if i else 0}
            for k, (c, i, p) in acc.items()]


def rows_to_dict(rows, dims):
    out = {}
    for r in rows:
        out['|'.join(r['keys'])] = {'clicks': r['clicks'], 'impressions': r['impressions'],
                                    'ctr': round(r.get('ctr', 0), 4), 'position': round(r.get('position', 0), 1)}
    return out


def windows(query, today):
    end = today - timedelta(days=3)
    days = query({'startDate': str(end - timedelta(days=89)), 'endDate': str(end), 'dimensions': ['date']})
    seen = sorted(r['keys'][0] for r in days if r['impressions'] > 0)
    first = date.fromisoformat(seen[0]) if seen else end
    span = (end - first).days + 1
    size = 28 if span >= 56 else 14 if span >= 28 else 7
    cur = (end - timedelta(days=size - 1), end)
    prev = (cur[0] - timedelta(days=size), cur[0] - timedelta(days=1))
    return {'size': size, 'span_days': span, 'first_day': str(first),
            'current': [str(cur[0]), str(cur[1])], 'previous': [str(prev[0]), str(prev[1])],
            'daily': {r['keys'][0]: {'clicks': r['clicks'], 'impressions': r['impressions']} for r in days}}


def collect(query, win):
    out = {}
    for name, (lo, hi) in (('current', win['current']), ('previous', win['previous'])):
        part = {}
        for label, dims in (('totals', []), ('query', ['query']), ('page', ['page']), ('page_query', ['page', 'query']),
                            ('country', ['country']), ('device', ['device'])):
            rows = query({'startDate': lo, 'endDate': hi, 'dimensions': dims})
            part[label] = rows_to_dict(rows, dims) if dims else (rows[0] if rows else {'clicks': 0, 'impressions': 0, 'ctr': 0, 'position': 0})
        out[name] = part
    return out


def pct(a, b):
    return '—' if not b else f'{(a - b) / b * 100:+.0f} %'


def lang_of(url):
    return 'EN' if '/en' in url.split('tablurio.com', 1)[-1][:4] else 'FR'


def summary(snap):
    w, cur, prev = snap['windows'], snap['data']['current'], snap['data']['previous']
    L = [f"# Search Console — semaine du {snap['generated_on']}", '',
         f"Données définitives. Fenêtre de {w['size']} jours : {w['current'][0]} → {w['current'][1]}, comparée à {w['previous'][0]} → {w['previous'][1]}. "
         f"Domaine visible depuis le {w['first_day']} ({w['span_days']} jours de données).", '']
    t, p = cur['totals'], prev['totals']
    L += ['## Totaux', '| KPI | Avant | Maintenant | Évolution |', '|---|---|---|---|',
          f"| Impressions | {p['impressions']} | {t['impressions']} | {pct(t['impressions'], p['impressions'])} |",
          f"| Clics | {p['clicks']} | {t['clicks']} | {pct(t['clicks'], p['clicks'])} |",
          f"| CTR | {p.get('ctr', 0) * 100:.1f} % | {t.get('ctr', 0) * 100:.1f} % | |",
          f"| Position moyenne | {p.get('position', 0):.1f} | {t.get('position', 0):.1f} | |", '']
    # FR / EN
    split = {}
    for part, data in (('prev', prev['page']), ('cur', cur['page'])):
        for url, v in data.items():
            s = split.setdefault(lang_of(url), {'prev': [0, 0], 'cur': [0, 0]})
            s[part][0] += v['impressions']; s[part][1] += v['clicks']
    L += ['## Français / anglais (par URL)', '| Langue | Impressions avant → maintenant | Clics avant → maintenant |', '|---|---|---|']
    L += [f"| {k} | {v['prev'][0]} → {v['cur'][0]} ({pct(v['cur'][0], v['prev'][0])}) | {v['prev'][1]} → {v['cur'][1]} |" for k, v in sorted(split.items())]
    L.append('')
    # Pages
    pages = sorted(set(cur['page']) | set(prev['page']), key=lambda u: -(cur['page'].get(u, {}).get('impressions', 0)))
    L += ['## Pages', '| Page | Impr. avant → maint. | Clics avant → maint. | Position avant → maint. |', '|---|---|---|---|']
    for u in pages[:25]:
        a, b = prev['page'].get(u, {}), cur['page'].get(u, {})
        L.append(f"| {u.replace('https://tablurio.com', '') or '/'} | {a.get('impressions', 0)} → {b.get('impressions', 0)} | {a.get('clicks', 0)} → {b.get('clicks', 0)} | {a.get('position', '—')} → {b.get('position', '—')} |")
    L.append('')
    # Opportunités : requêtes en position 4–20 avec des impressions, et la page qui se positionne.
    best_page = {}
    for key, v in cur['page_query'].items():
        page, q = key.split('|', 1)
        if q not in best_page or v['impressions'] > best_page[q][1]['impressions']:
            best_page[q] = (page, v)
    opp = [(q, v) for q, v in cur['query'].items() if 4 <= v['position'] <= 20 and v['impressions'] >= 3]
    opp.sort(key=lambda x: -x[1]['impressions'])
    L += ['## Opportunités (position 4 à 20, au moins 3 impressions)', '| Requête | Impr. | Clics | Position | Page |', '|---|---|---|---|---|']
    L += [f"| {q} | {v['impressions']} | {v['clicks']} | {v['position']} | {best_page.get(q, ('?',))[0].replace('https://tablurio.com', '')} |" for q, v in opp[:30]]
    L.append('')
    # Cannibalisation : une requête qui fait apparaître plusieurs pages.
    by_query = {}
    for key, v in cur['page_query'].items():
        page, q = key.split('|', 1)
        if v['impressions'] >= 2:
            by_query.setdefault(q, []).append((page.replace('https://tablurio.com', ''), v['impressions'], v['position']))
    multi = sorted(((q, ps) for q, ps in by_query.items() if len(ps) > 1), key=lambda x: -sum(p[1] for p in x[1]))
    L += ['## Requêtes partagées entre plusieurs pages (risque de cannibalisation)']
    L += [f"- {q} : " + ', '.join(f'{p} ({i} impr., pos. {pos})' for p, i, pos in ps) for q, ps in multi[:15]] or ['- Aucune']
    L.append('')
    # Émergentes / perdues / en baisse
    new = sorted(((q, v) for q, v in cur['query'].items() if q not in prev['query'] and v['impressions'] >= 2), key=lambda x: -x[1]['impressions'])
    lost = sorted(((q, v) for q, v in prev['query'].items() if q not in cur['query'] and v['impressions'] >= 3), key=lambda x: -x[1]['impressions'])
    down = sorted(((q, prev['query'][q], v) for q, v in cur['query'].items() if q in prev['query'] and prev['query'][q]['impressions'] >= 5
                   and v['impressions'] < prev['query'][q]['impressions'] * 0.6), key=lambda x: x[2]['impressions'] - x[1]['impressions'])
    L += ['## Requêtes émergentes'] + ([f"- {q} : {v['impressions']} impr., pos. {v['position']}" for q, v in new[:20]] or ['- Aucune']) + ['']
    L += ['## Requêtes en baisse'] + ([f"- {q} : {a['impressions']} → {b['impressions']} impr., pos. {a['position']} → {b['position']}" for q, a, b in down[:20]] or ['- Aucune']) + ['']
    L += ['## Requêtes disparues (aucune impression sur la fenêtre)'] + ([f"- {q} : {v['impressions']} impr. avant, pos. {v['position']}" for q, v in lost[:20]] or ['- Aucune']) + ['']
    # Pays / appareils
    L += ['## Pays (impressions avant → maintenant)']
    countries = sorted(set(cur['country']) | set(prev['country']), key=lambda c: -cur['country'].get(c, {}).get('impressions', 0))
    L += [f"- {c.upper()} : {prev['country'].get(c, {}).get('impressions', 0)} → {cur['country'].get(c, {}).get('impressions', 0)}" for c in countries[:10]]
    L += ['', '## Appareils (impressions avant → maintenant)']
    L += [f"- {d} : {prev['device'].get(d, {}).get('impressions', 0)} → {cur['device'].get(d, {}).get('impressions', 0)}" for d in sorted(set(cur['device']) | set(prev['device']))]
    L += ['', 'Rappels : une requête sans impression n’est pas forcément désindexée ; une baisse de quelques jours n’est pas un signal. '
               'Les données de conversion sont dans l’admin (onglet Tunnel → Pages SEO), pas ici.', '']
    return '\n'.join(L)


def main():
    today = date.fromisoformat(os.environ['GSC_TODAY']) if os.environ.get('GSC_TODAY') else date.today()
    end = str(today - timedelta(days=3))
    os.makedirs(os.path.join(OUT, 'snapshots'), exist_ok=True)
    path = os.path.join(OUT, 'snapshots', f'{end}.json')
    if os.path.exists(path):
        print(f'Instantané {end} déjà présent : aucune requête (cache).')
        return
    query = client()
    win = windows(query, today)
    snap = {'site': SITE, 'generated_on': str(today), 'windows': win, 'data': collect(query, win)}
    json.dump(snap, open(path, 'w'), ensure_ascii=False, indent=1, sort_keys=True)
    open(os.path.join(OUT, 'latest.md'), 'w').write(summary(snap))
    print(f'Instantané écrit : {path} ; résumé : {os.path.join(OUT, "latest.md")}')


if __name__ == '__main__':
    main()
