# -*- coding: utf-8 -*-
"""Fyra guider som svarar på vanliga sökfrågor (2026-12-02).

    vad-kostar-ett-attefallshus.html   Vad kostar ett attefallshus 2026?
    attefallshus-eller-friggebod.html  Attefallshus eller friggebod?
    bo-i-attefallshus-aret-runt.html   Kan man bo i ett attefallshus året runt?
    fritidshus-bygglov.html            Behöver man bygglov för ett fritidshus?

Mallen är den publicerade attefallshus-regler.html: huvud, meny, sidfot,
kontaktdel och skript tas därifrån oförändrade, så guiderna ser ut och
beter sig exakt som reglersidan (rg-* i design.css, "Regelsidan" i
premium.js). Bara <main> fram till kontaktdelen, titel, beskrivning och
strukturerad data byts.

Fakta: priserna och paketen är sajtens egna (_geo.py). Reglerna är samma
som på reglersidan, kontrollerade mot Boverkets PBL kunskapsbank. Ändra
inga mått utan att kontrollera dem igen.

Kör:  python -X utf8 _guider.py   (sedan python -X utf8 _geo.py)
"""
import json
import re
from pathlib import Path

from _guidetext import ikon

ROT = Path(__file__).resolve().parent
BAS = 'https://legohusstockholm.se/'
ORG = BAS + '#organisation'
DATUM = '2026-12-02'
DATUM_TXT = '2 december 2026'

BOV_KB = 'https://www.boverket.se/sv/PBL-kunskapsbanken/lov--byggande/anmalningsplikt/byggnader/nybyggnad/komplementbyggnad/'
BOV_KBH = 'https://www.boverket.se/sv/PBL-kunskapsbanken/lov--byggande/anmalningsplikt/byggnader/nybyggnad/komplementbostadshus/'


# --------------------------------------------------------------------------
# Byggstenar (samma markup som reglersidan)
# --------------------------------------------------------------------------
def p(text, klass=''):
    k = f' class="{klass}"' if klass else ''
    return f'            <p{k}>\n              {text}\n            </p>'


def tabell(huvud, rader):
    th = ''.join(f'<th scope="col">{h}</th>' for h in huvud)
    tr = []
    for r in rader:
        celler = ''.join(f'<td>{c}</td>' for c in r[1:])
        tr.append(f'                    <tr><th scope="row">{r[0]}</th>{celler}</tr>')
    return ('            <div class="rg-tabell" data-rg-in>\n                <table>\n'
            f'                  <thead><tr>{th}</tr></thead>\n                  <tbody>\n'
            + '\n'.join(tr) + '\n                  </tbody>\n                </table>\n            </div>')


def kort_lista(kort, klass='rg-anmalan'):
    """kort = [(ikon, rubrik, text)]"""
    if klass == 'rg-anmalan':
        rad = [f'              <li class="rg-anmalan__kort" data-rg-in>{ikon(i)}<h3>{h}</h3><p>{t}</p></li>'
               for i, h, t in kort]
        return '            <ul class="rg-anmalan">\n' + '\n'.join(rad) + '\n            </ul>'
    rad = [f'              <li class="rg-lov__rad" data-rg-in>{ikon(i)}<div><h3>{h}</h3><p>{t}</p></div></li>'
           for i, h, t in kort]
    return '            <ol class="rg-lov">\n' + '\n'.join(rad) + '\n            </ol>'


def vs(a, b, samma='', eller='eller'):
    """a, b = (ikon, typ, rubrik, [punkter], chips?)"""
    def ett(k, bo):
        i, typ, rub, punkter, chips = k
        lk = ' rg-vs__lista--chips' if chips else ''
        li = '\n'.join(f'                  <li>{x}</li>' for x in punkter)
        return (f'              <div class="rg-vs__kort{" rg-vs__kort--bo" if bo else ""}" data-rg-in>\n'
                f'                {ikon(i)}\n'
                f'                <p class="rg-vs__typ">{typ}</p>\n'
                f'                <h3>{rub}</h3>\n'
                f'                <ul class="rg-vs__lista{lk}">\n{li}\n                </ul>\n'
                f'              </div>')
    s = ('            <div class="rg-vs">\n' + ett(a, True) + '\n'
         f'              <span class="rg-vs__eller" aria-hidden="true">{eller}</span>\n' + ett(b, False))
    if samma:
        s += f'\n              <p class="rg-vs__samma">{ikon("linjal")}{samma}</p>'
    return s + '\n            </div>'


def fore_nu(fore_rubrik, fore, nu, datum=('1 dec', '2025')):
    f = '\n'.join(f'                  <li><span>{x}</span></li>' for x in fore)
    n = '\n'.join(f'                  <li>{ikon("bock", "rg-bock")}<span>{x}</span></li>' for x in nu)
    return f'''            <div class="rg-fore" data-rg-in>
              <div class="rg-fore__kol rg-fore__kol--fore">
                <p class="rg-fore__etikett">{fore_rubrik}</p>
                <ul>
{f}
                </ul>
              </div>
              <div class="rg-fore__skifte" aria-hidden="true">
                <span class="rg-fore__datum"><b>{datum[0]}</b>{datum[1]}</span>
              </div>
              <div class="rg-fore__kol rg-fore__kol--efter">
                <p class="rg-fore__etikett">Nu</p>
                <ul>
{n}
                </ul>
              </div>
            </div>'''


def citat(text, rad1, rad2):
    return f'''            <figure class="rg-citat" data-rg-in>
              <blockquote>
                <p>
                  {text}
                </p>
              </blockquote>
              <div class="rg-citat__delat">
                <p class="rg-citat__rad rg-citat__rad--fri"><span>{rad1[0]}</span><b>{rad1[1]}</b></p>
                <p class="rg-citat__rad"><span>{rad2[0]}</span><b>{rad2[1]}</b></p>
              </div>
            </figure>'''


def vatten(rubrik, text):
    return f'''            <aside class="rg-vatten" data-rg-in>
              <svg class="rg-vatten__vag" viewBox="0 0 1200 60" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                <path d="M0 30c50 0 50-14 100-14s50 14 100 14 50-14 100-14 50 14 100 14 50-14 100-14 50 14 100 14 50-14 100-14 50 14 100 14 50-14 100-14 50 14 100 14 50-14 100-14 50 14 100 14 50-14 100-14 50 14 100 14v30H0z"/>
                <path d="M0 40c50 0 50-10 100-10s50 10 100 10 50-10 100-10 50 10 100 10 50-10 100-10 50 10 100 10 50-10 100-10 50 10 100 10 50-10 100-10 50 10 100 10 50-10 100-10 50 10 100 10v20H0z"/>
              </svg>
              <p class="rg-vatten__etikett">Nära vatten</p>
              <h3 class="rg-vatten__titel">{rubrik}</h3>
              <p>
                {text}
              </p>
            </aside>'''


def roller(vi, du):
    return f'''            <div class="rg-roller">
              <div class="rg-roll rg-roll--vi" data-rg-in>
                {ikon("ritning")}
                <p class="rg-roll__vem">Vi</p>
                <p>{vi}</p>
              </div>
              <div class="rg-roll" data-rg-in>
                {ikon("du")}
                <p class="rg-roll__vem">Du</p>
                <p>{du}</p>
              </div>
            </div>'''


def fragor_html(fragor):
    return '            <div class="rg-fragor">\n' + '\n'.join(f'''              <details class="rg-fraga">
                <summary><span class="rg-fraga__nr">{i:02d}</span><span class="rg-fraga__q">{q}</span><span class="rg-fraga__plus" aria-hidden="true"></span></summary>
                <div class="rg-fraga__svar"><p>{a}</p></div>
              </details>''' for i, (q, a) in enumerate(fragor, 1)) + '\n            </div>'


def kallor(text):
    return f'''            <p class="rg-kallor">
              {ikon("bock", "rg-kallor__ikon")}
              <span>
                {text}
              </span>
            </p>'''


REGLER_KALLA = (f'Reglerna är desamma som i vår guide <a href="attefallshus-regler.html">Attefallshus: reglerna</a>, '
                f'kontrollerade mot Boverkets PBL kunskapsbank om '
                f'<a href="{BOV_KB}" target="_blank" rel="noopener">komplementbyggnad</a> och '
                f'<a href="{BOV_KBH}" target="_blank" rel="noopener">komplementbostadshus</a>. '
                'Reglerna kan ändras och kommunen avgör i det enskilda fallet. Stäm alltid av med '
                'din byggnadsnämnd innan du börjar bygga.')


def ren(s):
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', s.replace('&nbsp;', ' '))).strip()


# --------------------------------------------------------------------------
# Guiderna
# --------------------------------------------------------------------------
TUMME = {  # länkkorten längst ned
    'regler': ('Attefallshus: reglerna', 'Måtten, anmälan och bygglov sedan december 2025.', 'attefallshus-regler.html', 'guide-regler.webp'),
    'kostnad': ('Vad kostar ett attefallshus?', 'Paketpriserna och vad som tillkommer.', 'vad-kostar-ett-attefallshus.html', 'guide-kostnad.webp'),
    'friggebod': ('Attefallshus eller friggebod?', 'Vad skillnaden var och vad som gäller nu.', 'attefallshus-eller-friggebod.html', 'guide-friggebod.webp'),
    'aretrunt': ('Bo i attefallshus året runt', 'Vad som krävs för att huset ska vara en bostad.', 'bo-i-attefallshus-aret-runt.html', 'guide-aretrunt.webp'),
    'fritidshus': ('Bygglov för fritidshus', 'När det krävs och när du slipper.', 'fritidshus-bygglov.html', 'guide-fritidshus.webp'),
    'hus': ('Se vårt attefallshus', 'Yasmine: mått, rum och planlösning.', 'kupa-30.html', 'guide-hus.webp'),
    'pris': ('Vad ett hus kostar', 'Vad som ingår, vad som tillkommer och vad som styr priset.', 'priser.html', 'guide-pris.webp'),
    'fhus': ('Se våra fritidshus', 'Fyra hus på 40–90 m².', 'fritidshus.html', 'guide-fhus.webp'),
}

KOSTNAD_FRAGOR = [
    ('Vad kostar ett attefallshus 2026?',
     'Hos oss kostar attefallshuset Yasmine på 30&nbsp;m² från 350&nbsp;000&nbsp;kr som prefab stomme, 595&nbsp;000&nbsp;kr som '
     'klimatskal och 995&nbsp;000&nbsp;kr som nyckelfärdig modul, allt inklusive moms. Nyckelfärdigt med grund, inkoppling '
     'och kommunprocess kostar från 1&nbsp;250&nbsp;000&nbsp;kr. Frakten till tomten tillkommer enligt zon.'),
    ('Vad kostar ett nyckelfärdigt attefallshus?',
     'Yasmine som nyckelfärdig modul kostar 995&nbsp;000&nbsp;kr inkl. moms, med el och VVS, kök med vitvaror, badrum med kakel '
     'och klinker, transport, kranlyft och montage på färdig grund. Med entreprenad, där också grund, markarbete, '
     'inkoppling av el och VA och kommunprocessen ingår, kostar det från 1&nbsp;250&nbsp;000&nbsp;kr.'),
    ('Ingår grunden i priset?',
     'Bara i paketet nyckelfärdig modul med entreprenad. I de andra paketen ska plattan eller plintarna vara gjutna '
     'innan huset kommer, och vad grunden kostar beror på marken.'),
    ('Vad tillkommer utöver huset?',
     'Frakten till tomten enligt zon, och i de flesta paket grunden, framdragning av el, vatten och avlopp med '
     'anslutningsavgifter, markarbete och kommunens avgifter. I paketet med entreprenad ingår grund, markarbete och '
     'inkoppling.'),
    ('Ingår moms i priserna?', 'Ja. Alla priser på sajten är inklusive moms.'),
    ('Hur får jag ett exakt pris?',
     'Skicka en förfrågan med hus, paket och var tomten ligger, så får du en offert post för post. I '
     '<a href="rita-hus.html?modell=kupa-30">Bygg online</a> ser du priset direkt medan du väljer.'),
]

FRIGGEBOD_FRAGOR = [
    ('Vad är skillnaden mellan attefallshus och friggebod?',
     'Före 1 december 2025 fick en friggebod vara 15&nbsp;m² och 3,0&nbsp;m hög utan anmälan, medan ett attefallshus fick vara '
     '30&nbsp;m² och 4,0&nbsp;m högt men krävde anmälan och startbesked. Sedan dess finns inget av orden i lagen. Båda är '
     'lovfria komplementbyggnader med samma mått.'),
    ('Finns friggebod kvar?',
     'Inte som begrepp i lagen. Sedan 1 december 2025 heter det komplementbyggnad, och den får vara 30&nbsp;m² inom '
     'detaljplan och 50&nbsp;m² utanför. Ordet används fortfarande i vardagen.'),
    ('Hur stor får en friggebod vara nu?',
     'Lika stor som ett attefallshus: 30&nbsp;m² byggnadsarea och 4,0&nbsp;m nockhöjd inom detaljplan, 50&nbsp;m² och '
     '4,5&nbsp;m utanför. Alla lovfria komplementbyggnader på tomten får tillsammans vara 45&nbsp;m² inom och 65&nbsp;m² '
     'utanför detaljplan.'),
    ('Måste jag anmäla en friggebod eller ett attefallshus?',
     'Inte själva byggnaden. Men vatten, avlopp, ventilation, eldstad, bärande konstruktion och brandskydd kräver '
     'fortfarande anmälan till kommunen.'),
    ('Hur nära tomtgränsen får de stå?',
     'Minst 4,5&nbsp;meter, om inte grannen ger sitt skriftliga medgivande. Det gällde förut och gäller nu.'),
]

ARET_FRAGOR = [
    ('Kan man bo i ett attefallshus året runt?',
     'Ja, om det byggs som komplementbostadshus. Då ska det vara en fullvärdig bostad med kök och badrum och klara '
     'byggreglernas krav på bostäder, bland annat värme, ventilation och energi. En komplementbyggnad utan de kraven är '
     'inte byggd för att bo i.'),
    ('Behöver ett attefallshus som man bor i bygglov?',
     'Nej, inte inom måtten: 30&nbsp;m² inom detaljplan och 50&nbsp;m² utanför. Men vatten, avlopp, ventilation och eldstad '
     'ska anmälas till kommunen, och det har nästan alla hus man bor i.'),
    ('Får man hyra ut ett attefallshus?',
     'Ja. Ett komplementbostadshus är en bostad och kan hyras ut. Hur det fungerar med avtal och hyra står på '
     '<a href="aga-och-hyra-ut.html">Äga och hyra ut</a>.'),
    ('Får man bygga ett attefallshus på en tom tomt?',
     'Nej. Ett komplementbostadshus byggs i anslutning till ett en- eller tvåbostadshus som redan finns. Ett eget hus på '
     'en obebyggd tomt kräver bygglov.'),
    ('Vilket av era hus är byggt för att bo i?',
     'Yasmine på 30&nbsp;m² har allrum, sovrum, WC/bad och loft. Som nyckelfärdig modul ingår el och VVS, kök med '
     'vitvaror och badrum med kakel och klinker, så huset går att bo i året om.'),
]

FRITID_FRAGOR = [
    ('Behöver man bygglov för ett fritidshus?',
     'Ja, i regel. Ett fritidshus som eget hus på tomten kräver bygglov. Undantaget är ett komplementbostadshus vid ett '
     'en- eller tvåbostadshus som redan finns: det får vara 30&nbsp;m² inom detaljplan och 50&nbsp;m² utanför utan bygglov.'),
    ('Hur stort fritidshus får man bygga utan bygglov?',
     'Som komplementbostadshus högst 30&nbsp;m² byggnadsarea och 4,0&nbsp;m nockhöjd inom detaljplan, och 50&nbsp;m² och '
     '4,5&nbsp;m utanför. Det förutsätter ett en- eller tvåbostadshus på tomten och minst 4,5&nbsp;m till tomtgränsen, '
     'eller grannens skriftliga medgivande.'),
    ('Krävs bygglov utanför detaljplan?',
     'För ett nytt eget hus, ja. Vid ett befintligt bostadshus får ett komplementbostadshus utanför detaljplan vara upp '
     'till 50&nbsp;m² och 4,5&nbsp;m högt utan bygglov. Kommunen avgör vad som gäller för just din tomt.'),
    ('Vem söker bygglovet?',
     'Du som byggherre lämnar in ansökan till kommunen. Vi tar fram ritningar och underlag. I paketet nyckelfärdig '
     'modul med entreprenad sköter vi kommunprocessen.'),
    ('Gäller strandskyddet även utan bygglov?',
     'Ja. Inom strandskyddat område krävs strandskyddsdispens även för en byggnad som annars är lovbefriad.'),
]

STAMPEL_HUS = '<path class="rg-stampel__hus" d="M47 70V56l13-10 13 10v14z"/>'

GUIDER = [
    dict(
        fil='vad-kostar-ett-attefallshus.html',
        titel='Vad kostar ett attefallshus 2026? Priser per paket | Legohus Stockholm',
        rubrik='Vad kostar ett attefallshus 2026?',
        h1='Vad kostar ett attefallshus 2026?',
        beskr='Vad ett attefallshus kostar 2026: från 350 000 kr som stomme till 995 000 kr nyckelfärdigt, inkl. moms. '
              'Vad som ingår i varje paket och vad som tillkommer.',
        lead='Ett attefallshus kan kosta allt från en stomme du bygger vidare på själv till ett nyckelfärdigt hus på '
             'färdig grund. Här är våra priser för varje paket, vad som ingår och vad som tillkommer.',
        las='4', bild='gratt-hus-skargard', alt='Yasmine, grått attefallshus med sadeltak och trädäck i skärgården, illustration',
        delning='stamning-gratt-hus-skargard.jpg', stampel='PRISER 2026 · INKL. MOMS ·',
        kort='Hos oss kostar attefallshuset Yasmine på 30&nbsp;m² från 350&nbsp;000&nbsp;kr som stomme och '
             '995&nbsp;000&nbsp;kr nyckelfärdigt, inklusive moms. Med grund, inkoppling och kommunprocess kostar det från '
             '1&nbsp;250&nbsp;000&nbsp;kr. Frakten tillkommer enligt zon.',
        kortlank=('rita-hus.html?modell=kupa-30', 'Se priset i 3D'),
        tal=[('350', 'tkr', 'prefab stomme', True), ('595', 'tkr', 'klimatskal', True),
             ('995', 'tkr', 'nyckelfärdig modul', True), ('1,25', 'mkr', 'från, med entreprenad', False)],
        sektioner=[
            ('paketen', 'Vad kostar ett attefallshus i varje paket?', 'Priset per paket',
             p('Priserna gäller vårt attefallshus Yasmine på 30&nbsp;m², 7,5&nbsp;×&nbsp;4&nbsp;meter med sadeltak och loft. '
               'Alla priser är inklusive moms.') + '\n\n' +
             tabell(['Paket', 'Det här får du', 'Pris'], [
                 ['Prefab stomme', 'Väggelement, takkassetter och bjälklag, levererade vid tomtgränsen', '350&nbsp;000&nbsp;kr'],
                 ['Klimatskal', 'Stommen plus isolering, fönster, dörrar, plåttak och montering', '595&nbsp;000&nbsp;kr'],
                 ['Nyckelfärdig modul', 'Klimatskalet plus el, VVS, kök, badrum, golv, kranlyft och montage', '995&nbsp;000&nbsp;kr'],
                 ['Nyckelfärdig + entreprenad', 'Allt ovan plus grund, markarbete, inkoppling och kommunprocess', 'från 1&nbsp;250&nbsp;000&nbsp;kr'],
             ]) + '\n\n' +
             p('Exakt vad som ingår i varje paket, post för post, står på <a href="kupa-30.html">sidan om Yasmine</a>.')),
            ('ingar', 'Vad ingår och vad tillkommer?', 'Ingår och tillkommer',
             p('Skillnaden mellan paketen är hur mycket av bygget vi gör. Det som inte ingår betalar du till andra, '
               'och de posterna beror mest på tomten.', 'rg-ingress') + '\n\n' +
             vs(('bostad', 'Ingår hos oss', 'Huset och vår del av bygget',
                 ['Ritningar och underlag', 'Själva huset, byggt under tak i Sverige', 'Montage från klimatskal',
                  'Slutbesiktning'], False),
                ('plan', 'Tillkommer', 'Betalas till andra', ['Frakt enligt zon', 'Grund', 'El, vatten och avlopp',
                                                               'Markarbete', 'Kommunens avgifter'], True),
                samma='I paketet med entreprenad ingår grund, markarbete och inkoppling.', eller='+')),
            ('styr', 'Vad styr priset på ett attefallshus?', 'Vad som styr priset',
             kort_lista([
                 ('linjal', 'Storleken', 'Den enskilt största posten. Priset per kvadratmeter sjunker något med större hus, men totalen stiger.'),
                 ('plan', 'Planlösningen', 'Fler väggar, fler våtrum och fler öppningar kostar mer än en öppen yta.'),
                 ('bostad', 'Nivån på material', 'Kök, badrum och ytskikt är där spannet mellan lägsta och högsta nivå är störst.'),
                 ('grans', 'Tomten', 'Lutning, mark och framkomlighet för lastbil och kranbil avgör både grund och montage.'),
                 ('pil', 'Avståndet', 'Transporten är en verklig kostnad, och den växer med milen.'),
             ], 'rg-lov')),
            ('storre', 'Vad kostar ett större hus?', 'Större hus',
             p('Behöver du mer plats än 30&nbsp;m² är nästa steg ett fritidshus. Priserna gäller inklusive moms.') + '\n\n' +
             tabell(['Hus', 'Prefab stomme', 'Nyckelfärdig modul'], [
                 ['Yasmine, 30&nbsp;m²', '350&nbsp;000&nbsp;kr', '995&nbsp;000&nbsp;kr'],
                 ['Linnéa, 40&nbsp;m²', '450&nbsp;000&nbsp;kr', '1&nbsp;250&nbsp;000&nbsp;kr'],
                 ['Isabelle, 50&nbsp;m², med bastu', '535&nbsp;000&nbsp;kr', '1&nbsp;325&nbsp;000&nbsp;kr'],
                 ['Pulpet 70 och Sadel 90', 'På förfrågan', 'På förfrågan'],
             ]) + '\n\n' +
             p('Ett hus större än attefallsmåtten kräver oftast bygglov. Läs mer i '
               '<a href="fritidshus-bygglov.html">Bygglov för fritidshus</a>.')),
            ('fragor', 'Vanliga frågor om vad ett attefallshus kostar', 'Vanliga frågor', None),
            ('offert', 'Hur får jag ett exakt pris?', 'Exakt pris',
             roller('Räknar fram en offert post för post, med frakten för just din tomt.',
                    'Berättar vilket hus och paket du vill ha och var tomten ligger.') + '\n\n' +
             p('För nyckelfärdigt med entreprenad fastställs slutpriset efter ett platsbesök. '
               '<a href="kontakt.html">Begär en offert</a> eller se priset direkt i '
               '<a href="rita-hus.html?modell=kupa-30">Bygg online</a>.') + '\n\n' +
             kallor('Priserna är Legohus Stockholms egna paketpriser inklusive moms, uppdaterade den '
                    f'{DATUM_TXT}. Frakten tillkommer enligt zon och det exakta priset står i offerten. '
                    'Fler priser och vad som tillkommer finns på <a href="priser.html">Priser</a>.')),
        ],
        fragor=KOSTNAD_FRAGOR,
        vidare=['pris', 'hus', 'regler'],
        slut=('Se priset medan du väljer', 'Välj hus, paket och färger i Bygg online, se huset i 3D och priset direkt, '
              'och skicka det som en förfrågan.', ('rita-hus.html?modell=kupa-30', 'Öppna Bygg online')),
    ),
    dict(
        fil='attefallshus-eller-friggebod.html',
        titel='Attefallshus eller friggebod? Skillnaden 2026 | Legohus Stockholm',
        rubrik='Attefallshus eller friggebod?',
        h1='Attefallshus eller friggebod: vad är skillnaden?',
        beskr='Skillnaden mellan attefallshus och friggebod, och varför den försvann 1 december 2025. Nu gäller samma '
              'mått för båda: 30 m² inom och 50 m² utanför detaljplan.',
        lead='Friggebod var den lilla boden utan anmälan, attefallshus det större huset med anmälan. Sedan 1 december 2025 '
             'finns inget av orden i lagen, och samma regler gäller för båda. Här är vad som var skillnaden och vad som gäller nu.',
        las='3', bild='svart-hus-tradgard', alt='Svart litet trähus i en trädgård, illustration',
        delning='stamning-svart-hus-tradgard.jpg', stampel='FRIGGEBOD · ATTEFALL · NU ·',
        kort='Sedan 1 december 2025 är friggebod och attefallshus samma sak i lagen: en lovfri komplementbyggnad. '
             'Den får vara 30&nbsp;m² och 4,0&nbsp;m hög inom detaljplan, och den som ska bo i huset bygger den som komplementbostadshus.',
        kortlank=('attefallshus-regler.html', 'Läs reglerna'),
        tal=[('15', 'm²', 'friggebod före december 2025', True), ('30', 'm²', 'attefallshus före, och båda nu', True),
             ('50', 'm²', 'nu, utanför detaljplan', True), ('4,0', 'm', 'nockhöjd inom detaljplan', True)],
        sektioner=[
            ('fore', 'Vad var skillnaden före december 2025?', 'Skillnaden förut',
             p('Friggeboden var den mindre byggnaden som fick byggas helt utan kontakt med kommunen. Attefallshuset var '
               'större och fick bli en bostad, men krävde anmälan och startbesked.') + '\n\n' +
             tabell(['', 'Friggebod', 'Attefallshus'], [
                 ['Största yta', '15&nbsp;m²', '30&nbsp;m²'],
                 ['Nockhöjd', '3,0&nbsp;m', '4,0&nbsp;m'],
                 ['Anmälan och startbesked', 'Nej', 'Ja'],
                 ['Gick att bo i', 'Nej', 'Ja, som komplementbostadshus'],
                 ['Till tomtgräns', '4,5&nbsp;m, eller med medgivande', '4,5&nbsp;m, eller med medgivande'],
             ])),
            ('nu', 'Vad gäller nu?', 'Vad som gäller nu',
             fore_nu('Före 1 december 2025', ['Friggebod: 15 m², 3,0 m, ingen anmälan',
                                             'Attefallshus: 30 m², 4,0 m, anmälan och startbesked',
                                             'Två olika regler i lagen'],
                     ['En regel: komplementbyggnad', '30 m² och 4,0 m inom detaljplan', '50 m² och 4,5 m utanför detaljplan',
                      'Ingen anmälan för själva byggnaden']) + '\n\n' +
             p('Alla lovfria komplementbyggnader på tomten får tillsammans ha 45&nbsp;m² inom detaljplan och 65&nbsp;m² '
               'utanför. Den gamla friggeboden räknas in i den potten.')),
            ('valja', 'Vilket ska jag välja?', 'Vilket du ska välja',
             p('Frågan är inte längre friggebod eller attefallshus, utan vad huset ska användas till.', 'rg-ingress') + '\n\n' +
             vs(('bostad', 'Komplementbostadshus', 'Ett hus att bo i', ['Kök och badrum', 'Går att bo i året om',
                                                                       'Kan hyras ut'], False),
                ('bod', 'Komplementbyggnad', 'Det som förr var friggebod', ['Gäststuga', 'Kontor', 'Förråd', 'Bastu'], True),
                samma='Måtten och avstånden är desamma.')),
            ('anmalan', 'Måste jag anmäla något?', 'Anmälan',
             p('Inte själva byggnaden. Men vissa delar av den kräver fortfarande anmälan till kommunen:') + '\n\n' +
             kort_lista([
                 ('vvs', 'Vatten, avlopp, ventilation', 'Installationer för vatten, avlopp eller ventilation.'),
                 ('eldstad', 'Eldstad eller rökkanal', 'En kamin, braskamin eller bastuugn med rökkanal.'),
                 ('stomme', 'Bärande konstruktion', 'Åtgärder som berör den bärande konstruktionen.'),
                 ('brand', 'Brandskydd', 'Det som påverkar brandskyddet väsentligt.'),
             ])),
            ('fragor', 'Vanliga frågor om attefallshus och friggebod', 'Vanliga frågor', None),
            ('kallor', 'Varifrån kommer uppgifterna?', 'Källor',
             p('Hela genomgången av reglerna, med mått, anmälan och när bygglov krävs, finns i '
               '<a href="attefallshus-regler.html">Attefallshus: reglerna</a>.') + '\n\n' +
             kallor('De gamla måtten för friggebod (15&nbsp;m², 3,0&nbsp;m) och attefallshus (30&nbsp;m², 4,0&nbsp;m) gällde '
                    'fram till 30 november 2025. ' + REGLER_KALLA)),
        ],
        fragor=FRIGGEBOD_FRAGOR,
        vidare=['regler', 'aretrunt', 'kostnad'],
        slut=('Vad får du bygga på din tomt?', 'Svara på fem frågor om tomten, så räknar vi ut hur stort hus som ryms, '
              'hur högt det får bli och vad du behöver prata med kommunen om.', ('vad-far-jag-bygga.html', 'Räkna på din tomt')),
    ),
    dict(
        fil='bo-i-attefallshus-aret-runt.html',
        titel='Kan man bo i ett attefallshus året runt? | Legohus Stockholm',
        rubrik='Kan man bo i ett attefallshus året runt?',
        h1='Kan man bo i ett attefallshus året runt?',
        beskr='Ja, om attefallshuset byggs som komplementbostadshus med kök och badrum. Vad som krävs, vad som ska '
              'anmälas och vad som gäller för uthyrning.',
        lead='Ett attefallshus kan vara en riktig bostad, året om. Det som avgör är inte storleken utan hur huset byggs: '
             'som komplementbostadshus, med kök, badrum och de krav som gäller för bostäder.',
        las='3', bild='svart-hus-fjallet', alt='Svart trähus med stora fönster och trädäck på fjället, illustration',
        delning='stamning-svart-hus-fjallet.jpg', stampel='ÅRET RUNT · KOMPLEMENTBOSTADSHUS ·',
        kort='Ja. Byggs huset som komplementbostadshus, med kök och badrum och enligt byggreglerna för bostäder, får du bo i '
             'det året om. Bygglov behövs inte inom måtten, men vatten, avlopp, ventilation och eldstad ska anmälas till kommunen.',
        kortlank=('kupa-30.html', 'Se Yasmine'),
        tal=[('30', 'm²', 'inom detaljplan', True), ('50', 'm²', 'utanför detaljplan', True),
             ('4', '', 'installationer som anmäls', True), ('4,5', 'm', 'minst, till tomtgränsen', True)],
        sektioner=[
            ('krav', 'Vad krävs för att bo i ett attefallshus?', 'Vad som krävs',
             p('Ett hus man bor i är ett komplementbostadshus. Det ska vara en fullvärdig bostad och uppfylla Boverkets '
               'byggregler för bostäder. I praktiken betyder det:') + '\n\n' +
             kort_lista([
                 ('bostad', 'Kök', 'Plats att laga mat, med vatten och avlopp.'),
                 ('vvs', 'Badrum', 'Toalett och dusch, med vatten, avlopp och ventilation.'),
                 ('stomme', 'Värme och isolering', 'Ett klimatskal som håller värmen och klarar energikraven året om.'),
                 ('brand', 'Säkerhet', 'Brandskydd och utrymning som i andra bostäder.'),
             ])),
            ('anmalan', 'Vad behöver anmälas?', 'Anmälan',
             p('Huset i sig kräver varken bygglov eller anmälan inom måtten. Men ett hus med kök och badrum har vatten och '
               'avlopp, och därför ska det anmälas till kommunen.') + '\n\n' +
             citat('Ett hus man ska bo i behöver nästan alltid en anmälan, för installationerna, inte för byggnaden.',
                   ('Själva byggnaden', 'Ingen anmälan'), ('Vatten, avlopp, ventilation, eldstad', 'Anmälan till kommunen'))),
            ('skillnaden', 'Komplementbostadshus eller komplementbyggnad?', 'Bostad eller inte',
             vs(('bostad', 'Komplementbostadshus', 'Går att bo i året om', ['Kök och badrum', 'Byggt efter kraven för bostäder',
                                                                            'Kan hyras ut'], False),
                ('bod', 'Komplementbyggnad', 'Inte byggd för att bo i', ['Gäststuga', 'Kontor', 'Förråd', 'Bastu'], True),
                samma='Måtten och avstånden är desamma.') + '\n\n' +
             p('Ett komplementbostadshus byggs i anslutning till ett en- eller tvåbostadshus som redan finns på tomten. '
               'Ett eget hus på en obebyggd tomt kräver bygglov, se <a href="fritidshus-bygglov.html">Bygglov för fritidshus</a>.')),
            ('yasmine', 'Hur är Yasmine byggt för att bo i?', 'Yasmine',
             p('Vårt attefallshus Yasmine är 30&nbsp;m², 7,5&nbsp;×&nbsp;4&nbsp;meter, med nockhöjd 4,0&nbsp;m. Det har allrum, '
               'sovrum, WC/bad och ett loft under taket.') + '\n\n' +
             tabell(['Det här ingår i nyckelfärdig modul', ''], [
                 ['Stomme och skal', 'Väggar 170&nbsp;mm med isolering, fönster och dörrar, plåttak'],
                 ['Installationer', 'El och VVS'],
                 ['Kök', 'Kök med vitvaror'],
                 ['Badrum', 'Kakel och klinker'],
                 ['På plats', 'Transport, kranlyft och montage på färdig grund'],
             ]) + '\n\n' +
             p('Som nyckelfärdig modul kostar Yasmine 995&nbsp;000&nbsp;kr inkl. moms. Se huset i 3D i '
               '<a href="rita-hus.html?modell=kupa-30">Bygg online</a>.')),
            ('hyra', 'Får man hyra ut ett attefallshus?', 'Hyra ut',
             p('Ja. Ett komplementbostadshus är en bostad och kan hyras ut. Hur det fungerar med avtal, hyra och att äga '
               'tillsammans står på <a href="aga-och-hyra-ut.html">Äga och hyra ut</a>.')),
            ('fragor', 'Vanliga frågor om att bo i attefallshus', 'Vanliga frågor', None),
            ('kallor', 'Varifrån kommer uppgifterna?', 'Källor',
             kallor('Kraven på ett komplementbostadshus står i Boverkets PBL kunskapsbank om '
                    f'<a href="{BOV_KBH}" target="_blank" rel="noopener">komplementbostadshus</a>. ' + REGLER_KALLA)),
        ],
        fragor=ARET_FRAGOR,
        vidare=['hus', 'regler', 'kostnad'],
        slut=('Ett hus att bo i, året om', 'Yasmine finns som nyckelfärdig modul med kök, badrum, el och VVS. Se huset i 3D '
              'och priset direkt.', ('rita-hus.html?modell=kupa-30', 'Öppna Bygg online')),
    ),
    dict(
        fil='fritidshus-bygglov.html',
        titel='Behöver man bygglov för fritidshus? Reglerna 2026 | Legohus Stockholm',
        rubrik='Behöver man bygglov för ett fritidshus?',
        h1='Behöver man bygglov för ett fritidshus?',
        beskr='Ett fritidshus kräver i regel bygglov. Undantaget: ett komplementbostadshus vid ett befintligt bostadshus, '
              'upp till 30 m² inom och 50 m² utanför detaljplan.',
        lead='Ett fritidshus är oftast ett eget hus, och då krävs bygglov. Men står det redan ett bostadshus på tomten kan '
             'ett mindre fritidshus byggas utan lov. Här är var gränsen går och vad det betyder för våra hus.',
        las='4', bild='gront-hus-havet', alt='Grönt trähus med sadeltak och stort trädäck på klipporna vid havet, illustration',
        delning='stamning-gront-hus-havet.jpg', stampel='BYGGLOV · FRITIDSHUS · 2026 ·',
        kort='Ja, i regel. Ett fritidshus som eget hus kräver bygglov. Står det redan ett en- eller tvåbostadshus på tomten '
             'får ett komplementbostadshus på upp till 30&nbsp;m² inom och 50&nbsp;m² utanför detaljplan byggas utan bygglov.',
        kortlank=('vad-far-jag-bygga.html', 'Räkna på din tomt'),
        tal=[('30', 'm²', 'utan bygglov inom detaljplan', True), ('50', 'm²', 'utan bygglov utanför detaljplan', True),
             ('4,5', 'm', 'nockhöjd utanför detaljplan', True), ('4,5', 'm', 'minst, till tomtgränsen', True)],
        sektioner=[
            ('nar', 'När krävs bygglov för ett fritidshus?', 'När bygglov krävs',
             kort_lista([
                 ('bostad', 'Eget hus på tomten', 'Ett fritidshus som är tomtens huvudbyggnad, till exempel på en obebyggd tomt.'),
                 ('linjal', 'Större än måtten', 'Över 30&nbsp;m² inom detaljplan eller 50&nbsp;m² utanför, eller högre än 4,0 respektive 4,5&nbsp;m.'),
                 ('grans', 'Närmare tomtgränsen', 'Närmare än 4,5&nbsp;meter utan grannens skriftliga medgivande.'),
                 ('kultur', 'Kulturvärden och riksintressen', 'I områden med särskilt kulturhistoriskt värde och inom vissa riksintressen.'),
                 ('plan', 'Detaljplanen säger annat', 'Om detaljplanen för området säger att bygglov krävs.'),
             ], 'rg-lov')),
            ('utan', 'När slipper man bygglov?', 'Utan bygglov',
             vs(('bostad', 'Utan bygglov', 'Komplementbostadshus', ['Vid ett befintligt en- eller tvåbostadshus',
                                                                    '30&nbsp;m² och 4,0&nbsp;m inom detaljplan',
                                                                    '50&nbsp;m² och 4,5&nbsp;m utanför detaljplan',
                                                                    'Minst 4,5&nbsp;m till tomtgränsen'], False),
                ('plan', 'Med bygglov', 'Eget fritidshus', ['Obebyggd tomt', 'Större hus', 'Närmare gränsen'], True),
                samma='Vatten, avlopp, ventilation och eldstad anmäls i båda fallen.') + '\n\n' +
             p('Alla lovfria komplementbyggnader på tomten får tillsammans ha 45&nbsp;m² inom detaljplan och 65&nbsp;m² '
               'utanför, så räkna in förråd och bodar som redan står där.')),
            ('vara-hus', 'Vilka av våra hus kräver bygglov?', 'Våra hus',
             tabell(['Hus', 'Inom detaljplan', 'Utanför detaljplan'], [
                 ['<a href="kupa-30.html">Yasmine</a>, 30&nbsp;m²', 'Inget bygglov inom måtten', 'Inget bygglov inom måtten'],
                 ['<a href="kupa-40.html">Linnéa</a>, 40&nbsp;m²', 'Bygglov', 'Utan bygglov vid befintligt bostadshus'],
                 ['<a href="sadel-50.html">Isabelle</a>, 50&nbsp;m²', 'Bygglov', 'Utan bygglov vid befintligt bostadshus'],
                 ['<a href="pulpet-70.html">Pulpet 70</a>, 70&nbsp;m²', 'Bygglov', 'Bygglov'],
                 ['<a href="sadel-90.html">Sadel 90</a>, 90&nbsp;m²', 'Bygglov', 'Bygglov'],
             ]) + '\n\n' +
             p('Alla våra hus har nockhöjden 4,0&nbsp;m. Utan bygglov gäller bara som komplementbostadshus vid ett en- eller '
               'tvåbostadshus som redan finns, och med minst 4,5&nbsp;m till tomtgränsen.')),
            ('ansokan', 'Hur går ansökan om bygglov till?', 'Ansökan',
             roller('Tar fram ritningar och underlag till ansökan och säger vad som gäller för just din tomt.',
                    'Är byggherre och lämnar in ansökan till kommunen. Med entreprenad sköter vi kommunprocessen.') + '\n\n' +
             p('Hela ordningen, steg för steg, finns på <a href="sa-fungerar-det.html">Så fungerar det</a>.') + '\n\n' +
             vatten('Strandskyddet gäller även utan bygglov',
                    'Inom strandskyddat område krävs strandskyddsdispens även för en byggnad som annars är lovbefriad. '
                    'Det är en egen prövning hos kommunen eller länsstyrelsen.')),
            ('fragor', 'Vanliga frågor om bygglov för fritidshus', 'Vanliga frågor', None),
            ('kallor', 'Varifrån kommer uppgifterna?', 'Källor', kallor(REGLER_KALLA)),
        ],
        fragor=FRITID_FRAGOR,
        vidare=['fhus', 'regler', 'kostnad'],
        slut=('Vad får du bygga på din tomt?', 'Svara på fem frågor om tomten, så räknar vi ut hur stort hus som ryms och '
              'om du behöver bygglov.', ('vad-far-jag-bygga.html', 'Räkna på din tomt')),
    ),
]


# --------------------------------------------------------------------------
# Sidan
# --------------------------------------------------------------------------
def rubrik(nr, id_, text):
    return (f'          <section class="rg-del" id="{id_}">\n'
            f'            <header class="rg-del__topp">\n'
            f'              <span class="rg-del__nr" aria-hidden="true">{nr:02d}</span>\n'
            f'              <h2>{text}</h2>\n'
            f'            </header>\n')


def vidare(nycklar):
    ut = []
    for n in nycklar:
        titel, text, lank, bild = TUMME[n]
        ut.append(f'''              <a class="rg-vidare__kort" href="{lank}" data-rg-in>
                <span class="rg-vidare__bild"><img src="images/tumme/{bild}" width="640" height="420" alt="" loading="lazy" decoding="async"></span>
                <span class="rg-vidare__kropp">
                  <span class="rg-vidare__titel">{titel}</span>
                  <span class="rg-vidare__text">{text}</span>
                </span>
                {ikon("pil", "rg-vidare__pil")}
              </a>''')
    return '\n'.join(ut)


def main_html(g):
    toc = '\n'.join(f'                <li><a href="#{i}"><span class="rg-toc__nr">{n:02d}</span>{kort}</a></li>'
                    for n, (i, _, kort, _) in enumerate(g['sektioner'], 1))
    delar = []
    for n, (i, text, _, kropp) in enumerate(g['sektioner'], 1):
        if kropp is None:
            kropp = fragor_html(g['fragor'])
        delar.append(rubrik(n, i, text) + kropp + '\n          </section>')
    tal = '\n'.join(
        f'            <li><p><b{f" data-rg-rakna=\"{v}\"" if r else ""}>{v}</b>{f"<small>{e}</small>" if e else ""}</p><span>{t}</span></li>'
        for v, e, t, r in g['tal'])
    b = g['bild']
    st_len = 268
    slut_t, slut_txt, (slut_l, slut_k) = g['slut']
    return f'''    <main id="innehall">
      <section class="guidehero rg-topp">
        <span class="ih-kant" aria-hidden="true"></span>
        <div class="rg-topp__inre">
          <div class="rg-topp__ord">
            <p class="section-label">Guide</p>
            <h1 class="guidehero__titel rg-topp__titel">{g["h1"]}</h1>
            <p class="rg-topp__lead">
              {g["lead"]}
            </p>
            <p class="rg-topp__meta">
              <span>Uppdaterad {DATUM_TXT}</span>
              <span>{g["las"]} minuters läsning</span>
            </p>
          </div>

          <figure class="rg-topp__bild">
            <span class="rg-topp__ram"><img src="images/stamning/{b}.webp" srcset="images/stamning/{b}-600.webp 600w, images/stamning/{b}.webp 1200w" sizes="(max-width: 900px) 92vw, 560px" width="1200" height="800" loading="eager" fetchpriority="high" decoding="async" alt="{g["alt"]}"></span>
            <svg class="rg-stampel" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
              <defs><path id="rg-stampel-ring" d="M60 60m-44 0a44 44 0 1 1 88 0a44 44 0 1 1-88 0"/></defs>
              <circle cx="60" cy="60" r="58"/>
              <text><textPath href="#rg-stampel-ring" textLength="{st_len}" lengthAdjust="spacing">{g["stampel"]}</textPath></text>
              {STAMPEL_HUS}
            </svg>
          </figure>
        </div>
      </section>

      <section class="rg-kort" aria-label="Kort svar">
        <div class="rg-kort__inre">
          <div class="rg-kort__svar">
            <p class="rg-kort__etikett"><i aria-hidden="true"></i>Kort svar</p>
            <p class="rg-kort__text">
              {g["kort"]}
            </p>
            <a class="rg-kort__lank" href="{g["kortlank"][0]}">{g["kortlank"][1]}{ikon("pil", "rg-kort__pil")}</a>
          </div>
          <ul class="rg-kort__tal">
{tal}
          </ul>
        </div>
      </section>

      <section class="rg">
        <div class="rg__inre">
          <aside class="rg__rail">
            <nav class="rg-toc" aria-label="Innehåll på sidan">
              <p class="rg-toc__etikett">På den här sidan</p>
              <div class="rg-toc__lista">
                <span class="rg-toc__spar" aria-hidden="true"><i class="rg-toc__fyll"></i></span>
                <span class="rg-toc__markor" aria-hidden="true"></span>
                <ol>
{toc}
                </ol>
              </div>
            </nav>
            <a class="rg__prova" href="{slut_l}">
              <span>{slut_t}</span>
              <b>{slut_k}{ikon("pil", "rg__prova-pil")}</b>
            </a>
          </aside>

          <div class="rg__text">
{chr(10).join(delar)}

            <nav class="rg-vidare" aria-label="Vidare härifrån">
              <p class="rg-vidare__etikett">Vidare härifrån</p>
              <div class="rg-vidare__rad">
{vidare(g["vidare"])}
              </div>
            </nav>
          </div>
        </div>
      </section>

      <section class="rg-slut">
        <div class="rg-slut__inre">
          <p class="section-label section-label--accent">Nästa steg</p>
          <h2 class="rg-slut__titel">{slut_t}</h2>
          <p class="rg-slut__text">
            {slut_txt}
          </p>
          <p class="rg-slut__knappar">
            <a class="knapp-fylld" href="{slut_l}">{slut_k}</a>
            <a class="rg-slut__linje" href="kontakt.html">Begär offert</a>
          </p>
        </div>
      </section>

'''


def ld(g, mall_graf):
    url = BAS + g['fil']
    rubr = g['titel'].split(' | ')[0]
    keep = [n for n in mall_graf if n.get('@id') in (ORG, BAS + '#webbplats')]
    graf = keep + [
        {'@type': 'WebPage', '@id': url + '#sida', 'url': url, 'name': rubr, 'description': g['beskr'],
         'inLanguage': 'sv-SE', 'isPartOf': {'@id': BAS + '#webbplats'}, 'about': {'@id': ORG},
         'mainEntity': {'@id': url + '#artikel'}, 'dateModified': DATUM,
         'breadcrumb': {'@id': url + '#brodsmulor'},
         'primaryImageOfPage': BAS + f'images/stamning/{g["bild"]}.webp'},
        {'@type': 'Article', '@id': url + '#artikel', 'headline': g['h1'], 'description': g['beskr'],
         'inLanguage': 'sv-SE', 'datePublished': DATUM, 'dateModified': DATUM,
         'author': {'@type': 'Organization', 'name': 'Legohus Stockholm', 'url': BAS},
         'publisher': {'@id': ORG}, 'image': BAS + f'images/stamning/{g["bild"]}.webp',
         'mainEntityOfPage': {'@id': url + '#sida'}, 'citation': [BOV_KB, BOV_KBH]},
        {'@type': 'BreadcrumbList', '@id': url + '#brodsmulor', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'Hem', 'item': BAS},
            {'@type': 'ListItem', 'position': 2, 'name': g['rubrik'], 'item': url}]},
        {'@type': 'FAQPage', '@id': url + '#fragor', 'mainEntity': [
            {'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': ren(a)}}
            for q, a in g['fragor']]},
    ]
    txt = json.dumps({'@context': 'https://schema.org', '@graph': graf}, ensure_ascii=False, indent=2)
    return '\n'.join('    ' + r for r in txt.replace('</', '<\\/').split('\n'))


def bygg():
    mall = (ROT / 'attefallshus-regler.html').read_text(encoding='utf-8')
    m = re.search(r'(<script type="application/ld\+json">\n)(.*?)(\n\s*</script>)', mall, re.S)
    mall_graf = json.loads(m.group(2))['@graph']
    a = mall.index('    <main id="innehall">')
    b = mall.index('      <!-- avslut:')
    huvud, svans = mall[:a], mall[b:]
    # regelsidans egen FAQ-data i slutet ska inte följa med
    svans = re.sub(r'    <script type="application/ld\+json">\n\{\n  "@context": "https://schema.org",\n  "@type": "FAQPage".*?</script>\n',
                   '', svans, flags=re.S)
    ut = []
    for g in GUIDER:
        url = BAS + g['fil']
        h = huvud
        h = re.sub(r'<title>.*?</title>', f'<title>{g["titel"]}</title>', h)
        h = re.sub(r'(<meta name="description" content=")[^"]*', lambda x: x.group(1) + g['beskr'], h)
        h = re.sub(r'(<meta property="og:description" content=")[^"]*', lambda x: x.group(1) + g['beskr'], h)
        h = re.sub(r'(<meta property="og:title" content=")[^"]*', lambda x: x.group(1) + g['titel'], h)
        h = re.sub(r'(<link rel="canonical" href=")[^"]*', lambda x: x.group(1) + url, h)
        h = re.sub(r'(<meta property="og:url" content=")[^"]*', lambda x: x.group(1) + url, h)
        h = re.sub(r'(<meta property="og:image" content=")[^"]*', lambda x: x.group(1) + BAS + 'images/delning/' + g['delning'], h)
        h = re.sub(r'(<meta property="og:image:alt" content=")[^"]*', lambda x: x.group(1) + g['alt'], h)
        mm = re.search(r'(<script type="application/ld\+json">\n)(.*?)(\n\s*</script>)', h, re.S)
        h = h[:mm.start(2)] + ld(g, mall_graf) + h[mm.end(2):]
        sida = h + main_html(g) + svans
        assert 'FAQPage' in sida and sida.count('<main') == 1
        (ROT / g['fil']).write_text(sida, encoding='utf-8', newline='')
        ut.append(g['fil'])
    return ut


if __name__ == '__main__':
    print('\n'.join(bygg()))
