# -*- coding: utf-8 -*-
# Bygger 404-sidan, sitemap.xml och robots.txt. Kor: python _extra.py
# Bara publiceringslistan: python _extra.py --bara-lista
# (2026-11-26: 404-mallen och SIDOR här är äldre än de publicerade 404.html
# och sitemap.xml - kör hela skriptet först när de är uppdaterade, annars
# skrivs nyare sidor över.)
import io
import sys

BARA_LISTA = "--bara-lista" in sys.argv

import _bygg as B

# (fil, priority, lastmod). lastmod sätts för hand när sidans text, länkar
# eller strukturerade data ändras på riktigt – aldrig vid en vanlig
# publicering. Ett datum som byts varje gång slutar sökmotorerna lita på.
# huskort.html är en omdirigering till modellsidorna och står inte med;
# 404.html har noindex och står inte heller med (2026-10-03).
SIDOR = [
    ("", "1.0", "2026-12-01"),
    ("attefallshus.html", "0.9", "2026-12-01"),
    ("fritidshus.html", "0.9", "2026-12-01"),
    ("kupa-30.html", "0.8", "2026-12-01"),
    ("kupa-40.html", "0.8", "2026-12-01"),
    ("sadel-50.html", "0.8", "2026-12-01"),
    ("pulpet-70.html", "0.8", "2026-12-01"),
    ("sadel-90.html", "0.8", "2026-12-01"),
    ("rita-hus.html", "0.8", "2026-12-01"),
    ("priser.html", "0.8", "2026-12-01"),
    ("attefallshus-regler.html", "0.8", "2026-12-01"),
    ("vad-far-jag-bygga.html", "0.8", "2026-12-01"),
    ("vad-kostar-ett-attefallshus.html", "0.8", "2026-12-02"),
    ("attefallshus-eller-friggebod.html", "0.8", "2026-12-02"),
    ("bo-i-attefallshus-aret-runt.html", "0.8", "2026-12-02"),
    ("fritidshus-bygglov.html", "0.8", "2026-12-02"),
    ("grund-attefallshus.html", "0.8", "2026-12-03"),
    ("attefallshus-med-bastu.html", "0.8", "2026-12-03"),
    ("hyra-ut-attefallshus.html", "0.8", "2026-12-03"),
    ("prefab-hus-modulhus.html", "0.8", "2026-12-03"),
    ("attefallshus-50-kvm.html", "0.8", "2026-12-03"),
    ("attefallshus-stockholm.html", "0.8", "2026-12-03"),
    ("sa-fungerar-det.html", "0.7", "2026-12-01"),
    ("aga-och-hyra-ut.html", "0.7", "2026-12-01"),
    ("proffs.html", "0.7", "2026-12-01"),
    ("kontakt.html", "0.8", "2026-12-01"),
    ("om-oss.html", "0.6", "2026-12-01"),
    ("integritetspolicy.html", "0.3", "2026-12-01"),
]

# --- 404 ------------------------------------------------------------------
KROPP = '''    <main id="innehall">
      <section class="fyrafyra">
        <div class="fyrafyra__inner">
          <p class="section-label">404</p>
          <h1 class="fyrafyra__titel">Den här sidan finns inte.</h1>
          <p class="fyrafyra__text">
            Adressen kan ha ändrats, eller så blev det ett tecken fel på vägen.
            Härifrån kommer du vidare.
          </p>

          <div class="fyrafyra__lankar">
            <a class="knapp-fylld" href="kontakt.html">Kontakta oss</a>
            <a class="knapp-linje" href="./">Till startsidan</a>
          </div>

          <div class="fyrafyra__hus">
            <a href="attefallshus.html">Attefallshus</a>
            <a href="fritidshus.html">Fritidshus</a>
            <a href="proffs.html">Proffs</a>
            <a href="priser.html">Priser</a>
            <a href="vad-far-jag-bygga.html">Vad får jag bygga?</a>
          </div>
        </div>
      </section>
    </main>

'''

ut = (B.head("Sidan finns inte | Legohus Stockholm",
             "Sidan du sökte finns inte. Här hittar du vägen vidare till "
             "våra hus, processen och kontakt.", None, fil="404.html")
      + "\n" + B.header("") + "\n" + KROPP + B.SIDFOT + "\n" + B.skript(""))
# GitHub Pages visar 404-sidan på vilken felaktig adress som helst, även
# djupt ned (/idealhus/hus/villor/...). Då pekade styles.css, loggan och
# alla länkar på fel mapp och sidan kom utan stil. <base> gör att allt
# hämtas från sajtens rot. Hopplänken (#innehall) skulle då gå till
# startsidan, så den hoppar inom sidan med ett litet skript.
ut = ut.replace('<meta charset="UTF-8">', '<meta charset="UTF-8">\n    <base href="%s">' % B.BAS, 1)
# Felsidan ska inte indexeras: noindex, och ingen canonical eller og:url
# som pekar på /404.html (2026-10-03).
ut = ut.replace('initial-scale=1.0">', 'initial-scale=1.0">\n    <meta name="robots" content="noindex">', 1)
ut = ut.replace('    <link rel="canonical" href="%s404.html">\n' % B.BAS, '', 1)
ut = ut.replace('    <meta property="og:url" content="%s404.html">\n' % B.BAS, '', 1)
ut = ut.replace("</body>", """    <script>
      document.querySelectorAll('a[href^="#"]').forEach(function (a) {
        a.addEventListener('click', function (e) {
          var mal = document.getElementById(a.getAttribute('href').slice(1));
          if (!mal) return;
          e.preventDefault();
          mal.setAttribute('tabindex', '-1');
          mal.focus();
          mal.scrollIntoView();
        });
      });
    </script>
  </body>""", 1)
if not BARA_LISTA:
    io.open("404.html", "w", encoding="utf-8", newline="").write(ut.replace("\n", "\r\n"))

# --- sitemap --------------------------------------------------------------
rader = "\n".join(
    "  <url>\n"
    "    <loc>%s%s</loc>\n"
    "    <lastmod>%s</lastmod>\n"
    "    <priority>%s</priority>\n"
    "  </url>" % (B.BAS, fil, lastmod, pri)
    for fil, pri, lastmod in SIDOR)

sitemap = ('<?xml version="1.0" encoding="UTF-8"?>\n'
           '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
           + rader + "\n</urlset>\n")
if not BARA_LISTA:
    io.open("sitemap.xml", "w", encoding="utf-8", newline="\r\n").write(sitemap)

# --- robots ---------------------------------------------------------------
robots = ("User-agent: *\n"
          "Allow: /\n\n"
          "Sitemap: %ssitemap.xml\n" % B.BAS)
if not BARA_LISTA:
    io.open("robots.txt", "w", encoding="utf-8", newline="\r\n").write(robots)

# --- Filerna som ska upp på webbhotellet ----------------------------------
# Bara det sajten faktiskt använder. images/ har gamla bilder kvar (bland
# annat husen som togs bort 2026-09-24) - de ska inte ligga publikt.
# publicera.ps1 laddar upp exakt den här listan.
import os
import re

# Gamla modellsidor som .htaccess skickar vidare (2026-12-01) laddas inte upp.
OMDIRIGERADE = {"sadel-30.html", "sadel-30-bred.html", "sadel-40.html", "pulpet-30.html", "kupa-50.html"}
SIDFILER = sorted(f for f in os.listdir(".") if f.endswith(".html") and not f.startswith("_") and f not in OMDIRIGERADE) + [
    "styles.css", "design.css", "premium.js", "ios.css", "logga.js", "guide3d.js", "sitemap.xml", "robots.txt", "llms.txt", "llms-full.txt", "c41219981449ef0cdfc4634202fac7c8.txt",
    "favicon.ico", "apple-touch-icon.png", ".htaccess", "skicka.php", "skicka-mejl.php", "skicka-installningar.php", "besok.php", "statistik.php", "images/mejl/legohus-logo.png"]
text = "".join(io.open(f, encoding="utf-8", errors="ignore").read()
               for f in SIDFILER if f.endswith((".html", ".css", ".js")))
media = set(m.rstrip(".") for m in re.findall(r"(?:images|modeller|vendor|fonts)/[\w./-]+", text))
for namn in re.findall(r"['\"]([\w-]+\.(?:webp|png|jpg|svg|mp4|glb))['\"]", text):
    for mapp in ("images/", "modeller/"):
        media.add(mapp + namn)
media |= {"modeller/hus-r%d.glb" % i for i in range(1, 6)}
media |= {"vendor/model-viewer.min.js", "vendor/leaflet/leaflet.js", "vendor/leaflet/leaflet.css"}
media = sorted(m for m in media if os.path.isfile(m))

# Slås ihop med förra listan (2026-11-26). Listan har också fått filer från
# andra håll - 3D-ritaren (husritare*.js bygger sökvägarna till texturer,
# modeller och miljöer i koden, så skanningen ovan hittar dem inte),
# nya-hus.css, delningsbilder - och en omkörning tappade dem. Nu tas allt med
# som stod i förra listan och finns kvar på disk, plus husritare*.js och vad
# de nämner, plus hela fabriksmappen (utom FABRIK.md). Ska en fil bort ur
# listan: radera den från disk eller ta bort raden för hand.
RITARE = r"husritare[\w-]*\.(?:js|css)"
RITARFILER = sorted(f for f in os.listdir(".") if re.fullmatch(RITARE, f))
ritartext = "".join(io.open(f, encoding="utf-8", errors="ignore").read() for f in RITARFILER)
ritarref = set(re.findall(RITARE, ritartext + text))
extra = set(m.rstrip(".") for m in re.findall(r"(?:images|modeller|vendor)/[\w./-]+", ritartext))
extra |= {f for f in RITARFILER if f in ritarref}
for rot, _mappar, filer in os.walk("images/fabrik"):
    extra |= {os.path.join(rot, f).replace("\\", "/") for f in filer if not f.endswith(".md")}
if os.path.isfile("publicera-filer.txt"):
    for rad in io.open("publicera-filer.txt", encoding="utf-8").read().splitlines():
        rad = rad.strip()
        if rad and not rad.startswith("#"):
            extra.add(rad)
media = sorted((set(media) | {m for m in extra if os.path.isfile(m)}) - set(SIDFILER) - OMDIRIGERADE)
saknas = [f for f in SIDFILER if not os.path.isfile(f)]
assert not saknas, saknas
io.open("publicera-filer.txt", "w", encoding="utf-8", newline="\r\n").write(
    "# Skrivs av _extra.py - ändra inte för hand.\n" + "\n".join(SIDFILER + media) + "\n")

print(("" if BARA_LISTA else "404.html\nsitemap.xml\nrobots.txt\n")
      + "publicera-filer.txt (%d filer)" % (len(SIDFILER) + len(media)))
