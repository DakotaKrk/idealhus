# Bilder att skapa i Gemini

**Färdig mapp med förlagor och klistra-in-texter:** Skrivbordet → `Gemini-bilder-2-sajten` (börja med "LÄS MIG FÖRST.txt"). Texterna där har exakt husbeskrivning enligt ritningarna och ersätter promptarna nedan.

Varför: Ahmed skriver att de flesta besökare vill se miljöbilder, värme, människor och inredning. Idag har vi nästan bara vinterbilder av husen utifrån och fabriksbilder. Det saknas sommar, kvällsljus, inredning och människor.

## Gör så här i Gemini
1. **Ladda alltid upp den riktiga bilden på huset som referens.** Använd `images/hus/<modell>-2400.webp`, och för inomhusbilder även planlösningen i `images/plan/`. Annars hittar Gemini på ett annat hus.
2. Klistra in prompten. Engelska ger bäst resultat.
3. Spara som **webp**, gärna i 2400 px bredd, med filnamnet i listan. Lägg filen i `images/stamning/`.
4. Kolla varje bild innan den används:
   - Har huset samma antal fönster och samma takform som på referensbilden?
   - Har dörrarna samma placering?
   - Om något skiljer sig: gör om bilden.
5. På sajten märks bilderna "Illustration" tills vi har riktiga foton från kunder.

Lägg till den här raden sist i **varje** prompt:

> Keep the house exactly as in the reference image: same shape, roof, window count and placement, door placement, cladding and colours. Photorealistic, natural light, shot on a full-frame camera, 35 mm lens, no text, no logos, no watermark, no people's faces looking at the camera.

---

## A. Husen på sommaren (viktigast)
Idag är alla fem husen bara i snö. Gör en sommarbild av varje hus, och kvällsljus på några.

| # | Filnamn | Referens | Format | Prompt |
|---|---|---|---|---|
| A1 | sommar-yasmine.webp | yasmine-2400 | 16:9 | Swedish summer garden behind a family villa, the small 30 m² guest house from the reference standing on a lawn with birch trees, lilac bushes, a gravel path and a small wooden deck with two chairs, soft late afternoon sun, green and warm. |
| A2 | sommar-linnea.webp | linnea-2400 | 16:9 | Holiday cottage from the reference on a mossy rocky slope in the Stockholm archipelago, pine trees, glimpse of calm sea behind, wooden deck with an outdoor table, warm golden hour light. |
| A3 | sommar-isabelle.webp | isabelle-2400 | 16:9 | The cottage from the reference by a Swedish lake, short wooden jetty in the foreground, birch and spruce forest, faint steam from the sauna chimney, calm evening light, lights on inside. |
| A4 | sommar-lilly.webp | lilly-2400 | 16:9 | The one-storey house from the reference on a meadow at the forest edge in Swedish midsummer, wild flowers, a large wooden deck along the long side, a hammock, warm evening sun. |
| A5 | sommar-victoria.webp | victoria-2400 | 16:9 | The gable-roof house from the reference on a countryside plot in Sweden, apple trees, low stone wall, wide view over fields, clear summer morning light. |
| A6 | kvall-isabelle-bred.webp | isabelle-2400 | 21:9 (startbild) | Wide panoramic view of the cottage from the reference at blue hour, warm light glowing through the windows, lake and forest silhouette, calm and inviting, lots of sky on the left side for a headline. |
| A7 | host-linnea.webp | linnea-2400 | 4:3 | The cottage from the reference in Swedish autumn, orange and yellow birch leaves, light rain just stopped, warm light inside, cosy mood. |

## B. Inomhus (saknas helt)
Ladda upp både husbilden och planlösningen. Inredningen ska vara enkel och skandinavisk. Rummen ska vara lagom stora, inte lyxvilla.

| # | Filnamn | Referens | Format | Prompt |
|---|---|---|---|---|
| B1 | inne-yasmine-loft.webp | yasmine + plan/sadel-30-loft-900 | 4:5 | Interior of a compact 30 m² Scandinavian cabin, open living room and small kitchen, a sleeping loft above with a wooden ladder, white painted pine walls, light oak floor, linen sofa, large window to a green garden, morning light. Realistic small proportions. |
| B2 | inne-isabelle-bastu.webp | isabelle + plan/sadel-50-loft-900 | 4:3 | Small wood-panelled sauna inside a cottage, aspen benches, a glass door, window towards a lake, warm soft light, towels folded, calm and clean. |
| B3 | inne-lilly-kok.webp | lilly + plan/pulpet-70-900 | 16:9 | Open plan kitchen and living room in a 70 m² one-storey house with a mono-pitch roof, sloping white ceiling, oak table with black chairs, simple white kitchen, big windows to a meadow, afternoon light. |
| B4 | inne-victoria-vardagsrum.webp | victoria + plan/sadel-90-900 | 16:9 | Living room in a 90 m² Swedish one-storey house with an open gable ceiling, light wood, a wood-burning stove, a big sofa, rug, plants, windows to the countryside, evening lamps on. |
| B5 | inne-sovrum.webp | valfri | 4:5 | Small calm Scandinavian bedroom in a cottage, white walls, linen bedding, wooden bedside table, window with a view of pine forest, morning light. |
| B6 | inne-detalj.webp | ingen | 1:1 | Close-up detail: a cup of coffee on a wooden windowsill in a cottage, blurred lake and forest outside, morning light. |

## C. Människor (värme och trygghet)
Visa människor bakifrån eller från sidan. Ingen ska titta in i kameran, och det ska inte se ut som riktiga kunder.

| # | Filnamn | Referens | Format | Prompt |
|---|---|---|---|---|
| C1 | folk-altan.webp | linnea-2400 | 16:9 | A family of three seen from behind sitting on the wooden deck of the cottage from the reference, a child with a blanket, cups on the table, summer evening, relaxed and warm. |
| C2 | folk-par-brygga.webp | isabelle-2400 | 4:5 | A middle-aged couple walking from the cottage in the reference down to a lake jetty with towels, seen from behind, early morning mist. |
| C3 | folk-gasthus.webp | yasmine-2400 | 4:3 | Grandparents arriving to the small guest house from the reference in a family garden, a child running towards them, seen from the side, sunny summer day. |
| C4 | folk-hemmakontor.webp | yasmine + plan/sadel-30-900 | 4:3 | A person working at a desk inside a small garden office cabin, seen from behind, big window to the garden, laptop, plants, calm focus. |

## D. Teknik och byggmetod (för den som vill förstå hur huset byggs)
Viktigt: rita bara det vi vet stämmer. Fyll i hur väggen faktiskt är uppbyggd innan du kör D1, annars hittar Gemini på lagren.

| # | Filnamn | Referens | Format | Prompt |
|---|---|---|---|---|
| D1 | teknik-vagg-snitt.webp | ingen | 4:3 | Clean isometric technical illustration of a prefabricated timber wall element cut open to show its layers from outside to inside: [FYLL I RIKTIGA LAGER, t.ex. träpanel, luftspalt, vindskydd, regel med isolering, ångspärr, installationsskikt, gips]. White background, thin labels left empty, Scandinavian muted colours. |
| D2 | teknik-tak-snitt.webp | ingen | 4:3 | Same style as the wall illustration, a roof section with [FYLL I RIKTIGA LAGER]. |
| D3 | teknik-steg.webp | ingen | 21:9 | Simple flat illustration in five steps from left to right: factory hall with wall elements, truck transport, crane lifting a module onto a foundation, finished cottage, keys handed over. Muted Scandinavian palette, no text. |

## E. Gör om
| # | Vad | Varför | Prompt |
|---|---|---|---|
| E1 | stamning/gront-hus-*.webp | Husen där liknar inte våra modeller exakt. | Ladda upp rätt modell som referens och kör samma miljö igen med raden "Keep the house exactly as in the reference" sist. |
| E2 | generated-interior-01.webp | Fönstret och rummet hör inte till någon av våra planlösningar. | Ersätts av B1–B4. |
| E3 | Mobilversion av startbilden | Den breda bilden beskärs dåligt på mobil. | Kör A6 en gång till i 4:5, med huset i mitten och himmel upptill för rubriken. |

## Prioritet
A1–A6, sedan B1–B4, C1, C3, D3, och sist resten.

När bilderna ligger i mappen säger du till, så lägger jag in dem på de sex sidorna med rätt beskärning och storlekar (600, 900, 1600 och 2400 px).
