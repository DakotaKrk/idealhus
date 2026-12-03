<?php
// Skickar hemsidans förfrågningar (kontaktformuläret och offertsidan) som e-post från servern,
// så att besökarens eget e-postprogram aldrig behöver öppnas.
// Avsändaren är en adress på idealhus.se: den domänens SPF godkänner Loopias servrar
// (legohusstockholm.se tar bara emot post från Microsoft 365). Svara-till är kundens adress.
// Kopiorna står bara här på servern och syns aldrig för besökaren (varje mottagare får ett eget mejl).

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

const TILL = 'info@legohusstockholm.se';
// Kopiorna och felsökningsnyckeln står i skicka-installningar.php, som bara finns här på datorn
// och på servern (inte på GitHub). Utan den filen går förfrågan bara till info@.
if (is_file(__DIR__ . '/skicka-installningar.php')) require __DIR__ . '/skicka-installningar.php';
if (!defined('KOPIOR')) define('KOPIOR', []);
if (!defined('STATUSNYCKEL')) define('STATUSNYCKEL', '');
// kundens bekräftelsemejl: på först när Legohus sagt ja (sätts i skicka-installningar.php)
if (!defined('KVITTO')) define('KVITTO', false);
const FRAN = 'hemsidan@idealhus.se';
const VARDAR = ['legohusstockholm.se', 'www.legohusstockholm.se', '127.0.0.1', 'localhost'];

function svar($kod, $data) { http_response_code($kod); echo json_encode($data, JSON_UNESCAPED_UNICODE); exit; }
function rad($s, $max) { $s = trim(str_replace(["\r", "\n", "\0"], ' ', (string) $s)); return function_exists('mb_substr') ? mb_substr($s, 0, $max, 'UTF-8') : substr($s, 0, $max); }
function text($s, $max) { $s = str_replace(["\r\n", "\r", "\0"], ["\n", "\n", ''], (string) $s); $s = trim($s); return function_exists('mb_substr') ? mb_substr($s, 0, $max, 'UTF-8') : substr($s, 0, $max); }

// logg utan personuppgifter (tid och ok/FEL per mottagare), i tmp utanför webben
define('LOGG', rtrim(sys_get_temp_dir(), '/\\') . '/lh-skicka.log');
// felsökning: ?status=<nyckel> visar de senaste utskicken
if (STATUSNYCKEL !== '' && ($_GET['status'] ?? '') === STATUSNYCKEL) { $r = @file(LOGG); svar(200, ['ok' => true, 'php' => PHP_VERSION, 'sendmail' => ini_get('sendmail_path'), 'logg' => $r ? array_slice($r, -10) : []]); }

// förhandsvisning av mejlet (inget skickas): ?forhand=<nyckel>&typ=offert eller kontakt
if (STATUSNYCKEL !== '' && ($_GET['forhand'] ?? '') === STATUSNYCKEL) {
  require __DIR__ . '/skicka-mejl.php';
  $typ = $_GET['typ'] ?? 'offert';
  $o = in_array($typ, ['offert', 'kvitto'], true);
  $fn = in_array($typ, ['kvitto', 'kvitto-kontakt'], true) ? 'lh_kvitto' : 'lh_mejl';
  [, , $html] = $fn(['typ' => $o ? 'offert' : 'kontakt', 'bild_url' => $o ? 'https://legohusstockholm.se/images/mejl/exempel-yasmine.jpg' : '', 'namn' => 'Anna Andersson', 'epost' => 'anna@exempel.se', 'telefon' => '070-123 45 67',
    'plats' => 'Värmdö', 'start' => $o ? '2027-05' : '', 'meddelande' => "Hej!\nVi har en sjötomt och funderar på huset som gästhus. Går det att få en större altan?",
    'miljo' => $o ? '' : 'Vid havet', 'hustyp' => $o ? '' : 'Attefallshus', 'anvandning' => $o ? '' : 'Gästhus',
    'hus' => 'Yasmine', 'storlek' => '30 m² · 7,5 × 4 m', 'paket' => 'Klimatskal', 'pris' => '595 000 kr', 'lank' => 'https://legohusstockholm.se/rita-hus.html?modell=kupa-30&paket=klimatskal',
    'val' => $o ? [['Fasad', 'Grånad gran', '#9b8f80'], ['Tak', 'Svart', '#252628'], ['Fönster och plåt', 'Grågrön', '#8d968a'], ['Rum', '1 sovrum + loft', '']] : [],
    'text' => '', 'amne' => 'Förhandsvisning']);
  header('Content-Type: text/html; charset=utf-8'); echo $html; exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') svar(405, ['ok' => false, 'fel' => 'metod']);

// bara från hemsidan själv
$kalla = $_SERVER['HTTP_ORIGIN'] ?? ($_SERVER['HTTP_REFERER'] ?? '');
$vard = $kalla ? parse_url($kalla, PHP_URL_HOST) : '';
if ($vard && !in_array(strtolower($vard), VARDAR, true)) svar(403, ['ok' => false, 'fel' => 'källa']);

// lockbetet: botar fyller i det, svaret ser ut som vanligt
if (!empty($_POST['_honey'])) svar(200, ['ok' => true]);

$namn = rad($_POST['namn'] ?? ($_POST['name'] ?? ''), 120);
$epost = rad($_POST['epost'] ?? ($_POST['email'] ?? ''), 200);
if ($namn === '' || !filter_var($epost, FILTER_VALIDATE_EMAIL)) svar(422, ['ok' => false, 'fel' => 'namn eller e-post']);

// högst 5 förfrågningar per tio minuter från samma adress (bara riktiga, felaktiga räknas inte)
$ip = $_SERVER['REMOTE_ADDR'] ?? '';
// Står en server framför (lokal/privat adress) är det den som syns i REMOTE_ADDR, och då skulle
// alla besökare dela samma spärr. Ta i så fall besökarens adress som den servern skickar med
// (X-Real-IP, annars sista adressen i X-Forwarded-For - den som servern själv lade till).
if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
  $xff = array_map('trim', explode(',', (string) ($_SERVER['HTTP_X_FORWARDED_FOR'] ?? '')));
  $fram = trim((string) ($_SERVER['HTTP_X_REAL_IP'] ?? '')) ?: end($xff);
  if (filter_var($fram, FILTER_VALIDATE_IP)) $ip = $fram;
}
$fil = rtrim(sys_get_temp_dir(), '/\\') . '/lh-skicka-' . md5($ip);
$nu = time();
$tider = array_filter(array_map('intval', explode(',', (string) @file_get_contents($fil))), function ($t) use ($nu) { return $t > $nu - 600; });
if (count($tider) >= 5) svar(429, ['ok' => false, 'fel' => 'för många']);
$tider[] = $nu;
@file_put_contents($fil, implode(',', $tider));


// ---- förfrågan ----
require __DIR__ . '/skicka-mejl.php';
$val = json_decode((string) ($_POST['_val'] ?? ''), true);
$val = is_array($val) ? array_slice(array_values(array_filter(array_map(function ($v) {
  if (!is_array($v) || count($v) < 2) return null;
  $farg = isset($v[2]) && preg_match('/^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,%]+\))$/', trim((string) $v[2])) ? trim((string) $v[2]) : '';
  return [rad($v[0], 60), rad($v[1], 200), $farg];
}, $val))), 0, 30) : [];
$f = [
  'typ' => rad($_POST['_typ'] ?? '', 20), 'namn' => $namn, 'epost' => $epost,
  'telefon' => rad($_POST['telefon'] ?? ($_POST['phone'] ?? ''), 40),
  'plats' => rad($_POST['plats'] ?? ($_POST['city'] ?? ''), 160),
  'start' => rad($_POST['start'] ?? '', 40),
  'meddelande' => text($_POST['meddelande'] ?? ($_POST['message'] ?? ''), 5000),
  'miljo' => rad($_POST['miljo'] ?? '', 80), 'hustyp' => rad($_POST['hustyp'] ?? '', 80), 'anvandning' => rad($_POST['anvandning'] ?? '', 80),
  'hus' => rad($_POST['_hus'] ?? '', 80), 'storlek' => rad($_POST['_storlek'] ?? '', 80), 'paket' => rad($_POST['_paket'] ?? '', 80),
  'pris' => rad($_POST['_pris'] ?? '', 40), 'val' => $val, 'text' => text($_POST['_text'] ?? '', 8000),
  'amne' => rad($_POST['_amne'] ?? '', 200),
];
// länken till huset: bara till hemsidan
$lank = rad($_POST['_lank'] ?? '', 600);
$f['lank'] = preg_match('#^https://(www\.)?legohusstockholm\.se/#', $lank) ? $lank : '';
if ($f['typ'] === 'offert' && $f['hus'] === '') $f['typ'] = '';
if ($f['amne'] === '') $f['amne'] = 'Förfrågan från legohusstockholm.se: ' . $namn;
// husets bild från Bygg online (JPEG, högst ca 1,5 MB), inbäddad i mejlet
$bild = '';
if (preg_match('#^data:image/jpeg;base64,([A-Za-z0-9+/=]+)$#', (string) ($_POST['_bild'] ?? ''), $m) && strlen($m[1]) < 2000000) {
  $b = base64_decode($m[1], true);
  if ($b !== false && substr($b, 0, 3) === "\xFF\xD8\xFF") {
    // bilden läggs på servern och mejlet länkar till den (inbäddade bilder visades inte i Outlook).
    // Slumpat namn, så att ingen kan gissa sig fram till andras bilder. Äldre än ett år rensas.
    $mapp = __DIR__ . '/offertbild';
    if (!is_dir($mapp)) @mkdir($mapp, 0755);
    $namnfil = bin2hex(random_bytes(12)) . '.jpg';
    if (is_dir($mapp) && @file_put_contents($mapp . '/' . $namnfil, $b) !== false) {
      $f['bild_url'] = 'https://legohusstockholm.se/offertbild/' . $namnfil;
      if (mt_rand(1, 20) === 1) foreach ((array) glob($mapp . '/*.jpg') as $gammal) if (@filemtime($gammal) < time() - 365 * 86400) @unlink($gammal);
    } else {
      $bild = $b; $f['bild_cid'] = 'huset-' . bin2hex(random_bytes(6)) . '@legohus';   // reserv: inbäddad
    }
  }
}
[$amne, $brod, $html] = lh_mejl($f);

// ---- MIME: text och HTML (med bilden inbäddad) ----
$g1 = 'lh1-' . bin2hex(random_bytes(8)); $g2 = 'lh2-' . bin2hex(random_bytes(8));
$innehall = "--$g1\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($brod)) . "\r\n";
if ($bild !== '') {
  $innehall .= "--$g1\r\nContent-Type: multipart/related; boundary=\"$g2\"\r\n\r\n"
    . "--$g2\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($html)) . "\r\n"
    . "--$g2\r\nContent-Type: image/jpeg; name=\"huset.jpg\"\r\nContent-Transfer-Encoding: base64\r\nContent-ID: <" . $f['bild_cid'] . ">\r\nContent-Disposition: inline; filename=\"huset.jpg\"\r\n\r\n" . chunk_split(base64_encode($bild)) . "\r\n"
    . "--$g2--\r\n";
} else {
  $innehall .= "--$g1\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($html)) . "\r\n";
}
$innehall .= "--$g1--\r\n";

$rubriker = [
  'From: =?UTF-8?B?' . base64_encode('Legohus hemsidan') . '?= <' . FRAN . '>',
  'Reply-To: =?UTF-8?B?' . base64_encode($namn) . '?= <' . $epost . '>',
  'MIME-Version: 1.0',
  'Content-Type: multipart/alternative; boundary="' . $g1 . '"',
];
// ett mejl per mottagare (dold kopia via Bcc kom inte fram), och en logg utan personuppgifter
$ok = false; $logg = [];
foreach (array_merge([TILL], KOPIOR) as $i => $till) {
  $r = @mail($till, '=?UTF-8?B?' . base64_encode($amne) . '?=', $innehall, implode("\r\n", $rubriker), '-f' . FRAN);
  if ($i === 0) $ok = $r;
  $logg[] = substr($till, 0, 4) . ':' . ($r ? 'ok' : 'FEL');
}
// kunden får en bekräftelse (bara när förfrågan kom fram till oss). Svar går till info@.
if ($ok && KVITTO) {
  // kvittot går till en adress vem som helst kan skriva in: bara kända hus, paket och priser
  // följer med, så att formuläret inte kan bära främmande text till främlingar
  $k = $f;
  if (!in_array($k['hus'], ['Yasmine', 'Linnéa', 'Isabelle', 'Pulpet 70', 'Sadel 90'], true)) { $k['typ'] = ''; $k['hus'] = ''; $k['bild_url'] = ''; }
  if (!in_array($k['paket'], ['Prefab stomme', 'Klimatskal', 'Nyckelfärdig modul', 'Nyckelfärdig modul + entreprenad'], true)) $k['paket'] = '';
  if (!preg_match('/^(från )?[\d\s\x{a0}\x{202f}]+ kr$|^Pris på förfrågan$/u', $k['pris'])) $k['pris'] = '';
  if (!preg_match('/^[\d\s,.×m²·]*$/u', $k['storlek'])) $k['storlek'] = '';
  [$kAmne, $kText, $kHtml] = lh_kvitto($k);
  $k1 = 'lk-' . bin2hex(random_bytes(8));
  $kInnehall = "--$k1\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($kText)) . "\r\n"
    . "--$k1\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($kHtml)) . "\r\n--$k1--\r\n";
  $kRubriker = [
    'From: =?UTF-8?B?' . base64_encode('Legohus Stockholm') . '?= <' . FRAN . '>',
    'Reply-To: =?UTF-8?B?' . base64_encode('Legohus Stockholm') . '?= <' . TILL . '>',
    'MIME-Version: 1.0',
    'Content-Type: multipart/alternative; boundary="' . $k1 . '"',
  ];
  $r = @mail($epost, '=?UTF-8?B?' . base64_encode($kAmne) . '?=', $kInnehall, implode("\r\n", $kRubriker), '-f' . FRAN);
  $logg[] = 'kund:' . ($r ? 'ok' : 'FEL');
}
@file_put_contents(LOGG, date('Y-m-d H:i:s') . ' ' . implode(' ', $logg) . ($bild !== '' ? ' bild' : '') . (!empty($f['bild_url']) ? ' bildlänk' : '') . "\n", FILE_APPEND);
if (!$ok) svar(500, ['ok' => false, 'fel' => 'skickades inte']);
// besöksstatistiken räknar förfrågan (bara typen, inget om kunden)
if (is_file(__DIR__ . '/besok.php')) { try { require_once __DIR__ . '/besok.php'; lh_besok_handelse(($f['typ'] ?? '') === 'offert' ? 'offert' : 'kontakt'); } catch (Throwable $e) {} }
svar(200, ['ok' => true]);
