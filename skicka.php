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
const FRAN = 'hemsidan@idealhus.se';
const VARDAR = ['legohusstockholm.se', 'www.legohusstockholm.se', '127.0.0.1', 'localhost'];

function svar($kod, $data) { http_response_code($kod); echo json_encode($data, JSON_UNESCAPED_UNICODE); exit; }
function rad($s, $max) { $s = trim(str_replace(["\r", "\n", "\0"], ' ', (string) $s)); return function_exists('mb_substr') ? mb_substr($s, 0, $max, 'UTF-8') : substr($s, 0, $max); }
function text($s, $max) { $s = str_replace(["\r\n", "\r", "\0"], ["\n", "\n", ''], (string) $s); $s = trim($s); return function_exists('mb_substr') ? mb_substr($s, 0, $max, 'UTF-8') : substr($s, 0, $max); }

// logg utan personuppgifter (tid och ok/FEL per mottagare), i tmp utanför webben
define('LOGG', rtrim(sys_get_temp_dir(), '/\\') . '/lh-skicka.log');
// felsökning: ?status=<nyckel> visar de senaste utskicken
if (STATUSNYCKEL !== '' && ($_GET['status'] ?? '') === STATUSNYCKEL) { $r = @file(LOGG); svar(200, ['ok' => true, 'php' => PHP_VERSION, 'sendmail' => ini_get('sendmail_path'), 'logg' => $r ? array_slice($r, -10) : []]); }

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') svar(405, ['ok' => false, 'fel' => 'metod']);

// bara från hemsidan själv
$kalla = $_SERVER['HTTP_ORIGIN'] ?? ($_SERVER['HTTP_REFERER'] ?? '');
$vard = $kalla ? parse_url($kalla, PHP_URL_HOST) : '';
if ($vard && !in_array(strtolower($vard), VARDAR, true)) svar(403, ['ok' => false, 'fel' => 'källa']);

// lockbetet: botar fyller i det, svaret ser ut som vanligt
if (!empty($_POST['_honey'])) svar(200, ['ok' => true]);

// högst 5 förfrågningar per tio minuter från samma adress
$ip = $_SERVER['REMOTE_ADDR'] ?? '';
$fil = rtrim(sys_get_temp_dir(), '/\\') . '/lh-skicka-' . md5($ip);
$nu = time();
$tider = array_filter(array_map('intval', explode(',', (string) @file_get_contents($fil))), function ($t) use ($nu) { return $t > $nu - 600; });
if (count($tider) >= 5) svar(429, ['ok' => false, 'fel' => 'för många']);
$tider[] = $nu;
@file_put_contents($fil, implode(',', $tider));

$namn = rad($_POST['namn'] ?? ($_POST['name'] ?? ''), 120);
$epost = rad($_POST['epost'] ?? ($_POST['email'] ?? ''), 200);
if ($namn === '' || !filter_var($epost, FILTER_VALIDATE_EMAIL)) svar(422, ['ok' => false, 'fel' => 'namn eller e-post']);

$amne = rad($_POST['_amne'] ?? '', 200);
if ($amne === '') $amne = 'Förfrågan från legohusstockholm.se: ' . $namn;
$brod = text($_POST['_text'] ?? '', 8000);
if ($brod === '') {
  $rader = [];
  foreach ($_POST as $k => $v) { if ($k[0] === '_' || is_array($v)) continue; $rader[] = rad($k, 40) . ': ' . text($v, 2000); }
  $brod = implode("\n", $rader);
}
$brod .= "\n\n--\nSkickat från formuläret på legohusstockholm.se " . date('Y-m-d H:i');

$rubriker = [
  'From: =?UTF-8?B?' . base64_encode('Legohus hemsidan') . '?= <' . FRAN . '>',
  'Reply-To: =?UTF-8?B?' . base64_encode($namn) . '?= <' . $epost . '>',
  'MIME-Version: 1.0',
  'Content-Type: text/plain; charset=UTF-8',
  'Content-Transfer-Encoding: 8bit',
];
// ett mejl per mottagare (dold kopia via Bcc kom inte fram), och en logg utan personuppgifter
$ok = false; $logg = [];
foreach (array_merge([TILL], KOPIOR) as $i => $till) {
  $r = @mail($till, '=?UTF-8?B?' . base64_encode($amne) . '?=', $brod, implode("\r\n", $rubriker), '-f' . FRAN);
  if ($i === 0) $ok = $r;
  $logg[] = substr($till, 0, 4) . ':' . ($r ? 'ok' : 'FEL');
}
@file_put_contents(LOGG, date('Y-m-d H:i:s') . ' ' . implode(' ', $logg) . "\n", FILE_APPEND);
if (!$ok) svar(500, ['ok' => false, 'fel' => 'skickades inte']);
svar(200, ['ok' => true]);
