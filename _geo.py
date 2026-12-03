# -*- coding: utf-8 -*-
"""GEO/AEO för legohusstockholm.se (2026-12-02).

Gör sajten lätt för sök- och svarsmotorer (Google, Bing, ChatGPT, Perplexity,
Claude, Gemini) att förstå och citera:

  1. Synliga "Vanliga frågor" på hussidorna och prissidan (samma panel som
     "Bra att veta." på attefallshus.html). Svaret först, kort och sakligt.
  2. Strukturerad data (JSON-LD) i varje sida:
       - företaget som HomeAndConstructionBusiness,
       - varje hus som Product med de fyra paketen som Offer (pris inkl. moms),
       - FAQPage byggd ur de synliga frågorna (alltid samma text som på sidan),
       - Bygg online (rita-hus.html) som WebApplication,
       - dateModified på sidorna.
  3. robots.txt som uttryckligen släpper in AI-sökrobotarna, sitemap.xml med
     dagens datum och Bygg online, llms.txt och llms-full.txt.

Skriptet går att köra om hur många gånger som helst (allt mellan markörerna
byts ut). Kör det igen efter _sidor/_bygg/_avslut om de skriver över sidorna:

    python -X utf8 _geo.py
"""
import html as H
import json
import re
from datetime import date
from pathlib import Path

ROT = Path(__file__).resolve().parent
BAS = 'https://legohusstockholm.se/'
IDAG = date.today().isoformat()
ORG = BAS + '#organisation'

PAKET = ['Prefab stomme', 'Klimatskal', 'Nyckelfärdig modul', 'Nyckelfärdig modul + entreprenad']
PAKET_KORT = {
    'Prefab stomme': 'prefabricerade väggelement (stomme 170 mm med ytterpanel), takkassetter, mellanbjälklag och innerväggsstomme, levererade emballerade vid tomtgränsen, för dig som bygger vidare själv eller med egen snickare',
    'Klimatskal': 'allt i prefab stomme plus isolering, fönster, ytterdörr och partier, yttak i plåt med takavvattning samt montering, så att huset är färdigt på utsidan',
    'Nyckelfärdig modul': 'allt i klimatskal plus el och VVS, invändig panel och gips, innerdörrar, golv, kök med vitvaror, badrum med kakel och klinker, transport och kranlyft till färdig grund, montage och slutkontroll',
    'Nyckelfärdig modul + entreprenad': 'allt i nyckelfärdig modul plus kommunprocessen (bygglov eller bygganmälan), markarbete och grund, inkoppling av el och VA och slutbesiktning',
}

HUS = [
    dict(fil='kupa-30', namn='Yasmine', typ='Attefallshus', yta=30, matt='7,5 × 4 m', tak='sadeltak',
         rum='allrum, sovrum, WC/bad och ett loft under taket', sovrum=1,
         priser=[350000, 595000, 995000, 1250000], extra='takkupa'),
    dict(fil='kupa-40', namn='Linnéa', typ='Fritidshus', yta=40, matt='10 × 4 m', tak='sadeltak',
         rum='allrum, sovrum, WC/bad och ett loft under taket', sovrum=1,
         priser=[450000, 795000, 1250000, 1525000], extra='takkupa'),
    dict(fil='sadel-50', namn='Isabelle', typ='Fritidshus', yta=50, matt='12,5 × 4 m', tak='sadeltak',
         rum='allrum, sovrum, WC/bad, bastu och ett loft under taket', sovrum=1,
         priser=[535000, 850000, 1325000, 1695000], extra='bastu'),
    dict(fil='pulpet-70', namn='Pulpet 70', typ='Fritidshus', yta=70, matt='10 × 7 m', tak='pulpettak',
         rum='vardagsrum med kök, tre sovrum, WC/bad och hall', sovrum=3, priser=None, extra=''),
    dict(fil='sadel-90', namn='Sadel 90', typ='Fritidshus', yta=90, matt='12 × 7 m', tak='sadeltak',
         rum='allrum, tre sovrum och WC/bad', sovrum=3, priser=None, extra=''),
]


def kr(n):
    return f'{n:,}'.replace(',', ' ') + ' kr'


def kr_txt(n):
    return f'{n:,}'.replace(',', ' ') + ' kr'


# --------------------------------------------------------------------------
# 1. Frågorna (synliga)
# --------------------------------------------------------------------------
def fragor_hus(h):
    n, yta = h['namn'], h['yta']
    f = []
    if h['priser']:
        p = h['priser']
        f.append((f'Vad kostar {n}?',
                  f'{n} kostar från {kr(p[0])} inkl. moms som prefab stomme. Klimatskal kostar {kr(p[1])}, '
                  f'nyckelfärdig modul {kr(p[2])} och nyckelfärdig modul med entreprenad från {kr(p[3])}. '
                  f'Frakten till tomten tillkommer enligt zon, och det exakta priset står i offerten.'))
    else:
        f.append((f'Vad kostar {n}?',
                  f'{n} prissätts på förfrågan, eftersom huset anpassas mer efter tomt och önskemål än de mindre husen. '
                  f'Du får ett fast pris per paket i offerten, med frakten till tomten enligt zon. '
                  f'<a href="kontakt.html">Begär en offert</a>.'))
    if h['typ'] == 'Attefallshus':
        f.append((f'Behöver {n} bygglov?',
                  f'Nej, inte för själva huset. {n} är ett attefallshus på {yta}&nbsp;m² med nockhöjd 4,0&nbsp;m och håller sig '
                  f'inom måtten, så sedan december 2025 behövs varken bygglov eller anmälan för byggnaden. Vatten, avlopp, '
                  f'ventilation och eldstad anmäls till kommunen, och underlaget tar vi fram. '
                  f'<a href="attefallshus-regler.html">Reglerna i korthet</a>.'))
    else:
        f.append((f'Behöver {n} bygglov?',
                  f'Ja, normalt. {n} är {yta}&nbsp;m² och större än ett attefallshus, så inom detaljplan krävs bygglov. '
                  f'Vi tar fram ritningar och underlag, och du som byggherre lämnar in ansökan till kommunen. '
                  f'Utanför detaljplan avgör kommunen vad som gäller för just din tomt.'))
    f.append((f'Hur stort är {n} och vilka rum finns?',
              f'{n} har {yta}&nbsp;m² byggyta, mäter {h["matt"].replace(" ", "&nbsp;")} och har {h["tak"]} med nockhöjd 4,0&nbsp;m. '
              f'Planlösningen har {h["rum"]}. Fasaden är stående träpanel, taket bandplåt och fönstren trä/aluminium.'))
    f.append((f'Vad ingår i paketen för {n}?',
              'Prefab stomme: ' + PAKET_KORT['Prefab stomme'] + '. Klimatskal: ' + PAKET_KORT['Klimatskal'] +
              '. Nyckelfärdig modul: ' + PAKET_KORT['Nyckelfärdig modul'] + '. Med entreprenad: ' +
              PAKET_KORT['Nyckelfärdig modul + entreprenad'] + '.'))
    f.append((f'Kan jag se {n} i 3D och ändra det?',
              f'Ja. I <a href="rita-hus.html?modell={h["fil"]}">Bygg online</a> ser du {n} i 3D, väljer paket, '
              f'kulörer och tillval och ser priset direkt. Därifrån skickar du huset som en förfrågan.'))
    f.append((f'Hur byggs och levereras {n}?',
              f'{n} byggs under tak i vår fabrik i Sverige och kommer i färdiga delar till tomten, där huset monteras. '
              f'Montaget går därför fort. Leveranstiden beror på paket och står i offerten.'))
    return f


FRAGOR_PRISER = [
    ('Vad kostar ett attefallshus från Legohus Stockholm?',
     f'Attefallshuset Yasmine på 30&nbsp;m² kostar från {kr(350000)} inkl. moms som prefab stomme, {kr(595000)} som klimatskal, '
     f'{kr(995000)} som nyckelfärdig modul och från {kr(1250000)} nyckelfärdigt med entreprenad.'),
    ('Vad kostar fritidshusen?',
     f'Linnéa på 40&nbsp;m² kostar från {kr(450000)} och Isabelle på 50&nbsp;m² från {kr(535000)}, båda som prefab stomme inkl. moms. '
     'Pulpet 70 och Sadel 90 prissätts på förfrågan.'),
    ('Ingår moms i priserna?', 'Ja. Alla priser på sajten är inklusive moms.'),
    ('Vad kostar frakten till tomten?',
     'Frakten prissätts enligt zon, efter hur långt det är till tomten och hur framkomlig den är för lastbil och kranbil. '
     'Den står som en egen rad i offerten.'),
    ('Vad är skillnaden mellan paketen?',
     'Prefab stomme: ' + PAKET_KORT['Prefab stomme'] + '. Klimatskal: ' + PAKET_KORT['Klimatskal'] +
     '. Nyckelfärdig modul: ' + PAKET_KORT['Nyckelfärdig modul'] + '. Med entreprenad: ' +
     PAKET_KORT['Nyckelfärdig modul + entreprenad'] + '.'),
    ('Hur får jag ett exakt pris?',
     'Skicka en förfrågan med hus, paket och var tomten ligger, så får du en offert post för post. '
     'För nyckelfärdigt med entreprenad fastställs slutpriset efter ett platsbesök. '
     'I <a href="rita-hus.html">Bygg online</a> ser du priset direkt medan du väljer.'),
]


def panel(fragor, etikett, rubrik_html, lank_href, lank_txt, rid):
    rader = []
    for i, (q, a) in enumerate(fragor):
        oppen = ' open' if i == 0 else ''
        rader.append(f'            <details class="ih-fraga"{oppen}>\n'
                     f'              <summary>{q}</summary>\n'
                     f'              <p>{a}</p>\n'
                     f'            </details>')
    return (
        '      <!-- geo-fragor start: skapas av _geo.py -->\n'
        f'      <section class="ih-sektion ih-sektion--sand fragepanel" aria-labelledby="{rid}">\n'
        '        <div class="ih-inre fragepanel__inre">\n'
        '          <div class="ih-huvud ih-huvud--mitt kat-mitt fragepanel__sida">\n'
        f'            <p class="ih-etikett">{etikett}</p>\n'
        f'            <h2 class="ih-rubrik" id="{rid}">{rubrik_html}</h2>\n'
        f'            <p class="fragepanel__lank"><a class="ih-knapp ih-knapp--kontur" href="{lank_href}">{lank_txt}</a></p>\n'
        '          </div>\n'
        '          <div class="ih-fragor">\n' + '\n'.join(rader) + '\n'
        '          </div>\n'
        '        </div>\n'
        '      </section>\n'
        '      <!-- geo-fragor slut -->\n\n'
    )


def satt_in_panel(s, block):
    s = re.sub(r'      <!-- geo-fragor start.*?<!-- geo-fragor slut -->\n\n', '', s, flags=re.S)
    i = s.find('      <!-- avslut:')
    if i < 0:
        raise SystemExit('hittar inte avslut-markören')
    return s[:i] + block + s[i:]


# --------------------------------------------------------------------------
# 2. Strukturerad data
# --------------------------------------------------------------------------
def ren(t):
    t = re.sub(r'<[^>]+>', '', t)
    return re.sub(r'\s+', ' ', H.unescape(t)).strip()


def synliga_fragor(s):
    ut = []
    for m in re.finditer(r'<details class="ih-fraga"[^>]*>\s*<summary>(.*?)</summary>(.*?)</details>', s, re.S):
        ut.append((ren(m.group(1)), ren(m.group(2))))
    return ut


def faq_nod(url, fragor):
    return {
        '@type': 'FAQPage', '@id': url + '#fragor', 'url': url, 'inLanguage': 'sv-SE',
        'isPartOf': {'@id': BAS + '#webbplats'},
        'mainEntity': [{'@type': 'Question', 'name': q,
                        'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in fragor],
    }


def og_bild(s):
    m = re.search(r'<meta property="og:image" content="([^"]+)"', s)
    return m.group(1) if m else BAS + 'images/delning/stamning-gront-hus-skog.jpg'


def produkt_nod(h, s):
    url = BAS + h['fil'] + '.html'
    p = {
        '@type': 'Product', '@id': url + '#produkt', 'name': h['namn'],
        'description': ren(re.search(r'<meta name="description" content="([^"]*)"', s).group(1)),
        'category': h['typ'], 'url': url, 'image': og_bild(s),
        'brand': {'@type': 'Brand', 'name': 'Legohus Stockholm'},
        'manufacturer': {'@id': ORG},
        'countryOfOrigin': {'@type': 'Country', 'name': 'Sverige'},
        'material': 'Trä (stående träpanel), tak i bandplåt, fönster i trä/aluminium',
        'additionalProperty': [
            {'@type': 'PropertyValue', 'name': 'Byggyta', 'value': h['yta'], 'unitCode': 'MTK', 'unitText': 'm²'},
            {'@type': 'PropertyValue', 'name': 'Mått', 'value': h['matt']},
            {'@type': 'PropertyValue', 'name': 'Nockhöjd', 'value': 4.0, 'unitCode': 'MTR', 'unitText': 'm'},
            {'@type': 'PropertyValue', 'name': 'Tak', 'value': h['tak']},
            {'@type': 'PropertyValue', 'name': 'Sovrum', 'value': h['sovrum']},
            {'@type': 'PropertyValue', 'name': 'Planlösning', 'value': h['rum']},
            {'@type': 'PropertyValue', 'name': 'Bygglov',
             'value': 'Inget bygglov inom attefallsmåtten' if h['typ'] == 'Attefallshus' else 'Bygglov krävs normalt inom detaljplan'},
        ],
        'subjectOf': {'@type': 'WebPage', 'name': f'{h["namn"]} i Bygg online (3D)',
                      'url': BAS + 'rita-hus.html?modell=' + h['fil']},
    }
    if not h['priser']:
        # Utan pris blir huset en byggnad (House) i stället för en produkt,
        # så att Google inte varnar för en produkt utan erbjudande.
        for k in ('brand', 'manufacturer', 'countryOfOrigin', 'material', 'category'):
            p.pop(k, None)
        p['@type'] = 'House'
        p['floorSize'] = {'@type': 'QuantitativeValue', 'value': h['yta'], 'unitCode': 'MTK'}
        p['numberOfRooms'] = h['sovrum'] + 1
        p['numberOfBedrooms'] = h['sovrum']
        p['numberOfBathroomsTotal'] = 1
        return p
    if h['priser']:
        offers = []
        for namn, pris in zip(PAKET, h['priser']):
            o = {'@type': 'Offer', 'name': f'{h["namn"]} – {namn}', 'price': pris, 'priceCurrency': 'SEK',
                 'url': url + '#paket', 'seller': {'@id': ORG},
                 'description': PAKET_KORT[namn][0].upper() + PAKET_KORT[namn][1:] + '.',
                 'priceSpecification': {'@type': 'PriceSpecification', 'price': pris, 'priceCurrency': 'SEK',
                                        'valueAddedTaxIncluded': True}}
            if namn.endswith('entreprenad'):
                o['priceSpecification']['minPrice'] = pris
                o['description'] += ' Slutpriset fastställs efter platsbesök.'
            offers.append(o)
        p['offers'] = {'@type': 'AggregateOffer', 'priceCurrency': 'SEK', 'lowPrice': min(h['priser']),
                       'highPrice': max(h['priser']), 'offerCount': len(offers), 'offers': offers}
    return p


def app_nod():
    return {
        '@type': 'WebApplication', '@id': BAS + 'rita-hus.html#app', 'name': 'Bygg online',
        'alternateName': ['Rita ditt hus i 3D', 'Legohus husritare'],
        'url': BAS + 'rita-hus.html', 'applicationCategory': 'DesignApplication',
        'operatingSystem': 'Webbläsare (dator, surfplatta och mobil)', 'inLanguage': 'sv-SE',
        'isAccessibleForFree': True,
        'offers': {'@type': 'Offer', 'price': 0, 'priceCurrency': 'SEK'},
        'description': ('Bygg online visar Legohus Stockholms fem hus i 3D: Yasmine (30 m²), Linnéa (40 m²), '
                        'Isabelle (50 m²), Pulpet 70 och Sadel 90. Du väljer modell, paket, kulörer och tillval, '
                        'ser priset direkt, går in i huset och ställer det i olika miljöer, och skickar huset som en förfrågan. '
                        'Måtten och planerna kommer från bygglovsritningarna.'),
        'featureList': ['Fem husmodeller i 3D', 'Fyra paket med pris direkt (inkl. moms)', 'Kulörer på fasad, tak och fönster',
                        'Gå in i huset och se rummen', 'Miljöer: villatomt, skog, sjö, kust, vinter och trädgård',
                        'Planritning med mått', 'Helskärm på dator och mobil', 'Skicka huset som offertförfrågan'],
        'screenshot': BAS + 'images/delning/stamning-gront-hus-skog.jpg',
        'provider': {'@id': ORG}, 'publisher': {'@id': ORG},
    }


def org_lyft(n):
    n['@type'] = ['Organization', 'HomeAndConstructionBusiness']
    n.setdefault('contactPoint', {'@type': 'ContactPoint', 'contactType': 'customer service',
                                  'email': 'info@legohusstockholm.se', 'availableLanguage': ['sv', 'en']})
    ka = n.setdefault('knowsAbout', [])
    for k in ['Prefabricerade hus', 'Modulhus', 'Bygglov', 'Attefallsregler', 'Bastu']:
        if k not in ka:
            ka.append(k)
    n['slogan'] = 'Byggt under tak i Sverige'
    n['makesOffer'] = [{'@type': 'Offer', 'itemOffered': {'@id': BAS + h['fil'] + '.html#produkt'}} for h in HUS]


def uppdatera_ld(s, url, extra=(), faq=None, sida_typ=None):
    m = re.search(r'(<script type="application/ld\+json">)(.*?)(</script>)', s, re.S)
    if not m:
        return s
    d = json.loads(m.group(2))
    g = d['@graph']
    ids = {x.get('@id') for x in extra}
    g = [n for n in g if n.get('@id') not in ids and not (faq and n.get('@id') == url + '#fragor')]
    for n in g:
        if n.get('@id') == ORG:
            org_lyft(n)
        if n.get('@id') == url + '#sida':
            n['dateModified'] = IDAG
            n.setdefault('about', {'@id': ORG})
            for x in extra:
                if x['@type'] == 'Product':
                    n['mainEntity'] = {'@id': x['@id']}
    g += list(extra)
    if faq:
        g.append(faq_nod(url, faq))
    d['@graph'] = g
    txt = json.dumps(d, ensure_ascii=False, indent=2).replace('</', '<\\/')
    txt = '\n'.join('    ' + r for r in txt.split('\n'))
    return s[:m.start()] + m.group(1) + '\n' + txt + '\n    ' + m.group(3) + s[m.end():]


# --------------------------------------------------------------------------
# 3. Kör
# --------------------------------------------------------------------------
def las(f):
    return (ROT / f).read_text(encoding='utf-8')


def skriv(f, s):
    (ROT / f).write_text(s, encoding='utf-8', newline='\n')


andrade = []
GUIDER = ['vad-kostar-ett-attefallshus.html', 'attefallshus-eller-friggebod.html', 'bo-i-attefallshus-aret-runt.html', 'fritidshus-bygglov.html',
          'grund-attefallshus.html', 'attefallshus-med-bastu.html', 'hyra-ut-attefallshus.html',
          'prefab-hus-modulhus.html', 'attefallshus-50-kvm.html',
          'attefallshus-stockholm.html']  # byggs av _guider.py

# Hussidorna
for h in HUS:
    f = h['fil'] + '.html'
    s = las(f)
    s = satt_in_panel(s, panel(fragor_hus(h), 'Frågor och svar', f'Vanliga frågor om <em>{h["namn"]}.</em>',
                               'priser.html', 'Se alla priser', 'geo-fragor-rubrik'))
    s = uppdatera_ld(s, BAS + f, extra=[produkt_nod(h, s)], faq=synliga_fragor(s))
    skriv(f, s); andrade.append(f)

# Prissidan
s = las('priser.html')
s = satt_in_panel(s, panel(FRAGOR_PRISER, 'Frågor och svar', 'Vanliga frågor om <em>priset.</em>',
                           'rita-hus.html', 'Se priset i Bygg online', 'geo-fragor-rubrik'))
s = uppdatera_ld(s, BAS + 'priser.html', faq=synliga_fragor(s))
skriv('priser.html', s); andrade.append('priser.html')

# Övriga sidor: företaget lyfts, FAQ ur synliga frågor där sådana finns och saknas i datan
for f in ['index.html', 'attefallshus.html', 'fritidshus.html', 'kontakt.html', 'om-oss.html', 'proffs.html',
          'sa-fungerar-det.html', 'vad-far-jag-bygga.html', 'aga-och-hyra-ut.html', 'attefallshus-regler.html',
          'integritetspolicy.html', '404.html'] + GUIDER:
    s = las(f)
    url = BAS if f == 'index.html' else BAS + f
    har_faq = '"FAQPage"' in s
    fr = None if har_faq else (synliga_fragor(s) or None)
    extra = [app_nod()] if f == 'index.html' else []
    ny = uppdatera_ld(s, url, extra=extra, faq=fr)
    if ny != s:
        skriv(f, ny); andrade.append(f)

# Bygg online: eget block
s = las('rita-hus.html')
s = re.sub(r'\n    <!-- geo-ld start[^>]*-->.*?<!-- geo-ld slut -->', '', s, flags=re.S)
ld = {'@context': 'https://schema.org', '@graph': [
    {'@type': 'Organization', '@id': ORG, 'name': 'Legohus Stockholm', 'url': BAS},
    {'@type': 'WebPage', '@id': BAS + 'rita-hus.html#sida', 'url': BAS + 'rita-hus.html',
     'name': 'Bygg online – rita ditt hus i 3D', 'inLanguage': 'sv-SE', 'dateModified': IDAG,
     'isPartOf': {'@id': BAS + '#webbplats'}, 'mainEntity': {'@id': BAS + 'rita-hus.html#app'}},
    app_nod(),
    {'@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': 1, 'name': 'Hem', 'item': BAS},
        {'@type': 'ListItem', 'position': 2, 'name': 'Bygg online', 'item': BAS + 'rita-hus.html'}]},
]}
txt = json.dumps(ld, ensure_ascii=False, indent=2).replace('</', '<\\/')
blk = ('\n    <!-- geo-ld start: skapas av _geo.py -->\n    <script type="application/ld+json">\n' +
       '\n'.join('    ' + r for r in txt.split('\n')) + '\n    </script>\n    <!-- geo-ld slut -->')
i = s.find('<link rel="canonical"')
j = s.find('\n', i)
s = s[:j] + blk + s[j:]
skriv('rita-hus.html', s); andrade.append('rita-hus.html')

# robots.txt
BOTAR = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'anthropic-ai',
         'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Googlebot', 'Bingbot', 'Applebot', 'Applebot-Extended',
         'meta-externalagent', 'DuckAssistBot', 'MistralAI-User', 'cohere-ai', 'CCBot', 'YouBot']
robots = ['# Sök- och svarsmotorer (även AI-assistenter) är välkomna att läsa och citera sajten.',
          '# Sammanfattning för språkmodeller: /llms.txt och hela texten: /llms-full.txt', '']
for b in BOTAR:
    robots += [f'User-agent: {b}', 'Allow: /', 'Disallow: /offertbild/', '']
robots += ['User-agent: *', 'Allow: /', 'Disallow: /offertbild/', 'Disallow: /skicka.php', '',
           f'Sitemap: {BAS}sitemap.xml', '']
skriv('robots.txt', '\n'.join(robots)); andrade.append('robots.txt')

# sitemap.xml: dagens datum, Bygg online med
sm = las('sitemap.xml')
sm = re.sub(r'<lastmod>[^<]*</lastmod>', f'<lastmod>{IDAG}</lastmod>', sm)
if 'rita-hus.html' not in sm:
    sm = sm.replace('</urlset>', f'  <url>\n    <loc>{BAS}rita-hus.html</loc>\n    <lastmod>{IDAG}</lastmod>\n    <priority>0.9</priority>\n  </url>\n</urlset>')
for g in GUIDER:
    if g not in sm:
        sm = sm.replace('</urlset>', f'  <url>\n    <loc>{BAS}{g}</loc>\n    <lastmod>{IDAG}</lastmod>\n    <priority>0.8</priority>\n  </url>\n</urlset>')
skriv('sitemap.xml', sm); andrade.append('sitemap.xml')

# llms.txt: priser för alla paket, Bygg online och hussidornas frågor
ll = las('llms.txt').lstrip('﻿')
ll = re.sub(r'\n## Priser per paket.*?(?=\n## )', '', ll, flags=re.S)
ll = re.sub(r'\n## Bygg online.*?(?=\n## )', '', ll, flags=re.S)
ll = re.sub(r'\n### (Yasmine|Linnéa|Isabelle|Pulpet 70|Sadel 90|Priser)\n.*?(?=\n### |\n## )', '', ll, flags=re.S)
pris = ['', '## Priser per paket', 'Alla priser inkl. moms. Frakt till tomten tillkommer enligt zon. Nyckelfärdig modul + entreprenad: slutpriset fastställs efter platsbesök.', '']
for h in HUS:
    if h['priser']:
        pris.append(f'- **{h["namn"]}** ({h["typ"].lower()}, {h["yta"]} m²): ' +
                    '; '.join(f'{p} {"från " if p2 == PAKET[3] else ""}{kr_txt(x)}' for p, p2, x in zip(PAKET, PAKET, h['priser'])))
    else:
        pris.append(f'- **{h["namn"]}** ({h["typ"].lower()}, {h["yta"]} m²): alla fyra paket på förfrågan.')
app = ['', '## Bygg online', f'- [Bygg online]({BAS}rita-hus.html): ' + app_nod()['description'] +
       ' Gratis, ingen inloggning. Länka direkt till ett hus med ?modell=kupa-30, kupa-40, sadel-50, pulpet-70 eller sadel-90.']
ll = ll.replace('\n## Guider och verktyg', '\n'.join(pris + app) + '\n\n## Guider och verktyg', 1)
# Guiderna från _guider.py, direkt efter regelguiden, med sitt korta svar
ll = '\n'.join(r for r in ll.split('\n') if not any(f'({BAS}{g})' in r for g in GUIDER))
GL = []
for g in GUIDER:
    gs = las(g)
    h1 = ren(re.search(r'<h1[^>]*>(.*?)</h1>', gs, re.S).group(1))
    kort = ren(re.search(r'<p class="rg-kort__text">(.*?)</p>', gs, re.S).group(1))
    GL.append(f'- [{h1}]({BAS}{g}): {kort}')
rad = next(r for r in ll.split('\n') if r.startswith('- [Regler för attefallshus]'))
ll = ll.replace(rad, rad + '\n' + '\n'.join(GL), 1)
fr = []
for h in HUS:
    fr += ['', f'### {h["namn"]}'] + [f'- **{q}** {ren(a)}' for q, a in fragor_hus(h)]
fr += ['', '### Priser'] + [f'- **{q}** {ren(a)}' for q, a in FRAGOR_PRISER]
ll = ll.replace('\n## Företaget', '\n'.join(fr) + '\n\n## Företaget', 1)
ll = ll.replace('## Optional', f'## Optional\n- [Hela sajten som text]({BAS}llms-full.txt)', 1) if 'llms-full.txt' not in ll else ll
skriv('llms.txt', ll); andrade.append('llms.txt')

# llms-full.txt: varje sidas synliga huvudinnehåll som ren text
SIDOR = ['index.html', 'attefallshus.html', 'fritidshus.html'] + [h['fil'] + '.html' for h in HUS] + \
        ['priser.html', 'sa-fungerar-det.html', 'attefallshus-regler.html'] + GUIDER + ['vad-far-jag-bygga.html',
         'aga-och-hyra-ut.html', 'proffs.html', 'om-oss.html', 'kontakt.html']


def sidtext(s):
    m = re.search(r'<main[^>]*>(.*?)</main>', s, re.S)
    t = m.group(1) if m else s
    t = re.sub(r'<(script|style|svg|noscript|template)[^>]*>.*?</\1>', ' ', t, flags=re.S)
    t = re.sub(r'<!--.*?-->', ' ', t, flags=re.S)
    t = re.sub(r'<h([1-3])[^>]*>', lambda x: '\n\n' + '#' * (int(x.group(1)) + 1) + ' ', t)
    t = re.sub(r'</h[1-3]>', '\n', t)
    t = re.sub(r'<summary[^>]*>', '\n\n**', t)
    t = re.sub(r'</summary>', '**\n', t)
    t = re.sub(r'<li[^>]*>', '\n- ', t)
    t = re.sub(r'</(p|div|section|li|tr|details|figcaption)>', '\n', t)
    t = re.sub(r'<br\s*/?>', '\n', t)
    t = re.sub(r'<[^>]+>', ' ', t)
    t = H.unescape(t)
    t = re.sub(r'[ \t ]+', ' ', t)
    rader = [r.strip() for r in t.split('\n')]
    ut, forra = [], None
    for r in rader:
        if r in ('-', '') and forra == '':
            continue
        if r == '-':
            continue
        ut.append(r); forra = r
    return re.sub(r'\n{3,}', '\n\n', '\n'.join(ut)).strip()


full = ['# Legohus Stockholm – hela sajten som text', '',
        f'> Uppdaterad {IDAG}. Källa: {BAS}. Samma innehåll som på sidorna, utan kod. Sammanfattning: {BAS}llms.txt', '']
for f in SIDOR:
    s = las(f)
    titel = ren(re.search(r'<title>(.*?)</title>', s, re.S).group(1))
    url = BAS if f == 'index.html' else BAS + f
    full += ['', '---', '', f'# {titel}', f'URL: {url}', '', sidtext(s)]
full += ['', '---', '', '# Bygg online – rita ditt hus i 3D', f'URL: {BAS}rita-hus.html', '', app_nod()['description'], '',
         '\n'.join('- ' + x for x in app_nod()['featureList'])]
skriv('llms-full.txt', '\n'.join(full) + '\n'); andrade.append('llms-full.txt')

print('Ändrade:', ', '.join(andrade))
