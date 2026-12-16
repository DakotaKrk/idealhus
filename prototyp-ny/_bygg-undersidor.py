# Bygger undersidorna till de sex som-sajterna.
# Sidhuvud, sidfot, stil och skript tas från prototyp-ny/som-<sajt>.html,
# innehållet från idealhus.se-sidorna i repots rot (inget hittas på).
# Kör från repots rot:  python -I prototyp-ny/_bygg-undersidor.py
import re, os, html
from html.parser import HTMLParser

ROT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROT, 'prototyp-ny')
V = '137'  # cache-version för undersida.css

SAJTER = ['alvsbyhus', 'fiskarheden', 'husverket', 'myresjohus', 'sommarnojen', 'sorselestugan']
VERSAL = {'sorselestugan', 'fiskarheden'}

MODELLER = [  # fil, hus, typ-bild
    ('kupa-30', 'yasmine'), ('kupa-40', 'linnea'), ('sadel-50', 'isabelle'),
    ('pulpet-70', 'lilly'), ('sadel-90', 'victoria')]
MODELLFIL = {m for m, _ in MODELLER}
VINTERBILDER = r'images/(?:tumme|stamning-ny|delning|start)/((?:guide-(?:50|aretrunt|bastu|fhus|hus|hyra|stockholm)|meny-(?:attefallshus|fritidshus)|svart-hus-fjallet|gront-hus-sadel90|gront-hus-skog|gront-hus-solnedgang|rott-hus-klippor|myresjohus-dator|fiskarheden-dator|fiskarheden-mobil|sorsele-yasmine-mobil|gront-hus-havet|svart-hus-tradgard|hus-(?:yasmine|linnea))(?:-\d+)?\.(?:webp|jpg))'  # snö-, höst- och vårbilder byts mot samma hus en sommarkväll i images/sommar/
AR_ORD = {'var': 'våren', 'sommar': 'sommaren', 'host': 'hösten', 'vinter': 'vintern'}
EJ_SIDA = {'rita-hus', 'offert'}
EXTRA_SIDOR = ['integritetspolicy', 'vad-kostar-ett-attefallshus', 'attefallshus-stockholm', 'fritidshus-bygglov', 'bo-i-attefallshus-aret-runt', 'attefallshus-med-bastu', 'hyra-ut-attefallshus', 'aga-och-hyra-ut', 'vad-far-jag-bygga', 'attefallshus-regler', 'priser', 'kontakt', 'sa-fungerar-det', 'om-oss', 'proffs', 'attefallshus', 'fritidshus', 'grund-attefallshus']  # verktygen ligger kvar orörda i roten

def las(f):
    with open(f, encoding='utf-8') as h: return h.read()
import runpy as _rp
_nb = _rp.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_verktyg', 'nya_bilder.py')); nya_bilder, unika_bilder = _nb['nya_bilder'], _nb['unika_bilder']
GUIDER_HV = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '_guider-husverket.html'), encoding='utf-8').read().strip()
_MATT = {}
def bildmatt(m):
    """Sätter width och height på bilder som saknar dem, så att sidan inte hoppar när bilderna laddas."""
    tagg = m.group(0)
    if ' width=' in tagg: return tagg
    sm = re.search(r'\bsrc="([^"?]+)', tagg)
    if not sm or re.match(r'(https?:|data:)', sm.group(1)): return tagg
    fil = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), sm.group(1))
    if fil not in _MATT:
        try:
            from PIL import Image
            with Image.open(fil) as im: _MATT[fil] = im.size
        except Exception: _MATT[fil] = None
    if not _MATT[fil]: return tagg
    return tagg[:4] + ' width="%d" height="%d"' % _MATT[fil] + tagg[4:]
def bildform(tagg):
    """Den riktiga bildfilens mått, oavsett vad som står i taggen."""
    sm = re.search(r'\bsrc="([^"?]+)', tagg); fil = sm and os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), sm.group(1))
    if not fil: return None
    if not _MATT.get(fil): bildmatt(re.match(r'.*', f'<img src="{sm.group(1)}">'))
    return _MATT.get(fil)
def rita_ditt_hus(t):
    """Husverket kallar Bygg online för Rita ditt hus i all synlig text (länkar och filnamn är kvar)."""
    delar = re.split(r'(<script\b.*?</script>|<style\b.*?</style>|<[^>]+>)', t, flags=re.S)
    for i in range(0, len(delar), 2):
        delar[i] = delar[i].replace('Bygg huset online', 'Rita huset online').replace('Bygg ditt hus online', 'Rita ditt hus online').replace('bygg ditt hus online', 'rita ditt hus online').replace('Bygg online', 'Rita ditt hus').replace('bygg online', 'rita ditt hus').replace('BYGG ONLINE', 'RITA DITT HUS')
    return ''.join(delar)
HV_RUM = ['victoria-sovrum', 'victoria-badrum', 'isabelle-sovrum', 'isabelle-badrum', 'yasmine-sovrum']
HV_KVALL = ['yasmine', 'linnea', 'isabelle', 'lilly', 'victoria']

KLIMATSKAL = 'Levereras som prefab element eller som färdig modul, tät och klar på utsidan'
def sahands_lista(t):
    """Rättelser från Sahand 2026-12-16, samma i alla sex förslag."""
    # Yasmines och Lillys bild visar altanen
    t = re.sub(r'(alt=")(Yasmine|Lilly), baksidan(, illustration"[^>]*>\s*<figcaption>)Baksidan<', r'\1\2, altanen\3Altanen<', t)
    t = t.replace('Altanen på baksidan', 'Altanen vid glasdörrarna')
    t = t.replace('Vedkaminen värmer allrummet', 'Allrummet i Isabelle').replace('alt="Allrummet med vedkamin, illustration"', 'alt="Allrummet i Isabelle, illustration"')
    t = t.replace('Isolering, fönster, dörrar och yttertak, monterat på plats.', 'Isolering, fönster, dörrar och yttertak. ' + KLIMATSKAL + '.')
    t = t.replace('Montering och stommontage', KLIMATSKAL)
    t = t.replace('Priset sätts i offerten, efter din tomt.', 'Vi räknar fram priset i offerten, utifrån paketet du väljer och var du ska bygga.')
    t = t.replace('den svarta dörren och glasdörren bredvid', 'den svarta dörren och fönstret bredvid').replace('De stora fönstren från bryggan', 'De stora fönstren sedda från bryggan')
    # Begär offert går till offertsidan, aldrig till Kontakta oss
    return re.sub(r'(<a\b[^>]*href="[^"]*?)kontakt\.html(?:[?#][^"]*)?("[^>]*>(?:\s*<(?!/a)[^>]+>)*\s*Begär (?:en )?offert)', r'\1offert.html\2', t)

# Samma fabriks- och byggbilder i de fem andra förslagen som på Husverket (2026-12-16)
# gammal fil -> (ny fil, {bredd: filbredd}, mått, alt)
NYA_BYGG = {
    'fabrik/vaggar-legohus': ('fabrik/vaggen-pa-bordet', (800, 1600), (1600, 1067), 'En snickare lägger röd panel på ett väggelement i hallen'),
    'foto/prefab-guide': ('fabrik/vaggen-pa-bordet', (800, 1600), (1600, 1067), 'En snickare lägger röd panel på ett väggelement i hallen'),
    'fabrik/fonster-legohus': ('fabrik/inplastad-vagg', (800, 1600), (1600, 1067), 'En snickare spänner fast en inplastad vägg inför leverans'),
    'fabrik/laget-legohus': ('fabrik/laget-i-hallen', (800, 1200), (1200, 800), 'Två snickare på väg genom hallen i kvällsljus'),
    'fabrik/stommar-legohus': ('fabrik/stommar-i-stall', (800, 1600), (1600, 1067), 'Färdiga väggstommar i ett ställ i hallen'),
    'fabrik/yttervaggar-legohus': ('fabrik/roda-vaggar', (800, 1600), (1600, 1067), 'Färdiga röda ytterväggar med fönster i hallen'),
    'fabrik/hero-fabrik': ('fabrik/fabriken-kvall', (900, 2000), (2000, 857), 'Den röda fabriken där husen byggs, i kvällsljus'),
    'foto/dronare-montage': ('foto/forsta-vaggen', (800, 1600), (1600, 1067), 'Två montörer reser de första väggarna på en gjuten platta, sett från ovan'),
    'foto/dronare-bygget': ('foto/forsta-vaggen', (800, 1600), (1600, 1067), 'Två montörer reser de första väggarna på en gjuten platta, sett från ovan'),
    'foto/platta-guide': ('foto/forsta-vaggen', (800, 1600), (1600, 1067), 'Två montörer reser de första väggarna på en gjuten platta, sett från ovan'),
    'foto/lyft-modul': ('foto/modullyft', (800, 1600), (1600, 1067), 'En inplastad husmodul lyfts på plats vid en sjö'),
    'foto/lyft-stommar': ('foto/stomme-lyfts', (800, 1600), (1600, 1067), 'En väggstomme i trä lyfts med kran mot kvällshimlen'),
    'foto/stommar-stapel': ('foto/stommar-vid-fabriken', (800, 1600), (1600, 1067), 'Väggstommar staplade och spända utanför fabriken'),
    'foto/steg-for-steg': ('foto/byggdagen', (1000, 2000), (2000, 857), 'Byggdag på ängen: sista gaveln till ett rött Legohus lyfts på plats med kran'),
}
_NB = r'images/(' + '|'.join(NYA_BYGG) + r')(?:-(\d+))?\.webp'
def nya_byggbilder(t):
    def img(m):
        b = m.group(0); s = re.search(r'\ssrc="' + _NB + '"', b)
        if not s: return b
        ny, (liten, stor), (w, h), alt = NYA_BYGG[s.group(1)]
        vald = liten if s.group(2) and int(s.group(2)) <= 900 else stor
        b = b.replace(s.group(0), f' src="images/{ny}-{vald}.webp"')
        b = re.sub(r'srcset="[^"]*"', f'srcset="images/{ny}-{liten}.webp {liten}w, images/{ny}-{stor}.webp {stor}w"', b)
        b = re.sub(r'\bwidth="\d+"', f'width="{w}"', re.sub(r'\bheight="\d+"', f'height="{h}"', b))
        return re.sub(r'\balt="[^"]+"', f'alt="{alt}, illustration"', b)
    t = re.sub(r'<img\b[^>]*>', img, t)
    t = t.replace('images/fabrik/hero-fabrik-mobil-1000.webp', 'images/fabrik/fabriken-kvall-mobil-880.webp')
    t = re.sub(_NB, lambda m: f'images/{NYA_BYGG[m.group(1)][0]}-{NYA_BYGG[m.group(1)][1][0]}.webp', t)  # menyernas data-bild
    for a, n in (('Väggar byggs på borden', 'Väggarna byggs på bord'), ('Laget vid byggborden', 'Laget i hallen'), ('Fönstren monteras och plastas in', 'Inplastat inför leverans'),
                 ('Ett element lyfts på plats', 'En modul lyfts på plats'), ('Ett färdigt element lyfts på plats', 'En färdig modul lyfts på plats'), ('Montering sett från ovan', 'De första väggarna reses')):
        t = t.replace(f'<figcaption>{a}<', f'<figcaption>{n}<').replace(f'</b> {a}<', f'</b> {n}<')
    t = t.replace('<p class="u-etikett">Riktiga bilder</p>', '<p class="u-etikett">Foton och illustrationer</p>')
    t = t.replace('Bilder från fabriken, där väggar, golv och tak byggs under tak. Bearbetade bilder med vår logga.', 'Foton och illustrationer: väggar, golv och tak byggs inomhus och lyfts på plats hos dig.')
    return t.replace('Bilder från fabriken, bearbetade med vår logga.', 'Foton och illustrationer från fabriken och bygget.')

def sok_lankar(t, sajt):
    """Sökrutornas träffar stannar i samma förslag; Bygg online går rakt in i ritverktyget."""
    def byt(m):
        n = m.group(3)
        if n == 'rita-hus': n = 'bygg-online'
        if not os.path.exists(os.path.join(P, sajt, n + '.html')): return m.group(0)
        return f'{m.group(1)}{m.group(2)}prototyp-ny/{sajt}/{n}.html{m.group(2)}'
    return re.sub(r"""([,\[]\s*)(["'])(?:prototyp-ny/)?([a-z0-9-]+)\.html\2""", byt, t)

UTAN_MARKE = re.compile(r'\s*<(span)\b[^>]*>\s*Illustration\s*</\1>')  # inga Illustration-märken på bilderna (2026-12-16); alt-texten säger det fortfarande
HEL_BILD = '<link rel="stylesheet" href="prototyp-ny/hel-bild.css?v=5">'  # rutorna följer bildens form
def skriv(f, t):
    os.makedirs(os.path.dirname(f), exist_ok=True)
    # nya fabriksfoton med Legohus-loggan (originalen i _verktyg/gemini-nya/fabrik)
    t = unika_bilder(nya_bilder(t))
    # fabriken i kvällsljus (Gemini-redigering av riktiga fotot, riktiga loggan inlagd lokalt)
    t = t.replace('<img width="900" height="570" src="images/fabrik/fasad-bred-900.webp" alt="Legohus fabrik i sommarsol"', '<img width="900" height="600" src="images/fabrik/fasad-kvall-900.webp" srcset="images/fabrik/fasad-kvall-900.webp 900w, images/fabrik/fasad-kvall-1248.webp 1248w" sizes="(max-width:760px) 100vw, 50vw" alt="Legohus fabrik en sommarkväll"')
    t = t.replace('src="images/fabrik/fasad-bred-900.webp" alt="Legohus fabrik i sommarsol"', 'src="images/fabrik/fasad-kvall-900.webp" alt="Legohus fabrik en sommarkväll"')
    t = t.replace('sadeltaket med takkupa', 'taket med kupa').replace('taket med takkupa', 'taket med kupa')  # taket heter Tak med kupa
    mt = re.search(r'prototyp-ny[\\/]([a-z]+)[\\/]', f)
    if mt and mt.group(1) in SAJTER:  # allt i prototypen stannar i prototypen
        sj = mt.group(1)
        t = t.replace('href="offert.html', f'href="prototyp-ny/{sj}/offert.html')
        t = t.replace('href="prototyp/bygg-online.html', f'href="prototyp-ny/{sj}/bygg-online.html')
        t = t.replace('href="rita-hus.html"', f'href="prototyp-ny/{sj}/bygg-online.html"')
        t = t.replace('href="./"', f'href="prototyp-ny/som-{sj}.html"')
        t = sok_lankar(t, sj)
        for x in EXTRA_SIDOR:
            t = re.sub(r'href="(?:\.\./|\.\./\./)?' + x + r'\.html', f'href="prototyp-ny/{sj}/{x}.html', t)
    t = re.sub(r'<use href="prototyp-ny/som-[a-z]+\.html#', '<use href="#', t)  # ikoner pekar på symbolerna i samma sida
    t = t.replace('if(!lugn)tid=setInterval(function(){visaBild', 'if(!lugn&&bilder.length)tid=setInterval(function(){visaBild')  # bildspelet finns bara på startsidan
    if re.search(r'prototyp-ny[\\/]husverket[\\/]hus\.html$', f) and GUIDER_HV not in t:  # guiderna flyttade hit från startsidan
        t = t.replace('</main>', GUIDER_HV + '\n</main>', 1)
    if re.search(r'prototyp-ny[\\/](?:husverket[\\/]|som-husverket\.html)', f): t = rita_ditt_hus(t)
    if re.search(r'prototyp-ny[\\/](?:husverket[\\/]|som-husverket\.html)', f):
        t = t.replace('attefallshus-regler.html#skillnaden', 'attefallshus-regler.html').replace('vad-far-jag-bygga.html#kolla-marken', 'vad-far-jag-bygga.html#marken')
        # (äldre texter i mallarna) Husverket visar inga vinter- eller årstidsbilder på Isabelle: detaljbilden är samma hus en sommarkväll
        t = t.replace('images/detalj/isabelle-vinter-', 'images/detalj/isabelle-sommar-').replace('Isabelle: varmt inne en vinterkväll, illustration', 'Isabelle: en ljum sommarkväll, illustration').replace('<figcaption>Varmt inne en vinterkväll</figcaption>', '<figcaption>En ljum sommarkväll</figcaption>')
        t = t.replace('i vinterskog, illustration', 'i skogen, illustration').replace('i en snöig skog, illustration', 'i skogen, illustration')
        # Victorias kök: Husverket visar köket från ritverktyget i kvällsljus
        pass  # nya rumsbilder från ritningarna (2026-12-15) ersätter: t = t.replace('images/inne/victoria-kok-1600.webp 1600w', 'i
        pass  # nya rumsbilder från ritningarna (2026-12-15) ersätter: t = re.sub(r'(<img)(?: width="\d+" height="\d+")?( [^>]*kok-
        # Isabelles allrum: Husverket visar det i sommarkväll, utan takbjälkar och utan eld i kaminen
        pass  # nya rumsbilder från ritningarna (2026-12-15) ersätter: t = t.replace('images/inne/isabelle-kok-1600.webp 1600w', 'i
        pass  # nya rumsbilder från ritningarna (2026-12-15) ersätter: t = re.sub(r'(<img)(?: width="\d+" height="\d+")?( [^>]*isab
        t = t.replace('alt="Vedkaminen värmer allrummet, illustration"', 'alt="Allrummet med vedkamin, illustration"')
        # Yasmines baksida: Husverket har bilden i gyllene sommarkväll
        t = t.replace('images/inne/yasmine-baksida-1600.webp 1600w', 'images/inne/yasmine-baksida-varm-1248.webp 1248w').replace('images/inne/yasmine-baksida-1600.webp', 'images/inne/yasmine-baksida-varm-1248.webp').replace('images/inne/yasmine-baksida-900.webp', 'images/inne/yasmine-baksida-varm-900.webp')
        t = re.sub(r'(<img)(?: width="\d+" height="\d+")?( [^>]*yasmine-baksida-varm)', r'\1\2', t)
        # Victorias sovrum och badrum: Husverket visar dem med slätt tak i sommarkväll
        for _hr in HV_RUM:
            pass  # nya rumsbilder från ritningarna (2026-12-15) ersätter: t = t.replace(f'images/inne/{_hr}-1600.webp 1600w', f'images
        pass  # nya rumsbilder från ritningarna (2026-12-15) ersätter: t = re.sub(r'(<img)(?: width="\d+" height="\d+")?( [^>]*-(?:
        # Victorias egen sida: huvudbilden är samma hus som startsidans hero, i kvällssol
        if re.search(r'husverket[\\/]sadel-90\.html$', f):
            t = t.replace('images/hus-ny/victoria-2400.webp 2400w', 'images/start/victoria-kvall-1509.webp 1509w').replace('images/hus-ny/victoria-2400.webp', 'images/start/victoria-kvall-1509.webp').replace('images/hus-ny/victoria-900.webp', 'images/start/victoria-kvall-900.webp').replace('images/hus-ny/victoria-600.webp', 'images/start/victoria-kvall-600.webp')
            t = t.replace('<img width="2400" height="1200" src="images/start/victoria-kvall-1509.webp"', '<img width="1509" height="1006" src="images/start/victoria-kvall-1509.webp"')
        # Victorias baksida: Husverket har bilden i gyllene kvällsljus, utan ljusslinga
        t = t.replace('images/inne/victoria-baksida-1600.webp 1600w', 'images/inne/victoria-baksida-varm-1248.webp 1248w').replace('images/inne/victoria-baksida-1600.webp', 'images/inne/victoria-baksida-varm-1248.webp').replace('images/inne/victoria-baksida-900.webp', 'images/inne/victoria-baksida-varm-900.webp')
        t = re.sub(r'(<img)(?: width="\d+" height="\d+")?( [^>]*victoria-baksida-varm)', r'\1\2', t)
        # Husens huvudbilder: Husverket visar dem i samma gyllene kvällsljus som heron (husen i HV_KVALL)
        for _h in HV_KVALL:
            t = t.replace(f'images/hus-ny/{_h}-2400.webp 2400w', f'images/hus-ny/{_h}-kvall-1408.webp 1408w').replace(f'images/hus-ny/{_h}-2400.webp', f'images/hus-ny/{_h}-kvall-1408.webp').replace(f'images/hus-ny/{_h}-900.webp', f'images/hus-ny/{_h}-kvall-900.webp').replace(f'images/hus-ny/{_h}-600.webp', f'images/hus-ny/{_h}-kvall-600.webp').replace(f'images/hus-ny/{_h}.webp?v=2', f'images/hus-ny/{_h}-kvall-1408.webp')
            t = t.replace(f'<img width="2400" height="1200" src="images/hus-ny/{_h}-kvall-1408.webp"', f'<img width="1408" height="704" src="images/hus-ny/{_h}-kvall-1408.webp"')
        # Linnéas baksida: Husverket har bilden i varmt kvällsljus, utan ljusslinga
        t = t.replace('images/inne/linnea-baksida-1600.webp 1600w', 'images/inne/linnea-baksida-varm-1248.webp 1248w').replace('images/inne/linnea-baksida-1600.webp', 'images/inne/linnea-baksida-varm-1248.webp').replace('images/inne/linnea-baksida-900.webp', 'images/inne/linnea-baksida-varm-900.webp')
        t = re.sub(r'(<img)(?: width="\d+" height="\d+")?( [^>]*linnea-baksida-varm)', r'\1\2', t)
        t = re.sub(r'<img\b[^>]*>', bildmatt, t)
    if os.path.basename(f) == 'pulpet-70.html':  # Lilly har pulpettak: ingen nock, så höjden heter högsta höjd
        t = t.replace('Nockhöjd', 'Högsta höjd').replace('nockhöjd', 'högsta höjd')
    # Rumsbilderna byttes 2026-12-15 med samma filnamn: versionen tvingar webbläsaren att hämta de nya
    t = re.sub(VINTERBILDER, r'images/sommar/\1', t).replace('i en snöig skog, illustration', 'i skogen, illustration').replace('i vinterskog, illustration', 'i skogen, illustration')
    t = re.sub(r'(images/inne/(?:yasmine|linnea|isabelle|lilly|victoria)-(?:kok|sovrum|badrum|bastu|baksida)-(?:900|1600)\.webp)(?:\?v=\d+)?', r'\1?v=6', t)
    # Utebilderna i galleriet görs om i gyllene sommarljus med samma filnamn: samma knep
    t = re.sub(r'(images/(?:villa|detalj)/(?:yasmine|linnea|isabelle|lilly|victoria)-[a-z]+-(?:800|1248)\.webp)(?:\?v=\d+)?', r'\1?v=3', t)
    t = gyllene(t)
    t = re.sub(r'(images/inne/(?:linnea|victoria)-baksida-varm-\d+\.webp)(?:\?v=\d+)?', r'\1?v=3', t)
    t = sahands_lista(t)
    t = re.sub(r'(images/inne/moduler-slap-\d+\.webp)(?:\?v=\d+)?', r'\1?v=2', t)
    if 'husverket' in f.replace(os.sep, '/'):  # Husverkets egna fabriks- och byggbilder (2026-12-16)
        # galleriet med rubriken Riktiga bilder får behålla ett riktigt foto
        t = t.replace('src="images/fabrik/vaggar-legohus-1600.webp" alt="Väggarna byggs på bord"', 'src="images/fabrik/vaggar-med-fonster-1200.webp" alt="Färdiga ytterväggar i hallen"')
        t = re.sub(r'(images/fabrik/vaggar-legohus-[^>]*? alt=")([^"]*)"', r'\1En snickare lägger röd panel på ett väggelement i hallen, illustration"', t)
        t = t.replace('<b>02</b> Väggarna byggs på bord', '<b>02</b> Färdiga ytterväggar')
        t = t.replace('images/fabrik/vaggar-legohus-', 'images/fabrik/vaggen-pa-bordet-')
        t = t.replace('src="images/fabrik/laget-legohus-1200.webp" alt="Laget vid byggborden"', 'src="images/fabrik/stommar-legohus-1600.webp" alt="Färdiga väggstommar i trä"').replace('<b>04</b> Laget vid byggborden', '<b>04</b> Färdiga väggstommar')
        if os.path.basename(f) == 'fabriken.html':
            t = t.replace('src="images/fabrik/laget-legohus-1200.webp" alt="Väggarna byggs på bord i fabriken"', 'src="images/fabrik/stommar-legohus-1600.webp" alt="Färdiga väggstommar i trä"')
            t = t.replace('src="images/foto/montor-legohus-1000.webp" alt="Montör kontrollerar en vägg"', 'src="images/fabrik/laget-legohus-1200.webp" alt=""')
            t = t.replace('Bilder från fabriken, där väggar, golv och tak byggs under tak. Bearbetade bilder med vår logga.', 'Foton och illustrationer: väggar, golv och tak byggs inomhus och lyfts på plats hos dig.')
        t = re.sub(r'(images/fabrik/laget-legohus-[^>]*? alt=")([^"]*)"', r'\1Två snickare bär en balk genom hallen i kvällsljus, illustration"', t).replace('images/fabrik/laget-legohus-', 'images/fabrik/laget-i-hallen-')
        if os.path.basename(f) == 'fabriken.html':
            t = re.sub(r'<figure><img[^>]*stommar-legohus-1600\.webp[^>]*><figcaption>[^<]*</figcaption></figure>', '<figure><img width="900" height="600" src="images/inne/moduler-slap-900.webp?v=2" alt="Inplastade moduler på lastbilar, illustration" loading="lazy"><figcaption>Moduler på väg till tomten</figcaption></figure>', t)
        if os.path.basename(f) == 'proffs.html':
            t = t.replace('<p class="u-etikett">Riktiga bilder</p>', '<p class="u-etikett">Foton och illustrationer</p>')
            t = re.sub(r'<figure><img[^>]*vaggar-med-fonster[^>]*><figcaption><b>02</b>[^<]*</figcaption></figure>', '<figure><img width="1600" height="1067" src="images/fabrik/vaggen-pa-bordet-1600.webp" alt="En snickare lägger röd panel på ett väggelement i hallen, illustration" loading="lazy"><figcaption><b>02</b> Väggarna byggs på bord</figcaption></figure>', t)
            t = re.sub(r'<figure><img[^>]*stommar-legohus[^>]*><figcaption><b>04</b>[^<]*</figcaption></figure>', '<figure><img width="1200" height="800" src="images/fabrik/laget-i-hallen-1200.webp" alt="Två snickare bär en balk genom hallen i kvällsljus, illustration" loading="lazy"><figcaption><b>04</b> Laget i hallen</figcaption></figure>', t)
        for gammal, ny, alt in (
            (r'foto/(?:dronare-montage|dronare-bygget|platta-guide)', 'foto/forsta-vaggen', 'Två montörer reser de första väggarna på en gjuten platta, sett från ovan'),
            (r'foto/lyft-stommar', 'foto/stomme-lyfts', 'En väggstomme i trä lyfts med kran mot kvällshimlen'),
            (r'foto/stommar-stapel', 'foto/stommar-vid-fabriken', 'Väggstommar staplade och spända utanför fabriken'),
            (r'fabrik/stommar-legohus', 'fabrik/stommar-i-stall', 'Färdiga väggstommar i ett ställ i hallen'),
            (r'fabrik/(?:yttervaggar-legohus|vaggar-med-fonster)', 'fabrik/roda-vaggar', 'Färdiga röda ytterväggar med fönster i hallen'),
            (r'fabrik/fonster-legohus', 'fabrik/inplastad-vagg', 'En snickare spänner fast en inplastad vägg inför leverans'),
        ):
            def byt(m, ny=ny, alt=alt):
                b = re.sub(r'\ssrc="[^"]*"', f' src="images/{ny}-1600.webp"', m.group(0), count=1)
                b = re.sub(r'srcset="[^"]*"', f'srcset="images/{ny}-800.webp 800w, images/{ny}-1600.webp 1600w"', b)
                b = re.sub(r'\bwidth="\d+"', 'width="1600"', re.sub(r'\bheight="\d+"', 'height="1067"', b))
                return re.sub(r'alt="[^"]*"', f'alt="{alt}, illustration"', b)
            t = re.sub(r'<img[^>]*\ssrc="images/' + gammal + r'[-.][^>]*>', byt, t)
        t = re.sub(r'images/fabrik/hero-fabrik-2000\.webp" alt="[^"]*"', 'images/fabrik/fabriken-kvall-2000.webp" alt="Den röda fabriken där husen byggs, i kvällsljus, illustration"', t)
        t = re.sub(r'width="1058" height="992" src="images/foto/lyft-modul\.webp" alt="[^"]*"', 'width="1600" height="1067" src="images/foto/modullyft-1600.webp" alt="En inplastad husmodul lyfts på plats vid en sjö, illustration"', t)
        t = re.sub(r'images/foto/steg-for-steg\.webp" alt="[^"]*"', 'images/foto/byggdagen-2000.webp" alt="Byggdag på ängen: sista gaveln till ett rött Legohus lyfts på plats med kran, illustration"', t)
    else: t = nya_byggbilder(t)
    # lastbilarna i liggande format i toppbilden och i fabrikens galleri
    t = re.sub(r'(<div class="hvr-hjalte"><img[^>]*?)images/inne/moduler-slap-1800\.webp(?:\?v=\d+)?', r'\1images/inne/moduler-slap-bred-1790.webp', t)
    t = re.sub(r'(<figure><img width="900" height="600" src=")images/inne/moduler-slap-900\.webp(?:\?v=\d+)?', r'\1images/inne/moduler-slap-bred-900.webp', t)
    t = re.sub(r'<img\b[^>]*>', bildmatt, t)
    t = t.replace('width="1790" height="2240" src="images/inne/moduler-slap-bred', 'width="1790" height="1193" src="images/inne/moduler-slap-bred')
    t = re.sub(r'(<(?:div|section|figure) class="[^"]*(?:hvr-hjalte|sn-hjalte|snr-hjalte|ms-hjalte|fb-bild|u-topp__bild)\b[^"]*")(><img[^>]*>)', lambda m: (lambda w: m.group(1) + (f' style="--r:{w[0] / w[1]:.3f}"' if w else '') + m.group(2))(bildform(m.group(2))), t)
    t = UTAN_MARKE.sub('', t)
    if HEL_BILD not in t: t = t.replace('</head>', HEL_BILD + '</head>', 1)
    with open(f, 'w', encoding='utf-8') as h: h.write(t)
def gyllene(t):
    """Alla förslag visar husen i samma gyllene sommarkväll (2026-12-15)."""
    H = '(yasmine|linnea|isabelle|lilly|victoria)'
    t = re.sub(r'images/hus-ny/' + H + r'-2400\.webp 2400w', r'images/hus-ny/\1-kvall-1408.webp 1408w', t)
    t = re.sub(r'images/hus-ny/' + H + r'-2400\.webp', r'images/hus-ny/\1-kvall-1408.webp', t)
    t = re.sub(r'images/hus-ny/' + H + r'(-\d+)?\.webp', r'images/hus-ny/\1-kvall\2.webp', t)
    t = re.sub(r'images/arstid/' + H + r'-sommar-1600\.webp 1600w', r'images/sommar/\1-gyllene-1600.webp 1252w', t)
    t = re.sub(r'images/arstid/' + H + r'-sommar-(800|1600)\.webp', r'images/sommar/\1-gyllene-\2.webp', t)
    for h in ('yasmine', 'linnea', 'victoria'):
        t = re.sub(rf'images/inne/{h}-baksida-1600\.webp(?:\?v=\d+)? 1600w', f'images/inne/{h}-baksida-varm-1248.webp 1248w', t)
        t = re.sub(rf'images/inne/{h}-baksida-1600\.webp(?:\?v=\d+)?', f'images/inne/{h}-baksida-varm-1248.webp', t)
        t = re.sub(rf'images/inne/{h}-baksida-900\.webp(?:\?v=\d+)?', f'images/inne/{h}-baksida-varm-900.webp', t)
    t = re.sub(r'images/stamning-ny/gratt-hus-skargard', 'images/sommar/gratt-hus-skargard', t)
    t = re.sub(r'images/start/(sorselestugan-(?:dator|mobil)|sn-bred|sn-smal)-', r'images/sommar/\1-', t)
    return t
def esc(s): return html.escape(s, quote=True)

# ---------- text från riktiga sidor ----------
def main_html(namn):
    t = las(os.path.join(ROT, namn + '.html'))
    m = re.search(r'<main\b[^>]*>(.*?)</main>', t, re.S)
    return m.group(1) if m else ''

def main_text(namn):
    t = main_html(namn)
    t = re.sub(r'<(script|style|svg|noscript)\b[^>]*>.*?</\1>', '', t, flags=re.S)
    t = re.sub(r'<(h[1-4])\b[^>]*>', '\n## ', t)
    t = re.sub(r'<(p|li|tr|div|br|section|summary|dt|dd|span class="[^"]*fakta[^"]*")\b[^>]*>', '\n', t)
    t = re.sub(r'<[^>]+>', ' ', t)
    t = html.unescape(t)
    t = re.sub(r'[ \t ]+', ' ', t)
    return [l.strip() for l in t.split('\n') if l.strip()]

def modell(fil):
    L = main_text(fil)
    d = {'fil': fil}
    i = next(k for k, l in enumerate(L) if l.startswith('## '))
    d['typ'] = L[i - 1]
    d['namn'] = L[i][3:].strip()
    d['text'] = L[i + 1].replace(' .', '.')
    for nyckel in ('Byggyta', 'Mått', 'Rum', 'Nockhöjd'):
        k = next((k for k, l in enumerate(L) if l == nyckel or l.startswith(nyckel + ' ')), None)
        d[nyckel] = '' if k is None else (L[k][len(nyckel) + 1:] if L[k] != nyckel else L[k + 1])
    # paket: första genomgången (fram till "Paketen för")
    slut = next(k for k, l in enumerate(L) if l.startswith('Paketen för'))
    paket, k = [], 0
    while k < slut:
        if re.match(r'Steg \d av 4', L[k]):
            namn = re.sub(r' Nyckelfärdig \+ entreprenad$', '', L[k + 1])
            j = k + 2; pris = ''
            if L[j] == 'från': pris = 'från ' + L[j + 1]; j += 2
            else: pris = L[j]; j += 1
            if L[j].startswith('Spara'): j += 1
            if L[j] == 'Detta ingår': j += 1
            ingar = []
            while j < slut and not re.match(r'Steg \d av 4|Tillval|Slutpriset|Paketen', L[j]):
                ingar.append(L[j]); j += 1
            paket.append((namn, pris, ingar)); k = j
        else: k += 1
    d['paket'] = paket
    def efter(rub, stopp):
        try: s = L.index(rub)
        except ValueError: return []
        ut = []
        for l in L[s + 1:]:
            if re.match(stopp, l): break
            ut.append(l)
        return ut
    d['rum'] = [re.match(r'(.+?) ([\d,]+ m²)$', l).groups() for l in efter('## Rum', r'Ytorna|##') if re.match(r'.+ [\d,]+ m²$', l)]
    mat = next((k for k, l in enumerate(L) if l.startswith('## ') and 'bandplåt' in l), None)
    d['material'] = []
    if mat is not None:
        for l in L[mat + 2:mat + 7]:
            m = re.match(r'(Fasad|Tak|Fönster|Nockhöjd) (.+)', l)
            if m: d['material'].append((m.group(1), m.group(2).replace('Sadeltak med takkupa', 'Tak med kupa')))
    fq = next(k for k, l in enumerate(L) if l.startswith('## Vanliga frågor'))
    fr, k = [], fq + 1
    while k < len(L) and not L[k].startswith('##') and L[k] != 'Första steget':
        if L[k].endswith('?') and k + 1 < len(L):
            fr.append((L[k], L[k + 1].replace(' .', '.'))); k += 2
        else: k += 1
    d['fragor'] = fr
    d['planer'] = re.findall(r'<img[^>]+src="(images/plan/[^"]+)"[^>]*alt="([^"]*)"', main_html(fil))[:2]
    return d

# ---------- rensning av artikelsidor ----------
TILLATET = {'h1', 'h2', 'h3', 'h4', 'p', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
            'a', 'strong', 'em', 'b', 'i', 'br', 'img', 'figure', 'figcaption', 'details', 'summary', 'blockquote', 'section'}
BORT = {'script', 'style', 'svg', 'form', 'button', 'input', 'select', 'label', 'textarea', 'canvas',
        'video', 'iframe', 'noscript', 'template', 'dialog', 'nav', 'aside'}
TOMMA = {'img', 'br', 'input', 'source', 'meta', 'link', 'hr', 'wbr', 'col'}
ATTR = {'a': ('href',), 'img': ('src', 'srcset', 'sizes', 'alt', 'width', 'height')}

class Rensa(HTMLParser):
    def __init__(s, lank):
        super().__init__(convert_charrefs=False); s.ut = []; s.skip = 0; s.stack = []; s.lank = lank
    def handle_starttag(s, tag, attrs):
        a = dict(attrs)
        if s.skip:
            if tag not in TOMMA: s.skip += 1
            return
        kl = a.get('class') or ''
        if tag in BORT or 'contact-section' in kl or 'visually-hidden' in kl or a.get('aria-hidden') == 'true' or a.get('hidden') is not None:
            if tag not in TOMMA: s.skip = 1
            return
        if tag in TILLATET:
            if tag == 'img':
                if not a.get('src'): return
                a['loading'] = 'lazy'
                if a.get('srcset'): a['sizes'] = '(max-width:820px) 100vw, 780px'  # bilderna står i en spalt på 780 px
            ut = ''.join(f' {k}="{esc(s.lank(v) if k in ("href", "src", "srcset") else v)}"'
                         for k, v in a.items() if k in ATTR.get(tag, ()) + (('loading',) if tag == 'img' else ()) and v is not None)
            s.ut.append(f'<{tag}{ut}>')
            if tag not in TOMMA: s.stack.append(tag)
        elif tag not in TOMMA:
            s.stack.append(None); s.ut.append(' ')
    def handle_startendtag(s, tag, attrs):
        if s.skip: return
        if tag in TOMMA: s.handle_starttag(tag, attrs)
    def handle_endtag(s, tag):
        if tag in TOMMA: return
        if s.skip: s.skip -= 1; return
        if s.stack:
            t = s.stack.pop()
            if t: s.ut.append(f'</{t}>')
            else: s.ut.append(' ')
    def handle_data(s, d):
        if not s.skip: s.ut.append(d)
    def handle_entityref(s, n):
        if not s.skip: s.ut.append(f'&{n};')
    def handle_charref(s, n):
        if not s.skip: s.ut.append(f'&#{n};')

def stada(h):
    for _ in range(4):
        h = re.sub(r'<(p|li|h[1-4]|strong|em|b|i|a|figure|figcaption|section|ul|ol|td|th|tr|table|summary|blockquote)>\s*</\1>', '', h)
        h = re.sub(r'<a href="[^"]*">\s*</a>', '', h)
    h = re.sub(r'\n\s*\n+', '\n', h)
    h = re.sub(r'</a>\s*<a ', '</a> · <a ', h)                      # länkar bredvid varandra
    h = re.sub(r'</(strong|b)>(<em>|<i>)', r'</\1> \2', h)             # pris och "Spara …"
    h = re.sub(r'<p>\s*0?\d\s*</p>', '', h)                         # lösa stegnummer
    h = re.sub(r'>\s*0\d\s*(?=<h[34]>)', '>', h)
    h = re.sub(r'(<ol>\s*<li>|</li>\s*<li>)\s*\d+\s+', r'\1', h)      # siffra före texten i numrerad lista
    h = re.sub(r'<p>([^<]{2,32})</p>(\s*<h[23]>)', r'<p class="u-etikett">\1</p>\2', h)  # småetikett över rubrik
    return h.strip()

def siffror_html(sek):
    par = re.findall(r'<p class="siffra__tal[^"]*">(.*?)</p>\s*<p class="siffra__text">(.*?)</p>', sek, re.S)
    if not par: return ''
    ren = lambda x: re.sub(r'\s+', ' ', re.sub(r'<(?!/?small)[^>]+>', '', x)).strip()
    return '<div class="u-siffror">' + ''.join(f'<div><p class="u-siffror__tal">{ren(a)}</p><p>{ren(b)}</p></div>' for a, b in par) + '</div>'

def artikel(namn, lank):
    m = main_html(namn)
    # toppsektionen: rubrik, ingress, bild
    sek = re.split(r'(?=<section\b)', m)
    topp = next((x for x in sek if '<h1' in x), '')
    h1 = re.search(r'<h1\b[^>]*>(.*?)</h1>', topp, re.S)
    h1 = re.sub(r'<[^>]+>', '', h1.group(1)).strip() if h1 else namn
    ing = re.findall(r'<p\b[^>]*>(.*?)</p>', topp, re.S)
    ing = [re.sub(r'<[^>]+>', '', x).strip() for x in ing]
    ing = next((x for x in ing if len(x) > 40), '')
    bild = re.search(r'<img\b[^>]*src="([^"]+)"[^>]*>', topp)
    alt = re.search(r'alt="([^"]*)"', bild.group(0)).group(1) if bild and 'alt="' in bild.group(0) else ''
    sparat, delar = {}, []
    for x in sek:
        if x is topp or '<input' in x or '<form' in x or 'contact-section' in x: continue
        if 'siffror__grid' in x:
            k = f'SIFFROR{len(sparat)}X'; sparat[k] = siffror_html(x); delar.append(f'<p>{k}</p>'); continue
        delar.append(x)
    r = Rensa(lank); r.feed(''.join(delar)); kropp = stada(''.join(r.ut))
    kropp = re.sub(r'</?section>', '', kropp)
    for k, v in sparat.items(): kropp = kropp.replace(f'<p>{k}</p>', v)
    return html.unescape(h1), html.unescape(ing), (lank(bild.group(1)) if bild else None), alt, kropp

# ---------- sajtens skal ----------
def skal(sajt):
    t = las(os.path.join(P, f'som-{sajt}.html'))
    fore, efter = re.split(r'<main\b[^>]*>', t, 1)[0], t.split('</main>', 1)[1]
    # en startsidesbild som ligger före <main> hör bara hemma på startsidan
    fore = re.sub(r'<section class="topp"[^>]*>.*?</section>\s*', '', fore, 1, re.S)
    if sajt == 'alvsbyhus':  # genomskinligt sidhuvud passar bara över startbilden: håll det vitt
        efter = efter.replace("window.scrollY>40||", "true||")
        # startsidans husfilter och offertformulär finns inte på undersidorna
        if "  // husfilter\n" in efter:
            efter = efter.replace("  // husfilter\n", "  if(document.getElementById('husrad')){\n", 1).replace("  // karusellprickar", "  }\n  // karusellprickar", 1)
        efter = efter.replace("document.getElementById('offertform').addEventListener", "document.getElementById('offertform')&&document.getElementById('offertform').addEventListener", 1)
    if sajt == 'myresjohus':  # husraden med karusell finns bara på startsidan
        efter = efter.replace("  /* ---- karusell ---- */\n", "  if(d.getElementById('bana').isConnected){\n  /* ---- karusell ---- */\n", 1).replace("window.addEventListener('resize',bygg);bygg();\n", "window.addEventListener('resize',bygg);bygg();\n  }\n", 1)
    if sajt == 'sommarnojen':  # startsidans bildkarusell finns inte på undersidorna
        efter = efter.replace("  /* hero-karusell */\n", "  if(document.getElementById('hero').isConnected){\n  /* hero-karusell */\n", 1).replace("  /* husfilter */\n", "  }\n  /* husfilter */\n", 1)
    # Startsidans skript letar efter delar som bara finns på startsidan (bildkarusell, filter, film ...).
    # På undersidorna får skripten ett document som svarar med ett tomt element i stället för null,
    # så att resten av skriptet (meny, sök, frågor) fortsätter att fungera.
    def skydda(mt):
        kod = mt.group(2)
        if kod.lstrip().startswith('(function(){') and kod.rstrip().endswith('})();'):
            kod = kod.replace('(function(){', '(function(document){', 1)
            kod = kod[:kod.rstrip().rfind('})();')] + '})(window.__dok);\n'
        return mt.group(1) + kod + '</script>'
    efter = re.sub(r'(<script(?![^>]*\bsrc)[^>]*>)(.*?)</script>', skydda, efter, flags=re.S)
    efter = DOK_SKYDD + efter
    m = re.search(r'<section class="ars" data-ars style="([^"]*)"', t)
    # Husverket har inte längre årstidsdelen på startsidan (borttagen 2026-12-12): samma stil som den hade
    stil = m.group(1) if m else STIL_UTAN_ARS[sajt]
    if sajt in VERSAL: stil += ';--a-tt:uppercase'
    return fore, efter, stil

DOK_SKYDD = ('<script>window.__dok=new Proxy(document,{get:function(t,k){'
             'function tom(){var e=document.createElement("div");e.play=e.pause=function(){};e.querySelector=e.closest=function(){return tom()};return e}'
             'if(k==="getElementById")return function(i){return t.getElementById(i)||tom()};'
             'if(k==="querySelector")return function(s){return t.querySelector(s)||tom()};'
             'var v=Reflect.get(t,k,t);return typeof v==="function"?v.bind(t):v},'
             'set:function(t,k,v){t[k]=v;return true}});</script>\n')

STIL_UTAN_ARS = {'husverket': '--a-acc:var(--navy);--a-ink:var(--brun);--a-bg:var(--varm);--a-mjuk:var(--sand);--a-r:4px;--a-rub:var(--rubrik);--a-rubv:500;font-family:var(--text)', 'alvsbyhus': '--a-acc:var(--bla);--a-ink:var(--marin);--a-bg:var(--ljus);--a-mjuk:#fff;--a-r:16px;--a-rub:var(--rub);--a-rubv:500;font-family:var(--f)', 'fiskarheden': '--a-acc:var(--plommon);--a-ink:var(--text);--a-bg:var(--ljus);--a-mjuk:#fff;--a-r:0;--a-rub:var(--serif);--a-rubv:400;font-family:var(--f)', 'myresjohus': '--a-acc:var(--teal);--a-ink:var(--text);--a-bg:#fff;--a-mjuk:var(--mint);--a-r:0;--a-rub:var(--serif);--a-rubv:700;font-family:var(--f)', 'sommarnojen': '--a-acc:var(--rost);--a-ink:#000;--a-bg:var(--beige);--a-mjuk:var(--mork-beige);--a-r:8px;--a-rub:var(--f);--a-rubv:300;font-family:var(--f)', 'sorselestugan': '--a-acc:var(--gm);--a-ink:var(--text);--a-bg:var(--gra);--a-mjuk:#fff;--a-r:8px;--a-rub:var(--f);--a-rubv:700;font-family:var(--f)'}

def lankare(sajt, sidor):
    def lank(u):
        if not u: return u
        u = u.replace('images/hus/', 'images/hus-ny/').replace('images/stamning/', 'images/stamning-ny/')
        m = re.match(r'(?:\.\./)?(?:prototyp-ny/)?([a-z0-9-]+)\.html(.*)$', u)
        if m and m.group(1) in sidor:
            return f'prototyp-ny/{sajt}/{m.group(1)}.html{m.group(2)}'
        if m and m.group(1) == 'rita-hus':
            return f'prototyp-ny/{sajt}/bygg-online.html{m.group(2)}'
        if u.startswith('#') and len(u) > 1:
            return f'prototyp-ny/som-{sajt}.html{u}'
        return u
    return lank

def lanka_om(text, lank):
    text = re.sub(r'(href|src)="([^"]*)"', lambda m: f'{m.group(1)}="{lank(m.group(2))}"', text)
    return re.sub(r'srcset="([^"]*)"', lambda m: 'srcset="' + m.group(1).replace('images/hus/', 'images/hus-ny/').replace('images/stamning/', 'images/stamning-ny/') + '"', text)

def sida(sajt, fore, efter, stil, titel, beskr, innehall):
    h = fore.replace('<base href="../">', '<base href="../../">')
    h = re.sub(r'<title>.*?</title>', f'<title>{esc(titel)} – Legohus</title>', h, 1, re.S)
    h = re.sub(r'<meta name="description" content="[^"]*"', f'<meta name="description" content="{esc(beskr)}"', h, 1)
    h = re.sub(r'<link rel="canonical"[^>]*>', '', h)
    extra = f'<link rel="stylesheet" href="prototyp-ny/undersida.css?v={V}">\n' + ('' if 'platta.css' in h else f'<link rel="stylesheet" href="prototyp-ny/platta.css?v={V}">\n')
    h = h.replace('</head>', extra + '<meta name="robots" content="noindex">\n</head>', 1)
    if 'platta.js' not in efter: efter = efter.replace('</body>', f'<script src="prototyp-ny/platta.js?v={V}" defer></script>\n</body>', 1)
    efter = efter.replace('</body>', f'<script src="prototyp-ny/undersida.js?v={V}" defer></script>\n</body>', 1)
    fast = ' data-fast' if sajt == 'alvsbyhus' else ''
    return f'{h}<main id="innehall" class="u" data-sajt="{sajt}"{fast} style="{stil}">\n{innehall}\n</main>{efter}'

def smula(sajt, *delar):
    ut = [f'<a href="prototyp-ny/som-{sajt}.html">Start</a>']
    for d in delar:
        ut.append(f'<a href="{d[1]}">{esc(d[0])}</a>' if isinstance(d, tuple) else esc(d))
    return f'<div class="u-inre"><nav class="u-smula" aria-label="Brödsmulor">{" / ".join(ut)}</nav></div>'

# Fakta som redan står på kontakt.html och om-oss.html
TILLIT = ['Byggt under tak i Sverige', 'En kontakt hela vägen', 'Offert post för post', 'Anpassat efter din tomt']

def tillit():
    return '<ul class="u-tillit">' + ''.join(f'<li>{x}</li>' for x in TILLIT) + '</ul>'

def cta(sajt):
    return (f'<section class="u-sek" id="skriv"><div class="u-inre"><div class="u-cta"><div><h2>Låt oss börja med din plats</h2>'
            f'<p>Berätta vad du funderar på, så återkommer vi med nästa steg.</p></div>'
            f'<div class="u-knappar" style="margin:0"><a class="u-knapp" href="offert.html">Begär offert</a>'
            f'<a class="u-knapp u-knapp--ram" href="prototyp-ny/{sajt}/bygg-online.html">Bygg online</a></div></div></div></section>')

def formular(sajt, rubrik='Låt oss börja med din plats', hus='', id_='skriv'):
    """Avslutande förfrågan, som originalsajterna har sist på sidan. Skickas till skicka.php."""
    if sajt == 'sorselestugan':  # originalet har inget formulär, bara kontaktvägar
        return cta(sajt)
    dolt = f'<input type="hidden" name="_hus" value="{esc(hus)}">' if hus else ''
    if sajt == 'alvsbyhus':  # samma offertruta som startsidan, så alla sidor ser likadana ut
        st = las(os.path.join(P, 'som-alvsbyhus.html'))
        m = re.search(r'<section class="bestall".*?</section>', st, re.S)
        if m:
            b = m.group(0).replace('<section class="bestall"', f'<section class="bestall" id="{id_}"', 1)
            if hus: b = re.sub(rf'<option>({re.escape(hus)}[^<]*)</option>', r'<option selected>\1</option>', b, count=1)
            return b
    if sajt == 'alvsbyhus':  # bild till vänster, grå formulärruta som lappar över, som deras katalogbeställning
        return (f'<section class="u-sek u-form u-form--bild" id="{id_}"><div class="u-inre u-form__ram">'
                f'<div class="u-form__foto"><img src="images/stamning-ny/gront-hus-skog-900.webp" alt="Ett av våra hus i skogen, illustration" loading="lazy"><span class="u-illu">Illustration</span></div>'
                f'<div class="u-form__ruta"><h2>{esc(rubrik)}</h2><p>Berätta vad du funderar på, så återkommer vi med nästa steg.</p>'
                f'<form class="u-form__falt" action="skicka.php" method="post" data-u-form novalidate>'
                f'<input type="hidden" name="_typ" value="kontakt"><input type="hidden" name="_amne" value="Förfrågan från webbplatsen{": " + esc(hus) if hus else ""}">{dolt}'
                f'<div class="u-honung" aria-hidden="true"><label>Lämna tomt<input name="_honey" tabindex="-1" autocomplete="off"></label></div>'
                f'<label class="u-form__hel">Namn<input name="namn" autocomplete="name" required placeholder="Förnamn och efternamn"></label>'
                f'<label class="u-form__hel">E-post<input name="epost" type="email" autocomplete="email" required></label>'
                f'<label>Telefon <small>(valfritt)</small><input name="telefon" type="tel" autocomplete="tel"></label>'
                f'<label>Var vill du bygga? <small>(valfritt)</small><input name="plats" autocomplete="address-level2"></label>'
                f'<label class="u-form__hel">Meddelande<textarea name="meddelande" rows="3"></textarea></label>'
                f'<button class="iv-knapp iv-knapp--fylld" type="submit">Skicka förfrågan</button>'
                f'<p class="u-form__svar" role="status" aria-live="polite"></p></form></div></div></section>')
    return (f'<section class="u-sek u-form" id="{id_}"><div class="u-inre u-form__ram">'
            f'<div class="u-form__text"><span class="u-etikett">Första steget</span><h2>{esc(rubrik)}</h2>'
            f'<p>Berätta vad du funderar på, så återkommer vi med nästa steg. Modell och budget behöver inte vara bestämda.</p>'
            f'{tillit()}<p class="u-not">Hellre själv? <a href="prototyp-ny/{sajt}/bygg-online.html">Bygg huset online</a> och se priset direkt.</p></div>'
            f'<form class="u-form__falt" action="skicka.php" method="post" data-u-form novalidate>'
            f'<input type="hidden" name="_typ" value="kontakt"><input type="hidden" name="_amne" value="Förfrågan från webbplatsen{": " + esc(hus) if hus else ""}">{dolt}'
            f'<div class="u-honung" aria-hidden="true"><label>Lämna tomt<input name="_honey" tabindex="-1" autocomplete="off"></label></div>'
            f'<label>Namn<input name="namn" autocomplete="name" required></label>'
            f'<label>E-post<input name="epost" type="email" autocomplete="email" required></label>'
            f'<label>Telefon <small>(valfritt)</small><input name="telefon" type="tel" autocomplete="tel"></label>'
            f'<label>Var vill du bygga? <small>(valfritt)</small><input name="plats" autocomplete="address-level2"></label>'
            f'<label class="u-form__hel">Meddelande<textarea name="meddelande" rows="4"></textarea></label>'
            f'<button class="u-knapp" type="submit">Skicka förfrågan</button>'
            f'<p class="u-form__svar" role="status" aria-live="polite"></p></form></div></section>')

def ars_sektion(stil, hus):
    namn = dict(yasmine='Yasmine', linnea='Linnéa', isabelle='Isabelle', lilly='Lilly', victoria='Victoria')
    hb = ''.join(f'<button type="button" data-hus="{k}" aria-pressed="{str(k == hus).lower()}">{n}</button>' for k, n in namn.items())
    tb = ''.join(f'<button type="button" data-tid="{k}" aria-pressed="{str(k == "sommar").lower()}">{n}</button>' for k, n in (('sommar', 'Sommar'),))
    return (f'<section class="ars" data-ars data-start="{hus}" style="{stil}" aria-labelledby="ars-rub"><div class="ars__inre">'
            f'<div class="ars__topp"><div><h2 class="ars__rub" id="ars-rub">Huset på sommaren</h2><p class="ars__ingress">Se hur huset ser ut på sommaren.</p></div>'
            f'<div class="ars__hus" role="group" aria-label="Välj hus">{hb}</div></div>'
            f'<div class="ars__ram"><div class="ars__scen"><span class="ars__illu">Illustration</span><img src="images/arstid/{hus}-sommar-1600.webp" srcset="images/arstid/{hus}-sommar-800.webp 800w, images/arstid/{hus}-sommar-1600.webp 1600w" sizes="(max-width:1288px) 100vw, 1240px" alt="{namn[hus]} på sommaren, illustration" width="1600" height="900" loading="lazy" decoding="async"></div>'
            f'<div class="ars__tid" role="group" aria-label="Välj årstid">{tb}</div></div>'
            f'<div class="ars__fot"><span><strong data-ars-namn></strong> · <span data-ars-text></span></span><a href="prototyp-ny/{{SAJT}}/hus.html">Se alla hus</a></div></div></section>')

PLATTA = [('kupa-30', 'Yasmine', '30 m², tak med kupa', 'sadel-30'), ('kupa-40', 'Linnéa', '40 m², tak med kupa', 'sadel-40'),
          ('sadel-50', 'Isabelle', '50 m², sadeltak', 'sadel-50'), ('pulpet-70', 'Lilly', '70 m², pulpettak', 'pulpet-70'),
          ('sadel-90', 'Victoria', '90 m², sadeltak', 'sadel-90')]
KUB = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/></svg>'

def platta(stil, vald='pulpet-70', rubrik='Bygg ditt hus online och se resultatet direkt', h='h2'):
    v = next(x for x in PLATTA if x[0] == vald)
    lista = ''.join(f'<button type="button" aria-pressed="{str(m == vald).lower()}" data-modell="{m}" data-namn="{n}, {sm.split(",")[0]}" data-plan="images/plan/{pl}-900.webp"><i></i><span>{n}<small>{sm}</small></span></button>' for m, n, sm, pl in PLATTA)
    return (f'<section class="bo" style="{stil}"><div class="bo__inre"><{h} class="bo__rub">{rubrik}</{h}>'
            f'<div class="bo__bockar"><span>Välj modell, storlek och tak</span><span>Se huset i 3D</span><span>Planlösning och pris direkt</span></div>'
            f'<div class="platta-bo" data-platta><div class="platta-bo__topp"><span>Välj modell</span><span>Planlösning</span></div>'
            f'<div class="platta-bo__kropp"><div class="platta-bo__lista" role="group" aria-label="Välj modell">{lista}</div>'
            f'<div class="platta-bo__yta"><img src="images/plan/{v[3]}-900.webp" alt="Planlösning för {v[1]}, {v[2].split(",")[0]}" width="900" height="639" loading="lazy">'
            f'<a class="platta-bo__knapp" href="prototyp/bygg-online.html?modell={vald}">{KUB}Bygg online</a></div></div></div></div></section>')

# ---------- hjälp för husdata ----------
def storlek(d): return int(re.search(r'\d+', d['Byggyta']).group(0))
def kategori(d): return 'Attefallshus' if storlek(d) <= 30 else 'Fritidshus'  # enligt om-oss.html
def typetikett(d): return f'{kategori(d)} · {d["Byggyta"]}'
def franpris(d):
    p = next((p for _, p, _ in d['paket'][:1]), '')
    if not p: return ''
    if p[0].isdigit(): return f'Från {p}'
    return p[0].upper() + p[1:]
def tak(d): return d['fil'].split('-')[0]
def har_loft(d): return any('loft' in r[0].lower() for r in d['rum'])

# Hur originalen lägger upp en modellsida (granskning 2026-12-12)
ORDNING = {
    'alvsbyhus':     ['paket', 'plan', 'platta', 'ars', 'fragor', 'jamfor'],
    'husverket':     ['paket', 'plan', 'band', 'fragor', 'platta', 'jamfor'],
    'myresjohus':    ['plan', 'paket', 'band', 'platta', 'ars', 'fragor', 'jamfor'],
    'sommarnojen':   ['plan', 'ars', 'paket', 'band', 'platta', 'fragor', 'jamfor'],
    'fiskarheden':   ['ars', 'paket', 'plan', 'band', 'fragor', 'platta', 'jamfor'],
    'sorselestugan': ['paket', 'plan', 'platta', 'fragor', 'band', 'ars', 'jamfor'],
}
TOPP = {'myresjohus': 'panel', 'sorselestugan': 'panel', 'sommarnojen': 'stor'}
BYGG_FORST = {'alvsbyhus', 'sorselestugan'}  # originalen lyfter sitt ritverktyg före kontakt

# ---------- sidtyper ----------
NARA = {
    'yasmine':  (('entre', 'Entrén med den svarta dörren och glasdörren bredvid'), ('altan', 'Glasdörrarna mot altanen')),
    'linnea':   (('horn', 'Hörnfönstret mot sjön'), ('trappa', 'Entrén med trätrappan')),
    'isabelle': (('sommar', 'En ljum sommarkväll'), ('brygga', 'De stora fönstren från bryggan')),
    'lilly':    (('panel', 'Svart panel och stora fönster'), ('kvall', 'Altanen en sommarkväll')),
    'victoria': (('fonster', 'Fönsterraden mot ängen'), ('langbord', 'Långbordet på altanen')),
}
def nya(hus, namn, yta):
    """De nya bilderna (villan + två närbilder) som (stam, alt, bildtext). De visas före årstidsbilderna."""
    if hus not in NARA: return []
    villa = (f'villa/{hus}-villa', f'{namn} på {yta} på egen tomt i ett villaområde, illustration', 'På egen tomt') if hus == 'victoria' else (f'villa/{hus}-villa', f'{namn} på {yta} bredvid en villa, illustration', 'Bredvid villan')
    return [villa] + [(f'detalj/{hus}-{k}', f'{namn}: {t.lower()}, illustration', t) for k, t in NARA[hus]]

NARA_TEXT = {
    'villa': 'Så stort blir huset bredvid en vanlig villa, i samma färg som huset.',
    'entre': 'Svart ytterdörr och en hög glasdörr bredvid som släpper in ljus i hallen.',
    'altan': 'Glasdörrarna öppnas mot altanen, så rummet fortsätter ut.',
    'horn': 'Fönster på två sidor av hörnet ger utsikt åt två håll.',
    'trappa': 'Entrén med trätrappa, ett steg upp från marken.',
    'vinter': 'Varmt inne när snön ligger ute. Huset är byggt för att användas året runt.',
    'sommar': 'En ljum sommarkväll med utsikt från vardagsrummet.',
    'brygga': 'De stora fönstren från bryggan nere vid vattnet.',
    'panel': 'Svart stående träpanel och stora fönster utan spröjs.',
    'kvall': 'Altanen en sommarkväll, med ljuset inifrån genom glasdörrarna.',
    'fonster': 'En rad med höga fönster längs långsidan, mot ängen.',
    'langbord': 'Plats för ett långbord på altanen, längs husets långsida.',
}
def nya_text(st):
    if st.endswith('victoria-villa'): return 'Victoria är stort nog att vara det egna huset på tomten.'
    return NARA_TEXT.get(st.rsplit('-', 1)[-1], '')

def nara(d, hus):
    """Huset bredvid en villa (storleken) och två närbilder. Alla är illustrationer."""
    if hus not in NARA: return ''
    namn = d['namn']; yta = d['Byggyta']
    def fig(src, alt, txt, kl=''):
        return (f'<figure class="nara__bild{kl}"><img src="images/{src}-1248.webp" srcset="images/{src}-800.webp 800w, images/{src}-1248.webp 1248w" '
                f'sizes="(max-width:760px) 100vw, 50vw" width="1248" height="832" alt="{esc(alt)}, illustration" loading="lazy"><span class="u-illu">Illustration</span><figcaption>{esc(txt)}</figcaption></figure>')
    v = fig(f'villa/{hus}-villa', f'{namn} på {yta} på egen tomt i ett villaområde' if hus == 'victoria' else f'{namn} på {yta} längst bak i en villaträdgård', f'{namn} på {yta} på egen tomt' if hus == 'victoria' else f'{yta} bredvid villan: så stort är {namn} på en vanlig tomt', ' nara__bild--stor')
    det = ''.join(fig(f'detalj/{hus}-{k}', f'{namn}: {t.lower()}', t) for k, t in NARA[hus])
    return f'<section class="nara" id="narmare"><div class="u-inre"><h2>Närmare {esc(namn)}</h2><div class="nara__rutnat">{v}{det}</div></div></section>'

def modellsida(sajt, d, hus, stil):
    return _modellsida(sajt, d, hus, stil)
    inn = _modellsida(sajt, d, hus, stil)
    sek = nara(d, hus)
    for mark in ('id="fragor"', 'id="kontakta"', 'id="skriv"', 'id="kontakt"'):
        i = inn.find(mark)
        if i > 0:
            j = inn.rfind('<section', 0, i)
            if j >= 0: return inn[:j] + sek + '\n' + inn[j:]
    return inn + sek

def _modellsida(sajt, d, hus, stil):
    if sajt == 'alvsbyhus': return alvsby_modell(sajt, d, hus, stil)
    if sajt == 'fiskarheden': return fh_modell(sajt, d, hus, stil, SIDOR[sajt])
    if sajt == 'husverket': return hv_modell(sajt, d, hus, stil, SIDOR[sajt])
    if sajt == 'myresjohus': return ms_modell(sajt, d, hus, stil, SIDOR[sajt])
    if sajt == 'sommarnojen': return sn_modell(sajt, d, hus, stil, SIDOR[sajt])
    if sajt == 'sorselestugan': return ss_modell(sajt, d, hus, stil, SIDOR[sajt])
    fil = d['fil']
    fakta = ''.join(f'<div><dt>{k}</dt><dd>{esc(d[k])}</dd></div>' for k in ('Byggyta', 'Mått', 'Rum', 'Nockhöjd') if d[k])
    paket = ''
    for i, (n, pris, ing) in enumerate(d['paket'], 1):
        paket += (f'<article><span class="steg">Steg {i} av 4</span><h3>{esc(n)}</h3><p class="pris">{esc(pris)}</p>'
                  f'<ul>{"".join(f"<li>{esc(x)}</li>" for x in ing)}</ul></article>')
    rum = ''.join(f'<li><span>{esc(a)}</span><span>{esc(b)}</span></li>' for a, b in d['rum'])
    mat = ''.join(f'<li><span>{esc(a)}</span><span>{esc(b)}</span></li>' for a, b in d['material'])
    plan = ''.join(f'<figure><img src="{s}" alt="{esc(a)}" loading="lazy"><figcaption>{esc(a)}</figcaption></figure>' for s, a in d['planer'])
    fr = ''.join(f'<details><summary>{esc(q)}</summary><p>{esc(a)}</p></details>' for q, a in d['fragor'])
    i = [x['fil'] for x in MOD_DATA].index(fil)
    andra = sorted((x for x in MOD_DATA if x['fil'] != fil), key=lambda x: abs([y['fil'] for y in MOD_DATA].index(x['fil']) - i))[:3]
    offert = f'offert.html?modell={fil}'
    bygg = f'prototyp/bygg-online.html?modell={fil}'
    k_bygg = f'<a class="u-knapp{"" if sajt in BYGG_FORST else " u-knapp--ram"}" href="{bygg}">Bygg {esc(d["namn"])} i 3D</a>'
    k_off = f'<a class="u-knapp{" u-knapp--ram" if sajt in BYGG_FORST else ""}" href="{offert}">Begär offert</a>'
    knappar = k_bygg + k_off if sajt in BYGG_FORST else k_off + k_bygg
    fran = franpris(d)
    sek = {
        'paket': f'''<section class="u-sek u-sek--ton" id="paket"><div class="u-inre"><span class="u-etikett">Paket och pris</span><h2>Välj hur färdigt huset ska vara</h2>
 <p class="u-ingress">Fyra steg, från stommen du bygger vidare på själv till nyckelfärdigt på din grund.</p>
 <div class="u-paket">{paket}</div>
 <p class="u-not">Priserna gäller inkl. moms. Leverans till tomten tillkommer enligt zon. Slutpriset står i offerten.</p></div></section>''',
        'plan': f'''<section class="u-sek" id="plan-rubrik"><div class="u-inre u-tva">
 <div><span class="u-etikett">Planlösning</span><h2>Rum och ytor</h2><ul class="u-lista">{rum}</ul><p class="u-not">Ytorna är rummens golvytor enligt ritningen.</p>
 <h3>Material</h3><ul class="u-lista">{mat}</ul></div>
 <div class="u-plan">{plan}</div></div></section>''',
        'band': f'''<section class="u-sek u-band"><div class="u-inre u-band__ram"><div><h2>Vill du veta vad {esc(d["namn"])} kostar på din tomt?</h2>{tillit()}</div>
 <div class="u-knappar" style="margin:0"><a class="u-knapp" href="{offert}">Begär offert</a><a class="u-knapp u-knapp--ram" href="prototyp-ny/{sajt}/kontakt.html">Kontakta oss</a></div></div></section>''',
        'platta': platta(stil, fil, f"Bygg {esc(d['namn'])} online"),
        'ars': ars_sektion(stil, hus).replace("{SAJT}", sajt),
        'fragor': f'<section class="u-sek u-sek--ton"><div class="u-inre u-smal"><span class="u-etikett">Frågor och svar</span><h2>Vanliga frågor om {esc(d["namn"])}</h2><div class="u-fragor">{fr}</div></div></section>',
        'jamfor': f'<section class="u-sek"><div class="u-inre"><h2>Fler hus att jämföra med</h2><div class="u-kort">{"".join(kort(sajt, x) for x in andra)}</div><p class="u-not"><a href="prototyp-ny/{sajt}/hus.html">Se alla hus</a></p></div></section>',
    }
    etik = f'<span class="u-etikett">{esc(typetikett(d))}</span><h1>{esc(d["namn"])}</h1>' + (f'<p class="u-fran">{esc(fran)}</p>' if fran else '')
    ing = f'<p class="u-ingress">{esc(d["text"])}</p>'
    hopp = f'<p class="u-hopp"><a href="prototyp-ny/{sajt}/{fil}.html#paket">Vad ingår</a><a href="prototyp-ny/{sajt}/{fil}.html#plan-rubrik">Planlösning</a><a href="prototyp-ny/{sajt}/{fil}.html#skriv">Fråga oss</a></p>'
    bild = f'<div class="u-topp__bild"><img src="images/hus-ny/{hus}-900.webp" srcset="images/hus-ny/{hus}-900.webp 900w, images/hus-ny/{hus}-2400.webp 2400w" sizes="(max-width:980px) 100vw, {"100vw" if TOPP.get(sajt) == "stor" else "60vw"}" alt="{esc(d["namn"])}, {esc(d["Byggyta"])}, illustration" fetchpriority="high" style="aspect-ratio:auto"><span class="u-illu">Illustration</span></div>'
    fdl = f'<dl class="u-fakta">{fakta}</dl>'
    kn = f'<div class="u-knappar">{knappar}</div>'
    t = TOPP.get(sajt, 'delad')
    if t == 'panel':    # bild till vänster, köpruta till höger (myresjohus, sorselestugan)
        topp = f'<section class="u-topp u-topp--panel">{bild}<div class="u-topp__text">{etik}{fdl}{kn}{hopp}</div><div class="u-topp__under">{ing}</div></section>'
    elif t == 'stor':   # bilden över hela bredden först (sommarnojen)
        topp = f'<section class="u-topp u-topp--stor">{bild}<div class="u-topp__text">{etik}{ing}</div><div class="u-topp__sida">{fdl}{kn}{hopp}</div></section>'
    else:
        topp = f'<section class="u-topp"><div class="u-topp__text">{etik}{ing}{fdl}{kn}{hopp}</div>{bild}</section>'
    return f'''{smula(sajt, ("Alla hus", f"prototyp-ny/{sajt}/hus.html"), d["namn"])}
<div class="u-inre">{topp}</div>
{chr(10).join(sek[x] for x in ORDNING[sajt])}
{formular(sajt, f"Få en offert på {d['namn']}", d['namn'])}'''

SIDOR = {}
GUIDER = {}  # sajt -> {namn: (h1, ingress, bild)}, fylls i bygg()

def alvsby_modell(sajt, d, hus, stil):
    """Modellsida i samma upplägg som alvsbyhus.se/vara-hus/.../iris/ (granskad 2026-12-12)."""
    fil, namn = d['fil'], d['namn']
    fran = franpris(d)
    offert = f'offert.html?modell={fil}'
    bygg = f'prototyp/bygg-online.html?modell={fil}'
    AR = ()  # bara sommar på sajten: huvudbilden är redan sommar, årstidsbilderna visas inte
    bilder = [(f'images/hus-ny/{hus}-2400.webp', f'images/hus-ny/{hus}-900.webp 900w, images/hus-ny/{hus}-2400.webp 2400w', f'{namn}, {d["Byggyta"]}, illustration')]
    bilder += [(f'images/{st}-1248.webp', f'images/{st}-800.webp 800w, images/{st}-1248.webp 1248w', a) for st, a, _ in nya(hus, namn, d['Byggyta'])]
    bilder += [(f'images/arstid/{hus}-{t}-1600.webp', f'images/arstid/{hus}-{t}-800.webp 800w, images/arstid/{hus}-{t}-1600.webp 1600w', f'{namn} på {o}, illustration') for t, o in AR[1:]]
    spel = ''.join(f'<figure><img src="{s}" srcset="{ss}" sizes="(max-width:900px) 88vw, 62vw" alt="{esc(a)}"{" fetchpriority=\"high\"" if i == 0 else " loading=\"lazy\""}><span class="u-illu">Illustration</span></figure>' for i, (s, ss, a) in enumerate(bilder))
    fakta = ''.join(f'<div><dt>{k}</dt><dd>{esc(d[k])}</dd></div>' for k in ('Rum', 'Byggyta', 'Mått', 'Nockhöjd') if d[k])
    paket = ''.join(f'<li><div><strong>{esc(n)}</strong><span>{esc(p)}</span></div><ul>{"".join(f"<li>{esc(x)}</li>" for x in ing)}</ul></li>' for n, p, ing in d['paket'])
    rum = ''.join(f'<li><span>{esc(a)}</span><span>{esc(b)}</span></li>' for a, b in d['rum'])
    mat = ''.join(f'<li><span>{esc(a)}</span><span>{esc(b)}</span></li>' for a, b in d['material'])
    plan = ''.join(f'<figure><img src="{s}" alt="{esc(a)}" loading="lazy"><figcaption>{esc(a)}</figcaption></figure>' for s, a in d['planer'])
    fr = ''.join(f'<details><summary>{esc(q)}</summary><p>{esc(a)}</p></details>' for q, a in d['fragor'])
    dragspel = (f'<details class="iv-drag" id="paket"><summary>Paket och pris</summary><div><p class="u-not">Fyra steg, från stommen du bygger vidare på själv till nyckelfärdigt på din grund. Priserna gäller inkl. moms, leverans tillkommer enligt zon.</p><ol class="iv-paket">{paket}</ol></div></details>'
                f'<details class="iv-drag" id="plan-rubrik"><summary>Planlösning</summary><div><ul class="u-lista">{rum}</ul><div class="iv-planer">{plan}</div></div></details>'
                f'<details class="iv-drag"><summary>Material</summary><div><ul class="u-lista">{mat}</ul></div></details>'
                f'<details class="iv-drag"><summary>Vanliga frågor</summary><div class="u-fragor">{fr}</div></details>')
    kort_ = (f'<aside class="iv-kort"><div class="iv-kort__topp"><span class="iv-chip">{esc(kategori(d))}</span>'
             f'<h1>{esc(namn)}</h1><p class="iv-pris">{esc(fran)}</p></div>'
             f'<div class="iv-knappar"><a class="iv-knapp iv-knapp--fylld" href="{offert}">Begär offert</a><a class="iv-knapp iv-knapp--gra" href="prototyp-ny/{sajt}/{fil}.html#paket">Paket och pris</a></div>'
             f'<dl class="iv-fakta"><p>Fakta</p>{fakta}</dl>'
             f'<p class="iv-liten">Anpassa för dig</p>'
             f'<a class="iv-knapp iv-knapp--ram" href="{bygg}">Bygg {esc(namn)} online</a>'
             f'<a class="iv-knapp iv-knapp--ram" href="prototyp-ny/{sajt}/vad-far-jag-bygga.html">Vad får jag bygga på min tomt?</a>'
             f'<p class="iv-liten">Vill du veta mer?</p><a class="iv-knapp iv-knapp--mork" href="prototyp-ny/{sajt}/kontakt.html">Kontakta oss</a></aside>')
    tredje = (f'<a class="iv-3d" href="{bygg}"><img src="images/hus-ny/{hus}-900.webp" alt="" loading="lazy"><span>Öppna i Bygg online</span></a>')
    ars = ''.join(f'<figure><img src="images/arstid/{hus}-{t}-1600.webp" srcset="images/arstid/{hus}-{t}-800.webp 800w, images/arstid/{hus}-{t}-1600.webp 1600w" sizes="(max-width:900px) 80vw, 40vw" alt="{esc(namn)} på {o}, illustration" loading="lazy"><figcaption>{o.capitalize()}</figcaption></figure>' for t, o in AR)
    g = [(n, v) for n, v in GUIDER.get(sajt, {}).items() if n not in INTE_GUIDE and v[2]][:4]
    guider = ''.join(f'<a href="prototyp-ny/{sajt}/{n}.html"><span class="iv-bild"><img src="{v[2]}" alt="" loading="lazy"><span class="iv-tagg">Guide</span></span><span class="iv-text"><strong>{esc(v[0])}</strong><span>{esc(v[1][:140] + ("…" if len(v[1]) > 140 else ""))}</span><em>Läs artikel</em></span></a>' for n, v in g)
    i = [x['fil'] for x in MOD_DATA].index(fil)
    andra = sorted((x for x in MOD_DATA if x['fil'] != fil), key=lambda x: abs([y['fil'] for y in MOD_DATA].index(x['fil']) - i))[:3]
    lik = ''.join(f'<a href="prototyp-ny/{sajt}/{x["fil"]}.html"><span class="iv-bild"><img src="images/hus-ny/{dict(MODELLER)[x["fil"]]}-600.webp" alt="{esc(x["namn"])}, illustration" loading="lazy"><span class="iv-tagg">{esc(kategori(x))}</span></span><span class="iv-text"><strong>{esc(x["namn"])}</strong><span class="iv-rad"><span>{esc(franpris(x))}</span><small>{esc(x["Rum"])} | {esc(x["Byggyta"])}</small></span><em>Läs mer om {esc(x["namn"])}</em></span></a>' for x in andra)
    return f'''<div class="iv">
<div class="u-inre"><nav class="u-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Start</a> / <a href="prototyp-ny/{sajt}/hus.html">Våra hus</a> / {esc(namn)}</nav></div>
<div class="iv-spel" tabindex="0" aria-label="Bilder på {esc(namn)}">{spel}</div>
<div class="u-inre iv-huvud">
 <div class="iv-vanster">{kort_}<h2 class="iv-rub">Se {esc(namn)} i 3D</h2>{tredje}</div>
 <div class="iv-hoger"><h2>{esc(namn)} – {esc(kategori(d).lower())} på {esc(d["Byggyta"])}</h2><p class="iv-ingress">{esc(d["text"])}</p>{dragspel}</div>
</div>
{hv_inne(namn, hus, sajt)}
{f'<section class="iv-sek iv-sek--vit"><div class="u-inre"><div class="iv-rubrad"><h2>Läs mer i våra guider</h2><a href="prototyp-ny/{sajt}/sa-fungerar-det.html">Visa alla</a></div><div class="iv-kortrad">{guider}</div></div></section>' if guider else ''}
<section class="iv-sek"><div class="u-inre"><div class="iv-rubrad"><h2>Liknande hus</h2><a href="prototyp-ny/{sajt}/hus.html">Alla hus</a></div><div class="iv-kortrad iv-kortrad--tre">{lik}</div></div></section>
</div>
{formular(sajt, f"Få en offert på {namn}", namn)}'''


def alvsby_huskort(sajt, d):
    fil, namn = d['fil'], d['namn']; hus = dict(MODELLER)[fil]
    return (f'<article class="iv-hk" data-typ="{"attefall" if kategori(d) == "Attefallshus" else "fritid"}" data-tak="{tak(d)}" data-plan="{"loft" if har_loft(d) else "ett"}" data-m2="{storlek(d)}">'
            f'<span class="iv-bild"><img src="images/hus-ny/{hus}-600.webp" srcset="images/hus-ny/{hus}-600.webp 600w, images/hus-ny/{hus}-900.webp 900w" sizes="(max-width:620px) 86vw, 420px" alt="{esc(namn)}, illustration" loading="lazy"><span class="iv-tagg">{esc(kategori(d))}</span>'
            f'<a class="iv-plan" href="prototyp-ny/{sajt}/{fil}.html#plan-rubrik">Planlösning</a></span>'
            f'<span class="iv-text"><strong><a href="prototyp-ny/{sajt}/{fil}.html">{esc(namn)}</a></strong><span class="iv-rad"><span>{esc(franpris(d))}</span><small>{esc(d["Rum"])} | {esc(d["Byggyta"])}</small></span>'
            f'<span class="iv-hk__knappar"><a class="iv-knapp iv-knapp--fylld" href="prototyp/bygg-online.html?modell={fil}">Bygg hus online</a><a class="iv-hk__mer" href="prototyp-ny/{sajt}/{fil}.html">Mer om huset</a></span></span></article>')

def alvsby_hus(sajt, sidor):
    """Våra hus i samma upplägg som alvsbyhus.se/vara-hus/ (granskad 2026-12-12)."""
    rad1 = [('', 'Alla hus'), ('typ=attefall', 'Attefallshus'), ('typ=fritid', 'Fritidshus')]
    rad2 = [(f'm2={n}', f'{n} m²') for n in sorted({storlek(d) for d in MOD_DATA})]
    chip = lambda v: ''.join(f'<a href="prototyp-ny/{sajt}/hus.html{"?" + q if q else ""}" data-filter="{q}">{n}</a>' for q, n in v)
    filt = (f'<div class="iv-filter" data-u-filter><p>Hitta huset för dig</p><nav aria-label="Filtrera på typ">{chip(rad1)}</nav>'
            f'<nav aria-label="Filtrera på storlek">{chip(rad2)}</nav><p class="u-antal" role="status">Visar {len(MOD_DATA)} hus</p></div>')
    att = [d for d in MOD_DATA if kategori(d) == 'Attefallshus']; fri = [d for d in MOD_DATA if kategori(d) != 'Attefallshus']
    ruta = (f'<article class="iv-hk iv-hk--ruta"><span class="iv-bild"><img src="images/inne/guide-tomt-900.webp" alt="En tomt utstakad med pinnar och snöre inför ett nytt hus, illustration" loading="lazy"><span class="u-illu">Illustration</span></span>'
            f'<span class="iv-text"><strong>Osäker på vilket hus som passar?</strong><span>Berätta om tomten, så hjälper vi dig att välja. Samma kontakt hela vägen.</span>'
            f'<span class="iv-hk__knappar"><a class="iv-knapp iv-knapp--mork" href="prototyp-ny/{sajt}/kontakt.html">Kontakta oss</a></span></span></article>')
    def grupp(fil, rub, txt, hus, extra=''):
        mer = f'<a href="prototyp-ny/{sajt}/{fil}.html">Visa alla</a>' if fil in sidor else ''
        return (f'<div class="iv-grupp karusell"><div class="iv-rubrad"><h3>{rub}</h3>{mer}</div><p class="iv-grupptext">{txt}</p>'
                f'<div class="iv-kortrad iv-kortrad--glid spar" tabindex="0" aria-label="{rub}">{"".join(alvsby_huskort(sajt, d) for d in hus)}{extra}</div><div class="prickar" hidden></div></div>')
    lankar = ''.join(f'<a href="prototyp-ny/{sajt}/{f}.html">{t}</a>' for f, t in (('priser', 'Så räknar vi priset'), ('vad-far-jag-bygga', 'Vad får jag bygga på min tomt?')) if f in sidor)
    return f'''<div class="iv iv--lista">
<div class="u-inre"><nav class="u-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Start</a> / Våra hus</nav></div>
<div class="u-inre iv-sidhuvud"><div class="iv-gul" role="note"><div><h2>För ett mer exakt pris</h2><p>Frakt och grund beror på var du ska bygga. Berätta var tomten ligger, så får du en offert post för post.</p><a class="iv-knapp iv-knapp--mork" href="offert.html">Begär offert</a></div><button type="button" onclick="this.parentNode.hidden=true">Stäng</button></div><h1>Husmodeller</h1><p>Fem hus på 30 till 90 m², byggda inomhus i Sverige och monterade på din tomt. Varje hus går att bygga i flera storlekar, från attefallshus till fritidshus för året runt.</p><div class="iv-lankar">{lankar}</div></div>
<div class="u-inre">{filt}</div>
<section class="iv-sek iv-sek--lista"><div class="u-inre"><h2>Våra hus</h2>
{grupp("attefallshus", "Attefallshus", "Ett hus på 30 m² som oftast byggs utan bygglov, efter en anmälan till kommunen.", att, ruta)}
{grupp("fritidshus", "Fritidshus", "Hus på 40 till 90 m² för sommarstugan, sjötomten eller året runt.", fri)}
</div></section>
</div>
{formular(sajt)}'''

def alvsby_kontakt(sajt, h1, ing, sidor):
    """Kontakta oss i samma upplägg som alvsbyhus.se/om-alvsbyhus/kontakta-oss/ (granskad 2026-12-12)."""
    t = main_html('kontakt')
    steg = re.findall(r'<li>\s*<strong>(.*?)</strong>\s*<span>(.*?)</span>', t, re.S)
    steg = ''.join(f'<li><strong>{a}</strong> {b}</li>' for a, b in steg)
    l = lambda f, txt: f' <a href="prototyp-ny/{sajt}/{f}.html">{txt}</a>' if f in sidor else ''
    hjalp = [
        ('Inför köp', 'Jag har frågor inför ett husköp', f'<p>Berätta kort om tomten och vad du funderar på. Modell och budget behöver inte vara bestämda.</p><ol>{steg}</ol>'),
        ('Pris', 'Jag vill veta vad ett hus kostar', f'<p>Du får en offert post för post, där du ser vad som ingår och vad som tillkommer. Priset för varje paket står på husets sida.{l("priser", "Så räknar vi priset")}</p>'),
        ('Tomten', 'Jag undrar vad jag får bygga på min tomt', f'<p>Det beror på om tomten ligger inom detaljplan och vad planen säger.{l("vad-far-jag-bygga", "Läs vad som gäller")}</p>'),
        ('Välja hus', 'Jag vet inte vilket hus som passar', f'<p>Alla fem husen går att bygga i flera storlekar. Jämför dem sida vid sida, eller skriv till oss så hjälper vi dig.{l("hus", "Se alla hus")}</p>'),
        ('Bygg online', 'Jag vill rita mitt hus själv', '<p>I Bygg online väljer du modell, storlek och tak och ser huset i 3D med planlösning och pris. <a href="prototyp/bygg-online.html">Öppna Bygg online</a></p>'),
    ]
    dragspel = ''.join(f'<details class="iv-hjalp"><summary><small>{a}</small><span>{b}</span></summary><div>{c}</div></details>' for a, b, c in hjalp)
    direkt = (f'<div class="iv-direkt iv-person"><img src="images/team/ahmed-ragragui-ren.webp" alt="Ahmed Ragragui" width="200" height="200" loading="lazy"><div><span class="iv-chip iv-chip--acc">Din kontakt</span><p class="iv-person__namn">Ahmed Ragragui</p><p class="iv-person__roll">Grundare, över 15 år i byggbranschen</p><a class="iv-person__knapp" href="mailto:info@legohusstockholm.se">Mejla Ahmed</a></div></div>'
              f'<div class="iv-direkt"><span class="iv-chip">E-post</span><a class="iv-stor" href="mailto:info@legohusstockholm.se">info@legohusstockholm.se</a><p>Du når oss direkt, utan växel. Vi som bygger husen läser och svarar själva.</p></div>'
              f'<div class="iv-direkt"><span class="iv-chip iv-chip--acc">Offert</span><a class="iv-stor" href="offert.html">Begär offert</a><p>Välj hus och paket, så får du en offert post för post.</p></div>'
              f'<div class="iv-direkt"><span class="iv-chip">Plats</span><p class="iv-stor">Stockholm, Sverige</p>{tillit()}</div>')
    return f'''<div class="iv iv--kontakt">
<div class="u-inre"><nav class="u-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Start</a> / Kontakta oss</nav></div>
<div class="u-inre iv-sidhuvud"><h1>{esc(h1)}</h1>{f'<p>{esc(ing)}</p>' if ing else ''}<div class="iv-lankar"><a href="prototyp-ny/{sajt}/kontakt.html#skriv">Till formuläret</a></div></div>
<div class="u-inre iv-tvasp"><div><h2>Vad kan vi hjälpa dig med?</h2>{dragspel}</div><div><h2>Kontakta oss direkt</h2>{direkt}</div></div>
</div>
''' + re.sub(r'<img src="images/[^"]+" alt="[^"]*" loading="lazy">', '<img src="images/inne/legohus-kontor-900.webp" alt="Kontoret där vi svarar på din förfrågan, illustration" loading="lazy">', formular(sajt, "Skriv till oss"), count=1)


# ---------- Fiskarheden: upplägg som fiskarhedenvillan.se (granskad 2026-12-12) ----------
def fh_flikar(sajt, aktiv, sidor):
    v = [('hus', 'Alla våra hus'), ('attefallshus', 'Attefallshus'), ('fritidshus', 'Fritidshus'), ('priser', 'Vad kostar ett hus?'), ('bygg-online', 'Bygg online'), ('kontakt', 'Kontakta oss')]
    return '<nav class="fh-flikar" aria-label="Våra hus">' + ''.join(
        f'<a href="prototyp-ny/{sajt}/{f}.html"{" aria-current=\"page\"" if f == aktiv else ""}>{t}</a>' for f, t in v if f in sidor or f == 'hus') + '</nav>'

def fh_kort(sajt, d):
    hus = dict(MODELLER)[d['fil']]
    return (f'<a class="fh-kort" href="prototyp-ny/{sajt}/{d["fil"]}.html" data-typ="{"attefall" if kategori(d) == "Attefallshus" else "fritid"}" data-tak="{tak(d)}" data-plan="{"loft" if har_loft(d) else "ett"}" data-m2="{storlek(d)}">'
            f'<span class="fh-kort__namn"><strong>{esc(d["namn"])}</strong> {esc(d["Byggyta"])}</span>'
            f'<img src="images/hus-ny/{hus}-600.webp" srcset="images/hus-ny/{hus}-600.webp 600w, images/hus-ny/{hus}-900.webp 900w" sizes="(max-width:620px) 100vw, 25vw" alt="{esc(d["namn"])}, illustration" loading="lazy"></a>')

def fh_band(sajt):
    return (f'<section class="fh-band"><div class="u-inre"><div><h2 class="fh-rub">Vi finns här för dig!</h2>'
            f'<p>Vi som bygger husen svarar själva, utan växel och utan säljorganisation. Det spelar ingen roll hur långt du har kommit: med en färdig ritning eller bara en tomt och en tanke får du samma raka besked om vad som är möjligt.</p>'
            f'<a class="fh-knapp fh-knapp--mork" href="prototyp-ny/{sajt}/kontakt.html#skriv">Kontakta oss</a></div></div></section>')

def fh_modell(sajt, d, hus, stil, sidor):
    fil, namn = d['fil'], d['namn']
    bygg = f'prototyp/bygg-online.html?modell={fil}'
    bilder = [f'images/hus-ny/{hus}-900.webp'] + [f'images/{st}-800.webp' for st, _, _ in nya(hus, namn, d['Byggyta'])]
    rad = ''.join(f'<figure><img src="{b}" alt="{esc(namn)}, illustration" {"fetchpriority=\"high\"" if i == 0 else "loading=\"lazy\""}><span class="u-illu">Illustration</span></figure>' for i, b in enumerate(bilder))
    fakta = [('Typ', kategori(d)), ('Tak', {'kupa': 'Tak med kupa', 'sadel': 'Sadeltak', 'pulpet': 'Pulpettak'}.get(tak(d), '')), ('Byggyta', d['Byggyta']), ('Mått', d['Mått']), ('Rum', d['Rum']), ('Nockhöjd', d['Nockhöjd']), ('Pris', franpris(d))]
    fakta = ''.join(f'<div><dt>{k}:</dt><dd>{esc(v)}</dd></div>' for k, v in fakta if v)
    knappar = (f'<a class="fh-ikon" href="prototyp-ny/{sajt}/{fil}.html#paket"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10"/></svg>Vad ingår i priset?</a>'
               f'<a class="fh-ikon" href="{bygg}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11 12 4l9 7v9H3z"/></svg>Bygg online</a>'
               f'<a class="fh-ikon" href="offert.html?modell={fil}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h10l4 4v14H5zM9 12h6M9 16h6"/></svg>Begär offert</a>')
    plan = ''.join(f'<figure><img src="{s}" alt="{esc(a)}" loading="lazy"><figcaption>{esc(a)}</figcaption></figure>' for s, a in d['planer'])
    rum = ''.join(f'<li><span>{esc(a)}</span><span>{esc(b)}</span></li>' for a, b in d['rum'])
    paket = ''.join(f'<div class="fh-paket__kol"><h3>{esc(n)}</h3><p class="fh-paket__pris">{esc(p)}</p><ul>{"".join(f"<li>{esc(x)}</li>" for x in ing)}</ul></div>' for n, p, ing in d['paket'])
    fr = ''.join(f'<details><summary>{esc(q)}</summary><p>{esc(a)}</p></details>' for q, a in d['fragor'])
    andra = ''.join(fh_kort(sajt, x) for x in MOD_DATA if x['fil'] != fil)
    return f'''<div class="fh">
<div class="fh-topp"><div class="u-inre"><nav class="fh-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Start</a> › <a href="prototyp-ny/{sajt}/hus.html">Våra hus</a> › {esc(namn)}</nav></div>{fh_flikar(sajt, '', sidor)}</div>
<div class="fh-bilder">{rad}</div>
<section class="u-inre fh-intro"><h1 class="fh-rub">{esc(namn)}</h1>
<div class="fh-intro__rad"><dl class="fh-fakta">{fakta}</dl><div class="fh-intro__text"><p>{esc(d["text"])}</p></div></div>
<div class="fh-ikoner">{knappar}</div></section>
<section class="fh-sek fh-mitt" id="plan-rubrik"><div class="u-inre"><h2 class="fh-rub fh-rub--mitt">Planlösning</h2><p class="fh-under">Här visas {esc(namn)} i {esc(d["Byggyta"])}. Samma hus går att bygga i flera storlekar.</p><div class="fh-plan">{plan}</div><ul class="u-lista fh-rum">{rum}</ul></div></section>
{hv_inne(namn, hus, sajt)}
<section class="fh-sek fh-sek--gra" id="paket"><div class="u-inre"><h2 class="fh-rub fh-rub--mitt">Vad ingår i priset?</h2><p class="fh-under">Fyra steg, från stommen du bygger vidare på själv till nyckelfärdigt på din grund. Priserna gäller inkl. moms, leverans tillkommer enligt zon.</p><div class="fh-paket">{paket}</div></div></section>
{fh_band(sajt)}
<section class="fh-sek"><div class="u-inre u-smal"><h2 class="fh-rub">Vanliga frågor om {esc(namn)}</h2><div class="u-fragor">{fr}</div></div></section>
<section class="fh-sek fh-sek--gra"><div class="u-inre"><h2 class="fh-rub fh-rub--mitt">Du kanske gillar följande hus?</h2><div class="fh-rutnat fh-rutnat--fyra">{andra}</div></div></section>
</div>
{formular(sajt, f"Få en offert på {namn}", namn)}'''

def fh_hus(sajt, sidor):
    storl = ''.join(f'<a href="prototyp-ny/{sajt}/hus.html?m2={n}" data-filter="m2={n}">{n} m²</a>' for n in sorted({storlek(d) for d in MOD_DATA}))
    typer = [('', 'Alla våra hus'), ('typ=attefall', 'Attefallshus'), ('typ=fritid', 'Fritidshus')]
    flikar = ''.join(f'<a href="prototyp-ny/{sajt}/hus.html{"?" + q if q else ""}" data-filter="{q}">{t}</a>' for q, t in typer)
    skillnad = ''.join(f'<div class="fh-koll"><h3>{r}</h3><p>{t}</p><ul class="u-tillit">{"".join(f"<li>{x}</li>" for x in l)}</ul>{f"<a class=\"fh-knapp\" href=\"prototyp-ny/{sajt}/{f}.html\">Läs mer om {r.lower()}</a>" if f in sidor else ""}</div>' for f, r, t, l in (
        ('attefallshus', 'Attefallshus', 'Ett hus på 30 m² som oftast byggs utan bygglov, efter en anmälan till kommunen.', ['30 m² byggyta', 'Anmälan i stället för bygglov', 'Gästhus, kontor eller uthyrning']),
        ('fritidshus', 'Fritidshus', 'Hus på 40 till 90 m² för sommarstugan, sjötomten eller året runt.', ['40 till 90 m²', 'Kräver oftast bygglov', 'Går att bygga för året runt'])))
    return f'''<div class="fh" data-u-filter>
<div class="fh-topp fh-topp--stor"><div class="u-inre fh-mitt"><h1 class="fh-rub fh-rub--mitt">Alla våra hus</h1><p>Här hittar du alla våra hus. Alla fem går att bygga i flera storlekar, från attefallshus på 30 m² till fritidshus för året runt. Hittar du inget som stämmer med dina drömmar, hör av dig så tittar vi på det tillsammans.</p></div>
<nav class="fh-flikar" aria-label="Filtrera på typ">{flikar}</nav></div>
<section class="fh-sek fh-sek--lista"><div class="u-inre"><div class="fh-piller"><span>Storlek</span>{storl}<p class="u-antal" role="status">Visar {len(MOD_DATA)} hus</p></div>
<div class="fh-rutnat" data-u-lista>{"".join(fh_kort(sajt, d) for d in MOD_DATA)}</div></div></section>
<section class="fh-sek fh-sek--gra"><div class="u-inre"><h2 class="fh-rub fh-rub--mitt">Vad skiljer attefallshus och fritidshus åt?</h2><div class="fh-kollar">{skillnad}</div></div></section>
{fh_band(sajt)}
</div>
{formular(sajt)}'''

def fh_kontakt(sajt, h1, ing, sidor):
    return f'''<div class="fh">
<div class="fh-topp fh-topp--ritning"><div class="u-inre"><nav class="fh-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Start</a> › Kontakta oss</nav></div>{fh_flikar(sajt, 'kontakt', sidor)}</div>
<section class="fh-sek"><div class="u-inre fh-kontakt">
 <div class="fh-ram"><div class="fh-ram__info"><h1 class="fh-rub">{esc(h1)}</h1><p>{esc(ing)}</p><dl><div><dt>E-post</dt><dd><a href="mailto:info@legohusstockholm.se">info@legohusstockholm.se</a></dd></div><div><dt>Plats</dt><dd>Stockholm, Sverige</dd></div></dl></div>
  <div class="fh-ram__del"><h2 class="fh-rub fh-rub--mitt">Frågor om ett hus?</h2><a class="fh-knapp" href="prototyp-ny/{sajt}/kontakt.html#skriv">Till formuläret</a></div>
  <div class="fh-ram__del fh-ram__del--bla"><h2 class="fh-rub fh-rub--mitt">Vill du veta vad det kostar?</h2><a class="fh-knapp" href="offert.html">Begär offert</a></div>
  <div class="fh-ram__del"><h2 class="fh-rub fh-rub--mitt">Rita ditt hus själv</h2><a class="fh-knapp" href="prototyp/bygg-online.html">Till Bygg online</a></div></div>
 <div class="fh-kontakt__bild"><img src="images/fabrik/laget-legohus-800.webp" alt="I fabrikshallen där husen byggs" loading="lazy"><h3>Här byggs husen</h3><p>Väggar, golv och tak byggs inomhus i jämn temperatur. Sedan monteras huset på din tomt.</p>{tillit()}{f'<a class="fh-pil" href="prototyp-ny/{sajt}/fabriken.html">Läs om vår fabrik</a>' if 'fabriken' in sidor else ''}</div>
</div></section>
</div>
{formular(sajt, "Skriv till oss")}'''

# ---------- Husverket: upplägg som husverket.se (granskad 2026-12-12) ----------
HV_IKON = {
    'yta': '<path d="M3 11 12 4l9 7v9H3z"/>', 'matt': '<path d="M3 17 17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2"/>',
    'rum': '<path d="M3 18v-6h18v6M3 18v2M21 18v2M5 12V7h6v5M13 12V7h6v5"/>', 'dok': '<path d="M6 3h9l4 4v14H6zM9 12h7M9 16h7"/>',
    'mat': '<path d="M4 20 20 4M8 20l12-12M4 16 16 4"/>', 'fraga': '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>',
    'stomme': '<path d="M4 20V9l8-5 8 5v11M8 20v-7h8v7"/>', 'skal': '<path d="M3 11 12 4l9 7M5 10v10h14V10"/>', 'nyckel': '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>',
    'entre': '<path d="M3 21h18M6 21V10l6-5 6 5v11M10 21v-5h4v5"/>', 'tredje': '<path d="M12 3 21 8v8l-9 5-9-5V8zM12 13l9-5M12 13v8M12 13 3 8"/>', 'person': '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'}
def hv_ikon(n): return f'<svg viewBox="0 0 24 24" aria-hidden="true">{HV_IKON[n]}</svg>'

def hv_kort(sajt, d):
    hus = dict(MODELLER)[d['fil']]
    return (f'<a class="hv-kort" href="prototyp-ny/{sajt}/{d["fil"]}.html" data-typ="{"attefall" if kategori(d) == "Attefallshus" else "fritid"}" data-tak="{tak(d)}" data-plan="{"loft" if har_loft(d) else "ett"}" data-m2="{storlek(d)}">'
            f'<span class="hv-kort__bild"><img src="images/hus-ny/{hus}-600.webp" srcset="images/hus-ny/{hus}-600.webp 600w, images/hus-ny/{hus}-900.webp 900w" sizes="(max-width:620px) 100vw, 33vw" alt="{esc(d["namn"])}, illustration" loading="lazy"><span class="hv-tagg">{esc(kategori(d))}</span></span>'
            f'<span class="hv-kort__text"><span class="hv-kort__rad"><strong>{esc(d["namn"])}</strong><small>{esc(d["Byggyta"])}</small></span><span>{esc(d["Rum"])}, {esc(d["Mått"])}</span><em>{esc(franpris(d))}</em></span></a>')

# paketets namn på hussidan -> nyckeln som offertsidan läser ur adressen
HV_PAKETNYCKEL = {'Prefab stomme': 'prefab-stomme', 'Klimatskal': 'klimatskal', 'Nyckelfärdig modul': 'nyckelfardig', 'Nyckelfärdig + entreprenad': 'nyckelfardig-entreprenad', 'Nyckelfärdig modul + entreprenad': 'nyckelfardig-entreprenad'}
HV_PAKETKORT = {'Prefab stomme': 'Väggar, bjälklag och tak byggda inomhus, levererade till tomtgränsen.',
                'Klimatskal': 'Isolering, fönster, dörrar och yttertak, monterat på plats.',
                'Nyckelfärdig modul': 'Kök, badrum, el och VVS klart när huset lyfts på plats.',
                'Nyckelfärdig modul + entreprenad': 'Vi sköter kommunen, grunden och inkopplingen också.'}

def hv_smula(sajt, *delar):
    led = ''.join(f' › {d}' for d in delar)
    return f'<nav class="hv-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">{hv_ikon("yta")}Hem</a>{led}</nav>'

def hv_inne(namn, hus, sajt='husverket'):
    # Inomhusbilder och baksidan (illustrationer) per rum; visas bara de som finns i images/inne/
    RUM = (('kok', 'Kök och matplats'), ('sovrum', 'Sovrum'), ('badrum', 'Badrum'), ('bastu', 'Bastu'), ('baksida', 'Baksidan'))
    finns = [(r, t) for r, t in RUM if os.path.exists(os.path.join(ROT, 'images', 'inne', f'{hus}-{r}-1600.webp'))]
    if not finns: return ''
    fig = ''.join(f'<figure class="hv-inne__bild"><img src="images/inne/{hus}-{r}-1600.webp" srcset="images/inne/{hus}-{r}-900.webp 900w, images/inne/{hus}-{r}-1600.webp 1600w" sizes="(max-width:980px) 100vw, {"66vw" if i == 0 else "33vw"}" alt="{esc(namn)}, {t.lower()}, illustration" loading="lazy"><figcaption>{t}</figcaption></figure>' for i, (r, t) in enumerate(finns))
    hv = sajt == 'husverket'
    return (f'<section class="hv-inne{"" if hv else " hv-inne--sajt"}" id="inuti"><div class="u-inre"><div class="hv-inne__huvud">{"<p class=\"hv-chip\">Inuti</p>" if hv else ""}<h2>Så kan det se ut att bo i {esc(namn)}</h2><p>Illustrationer med rumsindelningen från planritningen. Möblerna är bara ett förslag.</p></div>'
            f'<div class="hv-inne__galleri" data-antal="{len(finns)}">{fig}</div></div></section>')

def hv_modell(sajt, d, hus, stil, sidor):
    fil, namn = d['fil'], d['namn']
    bygg = f'prototyp/bygg-online.html?modell={fil}'
    forfr = all(p.startswith('Pris på förfrågan') for _, p, _ in d['paket'])
    radio = ''.join(f'<label class="hv-val"><input type="radio" name="paket" value="{HV_PAKETNYCKEL.get(n, esc(n))}" data-pris="{esc(p)}"{" checked" if i == 0 else ""}><span>{esc(n)}<small>{HV_PAKETKORT.get(n, "")}</small></span>{"" if forfr else f"<strong>{esc(p)}</strong>"}</label>' for i, (n, p, _) in enumerate(d['paket']))
    paketlista = ''.join(f'<details class="hv-drag"><summary>{hv_ikon(["stomme","skal","nyckel","entre"][i % 4])}{esc(n)}{"" if forfr else f"<span>{esc(p)}</span>"}</summary><ul>{"".join(f"<li>{esc(x)}</li>" for x in ing)}</ul></details>' for i, (n, p, ing) in enumerate(d['paket']))
    rum = ''.join(f'<li><span>{esc(a)}</span><span>{esc(b)}</span></li>' for a, b in d['rum'])
    mat = ''.join(f'<li><span>{esc(a)}</span><span>{esc(b)}</span></li>' for a, b in d['material'])
    fr = ''.join(f'<details><summary>{esc(q)}</summary><p>{esc(a)}</p></details>' for q, a in d['fragor'])
    plan = ''.join(f'<figure><img src="{s}" alt="{esc(a)}" loading="lazy"><figcaption>{esc(a)}</figcaption></figure>' for s, a in d['planer'])
    summa = ''.join(f'<div><small>{esc(n)}</small><strong>{esc(p)}</strong></div>' for n, p, _ in d['paket'])
    AR = ()  # bara sommar på sajten: huvudbilden är redan sommar, årstidsbilderna visas inte
    tummar = f'<button type="button" class="hv-tumme" aria-pressed="true" data-bild="images/hus-ny/{hus}-2400.webp" data-srcset="images/hus-ny/{hus}-900.webp 900w, images/hus-ny/{hus}-2400.webp 2400w"><img src="images/hus-ny/{hus}-600.webp" alt="" loading="lazy"><span class="u-dold">Huset</span></button>' + ''.join(f'<button type="button" class="hv-tumme" aria-pressed="false" data-bild="images/{st}-1248.webp" data-srcset="images/{st}-800.webp 800w, images/{st}-1248.webp 1248w"><img src="images/{st}-800.webp" alt="" loading="lazy"><span class="u-dold">{t}</span></button>' for st, _, t in nya(hus, namn, d['Byggyta']))
    galleri = ''.join(f'<figure><img src="images/{st}-1248.webp" srcset="images/{st}-800.webp 800w, images/{st}-1248.webp 1248w" sizes="(max-width:620px) 100vw, 50vw" alt="{esc(a)}" loading="lazy"><figcaption>{t}</figcaption></figure>' for st, a, t in nya(hus, namn, d['Byggyta']))
    return f'''<div class="hv">
<div class="u-inre">{hv_smula(sajt, f'<a href="prototyp-ny/{sajt}/hus.html">Hus</a>', esc(namn))}</div>
<div class="u-inre hv-modell">
 <div class="hv-modell__vanster">
  <div class="hv-huvudbild"><img src="images/hus-ny/{hus}-2400.webp" srcset="images/hus-ny/{hus}-900.webp 900w, images/hus-ny/{hus}-2400.webp 2400w" sizes="(max-width:980px) 100vw, 56vw" alt="{esc(namn)}, illustration" fetchpriority="high"><span class="u-illu">Illustration</span><a class="hv-fler" href="prototyp-ny/{sajt}/{fil}.html#inuti">Visa fler bilder</a></div>
  <div class="hv-tummar" role="group" aria-label="Byt bild">{tummar}</div>
  <h1>{esc(namn)}</h1>
  <ul class="hv-fakta"><li>{hv_ikon("yta")}{esc(d["Byggyta"])}</li><li>{hv_ikon("matt")}{esc(d["Mått"])}</li><li>{hv_ikon("rum")}{esc(d["Rum"])}</li></ul>
  <p class="hv-text">{esc(d["text"])}</p>
  <div class="hv-dragspel" id="paket"><details class="hv-drag"><summary>{hv_ikon("dok")}Rum och ytor</summary><ul class="u-lista">{rum}</ul></details><details class="hv-drag"><summary>{hv_ikon("mat")}Material</summary><ul class="u-lista">{mat}</ul></details></div>
 </div>
 <aside class="hv-panel"><div class="hv-panel__ruta"><p class="hv-panel__typ">{esc(kategori(d))} · {esc(d["Byggyta"])}</p><p class="hv-panel__rub">Välj paket för {esc(namn)}</p><form class="hv-val__lista" action="prototyp-ny/{sajt}/offert.html" method="get"><input type="hidden" name="modell" value="{fil}">{radio}
  <div class="hv-panel__fot"><div><strong data-hv-pris>{esc(d["paket"][0][1])}</strong><small>{"Priset sätts i offerten, efter din tomt." if forfr else "inkl. moms, leverans enligt zon"}</small></div><button class="hv-knapp" type="submit">Begär offert</button></div></form></div>
  <div class="hv-panel__ruta hv-panel__prata"><img src="images/team/ahmed-ragragui-ren.webp" alt="" width="44" height="44" loading="lazy"><span><b>Prata med Ahmed</b>om {esc(namn)}</span><a class="hv-knapp hv-knapp--ram" href="prototyp-ny/{sajt}/{fil}.html#skriv">Skicka förfrågan</a></div>
  <a class="hv-panel__3d" href="{bygg}">{hv_ikon("tredje")}Se och ändra {esc(namn)} i Bygg online</a></aside>
</div>
<section class="hv-plan" id="plan-rubrik"><div class="u-inre"><div class="hv-plan__verktyg"><span>Planlösning</span><a class="hv-knapp" href="{bygg}">Bygg online</a></div>
 <h2>{esc(namn)} {esc(d["Byggyta"])}</h2><div class="hv-plan__bilder">{plan}</div><ul class="hv-plan__rum">{rum}</ul></div></section>
{hv_inne(namn, hus)}<section class="hv-cta"><div class="u-inre"><div class="hv-cta__kort"><img src="images/foto/montor-legohus-600.webp" alt="Montör kontrollerar en vägg med vattenpass på tomten" loading="lazy" style="object-position:58% 30%"><div><p class="hv-cta__rub">Vill du slippa krånglet med kommunen?</p><p>I paketet med entreprenad sköter vi bygglovet eller anmälan åt dig, och grunden och inkopplingen också.</p></div><a class="hv-knapp" href="prototyp-ny/{sajt}/{fil}.html#skriv">Skicka förfrågan</a></div></div></section>
<section class="hv-sek hv-sek--gra"><div class="u-inre u-smal"><p class="hv-chip">Frågor</p><h2 class="hv-mitt">Vanliga frågor om {esc(namn)}</h2><div class="u-fragor">{fr}</div></div></section>
</div>
{formular(sajt, f"Få en offert på {namn}", namn)}'''

def hv_hus(sajt, sidor):
    att = [d for d in MOD_DATA if kategori(d) == 'Attefallshus']; fri = [d for d in MOD_DATA if kategori(d) != 'Attefallshus']
    val = [('', 'Alla'), ('typ=attefall', 'Attefallshus'), ('typ=fritid', 'Fritidshus')] + [(f'm2={n}', f'{n} m²') for n in sorted({storlek(d) for d in MOD_DATA})]
    filt = ''.join(f'<a href="prototyp-ny/{sajt}/hus.html{"?" + q if q else ""}" data-filter="{q}">{t}</a>' for q, t in val)
    def grupp(rub, sub, hus): return f'<div class="hv-grupp iv-grupp"><h2>{rub}<span class="hv-badge">{sub}</span></h2><div class="hv-rutnat" data-u-lista>{"".join(hv_kort(sajt, d) for d in hus)}</div></div>'
    fordel = [('stomme', 'Prefab stomme', 'Väggar, bjälklag och tak byggda inomhus, levererade till tomtgränsen.'), ('skal', 'Klimatskal', 'Isolering, fönster, dörrar och yttertak, monterat på plats.'),
              ('nyckel', 'Nyckelfärdig modul', 'Kök, badrum, el och VVS klart när huset lyfts på plats.'), ('entre', 'Entreprenad', 'Vi sköter kommunen, grunden och inkopplingen också.'),
              ('tredje', 'Bygg online', 'Välj modell, storlek och tak och se huset i 3D med pris.'), ('person', 'En kontakt', 'Samma person från första samtalet till besiktningen.')]
    # fyra paket som en trappa (varje steg gör vi mer), och två löften under
    trappa = ''.join(f'<li style="--n:{n}"><span class="hv-trappa__nr">{n:02d}</span>{hv_ikon(i)}<h3>{r}</h3><p>{t}</p></li>' for n, (i, r, t) in enumerate(fordel[:4], 1))
    extra = ''.join(f'<div>{hv_ikon(i)}<div><h3>{r}</h3><p>{t}</p></div></div>' for i, r, t in fordel[4:])
    return f'''<div class="hv" data-u-filter>
<div class="u-inre">{hv_smula(sajt, 'Hus')}</div>
<section class="u-inre hv-intro"><div><h1>Våra hus 30–90 m²</h1><h2>Fem hus, byggda inomhus i Sverige</h2><p>Vi bygger <strong>attefallshus på 30 m²</strong> och <strong>fritidshus på 40 till 90 m²</strong>. Väggar, golv och tak byggs inomhus i jämn temperatur och monteras sedan på din tomt.</p><h3>Vi hjälper dig hela vägen</h3><p>Från val av hus till <strong>nyckelfärdigt på din grund</strong>. Varje hus går att bygga i flera storlekar.</p></div>
 <figure class="hv-intro__bild"><img src="images/start/victoria-kvall-900.webp" srcset="images/start/victoria-kvall-900.webp 900w, images/start/victoria-kvall-1509.webp 1509w" sizes="(max-width:900px) 100vw, 45vw" alt="Victoria, fritidshus på 90 m², på en blomsteräng i kvällssol, illustration" fetchpriority="high"></figure></section>
<div class="u-inre"><div class="hv-filter"><nav aria-label="Filtrera husen">{filt}</nav><p class="u-antal" role="status">Visar {len(MOD_DATA)} hus</p></div>
{grupp("Attefallshus", "30 m²", att)}{grupp("Fritidshus", "40–90 m²", fri)}</div>
<section class="hv-sek hv-alla2"><div class="u-inre">
<div class="hv-alla2__topp"><div><h2>Hus för alla!</h2><h3>Fyra sätt att köpa samma hus</h3><p>Du väljer hur mycket vi gör. Från en <strong>prefab stomme</strong> som du bygger vidare på själv, till ett <strong>nyckelfärdigt hus</strong> där vi också sköter kommunen och grunden.</p><p>Alla priser står på husets sida, inkl. moms. Leveransen prissätts efter zon.</p></div>
<figure class="hv-alla2__bild"><img src="images/fabrik/vaggar-legohus-800.webp" srcset="images/fabrik/vaggar-legohus-800.webp 800w, images/fabrik/vaggar-legohus-1200.webp 1200w" sizes="(max-width:760px) 100vw, 50vw" alt="Väggar byggs på borden i vår fabrik" loading="lazy"></figure></div>
<div class="hv-trappa__skala" aria-hidden="true"><span>Du gör mer själv</span><i></i><span>Vi gör mer</span></div>
<ol class="hv-trappa">{trappa}</ol>
<div class="hv-alla2__extra">{extra}</div>
</div></section>
</div>
{formular(sajt)}'''

def hv_faqlista():
    t = las(os.path.join(P, 'som-husverket.html')).split('id="fragor"')[1].split('</section>')[0]
    return ''.join(f'<details class="hvf-fraga"><summary>{q}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary><div>{a}</div></details>' for q, a in re.findall(r'<details><summary>(.*?)</summary>(.*?)</details>', t, re.S))

def hv_kontakt(sajt, h1, ing, sidor):
    t = main_html('kontakt')
    steg = ''.join(f'<li><strong>{a}</strong> {b}</li>' for a, b in re.findall(r'<li>\s*<strong>(.*?)</strong>\s*<span>(.*?)</span>', t, re.S))
    l = lambda f, txt: f'<a class="hv-pil" href="prototyp-ny/{sajt}/{f}.html">{txt}</a>' if f in sidor else ''
    return f'''<div class="hv hv--kontakt">
<div class="hv-hjalte"><img src="images/fabrik/hero-fabrik-2000.webp" alt="Fabrikshallen där husen byggs" fetchpriority="high"></div>
<div class="u-inre hv-kontakt">
 <div class="hv-ruta hv-ruta--stor"><h1>{esc(h1)}</h1><a class="hv-epost" href="mailto:info@legohusstockholm.se">info@legohusstockholm.se</a><p>{esc(ing)}</p></div>
 <div class="hv-tva">
  <div class="hv-ruta"><h2>Skriv till oss</h2><p class="hv-gra">Vi som bygger husen läser och svarar själva.</p><div class="hv-ruta__rad"><div><h3>E-post</h3><p><a href="mailto:info@legohusstockholm.se">info@legohusstockholm.se</a></p></div><div><h3>Plats</h3><p>Stockholm, Sverige</p></div></div>{tillit()}</div>
  <div class="hv-ruta"><h2>Vill du se priset direkt?</h2><p class="hv-gra">Välj hus och paket, eller rita huset själv i 3D.</p><div class="hv-knappar"><a class="hv-knapp" href="offert.html">Begär offert</a><a class="hv-knapp hv-knapp--ram" href="prototyp/bygg-online.html">Bygg online</a></div></div>
 </div>
 <div class="hv-tva">
  <div class="hv-ruta"><h2>Så går det till</h2><ol class="hv-steg">{steg}</ol></div>
  <div class="hv-ruta"><h2>Frågor och svar</h2><p class="hv-gra">Det vanligaste vi får frågor om.</p>{l("priser", "Vad kostar ett hus?")}{l("vad-far-jag-bygga", "Vad får jag bygga på min tomt?")}{l("attefallshus-regler", "Reglerna för attefallshus")}{l("sa-fungerar-det", "Så fungerar det")}</div>
 </div>
</div>
</div>
<section class="hvk2"><div class="u-inre">
 <div class="hvk2-kort">
  <a class="hvk2-ruta" href="mailto:info@legohusstockholm.se"><img src="images/inne/legohus-kontor-900.webp" alt="Kontor med pärm och ritningar, illustration" loading="lazy"><span class="u-illu">Illustration</span><div><h2>Kundservice</h2><p>Mejla oss på info@legohusstockholm.se. Vi som bygger husen läser och svarar själva.</p></div></a>
  <a class="hvk2-ruta" href="prototyp-ny/{sajt}/fragor-svar.html"><img src="images/inne/guide-offert-900.webp" alt="Offert och ritning på ett bord, illustration" loading="lazy"><span class="u-illu">Illustration</span><div><h2>Frågor och svar</h2><p>Bygglov, priser och hur det går till. Svaren på det vi oftast får frågor om.</p></div></a>
 </div>
 <div class="hvk2-faq"><p class="hvk2-bricka">FAQ</p><h2>Frågor och svar</h2>{hv_faqlista()}</div>
</div></section>
{formular(sajt, "Skriv till oss")}'''

# ---------- Myresjöhus: upplägg som myresjohus.se (granskad 2026-12-12) ----------
MS_TAK = {'kupa': 'Tak med kupa', 'sadel': 'Sadeltak', 'pulpet': 'Pulpettak'}
def ms_bock(): return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11"/><path d="m7 12 3.5 3.5L17 9"/></svg>'

def ms_kort(sajt, d):
    hus = dict(MODELLER)[d['fil']]; t = tak(d)
    chips = ''.join(f'<span{" class=\"pa\"" if k == t else ""}>{n}</span>' for k, n in (('kupa', 'Tak med kupa'), ('sadel', 'Sadeltak'), ('pulpet', 'Pulpettak')))
    return (f'<a class="ms-kort" href="prototyp-ny/{sajt}/{d["fil"]}.html" data-typ="{"attefall" if kategori(d) == "Attefallshus" else "fritid"}" data-tak="{t}" data-plan="{"loft" if har_loft(d) else "ett"}" data-m2="{storlek(d)}">'
            f'<span class="ms-kort__bild"><img src="images/hus-ny/{hus}-600.webp" srcset="images/hus-ny/{hus}-600.webp 600w, images/hus-ny/{hus}-900.webp 900w" sizes="(max-width:620px) 100vw, 33vw" alt="{esc(d["namn"])}, illustration" loading="lazy"><span class="ms-stilar">{chips}</span></span>'
            f'<span class="ms-kort__text"><strong>{esc(d["namn"])}</strong><span>{esc(d["Byggyta"])} {esc(d["Rum"])}</span>'
            f'<span class="ms-kort__fakta"><span><b>Typ</b>{esc(kategori(d))}</span><span><b>Pris</b>{esc(franpris(d))}</span></span></span></a>')

def ms_modell(sajt, d, hus, stil, sidor):
    fil, namn = d['fil'], d['namn']
    bygg = f'prototyp/bygg-online.html?modell={fil}'
    AR = ()  # bara sommar på sajten: huvudbilden är redan sommar, årstidsbilderna visas inte
    tum = ''.join(f'<a href="prototyp-ny/{sajt}/{fil}.html#bildgalleri"><img src="images/{st}-800.webp" alt="{esc(a)}" loading="lazy"></a>' for st, a, _ in nya(hus, namn, d['Byggyta'])) + ''.join(f'<a href="prototyp-ny/{sajt}/{fil}.html#bildgalleri"><img src="images/arstid/{hus}-{t}-800.webp" alt="{esc(namn)} på {o.lower()}, illustration" loading="lazy"></a>' for t, o in AR)
    meny = ''.join(f'<a href="prototyp-ny/{sajt}/{fil}.html#{a}">{t}</a>' for a, t in (('inledning', 'Inledning'), ('paket', 'Paket och pris'), ('plan-rubrik', 'Planlösning'), ('bildgalleri', 'Bildgalleri'), ('kontakta', 'Kontakta oss'), ('fragor', 'Frågor')))
    fakta = [('Pris', franpris(d)), ('Typ', kategori(d)), ('Byggyta', d['Byggyta']), ('Antal rum', d['Rum']), ('Mått', d['Mått']), ('Tak', MS_TAK.get(tak(d), '')), ('Nockhöjd', d['Nockhöjd'])]
    fakta = ''.join(f'<div><dt>{k}</dt><dd>{esc(v)}</dd></div>' for k, v in fakta if v)
    paket = ''.join(f'<div class="ms-paket__kort"><span class="ms-flik">{esc(p)}</span><h3>{esc(n)}</h3><ul>{"".join(f"<li>{ms_bock()}{esc(x)}</li>" for x in ing[:5])}</ul><div class="ms-paket__fot"><strong>{esc(n)}</strong><a href="offert.html?modell={fil}">Begär offert</a></div></div>' for n, p, ing in d['paket'])
    plan = ''.join(f'<figure><img src="{s}" alt="{esc(a)}" loading="lazy"><figcaption>{esc(a)}</figcaption></figure>' for s, a in d['planer'])
    rum = ''.join(f'<li><span>{esc(a)}</span><span>{esc(b)}</span></li>' for a, b in d['rum'])
    gal = ''.join(f'<figure><img src="images/{st}-1248.webp" srcset="images/{st}-800.webp 800w, images/{st}-1248.webp 1248w" sizes="(max-width:620px) 100vw, 80vw" alt="{esc(a)}" loading="lazy"><figcaption>{t}</figcaption></figure>' for st, a, t in nya(hus, namn, d['Byggyta'])) + ''.join(f'<figure><img src="images/arstid/{hus}-{t}-1600.webp" srcset="images/arstid/{hus}-{t}-800.webp 800w, images/arstid/{hus}-{t}-1600.webp 1600w" sizes="(max-width:620px) 100vw, 80vw" alt="{esc(namn)} på {o.lower()}, illustration" loading="lazy"><figcaption>{o}</figcaption></figure>' for t, o in AR)
    fr = ''.join(f'<details><summary>{esc(q)}</summary><p>{esc(a)}</p></details>' for q, a in d['fragor'])
    return f'''<div class="ms">
<nav class="ms-meny" aria-label="På sidan">{meny}</nav>
<section class="ms-hjalte"><img src="images/hus-ny/{hus}-2400.webp" srcset="images/hus-ny/{hus}-900.webp 900w, images/hus-ny/{hus}-2400.webp 2400w" sizes="100vw" alt="{esc(namn)}, illustration" fetchpriority="high"><span class="u-illu">Illustration</span>
 <div class="ms-tummar">{tum}</div>
 <div class="ms-panel"><p class="ms-panel__typ"><b>Typ</b> {esc(kategori(d))} <span>/</span> <b>Storlek</b> {esc(d["Byggyta"])}</p><h1>{esc(namn)}</h1><div class="ms-panel__knappar"><a class="ms-knapp" href="prototyp-ny/{sajt}/{fil}.html#inledning">Allt om detta hus</a><a class="ms-knapp ms-knapp--ram" href="prototyp-ny/{sajt}/{fil}.html#plan-rubrik">Visa planlösning</a></div></div>
</section>
<div class="u-inre"><nav class="ms-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Start</a> › <a href="prototyp-ny/{sajt}/hus.html">Våra hus</a> › {esc(namn)}</nav></div>
<section class="u-inre ms-inledning" id="inledning"><div><h2>{esc(namn)}, {esc(kategori(d).lower())} på {esc(d["Byggyta"])}</h2><p>{esc(d["text"])}</p><a class="ms-knapp ms-knapp--mork" href="{bygg}">Bygg {esc(namn)} online</a></div><dl class="ms-fakta">{fakta}</dl></section>
<section class="ms-teal" id="paket"><div class="u-inre"><h2>Paket och pris</h2><p class="ms-ingress">Fyra steg, från stommen du bygger vidare på själv till nyckelfärdigt på din grund. Priserna gäller inkl. moms, leverans tillkommer enligt zon.</p><div class="ms-paket">{paket}</div></div></section>
<section class="ms-kol" id="plan-rubrik"><div class="u-inre"><h2>Planlösning</h2><div class="ms-plankort"><div class="ms-plankort__bild">{plan}</div><div class="ms-plankort__text"><h3>{esc(namn)} {esc(d["Byggyta"])}</h3><p>Samma hus går att bygga i flera storlekar. I Bygg online ser du planlösningen för varje storlek.</p><ul class="u-lista">{rum}</ul><a class="ms-knapp ms-knapp--mork" href="{bygg}">Öppna Bygg online</a></div></div></div></section>
<section class="ms-sek" id="bildgalleri"><div class="u-inre"><h2>Bildgalleri</h2><div class="ms-galleri" tabindex="0" aria-label="Bilder på {esc(namn)}">{gal}</div></div></section>
{hv_inne(namn, hus, sajt)}
<section class="ms-rost" id="kontakta"><div class="u-inre"><img class="ms-rost__foto" src="images/fabrik/laget-legohus-800.webp" alt="I fabrikshallen där husen byggs" loading="lazy"><div class="ms-rost__kol"><h2>Nyfiken och vill veta mer?</h2><div class="ms-rost__tva"><div><h3>Vad kostar det?</h3><p>Få en offert post för post för {esc(namn)} på din tomt.</p><a class="ms-knapp" href="offert.html?modell={fil}">Begär offert</a></div><div><h3>Prata med oss</h3><p>Vi som bygger husen svarar själva, utan växel.</p><a class="ms-knapp" href="prototyp-ny/{sajt}/{fil}.html#skriv">Skriv till oss</a></div></div></div></div></section>
<section class="ms-sek" id="fragor"><div class="u-inre u-smal"><h2>Vanliga frågor om {esc(namn)}</h2><div class="u-fragor">{fr}</div></div></section>
</div>
{formular(sajt, f"Få en offert på {namn}", namn)}'''

def ms_hus(sajt, sidor):
    knapp = lambda t, val: f'<details class="ms-val"><summary>{t}</summary><div>{"".join(f"<a href=\"prototyp-ny/{sajt}/hus.html?{q}\" data-filter=\"{q}\">{n}</a>" for q, n in val)}</div></details>'
    filt = (knapp('Hustyp', [('typ=attefall', 'Attefallshus'), ('typ=fritid', 'Fritidshus')]) + knapp('Tak', [('tak=kupa', 'Tak med kupa'), ('tak=sadel', 'Sadeltak'), ('tak=pulpet', 'Pulpettak')])
            + knapp('Plan', [('plan=loft', 'Med loft'), ('plan=ett', 'Ett plan')]) + knapp('Storlek', [(f'm2={n}', f'{n} m²') for n in sorted({storlek(d) for d in MOD_DATA})]))
    return f'''<div class="ms" data-u-filter>
<section class="ms-lista-topp"><div class="u-inre"><h1>Hus för alla sorters tomter</h1><p>Vilket hus du än längtar efter är det enkelt att hitta rätt bland våra fem. Attefallshus eller fritidshus? Sadeltak eller pulpettak? Med loft eller på ett plan? Varje hus går att bygga i flera storlekar.</p></div></section>
<section class="ms-filter"><div class="u-inre"><h2 class="u-dold">Sortera och filtrera</h2><div class="ms-filter__knappar">{filt}</div><p class="ms-filter__info"><a href="prototyp-ny/{sajt}/hus.html" data-filter="">Rensa filter</a><span class="u-antal" role="status">Visar {len(MOD_DATA)} av {len(MOD_DATA)}</span></p></div></section>
<section class="ms-lista"><div class="u-inre"><h2 class="u-dold">Lista över resultat</h2><div class="ms-rutnat" data-u-lista>{"".join(ms_kort(sajt, d) for d in MOD_DATA)}</div></div></section>
</div>
{formular(sajt)}'''

def ms_kontakt(sajt, h1, ing, sidor):
    t = main_html('kontakt')
    steg = ''.join(f'<li><strong>{a}</strong> {b}</li>' for a, b in re.findall(r'<li>\s*<strong>(.*?)</strong>\s*<span>(.*?)</span>', t, re.S))
    sida_ = ''.join(f'<a href="prototyp-ny/{sajt}/{f}.html"{" aria-current=\"page\"" if f == "kontakt" else ""}>{n}</a>' for f, n in (('om-oss', 'Om oss'), ('fabriken', 'Vår fabrik'), ('sa-fungerar-det', 'Så fungerar det'), ('priser', 'Priser'), ('kontakt', 'Kontakta oss'), ('proffs', 'För proffs')) if f in sidor)
    return f'''<div class="ms">
<section class="ms-kontakt-topp"><div class="ms-kontakt-topp__bild"><img src="images/fabrik/laget-legohus-800.webp" alt="I fabrikshallen där husen byggs" fetchpriority="high"></div><div class="ms-kontakt-topp__text"><h1>{esc(h1)}</h1><p>{esc(ing)} Längre ner på sidan finns ett formulär som du kan fylla i.</p></div></section>
<div class="u-inre ms-med-sida"><div>
 <nav class="ms-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Start</a> › Kontakta oss</nav>
 <h2>Legohus Stockholm</h2><h3>E-post</h3><p><a href="mailto:info@legohusstockholm.se">info@legohusstockholm.se</a></p><h3>Plats</h3><p>Stockholm, Sverige</p>
 <h2>Så går det till</h2><ol class="ms-steg">{steg}</ol>
</div><nav class="ms-sidomeny" aria-label="Om Legohus">{sida_}</nav></div>
<section class="ms-gronband"><div class="u-inre"><img src="images/hus-ny/isabelle-900.webp" alt="Isabelle, illustration" loading="lazy"><div><p class="ms-etikett">Offert</p><h2>Vill du veta vad ditt hus kostar?</h2><p>Välj hus och paket, så får du en offert post för post. Du ser vad som ingår och vad som tillkommer innan du bestämmer dig.</p><a class="ms-knapp ms-knapp--ram ms-knapp--ljus" href="offert.html">Begär offert</a></div></div></section>
</div>
{formular(sajt, "Skriv till oss")}'''

# ---------- Sommarnöjen: upplägg som sommarnojen.se (granskad 2026-12-12) ----------
SN_IK = {'kok': '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 1-3 4-3 7h3v11"/>', 'wc': '<path d="M4 6h16M6 6v4a6 6 0 0 0 12 0V6M9 16l-1 5h8l-1-5"/>',
         'sang': '<path d="M3 18V7M3 13h18v5M21 13v-1a3 3 0 0 0-3-3h-7v4M6.5 11.5a1.5 1.5 0 1 0 0-.01"/>', 'loft': '<path d="M3 20h18M6 20V10l6-5 6 5v10M9 14h6M9 17h6"/>', 'bastu': '<path d="M5 21h14M7 21v-6h10v6M9 11c0-2 2-2 2-4M13 11c0-2 2-2 2-4"/>'}
def sn_rumikoner(d):
    rn = [r[0].lower() for r in d['rum']]
    sov = sum('sovrum' in r for r in rn); wc = sum('wc' in r for r in rn)
    ik = lambda n, t='', tit='': f'<li title="{tit}"><small>{t}</small><svg viewBox="0 0 24 24" aria-hidden="true">{SN_IK[n]}</svg></li>'
    return ('<ul class="snk-kort__ikoner">' + ik('kok', '', 'Kök') + ik('wc', wc or '', 'WC/bad') + ik('sang', sov or '', 'Sovrum')
            + (ik('loft', '', 'Loft') if 'loft' in rn else '') + (ik('bastu', '', 'Bastu') if 'bastu' in rn else '') + '</ul>')
def sn_ikoner(d):
    return sn_rumikoner(d)

def sn_kort(sajt, d):
    hus = dict(MODELLER)[d['fil']]
    return (f'<a class="sn-kort" href="prototyp-ny/{sajt}/{d["fil"]}.html" data-typ="{"attefall" if kategori(d) == "Attefallshus" else "fritid"}" data-tak="{tak(d)}" data-plan="{"loft" if har_loft(d) else "ett"}" data-m2="{storlek(d)}">'
            f'<img src="images/hus-ny/{hus}-900.webp" srcset="images/hus-ny/{hus}-600.webp 600w, images/hus-ny/{hus}-900.webp 900w" sizes="(max-width:620px) 100vw, 33vw" alt="{esc(d["namn"])}, {esc(d["Rum"])}, {esc(d["Byggyta"])}, illustration" loading="lazy">'
            f'<span class="sn-kort__topp"><small>{esc(kategori(d))}</small><strong>{esc(d["namn"])} {storlek(d)}</strong></span>{sn_ikoner(d)}</a>')

def sn_modell(sajt, d, hus, stil, sidor):
    fil, namn = d['fil'], d['namn']
    bygg = f'prototyp/bygg-online.html?modell={fil}'
    ingar = ''.join(f'<li><span>{i:02d}</span>{esc(r)}, {esc(y)}</li>' for i, (r, y) in enumerate(d['rum'], 1))
    plan = ''.join(f'<figure><img src="{s}" alt="{esc(a)}" loading="lazy"><figcaption>{esc(a)}</figcaption></figure>' for s, a in d['planer'])
    AR = ()  # bara sommar på sajten: huvudbilden är redan sommar, årstidsbilderna visas inte
    kort = [(f'images/{st}-1248.webp', f'images/{st}-800.webp 800w, images/{st}-1248.webp 1248w', a, t, nya_text(st)) for st, a, t in nya(hus, namn, d['Byggyta'])]
    kort += [(f'images/arstid/{hus}-{t}-1600.webp', f'images/arstid/{hus}-{t}-800.webp 800w, images/arstid/{hus}-{t}-1600.webp 1600w', f'{namn} på {o.lower()}, illustration', o, txt) for t, o, txt in AR]
    funk = ''.join(f'<figure class="sn-funk__kort"><span class="sn-funk__bild"><img src="{s_}" srcset="{ss}" sizes="(max-width:760px) 85vw, 45vw" alt="{esc(a)}" loading="lazy"><span class="u-illu">Illustration</span></span><figcaption><strong>{esc(t)}</strong>{esc(x)}</figcaption></figure>' for s_, ss, a, t, x in kort)
    pil = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
    funk_rad = f'<div class="sn-funk__rad" role="group" aria-label="Styr bilderna"><span class="sn-funk__linje"><i></i></span><span class="sn-funk__tal" aria-live="polite">01 / 01</span><button type="button" class="sn-funk__knapp" data-sf="-1" aria-label="Föregående">{pil}</button><button type="button" class="sn-funk__knapp" data-sf="1" aria-label="Nästa">{pil}</button></div>'
    funk_js = "<script>(function(){var s=document.querySelector('.sn-funk__spar');if(!s)return;var t=document.querySelector('.sn-funk__tal'),l=document.querySelector('.sn-funk__linje i');function upp(){var n=Math.max(1,Math.ceil((s.scrollWidth-4)/s.clientWidth)),m=s.scrollWidth-s.clientWidth,f=m>0?s.scrollLeft/m:0,i=Math.min(n,Math.round(f*(n-1))+1);t.textContent=String(i).padStart(2,'0')+' / '+String(n).padStart(2,'0');l.style.width=(100/n)+'%';l.style.transform='translateX('+((i-1)*100)+'%)'}document.querySelectorAll('[data-sf]').forEach(function(b){b.addEventListener('click',function(){s.scrollBy({left:+b.dataset.sf*s.clientWidth*.9,behavior:'smooth'})})});s.addEventListener('scroll',upp,{passive:true});addEventListener('resize',upp);upp()})();</script>"
    grupper = [('Funktioner', [('Typ', kategori(d)), ('Rum', d['Rum']), ('Stomme', d['material'][0][1] if d['material'] else '')]),
               ('Mått', [('Byggyta', d['Byggyta']), ('Mått', d['Mått']), ('Nockhöjd', d['Nockhöjd'])]),
               ('Arkitektur', [('Tak', {'kupa': 'Tak med kupa', 'sadel': 'Sadeltak', 'pulpet': 'Pulpettak'}.get(tak(d), '')), ('Loft', 'Ja' if har_loft(d) else 'Nej, ett plan')]),
               ('Pris', [(n, p) for n, p, _ in d['paket']])]
    samm = ''.join(f'<div class="sn-samm__grupp"><h3>{g}</h3><dl>{"".join(f"<div><dt>{esc(k)}</dt><dd>{esc(v)}</dd></div>" for k, v in rader if v)}</dl></div>' for g, rader in grupper)
    paket = ''.join(f'<div class="sn-ruta"><h3>{esc(n)}</h3><p class="sn-ruta__pris">{esc(p)}</p><ul>{"".join(f"<li>{esc(x)}</li>" for x in ing[:4])}</ul></div>' for n, p, ing in d['paket'])
    fr = ''.join(f'<details><summary>{esc(q)}</summary><p>{esc(a)}</p></details>' for q, a in d['fragor'])
    steg = [('Berätta om din tomt', 'Skriv vad du funderar på. Modell och budget behöver inte vara bestämda.'), ('Välj rätt hus', 'Jämför husen och storlekarna, eller bygg ditt eget i Bygg online.'), ('Offert post för post', 'Du ser vad som ingår och vad som tillkommer.'), ('Byggs inomhus', 'Väggar, golv och tak byggs under tak i Sverige.'), ('Montage på tomten', 'Huset levereras och monteras på din grund.')]
    steg = ''.join(f'<li><span>{i:02d}.</span><h3>{a}</h3><p>{b}</p></li>' for i, (a, b) in enumerate(steg, 1))
    return f'''<div class="sn">
<section class="sn-hjalte"><img src="images/hus-ny/{hus}-2400.webp" srcset="images/hus-ny/{hus}-900.webp 900w, images/hus-ny/{hus}-2400.webp 2400w" sizes="100vw" alt="{esc(namn)}, illustration" fetchpriority="high"><span class="u-illu">Illustration</span>
 <nav class="sn-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Hem</a> › <a href="prototyp-ny/{sajt}/hus.html">Våra hus</a> › {esc(namn)}</nav>
 <div class="sn-hjalte__namn"><small>{esc(kategori(d))}</small><h1>{esc(namn)} {storlek(d)}</h1></div></section>
<section class="u-inre sn-intro"><div><h2>{esc(namn)}, ett {esc(kategori(d).lower())} på {esc(d["Byggyta"])}</h2><p>{esc(d["text"])}</p><p class="sn-intro__pris">{esc(franpris(d))}</p></div><div><p class="sn-etikett">Vad som ingår</p><ol class="sn-ingar">{ingar}</ol></div></section>
<section class="u-inre sn-plan" id="plan-rubrik"><div class="sn-plan__topp"><h2>Planlösning</h2><a href="{bygg}">Öppna i Bygg online</a></div><div class="sn-plan__bild">{plan}</div><div class="sn-plan__knappar"><p>Gå vidare</p><a class="sn-knapp" href="{bygg}">Bygg {esc(namn)} online</a><a class="sn-knapp" href="offert.html?modell={fil}">Begär offert</a></div></section>
<section class="u-inre sn-funk" id="bilder"><div class="sn-funk__topp"><h2>Bilder på {esc(namn)}</h2>{funk_rad}</div><div class="sn-funk__spar" tabindex="0" aria-label="Bilder på {esc(namn)}">{funk}</div>{funk_js}</section>
{hv_inne(namn, hus, sajt)}
<section class="u-inre sn-samm"><h2>Sammanfattning</h2><div>{samm}</div></section>
<section class="sn-beige" id="paket"><div class="u-inre"><h2>Fyra sätt att köpa {esc(namn)}</h2><p class="sn-ingress">Välj hur mycket vi gör. Priserna är inklusive moms, leveransen prissätts efter zon.</p><div class="sn-rutor">{paket}</div><a class="sn-pil" href="prototyp-ny/{sajt}/{"priser" if "priser" in sidor else "hus"}.html">Läs mer om priserna</a></div></section>
<section class="u-inre sn-steg"><h2>Så här enkelt är det</h2><ol>{steg}</ol></section>
<section class="u-inre u-smal sn-fragor"><h2>Vanliga frågor om {esc(namn)}</h2><div class="u-fragor">{fr}</div></section>
</div>
{formular(sajt, f"Få en offert på {namn}", namn)}'''

def sn_hus(sajt, sidor):
    snabb = ''.join(f'<a href="prototyp-ny/{sajt}/hus.html?{q}" data-filter="{q}">{n}</a>' for q, n in [('', 'Alla')] + [(f'm2={n}', f'{n} kvm') for n in sorted({storlek(d) for d in MOD_DATA})] + [('typ=attefall', 'Attefallshus'), ('typ=fritid', 'Fritidshus')])
    return f'''<div class="sn" data-u-filter>
<nav class="u-inre sn-smula sn-smula--mork" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Hem</a> › Våra hus</nav>
<section class="u-inre sn-lista-topp"><h1>Våra hus byggs inomhus i Sverige, vägg för vägg. Fem modeller från 30 till 90 kvm som går att använda året runt.</h1></section>
<section class="u-inre sn-filter"><p class="sn-etikett">Filtrera genom våra snabbfilter</p><div class="sn-snabb">{snabb}</div>
 <div class="sn-filter__rad"><a class="sn-knapp" href="prototyp/bygg-online.html">Bygg ditt hus online</a><span class="u-antal" role="status">Visar {len(MOD_DATA)} hus</span></div></section>
<section class="u-inre"><h2 class="u-dold">Husen</h2><div class="sn-rutnat" data-u-lista>{"".join(sn_kort(sajt, d) for d in MOD_DATA)}</div></section>
<section class="sn-beige"><div class="u-inre"><h2>Attefallshus eller fritidshus?</h2><div class="sn-rutor sn-rutor--tva"><div class="sn-ruta"><h3>Attefallshus</h3><p>Yasmine på 30 m² kan byggas utan bygglov, med en anmälan till kommunen.</p><a class="sn-pil" href="prototyp-ny/{sajt}/{"attefallshus-regler" if "attefallshus-regler" in sidor else "hus"}.html">Reglerna för attefallshus</a></div><div class="sn-ruta"><h3>Fritidshus</h3><p>Linnéa, Isabelle, Lilly och Victoria på 40 till 90 m² kräver bygglov. I paketet med entreprenad sköter vi det.</p><a class="sn-pil" href="prototyp-ny/{sajt}/{"vad-far-jag-bygga" if "vad-far-jag-bygga" in sidor else "hus"}.html">Vad får jag bygga?</a></div></div></div></section>
</div>
{formular(sajt)}'''

def sn_kontakt(sajt, h1, ing, sidor):
    t = main_html('kontakt')
    steg = ''.join(f'<li><strong>{a}.</strong> <span class="snk-steg">{b}</span></li>' for a, b in re.findall(r'<li>\s*<strong>(.*?)</strong>\s*<span>(.*?)</span>', t, re.S))
    return f'''<div class="sn">
<section class="sn-hjalte sn-hjalte--kontakt"><img src="images/fabrik/hero-fabrik-2000.webp" alt="Fabriken där husen byggs" fetchpriority="high"><div class="sn-hjalte__ruta"><h1>{esc(h1)}</h1></div></section>
<section class="u-inre sn-tva snk-ktopp"><img src="images/fabrik/laget-legohus-800.webp" alt="I fabrikshallen där husen byggs" loading="lazy"><div><h2>Bakom varje hus står samma lilla team, från första frågan till huset på plats.</h2><p>{esc(ing)}</p><p>Vi som bygger husen läser och svarar själva. Det finns ingen växel och ingen säljorganisation emellan.</p>
 <p class="snk-foretag">Legohus</p><p class="snk-adress">Stockholm, Sverige, <a href="mailto:info@legohusstockholm.se">info@legohusstockholm.se</a></p></div></section>
<section class="u-inre snk-team snk-team--en" aria-label="Din kontakt"><article class="snk-ahmed"><img src="images/team/ahmed-ragragui-ren.webp" alt="Ahmed Ragragui" width="200" height="200" loading="lazy"><div><p class="snk-ahmed__etikett">Din kontakt</p><h3>Ahmed Ragragui</h3><p class="snk-person__roll">Grundare, över 15 år i byggbranschen</p><p>Du pratar med samma person från första frågan till huset på plats.</p><a class="sn-knapp" href="mailto:info@legohusstockholm.se">Mejla Ahmed</a></div></article></section>
<section class="sn-beige"><div class="u-inre sn-tva sn-tva--text"><div><h2>Så går det till</h2><ol class="sn-lista">{steg}</ol></div><div class="sn-rutor sn-rutor--en"><div class="sn-ruta"><h3>Vill du veta vad det kostar?</h3><p>Välj hus och paket, så får du en offert post för post.</p><a class="sn-knapp" href="offert.html">Begär offert</a></div><div class="sn-ruta"><h3>Rita huset själv</h3><p>Välj modell, storlek och tak och se huset i 3D med pris.</p><a class="sn-knapp" href="prototyp/bygg-online.html">Bygg online</a></div></div></div></section>
</div>
{formular(sajt, "Skriv till oss")}'''

# ---------- Sorselestugan: upplägg som sorselestugan.se (granskad 2026-12-12) ----------
SS_IK = {
 'bock': '<path d="m5 12 4.5 4.5L19 7"/>',
 'hus': '<path d="M3 11 12 4l9 7M5 10v10h14V10"/>',
 'tak': '<path d="M2 14 12 6l10 8"/><path d="M5 12v6h14v-6"/>',
 'matt': '<path d="M3 17 17 3l4 4L7 21z"/><path d="m7 13 2 2m1-5 2 2m1-5 2 2"/>',
 'hojd': '<path d="M12 3v18m-4-14 4-4 4 4M8 17l4 4 4-4"/>',
 'rum': '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M12 4v9h9"/>',
 'stomme': '<path d="M4 20V8l8-4 8 4v12"/><path d="M4 12h16M4 16h16"/>',
 'bil': '<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
 'order': '<path d="M6 6h15l-2 8H8L6 3H3"/><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/>',
 'ritning': '<path d="M5 3h10l4 4v14H5z"/><path d="M9 12h6M9 16h6"/>',
}
def ss_ik(n): return f'<svg viewBox="0 0 24 24" aria-hidden="true">{SS_IK[n]}</svg>'

def ss_usp():
    rad = [('bil', 'Leverans', 'Hela Sverige, pris efter zon'), ('stomme', 'Byggt inomhus', 'Väggar och tak under tak'), ('hus', 'Fyra paket', 'Från stomme till nyckelfärdigt'), ('ritning', 'Bygg online', 'Se huset i 3D med pris')]
    return '<div class="ss-usp"><div class="u-inre">' + ''.join(f'<p>{ss_ik(i)}<span><strong>{a}</strong>{b}</span></p>' for i, a, b in rad) + '</div></div>'

def ss_kort(sajt, d):
    hus = dict(MODELLER)[d['fil']]
    ing = d['paket'][0][2][:3]
    return (f'<article class="ss-kort" data-typ="{"attefall" if kategori(d) == "Attefallshus" else "fritid"}" data-tak="{tak(d)}" data-plan="{"loft" if har_loft(d) else "ett"}" data-m2="{storlek(d)}">'
            f'<a class="ss-kort__bild" href="prototyp-ny/{sajt}/{d["fil"]}.html"><img src="images/hus-ny/{hus}-600.webp" alt="{esc(d["namn"])}, illustration" loading="lazy"><span class="ss-chip">{esc(kategori(d))}</span></a>'
            f'<h3><a href="prototyp-ny/{sajt}/{d["fil"]}.html">{esc(kategori(d))} {esc(d["namn"])} {storlek(d)} kvm</a></h3>'
            f'<div class="ss-kort__ikoner"><a href="prototyp-ny/{sajt}/{d["fil"]}.html#plan-rubrik">{ss_ik("ritning")}Ritning</a><a href="prototyp/bygg-online.html?modell={d["fil"]}">{ss_ik("hus")}3D</a><a href="prototyp-ny/{sajt}/{d["fil"]}.html#paket">{ss_ik("bil")}Paket</a></div>'
            f'<p>{esc(d["Rum"])}, {esc(d["Mått"])}.</p><ul>{"".join("<li>" + ss_ik("bock") + esc(x) + "</li>" for x in ing)}</ul>'
            f'<p class="ss-kort__pris"><small>Från</small> {esc(franpris(d).replace("Från ", ""))}</p><a class="ss-knapp ss-knapp--bred" href="prototyp-ny/{sajt}/{d["fil"]}.html">Läs mer</a></article>')

def ss_modell(sajt, d, hus, stil, sidor):
    fil, namn = d['fil'], d['namn']
    bygg = f'prototyp/bygg-online.html?modell={fil}'
    AR = ()  # bara sommar på sajten: huvudbilden är redan sommar, årstidsbilderna visas inte
    tum = (f'<button type="button" aria-pressed="true" data-stor="images/hus-ny/{hus}-2400.webp" data-alt="{esc(namn)}, illustration"><img src="images/hus-ny/{hus}-600.webp" alt="" loading="lazy"></button>'
           + ''.join(f'<button type="button" aria-pressed="false" data-stor="images/{st}-1248.webp" data-alt="{esc(a)}"><img src="images/{st}-800.webp" alt="" loading="lazy"></button>' for st, a, _ in nya(hus, namn, d['Byggyta']))
           + ''.join(f'<button type="button" aria-pressed="false" data-stor="images/arstid/{hus}-{t}-1600.webp" data-alt="{esc(namn)} på {o}, illustration"><img src="images/arstid/{hus}-{t}-800.webp" alt="" loading="lazy"></button>' for t, o in AR)
           + ''.join(f'<button type="button" aria-pressed="false" data-plan data-stor="{s}" data-alt="{esc(a)}"><img src="{s}" alt="" loading="lazy"></button>' for s, a in d['planer'][:1]))
    spec = [('stomme', 'Material', d['material'][0][1] if d['material'] else ''), ('tak', 'Tak', {'kupa': 'Tak med kupa', 'sadel': 'Sadeltak', 'pulpet': 'Pulpettak'}.get(tak(d), '')), ('hojd', 'Nockhöjd', d['Nockhöjd']),
            ('matt', 'Mått', d['Mått']), ('hus', 'Byggyta', d['Byggyta']), ('rum', 'Rum', d['Rum'])]
    spec = ''.join(f'<div>{ss_ik(i)}<span><strong>{k}</strong>{esc(v)}</span></div>' for i, k, v in spec if v)
    paket = ''.join(f'<label class="ss-paket"><input type="radio" name="paket" value="{esc(n)}"{" checked" if i == 0 else ""}><span><strong>{esc(n)}</strong><small>{HV_PAKETKORT.get(n, "")}</small></span><b>{esc(p)}</b></label>' for i, (n, p, ing) in enumerate(d['paket']))
    ingar = ''.join(f'<details{" open" if i == 0 else ""}><summary>{ss_ik("bock")}{esc(n)}</summary><ul>{"".join(f"<li>{esc(x)}</li>" for x in ing)}</ul></details>' for i, (n, p, ing) in enumerate(d['paket']))
    rum = ''.join(f'<li><span>{esc(a)}</span><span>{esc(b)}</span></li>' for a, b in d['rum'])
    mat = ''.join(f'<li><span>{esc(a)}</span><span>{esc(b)}</span></li>' for a, b in d['material'])
    plan = ''.join(f'<figure><img src="{s}" alt="{esc(a)}" loading="lazy"><figcaption>{esc(a)}</figcaption></figure>' for s, a in d['planer'])
    fr = ''.join(f'<details><summary>{esc(q)}</summary><p>{esc(a)}</p></details>' for q, a in d['fragor'])
    varfor = [('stomme', 'Byggt inomhus', 'Väggar, golv och tak byggs under tak i Sverige och monteras sedan på din tomt.'), ('hus', 'Fyra sätt att köpa', 'Från prefab stomme du bygger vidare på själv till nyckelfärdigt på din grund.'), ('ritning', 'En kontakt', 'Samma person från första frågan till besiktningen.')]
    varfor = ''.join(f'<div>{ss_ik(i)}<h3>{a}</h3><p>{b}</p></div>' for i, a, b in varfor)
    lik = ''.join(ss_kort(sajt, x) for x in sorted(MOD_DATA, key=lambda x: abs(storlek(x) - storlek(d)))[1:5])
    return f'''<div class="ss">
<nav class="u-inre ss-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Hem</a> › <a href="prototyp-ny/{sajt}/hus.html">{esc(kategori(d))}</a> › <strong>{esc(namn)}</strong></nav>
<div class="u-inre ss-produkt">
 <div class="ss-produkt__vanster">
  <div class="ss-galleri"><img src="images/hus-ny/{hus}-900.webp" srcset="images/hus-ny/{hus}-900.webp 900w, images/hus-ny/{hus}-2400.webp 2400w" sizes="(max-width:980px) 100vw, 55vw" alt="{esc(namn)}, illustration" fetchpriority="high"><span class="u-illu">Illustration</span></div>
  <div class="ss-tummar" role="group" aria-label="Byt bild">{tum}</div>
  <script>(function(){{var g=document.querySelector('.ss-galleri'),st=g.querySelector('img'),chip=g.querySelector('.u-illu');document.querySelectorAll('.ss-tummar button').forEach(function(b){{b.addEventListener('click',function(){{document.querySelectorAll('.ss-tummar button').forEach(function(x){{x.setAttribute('aria-pressed',x===b)}});st.removeAttribute('srcset');st.src=b.dataset.stor;st.alt=b.dataset.alt;g.classList.toggle('ss-galleri--plan',b.hasAttribute('data-plan'));if(chip)chip.hidden=b.hasAttribute('data-plan')}})}})}})();</script>
  <p class="ss-not">Bilderna är illustrationer och kan skilja sig något från verkligheten.</p>
  <div class="ss-spec">{spec}</div>
 </div>
 <div class="ss-produkt__hoger">
  <p class="ss-lankar"><a href="#plan-rubrik">{ss_ik("ritning")}Ritningar</a><a href="#spec">{ss_ik("ritning")}Specifikation</a></p>
  <h1>{esc(kategori(d))} {esc(namn)} {storlek(d)} kvm</h1>
  <p>{esc(d["text"])}</p>
  <div class="ss-leverans"><p>Så går det till</p><ol><li>{ss_ik("order")}Offert</li><li>{ss_ik("stomme")}Byggs inomhus</li><li>{ss_ik("bil")}Montage på tomten</li></ol></div>
  <form class="ss-kop" action="offert.html" method="get"><input type="hidden" name="modell" value="{fil}"><fieldset><legend>Välj paket</legend>{paket}</fieldset><button class="ss-knapp ss-knapp--bred" type="submit">Begär offert</button><a class="ss-knapp ss-knapp--ram ss-knapp--bred" href="{bygg}">Rita och ändra i Bygg online</a></form>
  <div class="ss-drag" id="paket"><h2>Vad ingår i paketen?</h2>{ingar}</div>
  <div class="ss-drag" id="spec"><details><summary>{ss_ik("rum")}Rum och ytor</summary><ul class="u-lista">{rum}</ul></details><details><summary>{ss_ik("stomme")}Produktspecifikation</summary><ul class="u-lista">{mat}</ul></details></div>
 </div>
</div>
<section class="ss-gra" id="plan-rubrik"><div class="u-inre"><h2>Planritning</h2><div class="ss-plan">{plan}</div></div></section>
{hv_inne(namn, hus, sajt)}
<section class="u-inre ss-varfor"><h2>Varför välja Legohus?</h2><div>{varfor}</div></section>
<section class="u-inre ss-lik"><h2>Liknande hus</h2><div class="ss-rutnat">{lik}</div></section>
<section class="u-inre u-smal ss-fragor"><h2>Vanliga frågor om {esc(namn)}</h2><div class="u-fragor">{fr}</div></section>
</div>
<div class="ss-pris" aria-hidden="true"><strong>{esc(franpris(d).replace("Från ", ""))}</strong><small>inklusive moms</small></div>
<script>(function(){{var pr=document.querySelector('.ss-pris'),kop=document.querySelector('.ss-kop');if(!pr||!kop)return;
kop.querySelectorAll('input[name=paket]').forEach(function(r){{r.addEventListener('change',function(){{pr.querySelector('strong').textContent=r.closest('label').querySelector('b').textContent}})}});
if('IntersectionObserver'in window)new IntersectionObserver(function(e){{pr.classList.toggle('ss-pris--dold',e[0].isIntersecting)}},{{rootMargin:'0px 0px 200px 0px'}}).observe(kop)}})();</script>
{formular(sajt, f"Få en offert på {namn}", namn)}'''

def ss_hus(sajt, sidor):
    chips = ''.join(f'<a href="prototyp-ny/{sajt}/hus.html?{q}" data-filter="{q}">{n}</a>' for q, n in [('', 'Alla hus'), ('typ=attefall', 'Attefallshus'), ('typ=fritid', 'Fritidshus'), ('plan=loft', 'Med loft'), ('tak=pulpet', 'Pulpettak')] + [(f'm2={n}', f'{n} kvm') for n in sorted({storlek(d) for d in MOD_DATA})])
    bock = ''.join(f'<li>{ss_ik("bock")}{t}</li>' for t in ('Byggt inomhus i Sverige', 'Fyra paket, från stomme till nyckelfärdigt', 'Varje hus i flera storlekar', 'En kontakt hela vägen'))
    return f'''<div class="ss" data-u-filter>
<nav class="u-inre ss-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Hem</a> › <strong>Våra hus</strong></nav>
<section class="u-inre ss-lista-topp"><div><h1>{len(MOD_DATA)} hus, från attefallshus till fritidshus i flera storlekar</h1><p>Vi bygger fem hus från 30 till 90 kvm. Väggar, golv och tak byggs inomhus i Sverige och monteras på din tomt. Välj bara stommen och bygg vidare själv, eller låt oss göra allt.</p><ul class="ss-bockar">{bock}</ul></div><img src="images/hus-ny/isabelle-900.webp" alt="Isabelle, illustration" loading="lazy"></section>
<section class="u-inre ss-filterrad"><h2 class="u-dold">Filtrera</h2><div class="ss-chips">{chips}</div><span class="u-antal" role="status">Visar {len(MOD_DATA)} hus</span></section>
<section class="u-inre"><h2 class="u-dold">Husen</h2><div class="ss-rutnat" data-u-lista>{"".join(ss_kort(sajt, d) for d in MOD_DATA)}</div></section>
<section class="ss-gra"><div class="u-inre ss-guide"><h2>Köpguide</h2><div><h3>Attefallshus utan bygglov</h3><p>Yasmine på 30 kvm kan byggas med en anmälan till kommunen i stället för bygglov.</p><a href="prototyp-ny/{sajt}/{"attefallshus-regler" if "attefallshus-regler" in sidor else "hus"}.html">Reglerna för attefallshus</a></div><div><h3>Vad kostar ett hus?</h3><p>Priserna står på varje hus och gäller inklusive moms. Leveransen prissätts efter zon.</p><a href="prototyp-ny/{sajt}/{"priser" if "priser" in sidor else "hus"}.html">Se priserna</a></div></div></section>
</div>
{formular(sajt)}'''

def ss_kontakt(sajt, h1, ing, sidor):
    rutor = [('priser', 'Priser och paket'), ('sa-fungerar-det', 'Så fungerar det'), ('vad-far-jag-bygga', 'Vad får jag bygga?'), ('attefallshus-regler', 'Regler för attefallshus'), ('fabriken', 'Vår fabrik'), ('om-oss', 'Om oss'), ('hus', 'Alla hus'), ('proffs', 'För proffs')]
    rutor = ''.join(f'<a href="prototyp-ny/{sajt}/{f}.html">{n}</a>' for f, n in rutor if f in sidor or f == 'hus')
    return f'''<div class="ss">
<nav class="u-inre ss-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Hem</a> › <strong>Kundservice</strong></nav>
<section class="u-inre ss-kundservice"><h1>{esc(h1)}</h1><p>{esc(ing)}</p>
 <div class="ss-tva"><div><h2>Skriv till oss</h2><p>Det snabbaste sättet att få svar. Vi som bygger husen läser och svarar själva, utan växel.</p><p><strong>E-post:</strong> <a href="mailto:info@legohusstockholm.se">info@legohusstockholm.se</a><br><strong>Plats:</strong> Stockholm, Sverige</p></div>
 <div><h2>Offert</h2><p>Välj hus och paket så får du en offert post för post, med vad som ingår och vad som tillkommer.</p><a class="ss-knapp ss-knapp--ram" href="offert.html">Begär offert</a></div></div></section>
<section class="ss-gra"><div class="u-inre"><h2 class="u-dold">Mer information</h2><div class="ss-rutor">{rutor}</div></div></section>
</div>
{formular(sajt, "Skriv till oss")}'''

def kort(sajt, d, bred=False):
    hus = dict(MODELLER)[d['fil']]
    pris = franpris(d)
    return (f'<a href="prototyp-ny/{sajt}/{d["fil"]}.html" data-typ="{"attefall" if kategori(d) == "Attefallshus" else "fritid"}" data-tak="{tak(d)}" data-plan="{"loft" if har_loft(d) else "ett"}" data-m2="{storlek(d)}"{" class=\"u-bred\"" if bred else ""}>'
            f'<span class="u-kort__bild"><img src="images/hus-ny/{hus}-600.webp" srcset="images/hus-ny/{hus}-600.webp 600w, images/hus-ny/{hus}-900.webp 900w" sizes="(max-width:620px) 100vw, 50vw" alt="{esc(d["namn"])}, illustration" loading="lazy"><span class="u-kort__tagg">{esc(kategori(d))}</span></span>'
            f'<div><h3>{esc(d["namn"])}</h3><p>{esc(d["Byggyta"])} · {esc(d["Rum"])}</p><p class="pris">{esc(pris)}</p></div></a>')

FILTER = {  # vilka snabbval originalet har på sin lista
    'sorselestugan': [('', 'Alla'), ('tak=kupa', 'Tak med kupa'), ('tak=sadel', 'Sadeltak'), ('tak=pulpet', 'Pulpettak'), ('plan=loft', 'Med loft'), ('plan=ett', 'Ett plan')],
    'sommarnojen': [('', 'Alla storlekar')] + [(f'm2={n}', f'{n} m²') for n in (30, 40, 50, 70, 90)],
}
# Hur originalens listsida ser ut (granskning 2026-12-12)
HUS_UPPLAGG = {'alvsbyhus': 'grupper', 'husverket': 'grupper', 'fiskarheden': 'flikar',
               'myresjohus': 'filter', 'sommarnojen': 'stora', 'sorselestugan': 'kategori'}

def kontaktruta(sajt, extra=''):
    foto = '<img class="u-kontaktruta__foto" src="images/fabrik/laget-legohus-800.webp" alt="I fabrikshallen där husen byggs" loading="lazy">' if 'kort' in extra else ''
    return (f'<div class="u-kontaktruta{extra}">{foto}<div><span class="u-etikett">Fråga oss</span><h3>Osäker på vilket hus som passar?</h3>'
            f'<p>Berätta om tomten, så hjälper vi dig att välja. Samma kontakt hela vägen.</p></div>'
            f'<a class="u-knapp" href="prototyp-ny/{sajt}/kontakt.html">Kontakta oss</a></div>')

def hussida(sajt, sidor):
    if sajt == 'alvsbyhus': return alvsby_hus(sajt, sidor)
    if sajt == 'fiskarheden': return fh_hus(sajt, SIDOR[sajt])
    if sajt == 'husverket': return hv_hus(sajt, SIDOR[sajt])
    if sajt == 'myresjohus': return ms_hus(sajt, SIDOR[sajt])
    if sajt == 'sommarnojen': return sn_hus(sajt, SIDOR[sajt])
    if sajt == 'sorselestugan': return ss_hus(sajt, SIDOR[sajt])
    upp = HUS_UPPLAGG.get(sajt, 'filter')
    def k(d, bred=False):
        x = kort(sajt, d, bred)
        if upp == 'grupper':
            x = x.replace('</div></a>', '<span class="u-kort__mer">Mer om huset</span></div></a>')
        return x
    val = FILTER.get(sajt, [('', 'Alla hus'), ('typ=attefall', 'Attefallshus 30 m²'), ('typ=fritid', 'Fritidshus 40–90 m²')])
    chips = ''.join(f'<a href="prototyp-ny/{sajt}/hus.html{"?" + q if q else ""}" data-filter="{q}">{n}</a>' for q, n in val)
    filt = f'<div class="u-chips{" u-chips--flikar" if upp == "flikar" else ""}" data-u-filter><nav aria-label="Filtrera husen">{chips}</nav><p class="u-antal" role="status">Visar 5 hus</p></div>'
    grupper = ''
    for fil, rub, txt in (('attefallshus', 'Attefallshus', 'Ett hus på 30 m² som oftast byggs utan bygglov, efter en anmälan till kommunen.'),
                          ('fritidshus', 'Fritidshus', 'Hus på 40 till 90 m² för sommarstugan, sjötomten eller året runt.')):
        if fil in sidor:
            grupper += f'<a href="prototyp-ny/{sajt}/{fil}.html"><h3>{rub}</h3><p>{txt}</p><span>Läs mer</span></a>'
    grupper = f'<div class="u-grupper">{grupper}</div>' if grupper else ''
    ingress = '<p class="u-ingress">Fem hus på 30 till 90 m², byggda inomhus i Sverige och monterade på din tomt. Varje hus går att bygga i flera storlekar.</p>'
    topp = '<span class="u-etikett">Våra hus</span><h1>Alla hus</h1>'
    alla = lambda bred=True: ''.join(k(d, bred and i < 2) for i, d in enumerate(MOD_DATA))
    if upp == 'grupper':
        att = [d for d in MOD_DATA if kategori(d) == 'Attefallshus']; fri = [d for d in MOD_DATA if kategori(d) != 'Attefallshus']
        lista = (f'<h2 class="u-grupp-rub">Attefallshus <small>30 m²</small></h2><div class="u-kort u-kort--grupp">{"".join(k(d) for d in att)}{kontaktruta(sajt, " u-kontaktruta--kort")}</div>'
                 f'<h2 class="u-grupp-rub">Fritidshus <small>40–90 m²</small></h2><div class="u-kort u-kort--grupp u-kort--fyra">{"".join(k(d) for d in fri)}</div>')
        kropp = topp + ingress + lista + grupper
    elif upp == 'flikar':
        kropp = topp + filt + grupper + f'<div class="u-kort u-kort--hus u-kort--tva">{alla(False)}</div>'
    elif upp == 'stora':
        kropp = topp + ingress + filt + f'<div class="u-kort u-kort--hus u-kort--tva u-kort--stilla">{alla(False)}</div>'
    elif upp == 'kategori':
        bockar = '<ul class="u-tillit u-tillit--stor">' + ''.join(f'<li>{x}</li>' for x in TILLIT) + '</ul>'
        varfor = ''.join(f'<div><h3>{r}</h3><p>{t}</p></div>' for r, t in (
            ('Byggt under tak', 'Väggar, golv och tak byggs inomhus i jämn temperatur. Sedan monteras huset på din tomt.'),
            ('En kontakt hela vägen', 'Samma person från första samtalet till besiktningen.'),
            ('Offert post för post', 'Du ser vad som ingår och vad som tillkommer, innan du bestämmer dig.')))
        regler = f'<p class="u-not"><a href="prototyp-ny/{sajt}/attefallshus-regler.html">Läs om reglerna för attefallshus</a></p>' if 'attefallshus-regler' in sidor else ''
        kropp = (topp + ingress + bockar + filt + f'<div class="u-kort u-kort--hus">{alla()}</div>'
                 + f'</div></section><section class="u-sek u-sek--ton"><div class="u-inre"><h2>Därför väljer man Legohus</h2><div class="u-varfor">{varfor}</div>{regler}{grupper}')
    else:  # filter (myresjohus)
        kropp = topp + ingress + filt + f'<div class="u-kort u-kort--hus">{alla()}</div>' + kontaktruta(sajt, ' u-kontaktruta--bred') + grupper
    return (smula(sajt, "Alla hus") + '\n<section class="u-sek" style="padding-top:28px"><div class="u-inre">'
            + kropp + '</div></section>\n' + formular(sajt))


SIDOSPALT = {'fiskarheden', 'myresjohus'}
INTE_GUIDE = {'kontakt', 'om-oss', 'priser', 'integritetspolicy', 'cookies', 'villkor', 'hus', 'fabriken', 'bygg-online', 'proffs'}

def kortnamn(start, sajt, namn, h1):
    txt = re.findall(r'href="prototyp-ny/' + sajt + '/' + namn + r'\.html"[^>]*>([^<]{3,32})<', start)
    txt = [t.strip() for t in txt if t.strip()[:1].isupper() and not re.match(r'(Läs|Se |Rita|Välj|Allt om)', t.strip())]
    return html.unescape(txt[0]) if txt else (h1 if len(h1) < 36 else h1.split(' – ')[0].split(':')[0])

def relaterade(sajt, namn, info):
    g = [n for n in info if n != namn and n not in INTE_GUIDE][:3]
    if not g: return ''
    k = ''.join(f'<a href="prototyp-ny/{sajt}/{n}.html"><span class="u-etikett">Guide</span><h3>{esc(info[n][0])}</h3><p>{esc(info[n][1][:120] + ("…" if len(info[n][1]) > 120 else ""))}</p></a>' for n in g)
    return f'<section class="u-sek"><div class="u-inre"><h2>Läs också</h2><div class="u-guider">{k}</div></div></section>'

def kontaktsida(sajt, h1, ing):
    t = main_html('kontakt')
    steg = re.findall(r'<li>\s*<strong>(.*?)</strong>\s*<span>(.*?)</span>', t, re.S)
    steg = ''.join(f'<li><strong>{a}</strong><span>{b}</span></li>' for a, b in steg)
    return f'''{smula(sajt, "Kontakt")}
<div class="u-inre"><section class="u-topp u-topp--artikel"><div class="u-topp__text"><h1>{esc(h1)}</h1>{f'<p class="u-ingress">{esc(ing)}</p>' if ing else ''}</div></section></div>
<section class="u-sek" style="padding-top:8px"><div class="u-inre u-kontakt">
 <div class="u-kontakt__kort"><h2>Hör av dig direkt</h2><dl><div><dt>E-post</dt><dd><a href="mailto:info@legohusstockholm.se">info@legohusstockholm.se</a></dd></div><div><dt>Plats</dt><dd>Stockholm, Sverige</dd></div></dl>{tillit()}
  <h3>Så går det till</h3><ol class="u-steg">{steg}</ol></div>
 <div class="u-kontakt__vagar"><a href="offert.html"><strong>Begär offert</strong><span>Välj hus och paket, få en offert post för post.</span></a><a href="prototyp-ny/{sajt}/bygg-online.html"><strong>Bygg online</strong><span>Rita huset i 3D och se priset direkt.</span></a><a href="prototyp-ny/{sajt}/hus.html"><strong>Se alla hus</strong><span>Fem hus på 30 till 90 m².</span></a></div>
</div></section>
{formular(sajt, "Skriv till oss")}'''

HUSLANK = re.compile(r'<a href="([^"]+)">\s*<img ([^>]*)>\s*(.*?)<strong>(.*?)</strong>\s*<b>(.*?)</b>\s*(.*?)\s*</a>', re.S)
def snygga_kropp(kropp):
    # Rader av huslänkar (bild + text + · mellan) blir ett rutnät med kort
    def rad(m):
        kort = []
        for a in HUSLANK.finditer(m.group(0)):
            href, img, fore, namn, yta, efter = a.groups()
            delar = [x.strip() for x in re.split(r'\s{2,}', fore.strip()) if x.strip()]
            status = delar[0] if len(delar) > 1 else ''
            typ = delar[-1] if delar else ''
            img = re.sub(r'\s(width|height)="\d+"', '', img)
            kort.append(f'<a class="u-huskort" href="{href}"><span class="u-huskort__bild"><img {img}></span><span class="u-huskort__text">'
                        + (f'<span class="u-huskort__status{" u-huskort__status--ja" if status.lower().startswith("ryms") else ""}">{status}</span>' if status else '')
                        + f'<strong>{namn}</strong><span>{yta}{" · " + efter.strip() if efter.strip() else ""}</span><small>{typ}</small></span></a>')
        return f'<div class="u-husrad">{"".join(kort)}</div>'
    return re.sub(r'(?:<a href="[^"]+">\s*<img [^>]*>.*?</a>\s*(?:·\s*)?){2,}', rad, kropp, flags=re.S)

# Extra bilder i guiderna: (fil utan -storlek.webp, stor, liten, bildtext, AI-illustration?)
def _b(f, t, ai=True):
    if f.startswith('inne/'): return (f'images/{f}-1600.webp', f'images/{f}-900.webp', t, ai)
    return (f'images/{f}', f'images/{f}', t, ai)
FABRIK = lambda n, t: (f'images/fabrik/{n}-1600.webp' if os.path.exists(os.path.join(ROT, 'images', 'fabrik', f'{n}-1600.webp')) else f'images/fabrik/{n}-1200.webp', f'images/fabrik/{n}-800.webp', t, False)
EXTRA_BILDER = {
 'vad-far-jag-bygga': [_b('inne/guide-tomt', 'Mät ut huset på tomten innan du bestämmer placering'), _b('inne/yasmine-baksida', 'Ett attefallshus på 30 m² i trädgården')],
 'attefallshus-regler': [_b('inne/guide-tomt', 'Huset placeras minst 4,5 m från tomtgränsen, eller närmare om grannen godkänner'), _b('inne/yasmine-kok', 'Kök och matplats i Yasmine, 30 m²')],
 'fritidshus-bygglov': [_b('inne/guide-tomt', 'Placeringen på tomten ingår i bygglovsansökan'), ('images/inne/planeringsbordet-logga-1344.webp', 'images/inne/planeringsbordet-logga-900.webp', 'Ritningarna som följer med ansökan om bygglov', True)],
 'attefallshus-eller-friggebod': [_b('inne/guide-tomt', 'Mät ut ytan på tomten innan du väljer'), _b('inne/yasmine-sovrum', 'Ett attefallshus rymmer sovrum, kök och badrum')],
 'grund-attefallshus': [_b('inne/guide-plintgrund', 'Plintgrund, vanlig på sluttande tomt'), _b('foto/lyft-stommar.webp', 'Stommarna lyfts på plats på grunden', False)],
 'priser': [_b('inne/guide-offert', 'Offerten visar post för post vad som ingår'), FABRIK('vaggelement-stallning', 'Väggelementen inplastade inför leverans')],
 'vad-kostar-ett-attefallshus': [_b('inne/guide-offert', 'Offerten visar post för post vad som ingår'), _b('inne/yasmine-kok', 'Yasmine, 30 m², från 350 000 kr')],
 'sa-fungerar-det': [_b('inne/guide-offert', 'Planritning, offert och färgprover'), _b('foto/montor-vaggelement.webp', 'Väggelement monteras på tomten', False)],
 'attefallshus-med-bastu': [_b('inne/isabelle-bastu', 'Bastun i Isabelle'), _b('inne/isabelle-badrum', 'Badrummet med dörr till bastun')],
 'attefallshus-50-kvm': [_b('inne/isabelle-kok', 'Allrummet i Isabelle, 50 m², med loft'), _b('inne/isabelle-sovrum', 'Sovrummet i Isabelle')],
 'hyra-ut-attefallshus': [_b('inne/yasmine-sovrum', 'Ett eget sovrum för gästen'), _b('inne/yasmine-badrum', 'Eget badrum med dusch och tvättmaskin')],
 'bo-i-attefallshus-aret-runt': [_b('inne/isabelle-kok', 'Vedkaminen värmer allrummet'), _b('inne/isabelle-baksida', 'Isabelle en sommarkväll')],
 'prefab-hus-modulhus': [FABRIK('vaggstommar', 'Färdiga väggstommar i fabriken'), _b('foto/lyft-modul.webp', 'Ett färdigt element lyfts på plats', False)],
 'attefallshus-stockholm': [_b('inne/yasmine-baksida', 'Yasmine, 30 m², i en trädgård'), _b('inne/yasmine-kok', 'Kök och matplats i Yasmine')],
 'attefallshus': [_b('inne/yasmine-kok', 'Kök och matplats i Yasmine, 30 m²'), _b('inne/yasmine-baksida', 'Altanen på baksidan')],
 'fritidshus': [_b('inne/victoria-kok', 'Allrummet i Victoria, 90 m²'), _b('inne/linnea-baksida', 'Linnéa vid sjön')],
}
def bildrad(namn):
    b = EXTRA_BILDER.get(namn)
    if not b: return ''
    fig = ''.join(f'<figure{" class=\"u-bildrad__ai\"" if ai else ""}><img src="{stor}" srcset="{liten} 900w, {stor} 1600w" sizes="(max-width:700px) 100vw, 400px" alt="{esc(t)}{", illustration" if ai else ""}" loading="lazy"><figcaption>{esc(t)}</figcaption></figure>' for stor, liten, t, ai in b)
    return f'<div class="u-bildrad">{fig}</div>'
def med_bilder(namn, kropp):
    rad = bildrad(namn)
    if not rad: return kropp
    h = [m.start() for m in re.finditer(r'<h2[ >]', kropp)]
    i = h[1] if len(h) > 1 else (h[0] if h else len(kropp))
    return kropp[:i] + rad + kropp[i:]

def sn_omoss(sajt, h1, ing, info):
    """Om oss som sommarnojen.se/om-sommarnojen (granskad 2026-12-13): stor bild, beige ruta med bild till vänster, text och 'i korthet' till höger."""
    pil = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>'
    L = lambda f: f'prototyp-ny/{sajt}/{f}.html'
    rader = ''.join(f'<p><b>{a}:</b> {b}</p>' for a, b in (
        ('Husen', 'Attefallshus på 30 m² och fritidshus på 40–90 m², fem modeller med ett till tre sovrum'),
        ('Tillverkning', 'Varje hus byggs inomhus i Sverige, i jämn temperatur'),
        ('Kontakt', 'En kontakt, från första samtalet till besiktningen'),
        ('Offert', 'Post för post, så du ser vad som ingår och vad som tillkommer'),
        ('Plats', 'Stockholm, Sverige'),
        ('E-post', '<a href="mailto:info@legohusstockholm.se">info@legohusstockholm.se</a>')))
    return f"""<div class="sn snk">
<section class="sn-hjalte"><img src="images/inne/linnea-baksida-1600.webp" srcset="images/inne/linnea-baksida-900.webp 900w, images/inne/linnea-baksida-1600.webp 1600w" sizes="100vw" alt="Linnéa med altan, illustration" fetchpriority="high"><span class="u-illu">Illustration</span>
 <div class="sn-hjalte__namn snk-hjalte"><h1>Om Legohus</h1></div></section>
<section class="sn-beige snk-om"><div class="u-inre sn-tva snk-par"><img src="images/fabrik/laget-legohus-1200.webp" alt="Legohus personal i fabrikshallen" loading="lazy"><div>
 <h2 class="snk-om__rub">Ett litet hus ska kännas generöst i vardagen. Det är utgångspunkten för allt vi gör.</h2>
 <p class="snk-om__ingress">{esc(ing)}</p>
 <p>Vi tror att ett litet hus ska kännas generöst i vardagen. Därför utgår vi från platsen, människorna och livet som ska rymmas där, och låter varje detalj ha en tydlig funktion.</p>
 <p>Vi ritar inte ett hus och letar sedan efter en tomt. Vi börjar i platsen: väderstreck, utsikt, hur marken lutar och var solen står när du faktiskt är där. Samma modell blir olika hus beroende på var den hamnar.</p>
 <p>Varje hus börjar som reglar och skivor i vår produktion och slutar på en tomt. Eftersom husen byggs här i Sverige kan vi följa varje moment på nära håll – det ger kortare beslutsvägar, jämnare kvalitet och bättre kontroll.</p>
 <p>Du når oss direkt – utan växel och utan säljorganisation emellan. Det betyder att den du pratar med i första samtalet är samma person som följer ditt hus hela vägen. Du vet vem du pratar med, och vi vet vad vi har lovat.</p>
 <div class="snk-korthet"><h3>Legohus i korthet</h3>{rader}<p><a href="{L('fabriken')}">Vår fabrik</a> · <a href="{L('sa-fungerar-det')}">Så fungerar det</a> · <a href="{L('hus')}">Våra hus</a></p></div>
 <a class="sn-knapp snk-om__knapp" href="{L('kontakt')}">Kontakta oss {pil}</a>
</div></div></section>
</div>
{relaterade(sajt, 'om-oss', info)}
{formular(sajt, 'Låt oss börja med din plats')}"""

def alvsby_omoss(sajt, h1, ing, info):
    """Om oss i samma upplägg som alvsbyhus.se/om-alvsbyhus/: centrerat huvud, text till vänster, grå länkpanel till höger."""
    sidor = SIDOR.get(sajt, set())
    lankar = ''.join(f'<li><a href="prototyp-ny/{sajt}/{f}.html">{t}</a></li>' for f, t in (('sa-fungerar-det', 'Så fungerar det'), ('fabriken', 'Vår fabrik'), ('hus', 'Våra hus'), ('priser', 'Priser'), ('proffs', 'För proffs'), ('kontakt', 'Kontakta oss')) if f in sidor or f in ('hus', 'fabriken'))
    siffror = ''.join(f'<div><b>{a}</b><span>{b}</span></div>' for a, b in (('5', 'husmodeller, attefallshus på 30 m² eller fritidshus på 40–90 m²'), ('30–90 m²', 'i våra fem modeller, med ett till tre sovrum'), ('1', 'kontakt, från första samtalet till besiktningen'), ('Under tak', 'varje hus byggs inomhus i Sverige, i jämn temperatur')))
    tre = ''.join(f'<article><img src="{b}" alt="{a}" loading="lazy"><h3>{t}</h3><p>{x}</p></article>' for t, b, a, x in (
        ('Platsen först', 'images/inne/guide-tomt-900.webp', 'Ett hus mäts ut på en tomt, illustration', 'Vi ritar inte ett hus och letar sedan efter en tomt. Vi börjar i platsen: väderstreck, utsikt, hur marken lutar och var solen står när du faktiskt är där. Samma modell blir olika hus beroende på var den hamnar.'),
        ('Varje kvadrat räknas', 'images/inne/yasmine-kok-900.webp', 'Kök och matplats i Yasmine, illustration', 'Ett litet hus ska kännas generöst i vardagen. Det handlar mindre om antal kvadratmeter och mer om var väggarna står, var ljuset kommer in och vad man ser när man kommer in genom dörren.'),
        ('Material som får leva', 'images/fabrik/stommar-legohus-800.webp', 'Väggstommar i trä i fabriken', 'Vi väljer naturliga material som åldras vackert i stället för ytskikt som ska bytas. Trä som gråar jämnt, beslag som håller, detaljer som ser bättre ut om tio år än dagen de monterades.')))
    return f"""{smula(sajt, 'Om oss')}
<section class="ao-huvud"><div class="u-inre"><h1>{esc(h1)}</h1><p class="u-ingress">{esc(ing)}</p></div></section>
<section class="ao"><div class="u-inre ao-rad"><div class="ao-text">
<h2>Mindre yta. Mer att leva i.</h2>
<p>Vi tror att ett litet hus ska kännas generöst i vardagen. Därför utgår vi från platsen, människorna och livet som ska rymmas där, och låter varje detalj ha en tydlig funktion.</p>
<div class="ao-siffror">{siffror}</div>
<div class="ao-tre">{tre}</div>
<div class="ao-ruta"><img src="images/fabrik/fasad-bred-900.webp" alt="Legohus fabrik i sommarsol" loading="lazy"><div><p class="u-etikett">Bakom varje hus</p><h2>Från verkstad till tomt.</h2><p>Varje hus börjar som reglar och skivor i vår produktion och slutar på en tomt. Eftersom husen byggs här i Sverige kan vi följa varje moment på nära håll – det ger kortare beslutsvägar, jämnare kvalitet och bättre kontroll.</p><ol class="ao-steg"><li>Tillverkning under tak</li><li>Leverans och montage</li><li>Besiktning tillsammans</li></ol></div></div>
<div class="ao-vilka"><img src="images/fabrik/laget-legohus-800.webp" alt="Legohus personal i fabrikshallen" loading="lazy"><div><p class="u-etikett">Vilka vi är</p><h2>Ett litet företag. Raka svar.</h2><p>Du når oss direkt – utan växel och utan säljorganisation emellan.</p><p>Det betyder att den du pratar med i första samtalet är samma person som följer ditt hus hela vägen. Du vet vem du pratar med, och vi vet vad vi har lovat.</p></div></div>
</div>
<aside class="ao-panel"><nav aria-label="Om Legohus"><p>Om Legohus</p><ul>{lankar}</ul></nav><div class="ao-kontakt"><p>Frågor?</p><a href="mailto:info@legohusstockholm.se">info@legohusstockholm.se</a><a class="iv-knapp iv-knapp--fylld" href="prototyp-ny/{sajt}/kontakt.html">Kontakta oss</a></div></aside>
</div></section>
{relaterade(sajt, 'om-oss', info)}
{formular(sajt, 'Låt oss börja med din plats')}"""

def hv_priser(sajt, h1, ing, kropp, info):
    """Husverket: renare prissida i husverket.se-stil (2026-12-13): brödsmulor, rubrik till vänster med bild i kort, vita kort på vit botten."""
    t = prissida(sajt, h1, ing, kropp, info)
    i = t.index('<section class="ao-huvud">'); j = t.index('</section>', i) + len('</section>')
    topp = f"""<div class="u-inre">{hv_smula(sajt, 'Priser och paket')}</div>
<section class="u-inre hvk-topp"><h1>Priser och paket</h1><div class="hvk-topp__rad"><div class="hvk-topp__text">
<h2>{esc(h1)}</h2><p>{esc(ing)}</p><div class="hv-knappar"><a class="hv-knapp" href="prototyp-ny/{sajt}/offert.html">Begär offert</a><a class="hv-knapp hv-knapp--ram" href="prototyp-ny/{sajt}/bygg-online.html">Se priset i Bygg online</a></div>
</div><figure class="hvk-topp__bild"><span class="hvr-bild"><img src="images/inne/planeringsbordet-logga-900.webp" alt="Planeringsbord med tomtskiss, ritning och Legohus-pärm, illustration" fetchpriority="high"><span class="u-illu">Illustration</span></span></figure></div></section>"""
    fore = re.sub(r'<nav class="u-smula".*?</nav>', '', t[:i], flags=re.S)
    return '<div class="hv hvp">' + fore + topp + t[j:].replace('{formular', '') + '</div>'

def prissida(sajt, h1, ing, kropp, info):
    kort = ''
    for d in MOD_DATA:
        hus = dict(MODELLER)[d['fil']]
        rader = ''.join(f'<li><span>{esc(n)}</span><b>{esc(pr.replace("Pris på förfrågan", "På förfrågan"))}</b></li>' for n, pr, _ in d['paket'])
        kort += (f'<article class="pr-kort"><a class="pr-kort__bild" href="prototyp-ny/{sajt}/{d["fil"]}.html"><img src="images/hus-ny/{hus}-600.webp" alt="{esc(d["namn"])}, illustration" loading="lazy"></a>'
                 f'<div class="pr-kort__text"><h3>{esc(d["namn"])}</h3><p>{esc(d["Byggyta"])} · {esc(kategori(d))}</p><ul>{rader}</ul>'
                 f'<a class="u-knapp u-knapp--ram" href="prototyp-ny/{sajt}/{d["fil"]}.html#paket">Se vad som ingår</a></div></article>')
    FEM = [('Storleken', 'Den enskilt största posten. Priset per kvadratmeter sjunker något med större hus, men totalen stiger.'), ('Planlösningen', 'Fler väggar, fler våtrum och fler öppningar kostar mer än en öppen yta.'), ('Nivån på material', 'Kök, badrum och ytskikt är där spannet mellan lägsta och högsta nivå är störst.'), ('Tomten', 'Lutning, mark och framkomlighet för lastbil och kranbil avgör både grund och montage.'), ('Avståndet', 'Transporten är en verklig kostnad, och den växer med milen.')]
    fem = ''.join(f'<li><span>{i}</span><h3>{a}</h3><p>{b}</p></li>' for i, (a, b) in enumerate(FEM, 1))
    TRE = [('Första samtalet', 'Du berättar om tomten och vad huset ska användas till. Du behöver inte ha bestämt modell eller budget.'), ('Val av modell', 'Vi går igenom modellerna som passar tomten och vad som behöver anpassas.'), ('Offert post för post', 'Det står vad som ingår och vad som tillkommer, innan du bestämmer dig.')]
    tre = ''.join(f'<li><span>{i:02d}</span><h3>{a}</h3><p>{b}</p></li>' for i, (a, b) in enumerate(TRE, 1))
    fr = ''.join(re.findall(r'<details\b.*?</details>', kropp, re.S))
    return f"""{smula(sajt, 'Priser och paket')}
<section class="ao-huvud"><div class="u-inre"><p class="u-etikett">Priser och paket</p><h1>{esc(h1)}</h1><p class="u-ingress">{esc(ing)}</p><div class="pf-knappar pr-mitt"><a class="u-knapp" href="offert.html">Begär offert</a><a class="u-knapp u-knapp--ram" href="prototyp/bygg-online.html">Se priset i Bygg online</a></div></div></section>
<section class="u-sek pf-sek pf-sek--ton"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">Paketpriser</p><h2>Fyra paket, <em>fem hus.</em></h2><p>Varje hus finns som prefab stomme, klimatskal, nyckelfärdig modul och nyckelfärdig modul med entreprenad. På husets sida ser du vad som ingår i varje paket.</p></div><div class="pr-rad">{kort}</div><p class="pr-not">Priserna gäller inkl. moms. Leverans till tomten tillkommer enligt zon. Nyckelfärdig modul + entreprenad: slutpriset fastställs efter platsbesök och offert.</p></div></section>
<section class="u-sek pf-sek"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">Vad som styr priset</p><h2>Fem saker som styr priset.</h2></div><ol class="pr-fem">{fem}</ol></div></section>
<section class="u-sek pf-sek pf-sek--ton"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">När du får ett pris</p><h2>Tre steg till en offert.</h2></div><ol class="pf-steg pr-tre">{tre}</ol><div class="pf-knappar pr-mitt"><a class="u-knapp" href="prototyp-ny/{sajt}/kontakt.html">Begär offert</a><a class="u-knapp u-knapp--ram" href="prototyp-ny/{sajt}/vad-far-jag-bygga.html">Vad får jag bygga?</a></div></div></section>
{f'<section class="u-sek pf-sek"><div class="u-inre u-smal"><div class="pf-huvud"><p class="u-etikett">Frågor och svar</p><h2>Vanliga frågor om priset.</h2></div><div class="u-fragor">{fr}</div></div></section>' if fr else ''}
{relaterade(sajt, 'priser', info)}
{formular(sajt, 'Vill du ha ett exakt pris?')}"""

def sn_tomt(sajt, h1, ing, info):
    """Vad får jag bygga som sommarnojen.se/bygglovsfria-hus (granskad 2026-12-13): bild med rubrik, bild + text med reglerna, tomtkollen, husen."""
    t = tomtsida(sajt, h1, ing, info)
    def lista(x): return '<ul class="snk-lista">' + ''.join(f'<li>{i}</li>' for i in x) + '</ul>'
    pil = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>'
    topp = f"""<div class="sn snk">
<section class="sn-hjalte"><img src="images/hus-ny/yasmine-2400.webp" srcset="images/hus-ny/yasmine-900.webp 900w, images/hus-ny/yasmine-2400.webp 2400w" sizes="100vw" alt="Yasmine, 30 m², illustration" fetchpriority="high"><span class="u-illu">Illustration</span>
 <div class="sn-hjalte__namn snk-hjalte"><h1>{esc(h1)}</h1><p>Fem frågor om tomten, sedan ser du vad som ryms.</p></div></section>
<section class="u-inre sn-tva snk-par snk-vf"><img src="images/inne/yasmine-kok-1600.webp" alt="Kök och matplats i Yasmine, illustration" loading="lazy"><div>
<h2>Attefallshus utan bygglov – upp till 30 m² inom detaljplan</h2>
<p class="snk-om__ingress">{esc(ing)}</p>
<h3 class="snk-under">Regler för attefallshus – snabb överblick</h3>
<p class="snk-etikett">Inom detaljplan</p>{lista(('Högst 30 m² byggnadsarea per hus', 'Alla lovfria komplementbyggnader högst 45 m² tillsammans', 'Nockhöjd högst 4,0 meter'))}
<p class="snk-etikett">Utanför detaljplan</p>{lista(('Högst 50 m² byggnadsarea per hus', 'Alla lovfria komplementbyggnader högst 65 m² tillsammans', 'Nockhöjd högst 4,5 meter'))}
<p class="snk-etikett">Bra att veta</p>{lista(('Minst 4,5 meter till tomtgränsen, eller närmare med grannens skriftliga medgivande.', 'Vatten, avlopp, ventilation eller eldstad kräver ändå en anmälan till kommunen, för installationerna.', 'Detaljplanen, kulturvärden och riksintressen kan göra att bygglov krävs.'))}
<a class="sn-knapp" href="prototyp-ny/{sajt}/vad-far-jag-bygga.html#rakna">Räkna på din tomt {pil}</a>
</div></section>
</div>
"""
    t = re.sub(r'^.*?<section class="ao-huvud">.*?</section>\n', topp, t, count=1, flags=re.S)
    return t.replace('<section class="u-sek pf-sek pf-sek--ton" id="rakna">', '<section class="u-sek pf-sek pf-sek--ton snk-rakna" id="rakna"><div class="u-inre snk-rakna__rub"><h2>Vad får du bygga på din tomt?</h2><p>Svara på fem frågor. Svaret till höger ändras direkt.</p></div>', 1)

def tomtsida(sajt, h1, ing, info):
    """Vad får jag bygga: tomtkollen från prototyp/vad-far-jag-bygga.html, symmetriskt upplagd."""
    def val(namn, alt):
        return '<div class="tk-val">' + ''.join(f'<label><input type="radio" name="{namn}" value="{v}"{" checked" if i == 0 else ""}><span>{t}</span></label>' for i, (v, t) in enumerate(alt)) + '</div>'
    fr = [
        ('Finns det redan ett bostadshus på tomten (villa, parhus, radhus eller fritidshus)?', '<p>Ett attefallshus är en komplementbyggnad och får bara byggas på en tomt där det redan står ett bostadshus.</p>' + val('bostad', (('ja', 'Ja'), ('nej', 'Nej')))),
        ('Ligger tomten inom detaljplan?', '<p>Det syns i kommunens karta över detaljplaner, eller fråga bygglovsenheten. Är du osäker räknar vi med det strängare.</p>' + val('plan', (('inom', 'Inom detaljplan'), ('utanfor', 'Utanför detaljplan'), ('vetej', 'Vet inte')))),
        ('Hur mycket komplementbyggnad finns redan på tomten?', '<p>Attefallshus, friggebodar och andra lovbefriade byggnader, sammanlagt.</p><label class="s-reglage tk-reglage"><span>Befintligt på tomten</span><output data-ut="befintligt">0 m²</output><input type="range" name="befintligt" min="0" max="65" step="1" value="0"></label>'),
        ('Hur nära tomtgränsen ska huset stå?', val('grans', (('langt', '4,5 m eller mer'), ('medgivande', 'Närmare, grannen har sagt ja'), ('nara', 'Närmare, utan medgivande')))),
        ('Ska huset ha kök, badrum eller eldstad?', val('bo', (('ja', 'Ja, det ska gå att bo i'), ('nej', 'Nej, gäststuga, kontor eller förråd')))),
        ('Ligger tomten nära vatten?', val('vatten', (('nej', 'Nej'), ('ja', 'Ja, inom 100 m från stranden'), ('vetej', 'Vet inte')))),
    ]
    fragor = ''.join(f'<fieldset><legend><span>{i:02d}</span>{q}</legend>{x}</fieldset>' for i, (q, x) in enumerate(fr, 1))
    kort = ''
    for d in MOD_DATA:
        hus = dict(MODELLER)[d['fil']]
        kort += (f'<a class="tk-hus" data-m2="{storlek(d)}" href="prototyp-ny/{sajt}/{d["fil"]}.html"><span class="tk-hus__bild"><img src="images/hus-ny/{hus}-600.webp" alt="{esc(d["namn"])}, illustration" loading="lazy"><em data-st>Kräver bygglov</em></span>'
                 f'<span class="tk-hus__text"><strong>{esc(d["namn"])}</strong><span>{esc(d["Byggyta"])} · {esc(kategori(d))}</span></span></a>')
    mark = ''.join(f'<li>{x}</li>' for x in ('Jordart: berg, lera, sand eller morän', 'Vatten i marken: hur fort regnet sjunker undan', 'Djup till berg: ungefär hur långt ned berget ligger', 'Ledningar finns inte i öppna kartor, fråga gratis via Ledningskollen'))
    return f"""{smula(sajt, 'Vad får jag bygga?')}
<section class="ao-huvud"><div class="u-inre"><p class="u-etikett">Verktyg · 6 frågor</p><h1>{esc(h1)}</h1><p class="u-ingress">{esc(ing)}</p><div class="pf-knappar pr-mitt"><a class="u-knapp" href="prototyp-ny/{sajt}/vad-far-jag-bygga.html#rakna">Börja räkna</a><a class="u-knapp u-knapp--ram" href="prototyp-ny/{sajt}/vad-far-jag-bygga.html#marken">Kolla marken</a></div></div></section>
<section class="u-sek pf-sek pf-sek--ton" id="rakna"><div class="u-inre tk" data-kollen>
<form class="tk-fragor" aria-label="Frågor om tomten">{fragor}</form>
<aside class="tk-svar" aria-live="polite"><p class="u-etikett" data-r="plan">Inom detaljplan</p><div class="tk-tal"><div><span>Största nya hus</span><strong data-r="yta">30 m²</strong></div><div><span>Högsta nockhöjd</span><strong data-r="hojd">4,0 m</strong></div></div><ul class="tk-punkter" data-r="punkter"></ul><p class="tk-husrad" data-r="hus"></p><p class="tk-notis">Vägledning, inte ett beslut. Detaljplanen och kommunen har sista ordet. Måtten är kontrollerade den 2 oktober 2026 mot Boverkets vägledning.</p>{'<a class="iv-hk__mer" href="prototyp-ny/' + sajt + '/attefallshus-regler.html">Läs guiden om reglerna</a>' if 'attefallshus-regler' in SIDOR.get(sajt, set()) else ''}</aside>
</div></section>
<section class="u-sek pf-sek"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">Hus som ryms</p><h2>Våra fem hus.</h2><p>Större storlekar än 30 m² kräver bygglov inom detaljplan. Märkningen följer dina svar ovan.</p></div><div class="tk-husen">{kort}</div><p class="pr-not">Alla fem husen finns också som attefallshus på 30 m². Med bygglov kan det bli större, se <a href="prototyp-ny/{sajt}/fritidshus.html">fritidshusen</a>.</p></div></section>
<section class="u-sek pf-sek pf-sek--ton" id="marken"><div class="u-inre pf-varfor"><figure class="pf-varfor__bild"><img src="images/foto/dronare-bygget.webp" alt="Byggarbetsplats sedd från ovan" loading="lazy"></figure><div><p class="u-etikett">Kolla din mark</p><h2>Vad finns under gräset?</h2><p>Det som ligger under marken avgör grunden och markarbetet, och det är det som oftast överraskar. Med tomtens adress hämtar markkollen vad Sveriges geologiska undersökning (SGU) vet om marken just där.</p><ul class="pf-lista">{mark}</ul><div class="pf-knappar"><a class="u-knapp" href="vad-far-jag-bygga.html#kolla-marken">Öppna markkollen</a></div></div></div></section>
{relaterade(sajt, 'vad-far-jag-bygga', info)}
{formular(sajt, 'Frågor om ditt bygge?')}
<script src="prototyp/verktyg.js?v=2"></script>
<script>/* Första frågan: utan bostadshus på tomten går attefallshus inte, men bygglov går att söka */(function(){{var f=document.querySelector('.tk-fragor'),k=document.querySelector('[data-kollen]');if(!f||!k)return;function r(n){{return k.querySelector('[data-r="'+n+'"]')}}function b(){{if(new FormData(f).get('bostad')!=='nej')return;r('yta').textContent='0 m²';r('punkter').innerHTML='<li class="is-nej">Utan bostadshus på tomten går det inte att bygga attefallshus.</li><li class="is-obs">Du kan söka bygglov för huset i stället.</li>';r('hus').textContent='Attefallshus går inte utan ett bostadshus på tomten. Med bygglov kan du bygga något av våra hus.'}}f.addEventListener('input',function(){{setTimeout(b,0)}});addEventListener('load',b)}})();</script>
<script>(function(){{var f=document.querySelector('.tk-fragor');if(!f)return;function m(){{var y=parseInt((document.querySelector('[data-r="yta"]')||{{}}).textContent)||0,n=new FormData(f).get('grans')==='nara';document.querySelectorAll('.tk-hus').forEach(function(a){{var ok=!n&&+a.dataset.m2<=y;a.classList.toggle('is-ja',ok);a.querySelector('[data-st]').textContent=ok?'Ryms utan bygglov':'Kräver bygglov'}})}}f.addEventListener('input',function(){{setTimeout(m,0)}});m()}})();</script>"""

def sn_gang(sajt, h1, ing, info):
    """Så går det till som sommarnojen.se/sa-gar-det-till (granskad 2026-12-13): bild med rubrikruta, intro, rutnät med våra sidor, sedan stegen."""
    pil = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>'
    sidor = SIDOR.get(sajt, set())
    K = [('fabriken', 'images/fabrik/hallen-legohus-800.webp', 'Fabrikshallen där husen byggs', 'Vår fabrik', 'Husen byggs inomhus i Sverige', False),
         ('hus', 'images/hus-ny/isabelle-900.webp', 'Isabelle, 50 m²', 'Våra hus', 'Fem modeller från 30 till 90 kvm', True),
         ('priser', 'images/inne/guide-offert-900.webp', 'Planritning och offert', 'Priser', 'Fyra paket, offert post för post', True),
         ('vad-far-jag-bygga', 'images/inne/guide-tomt-900.webp', 'Ett hus mäts ut på en tomt', 'Vad får jag bygga?', 'Vad som gäller för din tomt', True),
         ('fritidshus-bygglov', 'images/hus-ny/victoria-900.webp', 'Victoria, 90 m²', 'Bygglov', 'När fritidshuset kräver bygglov', True),
         ('grund-attefallshus', 'images/inne/guide-plintgrund-900.webp', 'Plintgrund', 'Grund', 'Platta eller plintar', True),
         ('bygg-online', 'images/hus-ny/lilly-900.webp', 'Lilly, 70 m²', 'Bygg online', 'Se huset i 3D med pris', True),
         ('proffs', 'images/fabrik/stommar-legohus-800.webp', 'Väggstommar i fabriken', 'För proffs', 'Byggelement tillverkade under tak', False),
         ('kontakt', 'images/fabrik/hero-fabrik-1200.webp', 'Fabriken där husen byggs', 'Kontakta oss', 'En kontakt hela vägen', False)]
    rut = ''.join(f'<a class="sng-kort" href="prototyp-ny/{sajt}/{f}.html"><span class="sng-kort__bild"><img src="{b}" alt="{a}" loading="lazy">{"<span class=\"u-illu\">Illustration</span>" if il else ""}</span><h3>{t}</h3><span class="sng-kort__lank">{u}{pil}</span></a>' for f, b, a, t, u, il in K if f in sidor or f in ('hus', 'bygg-online'))
    steg = re.findall(r'<span class="sg-nr">(\d+)</span><span class="sg-vem[^"]*">([^<]+)</span></div><h3>([^<]+)</h3><p>([^<]+)</p>', gangsida(sajt, h1, ing, info))
    sl = ''.join(f'<li><span class="sng-nr">{n}</span><div><h3>{t}</h3><p class="sng-vem">{v}</p><p>{d}</p></div></li>' for n, v, t, d in steg)
    return f"""<div class="sn snk">
<section class="sn-hjalte"><img src="images/inne/planeringsbordet-logga-1344.webp" srcset="images/inne/planeringsbordet-logga-900.webp 900w, images/inne/planeringsbordet-logga-1344.webp 1344w" sizes="100vw" alt="Planritning, offert och färgprover, illustration" fetchpriority="high"><span class="u-illu">Illustration</span>
 <div class="sn-hjalte__ruta"><h1>Så går det till</h1></div></section>
<section class="u-inre sng-intro"><h2>Från plats till färdigt hus</h2><p>{esc(ing)}</p><p>Huset byggs inomhus i Sverige, i jämn temperatur och fukt, och monteras på din tomt. Du har samma kontakt hela vägen, från första samtalet till slutbesiktningen.</p></section>
<section class="u-inre sng-rut">{rut}</section>
<section class="sn-beige sng-steg"><div class="u-inre"><h2>Steg för steg</h2><p class="sng-steg__ingress">Sju steg i tre skeden. I varje steg står det vem som gör vad.</p><ol>{sl}</ol><a class="sn-knapp" href="prototyp-ny/{sajt}/kontakt.html">Boka första samtalet {pil}</a></div></section>
</div>
{relaterade(sajt, 'sa-fungerar-det', info)}
{formular(sajt, 'Kontakta oss så berättar vi gärna mer!')}"""

def gangsida(sajt, h1, ing, info):
    """Så fungerar det: sju steg i tre skeden, symmetriskt."""
    SKEDEN = [
        ('Skede 1 · Steg 01–03', 'Innan bygget', 'Vi ritar, räknar och tar fram underlaget. Du är byggherre och lämnar in till kommunen. Vi säger vad som ska med.', 'images/inne/planeringsbordet-logga-900.webp', 'Planeringsbord med tomtskiss och ritning, illustration', [
            ('Tillsammans', 'Första samtalet', 'Du berättar om tomten, hur huset ska användas och ungefär när du vill vara i gång. Vi säger vad som är möjligt och vad som inte är det.'),
            ('Tillsammans', 'Modell och anpassning', 'Vi går igenom modellerna och gör de anpassningar som betyder något för just din plats. Du får en offert där det står vad som ingår och vad som tillkommer.'),
            ('Du lämnar in', 'Bygglov eller anmälan', 'Mindre komplementhus behöver sedan december 2025 varken bygglov eller anmälan för själva byggnaden, men installationerna anmäls ändå. Övriga hus kräver bygglov. Vi tar fram ritningar och underlag, men det är du som är byggherre och lämnar in till din kommun.')]),
        ('Skede 2 · Steg 04–05', 'Medan huset byggs', 'Huset växer fram inomhus, i jämn temperatur. Under tiden gör du marken klar, så att allt är redo när huset kommer.', 'images/fabrik/vaggar-legohus-1600.webp', 'Väggelement byggs på bord i fabriken', [
            ('Vi', 'Tillverkning', 'Huset byggs i Sverige, under tak. Väggar, golv och tak monteras i jämn temperatur och fuktnivå i stället för ute i väder och vind.'),
            ('Du ordnar', 'Grund och anslutningar', 'Grunden ska vara gjuten och el, vatten och avlopp framdragna innan huset kommer, om du inte valt paketet med entreprenad. Vi säger vad som krävs och när det ska vara klart, så att ingen behöver stå och vänta.')]),
        ('Skede 3 · Steg 06–07', 'På plats', 'Huset kommer på lastbil och monteras. Sedan går vi igenom det tillsammans, rum för rum.', 'images/foto/montor-vaggelement.webp', 'Väggelement monteras på tomten', [
            ('Vi', 'Leverans och montage', 'Huset transporteras till tomten och monteras. Framkomlighet för lastbil och kranbil är det vanligaste som behöver lösas i förväg.'),
            ('Tillsammans', 'Slutbesiktning', 'Genomgång av huset, punktlista på det som ska rättas, och överlämning. Du har haft samma kontakt hela vägen och vet vem du pratar med.')]),
    ]
    nr = 0; delar = ''
    for k, (et, rub, txt, bild, alt, steg) in enumerate(SKEDEN):
        kort = ''
        for vem, t, d in steg:
            nr += 1
            kort += f'<article class="sg-steg"><div class="sg-steg__topp"><span class="sg-nr">{nr:02d}</span><span class="sg-vem sg-vem--{"du" if vem.startswith("Du") else "vi" if vem == "Vi" else "ihop"}">{vem}</span></div><h3>{t}</h3><p>{d}</p></article>'
        ton = ' pf-sek--ton' if k % 2 == 0 else ''
        delar += (f'<section class="u-sek pf-sek{ton}"><div class="u-inre"><div class="sg-skede{" sg-skede--vand" if k % 2 else ""}"><figure class="sg-skede__bild"><img src="{bild}" alt="{alt}" loading="lazy"></figure>'
                  f'<div class="sg-skede__text"><p class="u-etikett">{et}</p><h2>{rub}</h2><p>{txt}</p></div></div><div class="sg-rad sg-rad--{len(steg)}">{kort}</div></div></section>')
    vem = ''.join(f'<div><b>{a}</b><span>{b}</span></div>' for a, b in (('7', 'steg i tre skeden'), ('2', 'steg gör vi'), ('2', 'steg gör du'), ('3', 'steg gör vi tillsammans')))
    return f"""{smula(sajt, 'Så fungerar det')}
<section class="ao-huvud fb-huvud"><div class="u-inre"><p class="u-etikett">Tre skeden</p><h1>{esc(h1)}</h1><p class="u-ingress">{esc(ing)}</p><div class="pf-knappar pr-mitt"><a class="u-knapp" href="prototyp-ny/{sajt}/kontakt.html">Boka första samtalet</a><a class="u-knapp u-knapp--ram" href="prototyp-ny/{sajt}/priser.html">Se priserna</a></div></div></section>
<div class="u-inre"><div class="ao-siffror fb-fakta">{vem}</div><p class="pr-not sg-ordning">Ordningen spelar roll. Du kan inte bygga innan bygglovet är klart, och vi kan inte tillverka innan modellen är bestämd. I varje steg står det vem som gör vad, så att ingenting kommer som en överraskning halvvägs in.</p></div>
{delar}
<section class="u-sek pf-sek"><div class="u-inre pf-varfor"><figure class="pf-varfor__bild"><img src="images/fabrik/laget-legohus-1200.webp" alt="Personalen vid byggborden i fabriken" loading="lazy"></figure><div><p class="u-etikett">Steg 04 · Tillverkning</p><h2>Under tak, inte under presenning.</h2><p>Ett hus som byggs utomhus möter regn, kyla och fukt medan det växer fram. Våra hus byggs inomhus, i jämn temperatur, och kommer färdiga till tomten. Det är därför montaget tar dagar i stället för månader.</p><p>Det ger också jämnare kvalitet mellan husen. Samma modell blir samma hus, oavsett vilken vecka på året det tillverkas.</p><div class="pf-knappar"><a class="u-knapp" href="prototyp-ny/{sajt}/fabriken.html">Se fabriken</a></div></div></div></section>
{relaterade(sajt, 'sa-fungerar-det', info)}
{formular(sajt, 'Frågor om ditt bygge?')}"""

def regelsida(sajt, h1, ing, kropp, info):
    """Attefallshus-regler: samma text, symmetriskt upplagd."""
    def kort(rader): return ''.join(f'<article class="rg-kort"><h3>{a}</h3><p>{b}</p></article>' for a, b in rader)
    def lista(x): return '<ul class="pf-lista">' + ''.join(f'<li>{i}</li>' for i in x) + '</ul>'
    fakta = ''.join(f'<div><b>{a}</b><span>{b}</span></div>' for a, b in (('30 m²', 'per byggnad inom detaljplan'), ('50 m²', 'per byggnad utanför detaljplan'), ('4,0 m', 'nockhöjd inom detaljplan'), ('4,5 m', 'minst, till tomtgränsen')))
    fr = ''.join(re.findall(r'<details\b.*?</details>', kropp, re.S))
    S = SIDOR.get(sajt, set())
    vfjb = f'prototyp-ny/{sajt}/vad-far-jag-bygga.html'
    return f"""{smula(sajt, 'Regler för attefallshus')}
<section class="ao-huvud fb-huvud"><div class="u-inre"><p class="u-etikett">Guide · Regler</p><h1>{esc(h1)}</h1><p class="u-ingress">{esc(ing)}</p></div></section>
<div class="u-inre"><div class="rg-svar"><p class="u-etikett">Kort svar</p><p>Inom måtten behövs varken bygglov eller anmälan för byggnaden. Ska den ha vatten, avlopp, ventilation eller eldstad krävs ändå anmälan för installationerna, och det gör nästan alla hus man ska kunna bo i.</p></div><div class="ao-siffror fb-fakta">{fakta}</div></div>
<section class="u-sek pf-sek pf-sek--ton"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">Regeländringen</p><h2>Vad ändrades 1 december 2025?</h2><p>Fram till 1 december 2025 krävde ett attefallshus en anmälan till kommunen och ett startbesked innan bygget fick börja. Både anmälningsplikten och startbeskedet är nu slopade för komplementbyggnader och komplementbostadshus. Orden attefallshus och friggebod är samtidigt borta ur lagtexten och ersatta av <em>komplementbyggnad</em> och <em>komplementbostadshus</em>.</p></div>
<div class="sg-rad sg-rad--2 rg-jmf"><article class="sg-steg"><div class="sg-steg__topp"><span class="sg-vem">Före 1 december 2025</span></div>{lista(('Anmälan till kommunen', 'Startbesked innan bygget fick börja', 'Attefallshus och friggebod i lagtexten'))}</article><article class="sg-steg rg-nu"><div class="sg-steg__topp"><span class="sg-vem sg-vem--vi">Nu</span></div>{lista(('Ingen anmälan för själva byggnaden', 'Inget startbesked', 'Komplementbyggnad och komplementbostadshus', 'Större utanför detaljplan än inom'))}</article></div>
<p class="pr-not">Vi använder ändå ordet attefallshus här, eftersom det är det ordet alla söker på och känner igen. Det är samma sorts hus som avses.</p></div></section>
<section class="u-sek pf-sek"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">Måtten</p><h2>Hur stort får ett attefallshus vara?</h2><p>Inom detaljplan får ett attefallshus ha en byggnadsarea på högst 30 m² och en nockhöjd på högst 4,0 meter, och alla lovfria komplementbyggnader på tomten får tillsammans ha högst 45 m². Utanför detaljplan är gränserna 50 m², 4,5 meter och 65 m². Den sammanlagda ytan är en gemensam pott för hela tomten, inte per hus.</p></div>
<div class="rg-tabell"><table><thead><tr><th>Mått</th><th>Inom detaljplan</th><th>Utanför detaljplan</th></tr></thead><tbody><tr><th>Per byggnad</th><td>30 m²</td><td>50 m²</td></tr><tr><th>Sammanlagt på tomten</th><td>45 m²</td><td>65 m²</td></tr><tr><th>Nockhöjd</th><td>4,0 m</td><td>4,5 m</td></tr><tr><th>Till tomtgräns</th><td colspan="2">4,5 m, eller närmare med grannens skriftliga medgivande</td></tr></tbody></table><p class="pr-not">Höjden mäts från marken till taknock. Avståndet mäts till närmaste tomtgräns.</p></div>
<div class="u-bildrad rg-bilder"><figure class="u-bildrad__ai"><img src="images/inne/guide-tomt-1600.webp" alt="Huset placeras minst 4,5 m från tomtgränsen, eller närmare om grannen godkänner, illustration" loading="lazy"><figcaption>Huset placeras minst 4,5 m från tomtgränsen, eller närmare om grannen godkänner</figcaption></figure><figure class="u-bildrad__ai"><img src="images/inne/yasmine-kok-1600.webp" alt="Kök och matplats i Yasmine, 30 m², illustration" loading="lazy"><figcaption>Kök och matplats i Yasmine, 30 m²</figcaption></figure></div></div></section>
<section class="u-sek pf-sek pf-sek--ton"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">Anmälan</p><h2>När krävs det ändå en anmälan?</h2><p>Anmälningsplikten är borta för byggnaden, men inte för det som händer inuti den. Anmälan krävs fortfarande om åtgärden:</p></div>
<div class="rg-fyra">{kort((('Bärande konstruktion', 'Berör den bärande konstruktionen.'), ('Brandskydd', 'Påverkar brandskyddet väsentligt.'), ('Eldstad eller rökkanal', 'Innehåller eldstad eller rökkanal.'), ('Vatten, avlopp, ventilation', 'Berör installationer för vatten, avlopp eller ventilation.')))}</div>
<div class="tk-tal rg-tva"><div><span>Själva byggnaden</span><strong>Ingen anmälan</strong></div><div><span>Installationerna</span><strong>Anmälan till kommunen</strong></div></div>
<p class="pr-not">Ett hus med kök och badrum har per definition vatten och avlopp. Därför måste de flesta hus man ska bo i ändå anmälas till kommunen – för installationerna, inte för byggnaden. Så gäller det i Stockholm.</p></div></section>
<section class="u-sek pf-sek"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">Bygglov</p><h2>När krävs det bygglov?</h2></div>
<div class="sg-rad sg-rad--3">{kort((('Närmare tomtgränsen', 'Om huset placeras närmare tomtgränsen än 4,5 meter utan att grannen har gett sitt medgivande.'), ('Kulturvärden och riksintressen', 'I områden med särskilt kulturhistoriskt värde och inom vissa riksintressen.'), ('Detaljplanen säger annat', 'Om detaljplanen för området säger att bygglov krävs.')))}</div></div></section>
<section class="u-sek pf-sek pf-sek--ton"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">Två sorters hus</p><h2>Komplementbyggnad eller komplementbostadshus?</h2><p>Skillnaden ligger i vad huset ska vara, inte i hur stort det får vara.</p></div>
<div class="sg-rad sg-rad--2"><article class="sg-steg"><div class="sg-steg__topp"><span class="sg-vem sg-vem--vi">Komplementbostadshus</span></div><h3>En fullvärdig bostad</h3>{lista(('Kök och badrum', 'Går att bo i året om'))}</article><article class="sg-steg"><div class="sg-steg__topp"><span class="sg-vem">Komplementbyggnad</span></div><h3>Utan bostadskraven</h3>{lista(('Gäststuga', 'Kontor', 'Förråd', 'Bastu'))}</article></div><p class="pr-not">Måtten och avstånden är desamma.</p></div></section>
{f'<section class="u-sek pf-sek"><div class="u-inre u-smal"><div class="pf-huvud"><p class="u-etikett">Frågor och svar</p><h2>Vanliga frågor om attefallshus</h2></div><div class="u-fragor">{fr}</div></div></section>' if fr else ''}
<section class="u-sek pf-sek pf-sek--ton"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">Ansvar</p><h2>Vem gör vad när du bygger?</h2></div>
<div class="sg-rad sg-rad--2"><article class="sg-steg"><div class="sg-steg__topp"><span class="sg-vem sg-vem--vi">Vi</span></div><p>Tar fram ritningar och underlag och säger vad som gäller för just din tomt.</p></article><article class="sg-steg"><div class="sg-steg__topp"><span class="sg-vem sg-vem--du">Du</span></div><p>Är byggherre och står för kontakten med kommunen när något ska anmälas.</p></article></div>
<p class="pr-not">Hela ordningen, steg för steg, finns på <a href="prototyp-ny/{sajt}/sa-fungerar-det.html">Så fungerar det</a>.</p></div></section>
<section class="u-sek pf-sek"><div class="u-inre"><div class="rg-cta"><p class="u-etikett">Nästa steg</p><h2>Vad får du bygga på din tomt?</h2><p>Svara på sex frågor om tomten, så räknar vi ut hur stort attefallshus som ryms, hur högt det får bli och vad du behöver prata med kommunen om.</p><div class="pf-knappar pr-mitt"><a class="u-knapp" href="{vfjb}">Räkna på din tomt</a><a class="u-knapp u-knapp--ram" href="prototyp-ny/{sajt}/kontakt.html">Begär offert</a></div></div>
<p class="pr-not rg-kalla">Uppgifterna är kontrollerade den 8 september 2026 mot kommunala och branschgemensamma sammanställningar av regeländringen. Måtten – 30 och 45 m² inom detaljplan, 50 och 65 m² utanför, nockhöjd 4,0 och 4,5 meter – är dessutom kontrollerade den 2 oktober 2026 mot Boverkets PBL kunskapsbank om <a href="https://www.boverket.se/sv/PBL-kunskapsbanken/lov--byggande/anmalningsplikt/byggnader/nybyggnad/komplementbyggnad/">komplementbyggnad</a> och <a href="https://www.boverket.se/sv/PBL-kunskapsbanken/lov--byggande/anmalningsplikt/byggnader/nybyggnad/komplementbostadshus/">komplementbostadshus</a>. Reglerna kan ändras och kommunen avgör i det enskilda fallet. Stäm alltid av med din byggnadsnämnd innan du börjar bygga.</p></div></section>
{relaterade(sajt, 'attefallshus-regler', info)}
{formular(sajt, 'Frågor om ditt bygge?')}"""

def sn_kategori(sajt, namn, h1, ing, bild, alt, h2m, pm, mod, h2a, bildrad, anv, slut, h2s, figs, sg, h2f, fr, info):
    """Sommarnöjen: attefallshussidan uppställd som sommarnojen.se/attefallshus (granskad 2026-12-13), med vår text."""
    def ren(x): return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', x)).strip()
    def lista(x): return '<ul class="snk-lista">' + ''.join(f'<li>{i}</li>' for i in x) + '</ul>'
    kort = ''
    for mt in re.finditer(r'<h3><a href="([^"]+)">([^<]+)</a></h3>\s*<p>(.*?)</p>\s*<p>(.*?)</p>', mod, re.S):
        href, nm, stl, besk = mt.groups()
        fil = re.search(r'([a-z]+-\d+)\.html', href).group(1)
        hus = dict(MODELLER).get(fil, 'yasmine')
        dm = modell(fil); rn = [r[0].lower() for r in dm['rum']]
        sov = sum('sovrum' in r for r in rn); wc = sum('wc' in r for r in rn)
        IK = {'kok': '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 1-3 4-3 7h3v11"/>', 'wc': '<path d="M4 6h16M6 6v4a6 6 0 0 0 12 0V6M9 16l-1 5h8l-1-5"/>',
              'sang': '<path d="M3 18V7M3 13h18v5M21 13v-1a3 3 0 0 0-3-3h-7v4M6.5 11.5a1.5 1.5 0 1 0 0-.01"/>', 'loft': '<path d="M3 20h18M6 20V10l6-5 6 5v10M9 14h6M9 17h6"/>', 'bastu': '<path d="M5 21h14M7 21v-6h10v6M9 11c0-2 2-2 2-4M13 11c0-2 2-2 2-4"/>'}
        def ik(n, tal=''): return f'<li><small>{tal}</small><svg viewBox="0 0 24 24" aria-hidden="true">{IK[n]}</svg></li>'
        ikoner = ik('kok') + ik('wc', wc or '') + ik('sang', sov or '') + (ik('loft') if 'loft' in rn else '') + (ik('bastu') if 'bastu' in rn else '')
        info_ = f'{sov} sovrum' + (', loft' if 'loft' in rn else '') + (', bastu' if 'bastu' in rn else '') + f', {wc} wc/bad'
        kort += (f'<article class="snk-kort"><a class="snk-kort__bild snk-kort__bild--sn" href="{href}" aria-label="{esc(nm)}, {esc(dm["Byggyta"])}, {info_}"><img src="images/hus-ny/{hus}-900.webp" alt="{esc(nm)}, illustration" loading="lazy">'
                 f'<span class="snk-kort__over"><small>{esc(kategori(dm))}</small><b>{esc(dm["namn"])} {storlek(dm)}</b></span><ul class="snk-kort__ikoner">{ikoner}</ul></a>'
                 f'<h3><a href="{href}">{nm}</a></h3><p>{ren(besk)}</p><a class="snk-kort__lank" href="prototyp-ny/{sajt}/bygg-online.html?modell={fil}">Rita i 3D</a></article>')
    anvk = ''.join(f'<div class="sn-ruta"><h3>{a}</h3><p>{b}</p></div>' for a, b in re.findall(r'<h3>(.*?)</h3>\s*<p>(.*?)</p>', anv[:slut] if slut > 0 else anv, re.S))
    bilder = re.findall(r'<img[^>]*>', bildrad.group(0)) if bildrad else []
    fig1 = figs[0][0] if figs else ''
    sbl = ''.join(f'<li><strong>{b.split("·")[-1].strip()}</strong> {c.strip()}</li>' for _, b, c in figs)
    steg = ''.join(f'<li><strong>{a}</strong> {b}</li>' for a, b in re.findall(r'<li><h3>(.*?)</h3><p>(.*?)</p>', sg, re.S))
    regler = f"""<h3 class="snk-under">Regler för attefallshus – snabb överblick</h3>
<p class="snk-etikett">Inom detaljplan</p>{lista(('Högst 30 m² byggnadsarea per hus', 'Alla lovfria komplementbyggnader högst 45 m² tillsammans', 'Nockhöjd högst 4,0 meter'))}
<p class="snk-etikett">Utanför detaljplan</p>{lista(('Högst 50 m² byggnadsarea per hus', 'Alla lovfria komplementbyggnader högst 65 m² tillsammans', 'Nockhöjd högst 4,5 meter'))}
<p class="snk-etikett">Bra att veta</p>{lista(('Minst 4,5 meter till tomtgränsen, eller närmare med grannens skriftliga medgivande.', 'Vatten, avlopp, ventilation eller eldstad kräver ändå en anmälan till kommunen, för installationerna.', 'Detaljplanen, kulturvärden och riksintressen kan göra att bygglov krävs.'))}
<a class="snk-ram" href="prototyp-ny/{sajt}/attefallshus-regler.html">Läs mer om reglerna</a>"""
    pil = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>'
    att = namn == 'attefallshus'
    if not att:
        regler = f"""<h3 class="snk-under">Bygglov för fritidshus</h3><p>Linnéa, Isabelle, Lilly och Victoria på 40 till 90 m² kräver bygglov. I paketet med entreprenad sköter vi det.</p>
<a class="snk-ram" href="prototyp-ny/{sajt}/fritidshus-bygglov.html">Läs om bygglov för fritidshus</a>"""
    hus0, ord_ = ('yasmine', 'attefallshus') if att else ('victoria', 'fritidshus')
    rub = 'Attefallshus på 30 m², byggda under tak i Sverige' if att else 'Fritidshus på 40–90 m², byggda under tak i Sverige'
    return f"""<div class="sn snk">
<section class="sn-hjalte"><img src="images/hus-ny/{hus0}-2400.webp" srcset="images/hus-ny/{hus0}-900.webp 900w, images/hus-ny/{hus0}-2400.webp 2400w" sizes="100vw" alt="{esc(alt)}" fetchpriority="high"><span class="u-illu">Illustration</span>
 <div class="sn-hjalte__namn snk-hjalte"><h1>{esc(h1)}</h1><p>Byggt under tak i Sverige och monterat på din tomt.</p></div></section>
<section class="u-inre sn-tva snk-par"><img src="images/inne/{hus0}-sovrum-1600.webp" alt="Sovrum i {'Yasmine, 30 m²' if att else 'Victoria, 90 m²'}, illustration" loading="lazy"><div><h2>{rub}</h2><p>{esc(ing)}</p><p>{pm[0] if pm else ''}</p>{regler}</div></section>
<section class="u-inre snk-mod"><div class="snk-mod__topp"><div><h2>{h2m}</h2><p class="kt-lankar">{pm[1] if len(pm) > 1 else ''}</p></div></div>
 <div class="snk-rad"><span class="snk-rad__linje"><i></i></span><span class="snk-rad__tal" aria-live="polite">01 / 02</span><button type="button" class="snk-rad__knapp" data-snk="-1" aria-label="Föregående">{pil}</button><button type="button" class="snk-rad__knapp" data-snk="1" aria-label="Nästa">{pil}</button></div>
 <div class="snk-spar" tabindex="0" aria-label="Husen">{kort}</div>
 <div class="snk-mitt"><a class="sn-knapp" href="prototyp-ny/{sajt}/hus.html">Se alla våra hus {pil}</a></div></section>
<section class="sn-beige"><div class="u-inre"><h2>{h2a.group(1) if h2a else ''}</h2><p class="sn-ingress">{h2a.group(2) if h2a else ''}</p>
 <div class="sn-funk__rad snk-bilder">{''.join(f'<figure>{b}<span class="u-illu">Illustration</span></figure>' for b in bilder[1:2] + bilder[:1])}</div><div class="sn-rutor">{anvk}</div></div></section>
<section class="u-inre sn-tva snk-par">{fig1}<div><h2>{h2s.group(1) if h2s else ''}</h2><p>{h2s.group(2) if h2s else ''}</p><ol class="sn-lista">{sbl}</ol><a class="snk-ram" href="prototyp-ny/{sajt}/fabriken.html">Läs mer om vår fabrik {pil}</a></div></section>
<section class="u-inre sn-tva snk-par"><img src="images/inne/guide-tomt-1600.webp" alt="Huset placeras minst 4,5 m från tomtgränsen, illustration" loading="lazy"><div><h2>Processen – från tomten till färdigt {ord_}</h2><ol class="sn-lista">{steg}</ol><div class="snk-knappar"><a class="snk-ram" href="prototyp-ny/{sajt}/sa-fungerar-det.html">Läs mer om hur det går till {pil}</a><a class="snk-ram" href="prototyp-ny/{sajt}/bygg-online.html">Se husen i 3D {pil}</a></div></div></section>
{f'<section class="u-inre snk-fragor"><p class="snk-fragor__rubrik">Vanliga frågor om {ord_}</p><div class="u-fragor">{fr}</div></section>' if fr else ''}
</div>
{relaterade(sajt, namn, info)}
{formular(sajt, 'Frågor om ditt bygge?')}
<script>(function(){{var s=document.querySelector('.snk-spar');if(!s)return;var t=document.querySelector('.snk-rad__tal'),l=document.querySelector('.snk-rad__linje i');function sidor(){{return Math.max(1,Math.ceil((s.scrollWidth-4)/s.clientWidth))}}function upp(){{var n=sidor(),m=s.scrollWidth-s.clientWidth,f=m>0?s.scrollLeft/m:0,i=Math.min(n,Math.round(f*(n-1))+1);t.textContent=String(i).padStart(2,'0')+' / '+String(n).padStart(2,'0');l.style.width=(100/n)+'%';l.style.transform='translateX('+((i-1)*100)+'%)'}}document.querySelectorAll('[data-snk]').forEach(function(b){{b.addEventListener('click',function(){{s.scrollBy({{left:+b.dataset.snk*s.clientWidth*.9,behavior:'smooth'}})}})}});s.addEventListener('scroll',upp,{{passive:true}});addEventListener('resize',upp);upp()}})();</script>"""


def sn_artikel(sajt, namn, h1, ing, bild, alt, kropp, info, hus):
    """Sommarnöjen: guide i deras upplägg – stor bild med rubrik, bild till vänster och texten till höger."""
    return f"""<div class="sn snk snk-art">
<section class="sn-hjalte"><img src="images/hus-ny/{hus}-2400.webp" srcset="images/hus-ny/{hus}-900.webp 900w, images/hus-ny/{hus}-2400.webp 2400w" sizes="100vw" alt="{esc(hus.capitalize())}, illustration" fetchpriority="high"><span class="u-illu">Illustration</span>
 <div class="sn-hjalte__namn snk-hjalte"><h1>{esc(h1)}</h1></div></section>
<section class="u-inre sn-tva snk-par snk-art__par"><figure class="snk-art__bild"><img src="images/inne/{hus}-baksida-1600.webp" alt="{esc(hus.capitalize())} från baksidan, illustration" loading="lazy"><span class="u-illu">Illustration</span></figure><div><p class="snk-art__ingress">{esc(ing)}</p><div class="u-prosa snk-prosa">{kropp}</div></div></section>
</div>
{relaterade(sajt, namn, info)}
{formular(sajt, 'Frågor om ditt bygge?')}"""

def sn_reportage(sajt, namn, h1, ing, kropp, info, hus, amne='Bo i attefallshus året runt', smula='Bo året runt', m2=30, fil='kupa-30'):
    """Sommarnöjen: reportage som sommarnojen.se/reportage/ett-hus-for-alla-arstider (granskad 2026-12-13):
    bred bild överst, uppgifter och stående bild till vänster, rubrik och text till höger, bildpar i texten och ett bildgalleri sist."""
    H = hus.capitalize()
    def fig(f, t, kl=''):
        return f'<figure class="snr-fig{kl}"><img src="images/inne/{hus}-{f}-900.webp" alt="{esc(t)}, illustration" loading="lazy"><span class="u-illu">Illustration</span><figcaption>{esc(t)}</figcaption></figure>'
    galleri = ''.join(fig(f, t) for f, t in (('kok', f'Kök och allrum i {H}'), ('sovrum', 'Sovrummet'), ('badrum', 'Badrum med kakel och klinker')))
    # bildparet i texten blir ett par i reportagets stil
    kropp = kropp.replace('class="u-bildrad"', 'class="u-bildrad snr-par"')
    return f"""<div class="sn snr">
<section class="snr-hjalte"><img src="images/hus-ny/{hus}-2400.webp" srcset="images/hus-ny/{hus}-900.webp 900w, images/hus-ny/{hus}-2400.webp 2400w" sizes="100vw" alt="{H}, illustration" fetchpriority="high"><span class="u-illu">Illustration</span>
 <nav class="u-inre snr-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Hem</a> › <a href="prototyp-ny/{sajt}/hus.html">Guider</a> › {esc(smula)}</nav></section>
<section class="u-inre snr-rad">
 <aside class="snr-sida"><dl class="snr-meta"><div><dt>Ämne</dt><dd>{esc(amne)}</dd></div><div><dt>Hus</dt><dd>{H}, {m2} m²</dd></div><div><dt>Text</dt><dd>Legohus Stockholm</dd></div></dl>
 <figure class="snr-stod"><img src="images/inne/{hus}-baksida-1600.webp" alt="{H} från baksidan, illustration" loading="lazy"><span class="u-illu">Illustration</span></figure></aside>
 <article class="snr-text"><h1>{esc(h1)}</h1><p class="snr-ingress">{esc(ing)}</p><div class="u-prosa snr-prosa">{kropp}</div>
 <a class="sn-knapp" href="prototyp-ny/{sajt}/{fil}.html">Läs mer om {H} {m2} m²</a></article>
</section>
<section class="u-inre snr-galleri" aria-label="Bilder från {H}">{galleri}</section>
</div>
{relaterade(sajt, namn, info)}
{formular(sajt, 'Frågor om ditt bygge?')}"""

def kategorisida(sajt, namn, h1, ing, bild, alt, kropp, info):
    t = _kategorisida_bas(sajt, namn, h1, ing, bild, alt, kropp, info)
    if sajt != 'husverket': return t
    return hv_kategori(sajt, namn, h1, ing, bild, alt, t)

def hv_kategori(sajt, namn, h1, ing, bild, alt, t):
    """Husverket: attefallshus/fritidshus som husverket.se/hus/attefallshus (granskad 2026-12-13): brödsmulor, rubrik, text + bild i kort, filter och husrutnät."""
    att = namn == 'attefallshus'
    rub = 'Attefallshus 30 kvm' if att else 'Fritidshus 40–90 kvm'
    kort = re.findall(r'<article class="pr-kort"><a class="pr-kort__bild" href="([^"]+)"><img src="images/hus-ny/([a-z]+)-600\.webp"[^>]*></a><div class="pr-kort__text"><h3>([^<]+)</h3><p>(.*?)</p><ul>(.*?)</ul>', t, re.S)
    rutor = ''
    for href, hus, nm, besk, ul in kort:
        f = dict(re.findall(r'<li><span>([^<]+)</span><b>([^<]*)</b></li>', ul))
        m2 = re.search(r'\d+', f.get('Storlek', '0')).group(0)
        rutor += (f'<a class="hvk-kort" href="{href}" data-m2="{m2}" data-pris="{0 if "rfrågan" in f.get("Pris", "") else re.sub(r"\D", "", (re.search(r"\d[\d\s\u00a0]*(?=\s*kr)", f.get("Pris", "")) or re.search(r"\d+", f.get("Pris", "") + " 0")).group(0)) or 0}"><span class="hvk-kort__bild"><img src="images/hus-ny/{hus}-900.webp" alt="{esc(nm)}, illustration" loading="lazy"><span class="u-illu">Illustration</span></span>'
                  f'<span class="hvk-kort__text"><span class="hvk-kort__rad"><strong>{nm}</strong><small>{esc(f.get("Storlek", ""))}</small></span><span>{besk}</span><em>{esc(f.get("Pris", ""))}</em></span></a>')
    rutor += (f'<div class="hvk-ide"><figure class="hvk-ide__bild"><img src="images/inne/planeringsbordet-logga-900.webp" alt="Planeringsbordet med ritningar, illustration" loading="lazy"><span class="u-illu">Illustration</span></figure><h3>Dina idéer, vår erfarenhet</h3><p>Behöver huset anpassas efter din tomt? Vi går igenom modellerna och gör de anpassningar som betyder något för just din plats.</p><a class="hv-knapp" href="prototyp-ny/{sajt}/kontakt.html">Kontakta oss</a></div>')
    andra = ('<p>Alla fem husen går att bygga som attefallshus på 30 kvadratmeter. Inom måtten behövs inget bygglov för själva huset, men installationerna anmäls till kommunen.</p>' if att else
             '<p>Linnéa, Isabelle, Lilly och Victoria på 40 till 90 m² kräver bygglov. I paketet med entreprenad sköter vi det.</p>')
    topp = f"""<div class="hv hvk">
<div class="u-inre">{hv_smula(sajt, f'<a href="prototyp-ny/{sajt}/hus.html">Hus</a>', esc(rub))}</div>
<section class="u-inre hvk-topp"><h1>{esc(rub)}</h1><div class="hvk-topp__rad"><div class="hvk-topp__text">
<h2>{esc(h1)}</h2><p>{esc(ing)}</p>
<h3>Vi hjälper dig med regler och byggprocess</h3>{andra}<p>Huset byggs under tak i Sverige och monteras på din tomt. Du har samma kontakt hela vägen, från första samtalet till slutbesiktningen.</p>
</div><figure class="hvk-topp__bild"><img src="{bild}" alt="{esc(alt)}" fetchpriority="high"></figure></div></section>
<section class="u-inre hvk-lista"><div class="hvk-filter"><label class="hvk-val"><span>Sortera efter</span><select data-hvk-sort><option value="m2">Storlek</option><option value="pris">Pris</option></select></label></div>
<h2 class="hvk-storlek">{"30 m²" if att else "40–90 m²"}<span>{len(kort)} hus{" inom detaljplan" if att else ""}</span></h2>
<div class="hvk-rut" data-hvk-rut>{rutor}</div></section>
</div>
<script>(function(){{var s=document.querySelector('[data-hvk-sort]'),r=document.querySelector('[data-hvk-rut]');if(!s||!r)return;var k=[].slice.call(r.querySelectorAll('.hvk-kort')),ide=r.querySelector('.hvk-ide');s.addEventListener('change',function(){{k.sort(function(a,b){{var x=+a.dataset[s.value],y=+b.dataset[s.value];if(s.value==='pris'){{x=x||1e9;y=y||1e9}}return x-y}}).forEach(function(e){{r.appendChild(e)}});r.appendChild(ide)}})}})();</script>
"""
    i = t.index('<section class="ao-huvud fb-huvud">')
    j = t.index('</section>', t.index('class="pr-rad"')) + len('</section>')
    k = t.rfind('</div>', i, t.index('<section', t.index('class="pr-rad"'))) if False else j
    return t[:t.rfind('\n', 0, i) + 1 if False else 0] + topp + t[j:] if False else t[:i].replace(re.search(r'<nav[^>]*>.*?</nav>', t[:i], re.S).group(0) if re.search(r'<nav[^>]*>.*?</nav>', t[:i], re.S) else '\0', '') + topp + t[j:]

def _kategorisida_bas(sajt, namn, h1, ing, bild, alt, kropp, info):
    """Attefallshus och Fritidshus: samma innehåll, symmetriskt upplagt."""
    def ren(x): return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', x)).strip()
    def efter(etikett):
        i = kropp.find(f'u-etikett">{etikett}<')
        return kropp[i:] if i >= 0 else ''
    mod = efter('Modellerna')
    h2m = re.search(r'<h2>(.*?)</h2>', mod, re.S).group(1)
    pm = re.findall(r'<p>(.*?)</p>', mod, re.S)[:2]
    kort = ''
    for mt in re.finditer(r'<h3><a href="([^"]+)">([^<]+)</a></h3>\s*<p>(.*?)</p>\s*<p>(.*?)</p>(.*?)<p>\s*Pris\s*(.*?)</p>', mod, re.S):
        href, nm, stl, besk, spec, pris = mt.groups()
        fil = re.search(r'([a-z]+-\d+)\.html', href).group(1)
        hus = dict(MODELLER).get(fil, 'yasmine')
        sp = re.search(r'Tak\s+(.*?)\s+Storlek\s+(.*?)\s+Bygglov\s+(.*?)\s+Nockhöjd\s+(\S+ m)', ren(spec))
        rader = ''.join(f'<li><span>{a}</span><b>{b}</b></li>' for a, b in zip(('Tak', 'Storlek', 'Bygglov', 'Nockhöjd'), sp.groups())) if sp else ''
        kort += (f'<article class="pr-kort"><a class="pr-kort__bild" href="{href}"><img src="images/hus-ny/{hus}-600.webp" alt="{esc(nm)}, illustration" loading="lazy"></a><div class="pr-kort__text"><h3>{nm}</h3><p>{ren(besk)}</p>'
                 f'<ul>{rader}<li><span>Pris</span><b>{ren(pris)}</b></li></ul><div class="kt-knappar"><a class="u-knapp" href="{href}">Se huset</a><a class="u-knapp u-knapp--ram" href="prototyp-ny/{sajt}/bygg-online.html?modell={fil}">Rita i 3D</a></div></div></article>')
    mer = re.search(r'<a href="([^"]+)">\s*([^<]*?)\s*<strong>(.*?)</strong>\s*Visa husen\s*</a>', mod, re.S)
    prisnot = re.search(r'<p>(Priset sätts.*?)</p>', mod, re.S)
    anv = efter('Användning')
    bildrad = re.search(r'<div class="u-bildrad">.*?</div>', anv, re.S)
    h2a = re.search(r'<h2>(.*?)</h2>\s*<p>(.*?)</p>', anv, re.S)
    slut = anv.find('u-etikett">3D')
    anvk = ''.join(f'<article class="rg-kort"><h3>{a}</h3><p>{b}</p></article>' for a, b in re.findall(r'<h3>(.*?)</h3>\s*<p>(.*?)</p>', anv[:slut] if slut > 0 else anv, re.S))
    sb = efter('Så bygger vi')
    h2s = re.search(r'<h2>(.*?)</h2>\s*<p>(.*?)</p>', sb, re.S)
    figs = re.findall(r'<figure>\s*(<img[^>]*>)\s*<figcaption><b>(.*?)</b>(.*?)</figcaption>\s*</figure>', sb, re.S)
    fig = ''.join(f'<article class="fb-steg">{im}<div><span>{b.split("·")[0].strip()}</span><h3>{b.split("·")[-1].strip()}</h3><p>{c.strip()}</p></div></article>' for im, b, c in figs)
    sg = efter('Så går det till')
    steg = ''.join(f'<li><span>{i:02d}</span><h3>{a}</h3><p>{b}</p></li>' for i, (a, b) in enumerate(re.findall(r'<li><h3>(.*?)</h3><p>(.*?)</p>', sg, re.S), 1))
    fq = efter('Frågor och svar')
    h2f = re.search(r'<h2>(.*?)</h2>', fq, re.S)
    fr = ''.join(re.findall(r'<details\b.*?</details>', fq, re.S))
    hero = f'<div class="u-inre fb-bild"><img src="{bild}" alt="{esc(alt)}" fetchpriority="high"></div>' if bild else ''
    if sajt == 'sommarnojen':
        return sn_kategori(sajt, namn, h1, ing, bild, alt, h2m, pm, mod, h2a, bildrad, anv, slut, h2s, figs, sg, h2f, fr, info)
    return f"""{smula(sajt, h1)}
<section class="ao-huvud fb-huvud"><div class="u-inre"><p class="u-etikett">{"Attefallshus" if namn == "attefallshus" else "Fritidshus"}</p><h1>{esc(h1)}</h1><p class="u-ingress">{esc(ing)}</p><div class="pf-knappar pr-mitt"><a class="u-knapp" href="prototyp-ny/{sajt}/kontakt.html">Begär offert</a><a class="u-knapp u-knapp--ram" href="prototyp-ny/{sajt}/vad-far-jag-bygga.html">Vad får jag bygga?</a></div></div></section>
{hero}
<section class="u-sek pf-sek pf-sek--ton"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">Modellerna</p><h2>{h2m}</h2><p>{pm[0] if pm else ''}</p><p class="kt-lankar">{pm[1] if len(pm) > 1 else ''}</p></div><div class="pr-rad">{kort}</div>
{f'<a class="kt-mer" href="{mer.group(1)}"><span>{mer.group(2)}</span><strong>{mer.group(3)}</strong><em>Visa husen</em></a>' if mer else ''}
{f'<p class="pr-not">{prisnot.group(1)}</p>' if prisnot else ''}</div></section>
<section class="u-sek pf-sek"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">Användning</p><h2>{h2a.group(1) if h2a else ''}</h2><p>{h2a.group(2) if h2a else ''}</p></div>{bildrad.group(0).replace('class="u-bildrad"', 'class="u-bildrad rg-bilder"') if bildrad else ''}<div class="rg-fyra kt-anv">{anvk}</div></div></section>
<section class="u-sek pf-sek pf-sek--ton"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">Så bygger vi</p><h2>{h2s.group(1) if h2s else ''}</h2><p>{h2s.group(2) if h2s else ''}</p></div><div class="pf-tre">{fig}</div></div></section>
<section class="u-sek pf-sek"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">Så går det till</p><h2>Tre steg <em>till ditt hus.</em></h2></div><ol class="pf-steg pr-tre">{steg}</ol><div class="pf-knappar pr-mitt"><a class="u-knapp" href="prototyp-ny/{sajt}/sa-fungerar-det.html">Läs hela processen</a><a class="u-knapp u-knapp--ram" href="prototyp-ny/{sajt}/bygg-online.html">Se husen i 3D</a></div></div></section>
{f'<section class="u-sek pf-sek pf-sek--ton"><div class="u-inre u-smal"><div class="pf-huvud"><p class="u-etikett">Frågor och svar</p><h2>{h2f.group(1) if h2f else ""}</h2></div><div class="u-fragor">{fr}</div></div></section>' if fr else ''}
{relaterade(sajt, namn, info)}
{formular(sajt, 'Frågor om ditt bygge?')}"""

def grundsida(sajt, h1, ing, bild, alt, kropp, info):
    """Grund för attefallshus: samma text, symmetriskt."""
    L = lambda f: f'prototyp-ny/{sajt}/{f}.html'
    def lista(x): return '<ul class="pf-lista">' + ''.join(f'<li>{i}</li>' for i in x) + '</ul>'
    def kort(r): return ''.join(f'<article class="rg-kort"><h3>{a}</h3><p>{b}</p></article>' for a, b in r)
    fakta = ''.join(f'<div><b>{a}</b><span>{b}</span></div>' for a, b in (('2', 'vanliga grunder: platta och plintar'), ('30 m²', 'Yasmine, 7,5 × 4 m'), ('40 m²', 'Linnéa, 10 × 4 m'), ('50 m²', 'Isabelle, 12,5 × 4 m')))
    avgor = ''.join(f'<li><span>{i}</span><h3>{a}</h3><p>{b}</p></li>' for i, (a, b) in enumerate((('Lutningen', 'Plan mark passar en platta. Sluttande mark tas lättast upp med plintar.'), ('Berget', 'Hur djupt det är ned till berget. Grunt berg kan betyda plintar direkt på berget – eller sprängning.'), ('Jordarten', 'Hur marken bär och hur vattnet rinner undan avgör hur mycket som ska grävas och fyllas.'), ('Vatten och avlopp', 'Var ledningarna kommer in. I en platta gjuts rören in, så de ska vara planerade innan.'), ('Framkomligheten', 'Lastbil och kranbil ska nå fram till grunden när huset levereras.')), 1))
    klart = kort((('Grunden', 'Plattan eller plintarna ska vara gjutna och klara.'), ('El', 'Elen ska vara framdragen till huset.'), ('Vatten och avlopp', 'Ledningarna ska vara framdragna till grunden.'), ('Uppfarten', 'En fast yta där lastbil och kranbil kommer fram.')))
    fr = ''.join(re.findall(r'<details\b.*?</details>', kropp, re.S))
    hero = f'<div class="u-inre fb-bild"><img src="{bild}" alt="{esc(alt)}" fetchpriority="high"></div>' if bild else ''
    return f"""{smula(sajt, h1)}
<section class="ao-huvud fb-huvud"><div class="u-inre"><p class="u-etikett">Guide · Grund</p><h1>{esc(h1)}</h1><p class="u-ingress">{esc(ing)}</p></div></section>
{hero}
<div class="u-inre"><div class="rg-svar" style="margin-top:28px"><p class="u-etikett">Kort svar</p><p>Ett attefallshus står oftast på en gjuten platta på mark eller på plintar. Plattan passar plan mark, plintarna sluttning och berg. Grunden ska vara klar innan huset kommer, om du inte valt paketet med entreprenad, där vi gör den.</p></div><div class="ao-siffror fb-fakta">{fakta}</div></div>
<section class="u-sek pf-sek pf-sek--ton"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">Två grunder</p><h2>Platta eller plintar?</h2><p>De två vanligaste grunderna för ett mindre hus är en gjuten platta på mark och plintar. Båda bär huset; skillnaden är vilken mark de passar.</p></div>
<div class="sg-rad sg-rad--2 rg-jmf"><article class="sg-steg"><div class="sg-steg__topp"><span class="sg-vem sg-vem--vi">Platta på mark</span></div><h3>För plan mark</h3>{lista(('Gjuten betongplatta', 'Rören för vatten och avlopp gjuts in', 'Golvet ligger direkt på plattan'))}</article><article class="sg-steg"><div class="sg-steg__topp"><span class="sg-vem sg-vem--du">Plintar</span></div><h3>För sluttning och berg</h3>{lista(('Sluttning', 'Berg', 'Golvbjälklag', 'Luft under huset'))}</article></div>
<p class="pr-not">Vilken grund som passar avgörs av marken, inte av huset.</p>
<div class="u-bildrad rg-bilder" style="margin-top:28px!important"><figure class="u-bildrad__ai"><img src="images/inne/guide-plintgrund-1600.webp" alt="Plintgrund, vanlig på sluttande tomt, illustration" loading="lazy"><figcaption>Plintgrund, vanlig på sluttande tomt</figcaption></figure><figure><img src="images/foto/lyft-stommar.webp" alt="Stommarna lyfts på plats på grunden" loading="lazy"><figcaption>Stommarna lyfts på plats på grunden</figcaption></figure></div></div></section>
<section class="u-sek pf-sek"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">Marken</p><h2>Vad avgör vilken grund som passar?</h2></div><ol class="pr-fem">{avgor}</ol></div></section>
<section class="u-sek pf-sek pf-sek--ton"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">Före leveransen</p><h2>Vad ska vara klart innan huset kommer?</h2></div><div class="rg-fyra">{klart}</div><p class="pr-not">I paketet nyckelfärdig modul med entreprenad gör vi markarbetet och grunden och kopplar in el och VA, så du behöver inte ordna något av det själv.</p></div></section>
<section class="u-sek pf-sek"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">Paketen</p><h2>Ingår grunden i priset?</h2></div><div class="rg-tabell"><table><thead><tr><th>Paket</th><th>Grunden</th></tr></thead><tbody><tr><th>Prefab stomme</th><td>Du ordnar grunden</td></tr><tr><th>Klimatskal</th><td>Du ordnar grunden</td></tr><tr><th>Nyckelfärdig modul</th><td>Du ordnar grunden, vi lyfter huset på plats</td></tr><tr><th>Nyckelfärdig + entreprenad</th><td>Ingår, med markarbete och inkoppling av el och VA</td></tr></tbody></table><p class="pr-not">Är grunden inte gjuten kan du lägga till ett golvbjälklag till prefab stomme. Priserna för varje paket står i <a href="{L('vad-kostar-ett-attefallshus')}">Vad kostar ett attefallshus?</a></p></div></div></section>
{f'<section class="u-sek pf-sek pf-sek--ton"><div class="u-inre u-smal"><div class="pf-huvud"><p class="u-etikett">Frågor och svar</p><h2>Vanliga frågor om grund till attefallshus</h2></div><div class="u-fragor">{fr}</div></div></section>' if fr else ''}
<section class="u-sek pf-sek"><div class="u-inre"><div class="rg-cta"><p class="u-etikett">Nästa steg</p><h2>Vad får du bygga på din tomt?</h2><p>Svara på några frågor om tomten, så ser du hur stort hus som ryms, hur högt det får bli och vad du behöver prata med kommunen om.</p><div class="pf-knappar pr-mitt"><a class="u-knapp" href="{L('vad-far-jag-bygga')}">Räkna på din tomt</a><a class="u-knapp u-knapp--ram" href="{L('kontakt')}">Begär offert</a></div></div>
<p class="pr-not rg-kalla">Uppgifterna om paketen är Legohus Stockholms egna. Vilken grund som passar just din tomt avgörs av marken, så stäm av med oss eller en markentreprenör innan något gjuts. Reglerna är desamma som i vår guide <a href="{L('attefallshus-regler')}">Attefallshus: reglerna</a>, kontrollerade mot Boverkets PBL kunskapsbank om <a href="https://www.boverket.se/sv/PBL-kunskapsbanken/lov--byggande/anmalningsplikt/byggnader/nybyggnad/komplementbyggnad/">komplementbyggnad</a> och <a href="https://www.boverket.se/sv/PBL-kunskapsbanken/lov--byggande/anmalningsplikt/byggnader/nybyggnad/komplementbostadshus/">komplementbostadshus</a>. Reglerna kan ändras och kommunen avgör i det enskilda fallet. Stäm alltid av med din byggnadsnämnd innan du börjar bygga.</p></div></section>
{relaterade(sajt, 'grund-attefallshus', info)}
{formular(sajt, 'Frågor om ditt bygge?')}"""

def offertsida(sajt):
    """Offerten i Älvsbyhus form. Samma fält och samma offert.js som offert.html, som lämnas orörd."""
    t = las(os.path.join(ROT, 'offert.html'))
    m = re.search(r'<main class="off" id="innehall">(.*?)</main>', t, re.S).group(1)
    m = m.replace('<h1 class="off-sam__namn"', '<h2 class="off-sam__namn"', 1).replace('</h1>', '</h2>', 1)
    return f"""{smula(sajt, 'Offert')}
<section class="ao-huvud fb-huvud of-huvud"><div class="u-inre"><p class="u-etikett">Offert</p><h1>Ditt hus, klart för offert.</h1><p class="u-ingress">Det du valt i ritaren följer med. Fyll i vem du är och var tomten ligger, så räknar vi fram offerten post för post.</p></div></section>
<div class="off-topp" aria-hidden="true" style="height:80px;position:absolute;visibility:hidden;pointer-events:none"></div>
<div class="u-inre"><div class="off of">{m}</div></div>
<script type="module" src="offert.js?v=20261216g"></script>
<script>(function(){{function om(){{document.querySelectorAll('[data-off-andra]').forEach(function(a){{var h=a.getAttribute('href')||'';if(/rita-hus\\.html/.test(h)){{var q=h.split('?')[1]||'';var m=new URLSearchParams(q).get('modell');a.href='prototyp-ny/{sajt}/bygg-online.html'+(m?'?modell='+m:'')}}}})}}new MutationObserver(om).observe(document.body,{{subtree:true,attributes:true,attributeFilter:['href']}});addEventListener('load',om);om()}})();</script>"""

def valruta(sajt):
    """Val av hus och paket ovanför offertverktyget; länkarna laddar om offerten med ?modell=&paket=."""
    hus = ''.join(f'<a data-v="{m["fil"]}" href="prototyp-ny/{sajt}/offert.html?modell={m["fil"]}#sno-val"><b>{esc(m["namn"])}</b><span>{esc(m["Byggyta"])}</span></a>' for m in MOD_DATA)
    pak = ''.join(f'<a data-v="{i}" href="prototyp-ny/{sajt}/offert.html?paket={i}#sno-val"><b>{esc(n)}</b></a>' for i, n in (('prefab-stomme', 'Prefab stomme'), ('klimatskal', 'Klimatskal'), ('nyckelfardig', 'Nyckelfärdig modul'), ('nyckelfardig-entreprenad', 'Nyckelfärdig + entreprenad')))
    return f"""<section class="u-inre sno-val" id="sno-val" aria-label="Välj hus och paket"><h2>Välj hus och paket</h2><p class="sno-not">Offerten nedan räknas om för det du väljer.</p>
<div class="sno-val__rad"><p class="sno-val__rub">Hus</p><div class="sno-val__knappar" data-sno-val="modell">{hus}</div></div>
<div class="sno-val__rad"><p class="sno-val__rub">Paket</p><div class="sno-val__knappar" data-sno-val="paket">{pak}</div></div></section>
<script>(function(){{var q=new URLSearchParams(location.search),v={{modell:q.get('modell')||'kupa-40',paket:q.get('paket')||'nyckelfardig'}};try{{var d=JSON.parse(sessionStorage.getItem('bygg-offert')||'null');if(d&&!q.get('modell')&&d.modell)v.modell=d.modell;if(d&&!q.get('paket')&&d.paket)v.paket=d.paket}}catch(e){{}}
document.querySelectorAll('[data-sno-val] a').forEach(function(a){{var typ=a.parentNode.getAttribute('data-sno-val'),x={{modell:v.modell,paket:v.paket}};x[typ]=a.getAttribute('data-v');a.href='prototyp-ny/{sajt}/offert.html?modell='+x.modell+'&paket='+x.paket+'#sno-val';if(v[typ]===a.getAttribute('data-v')||(typ==='modell'&&{{'sadel-30':'kupa-30','sadel-40':'kupa-40'}}[v.modell]===a.getAttribute('data-v')))a.setAttribute('aria-current','true')}})}})();</script>
"""

def _offert_topp(t, topp):
    """Byter offertens generella topp mot sajtens egen och sätter bild på tillitsrutan."""
    t = re.sub(r'(<aside class="off-tillit"[^>]*>\s*<img src=")[^"]*("[^>]*alt=")[^"]*"', r'\1images/fabrik/laget-legohus-800.webp\2Laget vid byggborden i vår fabrik"', t, count=1)
    t = re.sub(r'<nav class="u-smula".*?</nav>', '', t, count=1, flags=re.S)
    return re.sub(r'<section class="ao-huvud fb-huvud of-huvud">.*?</section>', lambda m: topp, t, count=1, flags=re.S)

OFF_TEXT = 'Välj hus och paket nedan. Fyll i vem du är och var tomten ligger, så räknar vi fram offerten post för post.'

def iv_offert(sajt, t):
    """Älvsbyhus: offerten i samma form som deras kontaktsida: brödsmula, stor rubrik, ingress och länkrad, sedan valet."""
    topp = f'''<div class="iv iv--kontakt ivo">
<div class="u-inre"><nav class="u-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Start</a> / Begär offert</nav></div>
<div class="u-inre iv-sidhuvud"><h1>Begär offert</h1><p>{OFF_TEXT}</p><div class="iv-lankar"><a href="prototyp-ny/{sajt}/offert.html#sno-val">Välj hus och paket</a><a href="prototyp-ny/{sajt}/offert.html#off-form-rubrik">Till formuläret</a><a href="prototyp-ny/{sajt}/bygg-online.html">Rita i Bygg online</a></div></div>
{valruta(sajt)}
</div>'''
    return _offert_topp(t, topp)

def fh_offert(sajt, t):
    """Fiskarheden: offerten med deras ritningstopp, flikar och ram med rubrik, sedan valet."""
    topp = f'''<div class="fh fho">
<div class="fh-topp fh-topp--ritning"><div class="u-inre"><nav class="fh-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Start</a> › Begär offert</nav></div>{fh_flikar(sajt, '', SIDOR[sajt])}</div>
<section class="fh-sek fho-sek"><div class="u-inre"><div class="fh-ram fho-ram"><div class="fh-ram__info"><h1 class="fh-rub">Begär offert</h1><p>{OFF_TEXT}</p></div>
<div class="fh-ram__del fh-ram__del--bla"><h2 class="fh-rub fh-rub--mitt">Offert post för post</h2><a class="fh-knapp" href="prototyp-ny/{sajt}/offert.html#off-form-rubrik">Till formuläret</a></div></div></div></section>
{valruta(sajt)}
</div>'''
    return _offert_topp(t, topp)

def ms_offert(sajt, t):
    """Myresjöhus: offerten som deras kontaktsida: bild till vänster och grön textruta, brödsmula, sedan valet."""
    topp = f'''<div class="ms mso">
<section class="ms-kontakt-topp"><div class="ms-kontakt-topp__bild"><img src="images/inne/planeringsbordet-logga-900.webp" alt="Planeringsbordet med ritningar, illustration" fetchpriority="high"><span class="u-illu">Illustration</span></div><div class="ms-kontakt-topp__text"><h1>Begär offert</h1><p>{OFF_TEXT}</p></div></section>
<div class="u-inre"><nav class="ms-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Start</a> › Begär offert</nav></div>
{valruta(sajt)}
</div>'''
    return _offert_topp(t, topp)

def hv_offert(sajt, t):
    """Husverket: offerten i samma form som husverket.se/hus/attefallshus/attefallshus-pris (granskad 2026-12-13): brödsmulor, rubrik och text bredvid en bild, sedan valet och offertverktyget."""
    topp = f"""<div class="hv hvo">
<div class="u-inre">{hv_smula(sajt, 'Begär offert')}</div>
<section class="u-inre hv-intro"><div><h1>Begär offert</h1><h2>Ditt hus, klart för offert</h2><p>Välj hus och paket nedan. Fyll i vem du är och var tomten ligger, så räknar vi fram <strong>offerten post för post</strong>.</p><h3>Fyra sätt att köpa samma hus</h3><p>Från en <strong>prefab stomme</strong> som du bygger vidare på själv, till ett <strong>nyckelfärdigt hus</strong> där vi också sköter kommunen och grunden. Alla priser är inkl. moms.</p></div>
 <figure class="hv-intro__bild"><img src="images/inne/planeringsbordet-logga-900.webp" alt="Planeringsbordet med ritningar, illustration" fetchpriority="high"></figure></section>
{valruta(sajt)}
</div>
"""
    t = re.sub(r'(<aside class="off-tillit"[^>]*>\s*<img src=")[^"]*("[^>]*alt=")[^"]*"', r'\1images/fabrik/laget-legohus-800.webp\2Laget vid byggborden i vår fabrik"', t, count=1)
    return re.sub(r'<section class="ao-huvud fb-huvud of-huvud">.*?</section>', lambda m: topp, t, count=1, flags=re.S)

def ss_offert(sajt, t):
    """Sorselestugan: offerten i butiksform som sorselestugan.se (granskad 2026-12-13): brödsmulor, rubrik och bockar bredvid bild, husen som kort med bild att välja, paketen som rader, sedan offertverktyget."""
    bock = ''.join(f'<li>{ss_ik("bock")}{x}</li>' for x in ('Offert post för post', 'Fyra paket, från stomme till nyckelfärdigt', 'En kontakt hela vägen'))
    topp = f"""<div class="ss sso">
<nav class="u-inre ss-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Hem</a> › <strong>Begär offert</strong></nav>
<section class="u-inre ss-lista-topp"><div><h1>Begär offert</h1><p>Välj hus och paket nedan. Fyll i vem du är och var tomten ligger, så räknar vi fram offerten post för post.</p><ul class="ss-bockar">{bock}</ul></div><img src="images/inne/planeringsbordet-logga-900.webp" alt="Planeringsbordet med ritningar, illustration" loading="lazy"></section>
{valruta(sajt)}
</div>
"""
    t = re.sub(r'(<aside class="off-tillit"[^>]*>\s*<img src=")[^"]*("[^>]*alt=")[^"]*"', r'\1images/fabrik/laget-legohus-800.webp\2Laget vid byggborden i vår fabrik"', t, count=1)
    t = re.sub(r'<section class="ao-huvud fb-huvud of-huvud">.*?</section>', lambda m: topp, t, count=1, flags=re.S)
    # husen får bild och pris som korten i butiken
    for m in MOD_DATA:
        hus = dict(MODELLER)[m['fil']]
        t = t.replace(f'<a data-v="{m["fil"]}" href="prototyp-ny/{sajt}/offert.html?modell={m["fil"]}#sno-val"><b>',
                      f'<a data-v="{m["fil"]}" href="prototyp-ny/{sajt}/offert.html?modell={m["fil"]}#sno-val"><img src="images/hus-ny/{hus}-600.webp" alt="" loading="lazy"><b>', 1)
    return t

def ss_priser(sajt, h1, ing, t):
    """Sorselestugan: priser som butikens kategorisida på sorselestugan.se (granskad 2026-12-13): brödsmulor, rubrik och bockar bredvid bild, husen som kort med pris och knapp, sedan prislistan."""
    bock = ''.join(f'<li>{ss_ik("bock")}{x}</li>' for x in ('Priser inklusive moms', 'Fyra paket, från stomme till nyckelfärdigt', 'Leverans prissätts efter zon'))
    topp = f"""<div class="ss">
<nav class="u-inre ss-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Hem</a> › <strong>Priser</strong></nav>
<section class="u-inre ss-lista-topp"><div><h1>{esc(h1)}</h1><p>{esc(ing)}</p><ul class="ss-bockar">{bock}</ul></div><img src="images/hus-ny/lilly-900.webp" alt="Lilly, 70 m², illustration" loading="lazy"></section>
<section class="u-inre"><h2 class="ss-rub">Våra hus och priser</h2><div class="ss-rutnat">{"".join(ss_kort(sajt, d) for d in MOD_DATA)}</div></section>
</div>"""
    t = re.sub(r'<nav class="u-smula".*?</nav>', '', t, count=1, flags=re.S)
    t = re.sub(r'<section class="ao-huvud".*?</section>', lambda m: topp, t, count=1, flags=re.S)
    return t.replace('<section class="u-sek pf-sek pf-sek--ton"', '<section id="prislista" class="u-sek pf-sek pf-sek--ton"', 1)

def sn_offert(sajt, t):
    """Sommarnöjen: offerten som sommarnojen.se/samarbetsformer (granskad 2026-12-13): bild med rubrikruta, stående bild + text, paketen i spalter, sedan offertverktyget."""
    d = MOD_DATA[0]
    spalt = ''
    for namn, pris, ingar in d['paket']:
        spalt += (f'<div class="sno-paket"><p class="sno-paket__rub">I {esc(namn)} ingår följande:</p><p class="sno-paket__pris">{esc(d["namn"])} {esc(pris)}</p>'
                  '<ul>' + ''.join(f'<li>{esc(x)}</li>' for x in ingar) + '</ul></div>')
    topp = f"""<div class="sn snr sno">
<section class="sn-hjalte"><img src="images/inne/planeringsbordet-logga-1344.webp" alt="Planeringsbordet med ritningar, illustration" fetchpriority="high"><span class="u-illu">Illustration</span><div class="sn-hjalte__ruta"><h1>Begär offert</h1></div></section>
<section class="u-inre snr-rad">
 <aside class="snr-sida"><figure class="snr-stod"><img src="images/inne/legohus-kontor-900.webp" alt="Kontoret där offerterna räknas fram, illustration" loading="lazy"><span class="u-illu">Illustration</span></figure></aside>
 <article class="snr-text"><h2 class="snf2-rub">Ditt hus, klart för offert.</h2><p class="snr-ingress">Det du valt i ritaren följer med. Fyll i vem du är och var tomten ligger, så räknar vi fram offerten post för post.</p>
 <div class="u-prosa snr-prosa"><h2>Fyra sätt att köpa huset</h2><p>Du väljer hur mycket vi gör. Från prefabricerad stomme som du bygger vidare på själv, till nyckelfärdigt hus med entreprenad där vi sköter kommunprocessen, grunden och inkopplingen.</p>
 <h2>En kontakt hela vägen</h2><p>Vi som bygger husen läser och svarar själva. Det finns ingen växel och ingen säljorganisation emellan.</p></div>
 <p class="snf2-knappar"><a class="sn-knapp" href="prototyp-ny/{sajt}/offert.html#off-form-rubrik">Till offerten</a></p></article>
</section>
<section class="sno-spalter"><div class="u-inre"><h2>Det här ingår i paketen</h2><p class="sno-not">Priserna gäller {esc(d["namn"])}, {esc(d["Byggyta"])}, inklusive moms.</p><div class="sno-rut">{spalt}</div></div></section>
{valruta(sajt)}
</div>
"""
    t = re.sub(r'(<aside class="off-tillit"[^>]*>\s*<img src=")[^"]*("[^>]*alt=")[^"]*"', r'\1images/fabrik/laget-legohus-800.webp\2Laget vid byggborden i vår fabrik"', t, count=1)
    return re.sub(r'<section class="ao-huvud fb-huvud of-huvud">.*?</section>', lambda m: topp, t, count=1, flags=re.S)

def agasida(sajt, h1, ing, info):
    """Samäga och hyra ut: samägarkalendern och uthyrningskalkylen från aga-och-hyra-ut.html, i sajtens form."""
    t = las(os.path.join(ROT, 'aga-och-hyra-ut.html'))
    sam = re.search(r'<section class="samagare[^"]*" id="samagare">.*?</section>', t, re.S).group(0)
    kal = re.search(r'<section class="kalkyl" id="kalkyl">.*?</section>', t, re.S).group(0)
    sk = re.findall(r'<script>(.*?)</script>', t, re.S)
    js = ''
    for x in sk:
        for mt in re.finditer(r'\(function \(\) \{\s*var sek = document\.getElementById\(\'(samagare|kalkyl)\'\);.*?\n      \}\)\(\);', x, re.S):
            js += mt.group(0) + '\n'
    sam = sam.replace('class="samagare glod"', 'class="samagare"')
    kort = ''.join(f'<a class="ag-kort" href="prototyp-ny/{sajt}/aga-och-hyra-ut.html#{a}"><strong>{b}</strong><span>{c}</span><em>Öppna</em></a>' for a, b, c in (('samagare', 'Samägarkalendern', 'Fördelar årets veckor rättvist mellan delägarna'), ('kalkyl', 'Uthyrningskalkylen', 'Visar vad uthyrningen kan täcka av årskostnaden')))
    return f"""{smula(sajt, h1)}
<section class="ao-huvud fb-huvud"><div class="u-inre"><p class="u-etikett">Verktyg för ägare</p><h1>{esc(h1)}</h1><p class="u-ingress">{esc(ing)}</p><div class="ag-rad">{kort}</div></div></section>
<div class="u-inre fb-bild"><img src="images/inne/linnea-baksida-1600.webp" alt="Linnéa vid sjön, illustration" loading="lazy"></div>
<section class="u-sek pf-sek ag" id="ag-sam"><div class="u-inre">{sam}</div></section>
<section class="u-sek pf-sek pf-sek--ton ag"><div class="u-inre">{kal}</div></section>
{relaterade(sajt, 'aga-och-hyra-ut', info)}
{formular(sajt, 'Frågor om att äga tillsammans?')}
<script>{js}</script>"""

def proffssida(sajt, h1, ing, info):
    from urllib.parse import quote
    def mail(t): return 'mailto:info@legohusstockholm.se?subject=' + quote(f'Förfrågan byggelement – {t}') + '&amp;body=' + quote('Företag:\nProjekt och ort:\nUngefärliga mängder:\nÖnskad leverans:\n\nBifoga gärna ritningar.')
    TYPER = [('Utfackningsväggar', 'images/fabrik/yttervaggar-legohus-1200.webp', 'Färdiga väggblock som levereras till byggarbetsplatsen och monteras på plats. Isolering, ångspärr och beklädnad är gjorda under tak, i jämn temperatur och fuktnivå.', ['Tillverkas inomhus, oberoende av väder', 'Kortare tid på byggarbetsplatsen', 'Jämnare kvalitet mellan leveranser', 'Mått och utförande enligt er ritning']),
             ('Husblock', 'images/foto/lyft-stommar.webp', 'Större volymelement där stomme, ytskikt och delar av installationerna sitter på plats redan vid leverans. Blocken lyfts på plats och kopplas samman.', ['Stomme och ytskikt monterade i fabrik', 'Färre moment kvar på plats', 'Planeras in i er tidplan', 'Anpassas efter projektets mått']),
             ('Moduler', 'images/foto/lyft-modul.webp', 'Kompletta enheter för projekt där samma utförande upprepas: personalbostäder, uthyrning eller etappvis utbyggnad. Modulerna kan flyttas och byggas om.', ['Samma utförande i serie', 'Kan flyttas eller byggas om', 'Lämpar sig för etapper', 'Levereras klara att koppla in'])]
    kort = ''.join(f'<article class="pf-kort"><img src="{b}" alt="" loading="lazy"><div class="pf-kort__text"><h3>{t}</h3><p>{d}</p><ul>{"".join(f"<li>{x}</li>" for x in l)}</ul><a class="u-knapp u-knapp--ram" href="{mail(t)}">Fråga om {t.lower()}</a></div></article>' for t, b, d, l in TYPER)
    GAL = [('fabrik/hallen-legohus-1600', 'Hallen'), ('fabrik/vaggar-legohus-1600', 'Väggarna byggs på bord'), ('fabrik/fonster-legohus-1200', 'Fönstren monteras och plastas in'), ('fabrik/laget-legohus-1200', 'Laget vid byggborden'), ('foto/montor-legohus-1000', 'Montering på plats'), ('foto/lyft-modul', 'Ett element lyfts på plats')]
    gal = ''.join(f'<figure><img src="images/{f}.webp" alt="{t}" loading="lazy"><figcaption><b>{i:02d}</b> {t}</figcaption></figure>' for i, (f, t) in enumerate(GAL, 1))
    STEG = [('Ritning och förfrågan', 'Ni skickar ritning och mängder. Vi går igenom vad som passar som väggar, block eller moduler.'), ('Offert och tidplan', 'Ni får en offert post för post, och leveranserna planeras in i er tidplan.'), ('Tillverkning under tak', 'Elementen byggs inomhus i Sverige, i jämn temperatur och fuktnivå.'), ('Leverans till bygget', 'Elementen kommer på lastbil och lyfts på plats. Färre moment återstår på byggarbetsplatsen.')]
    steg = ''.join(f'<li><span>{i:02d}</span><h3>{a}</h3><p>{b}</p></li>' for i, (a, b) in enumerate(STEG, 1))
    return f"""{smula(sajt, 'För proffs')}
<section class="pf-topp"><div class="u-inre pf-topp__rad"><div class="pf-topp__text"><p class="u-etikett">För dig som bygger åt andra</p><h1>{esc(h1)}</h1><p class="u-ingress">{esc(ing)}</p><div class="pf-knappar"><a class="u-knapp" href="{mail('Byggelement')}">Skicka förfrågan</a><a class="u-knapp u-knapp--ram" href="prototyp-ny/{sajt}/fabriken.html">Se fabriken</a></div></div><div class="pf-topp__bild"><img src="images/fabrik/fonster-legohus-1200.webp" alt="Väggelement med monterade fönster stagas upp i fabriken" fetchpriority="high"></div></div></section>
<section class="u-sek pf-sek"><div class="u-inre"><div class="pf-huvud"><h2>Väggar, block <em>och moduler.</em></h2><p>Vi tillverkar väggar, block och moduler i Sverige och levererar till er byggarbetsplats. Utförandet följer er ritning, och det mesta av arbetet är gjort under tak innan leverans.</p></div><div class="pf-tre">{kort}</div></div></section>
<section class="u-sek pf-sek pf-sek--ton"><div class="u-inre pf-varfor"><div class="pf-varfor__bild"><img src="images/fabrik/vaggelement-rod-1600.webp" alt="Färdigt rött väggelement med fönsteröppningar" loading="lazy"></div><div class="pf-varfor__text"><p class="u-etikett">Varför element</p><h2>Mindre tid på bygget. <em>Mer under tak.</em></h2><p>Isolering, ångspärr och beklädnad görs inomhus, i jämn temperatur och fuktnivå. Kvar på byggarbetsplatsen är att lyfta, koppla samman och täta – och det går fort.</p><div class="pf-tva"><div><h3>Under tak</h3><ul><li>Stomme</li><li>Isolering</li><li>Ångspärr</li><li>Beklädnad</li></ul></div><div><h3>På bygget</h3><ul><li>Lyfta</li><li>Koppla samman</li><li>Täta</li></ul></div></div></div></div></section>
<section class="u-sek pf-sek"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">Riktiga bilder</p><h2>Från vår fabrik.</h2></div><div class="pf-gal">{gal}</div></div></section>
<section class="u-sek pf-sek pf-sek--ton"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">Från ritning till leverans</p><h2>Fyra steg. <em>En kontakt.</em></h2><p>Samma person följer projektet från första frågan till att elementen står på plats.</p></div><ol class="pf-steg">{steg}</ol></div></section>
{formular(sajt, 'Berätta om ert projekt')}"""

def artikelsida(sajt, namn, lank, start, info):
    h1, ing, bild, alt, kropp = artikel(namn, lank)
    kropp = med_bilder(namn, snygga_kropp(kropp))
    kort_ = kortnamn(start, sajt, namn, h1)
    if namn == 'proffs': return h1, ing, proffssida(sajt, h1, ing, info)
    if namn == 'priser' and sajt == 'sorselestugan': return h1, ing, ss_priser(sajt, h1, ing, prissida(sajt, h1, ing, kropp, info))
    if namn == 'priser' and sajt == 'myresjohus': return h1, ing, ms_priser(sajt, h1, ing, kropp, info) + formular(sajt, 'Vill du ha ett exakt pris?')
    if namn == 'priser' and sajt == 'sommarnojen': return h1, ing, sn_priser(sajt, h1, ing, prissida(sajt, h1, ing, kropp, info))
    if namn == 'priser': return h1, ing, (hv_priser if sajt == 'husverket' else prissida)(sajt, h1, ing, kropp, info)
    if namn == 'aga-och-hyra-ut': return h1, ing, agasida(sajt, h1, ing, info)
    if namn == 'grund-attefallshus': return h1, ing, grundsida(sajt, h1, ing, bild, alt, kropp, info)
    if namn in ('attefallshus', 'fritidshus'): return h1, ing, kategorisida(sajt, namn, h1, ing, bild, alt, kropp, info)
    if namn == 'attefallshus-regler': return h1, ing, regelsida(sajt, h1, ing, kropp, info)
    if namn == 'sa-fungerar-det' and sajt == 'myresjohus': return h1, ing, ms_gang(sajt, h1, ing, info) + formular(sajt, 'Frågor om ditt bygge?')
    if namn == 'sa-fungerar-det': return h1, ing, (sn_gang if sajt == 'sommarnojen' else gangsida)(sajt, h1, ing, info)
    if namn == 'vad-far-jag-bygga' and sajt == 'myresjohus': return h1, ing, ms_tomt(sajt, h1, ing, info)
    if namn == 'vad-far-jag-bygga': return h1, ing, (sn_tomt if sajt == 'sommarnojen' else tomtsida)(sajt, h1, ing, info)
    if namn == 'om-oss': return h1, ing, (sn_omoss if sajt == 'sommarnojen' else alvsby_omoss)(sajt, h1, ing, info)
    if namn == 'kontakt':
        if sajt == 'alvsbyhus': return h1, ing, alvsby_kontakt(sajt, h1, ing, set(info) | MODELLFIL | {'hus'})
        if sajt == 'fiskarheden': return h1, ing, fh_kontakt(sajt, h1, ing, SIDOR[sajt])
        if sajt == 'husverket': return h1, ing, hv_kontakt(sajt, h1, ing, SIDOR[sajt])
        if sajt == 'myresjohus': return h1, ing, ms_kontakt(sajt, h1, ing, SIDOR[sajt])
        if sajt == 'sommarnojen': return h1, ing, sn_kontakt(sajt, h1, ing, SIDOR[sajt])
        if sajt == 'sorselestugan': return h1, ing, ss_kontakt(sajt, h1, ing, SIDOR[sajt])
        return h1, ing, kontaktsida(sajt, h1, ing)
    if sajt == 'sommarnojen' and namn == 'bo-i-attefallshus-aret-runt':
        return h1, ing, sn_reportage(sajt, namn, h1, ing, kropp, info, 'yasmine')
    if sajt == 'sommarnojen' and namn == 'fritidshus-bygglov':
        return h1, ing, sn_reportage(sajt, namn, h1, ing, kropp, info, 'victoria', 'Bygglov för fritidshus', 'Fritidshus och bygglov', 90, 'sadel-90')
    if sajt == 'sommarnojen' and namn == 'attefallshus-med-bastu':
        return h1, ing, sn_artikel(sajt, namn, h1, ing, bild, alt, kropp, info, 'isabelle')
    topp = (f'<section class="u-topp u-topp--artikel"><div class="u-inre u-smal u-topp__text"><h1>{esc(h1)}</h1>'
            + (f'<p class="u-ingress">{esc(ing)}</p>' if ing else '') + '</div>'
            + (f'<div class="u-inre u-smal"><div class="u-topp__bild"><img src="{bild}" alt="{esc(alt)}" fetchpriority="high"></div></div>' if bild else '') +
            '</section>')
    rub = {'priser': 'Vill du ha ett exakt pris?', 'om-oss': 'Låt oss börja med din plats'}.get(namn, 'Frågor om ditt bygge?')
    if sajt in SIDOSPALT and namn not in INTE_GUIDE:
        rubr = []
        def mark(m):
            n = f'del-{len(rubr) + 1}'; rubr.append((n, re.sub(r'<[^>]+>', '', m.group(1)))); return f'<h2 id="{n}">{m.group(1)}</h2>'
        kropp = re.sub(r'<h2>(.*?)</h2>', mark, kropp)
        inneh = ''.join(f'<li><a href="prototyp-ny/{sajt}/{namn}.html#{n}">{esc(html.unescape(t))}</a></li>' for n, t in rubr)
        sida_ = (f'<aside class="u-sidospalt"><div><p class="u-etikett">På den här sidan</p><ol>{inneh}</ol></div>'
                 f'<div class="u-sidospalt__ruta"><h3>Vill du veta vad det kostar?</h3><p>Få en offert post för post för din tomt.</p>'
                 f'<a class="u-knapp" href="offert.html">Begär offert</a><a class="u-knapp u-knapp--ram" href="prototyp-ny/{sajt}/hus.html">Se alla hus</a></div></aside>')
        topp = topp.replace('u-inre u-smal', 'u-inre')
        return h1, ing, f'''{smula(sajt, kort_)}
{topp}
<section class="u-sek u-sek--prosa"><div class="u-inre u-med-sida"><div class="u-prosa">{kropp}</div>{sida_}</div></section>
{relaterade(sajt, namn, info)}
{formular(sajt, rub)}'''
    return h1, ing, f'''{smula(sajt, kort_).replace('class="u-inre"', 'class="u-inre u-smal"', 1)}
{topp}
<section class="u-sek u-sek--prosa"><div class="u-inre u-smal u-prosa">{kropp}</div></section>
{relaterade(sajt, namn, info)}
{formular(sajt, rub)}'''

BOCKAR = '<div class="bo__bockar"><span>Välj modell, storlek och tak</span><span>Se huset i 3D</span><span>Planlösning och pris direkt</span></div>'

def byggsida(sajt, stil):
    if sajt == 'sommarnojen': return sn_byggsida(sajt, stil)
    if sajt == 'husverket': return hv_byggsida(sajt, stil)
    return _byggsida(sajt, stil)

def sn_byggsida(sajt, stil):
    """Sommarnöjen: lugn ton, tunna rubriker, liten rostfärgad etikett och numrerade steg med linje ovanför."""
    bo = platta(stil, 'pulpet-70', 'Rita ditt hus i lugn och ro', 'h1').replace('<section class="bo" style="', '<section class="bo bo-sn" style="padding-top:40px;', 1)
    bo = bo.replace('<h1 class="bo__rub">', '<p class="bo-sn__etikett">Bygg online</p><h1 class="bo__rub">', 1)
    bo = bo.replace(BOCKAR, '<p class="bo-sn__ingress">Välj modell, storlek och tak. Vrid huset, se planlösningen och låt priset växa fram medan du ritar.</p>', 1)
    steg = [('Välj ditt hus', 'Fem modeller från 30 till 90 m², med kupat tak, sadeltak eller pulpettak.'),
            ('Se det i 3D', 'Vrid huset, gå runt det och se planlösningen rum för rum.'),
            ('Pris och offert', 'Priset följer med medan du ritar. När det känns rätt begär du en offert post för post.')]
    li = ''.join(f'<li><span>{i:02d}.</span><h3>{a}</h3><p>{b}</p></li>' for i, (a, b) in enumerate(steg, 1))
    return (smula(sajt, "Bygg online") + '<div class="sn">' + bo
            + f'<section class="u-inre sn-steg bo-sn__steg"><h2>Så går det till</h2><ol>{li}</ol></section></div>'
            + formular(sajt, 'Hellre prata med oss först?'))

def hv_byggsida(sajt, stil):
    """Husverket: rakt och tydligt, mörkbrun rubrik, steg i vita rutor med ikon, knappar som på deras produktsidor."""
    bo = platta(stil, 'pulpet-70', 'Bygg ditt hus online', 'h1').replace('<section class="bo" style="', '<section class="bo bo-hv" style="padding-top:36px;', 1)
    bo = bo.replace(BOCKAR, '<p class="bo-hv__ingress">Välj hus, storlek och tak. Se huset i 3D med planlösning och pris direkt, och begär offert när du är klar.</p>' + BOCKAR, 1)
    steg = [('yta', 'Välj hus', 'Fem modeller på 30–90 m². Byt storlek och tak med ett klick.'),
            ('rum', 'Se planlösningen', 'Vrid huset i 3D och se hur rummen ligger.'),
            ('dok', 'Pris och offert', 'Priset visas direkt. Begär offert så får du den post för post.')]
    rutor = ''.join(f'<div class="hv-ruta bo-hv__steg">{hv_ikon(ik)}<span>Steg {i}</span><h2>{a}</h2><p>{b}</p></div>' for i, (ik, a, b) in enumerate(steg, 1))
    return (smula(sajt, "Bygg online") + '<div class="hv">' + bo
            + f'<section class="hv-sek bo-hv__sek"><div class="u-inre"><div class="bo-hv__rad">{rutor}</div>'
            + f'<div class="hv-knappar bo-hv__knappar"><a class="hv-knapp" href="prototyp-ny/{sajt}/offert.html">Begär offert</a><a class="hv-knapp hv-knapp--ram" href="prototyp-ny/{sajt}/hus.html">Se alla hus</a></div></div></section></div>'
            + formular(sajt, 'Hellre prata med oss först?'))

def _byggsida(sajt, stil):
    steg = ''.join(f'<li><strong>{a}</strong><span>{b}</span></li>' for a, b in (
        ('Välj hus', 'Välj modell, storlek och tak.'), ('Se det i 3D', 'Vrid huset och se planlösningen.'), ('Få pris och offert', 'Se priset direkt och begär en offert.')))
    return (smula(sajt, "Bygg online")
            + platta(stil, 'pulpet-70', 'Bygg ditt hus online', 'h1').replace('<section class="bo" style="', '<section class="bo" style="padding-top:32px;', 1)
            + f'<section class="u-sek" style="padding-top:8px"><div class="u-inre"><ol class="u-steg u-steg--rad">{steg}</ol></div></section>'
            + formular(sajt, 'Hellre prata med oss först?'))

def fabriksida(sajt, lank):
    t = las(os.path.join(P, 'fabriken.html'))
    m = re.search(r'<main\b[^>]*>(.*?)</main>', t, re.S).group(1)
    h1 = re.sub(r'<[^>]+>', '', re.search(r'<h1\b[^>]*>(.*?)</h1>', m, re.S).group(1)).strip()
    h1 = re.sub(r'\s+', ' ', html.unescape(h1))
    STEG = [('hall-1600', 'Hallen', 'Den ljusa produktionshallen där väggarna byggs inomhus, oberoende av väder.'),
            ('laget-legohus-1200', 'Väggarna byggs på bord', 'Stomme, isolering och ångspärr sätts ihop på byggbord i jämn temperatur.'),
            ('fonster-legohus-1200', 'Inplastat inför leverans', 'Elementen plastas in innan de lämnar hallen och lyfts på plats på din tomt.')]
    steg = ''.join(f'<article class="fb-steg"><img src="images/fabrik/{f}.webp" alt="{t} i fabriken" loading="lazy"><div><span>{i:02d}</span><h3>{t}</h3><p>{d}</p></div></article>' for i, (f, t, d) in enumerate(STEG, 1))
    fakta = ''.join(f'<div><b>{x}</b><span>{y}</span></div>' for x, y in (('30–90 m²', 'attefallshus och fritidshus'), ('Under tak', 'väggarna byggs inomhus i Sverige'), ('1 kontakt', 'från första samtalet till besiktningen'), ('350 000 kr', 'Yasmine från, inkl. moms')))
    return h1, f"""{smula(sajt, "Fabriken")}
<section class="ao-huvud fb-huvud"><div class="u-inre"><p class="u-etikett">Vår fabrik</p><h1>{esc(h1)}</h1><p class="u-ingress">Legohus Stockholm bygger attefallshus och fritidshus på 30–90 m² inomhus i vår egen fabrik i Sverige. Huset kommer i färdiga delar till din tomt och monteras på plats.</p><div class="pf-knappar pr-mitt"><a class="u-knapp" href="images/fabrik/fabrik-film.mp4">Se filmen från hallen, 2 min</a><a class="u-knapp u-knapp--ram" href="prototyp-ny/{sajt}/hus.html">Se husen</a></div></div></section>
<div class="u-inre fb-bild"><img src="images/fabrik/hero-fabrik-2000.webp" alt="Legohus fabrik, en röd fabrikshall med Legohus-skylt" fetchpriority="high"></div>
<div class="u-inre"><div class="ao-siffror fb-fakta">{fakta}</div></div>
<section class="u-sek pf-sek pf-sek--ton"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">Tre steg i hallen</p><h2>Från byggbord till lastbil</h2><p>Väggarna sätts ihop på byggbord, fönstren monteras och elementen plastas in innan de lämnar hallen.</p></div><div class="pf-tre">{steg}</div></div></section>
<section class="u-sek pf-sek"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">Film från hallen</p><h2>Se hur det går till.</h2></div><figure class="fb-film fb-film--bred"><video autoplay muted loop playsinline poster="images/fabrik/fabrik-loop-poster.webp"><source src="images/fabrik/fabrik-loop.webm" type="video/webm"><source src="images/fabrik/fabrik-loop.mp4" type="video/mp4"></video><figcaption>Ett färdigt väggelement lyfts genom hallen</figcaption></figure></div></section>
{fabriksgalleri()}
<section class="u-sek pf-sek pf-sek--ton"><div class="u-inre fb-trygg"><figure class="fb-trygg__bild"><img src="images/inne/creen-parm-kontrakt-1600.webp" srcset="images/inne/creen-parm-kontrakt-900.webp 900w, images/inne/creen-parm-kontrakt-1600.webp 1600w" sizes="(max-width:900px) 100vw, 60vw" alt="Pärm och kontrakt med Legohus logga, reservoarpenna, nyckel och kaffe, illustration" loading="lazy"><span class="u-illu">Illustration</span></figure><div class="fb-trygg__text"><p class="u-etikett">1 kontakt</p><h2>Från första samtalet till besiktningen.</h2><a class="u-knapp" href="prototyp-ny/{sajt}/offert.html">Begär offert</a></div></div></section>
{formular(sajt)}"""

def sn_priser(sajt, h1, ing, t):
    """Sommarnöjen: priser som sommarnojen.se/priser-och-specifikationer (granskad 2026-12-13): bild med rubrikruta, stående bild till vänster, text i delar till höger, sedan prislistan."""
    topp = f"""<div class="sn snr">
<section class="sn-hjalte"><img src="images/hus-ny/lilly-2400.webp" srcset="images/hus-ny/lilly-900.webp 900w, images/hus-ny/lilly-2400.webp 2400w" sizes="100vw" alt="Lilly, 70 m², illustration" fetchpriority="high"><span class="u-illu">Illustration</span><div class="sn-hjalte__ruta"><h1>Priser och paket</h1></div></section>
<section class="u-inre snr-rad">
 <aside class="snr-sida"><figure class="snr-stod"><img src="images/inne/isabelle-kok-1600.webp" alt="Allrummet med vedkamin i Isabelle, illustration" loading="lazy"><span class="u-illu">Illustration</span></figure></aside>
 <article class="snr-text"><h2 class="snf2-rub">{esc(h1)}</h2><p class="snr-ingress">{esc(ing)}</p>
 <div class="u-prosa snr-prosa">
 <h2>Prislista</h2><p>Alla fem husen finns i fyra paket: prefab stomme, klimatskal, nyckelfärdig modul och nyckelfärdig modul med entreprenad. Priserna står i prislistan här nedanför, inklusive moms.</p>
 <p><a href="prototyp-ny/{sajt}/priser.html#prislista">Se prislistan</a></p>
 <h2>Vad som ingår</h2><p>Varje paket innehåller allt i paketet före och lite till. Vad som ingår, post för post, ser du på offertsidan.</p>
 <p><a href="prototyp-ny/{sajt}/offert.html">Se vad som ingår i paketen</a></p>
 <h2>Leverans</h2><p>Leverans till tomten tillkommer enligt zon. För nyckelfärdig modul med entreprenad sätts slutpriset efter platsbesök och offert.</p>
 </div>
 <a class="sn-knapp" href="prototyp-ny/{sajt}/offert.html">Begär offert</a></article>
</section>
</div>"""
    t = re.sub(r'<section class="ao-huvud".*?</section>', lambda m: topp, t, count=1, flags=re.S)
    return t.replace('<section class="u-sek pf-sek pf-sek--ton"', '<section id="prislista" class="u-sek pf-sek pf-sek--ton"', 1)


# ---------- Myresjöhus: fabriken, så går det till och priser som myresjohus.se (granskad 2026-12-13) ----------
def ms_ahmed(sajt, rub='Vill du veta mer?'):
    return (f'<section class="ms-rost ms-ahmed" id="kontakta"><div class="u-inre"><img class="ms-rost__foto" src="images/team/ahmed-ragragui-ren.webp" alt="Ahmed Ragragui" loading="lazy">'
            f'<div class="ms-rost__kol"><h2>{rub}</h2><div class="ms-rost__tva"><div><h3>Prata med Ahmed</h3><p>Grundare, över 15 år i byggbranschen. Du når honom direkt, utan växel.</p><a class="ms-knapp" href="mailto:info@legohusstockholm.se">Mejla Ahmed</a></div>'
            f'<div><h3>Få ett pris</h3><p>En offert post för post, där det står vad som ingår och vad som tillkommer.</p><a class="ms-knapp" href="prototyp-ny/{sajt}/offert.html">Begär offert</a></div></div></div></div></section>')

def ms_fabrik(sajt, h1):
    F = [('images/fabrik/hallen-legohus-1200.webp', 'Fabrikshallen där husen byggs', 'Fabriken i Sverige', 'Husen byggs i vår egen fabrikshall i Sverige. Där sätts väggar, golv och tak ihop av samma lag, hus efter hus.', False),
         ('images/fabrik/vaggar-legohus-1200.webp', 'Väggar byggs på borden i fabriken', 'Planerat och byggt inomhus', 'Stomme, isolering och ångspärr sätts ihop på byggbord i jämn temperatur och fukt. Virket står aldrig ute i regnet.', False),
         ('images/foto/lyft-modul.webp', 'Ett element lyfts på plats med kran', 'Skyddad transport, snabbt montage', 'Elementen plastas in innan de lämnar hallen och körs färdiga till tomten. Där lyfts de på plats med kran, så montaget tar dagar i stället för månader.', False),
         ('images/hus-ny/isabelle-900.webp', 'Isabelle, 50 m², illustration', 'Samma metod, olika hus', 'Fem modeller på 30 till 90 m², med loft eller allt på ett plan. Metoden är densamma, men varje hus anpassas efter din tomt.', True)]
    kort = ''.join(f'<article class="msf-kort"><figure><img src="{b}" alt="{a}" loading="lazy">{"<span class=\"u-illu\">Illustration</span>" if ai else ""}</figure><div><h2>{r}</h2><p>{t}</p></div></article>' for b, a, r, t, ai in F)
    return f"""<div class="ms">
<div class="u-inre"><nav class="ms-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Start</a> › <a href="prototyp-ny/{sajt}/om-oss.html">Om Legohus</a> › Vår fabrik</nav></div>
<section class="ms-lista-topp"><div class="u-inre"><h1>{esc(h1)}</h1><p>Legohus Stockholm bygger attefallshus och fritidshus på 30–90 m² inomhus i vår egen fabrik i Sverige. Huset kommer i färdiga delar till din tomt och monteras på plats.</p></div></section>
<section class="ms-sek msf"><div class="u-inre"><div class="msf-rutnat">{kort}</div></div></section>
<section class="ms-sek ms-sek--beige"><div class="u-inre"><h2>Se hur det går till</h2><figure class="msf-film"><video autoplay muted loop playsinline poster="images/fabrik/fabrik-loop-poster.webp"><source src="images/fabrik/fabrik-loop.webm" type="video/webm"><source src="images/fabrik/fabrik-loop.mp4" type="video/mp4"></video><figcaption>Ett färdigt väggelement lyfts genom hallen</figcaption></figure></div></section>
{ms_ahmed(sajt)}
</div>"""

def ms_gang(sajt, h1, ing, info):
    S = [('Första samtalet', 'Du berättar om tomten, hur huset ska användas och ungefär när du vill vara i gång. Vi säger vad som är möjligt och vad som inte är det.', 'kontakt', 'Kontakta oss'),
         ('Modell och anpassning', 'Vi går igenom modellerna och gör de anpassningar som betyder något för just din plats. Du får en offert där det står vad som ingår och vad som tillkommer.', 'hus', 'Se husen'),
         ('Bygglov eller anmälan', 'Mindre komplementhus behöver sedan december 2025 varken bygglov eller anmälan för själva byggnaden, men installationerna anmäls ändå. Övriga hus kräver bygglov. Du är byggherre och lämnar in, vi tar fram underlaget.', 'attefallshus-regler', 'Läs reglerna'),
         ('Tillverkning', 'Huset byggs i Sverige, under tak. Väggar, golv och tak monteras i jämn temperatur och fuktnivå i stället för ute i väder och vind.', 'fabriken', 'Se fabriken'),
         ('Grund och anslutningar', 'Grunden ska vara gjuten och el, vatten och avlopp framdragna innan huset kommer, om du inte valt paketet med entreprenad. Vi säger vad som krävs och när.', 'grund-attefallshus', 'Om grunden'),
         ('Leverans och montage', 'Huset transporteras till tomten och monteras. Framkomlighet för lastbil och kranbil är det vanligaste som behöver lösas i förväg.', 'priser', 'Om frakt och pris'),
         ('Slutbesiktning', 'Genomgång av huset, punktlista på det som ska rättas, och överlämning. Du har haft samma kontakt hela vägen.', 'offert', 'Begär offert')]
    steg = ''.join(f'<li class="msg-steg" id="steg-{i}"><span class="msg-nr">{i}</span><div><p class="msg-et">Steg {i}</p><h2>{a}</h2><p>{b}</p>'
                   + (f'<a class="msg-lank" href="prototyp-ny/{sajt}/{f}.html">{l} →</a>' if f in info or f in ('hus', 'fabriken', 'offert') else '') + '</div></li>'
                   for i, (a, b, f, l) in enumerate(S, 1))
    return f"""<div class="ms">
<div class="u-inre"><nav class="ms-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Start</a> › Så fungerar det</nav></div>
<section class="ms-lista-topp"><div class="u-inre"><h1>{esc(h1)}</h1><p>{esc(ing)}</p><a class="ms-knapp ms-knapp--mork msg-forsta" href="#steg-1">Gå till första steget ↓</a></div></section>
<section class="ms-sek"><div class="u-inre"><ol class="msg-lista">{steg}</ol></div></section>
{ms_ahmed(sajt, 'Frågor om ditt bygge?')}
</div>
{relaterade(sajt, 'sa-fungerar-det', info)}"""

def ms_priser(sajt, h1, ing, kropp, info):
    d = next(x for x in MOD_DATA if x['fil'] == 'kupa-30'); hus = dict(MODELLER)[d['fil']]
    rader = ''.join(f'<li><span>{esc(n)}</span><b>{esc(pr.replace("Pris på förfrågan", "På förfrågan"))}</b></li>' for n, pr, _ in d['paket'])
    alla = ''.join(f'<a class="msp-hus" href="prototyp-ny/{sajt}/{x["fil"]}.html#paket"><img src="images/hus-ny/{dict(MODELLER)[x["fil"]]}-600.webp" alt="{esc(x["namn"])}, illustration" loading="lazy"><span><b>{esc(x["namn"])}</b> {esc(x["Byggyta"])}</span><em>{esc(franpris(x))}</em></a>' for x in MOD_DATA)
    FEM = [('Storleken', 'Den enskilt största posten. Priset per kvadratmeter sjunker något med större hus, men totalen stiger.'), ('Planlösningen', 'Fler väggar, fler våtrum och fler öppningar kostar mer än en öppen yta.'), ('Nivån på material', 'Kök, badrum och ytskikt är där spannet mellan lägsta och högsta nivå är störst.'), ('Tomten', 'Lutning, mark och framkomlighet för lastbil och kranbil avgör både grund och montage.'), ('Avståndet', 'Transporten är en verklig kostnad, och den växer med milen.')]
    fem = ''.join(f'<div class="msp-post"><h3>{a}</h3><p>{b}</p></div>' for a, b in FEM)
    fr = ''.join(re.findall(r'<details\b.*?</details>', kropp, re.S))
    return f"""<div class="ms">
<div class="u-inre"><nav class="ms-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Start</a> › Priser</nav></div>
<section class="ms-lista-topp"><div class="u-inre"><h1>{esc(h1)}</h1><p>{esc(ing)}</p></div></section>
<section class="ms-sek"><div class="u-inre"><article class="msp-exempel"><figure><img src="images/hus-ny/{hus}-900.webp" srcset="images/hus-ny/{hus}-900.webp 900w, images/hus-ny/{hus}-2400.webp 2400w" sizes="(max-width:900px) 100vw, 50vw" alt="{esc(d['namn'])}, illustration" loading="lazy"><span class="u-illu">Illustration</span></figure>
<div><p class="msg-et">Prisexempel</p><h2>{esc(d['namn'])}, {esc(d['Byggyta'])}</h2><p>Samma hus i fyra paket, från stommen du bygger vidare på själv till nyckelfärdigt på din grund.</p><ul class="msp-rader">{rader}</ul><a class="ms-knapp ms-knapp--mork" href="prototyp-ny/{sajt}/{d['fil']}.html#paket">Se vad som ingår</a></div></article></div></section>
<section class="ms-sek ms-sek--beige"><div class="u-inre"><h2>Fem hus, från-priser</h2><div class="msp-alla">{alla}</div><p class="msp-not">Priserna gäller inkl. moms. Leverans till tomten tillkommer enligt zon. Nyckelfärdig modul + entreprenad: slutpriset fastställs efter platsbesök och offert.</p></div></section>
<section class="ms-sek"><div class="u-inre u-smal"><h2>Det här styr priset</h2>{fem}</div></section>
{f'<section class="ms-sek ms-sek--beige"><div class="u-inre u-smal"><h2>Vanliga frågor om priset</h2><div class="u-fragor">{fr}</div></div></section>' if fr else ''}
{ms_ahmed(sajt, 'Vill du ha ett exakt pris?')}
</div>
{relaterade(sajt, 'priser', info)}"""

def ms_tomt(sajt, h1, ing, info):
    """Myresjöhus: vad får jag bygga som myresjohus.se/att-bygga-hus/om-detaljplan (granskad 2026-12-13): rubrikband, frågor som rubriker, teckenförklaring, säljare, formulär. Tomtkollen behålls."""
    t = tomtsida(sajt, h1, ing, info)
    i = t.index('<section class="ao-huvud">'); j = t.index('</section>', i) + len('</section>')
    Q = [('Vad är en detaljplan?', 'Detaljplanen är kommunens bestämmelser för området. Den avgör vad som får byggas på tomten: hur stort, hur högt och hur nära gränsen. Den syns i kommunens karta över detaljplaner, eller fråga bygglovsenheten.'),
         ('Vad får jag bygga utan bygglov?', 'Sedan 1 december 2025 får ett attefallshus vara 30 m² inom detaljplan och 50 m² utanför. Det behövs varken bygglov eller anmälan för själva huset, men installationerna anmäls.'),
         ('Hur nära tomtgränsen?', 'Står huset 4,5 meter eller mer från gränsen behövs inget mer. Ska det stå närmare krävs att grannen säger ja.'),
         ('Ligger tomten nära vatten?', 'Inom 100 meter från stranden gäller strandskydd. Då behövs dispens från kommunen innan du bygger.')]
    q = ''.join(f'<article class="mst-fraga"><span class="mst-nr">{k:02d}</span><h2>{a}</h2><p>{b}</p></article>' for k, (a, b) in enumerate(Q, 1))
    NYCKEL = [('Storlek', 'Största byggyta för ett nytt hus'), ('Nockhöjd', 'Högsta höjd till taknocken, 4,0 m utan bygglov'), ('Avstånd', 'Minsta avstånd till tomtgränsen'), ('Användning', 'Om huset får ha kök, badrum och eldstad'), ('Strandskydd', 'Om tomten ligger inom 100 m från vatten'), ('Mark', 'Jordart, berg och vatten i marken')]
    nyckel = ''.join(f'<li><b>{a}</b><span>{b}</span></li>' for a, b in NYCKEL)
    topp = f"""<div class="ms"><div class="u-inre"><nav class="ms-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Start</a> › <a href="prototyp-ny/{sajt}/sa-fungerar-det.html">Att bygga hus</a> › Vad får jag bygga?</nav></div>
<section class="ms-lista-topp"><div class="u-inre"><h1>{esc(h1)}</h1><p>{esc(ing)}</p><div class="mst-knappar"><a class="ms-knapp ms-knapp--mork" href="#rakna">Kolla din tomt</a><a class="ms-knapp ms-knapp--ram" href="#marken">Kolla marken</a></div></div></section>
<section class="ms-sek"><div class="u-inre"><div class="mst-fragor">{q}</div></div></section>
<section class="ms-sek ms-sek--beige"><div class="u-inre mst-nyckel"><div><h2>Det här styr vad du får bygga</h2><p>Sex saker avgör vilket hus som passar tomten. Kollen här nedanför räknar på de fem första, markkollen på den sista.</p></div><ul>{nyckel}</ul></div></section></div>"""
    t = t[:i] + topp + t[j:]
    k = t.index('<section class="u-sek pf-sek pf-sek--ton" id="marken">'); k = t.index('</section>', k) + len('</section>')
    return t[:k] + '\n<div class="ms">' + ms_ahmed(sajt, 'Osäker på vad som gäller?') + '</div>' + t[k:]

def alvsby_fabrik(sajt, h1):
    """Älvsbyhus: fabriken som alvsbyhus.se/om-alvsbyhus/vara-fordelar (granskad 2026-12-13): tillbakalänk, rubrik med ingress och pil, bildkarusell med etiketter, bild med kort som lappar över, kontaktruta."""
    def ak(bild, alt, chip, rub, txt, ai=False):
        il = '<span class="u-illu" style="position:absolute;left:12px;bottom:12px;padding:5px 12px;border-radius:999px;background:rgba(0,0,0,.55);color:#fff;font-size:12px">Illustration</span>' if ai else ''
        return f'<div class="ak"><div class="ak__bild" style="position:relative"><span class="chip">{chip}</span><img src="{bild}" alt="{alt}" loading="lazy">{il}</div><div class="ak__kropp"><h3>{rub}</h3><p>{txt}</p></div></div>'
    steg = ''.join((
        ak('images/fabrik/hallen-legohus-1200.webp', 'Fabrikshallen där husen byggs', 'Steg 1', 'Hallen', 'Den ljusa produktionshallen där husen byggs inomhus, oberoende av väder.'),
        ak('images/fabrik/vaggar-legohus-1200.webp', 'Väggar byggs på borden i fabriken', 'Steg 2', 'Väggarna byggs på bord', 'Stomme, isolering och ångspärr sätts ihop på byggbord i jämn temperatur.'),
        ak('images/fabrik/stommar-legohus-1200.webp', 'Färdiga väggstommar i trä', 'Steg 3', 'Färdiga stommar', 'Väggar, golv och tak blir färdiga delar innan de lämnar hallen.'),
        ak('images/fabrik/fonster-legohus-1200.webp', 'Fönster monteras och elementen plastas in', 'Steg 4', 'Fönster och inplastning', 'Fönstren sätts i och elementen plastas in inför leveransen.'),
        ak('images/inne/moduler-slap-900.webp', 'Husdelar på väg till tomten med lastbil, illustration', 'Steg 5', 'Leverans till tomten', 'De färdiga delarna körs ut till din tomt. Frakten räknas efter zon.', True),
        ak('images/foto/lyft-modul.webp', 'Ett element lyfts på plats med kran', 'Steg 6', 'Lyfts på plats', 'På tomten lyfts delarna på plats och monteras.'),
    ))
    return f"""<div class="iv-fab">
<div class="u-inre iv-fab__tillbaka"><a href="prototyp-ny/{sajt}/om-oss.html">← Om Legohus</a></div>
<section class="u-inre iv-fab__topp"><h1>{esc(h1)}</h1><p>Legohus Stockholm bygger attefallshus och fritidshus på 30–90 m² inomhus i vår egen fabrik i Sverige. Huset kommer i färdiga delar till din tomt och monteras på plats.</p><a class="pil" href="prototyp-ny/{sajt}/sa-fungerar-det.html">Så går det till</a></section>
<section class="karusell" aria-labelledby="fab-rub"><div class="karusell__topp"><h2 class="rub2" id="fab-rub">Från verkstad till tomt</h2></div><div class="bred" style="padding:0"><div class="spar">{steg}</div></div><div class="prickar" aria-hidden="true"></div></section>
<section class="u-inre iv-fab__par"><div class="par">
 <div class="par__bild"><img src="images/fabrik/laget-legohus-1200.webp" alt="Laget vid byggborden i fabriken" loading="lazy"></div>
 <div class="kort"><span class="chip">Vår fabrik</span><h3>Byggt under tak i Sverige</h3><p>Väggar, golv och tak byggs inomhus i jämn temperatur och fukt. Sedan lyfts de på plats på din tomt.</p><a class="pil" href="prototyp-ny/{sajt}/hus.html">Se våra hus</a></div>
</div></section>
<section class="u-inre iv-fab__fraga"><div><h2 class="rub2">Undrar du något?</h2><p>Du når oss direkt, utan växel och utan säljorganisation emellan.</p></div><div class="iv-person"><img src="images/team/ahmed-ragragui-ren.webp" alt="Ahmed Ragragui" loading="lazy"><div><p class="iv-person__namn">Ahmed Ragragui</p><p class="iv-person__roll">Grundare, över 15 år i byggbranschen</p><a class="iv-person__knapp" href="mailto:info@legohusstockholm.se">Mejla Ahmed</a></div></div></section>
</div>"""

def sn_fabrik(sajt, h1):
    """Sommarnöjen: fabriken som sommarnojen.se/hantverk (granskad 2026-12-13): bild med rubrikruta, stående bild till vänster och texten till höger, bild i texten, utspritt bildgalleri."""
    def f(n, t, kl=''):
        return f'<figure class="snf2-fig{kl}"><img src="images/fabrik/{n}.webp" alt="{esc(t)}" loading="lazy"><figcaption>{esc(t)}</figcaption></figure>'
    galleri = (f('hallen-legohus-1200', 'Hallen där husen byggs', ' snf2-fig--a') + f('stommar-legohus-1200', 'Färdiga väggstommar i trä', ' snf2-fig--b')
               + f('yttervaggar-legohus-1200', 'Färdiga ytterväggar i falurött', ' snf2-fig--c') + f('vaggar-legohus-1600', 'Väggar byggs på borden', ' snf2-fig--d')
               + f('fonster-legohus-1200', 'Fönstren monteras och plastas in', ' snf2-fig--e') + f('laget-legohus-1200', 'Laget vid byggborden', ' snf2-fig--f'))
    return f"""<div class="sn snr snf2">
<section class="sn-hjalte"><img src="images/fabrik/hero-fabrik-2000.webp" alt="Legohus fabrik, en röd fabrikshall med Legohus-skylt" fetchpriority="high"><div class="sn-hjalte__ruta"><h1>Vår fabrik</h1></div></section>
<section class="u-inre snr-rad">
 <aside class="snr-sida"><figure class="snr-stod"><img src="images/foto/montor-legohus-1000.webp" alt="Montör med Legohus-jacka kontrollerar en vägg" loading="lazy"></figure></aside>
 <article class="snr-text"><h2 class="snf2-rub">{esc(h1)}</h2><p class="snr-ingress">Legohus Stockholm bygger attefallshus och fritidshus på 30–90 m² inomhus i vår egen fabrik i Sverige. Huset kommer i färdiga delar till din tomt och monteras på plats.</p>
 <div class="u-prosa snr-prosa">
 <h2>Hallen</h2><p>Den ljusa produktionshallen där väggarna byggs inomhus, oberoende av väder.</p>
 <h2>Väggarna byggs på bord</h2><p>Stomme, isolering och ångspärr sätts ihop på byggbord i jämn temperatur.</p>
 <h2>Inplastat inför leverans</h2><p>Elementen plastas in innan de lämnar hallen och lyfts på plats på din tomt.</p>
 <figure class="snf2-ifig"><img src="images/fabrik/laget-legohus-1200.webp" alt="Laget vid byggborden" loading="lazy"><figcaption>Laget vid byggborden</figcaption></figure>
 <h2>Från första samtalet till besiktningen</h2><p>Du har samma kontakt hela vägen. Väggarna sätts ihop på byggbord, fönstren monteras och elementen plastas in innan de lämnar hallen.</p>
 </div>
 <p class="snf2-knappar"><a class="sn-knapp" href="images/fabrik/fabrik-film.mp4">Se filmen från hallen, 2 min</a><a class="sn-knapp sn-knapp--ram" href="prototyp-ny/{sajt}/offert.html">Begär offert</a></p></article>
</section>
<section class="u-inre snf2-film"><video autoplay muted loop playsinline poster="images/fabrik/fabrik-loop-poster.webp"><source src="images/fabrik/fabrik-loop.webm" type="video/webm"><source src="images/fabrik/fabrik-loop.mp4" type="video/mp4"></video><p>Ett färdigt väggelement lyfts genom hallen</p></section>
<section class="u-inre snf2-galleri" aria-label="Bilder från fabriken"><p class="snf2-not">Bilder från fabriken, bearbetade med vår logga.</p>{galleri}</section>
</div>
{formular(sajt)}"""

def fabriksgalleri():
    # Riktiga foton från fabriken (images/fabrik/FABRIK.md), i ordning från hall till leverans
    B = [('hallen-legohus', 'Hallen där husen byggs'), ('laget-legohus', 'Laget vid byggborden'), ('vaggar-legohus', 'Väggar byggs på borden'),
         ('stommar-legohus', 'Färdiga väggstommar i trä'), ('fonster-legohus', 'Fönstren monteras och plastas in'), ('yttervaggar-legohus', 'Färdiga ytterväggar i falurött')]
    fig = ''
    for n, t in B:
        stor = next((f'images/fabrik/{n}-{x}.webp' for x in (1600, 1200) if os.path.exists(os.path.join(ROT, 'images', 'fabrik', f'{n}-{x}.webp'))), None)
        if stor: fig += f'<figure><img src="{stor}" srcset="images/fabrik/{n}-800.webp 800w, {stor} 1600w" sizes="(max-width:700px) 50vw, 33vw" alt="{esc(t)}" loading="lazy"><figcaption>{esc(t)}</figcaption></figure>'
    return f'<section class="u-sek u-fabgal pf-sek"><div class="u-inre"><div class="pf-huvud"><p class="u-etikett">Från fabriken</p><h2>Från hall till leverans</h2><p>Bilder från fabriken, där väggar, golv och tak byggs under tak. Bearbetade bilder med vår logga.</p></div><div class="u-fabgal__rad">{fig}</div></div></section>'

# ---------- kör ----------
MOD_DATA = [modell(f) for f, _ in MODELLER]

def hv_fragor(sajt, start):
    """Frågor och svar som husverket.se/fragor-svar (granskad 2026-12-13): ljus topp, kategorier till vänster, frågor till höger, kontaktkort. Frågorna är startsidans."""
    faq = start[start.index('id="fragor"'):]; faq = faq[:faq.index('</section>')]
    alla = re.findall(r'<details><summary>(.*?)</summary>(.*?)</details>', faq, re.S)
    grupper = (('Husen', ('Var byggs', 'Vem håller')), ('Bygglov', ('bygglov',)), ('Priser', ('kostar', 'moms', 'exakt pris')))
    pil = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'
    meny, delar, tagna = '', '', set()
    for i, (rub, nyckel) in enumerate(grupper):
        fr = [(q, a) for q, a in alla if q not in tagna and any(n.lower() in q.lower() for n in nyckel)]
        tagna |= {q for q, _ in fr}
        meny += f'<a href="prototyp-ny/{sajt}/fragor-svar.html#{rub.lower()}"{" aria-current=\"true\"" if i == 0 else ""}>{rub}</a>'
        delar += f'<section class="hvf-grupp" id="{rub.lower()}"><h2>{rub}</h2>' + ''.join(f'<details class="hvf-fraga"><summary>{q}{pil}</summary><div>{a}</div></details>' for q, a in fr) + '</section>'
    return f"""<div class="hv hvf">
<section class="hvf-topp"><div class="u-inre">{hv_smula(sajt, 'Frågor och svar')}<h1>Frågor och svar</h1>
<p>Det är mycket att tänka på när man bygger nytt, och det finns regler som är bra att känna till innan du bestämmer dig. Här har vi samlat de vanligaste frågorna.</p>
<p>Hittar du inte svar på din fråga? Mejla oss på <a href="mailto:info@legohusstockholm.se">info@legohusstockholm.se</a> så hjälper vi dig.</p></div></section>
<div class="u-inre hvf-rad"><nav class="hvf-meny" aria-label="Kategorier">{meny}</nav><div class="hvf-lista">{delar}
<aside class="hvf-kontakt"><img src="images/team/ahmed-ragragui.webp" alt="Ahmed Ragragui" width="204" height="204" loading="lazy"><div><h2>Hittar du inte det du söker?</h2><p>Kontakta Ahmed, så hjälper vi dig att komma igång med ditt husprojekt.</p></div><a class="hvf-knapp" href="mailto:info@legohusstockholm.se">Mejla oss</a></aside>
</div></div></div>
<script>(function(){{var m=document.querySelectorAll('.hvf-meny a');if(!('IntersectionObserver' in window))return;var o=new IntersectionObserver(function(e){{e.forEach(function(x){{if(x.isIntersecting)m.forEach(function(a){{a.toggleAttribute('aria-current',a.hash==='#'+x.target.id)}})}})}},{{rootMargin:'-30% 0px -60% 0px'}});document.querySelectorAll('.hvf-grupp').forEach(function(g){{o.observe(g)}})}})();</script>"""

def sn_planer(sajt):
    """Sommarnöjen: planlösningar som sommarnojen.se/planlosningar (granskad 2026-12-13): bild med rubrik, bild + text, alla husens planer i rutnät."""
    kort = ''
    for d in MOD_DATA:
        src, alt = d['planer'][0]
        kort += (f'<article class="snp-kort"><a class="snp-kort__bild" href="prototyp-ny/{sajt}/{d["fil"]}.html#plan-rubrik"><img src="{src}" alt="{esc(alt)}" loading="lazy"></a>'
                 f'<div class="snp-kort__text"><h3>{esc(d["namn"])}<span>{esc(d["Byggyta"])}</span></h3><p class="snp-kort__rum">{esc(d["Rum"])}{(" · " + esc(d["Mått"])) if d.get("Mått") else ""}</p><p>{esc(d["text"])}</p>'
                 f'<p class="snp-kort__lankar"><a href="prototyp-ny/{sajt}/{d["fil"]}.html#plan-rubrik">Se planlösningen</a><a href="prototyp-ny/{sajt}/bygg-online.html?modell={d["fil"]}">Bygg online</a></p></div></article>')
    return f"""<div class="sn snp">
<section class="sn-hjalte"><img src="images/hus-ny/lilly-2400.webp" srcset="images/hus-ny/lilly-900.webp 900w, images/hus-ny/lilly-2400.webp 2400w" sizes="100vw" alt="Lilly, illustration" fetchpriority="high"><span class="u-illu">Illustration</span><div class="sn-hjalte__ruta"><h1>Planlösningar</h1></div></section>
<section class="u-inre snp-intro"><figure><img src="images/inne/lilly-kok-1600.webp" alt="Kök och vardagsrum i Lilly, illustration" loading="lazy"><span class="u-illu">Illustration</span></figure><div>
<h2>Välj planlösning efter hur du vill bo</h2>
<p class="snp-ingress">Fem hus från 30 till 90 m², från ett attefallshus med loft till ett hus med tre sovrum.</p>
<p>Samma hus går att bygga i flera storlekar. I Bygg online ser du planlösningen för varje storlek, och priset ändras direkt när du väljer.</p>
<p>Under varje planritning finns rummen och måtten. Klicka på ett hus för att se hela planen, med loft där det finns.</p>
</div></section>
<section class="snp-lista"><div class="u-inre"><div class="snp-rut">{kort}</div><p class="snp-knapp"><a class="sn-knapp" href="prototyp-ny/{sajt}/hus.html">Se alla våra hus</a></p></div></section>
</div>
{formular(sajt, 'Osäker på vilken planlösning du ska välja?')}"""

def sn_fragor(sajt, start):
    """Vanliga frågor som sommarnojen.se/vanliga-fragor (granskad 2026-12-13): rubrik, sökruta, grupper med etikett till vänster. Frågorna är startsidans."""
    grupper = ''
    faq = start[start.index('id="fragor"'):]; faq = faq[:faq.index('</section>')]
    for bit in faq.split('<div class="faq-grupp">')[1:]:
        rub, lista = re.search(r'<h2>(.*?)</h2>', bit).group(1), bit
        fr = ''.join(f'<details class="snf-fraga"><summary>{q.strip()}<span aria-hidden="true"></span></summary><div>{a}</div></details>'
                     for q, a in re.findall(r'<button type="button" aria-expanded="false">(.*?)<svg.*?</svg></button><div class="svar"><div>(.*?)</div></div>', lista, re.S))
        grupper += f'<section class="snf-grupp"><h2>{rub}</h2><div>{fr}</div></section>'
    return f"""{smula(sajt, 'Vanliga frågor')}
<div class="sn snk"><section class="u-inre snf">
<h1>Vanliga frågor och svar</h1>
<label class="snf-sok"><span class="u-dold">Sök efter en fråga</span><input type="search" placeholder="Sök efter en fråga" data-snf-sok><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/></svg></label>
<p>Att bygga ett hus innebär många beslut, både stora och små. Här har vi samlat svaren på de frågor vi oftast får innan ett projekt.</p>
<p>Hittar du inte svar på din fråga? Mejla oss på <a href="mailto:info@legohusstockholm.se">info@legohusstockholm.se</a> så återkommer vi.</p>
<p class="snf-tom" hidden>Ingen fråga matchar sökningen. <a href="prototyp-ny/{sajt}/kontakt.html">Fråga oss direkt.</a></p>
{grupper}
</section></div>
<script>(function(){{var i=document.querySelector('[data-snf-sok]');if(!i)return;var t=document.querySelector('.snf-tom');i.addEventListener('input',function(){{var q=i.value.trim().toLowerCase(),n=0;document.querySelectorAll('.snf-grupp').forEach(function(g){{var m=0;g.querySelectorAll('.snf-fraga').forEach(function(f){{var ok=!q||f.textContent.toLowerCase().indexOf(q)>-1;f.hidden=!ok;if(ok)m++;if(q&&ok)f.open=true}});g.hidden=!m;n+=m}});t.hidden=n>0}})}})();</script>
{formular(sajt, 'Kontakta oss så berättar vi gärna mer!')}"""

HV_RAM = {  # husverket.se-ramen (granskad 2026-12-13): bred bild, brödsmulor, rubrik + bildkort, kontaktkort, frågor
    'sa-fungerar-det': ('Steg för steg', 'images/foto/steg-for-steg.webp', 'Från vår fabrik till färdigt hus: väggarna byggs i fabriken, körs ut med kranbil, lyfts på plats och blir ett färdigt hus, illustration', 'images/inne/moduler-slap-900.webp', 'Husmoduler inplastade på släp inför leverans, illustration'),
    'fabriken': ('Vår fabrik', 'images/fabrik/vaggar-legohus-1600.webp', 'Väggelement i produktion i fabrikshallen', 'images/fabrik/hallen-legohus-1600.webp', 'Fabrikshallen där husen byggs'),
    'proffs': ('För proffs och tomtägare', 'images/inne/moduler-slap-1800.webp', 'Två Legohus-moduler på lastbilar, illustration', 'images/fabrik/stommar-legohus-1600.webp', 'Väggstommar i fabriken'),
    'om-oss': ('Om Legohus', 'images/fabrik/hero-fabrik-2000.webp', 'Fabriken där husen byggs', 'images/foto/lyft-modul.webp', 'Ett hus lyfts på plats'),
}

def hv_ram(sajt, namn, h1, ing, t):
    rub, hb, ha, kb, ka = HV_RAM[namn]
    t = re.sub(r'<div class="u-inre"><nav class="u-smula".*?</nav></div>', '', t, count=1, flags=re.S)
    m = re.search(r'<section class="(?:ao-huvud|pf-topp)[^"]*">.*?</section>\s*(?:<div class="u-inre fb-bild">.*?</div>)?', t, re.S)
    topp = f"""<div class="hvr-hjalte"><img src="{hb}" alt="{esc(ha)}" fetchpriority="high">{"<span class=\"u-illu\">Illustration</span>" if "/inne/" in hb or "illustration" in ha else ""}</div>
<div class="u-inre">{hv_smula(sajt, esc(rub))}</div>
<section class="u-inre hvk-topp hvr-topp"><div class="hvk-topp__rad"><div class="hvk-topp__text"><h1>{esc(h1)}</h1><p>{esc(ing)}</p>
<div class="hv-knappar"><a class="hv-knapp" href="prototyp-ny/{sajt}/offert.html">Begär offert</a><a class="hv-knapp hv-knapp--ram" href="prototyp-ny/{sajt}/kontakt.html">Kontakta oss</a></div></div>
<figure class="hvk-topp__bild">{"<span class=\"hvr-bild\">" if "illustration" in ka else ""}<img src="{kb}" alt="{esc(ka)}" loading="lazy">{"<span class=\"u-illu\">Illustration</span></span>" if "illustration" in ka else ""}</figure></div></section>"""
    if m: t = t[:m.start()] + topp + t[m.end():]
    slut = f"""<section class="hvk2 hvr-slut"><div class="u-inre">
<aside class="hvf-kontakt"><img src="images/team/ahmed-ragragui.webp" alt="Ahmed Ragragui" width="204" height="204" loading="lazy"><div><h2>Går du i husfunderingar?</h2><p>Ahmed hjälper dig vidare med nästa steg i ditt projekt.</p></div><a class="hvf-knapp" href="mailto:info@legohusstockholm.se">Mejla oss</a></aside>
<div class="hvk2-faq"><p class="hvk2-bricka">FAQ</p><h2>Frågor och svar</h2>{hv_faqlista()}<a class="hvf-knapp hvr-mer" href="prototyp-ny/{sajt}/fragor-svar.html">Visa fler frågor och svar</a></div>
</div></section>
"""
    i = t.find('<section class="u-sek u-form"')
    t = (t[:i] + slut + t[i:]) if i >= 0 else t + slut
    return '<div class="hv hvp hvr">' + t + '</div>'

def _motor_lankar():
    """Motorns filer, med samma versioner som prototyp/bygg-online.html läser in."""
    k = las(os.path.join(ROT, 'prototyp', 'bygg-online.html'))
    return re.findall(r'<link rel="modulepreload" href="[^"]+">', k), re.findall(r'<link rel="stylesheet" href="([^"]+)">', k)
_MP, _CSS = _motor_lankar()
MOTOR_FORLADD = ''.join(x for x in _MP if 'husritare-sida' not in x)
# Offertsidan: stillbilden av huset visas inte medan 3D-huset laddar; den används bara om 3D inte går att visa
OFF_3D_FORST = ("<script>(function(){var ok=false;try{ok=!(navigator.connection&&navigator.connection.saveData)&&!!document.createElement('canvas').getContext('webgl2')}catch(e){}"
                "if(!ok)return;var H=document.documentElement;H.classList.add('off-3d-vantar');"
                # hdr: studioljuset har hämtats; utan det ritas huset först i fel ljus och byter sedan
                "var o,sett=false,live0=0,hdr=false;try{new PerformanceObserver(function(l){l.getEntries().forEach(function(e){if(/\\.hdr(\\?|$)/.test(e.name))hdr=true})}).observe({type:'resource',buffered:true})}catch(e){hdr=true}"
                # slut: 3D gick inte att visa, stillbilden tar över
                "function slut(){H.classList.remove('off-3d-vantar','off-3d-klar');if(o)o.disconnect();clearTimeout(t)}function sen(){H.classList.remove('off-3d-vantar')}var t=setTimeout(sen,15000);"
                # lugn: huset tonas in först när ljuset är på plats och sex bildrutor i rad har gått jämnt (högst 1,5 s efter att motorn är klar)
                "function lugn(t0){var bra=0,sist=0;requestAnimationFrame(function steg(nu){if(!live0)return;var d=sist?nu-sist:99;sist=nu;bra=d<34?bra+1:0;var g=performance.now()-t0;"
                "if((bra>=6&&(hdr||g>900))||g>1500){H.classList.add('off-3d-klar');return}requestAnimationFrame(steg)})}"
                # bind: kopplar vakten till scenen; körs igen när hus eller paket byts utan omladdning
                "function bind(){var s=document.querySelector('[data-off-scen]');if(o)o.disconnect();if(!s||!window.MutationObserver)return slut();sett=false;live0=0;H.classList.remove('off-3d-klar');H.classList.add('off-3d-vantar');clearTimeout(t);t=setTimeout(sen,15000);"
                "o=new MutationObserver(function(){var d=s.querySelector('.off-scen__3d');if(d)sett=true;var live=s.classList.contains('off-scen--live');"
                "if(live&&!live0){live0=performance.now();clearTimeout(t);lugn(live0)}if(!live&&live0){live0=0;H.classList.remove('off-3d-klar')}if(sett&&!d)slut()});"
                "o.observe(s,{attributes:true,attributeFilter:['class'],childList:true,subtree:true})}"
                "window.__off3dAv=function(){if(o)o.disconnect();live0=0};window.__off3dOm=bind;document.addEventListener('DOMContentLoaded',bind)})();</script>")
# Offertsidan, Husverket: motorns sena delar och studioljuset hämtas direkt i stället för först när motorn ber om dem
def _sena_moduler():
    ut, sedda = [], set(re.findall(r'href="([^"]+)"', ''.join(_MP)))
    for fil in ('husritare.js', 'husritare-miljo.js', 'husritare-bebott.js', 'husritare-inne.js'):
        for m in re.findall(r"""(?:from\s+|import\()['"]\./([^'"]+\.js(?:\?v=\w+)?)['"]""", las(os.path.join(ROT, fil))):
            if m not in sedda: sedda.add(m); ut.append(m)
    return ''.join(f'<link rel="modulepreload" href="{m}">' for m in ut)
# Offertsidan, Husverket: byt hus eller paket utan att ladda om sidan. Offertrutan återställs till sin
# orörda form, adressen byts tyst och offert.js körs på nytt mot den; formuläret behåller det som skrivits.
OFF_BYT = ("<script>(function(){var lada=document.querySelector('.off.of');if(!lada||!history.replaceState)return;var ren=lada.innerHTML,H=document.documentElement,n=0,tur=0;"
           "var SL={'sadel-30':'kupa-30','sadel-40':'kupa-40'};"
           "function markera(){var q=new URLSearchParams(location.search),v={modell:q.get('modell')||'kupa-40',paket:q.get('paket')||'nyckelfardig'};"
           "document.querySelectorAll('[data-sno-val] a').forEach(function(a){var typ=a.parentNode.getAttribute('data-sno-val'),x={modell:v.modell,paket:v.paket},d=a.getAttribute('data-v');x[typ]=d;"
           "a.href=location.pathname+'?modell='+x.modell+'&paket='+x.paket+'#sno-val';if(v[typ]===d||(typ==='modell'&&SL[v.modell]===d))a.setAttribute('aria-current','true');else a.removeAttribute('aria-current')})}"
           "function byt(){var jag=++tur,lugn=matchMedia('(prefers-reduced-motion: reduce)').matches;lada.style.minHeight=lada.offsetHeight+'px';lada.style.transition=lugn?'none':'opacity .16s cubic-bezier(.23,1,.32,1)';lada.style.opacity='0';"
           "setTimeout(function(){if(jag!==tur)return;if(window.__off3dAv)__off3dAv();try{dispatchEvent(new Event('pagehide'))}catch(e){}"
           "lada.innerHTML=ren;delete H.dataset.offLive;delete H.dataset.offBild;H.classList.remove('off-klar');"
           "import(new URL('offert.js?v=20261216g&b='+(++n),document.baseURI).href).then(function(){if(jag!==tur)return;if(window.__off3dOm)__off3dOm();if(window.__offStart)__offStart();lada.style.transition=lugn?'none':'opacity .28s cubic-bezier(.23,1,.32,1)';lada.style.opacity='1';setTimeout(function(){if(jag===tur)lada.style.minHeight=''},400)},"
           "function(){location.reload()})},lugn?0:160)}"
           "document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('[data-sno-val] a');if(!a||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button)return;e.preventDefault();if(a.getAttribute('aria-current'))return;"
           "var u=new URL(a.href,document.baseURI);history.replaceState(history.state,'',u.pathname+u.search);markera();byt()})})();</script>")
# Offertsidan, Husverket: Önskad byggstart väljs i två rullistor i sajtens stil i stället för webbläsarens
# egen månadsruta. Det dolda fältet behåller sitt värde (ÅÅÅÅ-MM), så offert.js märker ingen skillnad.
OFF_START = ("<script>(function(){var MAN=['januari','februari','mars','april','maj','juni','juli','augusti','september','oktober','november','december'];"
             "function kla(){var f=document.getElementById('off-start');if(!f||f.dataset.klart)return;f.dataset.klart='1';var cs=getComputedStyle(f),ar0=new Date().getFullYear();"
             "var rad=document.createElement('div');rad.className='off-start-val';rad.style.cssText='display:grid;grid-template-columns:1.35fr 1fr;gap:8px';"
             "function lista(namn,tom,val){var s=document.createElement('select');s.setAttribute('aria-label',namn);s.style.cssText='width:100%;min-width:0;height:'+cs.height+';padding:0 12px;border:'+cs.border+';border-radius:'+cs.borderRadius+';background-color:'+cs.backgroundColor+';color:'+cs.color+';font:'+cs.font+';cursor:pointer';"
             "s.innerHTML='<option value=\"\">'+tom+'</option>'+val.map(function(v){return '<option value=\"'+v[0]+'\">'+v[1]+'</option>'}).join('');return s}"
             "var m=lista('Månad','Månad',MAN.map(function(n,i){return [('0'+(i+1)).slice(-2),n.charAt(0).toUpperCase()+n.slice(1)]})),ar=[];for(var i=0;i<5;i++)ar.push([String(ar0+i),String(ar0+i)]);var y=lista('År','År',ar);"
             "m.id='off-start-m';var et=document.querySelector('label[for=\"off-start\"]');if(et)et.htmlFor='off-start-m';"
             "var d=(f.value||'').split('-');if(d.length===2){y.value=d[0];m.value=d[1]}"
             "function skriv(){f.value=m.value&&y.value?y.value+'-'+m.value:'';f.dispatchEvent(new Event('input',{bubbles:true}));f.dispatchEvent(new Event('change',{bubbles:true}))}"
             "m.addEventListener('change',function(){if(m.value&&!y.value)y.value=String(ar0+(+m.value<=new Date().getMonth()+1?1:0));skriv()});y.addEventListener('change',skriv);"
             "rad.appendChild(m);rad.appendChild(y);f.insertAdjacentElement('afterend',rad);f.tabIndex=-1;f.setAttribute('aria-hidden','true');f.style.cssText='position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden;clip-path:inset(50%)'}"
             "window.__offStart=kla;addEventListener('load',kla)})();</script>")
def _publicerad_motor():
    import subprocess
    try: t = subprocess.run(['git', 'show', 'HEAD:offert.js'], cwd=ROT, capture_output=True, timeout=20).stdout.decode('utf-8', 'replace')
    except Exception: t = ''
    m = re.search(r"husritare\.js\?v=(\w+)", t) or re.search(r"husritare\.js\?v=(\w+)", las(os.path.join(ROT, 'offert.js')))
    return m.group(1) if m else ''
OFF_MOTOR_V = _publicerad_motor()
OFF_FORLADD_SENT = _sena_moduler() + '<link rel="preload" as="fetch" crossorigin href="images/hdri/studio-1k.hdr">'
# modellerna som motorn alltid hämtar: börja tidigt men med låg prioritet, så att de inte tränger undan motorns egna filer
OFF_FORLADD_SENT += ''.join(f'<link rel="preload" as="fetch" crossorigin fetchpriority="low" href="{h}">' for h in ('images/3d/elbil.glb?v=4', 'images/3d/volvo.glb?v=8', 'images/3d/laddbox.glb'))

RITA_FARG = {'alvsbyhus': ('#f7f6f2', '#1f3a2d', '#e3e0d3', '#2f6a4c', '"Overpass"'),
             'fiskarheden': ('#f7f6f2', '#2e3832', '#dcd5c6', '#3f6650', '"Lato"'),
             'husverket': ('#f7f6f2', '#3d2c21', '#e2d3bf', '#a4552f', '"DM Sans"'),
             'myresjohus': ('#f7f6f2', '#403d3d', '#d3d3cb', '#00524d', '"Inter"'),
             'sommarnojen': ('#f7f6f2', '#2b2420', '#ece2d7', '#7d2304', '"Hanken Grotesk"'),
             'sorselestugan': ('#f7f6f2', '#2a2b2a', '#dfe3e1', '#008869', '"Montserrat"')}
def rita_direkt(sajt, start):
    """Rita ditt hus utan mellansida: hela sidan är ritverktyget, klätt i sajtens färger av platta.js."""
    yta, text, spar, farg, snitt = RITA_FARG[sajt]
    namn = 'Rita ditt hus' if sajt == 'husverket' else 'Bygg ditt hus online'  # Husverket säger Rita, de andra Bygg online
    typsnitt = ''.join(re.findall(r'<link[^>]*fonts\.g[^>]*>', start))
    forladd = ''.join(_MP) + ''.join(f'<link rel="preload" as="style" href="{h}">' for h in _CSS)
    return f"""<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<base href="../../">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="theme-color" content="{yta}">
<title>{namn} – Legohus</title>
<meta name="description" content="Rita ditt hus i 3D och se priset direkt.">
{typsnitt}{forladd}
<style>
html,body{{height:100%;margin:0;background:{yta};color:{text};font-family:{snitt},system-ui,sans-serif;overflow:hidden}}
.rita{{position:fixed;inset:0;width:100%;height:100%;border:0;display:block;background:{yta}}}
.rita-tack{{position:fixed;inset:0;z-index:2;display:grid;place-content:center;justify-items:center;gap:18px;background:{yta};transition:opacity .35s cubic-bezier(.23,1,.32,1),visibility 0s .35s}}
.rita-tack.borta{{opacity:0;visibility:hidden;pointer-events:none}}
.rita-tack span{{display:block;width:132px;height:3px;border-radius:3px;background:{spar};overflow:hidden}}
.rita-tack span::after{{content:"";display:block;width:40%;height:100%;border-radius:3px;background:{farg};animation:rita-gar 1.1s cubic-bezier(.77,0,.175,1) infinite alternate}}
@keyframes rita-gar{{from{{transform:translateX(-20%)}}to{{transform:translateX(170%)}}}}
@media (prefers-reduced-motion:reduce){{.rita-tack{{transition:none}}.rita-tack span::after{{animation:none;width:100%}}}}
.rita-utan{{position:fixed;inset:0;display:grid;place-content:center;padding:24px;text-align:center}}
.rita-utan a{{color:inherit}}
</style>
</head>
<body>
<div class="rita-tack" data-rita-tack role="status" aria-label="Öppnar {namn}"></div>
<h1 style="position:absolute;width:1px;height:1px;margin:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap">{namn} i 3D</h1>
<iframe class="rita" data-rita title="{namn} i 3D" allow="fullscreen"></iframe>
<noscript><p class="rita-utan">{namn} behöver JavaScript. <a href="prototyp-ny/som-{sajt}.html">Tillbaka till startsidan</a></p></noscript>
<script src="prototyp-ny/platta.js?v=29"></script>
</body>
</html>
"""

# Villan på Grimvägen 12B i Järfälla, byggd av Legohus. Fakta och bilder från mäklarannonsen (lov finns).
VILLA_ANNONS = 'https://www.maklarringen.se/maklare/jarfalla/villa/jarfalla/jarfalla/vattmyra/grimvagen-12b-lg-obj5pqqk922mnz9s559v6?status=0'
VILLA_RUM = [('Boarea', '191 m²'), ('Rum', '7, varav 5–6 sovrum'), ('Tomt', '845 m²'), ('Våningar', '2'), ('Badrum', '2, helkaklade'), ('Byggår', '2026'),
             ('Entréplan', 'Hall, kök och vardagsrum i öppen planlösning, sovrum, badrum, tvättstuga'), ('Övre plan', 'Fyra sovrum, två med klädkammare, badrum och allrum')]
VILLA_MAT = [('Grund', 'Betongplatta'), ('Stomme och bjälklag', 'Trä'), ('Fasad', 'Trä'), ('Tak', 'Betongpannor'), ('Fönster', '3-glas från Elitfönster'),
             ('Kök', 'Ballingslöv, vitvaror från Neff'), ('Badrum', 'Kakel från Höganäs, el-golvvärme'), ('Golv', 'Ekparkett, 1-stav, mattlackad'),
             ('Innerdörrar', 'Swedoor'), ('Värme', 'Frånluftsvärmepump Qvantum QE6, golvvärme i nedre plan, radiatorer uppe'), ('Pool', 'Glasfiberpool med skjutbart glastak')]
VILLA_BILDER = [('ai-kok', 'Kök och matplats'), ('kok-oppet', 'Köket från Ballingslöv'), ('kok-vardagsrum', 'Kök och vardagsrum i ett'),
                ('vardagsrum-ljus', 'Vardagsrummet'), ('kok-skap', 'Skåpväggen i köket'),
                ('ai-hall', 'Hallen'), ('ai-badrum', 'Badrum, entréplan'), ('ai-sovrum', 'Sovrum, entréplan'), ('tvatt', 'Tvättstugan'),
                ('ovre-hall', 'Övre plan med trappan'), ('sovrum', 'Sovrum, övre plan'), ('sovrum-2', 'Sovrum, övre plan'), ('badrum-uppe', 'Badrum, övre plan')]
VILLA_PLAN = [('plan-entre', 'Entréplan'), ('plan-ovre', 'Övre plan'), ('plan-entre-kokso', 'Entréplan, med köksö'), ('plan-ovre-alt', 'Övre plan, med klädkammare')]
VILLA_STIL = '''<style>
.hvv-galleri{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.hvv-galleri figure{margin:0;position:relative;border-radius:14px;overflow:hidden;aspect-ratio:3/2;background:#eee}
.hvv-galleri figure:nth-child(9n+1){grid-column:span 2;grid-row:span 2;aspect-ratio:auto}
.hvv-galleri img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .5s cubic-bezier(.23,1,.32,1)}
.hvv-galleri figure:hover img{transform:scale(1.03)}
.hvv-galleri figcaption{position:absolute;left:10px;bottom:10px;background:rgba(255,255,255,.92);color:#222;font-size:12px;font-weight:600;padding:4px 10px;border-radius:999px}
.hvv-plan .hv-plan__bilder{max-width:1100px;grid-template-columns:repeat(2,minmax(0,1fr))}
.hvv-fakta{list-style:none;padding:0;margin:0 0 14px;display:grid;grid-template-columns:1fr 1fr;gap:10px}
.hvv-fakta li{background:var(--hv-gra,#f4f2ee);border-radius:10px;padding:10px 12px;font-size:13px;color:#555}
.hvv-fakta strong{display:block;font-size:18px;color:#222}
.hvv-panel .hv-knapp{width:100%;justify-content:center;margin-top:4px}
.hvv-panel .hv-panel__prata{flex-wrap:wrap}.hvv-panel .hv-panel__prata span{flex:1 1 10em}.hvv-panel .hv-panel__prata .hv-knapp{width:auto;margin-top:0}
.hvv-annons{display:block;text-align:center;font-size:13px;margin-top:12px;color:inherit}
@media (max-width:980px){.hvv-galleri{grid-template-columns:1fr 1fr}}
@media (max-width:620px){.hvv-galleri{grid-template-columns:1fr}.hvv-galleri figure:nth-child(9n+1){grid-column:auto;grid-row:auto;aspect-ratio:3/2}.hvv-plan .hv-plan__bilder{grid-template-columns:1fr}}
@media (prefers-reduced-motion:reduce){.hvv-galleri img{transition:none}}
</style>'''

def hv_villa(sajt):
    b = lambda n, w: f'images/villa/grimvagen-{n}-{w}.webp'
    lista = lambda xs: ''.join(f'<li><span>{esc(a)}</span><span>{esc(c)}</span></li>' for a, c in xs)
    tum = [('ai-kok', 'Köket'), ('kok-vardagsrum', 'Vardagsrummet'), ('ai-sovrum', 'Sovrum'), ('ai-badrum', 'Badrummet')]
    tummar = '<button type="button" class="hv-tumme" aria-pressed="true" data-bild="images/inne/villa-kvall-1248.webp" data-srcset="images/inne/villa-kvall-900.webp 900w, images/inne/villa-kvall-1248.webp 1248w"><img src="images/inne/villa-kvall-900.webp" alt="" loading="lazy"><span class="u-dold">Villan</span></button>' + ''.join(f'<button type="button" class="hv-tumme" aria-pressed="false" data-bild="{b(n,1600)}" data-srcset="{b(n,900)} 900w, {b(n,1600)} 1600w"><img src="{b(n,900)}" alt="" loading="lazy"><span class="u-dold">{t}</span></button>' for i, (n, t) in enumerate(tum))
    gal = ''.join(f'<figure><img src="{b(n,900)}" srcset="{b(n,900)} 900w, {b(n,1600)} 1600w" sizes="(max-width:620px) 100vw, {"50vw" if i % 9 == 0 else "25vw"}" alt="{esc(t)} i villan på Grimvägen" loading="lazy" width="900" height="600"><figcaption>{esc(t)}</figcaption></figure>' for i, (n, t) in enumerate(VILLA_BILDER))
    plan = ''.join(f'<figure><img src="{b(n,1200)}" alt="Planritning, {esc(t).lower()}" loading="lazy"><figcaption>{esc(t)}</figcaption></figure>' for n, t in VILLA_PLAN)
    return f'''{VILLA_STIL}<div class="hv">
<div class="u-inre">{hv_smula(sajt, f'<a href="prototyp-ny/{sajt}/hus.html">Hus</a>', 'Villor')}</div>
<div class="u-inre hv-modell">
 <div class="hv-modell__vanster">
  <div class="hv-huvudbild"><img src="images/inne/villa-kvall-1248.webp" srcset="images/inne/villa-kvall-900.webp 900w, images/inne/villa-kvall-1248.webp 1248w" sizes="(max-width:980px) 100vw, 56vw" alt="Vit villa i två plan med pool en sommarkväll" fetchpriority="high"><a class="hv-fler" href="prototyp-ny/{sajt}/villa-grimvagen.html#inuti">Visa alla bilder</a></div>
  <div class="hv-tummar" role="group" aria-label="Byt bild">{tummar}</div>
  <h1>Vi bygger villor</h1>
  <ul class="hv-fakta"><li>{hv_ikon("yta")}191 m²</li><li>{hv_ikon("rum")}7 rum</li><li>{hv_ikon("matt")}Tomt 845 m²</li></ul>
  <p class="hv-text">Vi bygger villor också, inte bara attefallshus och fritidshus. Här är en villa i två plan som vi har byggt på Grimvägen 12B i Vattmyra, Järfälla: 191 m² med kök och vardagsrum i öppen planlösning, fyra sovrum på övre plan och pool på baksidan. Vill du ha en liknande villa bygger vi den efter din tomt och dina önskemål.</p>
  <div class="hv-dragspel"><details class="hv-drag" open><summary>{hv_ikon("dok")}Rum och ytor</summary><ul class="u-lista">{lista(VILLA_RUM)}</ul></details><details class="hv-drag"><summary>{hv_ikon("mat")}Material och teknik</summary><ul class="u-lista">{lista(VILLA_MAT)}</ul></details></div>
 </div>
 <aside class="hv-panel hvv-panel"><div class="hv-panel__ruta"><p class="hv-panel__typ">Villa vi har byggt · 2026</p><p class="hv-panel__rub">Grimvägen 12B, Järfälla</p>
  <ul class="hvv-fakta"><li><strong>191 m²</strong>Boarea</li><li><strong>7 rum</strong>5–6 sovrum</li><li><strong>845 m²</strong>Tomt</li><li><strong>2026</strong>Byggår</li></ul>
  <a class="hv-knapp" href="prototyp-ny/{sajt}/villa-grimvagen.html#skriv">Vill du ha en liknande villa?</a>
  <a class="hvv-annons" href="{VILLA_ANNONS}" target="_blank" rel="noopener">Villan är till salu, se annonsen</a></div>
  <div class="hv-panel__ruta hv-panel__prata"><img src="images/team/ahmed-ragragui-ren.webp" alt="" width="44" height="44" loading="lazy"><span><b>Prata med Ahmed</b>om att bygga en villa</span><a class="hv-knapp hv-knapp--ram" href="mailto:info@legohusstockholm.se">Mejla oss</a></div></aside>
</div>
<section class="hv-inne" id="inuti"><div class="u-inre"><div class="hv-inne__huvud"><p class="hv-chip">Inuti</p><h2>Villan på Grimvägen, rum för rum</h2><p>Bilder inifrån villan vi har byggt i Järfälla.</p></div>
<div class="hvv-galleri">{gal}</div></div></section>
<section class="hv-plan hvv-plan" id="plan-rubrik"><div class="u-inre"><div class="hv-plan__verktyg"><span>Planlösning</span></div>
 <h2>Planlösningen på Grimvägen, 191 m²</h2><div class="hv-plan__bilder">{plan}</div><ul class="hv-plan__rum">{lista(VILLA_RUM[:6])}</ul></div></section>
</div>
{formular(sajt, "Bygga en villa som den här?", "Villa")}'''


VILLA_TEXT = ('Vi bygger villor också, inte bara attefallshus och fritidshus. Här är en villa i två plan som vi har byggt på Grimvägen 12B i Vattmyra, Järfälla: '
              '191 m² med kök och vardagsrum i öppen planlösning, fyra sovrum på övre plan och pool på baksidan. Vill du ha en liknande villa bygger vi den efter din tomt och dina önskemål.')
_vb = lambda n, w: f'images/villa/grimvagen-{n}-{w}.webp'
_VK = ('images/inne/villa-kvall-1248.webp', 'images/inne/villa-kvall-900.webp 900w, images/inne/villa-kvall-1248.webp 1248w')
_vl = lambda xs: ''.join(f'<li><span>{esc(a)}</span><span>{esc(c)}</span></li>' for a, c in xs)
_vplan = lambda: ''.join(f'<figure><img src="{_vb(n,1200)}" alt="Planritning, {esc(t).lower()}" loading="lazy"><figcaption>{esc(t)}</figcaption></figure>' for n, t in VILLA_PLAN)
_SN_FUNK_JS = eval(re.search(r'\n    funk_js = ("<script>.*?</script>")\n', open(__file__, encoding='utf-8').read()).group(1))

def sn_villa(sajt):
    pil = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
    funk_rad = f'<div class="sn-funk__rad" role="group" aria-label="Styr bilderna"><span class="sn-funk__linje"><i></i></span><span class="sn-funk__tal" aria-live="polite">01 / 01</span><button type="button" class="sn-funk__knapp" data-sf="-1" aria-label="Föregående">{pil}</button><button type="button" class="sn-funk__knapp" data-sf="1" aria-label="Nästa">{pil}</button></div>'
    funk = ''.join(f'<figure class="sn-funk__kort"><span class="sn-funk__bild"><img src="{_vb(n,1600)}" srcset="{_vb(n,900)} 900w, {_vb(n,1600)} 1600w" sizes="(max-width:760px) 85vw, 45vw" alt="{esc(t)} i villan på Grimvägen" loading="lazy"></span><figcaption><strong>{esc(t)}</strong></figcaption></figure>' for n, t in VILLA_BILDER)
    ingar = ''.join(f'<li><span>{i:02d}</span>{esc(a)}, {esc(b)}</li>' for i, (a, b) in enumerate(VILLA_RUM[:6], 1))
    samm = ''.join(f'<div class="sn-samm__grupp"><h3>{g}</h3><dl>{"".join(f"<div><dt>{esc(k)}</dt><dd>{esc(v)}</dd></div>" for k, v in rader)}</dl></div>' for g, rader in
                   [('Ytor', VILLA_RUM[:4]), ('Planer', VILLA_RUM[6:]), ('Stomme och skal', VILLA_MAT[:5]), ('Inne', VILLA_MAT[5:])])
    return f'''<div class="sn">
<nav class="u-inre sn-smula sn-smula--mork" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Hem</a> › <a href="prototyp-ny/{sajt}/hus.html">Våra hus</a> › Villor</nav>
<figure class="u-inre snv-bild"><img src="{_VK[0]}" srcset="{_VK[1]}" sizes="(max-width:1300px) 100vw, 1240px" width="1248" height="832" alt="Vit villa i två plan med pool en sommarkväll" fetchpriority="high"></figure>
<section class="u-inre sn-intro"><div><h1 class="snv-h1">Vi bygger villor</h1><h2>Villan på Grimvägen 12B, Järfälla</h2><p>{esc(VILLA_TEXT)}</p><p class="sn-intro__pris">Byggd 2026 · 191 m² · 7 rum</p></div><div><p class="sn-etikett">Villan i korthet</p><ol class="sn-ingar">{ingar}</ol></div></section>
<section class="u-inre sn-funk" id="bilder"><div class="sn-funk__topp"><h2>Villan rum för rum</h2>{funk_rad}</div><div class="sn-funk__spar" tabindex="0" aria-label="Bilder från villan">{funk}</div>{_SN_FUNK_JS}</section>
<section class="u-inre sn-plan" id="plan-rubrik"><div class="sn-plan__topp"><h2>Planlösning</h2><a href="{VILLA_ANNONS}" target="_blank" rel="noopener">Se annonsen</a></div><div class="sn-plan__bild sn-plan__bild--villa">{_vplan()}</div></section>
<section class="u-inre sn-samm"><h2>Sammanfattning</h2><div>{samm}</div></section>
</div>
<style>.snv-bild{{margin-top:16px!important;margin-bottom:0!important}}.snv-bild img{{display:block;width:auto;max-width:100%;height:auto;max-height:calc(100svh - 190px);margin:0 auto;border-radius:var(--u-br,16px)}}@media(max-width:760px){{.snv-bild img{{max-height:none;width:100%}}}}.sn-intro .snv-h1{{font-size:clamp(36px,4vw,56px)!important;line-height:1.05;margin:0 0 14px!important}}.sn-plan__bild--villa{{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px 40px;max-width:900px;margin:0 auto}}.sn-plan__bild--villa figure{{margin:0}}.sn-plan__bild--villa img{{width:100%;height:auto;mix-blend-mode:multiply}}@media(max-width:760px){{.sn-plan__bild--villa{{grid-template-columns:1fr}}}}</style>
{formular(sajt, "Bygga en villa som den här?", "Villa")}'''

def alvsby_villa(sajt):
    bilder = [(_VK[0], _VK[1], 'Vit villa i två plan med pool en sommarkväll')] + [(_vb(n,1600), f'{_vb(n,900)} 900w, {_vb(n,1600)} 1600w', f'{t} i villan på Grimvägen') for n, t in VILLA_BILDER]
    spel = ''.join(f'<figure><img src="{s}" srcset="{ss}" sizes="(max-width:900px) 88vw, 62vw" alt="{esc(a)}"{" fetchpriority=\"high\"" if i == 0 else " loading=\"lazy\""}></figure>' for i, (s, ss, a) in enumerate(bilder))
    fakta = ''.join(f'<div><dt>{esc(k)}</dt><dd>{esc(v)}</dd></div>' for k, v in VILLA_RUM[:6])
    dragspel = (f'<details class="iv-drag" id="plan-rubrik" open><summary>Planlösning</summary><div><ul class="u-lista">{_vl(VILLA_RUM[6:])}</ul><div class="iv-planer">{_vplan()}</div></div></details>'
                f'<details class="iv-drag"><summary>Material och teknik</summary><div><ul class="u-lista">{_vl(VILLA_MAT)}</ul></div></details>')
    kort_ = (f'<aside class="iv-kort"><div class="iv-kort__topp"><span class="iv-chip">Villa</span><h1>Vi bygger villor</h1><p class="iv-pris">Byggd 2026 i Järfälla</p></div>'
             f'<div class="iv-knappar"><a class="iv-knapp iv-knapp--fylld" href="prototyp-ny/{sajt}/kontakt.html">Kontakta oss</a><a class="iv-knapp iv-knapp--gra" href="{VILLA_ANNONS}" target="_blank" rel="noopener">Se annonsen</a></div>'
             f'<dl class="iv-fakta"><p>Fakta</p>{fakta}</dl></aside>')
    return f'''<div class="iv">
<div class="u-inre"><nav class="u-smula" aria-label="Brödsmulor"><a href="prototyp-ny/som-{sajt}.html">Start</a> / <a href="prototyp-ny/{sajt}/hus.html">Våra hus</a> / Villor</nav></div>
<div class="iv-spel" tabindex="0" aria-label="Bilder från villan">{spel}</div>
<div class="u-inre iv-huvud">
 <div class="iv-vanster">{kort_}</div>
 <div class="iv-hoger"><h2>Villan på Grimvägen 12B, Järfälla – 191 m²</h2><p class="iv-ingress">{esc(VILLA_TEXT)}</p>{dragspel}</div>
</div>
</div>
{formular(sajt, "Bygga en villa som den här?", "Villa")}'''


def bygg():
    rapport = []
    for sajt in SAJTER:
        start = las(os.path.join(P, f'som-{sajt}.html'))
        sidor = {x for x in re.findall(r'href="(?:prototyp-ny/' + sajt + r'/)?([a-z0-9-]+)\.html', start) if os.path.exists(os.path.join(ROT, x + '.html'))} - EJ_SIDA
        sidor |= {'hus', 'fabriken'} | {x for x in EXTRA_SIDOR if os.path.exists(os.path.join(ROT, x + '.html'))}
        if sajt == 'husverket':  # guiderna ligger på Alla hus-sidan, inte på startsidan
            sidor |= {x for x in re.findall(r'href="prototyp-ny/husverket/([a-z0-9-]+)\.html', GUIDER_HV) if os.path.exists(os.path.join(ROT, x + '.html'))} - EJ_SIDA
        lank = lankare(sajt, sidor)
        fore, efter, stil = skal(sajt)
        fore, efter = lanka_om(fore, lank), lanka_om(efter, lank)
        ut = os.path.join(P, sajt)
        artiklar = sorted(sidor - MODELLFIL - {'hus', 'fabriken'})
        info = {}
        for namn in artiklar:
            a = artikel(namn, lank); info[namn] = (a[0], a[1], a[2])
        GUIDER[sajt] = info
        SIDOR[sajt] = sidor | set(info)
        for d in MOD_DATA:
            if d['fil'] in sidor:
                skriv(os.path.join(ut, d['fil'] + '.html'), sida(sajt, fore, efter, stil, d['namn'], d['text'], modellsida(sajt, d, dict(MODELLER)[d['fil']], stil)))
        skriv(os.path.join(ut, 'hus.html'), sida(sajt, fore, efter, stil, 'Alla hus', 'Fem hus på 30–90 m².', hussida(sajt, sidor)))
        h1, inn = fabriksida(sajt, lank)
        if sajt == 'husverket': inn = hv_ram(sajt, 'fabriken', 'Produktion och kapacitet', h1, inn)
        if sajt == 'sommarnojen': inn = sn_fabrik(sajt, h1)
        if sajt == 'alvsbyhus': inn = alvsby_fabrik(sajt, h1)
        if sajt == 'myresjohus': inn = ms_fabrik(sajt, h1)
        skriv(os.path.join(ut, 'fabriken.html'), sida(sajt, fore, efter, stil, 'Fabriken', h1, inn))
        off = sida(sajt, fore, efter, stil, 'Offert', 'Begär din offert.', sn_offert(sajt, offertsida(sajt)) if sajt == 'sommarnojen' else hv_offert(sajt, offertsida(sajt)) if sajt == 'husverket' else ss_offert(sajt, offertsida(sajt)) if sajt == 'sorselestugan' else iv_offert(sajt, offertsida(sajt)) if sajt == 'alvsbyhus' else fh_offert(sajt, offertsida(sajt)) if sajt == 'fiskarheden' else ms_offert(sajt, offertsida(sajt)) if sajt == 'myresjohus' else offertsida(sajt))
        if sajt in ('husverket', 'alvsbyhus'):  # förfrågan skickas direkt via skicka.php, ingen text om mejlprogram
            off = off.replace('<p class="off-form__not">Ditt e-postprogram öppnas med förfrågan ifylld. Du trycker skicka där.</p>', '')
        if sajt == 'husverket': off = off.replace('</head>', MOTOR_FORLADD + OFF_FORLADD_SENT + OFF_3D_FORST + '</head>', 1)
        # förladda samma motorfil som den publicerade offert.js faktiskt läser in; annars hämtas motorn två gånger
        if sajt == 'husverket': off = off.replace('</body>', OFF_BYT + OFF_START + '</body>', 1)
        if sajt == 'husverket' and OFF_MOTOR_V: off = re.sub(r'(rel="modulepreload" href="husritare\.js\?v=)\w+', r'\g<1>' + OFF_MOTOR_V, off, 1)
        skriv(os.path.join(ut, 'offert.html'), off)
        # knapparna Rita ditt hus och Bygg online går rakt in i ritverktyget, utan mellansida
        with open(os.path.join(ut, 'bygg-online.html'), 'w', encoding='utf-8') as h: h.write(rita_direkt(sajt, start))
        for namn in artiklar:
            h1, ing, inn = artikelsida(sajt, namn, lank, start, info)
            if sajt == 'husverket' and namn in HV_RAM: inn = hv_ram(sajt, namn, h1, ing, inn)
            skriv(os.path.join(ut, namn + '.html'), sida(sajt, fore, efter, stil, h1, ing or h1, inn))
        if sajt in ('sommarnojen', 'alvsbyhus'):
            skriv(os.path.join(ut, 'villa-grimvagen.html'), sida(sajt, fore, efter, stil, 'Villor', 'Legohus bygger villor. Se villan vi har byggt på Grimvägen 12B i Järfälla, 191 m², med bilder, planlösning och material.', sn_villa(sajt) if sajt == 'sommarnojen' else alvsby_villa(sajt)))
        if sajt == 'husverket':
            skriv(os.path.join(ut, 'villa-grimvagen.html'), sida(sajt, fore, efter, stil, 'Villor', 'Legohus bygger villor. Se villan vi har byggt på Grimvägen 12B i Järfälla, 191 m², med bilder, planlösning och material.', hv_villa(sajt)))
            skriv(os.path.join(ut, 'fragor-svar.html'), sida(sajt, fore, efter, stil, 'Frågor och svar', 'Svar på de vanligaste frågorna om våra hus.', hv_fragor(sajt, start)))
        if sajt == 'sommarnojen':
            skriv(os.path.join(ut, 'planlosningar.html'), sida(sajt, fore, efter, stil, 'Planlösningar', 'Alla husens planlösningar, från 30 till 90 m².', sn_planer(sajt)))
            skriv(os.path.join(ut, 'vanliga-fragor.html'), sida(sajt, fore, efter, stil, 'Vanliga frågor och svar', 'Svar på de vanligaste frågorna om våra hus.', sn_fragor(sajt, start)))
        rapport.append(f'{sajt}: {len(sidor) + 1} sidor')
    print('\n'.join(rapport))

def ahmed_svar():
    """Ahmeds svar i chattbubblan: bara frågor och svar som redan står på Husverkets sidor."""
    import glob, json
    rot = os.path.dirname(os.path.abspath(__file__))
    ut, sedda = [], set()
    filer = [os.path.join(rot, 'som-husverket.html')] + sorted(glob.glob(os.path.join(rot, 'husverket', '*.html')))
    for f in filer:
        t = open(f, encoding='utf-8').read()
        tm = re.search(r'<title>(.*?)</title>', t, re.S)
        titel = html.unescape(re.sub(r'\s*[–|-].*$', '', tm.group(1)).strip()) if tm else ''
        for q, a in re.findall(r'<details[^>]*>\s*<summary[^>]*>(.*?)</summary>(.*?)</details>', t, re.S):
            q = html.unescape(re.sub(r'<[^>]+>', '', q))
            q = re.sub(r'^\s*\d{1,2}\s+', '', q).strip()
            if not q.endswith('?') or q.lower() in sedda: continue
            a = re.sub(r'<(?!/?(?:a|strong|em|br)\b)[^>]+>', ' ', a)
            a = re.sub(r'\s+', ' ', a).strip()
            if len(re.sub(r'<[^>]+>', '', a)) < 20: continue
            sedda.add(q.lower())
            ut.append({'q': q, 'a': a, 's': 'prototyp-ny/' + os.path.relpath(f, rot).replace('\\', '/'), 't': titel})
    with open(os.path.join(rot, 'husverket', 'ahmed.json'), 'w', encoding='utf-8') as h:
        json.dump(ut, h, ensure_ascii=False, separators=(',', ':'))
    return len(ut)

# Husverkets startsida nr 2: samma sida, men heron är fabriksfilmen från Sommarnöjen över hela skärmen
HV_FILM_STIL = """<style>/* Filmhero: fabriksfilmen fyller hela skärmen, texten nere till vänster så filmen får vara ifred */
.hero.hero--film{height:100svh!important;min-height:560px;max-height:none!important;background:#1b1512;color:#fff}
body:has(>.prov) .hero.hero--film{height:calc(100svh - 30px)!important}
.hero--film video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.hero.hero--film::after{display:block!important;background:linear-gradient(0deg,rgba(30,17,9,.74),rgba(30,17,9,.36) 34%,rgba(30,17,9,0) 60%),linear-gradient(180deg,rgba(30,17,9,.42),rgba(30,17,9,0) 22%)}
.hero--film .inre{justify-content:flex-end;padding-bottom:clamp(40px,7vh,84px)}
.hero--film h1,.hero--film p{color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.4),0 2px 18px rgba(0,0,0,.32)}
.hero-paus{position:absolute;right:clamp(16px,2.6vw,40px);bottom:112px;z-index:2;width:48px;height:48px;display:grid;place-items:center;border:0;border-radius:50%;background:rgba(255,255,255,.92);color:var(--brun);cursor:pointer;transition:background-color .2s ease,transform .16s ease}
.hero-paus:hover{background:#fff}.hero-paus:active{transform:scale(.95)}.hero-paus:focus-visible{outline:3px solid #fff;outline-offset:3px}
.hero-paus svg{width:16px;height:16px}.hero-paus .spela,.hero--film.paus .hero-paus .pausa{display:none}.hero--film.paus .hero-paus .spela{display:block}
@media (max-width:560px){body:has(>.prov) .hero.hero--film{height:calc(100svh - 49px)!important}.hero.hero--film::after{background:linear-gradient(0deg,rgba(30,17,9,.82),rgba(30,17,9,.58) 30%,rgba(30,17,9,0) 56%),linear-gradient(180deg,rgba(30,17,9,.42),rgba(30,17,9,0) 22%)}
.hero--film .inre{height:100%;justify-content:flex-end;align-items:flex-start;text-align:left;padding:0 84px 32px var(--pad)}
.hero--film h1{font-size:34px;line-height:1.15}.hero.hero--film p{margin:10px 0 18px;line-height:1.45;max-width:calc(100vw - 112px)}.hero--film .knapp-pill{align-self:flex-start;background:#fff;color:var(--brun)}}
@media (orientation:landscape) and (max-height:520px){.hero.hero--film,body:has(>.prov) .hero.hero--film{min-height:0}.hero--film .inre{padding-bottom:18px}.hero-paus{bottom:84px}}
</style>"""
HV_FILM = """<video id="hero-film" muted loop playsinline preload="auto" poster="images/video/hero-video-1080-poster.webp" aria-label="Drönarfilm över Legohus fabrik och in i hallen"></video>"""
HV_FILM_KNAPP = """<button class="hero-paus" type="button" id="hero-paus" aria-label="Pausa filmen"><svg class="pausa" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3" y="2" width="3" height="12"/><rect x="10" y="2" width="3" height="12"/></svg><svg class="spela" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4 2l10 6-10 6z"/></svg></button>
    <script>(function(){var v=document.getElementById('hero-film'),k=document.getElementById('hero-paus'),h=v.closest('.hero'),vill=!matchMedia('(prefers-reduced-motion:reduce)').matches,syns=true;
v.src=matchMedia('(max-width:767px)').matches?'images/video/hero-video-720.mp4':'images/video/hero-video-1080.mp4';v.muted=true;
function kor(){if(vill&&syns&&!document.hidden)v.play().catch(function(){visa()});else v.pause()}
function visa(){var p=!vill||(syns&&!document.hidden&&v.paused);h.classList.toggle('paus',p);k.setAttribute('aria-label',p?'Spela filmen':'Pausa filmen')}
v.addEventListener('play',visa);k.addEventListener('click',function(){vill=h.classList.contains('paus');kor();visa()});
new IntersectionObserver(function(e){syns=e[0].isIntersecting;kor()}).observe(h);document.addEventListener('visibilitychange',kor);visa();kor()})()</script>"""
def husverket_film():
    rot = os.path.dirname(os.path.abspath(__file__))
    t = open(os.path.join(rot, 'som-husverket.html'), encoding='utf-8').read()
    def byt(a, b, t, flaggor=re.S):
        ny, n = re.subn(a, lambda m: b, t, count=1, flags=flaggor)
        assert n == 1, a
        return ny
    t = byt(r'<section class="hero">\s*<picture>.*?</picture>', '<section class="hero hero--film" aria-label="Film från fabriken">\n    ' + HV_FILM, t)
    t = byt(r'(?<=Rita ditt hus</a>)\s*</div>\s*</section>', '\n    </div>\n    ' + HV_FILM_KNAPP + '\n  </section>', t)
    t = re.sub(r'<link rel="preload" as="image"[^>]*>\s*', '', t)
    t = t.replace('</head>', '<link rel="preload" as="image" href="images/video/hero-video-1080-poster.webp" fetchpriority="high">\n' + HV_FILM_STIL + '</head>', 1)
    t = t.replace('prototyp-ny/som-husverket.html', 'prototyp-ny/som-husverket-film.html')
    with open(os.path.join(rot, 'som-husverket-film.html'), 'w', encoding='utf-8') as h: h.write(t)

if __name__ == '__main__':
    bygg()
    husverket_film()
    print('ahmed:', ahmed_svar(), 'svar')
