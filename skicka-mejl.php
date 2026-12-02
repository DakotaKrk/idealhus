<?php
// Mejlet som Legohus får när en kund skickar en förfrågan: HTML i Legohus stil (kräm, espresso,
// guld), med husets bild från Bygg online, paket och pris, kundens uppgifter, valen och knappar.
// Tabeller och inbäddad CSS, så att det ser likadant ut i Outlook, Gmail och telefonen.
// Används av skicka.php. lh_mejl($f) ger [ämne, text, html]; $f är förfrågans fält.

function lh_e($s) { return htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }

function lh_mejl(array $f) {
  $offert = ($f['typ'] ?? '') === 'offert';
  $namn = $f['namn'];
  $fornamn = explode(' ', $namn)[0];
  $tid = date('j') . ' ' . ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'][(int) date('n') - 1] . ' kl. ' . date('H:i');

  // kundens uppgifter
  $kontakt = [['Namn', $namn], ['E-post', $f['epost']]];
  if ($f['telefon'] !== '') $kontakt[] = ['Telefon', $f['telefon']];
  if ($f['plats'] !== '') $kontakt[] = [$offert ? 'Kommun eller adress' : 'Kommun', $f['plats']];
  if (!empty($f['start'])) $kontakt[] = ['Önskad byggstart', $f['start']];
  // önskemål från kontaktformuläret
  $onskan = [];
  foreach ([['Miljö', 'miljo'], ['Funderar på', 'hustyp'], ['Ska användas till', 'anvandning']] as [$e, $k]) if (!empty($f[$k])) $onskan[] = [$e, $f[$k]];

  // ---- HTML ----
  $K = ['kram' => '#f6f1e8', 'kort' => '#ffffff', 'ink' => '#1c150f', 'ink2' => '#5c5147', 'linje' => '#ebe3d6', 'guld' => '#c98a45', 'guldljus' => '#fbe9d2'];
  $font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;";
  $rad = function ($etikett, $varde, $lank = '') use ($K, $font) {
    $v = $lank ? '<a href="' . lh_e($lank) . '" style="color:' . $K['ink'] . ';text-decoration:underline;">' . lh_e($varde) . '</a>' : nl2br(lh_e($varde));
    return '<tr><td style="' . $font . 'padding:9px 0;border-bottom:1px solid ' . $K['linje'] . ';font-size:13px;color:' . $K['ink2'] . ';width:42%;vertical-align:top;">' . lh_e($etikett) . '</td>'
      . '<td style="' . $font . 'padding:9px 0;border-bottom:1px solid ' . $K['linje'] . ';font-size:14px;color:' . $K['ink'] . ';font-weight:600;vertical-align:top;">' . $v . '</td></tr>';
  };
  $rubrik = function ($t) use ($K, $font) {
    return '<p style="' . $font . 'margin:26px 0 6px;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:' . $K['guld'] . ';font-weight:700;">' . lh_e($t) . '</p>';
  };
  $knapp = function ($text, $href, $fylld) use ($K, $font) {
    $bg = $fylld ? $K['ink'] : $K['kort']; $fg = $fylld ? '#ffffff' : $K['ink']; $kant = $fylld ? $K['ink'] : '#d9cfc1';
    return '<a href="' . lh_e($href) . '" style="' . $font . 'display:inline-block;white-space:nowrap;margin:0 8px 10px 0;padding:13px 22px;border-radius:999px;background:' . $bg . ';color:' . $fg . ';border:1px solid ' . $kant . ';font-size:14px;font-weight:700;text-decoration:none;">' . lh_e($text) . '</a>';
  };

  $h = '<!doctype html><html lang="sv"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><style>@media only screen and (max-width:480px){.lh-in{padding:26px 22px 28px !important}.lh-h1{font-size:30px !important}.lh-p{padding:14px 12px !important}.lh-belopp{font-size:19px !important}}</style><title>' . lh_e($f['amne']) . '</title></head>'
    . '<body style="margin:0;padding:0;background:' . $K['kram'] . ';">'
    . '<div style="display:none;max-height:0;overflow:hidden;">' . lh_e($offert ? ($f['hus'] . ' · ' . $f['paket'] . ' · ' . $f['pris'] . ' – ' . $namn) : ('Ny förfrågan från ' . $namn)) . '</div>'
    . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:' . $K['kram'] . ';"><tr><td align="center" style="padding:28px 14px;">'
    . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">'
    // sidhuvud
    . '<tr><td style="padding:0 6px 16px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>'
    . '<td><a href="https://legohusstockholm.se/" style="text-decoration:none;"><img src="https://legohusstockholm.se/images/mejl/legohus-logo.png" width="147" height="42" alt="Legohus" style="display:block;width:147px;height:42px;border:0;"></a></td>'
    . '<td align="right" style="' . $font . 'font-size:12px;color:' . $K['ink2'] . ';">' . lh_e($tid) . '</td></tr></table></td></tr>'
    // kortet
    . '<tr><td style="background:' . $K['kort'] . ';border-radius:20px;overflow:hidden;border:1px solid ' . $K['linje'] . ';">';
  $bildsrc = !empty($f['bild_url']) ? $f['bild_url'] : (!empty($f['bild_cid']) ? 'cid:' . $f['bild_cid'] : '');
  if ($bildsrc !== '') {
    $h .= '<img src="' . lh_e($bildsrc) . '" width="600" alt="' . lh_e($f['hus'] ?? 'Huset') . '" style="display:block;width:100%;max-width:600px;height:auto;border:0;border-radius:20px 20px 0 0;background:#f4efe6;">';
  }
  $h .= '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td class="lh-in" style="padding:26px 28px 30px;">'
    . '<p style="' . $font . 'margin:0 0 8px;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:' . $K['guld'] . ';font-weight:700;">' . ($offert ? 'Ny offertförfrågan · Bygg online' : 'Ny förfrågan · Kontaktformuläret') . '</p>'
    . '<h1 style="' . $font . 'margin:0;font-size:28px;line-height:1.15;color:' . $K['ink'] . ';letter-spacing:-.02em;">' . ($offert ? lh_e($f['hus']) : lh_e($namn) . ' vill höra mer') . '</h1>';
  if ($offert) {
    if ($f['storlek'] !== '') $h .= '<p style="' . $font . 'margin:6px 0 0;font-size:14px;color:' . $K['ink2'] . ';">' . lh_e($f['storlek']) . '</p>';
    // paket och pris i guldkortet (bara det som finns; "På förfrågan" får en egen förklaring)
    if ($f['paket'] !== '' || $f['pris'] !== '') {
      $harKr = strpos($f['pris'], 'kr') !== false;
      $h .= '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px;background:' . $K['guldljus'] . ';border-radius:14px;"><tr>'
        . '<td class="lh-p" style="' . $font . 'padding:16px 18px;">' . ($f['paket'] !== '' ? '<span style="font-size:12px;color:' . $K['ink2'] . ';">Paket</span><br><span style="font-size:16px;font-weight:700;color:' . $K['ink'] . ';">' . lh_e($f['paket']) . '</span>' : '<span style="font-size:12px;color:' . $K['ink2'] . ';">Pris</span>') . '</td>'
        . '<td align="right" class="lh-p lh-belopp" style="' . $font . 'padding:16px 18px;font-size:' . ($harKr ? '22' : '16') . 'px;font-weight:700;color:' . $K['ink'] . ';white-space:nowrap;">' . lh_e($f['pris']) . '</td></tr></table>'
        . '<p style="' . $font . 'margin:8px 2px 0;font-size:12px;color:' . $K['ink2'] . ';">' . ($harKr ? 'Kundens pris i Bygg online, inkl. moms. Frakt tillkommer enligt zon.' : 'Priset räknas fram i offerten.') . '</p>';
    }
  }
  // knappar
  $svar = 'mailto:' . $f['epost'] . '?subject=' . rawurlencode('Sv: ' . ($offert ? 'Din offert för ' . $f['hus'] : 'Din förfrågan till Legohus'));
  $h .= '<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:22px;"><tr><td>' . $knapp('Svara ' . $fornamn, $svar, true);
  if ($f['telefon'] !== '') $h .= $knapp('Ring', 'tel:' . preg_replace('/[^\d+]/', '', $f['telefon']), false);
  if ($offert && $f['lank'] !== '') $h .= $knapp('Öppna huset i 3D', $f['lank'], false);
  $h .= '</td></tr></table>';
  // kunden
  $h .= $rubrik('Kunden') . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">';
  foreach ($kontakt as [$e, $v]) $h .= $rad($e, $v, $e === 'E-post' ? 'mailto:' . $v : ($e === 'Telefon' ? 'tel:' . preg_replace('/[^\d+]/', '', $v) : ''));
  $h .= '</table>';
  if ($onskan) { $h .= $rubrik('Önskemål') . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">'; foreach ($onskan as [$e, $v]) $h .= $rad($e, $v); $h .= '</table>'; }
  // meddelandet
  if ($f['meddelande'] !== '') {
    $h .= $rubrik('Meddelande') . '<div style="' . $font . 'padding:16px 18px;background:' . $K['kram'] . ';border-radius:14px;font-size:15px;line-height:1.55;color:' . $K['ink'] . ';">' . nl2br(lh_e($f['meddelande'])) . '</div>';
  }
  // valen i Bygg online
  if (!empty($f['val'])) {
    $h .= $rubrik('Kundens val i Bygg online') . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">';
    foreach ($f['val'] as $v) {
      $prick = $v[2] !== '' ? '<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:' . lh_e($v[2]) . ';border:1px solid rgba(0,0,0,.15);vertical-align:-1px;margin-right:7px;"></span>' : '';
      $h .= '<tr><td style="' . $font . 'padding:8px 0;border-bottom:1px solid ' . $K['linje'] . ';font-size:13px;color:' . $K['ink2'] . ';width:42%;">' . lh_e($v[0]) . '</td>'
        . '<td style="' . $font . 'padding:8px 0;border-bottom:1px solid ' . $K['linje'] . ';font-size:14px;color:' . $K['ink'] . ';">' . $prick . lh_e($v[1]) . '</td></tr>';
    }
    $h .= '</table>';
  }
  $h .= '</td></tr></table></td></tr>'
    // fot
    . '<tr><td style="' . $font . 'padding:18px 8px 0;font-size:12px;line-height:1.5;color:' . $K['ink2'] . ';text-align:center;">'
    . 'Skickat från formuläret på <a href="https://legohusstockholm.se/" style="color:' . $K['ink2'] . ';">legohusstockholm.se</a>. Svara direkt på mejlet så går svaret till ' . lh_e($fornamn) . '.</td></tr>'
    . '</table></td></tr></table></body></html>';

  // ---- ren text (för program som inte visar HTML) ----
  $t = $f['text'];
  if ($t === '') {
    $r = $offert ? ['Offertförfrågan från Bygg online', '', 'Hus: ' . $f['hus'] . ' (' . $f['storlek'] . ')', 'Paket: ' . $f['paket'] . ' (' . $f['pris'] . ')', ''] : ['Förfrågan från kontaktformuläret', ''];
    foreach (array_merge($kontakt, $onskan) as [$e, $v]) $r[] = $e . ': ' . $v;
    if ($f['meddelande'] !== '') { $r[] = ''; $r[] = $f['meddelande']; }
    $t = implode("\n", $r);
  }
  $t .= "\n\n--\nSkickat från formuläret på legohusstockholm.se, " . $tid;
  return [$f['amne'], $t, $h];
}

// ---- Kundens bekräftelse ----
// Kunden får ett varmt kvitto direkt: tack, huset hen byggt, vad som händer nu och hälsningar från oss.
// Kundens fritext tas inte med (så att formuläret inte kan användas för att skicka andras text
// till främlingar), och förnamnet tvättas och kortas. lh_kvitto($f) ger [ämne, text, html].
function lh_kvitto(array $f) {
  $offert = ($f['typ'] ?? '') === 'offert';
  $fornamn = preg_replace('/[^\p{L}\p{M}\-]/u', '', explode(' ', trim($f['namn']))[0]);
  if (function_exists('mb_substr')) $fornamn = mb_substr($fornamn, 0, 30, 'UTF-8');
  if (function_exists('mb_convert_case') && $fornamn !== '' && mb_strtoupper($fornamn, 'UTF-8') === $fornamn) $fornamn = mb_convert_case($fornamn, MB_CASE_TITLE, 'UTF-8');
  $K = ['kram' => '#f6f1e8', 'kort' => '#ffffff', 'ink' => '#1c150f', 'ink2' => '#5c5147', 'ink3' => '#8a7f73', 'linje' => '#ece4d7', 'guld' => '#c98a45', 'guldmork' => '#9a6430', 'guldljus' => '#fbecd9', 'guldkant' => '#f1d7b3'];
  $font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;";
  $serif = "font-family:Georgia,'Times New Roman',serif;";
  $amne = $offert ? 'Tack' . ($fornamn !== '' ? ' ' . $fornamn : '') . ' – vi har fått din förfrågan om ' . $f['hus'] : 'Tack' . ($fornamn !== '' ? ' ' . $fornamn : '') . ' – vi har fått ditt meddelande';
  $hej = $fornamn !== '' ? 'Tack, ' . $fornamn . '!' : 'Tack!';
  $steg = $offert ? [
    ['Vi läser din förfrågan', 'Vi som bygger husen tittar själva på ' . $f['hus'] . ' som du har satt ihop, och på hur det passar din tomt.'],
    ['Vi hörs', 'Vi ringer eller mejlar dig för att prata om tomten, dina önskemål och när du vill bygga.'],
    ['Du får din offert', 'Tydlig och post för post, så att du ser exakt vad som ingår.'],
    ['Ditt hus byggs', 'Under tak i Sverige, och sedan levererat och monterat på din tomt.'],
  ] : [
    ['Vi läser ditt meddelande', 'Vi som bygger husen läser det själva, ingen växel emellan.'],
    ['Vi hörs', 'Vi hör av oss personligen och svarar på det du undrar.'],
    ['Nästa steg är ditt', 'Vill du gå vidare tar vi fram en offert, post för post, anpassad efter din tomt.'],
  ];
  $knapp = function ($text, $href, $fylld) use ($K, $font) {
    $bg = $fylld ? $K['ink'] : $K['kort']; $fg = $fylld ? '#ffffff' : $K['ink']; $kant = $fylld ? $K['ink'] : '#dcd2c4';
    return '<a href="' . lh_e($href) . '" style="' . $font . 'display:inline-block;white-space:nowrap;margin:0 10px 10px 0;padding:14px 24px;border-radius:999px;background:' . $bg . ';color:' . $fg . ';border:1px solid ' . $kant . ';font-size:15px;font-weight:700;text-decoration:none;">' . $text . '</a>';
  };
  $etikett = function ($t, $mt = 32) use ($K, $font) {
    return '<p style="' . $font . 'margin:' . $mt . 'px 0 12px;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:' . $K['guld'] . ';font-weight:700;">' . lh_e($t) . '</p>';
  };

  $h = '<!doctype html><html lang="sv"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><style>@media only screen and (max-width:480px){.lh-in{padding:26px 22px 28px !important}.lh-h1{font-size:30px !important}.lh-p{padding:14px 12px !important}.lh-belopp{font-size:19px !important}}</style><title>' . lh_e($amne) . '</title></head>'
    . '<body style="margin:0;padding:0;background:' . $K['kram'] . ';-webkit-text-size-adjust:100%;">'
    . '<div style="display:none;max-height:0;overflow:hidden;opacity:0;">' . lh_e($offert ? 'Vad roligt att du vill bygga ' . $f['hus'] . '. Här är vad som händer nu.' : 'Vad roligt att du hörde av dig. Här är vad som händer nu.') . '</div>'
    . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:' . $K['kram'] . ';"><tr><td align="center" style="padding:32px 14px 40px;">'
    . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">'
    . '<tr><td align="center" style="padding:0 6px 22px;"><a href="https://legohusstockholm.se/" style="text-decoration:none;"><img src="https://legohusstockholm.se/images/mejl/legohus-logo.png" width="147" height="42" alt="Legohus" style="display:block;width:147px;height:42px;border:0;"></a></td></tr>'
    . '<tr><td style="background:' . $K['kort'] . ';border-radius:24px;overflow:hidden;border:1px solid ' . $K['linje'] . ';">';
  if (!empty($f['bild_url'])) {
    $h .= '<img src="' . lh_e($f['bild_url']) . '" width="600" alt="' . lh_e($f['hus']) . ', så som du byggde det" style="display:block;width:100%;max-width:600px;height:auto;border:0;border-radius:24px 24px 0 0;background:#f4efe6;">';
  }
  $h .= '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td class="lh-in" style="padding:34px 34px 36px;">'
    . '<p style="' . $font . 'margin:0 0 10px;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:' . $K['guld'] . ';font-weight:700;">' . ($offert ? 'Din förfrågan har kommit fram' : 'Ditt meddelande har kommit fram') . '</p>'
    . '<h1 class="lh-h1" style="' . $serif . 'margin:0;font-size:34px;line-height:1.15;font-weight:normal;color:' . $K['ink'] . ';">' . lh_e($hej) . '</h1>'
    . '<p style="' . $font . 'margin:16px 0 0;font-size:17px;line-height:1.6;color:' . $K['ink2'] . ';">' . ($offert
        ? 'Vad roligt att du vill bygga med oss. Din förfrågan om <strong style="color:' . $K['ink'] . ';">' . lh_e($f['hus']) . '</strong>' . ($f['paket'] !== '' ? ' med <strong style="color:' . $K['ink'] . ';">' . lh_e($f['paket']) . '</strong>' : '') . ' ligger nu hos oss, och vi hör av oss personligen så snart vi har gått igenom den.'
        : 'Vad roligt att du hörde av dig. Ditt meddelande ligger nu hos oss, och vi hör av oss personligen så snart vi har läst det.') . '</p>';
  // ditt hus
  if ($offert && ($f['pris'] !== '' || $f['storlek'] !== '')) {
    $harKr = strpos($f['pris'], 'kr') !== false;
    $h .= $etikett('Ditt hus', 28)
      . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:' . $K['guldljus'] . ';border:1px solid ' . $K['guldkant'] . ';border-radius:18px;"><tr><td style="padding:20px 22px;">'
      . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>'
      . '<td style="vertical-align:top;"><p style="' . $serif . 'margin:0;font-size:24px;line-height:1.2;color:' . $K['ink'] . ';">' . lh_e($f['hus']) . '</p>'
      . ($f['storlek'] !== '' ? '<p style="' . $font . 'margin:4px 0 0;font-size:14px;color:' . $K['ink2'] . ';">' . lh_e($f['storlek']) . '</p>' : '') . '</td>'
      . '<td align="right" style="vertical-align:top;white-space:nowrap;">'
      . ($f['paket'] !== '' ? '<span style="' . $font . 'display:inline-block;padding:5px 12px;border-radius:999px;background:#ffffff;border:1px solid ' . $K['guldkant'] . ';font-size:12px;font-weight:700;color:' . $K['guldmork'] . ';">' . lh_e($f['paket']) . '</span>' : '')
      . '<p style="' . $font . 'margin:10px 0 0;font-size:' . ($harKr ? '22' : '15') . 'px;font-weight:700;color:' . $K['ink'] . ';">' . lh_e($f['pris']) . '</p></td>'
      . '</tr></table></td></tr></table>'
      . '<p style="' . $font . 'margin:10px 4px 0;font-size:12px;line-height:1.5;color:' . $K['ink3'] . ';">' . ($harKr ? 'Priset från Bygg online, inkl. moms. Frakt tillkommer enligt zon, och det slutliga priset står i din offert.' : 'Priset räknar vi fram i din offert.') . '</p>';
  }
  // så går det till
  $h .= $etikett('Så går det till nu') . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">';
  $sista = count($steg) - 1;
  foreach ($steg as $i => [$r, $t]) {
    $h .= '<tr><td width="46" style="vertical-align:top;padding:0 0 ' . ($i < $sista ? '18' : '0') . 'px;">'
      . '<div style="' . $font . 'width:30px;height:30px;line-height:30px;border-radius:50%;background:' . $K['guld'] . ';text-align:center;font-size:13px;font-weight:700;color:#ffffff;">' . ($i + 1) . '</div></td>'
      . '<td style="' . $font . 'vertical-align:top;padding:4px 0 ' . ($i < $sista ? '18' : '0') . 'px;"><p style="margin:0;font-size:16px;font-weight:700;color:' . $K['ink'] . ';">' . lh_e($r) . '</p>'
      . '<p style="margin:4px 0 0;font-size:15px;line-height:1.55;color:' . $K['ink2'] . ';">' . lh_e($t) . '</p></td></tr>';
  }
  $h .= '</table>';
  // knappar
  $h .= '<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:30px;"><tr><td>';
  if ($offert && $f['lank'] !== '') $h .= $knapp('Se ditt hus i 3D &rarr;', $f['lank'], true) . $knapp('Våra hus', 'https://legohusstockholm.se/priser.html', false);
  else $h .= $knapp('Rita ditt hus i 3D &rarr;', 'https://legohusstockholm.se/rita-hus.html', true) . $knapp('Våra hus', 'https://legohusstockholm.se/priser.html', false);
  $h .= '</td></tr></table>'
    // hälsning
    . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:26px;border-top:1px solid ' . $K['linje'] . ';"><tr><td style="padding-top:24px;">'
    . '<p style="' . $font . 'margin:0;font-size:15px;line-height:1.6;color:' . $K['ink2'] . ';">Kommer du på något mer? Svara bara på det här mejlet, så hamnar det direkt hos oss.</p>'
    . '<p style="' . $serif . 'margin:18px 0 0;font-size:19px;line-height:1.4;color:' . $K['ink'] . ';font-style:italic;">Varma hälsningar,</p>'
    . '<p style="' . $font . 'margin:4px 0 0;font-size:15px;font-weight:700;color:' . $K['ink'] . ';">Oss på Legohus Stockholm</p>'
    . '</td></tr></table>'
    . '</td></tr></table></td></tr>'
    // fot
    . '<tr><td align="center" style="' . $font . 'padding:24px 10px 0;font-size:12px;line-height:1.8;color:' . $K['ink2'] . ';">'
    . 'Attefallshus och fritidshus, byggda under tak i Sverige<br>'
    . '<a href="mailto:info@legohusstockholm.se" style="color:' . $K['ink2'] . ';">info@legohusstockholm.se</a> &nbsp;·&nbsp; <a href="https://legohusstockholm.se/" style="color:' . $K['ink2'] . ';">legohusstockholm.se</a> &nbsp;·&nbsp; <a href="https://www.instagram.com/legohusstockholm/" style="color:' . $K['ink2'] . ';">Instagram</a><br>'
    . '<span style="color:' . $K['ink3'] . ';">Du får det här mejlet för att du skickade en förfrågan på legohusstockholm.se.</span></td></tr>'
    . '</table></td></tr></table></body></html>';

  // ren text
  $t = $hej . "\n\n"
    . ($offert ? 'Vad roligt att du vill bygga med oss. Din förfrågan om ' . $f['hus'] . ($f['paket'] !== '' ? ' med ' . $f['paket'] : '') . ($f['pris'] !== '' ? ' (' . $f['pris'] . ')' : '') . ' ligger nu hos oss, och vi hör av oss personligen så snart vi har gått igenom den.'
               : 'Vad roligt att du hörde av dig. Ditt meddelande ligger nu hos oss, och vi hör av oss personligen så snart vi har läst det.')
    . "\n\nSå går det till nu:\n";
  foreach ($steg as $i => [$r, $x]) $t .= ($i + 1) . '. ' . $r . ' – ' . $x . "\n";
  if ($offert && $f['lank'] !== '') $t .= "\nSe ditt hus i 3D: " . $f['lank'] . "\n";
  $t .= "\nKommer du på något mer? Svara bara på det här mejlet.\n\nVarma hälsningar,\nOss på Legohus Stockholm\ninfo@legohusstockholm.se · https://legohusstockholm.se/\n";
  return [$amne, $t, $h];
}
