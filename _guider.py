# -*- coding: utf-8 -*-
"""Guider som svarar på vanliga sökfrågor (2026-12-02, tre till 2026-12-03).

    vad-kostar-ett-attefallshus.html   Vad kostar ett attefallshus 2026?
    attefallshus-eller-friggebod.html  Attefallshus eller friggebod?
    bo-i-attefallshus-aret-runt.html   Kan man bo i ett attefallshus året runt?
    fritidshus-bygglov.html            Behöver man bygglov för ett fritidshus?
    grund-attefallshus.html            Vilken grund passar ett attefallshus?
    attefallshus-med-bastu.html        Attefallshus med bastu: vad gäller?
    hyra-ut-attefallshus.html          Hyra ut ett attefallshus: regler och skatt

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
    'hus': ('Se vårt attefallshus', 'Yasmine: mått, rum och planlösning.', 'kupa-30.html', 'guide-hus-v.webp'),
    'pris': ('Vad ett hus kostar', 'Vad som ingår, vad som tillkommer och vad som styr priset.', 'priser.html', 'guide-pris.webp'),
    'fhus': ('Se våra fritidshus', 'Fyra hus på 40–90 m².', 'fritidshus.html', 'guide-fhus-v.webp'),
    'grund': ('Grund till attefallshus', 'Platta eller plintar, och vad som ska vara klart.', 'grund-attefallshus.html', 'guide-grund.webp'),
    'bastu': ('Attefallshus med bastu', 'Måtten och när anmälan krävs.', 'attefallshus-med-bastu.html', 'guide-bastu-v.webp'),
    'hyra': ('Hyra ut attefallshus', 'Vad som krävs och hur hyran beskattas.', 'hyra-ut-attefallshus.html', 'guide-hyra-v.webp'),
    'isabelle': ('Se Isabelle', '50 m² med bastu och loft.', 'sadel-50.html', 'guide-bastu-v.webp'),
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
        titel='Vad kostar ett attefallshus 2026? Pris till nyckelfärdigt | Legohus Stockholm',
        rubrik='Vad kostar ett attefallshus 2026?',
        h1='Vad kostar ett attefallshus 2026?',
        beskr='Vad ett attefallshus kostar 2026: från 350 000 kr som stomme till 995 000 kr nyckelfärdigt, inkl. moms. '
              'Vad som ingår i varje paket och vad som tillkommer.',
        lead='Ett attefallshus kan kosta allt från en stomme du bygger vidare på själv till ett nyckelfärdigt hus på '
             'färdig grund. Här är våra priser för varje paket, vad som ingår och vad som tillkommer.',
        las='4', bild='stamning/yasmine-vinter', alt='Yasmine, grått attefallshus med vita knutar och trädäck i snöig skog, illustration',
        delning='stamning-yasmine-vinter.jpg', stampel='PRISER 2026 · INKL. MOMS ·',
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
        vidare=['pris', 'prefab', 'regler'],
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
        las='3', bild='stamning/svart-hus-tradgard', alt='Svart litet trähus i en trädgård, illustration',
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
        vidare=['regler', 'bastu', 'kostnad'],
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
        las='3', bild='stamning/svart-hus-fjallet', alt='Svart trähus med stora fönster och trädäck på fjället, illustration',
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
        vidare=['hyra', 'regler', 'kostnad'],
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
        las='4', bild='stamning/gront-hus-havet', alt='Grönt trähus med sadeltak och stort trädäck på klipporna vid havet, illustration',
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
        vidare=['fhus', 'femtio', 'kostnad'],
        slut=('Vad får du bygga på din tomt?', 'Svara på fem frågor om tomten, så räknar vi ut hur stort hus som ryms och '
              'om du behöver bygglov.', ('vad-far-jag-bygga.html', 'Räkna på din tomt')),
    ),
]


# --------------------------------------------------------------------------
# Tre guider till (2026-12-03): grund, bastu och uthyrning
# --------------------------------------------------------------------------
SKV = 'https://skatteverket.se/hyrautbostad'

GRUND_FRAGOR = [
    ('Vilken grund är bäst för ett attefallshus?',
     'Det beror på marken. På plan mark är en gjuten platta på mark vanligast. På sluttande mark eller berg passar plintar '
     'bättre, eftersom de tar upp höjdskillnaden utan stora schakter.'),
    ('Kan ett attefallshus stå på plintar?',
     'Ja. Huset bärs då av ett golvbjälklag som vilar på plintarna, och det blir luft under huset. Plintar passar bra på '
     'berg och i sluttningar.'),
    ('Ingår grunden när man köper ett hus från er?',
     'Bara i paketet nyckelfärdig modul med entreprenad, där markarbete, grund och inkoppling av el och VA ingår. I de '
     'andra paketen ska grunden vara klar innan huset kommer.'),
    ('Behövs bygglov eller anmälan för grunden?',
     'Grunden är en del av huset och följer samma regler. Inom attefallsmåtten krävs varken bygglov eller anmälan för '
     'byggnaden, men vatten och avlopp ska anmälas till kommunen.'),
    ('Vad kostar grunden?',
     'Det beror på marken: lutning, berg, jordart och hur långt det är till ledningarna. Därför står grunden som en egen '
     'post i offerten. I paketet med entreprenad ingår den, för Yasmine i priset från 1&nbsp;250&nbsp;000&nbsp;kr.'),
]

BASTU_FRAGOR = [
    ('Behöver man bygglov för en bastu?',
     'Nej, inte inom måtten. En bastu är en komplementbyggnad och får vara 30&nbsp;m² och 4,0&nbsp;m hög inom detaljplan, '
     'och 50&nbsp;m² och 4,5&nbsp;m utanför, utan bygglov och utan anmälan för själva byggnaden.'),
    ('Måste man anmäla en vedeldad bastu?',
     'Ja. Ett vedeldat aggregat är en eldstad med rökkanal, och den ska anmälas till kommunen även när byggnaden i sig är lovfri.'),
    ('Behöver en bastu med elaggregat anmälas?',
     'Ett elaggregat är ingen eldstad, så det kräver ingen anmälan av det skälet. Men har bastun dusch eller avlopp ska de '
     'anmälas, och elen ska dras av en behörig elinstallatör.'),
    ('Hur nära tomtgränsen får bastun stå?',
     'Minst 4,5&nbsp;meter, om inte grannen ger sitt skriftliga medgivande.'),
    ('Har ni hus med bastu?',
     'Ja. Isabelle på 50&nbsp;m² har en bastu på 2&nbsp;m² bredvid WC/bad. Huset kostar från 535&nbsp;000&nbsp;kr som prefab '
     'stomme och 1&nbsp;325&nbsp;000&nbsp;kr som nyckelfärdig modul, inkl. moms.'),
]

HYRA_FRAGOR = [
    ('Får man hyra ut ett attefallshus?',
     'Ja, om det byggs som komplementbostadshus med kök och badrum. Då är det en bostad och kan hyras ut.'),
    ('Hur mycket skatt betalar man när man hyr ut ett attefallshus?',
     'Hyr du ut privat får du dra av 40&nbsp;000&nbsp;kr per bostad och år och dessutom 20 procent av hyran. Det som blir '
     'kvar beskattas med 30 procent. Hyr du ut för 80&nbsp;000&nbsp;kr om året blir skatten 7&nbsp;200&nbsp;kr.'),
    ('Gäller avdraget per person?',
     'Nej, per bostad och år. Äger ni huset tillsammans delar ni på avdraget efter er ägarandel.'),
    ('Kan man hyra ut ett attefallshus som stuga några veckor om året?',
     'Ja, och samma skatteregler gäller för hyran. Hur mycket uthyrningen kan täcka av husets kostnad räknar du ut i '
     '<a href="aga-och-hyra-ut.html#kalkyl">uthyrningskalkylen</a>.'),
    ('Behövs bygglov för ett attefallshus man hyr ut?',
     'Nej, inte inom måtten: 30&nbsp;m² inom detaljplan och 50&nbsp;m² utanför. Vatten, avlopp, ventilation och eldstad '
     'ska anmälas till kommunen.'),
]

MATT_TABELL = tabell(['Mått', 'Inom detaljplan', 'Utanför detaljplan'], [
    ['Per byggnad', '30&nbsp;m²', '50&nbsp;m²'],
    ['Sammanlagt på tomten', '45&nbsp;m²', '65&nbsp;m²'],
    ['Nockhöjd', '4,0&nbsp;m', '4,5&nbsp;m'],
    ['Till tomtgräns', '4,5&nbsp;m, eller närmare med grannens medgivande', '4,5&nbsp;m, eller närmare med grannens medgivande'],
])

GUIDER += [
    dict(
        fil='grund-attefallshus.html',
        datum='2026-12-03', datum_txt='3 december 2026',
        titel='Grund till attefallshus: platta eller plintar? | Legohus Stockholm',
        rubrik='Grund till attefallshus',
        h1='Vilken grund passar ett attefallshus?',
        beskr='Platta på mark eller plintar: vilken grund ett attefallshus behöver, vad marken avgör, vad som ska vara '
              'klart innan huset kommer och när grunden ingår i priset.',
        lead='Huset kommer färdigt från fabriken, men grunden görs på plats, och det är marken på din tomt som avgör vilken '
             'som passar. Här är skillnaden mellan platta och plintar och vad som ska vara klart innan huset kommer.',
        las='3', bild='foto/platta-guide', alt='Gjuten betongplatta med inplastade väggelement runt om och en kranbil vid bygget',
        delning='dronare-platta.jpg', stampel='GRUND · PLATTA · PLINTAR ·',
        kort='Ett attefallshus står oftast på en gjuten platta på mark eller på plintar. Plattan passar plan mark, plintarna '
             'sluttning och berg. Grunden ska vara klar innan huset kommer, om du inte valt paketet med entreprenad, där vi gör den.',
        kortlank=('vad-kostar-ett-attefallshus.html', 'Se vad som ingår'),
        tal=[('2', '', 'vanliga grunder: platta och plintar', True), ('30', 'm²', 'Yasmine, 7,5 × 4 m', True),
             ('40', 'm²', 'Linnéa, 10 × 4 m', True), ('50', 'm²', 'Isabelle, 12,5 × 4 m', True)],
        sektioner=[
            ('typer', 'Platta eller plintar?', 'Platta eller plintar',
             p('De två vanligaste grunderna för ett mindre hus är en gjuten platta på mark och plintar. Båda bär huset; '
               'skillnaden är vilken mark de passar.', 'rg-ingress') + '\n\n' +
             vs(('plan', 'Platta på mark', 'För plan mark', ['Gjuten betongplatta', 'Rören för vatten och avlopp gjuts in',
                                                            'Golvet ligger direkt på plattan'], False),
                ('stomme', 'Plintar', 'För sluttning och berg', ['Sluttning', 'Berg', 'Golvbjälklag', 'Luft under huset'], True),
                samma='Vilken grund som passar avgörs av marken, inte av huset.')),
            ('marken', 'Vad avgör vilken grund som passar?', 'Vad marken avgör',
             kort_lista([
                 ('linjal', 'Lutningen', 'Plan mark passar en platta. Sluttande mark tas lättast upp med plintar.'),
                 ('kultur', 'Berget', 'Hur djupt det är ned till berget. Grunt berg kan betyda plintar direkt på berget – eller sprängning.'),
                 ('plan', 'Jordarten', 'Hur marken bär och hur vattnet rinner undan avgör hur mycket som ska grävas och fyllas.'),
                 ('vvs', 'Vatten och avlopp', 'Var ledningarna kommer in. I en platta gjuts rören in, så de ska vara planerade innan.'),
                 ('pil', 'Framkomligheten', 'Lastbil och kranbil ska nå fram till grunden när huset levereras.'),
             ], 'rg-lov')),
            ('klart', 'Vad ska vara klart innan huset kommer?', 'Klart innan leverans',
             kort_lista([
                 ('plan', 'Grunden', 'Plattan eller plintarna ska vara gjutna och klara.'),
                 ('stomme', 'El', 'Elen ska vara framdragen till huset.'),
                 ('vvs', 'Vatten och avlopp', 'Ledningarna ska vara framdragna till grunden.'),
                 ('grans', 'Uppfarten', 'En fast yta där lastbil och kranbil kommer fram.'),
             ]) + '\n\n' +
             p('I paketet nyckelfärdig modul med entreprenad gör vi markarbetet och grunden och kopplar in el och VA, så du '
               'behöver inte ordna något av det själv.')),
            ('paket', 'Ingår grunden i priset?', 'Grunden i paketen',
             tabell(['Paket', 'Grunden'], [
                 ['Prefab stomme', 'Du ordnar grunden'],
                 ['Klimatskal', 'Du ordnar grunden'],
                 ['Nyckelfärdig modul', 'Du ordnar grunden, vi lyfter huset på plats'],
                 ['Nyckelfärdig + entreprenad', 'Ingår, med markarbete och inkoppling av el och VA'],
             ]) + '\n\n' +
             p('Är grunden inte gjuten kan du lägga till ett golvbjälklag till prefab stomme. Priserna för varje paket står i '
               '<a href="vad-kostar-ett-attefallshus.html">Vad kostar ett attefallshus?</a>')),
            ('fragor', 'Vanliga frågor om grund till attefallshus', 'Vanliga frågor', None),
            ('kallor', 'Varifrån kommer uppgifterna?', 'Källor',
             kallor('Uppgifterna om paketen är Legohus Stockholms egna. Vilken grund som passar just din tomt avgörs av '
                    'marken, så stäm av med oss eller en markentreprenör innan något gjuts. ' + REGLER_KALLA)),
        ],
        fragor=GRUND_FRAGOR,
        vidare=['kostnad', 'hus', 'regler'],
        slut=('Vad får du bygga på din tomt?', 'Svara på några frågor om tomten, så ser du hur stort hus som ryms, '
              'hur högt det får bli och vad du behöver prata med kommunen om.', ('vad-far-jag-bygga.html', 'Räkna på din tomt')),
    ),
    dict(
        fil='attefallshus-med-bastu.html',
        datum='2026-12-03', datum_txt='3 december 2026',
        titel='Attefallshus med bastu: regler och anmälan | Legohus Stockholm',
        rubrik='Attefallshus med bastu',
        h1='Attefallshus med bastu: vad gäller?',
        beskr='Får man bygga en bastu som attefallshus? Måtten, när anmälan krävs för vedeldat aggregat och dusch, och '
              'vårt hus med bastu.',
        lead='En bastu är en av de vanligaste sakerna att bygga som attefallshus. Själva byggnaden kräver ingen anmälan, men '
             'ett vedeldat aggregat och en dusch gör det. Här är vad som gäller.',
        las='3', bild='stamning/isabelle-vinter', alt='Rött trähus med vita knutar och rött plåttak på snöiga klippor vid havet, illustration',
        delning='stamning-isabelle-vinter.jpg', stampel='BASTU · ATTEFALL · 2026 ·',
        kort='En bastu får byggas som komplementbyggnad utan bygglov, inom samma mått som ett attefallshus: 30&nbsp;m² inom '
             'detaljplan och 50&nbsp;m² utanför. Ett vedeldat aggregat och en dusch med vatten och avlopp ska anmälas till kommunen.',
        kortlank=('sadel-50.html', 'Se Isabelle med bastu'),
        tal=[('30', 'm²', 'inom detaljplan', True), ('50', 'm²', 'utanför detaljplan', True),
             ('4,0', 'm', 'nockhöjd inom detaljplan', True), ('2', 'm²', 'bastun i Isabelle', True)],
        sektioner=[
            ('regler', 'Får man bygga en bastu utan bygglov?', 'Utan bygglov',
             p('Ja. En bastu räknas som en komplementbyggnad, och sedan 1 december 2025 krävs varken bygglov eller anmälan för '
               'själva byggnaden så länge den håller sig inom måtten.') + '\n\n' + MATT_TABELL),
            ('anmalan', 'När krävs anmälan för en bastu?', 'Anmälan',
             p('Det är aggregatet och vattnet som avgör, inte byggnaden.', 'rg-ingress') + '\n\n' +
             vs(('eldstad', 'Vedeldat aggregat', 'Anmälan krävs', ['Eldstad med rökkanal', 'Anmäls till kommunen'], False),
                ('stomme', 'Elaggregat', 'Ingen eldstad', ['Ingen rökkanal', 'Behörig elinstallatör'], True),
                samma='Dusch och avlopp anmäls i båda fallen.')),
            ('dusch', 'Behöver bastun dusch och avlopp?', 'Dusch och avlopp',
             p('Inte för att få byggas. Men en dusch eller ett avlopp i bastun är installationer för vatten och avlopp, och de '
               'ska anmälas till kommunen.') + '\n\n' +
             citat('Själva bastun kräver ingen anmälan. Eldstaden och vattnet gör det.',
                   ('Själva byggnaden', 'Ingen anmälan'), ('Vedeldat aggregat, dusch, avlopp', 'Anmälan'))),
            ('isabelle', 'Kan bastun sitta i ett hus man bor i?', 'Isabelle med bastu',
             p('Ja. Isabelle, vårt fritidshus på 50&nbsp;m², har en bastu bredvid WC/bad, med allrum, sovrum och loft.') + '\n\n' +
             tabell(['Isabelle', ''], [
                 ['Storlek', '50&nbsp;m², 12,5&nbsp;×&nbsp;4&nbsp;m'],
                 ['Rum', 'Allrum, sovrum, WC/bad, bastu och loft'],
                 ['Bastu', '2&nbsp;m²'],
                 ['Pris', 'Från 535&nbsp;000&nbsp;kr som prefab stomme, 1&nbsp;325&nbsp;000&nbsp;kr nyckelfärdig'],
             ]) + '\n\n' +
             p('Isabelle är större än attefallsmåtten inom detaljplan och kräver där bygglov. Utanför detaljplan kan huset byggas '
               'utan bygglov som komplementbostadshus vid ett befintligt bostadshus, se '
               '<a href="fritidshus-bygglov.html">Bygglov för fritidshus</a>.')),
            ('fragor', 'Vanliga frågor om attefallshus med bastu', 'Vanliga frågor', None),
            ('kallor', 'Varifrån kommer uppgifterna?', 'Källor',
             kallor('Att en eldstad och installationer för vatten och avlopp ska anmälas även när byggnaden är lovfri står hos '
                    'Boverket. ' + REGLER_KALLA)),
        ],
        fragor=BASTU_FRAGOR,
        vidare=['isabelle', 'regler', 'kostnad'],
        slut=('Se Isabelle i 3D', 'Öppna Isabelle i Bygg online, välj paket och färger och se priset direkt.',
              ('rita-hus.html?modell=sadel-50', 'Öppna Bygg online')),
    ),
    dict(
        fil='hyra-ut-attefallshus.html',
        datum='2026-12-03', datum_txt='3 december 2026',
        titel='Hyra ut attefallshus: regler och skatt 2026 | Legohus Stockholm',
        rubrik='Hyra ut attefallshus',
        h1='Hyra ut ett attefallshus: regler och skatt',
        beskr='Får man hyra ut ett attefallshus? Vad som krävs av huset, och hur hyran beskattas: 40 000 kr plus 20 procent '
              'av hyran är skattefritt per bostad och år.',
        lead='Ett attefallshus kan bli en hyresintäkt, som bostad året om eller som stuga några veckor om året. Här är vad '
             'som krävs av huset och hur hyran beskattas.',
        las='3', bild='stamning/linnea-vinter', alt='Vitt trähus med svart plåttak bland snöiga tallar, illustration',
        delning='stamning-linnea-vinter.jpg', stampel='UTHYRNING · SKATT · 2026 ·',
        kort='Ja. Byggs huset som komplementbostadshus, med kök och badrum, kan det hyras ut som bostad. Hyr du ut privat är '
             '40&nbsp;000&nbsp;kr plus 20 procent av hyran skattefritt per bostad och år, och överskottet beskattas med 30 procent.',
        kortlank=('aga-och-hyra-ut.html#kalkyl', 'Räkna på uthyrningen'),
        tal=[('40', 'tkr', 'avdrag per bostad och år', True), ('20', '%', 'av hyran, extra avdrag', True),
             ('30', '%', 'skatt på överskottet', True), ('30', 'm²', 'inom detaljplan', True)],
        sektioner=[
            ('huset', 'Vad krävs för att få hyra ut huset?', 'Vad som krävs',
             vs(('bostad', 'Komplementbostadshus', 'Kan hyras ut som bostad', ['Kök och badrum', 'Byggt efter kraven för bostäder',
                                                                             'Går att bo i året om'], False),
                ('bod', 'Komplementbyggnad', 'Inte en bostad', ['Gäststuga', 'Kontor', 'Förråd', 'Bastu'], True),
                samma='Måtten och avstånden är desamma.') + '\n\n' +
             p('Ett komplementbostadshus byggs i anslutning till ett en- eller tvåbostadshus som redan finns på tomten. Vad som '
               'krävs av huset står i <a href="bo-i-attefallshus-aret-runt.html">Bo i attefallshus året runt</a>.')),
            ('skatt', 'Hur beskattas hyran?', 'Skatten',
             p('Hyr du ut huset privat gäller Skatteverkets regler för uthyrning av privatbostad.') + '\n\n' +
             tabell(['Regel', ''], [
                 ['Schablonavdrag', '40&nbsp;000&nbsp;kr per bostad och år'],
                 ['Extra avdrag för småhus', '20 procent av hyresintäkten'],
                 ['Skatt på överskottet', '30 procent'],
                 ['Flera ägare', 'Avdraget delas efter ägarandel'],
             ]) + '\n\n' +
             p('Exempel: du hyr ut huset för 80&nbsp;000&nbsp;kr om året. Avdragen blir 40&nbsp;000&nbsp;kr plus 16&nbsp;000&nbsp;kr, '
               'alltså 56&nbsp;000&nbsp;kr. Kvar blir 24&nbsp;000&nbsp;kr, och skatten på det är 7&nbsp;200&nbsp;kr.')),
            ('kalkyl', 'Hur mycket kan uthyrningen täcka?', 'Räkna på det',
             p('I <a href="aga-och-hyra-ut.html#kalkyl">uthyrningskalkylen</a> drar du i reglagen med dina egna siffror och ser '
               'hur mycket hyran täcker av husets kostnad.') + '\n\n' +
             kort_lista([
                 ('plan', 'Hyresavtalet', 'Skriv ett avtal om hyran, tiden och vad som ingår.'),
                 ('brand', 'Försäkringen', 'Kontrollera med ditt försäkringsbolag att försäkringen gäller när huset hyrs ut.'),
                 ('ritning', 'Deklarationen', 'Hyran deklareras varje år, och avdragen görs i deklarationen.'),
             ], 'rg-lov')),
            ('yasmine', 'Vilket hus passar att hyra ut?', 'Huset',
             p('Vårt attefallshus Yasmine är 30&nbsp;m² med allrum, sovrum, WC/bad och loft. Som nyckelfärdig modul har det kök '
               'med vitvaror och badrum med kakel och klinker, och kostar 995&nbsp;000&nbsp;kr inkl. moms. Se huset på '
               '<a href="kupa-30.html">sidan om Yasmine</a>.')),
            ('fragor', 'Vanliga frågor om att hyra ut attefallshus', 'Vanliga frågor', None),
            ('kallor', 'Varifrån kommer uppgifterna?', 'Källor',
             kallor('Skattereglerna är kontrollerade den 3 december 2026 mot Skatteverkets sida '
                    f'<a href="{SKV}" target="_blank" rel="noopener">Hyra ut privatbostad</a>. Beloppen kan ändras, så '
                    'kontrollera aktuella regler innan du deklarerar. Det här är inte skatterådgivning. ' + REGLER_KALLA)),
        ],
        fragor=HYRA_FRAGOR,
        vidare=['aretrunt', 'hus', 'kostnad'],
        slut=('Räkna på uthyrningen', 'Dra i reglagen med dina egna siffror och se hur mycket hyran täcker av husets kostnad.',
              ('aga-och-hyra-ut.html#kalkyl', 'Öppna kalkylen')),
    ),
]


# --------------------------------------------------------------------------
# Två guider till (2026-12-03): prefab och modulhus, attefallshus 50 kvm
# --------------------------------------------------------------------------
PREFAB_FRAGOR = [
    ('Vad är ett prefab hus?',
     'Ett hus vars delar tillverkas färdiga i en fabrik och monteras på tomten. Prefab är kort för prefabricerad. Delarna kan '
     'vara väggelement och takkassetter som reses på plats, eller hela moduler som lyfts på grunden.'),
    ('Vad är ett modulhus?',
     'Ett hus som byggs färdigt i fabriken som en volym, med el, VVS, kök och badrum, och som lyfts på grunden med kran. '
     'Det som återstår på tomten är montage och inkoppling.'),
    ('Vad kostar ett modulhus?',
     'Hos oss kostar Yasmine på 30&nbsp;m² 995&nbsp;000&nbsp;kr som nyckelfärdig modul, Linnéa på 40&nbsp;m² '
     '1&nbsp;250&nbsp;000&nbsp;kr och Isabelle på 50&nbsp;m² 1&nbsp;325&nbsp;000&nbsp;kr, inkl. moms och montage på färdig '
     'grund. Frakten tillkommer enligt zon.'),
    ('Är en prefab stomme samma sak som en byggsats?',
     'Inte riktigt. En byggsats är ofta virke som du bygger ihop själv. En prefab stomme består av väggar, takkassetter och '
     'bjälklag som redan är byggda i fabriken, så på tomten reser du färdiga delar.'),
    ('Kan jag bygga färdigt huset själv?',
     'Ja. Prefab stomme och klimatskal är till för dig som bygger vidare själv eller med egen snickare. Med nyckelfärdig '
     'modul är huset färdigt när det står på grunden.'),
    ('Behöver ett modulhus bygglov?',
     'Samma regler gäller som för andra hus. Inom attefallsmåtten, 30&nbsp;m² inom detaljplan och 50&nbsp;m² utanför, krävs '
     'inget bygglov. Större hus kräver i regel bygglov.'),
]

FEMTIO_FRAGOR = [
    ('Får man bygga ett attefallshus på 50 kvm?',
     'Ja, utanför detaljplan. Sedan 1 december 2025 får ett attefallshus där vara 50&nbsp;m² byggnadsarea och 4,5&nbsp;m '
     'högt utan bygglov. Inom detaljplan gäller 30&nbsp;m² och 4,0&nbsp;m.'),
    ('Räknas loftet in i de 50 kvm?',
     'Nej. Måttet gäller byggnadsarean, alltså den yta huset tar upp på marken. Ett loft under taket räknas inte, men '
     'nockhöjden sätter gränsen för hur högt det kan bli.'),
    ('Hur högt får ett attefallshus på 50 kvm vara?',
     'Högst 4,5&nbsp;m till nocken utanför detaljplan. Våra hus har nockhöjd 4,0&nbsp;m, med loft under taket.'),
    ('Måste jag anmäla ett attefallshus på 50 kvm?',
     'Inte själva byggnaden. Men vatten, avlopp, ventilation och eldstad ska anmälas till kommunen.'),
    ('Vad kostar ett attefallshus på 50 kvm?',
     'Isabelle på 50&nbsp;m² kostar från 535&nbsp;000&nbsp;kr som prefab stomme och 1&nbsp;325&nbsp;000&nbsp;kr som '
     'nyckelfärdig modul, inkl. moms. Frakten tillkommer enligt zon.'),
    ('Kan man bo i ett attefallshus på 50 kvm?',
     'Ja, om det byggs som komplementbostadshus med kök och badrum. Vad som krävs står i '
     '<a href="bo-i-attefallshus-aret-runt.html">Bo i attefallshus året runt</a>.'),
]

TUMME.update({
    'prefab': ('Prefab hus och modulhus', 'Skillnaden och vad det kostar.', 'prefab-hus-modulhus.html', 'guide-prefab.webp'),
    'femtio': ('Attefallshus 50 kvm', 'Var det får byggas och vilka hus som passar.', 'attefallshus-50-kvm.html', 'guide-50.webp'),
})

GUIDER += [
    dict(
        fil='prefab-hus-modulhus.html',
        datum='2026-12-03', datum_txt='3 december 2026',
        titel='Prefab hus och modulhus: skillnad och pris 2026 | Legohus Stockholm',
        rubrik='Prefab hus och modulhus',
        h1='Prefab hus eller modulhus: vad är skillnaden?',
        beskr='Vad prefab och modulhus betyder, hur de skiljer sig från en byggsats och vad de kostar: från 350 000 kr som '
              'prefab stomme till 995 000 kr som nyckelfärdig modul, inkl. moms.',
        lead='Både prefab och modulhus byggs i fabrik. Skillnaden är hur mycket av huset som är färdigt när det kommer till '
             'tomten. Här är vad orden betyder och vad det kostar.',
        las='4', bild='foto/prefab-guide', alt='Röda väggelement byggs i Legohus fabrik, med byggare i varselkläder i bakgrunden',
        delning='prefab-guide.jpg', stampel='PREFAB · MODUL · 2026 ·',
        kort='Ett prefab hus levereras som färdiga väggar, takkassetter och bjälklag som reses på tomten. Ett modulhus kommer '
             'färdigt med el, VVS, kök och badrum och lyfts på grunden med kran. Hos oss kostar det från 350&nbsp;000&nbsp;kr '
             'som prefab stomme och 995&nbsp;000&nbsp;kr som nyckelfärdig modul, inkl. moms.',
        kortlank=('vad-kostar-ett-attefallshus.html', 'Se priserna'),
        tal=[('2', '', 'sätt: element eller modul', True), ('350', 'tkr', 'prefab stomme, 30 m²', True),
             ('995', 'tkr', 'nyckelfärdig modul, 30 m²', True), ('4', 'm', 'bred, Yasmine till Isabelle', True)],
        sektioner=[
            ('skillnad', 'Vad är skillnaden mellan prefab och modulhus?', 'Prefab eller modul',
             p('Båda byggs under tak i fabrik. Skillnaden är hur mycket som är färdigt när huset kommer till tomten.',
               'rg-ingress') + '\n\n' +
             vs(('stomme', 'Prefab stomme', 'Färdiga delar', ['Väggelement', 'Takkassetter', 'Bjälklag',
                                                             'Reses på tomten'], False),
                ('bostad', 'Modulhus', 'Färdigt hus', ['El och VVS', 'Kök och badrum', 'Lyfts på grunden med kran'], True),
                samma='Huset och måtten är desamma. Det är bara hur långt det är byggt som skiljer.')),
            ('byggsats', 'Är prefab samma sak som en byggsats?', 'Byggsats',
             p('Inte riktigt. En byggsats är ofta virke som du bygger ihop själv på tomten. Vår prefab stomme består av '
               'väggelement på 170&nbsp;mm med ytterpanel, takkassetter, mellanbjälklag och innerväggsstomme, som redan är '
               'byggda i fabriken och levereras emballerade vid tomtgränsen.') + '\n\n' +
             citat('En byggsats bygger du ihop. En prefab stomme reser du.',
                   ('Byggsats', 'Virke att bygga av'), ('Prefab stomme', 'Färdiga väggar och tak'))),
            ('paket', 'Hur långt kan huset vara byggt?', 'Fyra paket',
             p('Vi bygger samma hus i fyra steg, från stomme till nyckelfärdigt. Priserna gäller Yasmine på 30&nbsp;m², inkl. moms.') + '\n\n' +
             tabell(['Paket', 'Det här får du', 'Pris'], [
                 ['Prefab stomme', 'Väggelement, takkassetter och bjälklag, levererade vid tomtgränsen', '350&nbsp;000&nbsp;kr'],
                 ['Klimatskal', 'Stommen plus isolering, fönster, dörrar, plåttak och montering', '595&nbsp;000&nbsp;kr'],
                 ['Nyckelfärdig modul', 'Klimatskalet plus el, VVS, kök, badrum, golv, kranlyft och montage', '995&nbsp;000&nbsp;kr'],
                 ['Nyckelfärdig + entreprenad', 'Allt ovan plus grund, markarbete, inkoppling och kommunprocess', 'från 1&nbsp;250&nbsp;000&nbsp;kr'],
             ])),
            ('pris', 'Vad kostar ett modulhus?', 'Pris per hus',
             tabell(['Hus', 'Prefab stomme', 'Nyckelfärdig modul'], [
                 ['Yasmine, 30&nbsp;m²', '350&nbsp;000&nbsp;kr', '995&nbsp;000&nbsp;kr'],
                 ['Linnéa, 40&nbsp;m²', '450&nbsp;000&nbsp;kr', '1&nbsp;250&nbsp;000&nbsp;kr'],
                 ['Isabelle, 50&nbsp;m², med bastu', '535&nbsp;000&nbsp;kr', '1&nbsp;325&nbsp;000&nbsp;kr'],
                 ['Pulpet 70 och Sadel 90', 'På förfrågan', 'På förfrågan'],
             ]) + '\n\n' +
             p('Priserna är inkl. moms. Frakten tillkommer enligt zon, och grunden ingår bara i paketet med entreprenad. '
               'Vad som tillkommer står i <a href="vad-kostar-ett-attefallshus.html">Vad kostar ett attefallshus?</a>')),
            ('leverans', 'Hur kommer ett modulhus på plats?', 'Leveransen',
             kort_lista([
                 ('plan', 'Grunden är klar', 'Plattan eller plintarna är gjutna, och el, vatten och avlopp är framdragna.'),
                 ('pil', 'Transporten', 'Huset kommer inplastat på lastbil, tillsammans med kranbil.'),
                 ('stomme', 'Kranlyftet', 'Modulen lyfts på grunden och fästs.'),
                 ('vvs', 'Montage och inkoppling', 'Huset monteras färdigt, kopplas in och slutkontrolleras.'),
             ], 'rg-lov') + '\n\n' +
             p('Hur grunden görs står i <a href="grund-attefallshus.html">Grund till attefallshus</a>.')),
            ('fragor', 'Vanliga frågor om prefab hus och modulhus', 'Vanliga frågor', None),
            ('kallor', 'Varifrån kommer uppgifterna?', 'Källor',
             kallor('Paketen och priserna är Legohus Stockholms egna, inklusive moms, uppdaterade den 3 december 2026. Frakten '
                    'tillkommer enligt zon och det exakta priset står i offerten. ' + REGLER_KALLA)),
        ],
        fragor=PREFAB_FRAGOR,
        vidare=['kostnad', 'grund', 'hus'],
        slut=('Se priset medan du väljer', 'Välj hus, paket och färger i Bygg online, se huset i 3D och priset direkt, '
              'och skicka det som en förfrågan.', ('rita-hus.html?modell=kupa-30', 'Öppna Bygg online')),
    ),
    dict(
        fil='attefallshus-50-kvm.html',
        datum='2026-12-03', datum_txt='3 december 2026',
        titel='Attefallshus 50 kvm: regler och hus med loft | Legohus Stockholm',
        rubrik='Attefallshus 50 kvm',
        h1='Attefallshus på 50 kvm: var får man bygga det?',
        beskr='Sedan december 2025 får ett attefallshus vara 50 m² och 4,5 m högt utanför detaljplan. Var det gäller, om '
              'loftet räknas, och vilka hus som passar.',
        lead='Sedan 1 december 2025 får ett attefallshus vara 50&nbsp;m² utanför detaljplan, i stället för 30. Här är var '
             'det gäller, vad som räknas in och vilka hus som passar.',
        las='3', bild='stamning/gront-hus-sadel90', alt='Grönt trähus med sadeltak och loft vid havet i solnedgång, illustration',
        delning='stamning-gront-hus-sadel90.jpg', stampel='50 KVM · ATTEFALL · 2026 ·',
        kort='Utanför detaljplan får ett attefallshus vara 50&nbsp;m² byggnadsarea och 4,5&nbsp;m högt, utan bygglov. Inom '
             'detaljplan gäller 30&nbsp;m² och 4,0&nbsp;m. Huset byggs på en tomt med ett en- eller tvåbostadshus, och ett loft '
             'räknas inte in i ytan.',
        kortlank=('sadel-50.html', 'Se Isabelle, 50 m²'),
        tal=[('50', 'm²', 'utanför detaljplan', True), ('4,5', 'm', 'nockhöjd utanför', True),
             ('65', 'm²', 'sammanlagt på tomten', True), ('30', 'm²', 'inom detaljplan', True)],
        sektioner=[
            ('matten', 'Var får ett attefallshus vara 50 kvm?', 'Måtten',
             p('Utanför detaljplan. Inom detaljplan är gränsen fortfarande 30&nbsp;m². Måtten gäller sedan 1 december 2025.') +
             '\n\n' + MATT_TABELL),
            ('detaljplan', 'Hur vet jag om tomten ligger utanför detaljplan?', 'Detaljplan',
             p('Kommunens webbkarta eller planavdelning visar om tomten omfattas av en detaljplan. Många tomter på landet och '
               'i skärgården gör det inte, men det gäller inte alla.') + '\n\n' +
             p('I <a href="vad-far-jag-bygga.html">Vad får jag bygga på min tomt?</a> svarar du på några frågor och ser hur '
               'stort hus som ryms.')),
            ('loft', 'Räknas loftet in i de 50 kvm?', 'Loftet',
             p('Nej. Måttet gäller byggnadsarean, den yta huset tar upp på marken. Ett loft under taket räknas inte in, men '
               'nockhöjden sätter gränsen för hur högt det kan bli.') + '\n\n' +
             citat('Ytan räknas på marken. Loftet räknas inte.',
                   ('Byggnadsarea', 'Max 50&nbsp;m²'), ('Nockhöjd', 'Max 4,5&nbsp;m'))),
            ('husen', 'Vilka hus passar?', 'Husen',
             p('Våra tre minsta hus har sadeltak, loft och nockhöjd 4,0&nbsp;m. Alla tre ryms utanför detaljplan.') + '\n\n' +
             tabell(['Hus', 'Mått', 'Rum', 'Nyckelfärdig modul'], [
                 ['Yasmine, 30&nbsp;m²', '7,5&nbsp;×&nbsp;4&nbsp;m', 'Allrum, sovrum, WC/bad, loft', '995&nbsp;000&nbsp;kr'],
                 ['Linnéa, 40&nbsp;m²', '10&nbsp;×&nbsp;4&nbsp;m', 'Allrum, sovrum, WC/bad, loft', '1&nbsp;250&nbsp;000&nbsp;kr'],
                 ['Isabelle, 50&nbsp;m²', '12,5&nbsp;×&nbsp;4&nbsp;m', 'Allrum, sovrum, WC/bad, bastu, loft', '1&nbsp;325&nbsp;000&nbsp;kr'],
             ]) + '\n\n' +
             p('Priserna är inkl. moms. Inom detaljplan ryms bara Yasmine utan bygglov.')),
            ('tomten', 'Hur mycket får stå på tomten?', 'Hela tomten',
             p('Alla lovfria komplementbyggnader på tomten får tillsammans vara 65&nbsp;m² utanför detaljplan. Bygger du ett hus '
               'på 50&nbsp;m² finns alltså 15&nbsp;m² kvar, till exempel för ett förråd.') + '\n\n' +
             kort_lista([
                 ('bostad', 'Ett bostadshus på tomten', 'Attefallshuset byggs på en tomt med ett en- eller tvåbostadshus.'),
                 ('grans', 'Avstånd till tomtgränsen', 'Minst 4,5&nbsp;m, eller närmare med grannens skriftliga medgivande.'),
                 ('vvs', 'Anmälan', 'Vatten, avlopp, ventilation och eldstad ska anmälas till kommunen.'),
             ], 'rg-lov')),
            ('fragor', 'Vanliga frågor om attefallshus på 50 kvm', 'Vanliga frågor', None),
            ('kallor', 'Varifrån kommer uppgifterna?', 'Källor',
             kallor('Kommunen avgör vad som gäller för just din tomt, så stäm av innan du bygger. Priserna är Legohus '
                    'Stockholms egna, inklusive moms. ' + REGLER_KALLA)),
        ],
        fragor=FEMTIO_FRAGOR,
        vidare=['isabelle', 'regler', 'stockholm'],
        slut=('Vad får du bygga på din tomt?', 'Svara på några frågor om tomten, så ser du hur stort hus som ryms, '
              'hur högt det får bli och vad du behöver prata med kommunen om.', ('vad-far-jag-bygga.html', 'Räkna på din tomt')),
    ),
]


# Attefallshus i Stockholm (2026-12-03): egen sida för sökordet "attefallshus stockholm",
# där sajten låg på sida 5. Bara regler som redan står i guiderna, sajtens egna priser
# och leveransvillkor. Inga påståenden om enskilda kommuner utöver det allmänna.
STHLM_FRAGOR = [
    ('Hur stort attefallshus får man bygga i Stockholm?',
     'Inom detaljplan 30&nbsp;m² byggnadsarea och 4,0&nbsp;m nockhöjd, utanför detaljplan 50&nbsp;m² och 4,5&nbsp;m. De flesta '
     'villatomter i Stockholm och närförorterna ligger inom detaljplan, så där gäller oftast 30&nbsp;m². Kommunens karta '
     'visar vad som gäller för din tomt.'),
    ('Behöver man bygglov för ett attefallshus i Stockholm?',
     'Nej, inte inom måtten. Men vatten, avlopp, ventilation och eldstad ska anmälas till kommunen innan du bygger. I '
     'Stockholms stad är det stadsbyggnadsnämnden, i andra kommuner byggnadsnämnden.'),
    ('Vad kostar ett attefallshus i Stockholm?',
     'Yasmine på 30&nbsp;m² kostar från 350&nbsp;000&nbsp;kr som prefab stomme, 595&nbsp;000&nbsp;kr som klimatskal och '
     '995&nbsp;000&nbsp;kr som nyckelfärdig modul, inkl. moms. Nyckelfärdigt med grund, inkoppling och kommunprocess kostar '
     'från 1&nbsp;250&nbsp;000&nbsp;kr. Frakten till tomten tillkommer enligt zon.'),
    ('Kan man bygga ett attefallshus i skärgården?',
     'Ja, om det redan finns ett en- eller tvåbostadshus på tomten. Många skärgårdstomter ligger utanför detaljplan, och då '
     'får huset vara 50&nbsp;m². Nära vatten gäller ofta strandskydd, och då krävs dispens även om huset annars är '
     'lovfritt.'),
    ('Hur nära grannen får ett attefallshus stå?',
     'Minst 4,5&nbsp;m från tomtgränsen, eller närmare om grannen ger sitt skriftliga medgivande.'),
    ('Hur kommer huset till tomten?',
     'Med lastbil och kranbil, som lyfter huset på den färdiga grunden. Tomten behöver gå att nå med de bilarna. Berätta '
     'var tomten ligger när du skickar förfrågan, så räknar vi frakten och ser hur huset kommer fram.'),
]

TUMME.update({
    'stockholm': ('Attefallshus i Stockholm', 'Regler, pris och leverans i Stockholm.', 'attefallshus-stockholm.html', 'guide-stockholm-v.webp'),
})

GUIDER += [
    dict(
        fil='attefallshus-stockholm.html',
        datum='2026-12-03', datum_txt='3 december 2026',
        titel='Attefallshus i Stockholm: regler, pris och leverans | Legohus Stockholm',
        rubrik='Attefallshus i Stockholm',
        h1='Attefallshus i Stockholm',
        beskr='Bygga attefallshus i Stockholm: 30 m² inom detaljplan och 50 m² utanför, vem du anmäler till, vad det kostar '
              'och hur huset kommer till tomten. Från 350 000 kr inkl. moms.',
        lead='Vi bygger attefallshus under tak i vår fabrik i Sverige och levererar dem till tomter i Stockholmsområdet. Här '
             'är vad som gäller i Stockholm, vad det kostar och hur huset kommer på plats.',
        las='4', bild='stamning/yasmine-vinter', alt='Yasmine, grått attefallshus med vita knutar och trädäck i snöig skog, illustration',
        delning='stamning-yasmine-vinter.jpg', stampel='STOCKHOLM · ATTEFALL · 2026 ·',
        kort='I Stockholm får ett attefallshus vara 30&nbsp;m² och 4,0&nbsp;m högt inom detaljplan, där de flesta villatomter '
             'ligger, och 50&nbsp;m² och 4,5&nbsp;m utanför, som ofta i skärgården. Vatten, avlopp och ventilation anmäls till '
             'kommunen. Hos oss kostar Yasmine på 30&nbsp;m² från 350&nbsp;000&nbsp;kr, och nyckelfärdig modul 995&nbsp;000&nbsp;kr, '
             'inkl. moms.',
        kortlank=('kupa-30.html', 'Se Yasmine, 30 m²'),
        tal=[('30', 'm²', 'inom detaljplan', True), ('50', 'm²', 'utanför detaljplan', True),
             ('4,5', 'm', 'till tomtgränsen', True), ('995', 'tkr', 'nyckelfärdig modul, 30 m²', True)],
        sektioner=[
            ('matten', 'Hur stort attefallshus får man bygga i Stockholm?', 'Måtten',
             p('Samma regler gäller i hela landet. Det som avgör storleken är om tomten ligger inom eller utanför detaljplan.',
               'rg-ingress') + '\n\n' +
             vs(('plan', 'Inom detaljplan', 'De flesta villatomter', ['30&nbsp;m² byggnadsarea', '4,0&nbsp;m nockhöjd',
                                                                     '45&nbsp;m² lovfritt på tomten'], False),
                ('stomme', 'Utanför detaljplan', 'Ofta i skärgården', ['50&nbsp;m² byggnadsarea', '4,5&nbsp;m nockhöjd',
                                                                    '65&nbsp;m² lovfritt på tomten'], False),
                samma='Huset ska stå minst 4,5&nbsp;m från tomtgränsen, eller närmare med grannens skriftliga medgivande.') +
             '\n\n' +
             p('I Stockholms stad och i villaområdena i närförorterna ligger de flesta tomter inom detaljplan. Kommunens '
               'webbkarta visar vad som gäller för just din tomt. I <a href="vad-far-jag-bygga.html">Vad får jag bygga på min '
               'tomt?</a> ser du hur stort hus som ryms.')),
            ('kommunen', 'Vad ska jag anmäla till kommunen?', 'Kommunen',
             p('Själva huset behöver varken bygglov eller anmälan inom måtten. Men det som gör det till en bostad ska anmälas '
               'och få startbesked innan du bygger.') + '\n\n' +
             kort_lista([
                 ('vvs', 'Vatten och avlopp', 'Anmäls till kommunen. Anslutning till kommunalt VA kostar en avgift.'),
                 ('bostad', 'Ventilation och eldstad', 'Anmäls också, till exempel en braskamin eller ett ventilationsaggregat.'),
                 ('grans', 'Strandskydd', 'Nära sjöar och hav krävs strandskyddsdispens, även för ett lovfritt hus.'),
             ], 'rg-lov') + '\n\n' +
             p('I Stockholms stad hanteras anmälan av stadsbyggnadsnämnden och i övriga kommuner av byggnadsnämnden. I '
               'paketet nyckelfärdig modul med entreprenad sköter vi kommunprocessen.')),
            ('husen', 'Vilket hus passar på en tomt i Stockholm?', 'Husen',
             p('Inom detaljplan ryms Yasmine på 30&nbsp;m² utan bygglov. Utanför detaljplan ryms också Linnéa och Isabelle.') +
             '\n\n' +
             tabell(['Hus', 'Mått', 'Rum', 'Nyckelfärdig modul'], [
                 ['Yasmine, 30&nbsp;m²', '7,5&nbsp;×&nbsp;4&nbsp;m', 'Allrum, sovrum, WC/bad, loft', '995&nbsp;000&nbsp;kr'],
                 ['Linnéa, 40&nbsp;m²', '10&nbsp;×&nbsp;4&nbsp;m', 'Allrum, sovrum, WC/bad, loft', '1&nbsp;250&nbsp;000&nbsp;kr'],
                 ['Isabelle, 50&nbsp;m²', '12,5&nbsp;×&nbsp;4&nbsp;m', 'Allrum, sovrum, WC/bad, bastu, loft', '1&nbsp;325&nbsp;000&nbsp;kr'],
             ]) + '\n\n' +
             p('Priserna är inkl. moms. Alla tre har sadeltak och nockhöjd 4,0&nbsp;m, så de ryms även inom detaljplan på '
               'höjden.')),
            ('pris', 'Vad kostar ett attefallshus i Stockholm?', 'Pris',
             p('Samma hus i fyra paket, från stomme till nyckelfärdigt. Priserna gäller Yasmine på 30&nbsp;m², inkl. moms.') +
             '\n\n' +
             tabell(['Paket', 'Det här får du', 'Pris'], [
                 ['Prefab stomme', 'Väggelement, takkassetter och bjälklag, levererade vid tomtgränsen', '350&nbsp;000&nbsp;kr'],
                 ['Klimatskal', 'Stommen plus isolering, fönster, dörrar, plåttak och montering', '595&nbsp;000&nbsp;kr'],
                 ['Nyckelfärdig modul', 'Klimatskalet plus el, VVS, kök, badrum, golv, kranlyft och montage', '995&nbsp;000&nbsp;kr'],
                 ['Nyckelfärdig + entreprenad', 'Allt ovan plus grund, markarbete, inkoppling och kommunprocess', 'från 1&nbsp;250&nbsp;000&nbsp;kr'],
             ]) + '\n\n' +
             p('Frakten till tomten tillkommer enligt zon. Vad mer som kan tillkomma står i '
               '<a href="vad-kostar-ett-attefallshus.html">Vad kostar ett attefallshus?</a>')),
            ('leverans', 'Hur kommer huset till tomten?', 'Leveransen',
             kort_lista([
                 ('plan', 'Grunden är klar', 'Plattan eller plintarna är gjutna, och el, vatten och avlopp är framdragna.'),
                 ('pil', 'Lastbil och kranbil', 'Huset kommer inplastat. Tomten behöver gå att nå med bilarna.'),
                 ('stomme', 'Kranlyftet', 'Modulen lyfts på grunden. Står kranbilen på gatan kan kommunen kräva tillstånd.'),
                 ('vvs', 'Montage och inkoppling', 'Huset monteras färdigt, kopplas in och slutkontrolleras.'),
             ], 'rg-lov') + '\n\n' +
             p('Frakten prissätts efter hur långt det är till tomten och hur framkomlig den är. Berätta var tomten ligger i '
               'förfrågan, så räknar vi på det. Hur grunden görs står i <a href="grund-attefallshus.html">Grund till '
               'attefallshus</a>.')),
            ('fragor', 'Vanliga frågor om attefallshus i Stockholm', 'Vanliga frågor', None),
            ('kallor', 'Varifrån kommer uppgifterna?', 'Källor',
             kallor('Priserna och paketen är Legohus Stockholms egna, inklusive moms, uppdaterade den 3 december 2026. '
                    'Frakten tillkommer enligt zon och det exakta priset står i offerten. ' + REGLER_KALLA)),
        ],
        fragor=STHLM_FRAGOR,
        vidare=['kostnad', 'regler', 'hyra'],
        slut=('Se ditt hus på din tomt', 'Välj hus, paket och färger i Bygg online, se huset i 3D och priset direkt, '
              'och skicka det som en förfrågan.', ('rita-hus.html?modell=kupa-30', 'Öppna Bygg online')),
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
              <span>Uppdaterad {g.get('datum_txt', DATUM_TXT)}</span>
              <span>{g["las"]} minuters läsning</span>
            </p>
          </div>

          <figure class="rg-topp__bild">
            <span class="rg-topp__ram"><img src="images/{b}.webp" srcset="images/{b}-600.webp 600w, images/{b}.webp 1200w" sizes="(max-width: 900px) 92vw, 560px" width="1200" height="800" loading="eager" fetchpriority="high" decoding="async" alt="{g["alt"]}"></span>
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
         'mainEntity': {'@id': url + '#artikel'}, 'dateModified': g.get('datum', DATUM),
         'breadcrumb': {'@id': url + '#brodsmulor'},
         'primaryImageOfPage': BAS + f'images/{g["bild"]}.webp'},
        {'@type': 'Article', '@id': url + '#artikel', 'headline': g['h1'], 'description': g['beskr'],
         'inLanguage': 'sv-SE', 'datePublished': g.get('datum', DATUM), 'dateModified': g.get('datum', DATUM),
         'author': {'@type': 'Organization', 'name': 'Legohus Stockholm', 'url': BAS},
         'publisher': {'@id': ORG}, 'image': BAS + f'images/{g["bild"]}.webp',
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
