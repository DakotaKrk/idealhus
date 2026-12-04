<?php
// Legohus besöksräknare (2026-12-03). Cookiefri och utan personuppgifter.
//
// logga.js skickar en rad per sidvisning hit (navigator.sendBeacon). Här sparas:
//   tid, sida, varifrån besökaren kom (Google, Instagram ...), enhet (mobil/dator/surfplatta)
//   och ett dagsid: en hash av IP-adress + webbläsare + ett slumpsalt som byts varje dygn.
// IP-adressen sparas aldrig, saltet för gårdagen raderas, så ingen kan följa en person
// mellan dagar eller räkna tillbaka till en IP. Samma upplägg som Plausible och Umami.
//
// Raderna ligger i besok-data/ÅÅÅÅ-MM.php. Filerna börjar med <?php exit; så att de inte
// går att läsa via webben, och mappen får en .htaccess som nekar allt.
// Läses av statistik.php. skicka.php lägger till en rad (typ "forfragan") när en förfrågan skickats.

header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

const LH_VARDAR = ['legohusstockholm.se', 'www.legohusstockholm.se', '127.0.0.1', 'localhost'];
define('LH_DATA', __DIR__ . '/besok-data');

function lh_data_mapp() {
  if (!is_dir(LH_DATA)) @mkdir(LH_DATA, 0755, true);
  $h = LH_DATA . '/.htaccess';
  if (!is_file($h)) @file_put_contents($h, "Require all denied\n<IfModule !mod_authz_core.c>\nDeny from all\n</IfModule>\n");
}

// dagens salt: slumpat, sparat i en fil per dag, gamla raderas
function lh_salt() {
  lh_data_mapp();
  $dag = date('Y-m-d');
  $fil = LH_DATA . '/salt-' . $dag . '.php';
  $s = is_file($fil) ? trim(substr((string) @file_get_contents($fil), 14)) : '';
  if (strlen($s) < 32) {
    $s = bin2hex(random_bytes(16));
    @file_put_contents($fil, '<?php exit; ?>' . $s, LOCK_EX);
    foreach (glob(LH_DATA . '/salt-*.php') ?: [] as $g) if ($g !== $fil) @unlink($g);
  }
  return $s;
}

function lh_dagsid() {
  $ip = $_SERVER['REMOTE_ADDR'] ?? '';
  $ua = $_SERVER['HTTP_USER_AGENT'] ?? '';
  return substr(hash('sha256', lh_salt() . '|' . $ip . '|' . $ua), 0, 16);
}

function lh_skriv(array $rad) {
  lh_data_mapp();
  $fil = LH_DATA . '/' . date('Y-m') . '.php';
  $ny = !is_file($fil);
  $f = @fopen($fil, 'a');
  if (!$f) return false;
  flock($f, LOCK_EX);
  if ($ny) fwrite($f, "<?php exit; ?>\n");
  fwrite($f, json_encode($rad, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n");
  flock($f, LOCK_UN);
  fclose($f);
  return true;
}

function lh_robot($ua) {
  return $ua === '' || preg_match('/bot|crawl|spider|slurp|preview|headless|lighthouse|pingdom|monitor|curl|wget|python|java\/|httpclient|facebookexternalhit|embedly|whatsapp|telegram/i', $ua);
}

// skicka.php räknar förfrågningar med den här
function lh_besok_handelse($typ) {
  if (lh_robot($_SERVER['HTTP_USER_AGENT'] ?? '')) return;
  lh_skriv(['t' => time(), 'h' => $typ, 'id' => lh_dagsid()]);
}

// Körs bara när filen anropas direkt (inte när skicka.php tar in den).
if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') !== 'besok.php') return;

function lh_ok() { http_response_code(204); exit; }

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') lh_ok();
$ua = $_SERVER['HTTP_USER_AGENT'] ?? '';
if (lh_robot($ua)) lh_ok();
$kalla = $_SERVER['HTTP_ORIGIN'] ?? ($_SERVER['HTTP_REFERER'] ?? '');
$vard = $kalla ? strtolower((string) parse_url($kalla, PHP_URL_HOST)) : '';
if (!$vard || !in_array($vard, LH_VARDAR, true)) lh_ok();

$in = json_decode((string) file_get_contents('php://input', false, null, 0, 2048), true);
if (!is_array($in)) lh_ok();

// sidan: bara sökvägen, utan frågetecken, max 120 tecken
$sida = (string) ($in['p'] ?? '/');
$sida = '/' . ltrim(preg_replace('/[^a-z0-9\/._-]/i', '', strtok($sida, '?#')), '/');
if ($sida === '/index.html') $sida = '/';
$sida = substr($sida, 0, 120);
// 404-sidan (logga.js skickar f=1): spara den trasiga adressen med ! först, så att statistiken
// kan lista den för sig. Den som öppnar /404.html direkt räknas inte.
if (!empty($in['f'])) { if ($sida === '/404.html') lh_ok(); $sida = '!' . $sida; }

// varifrån: utm_source, Instagrams egen webbläsare, annars hänvisande sajt
$utm = strtolower(substr(preg_replace('/[^a-z0-9_.-]/i', '', (string) ($in['u'] ?? '')), 0, 40));
$ref = (string) ($in['r'] ?? '');
$refVard = $ref ? strtolower((string) parse_url($ref, PHP_URL_HOST)) : '';
$refVard = preg_replace('/^www\./', '', $refVard);
$intern = in_array($refVard, ['legohusstockholm.se', '127.0.0.1', 'localhost'], true);
if (in_array($utm, ['ig', 'instagram'], true) || stripos($ua, 'Instagram') !== false || preg_match('/(^|\.)instagram\.com$/', $refVard)) $kalla = 'Instagram';
elseif (in_array($utm, ['fb', 'facebook'], true) || preg_match('/FBAN|FBAV/', $ua) || preg_match('/(^|\.)facebook\.com$|(^|\.)fb\.com$/', $refVard)) $kalla = 'Facebook';
elseif (preg_match('/(^|\.)google\./', $refVard)) $kalla = 'Google';
elseif (preg_match('/(^|\.)bing\.com$/', $refVard)) $kalla = 'Bing';
elseif (preg_match('/hitta\.se$|eniro\.se$/', $refVard)) $kalla = 'Hitta/Eniro';
elseif ($intern) $kalla = '';
elseif ($utm !== '') $kalla = ucfirst($utm);
elseif ($refVard !== '') $kalla = substr($refVard, 0, 60);
else $kalla = 'Direkt';

// enhet: skärmbredd från sidan, annars webbläsaren
$w = (int) ($in['w'] ?? 0);
if (preg_match('/iPad|Tablet/i', $ua) || ($w >= 600 && $w < 1024 && preg_match('/Android|Mobile/i', $ua))) $enhet = 'Surfplatta';
elseif (preg_match('/Mobi|iPhone|Android/i', $ua) || ($w > 0 && $w < 600)) $enhet = 'Mobil';
else $enhet = 'Dator';

lh_skriv(['t' => time(), 'id' => lh_dagsid(), 'p' => $sida, 'k' => $kalla, 'e' => $enhet]);
lh_ok();
