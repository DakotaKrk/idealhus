<?php
// Legohus besöksstatistik (2026-12-03): statistik.php?k=<STATISTIKNYCKEL>
// Läser raderna som besok.php sparar och visar besökare, sidor, källor och förfrågningar.
// Utan rätt nyckel: 404. Sidan indexeras aldrig.

header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');

if (is_file(__DIR__ . '/skicka-installningar.php')) require __DIR__ . '/skicka-installningar.php';
if (!defined('STATISTIKNYCKEL')) define('STATISTIKNYCKEL', '');
$nyckel = (string) ($_GET['k'] ?? '');
if (STATISTIKNYCKEL === '' || !hash_equals(STATISTIKNYCKEL, $nyckel)) { http_response_code(404); header('Content-Type: text/plain; charset=utf-8'); echo 'Sidan finns inte.'; exit; }

date_default_timezone_set('Europe/Stockholm');
$DATA = __DIR__ . '/besok-data';
$perioder = ['1' => 'Idag', '7' => '7 dagar', '30' => '30 dagar', 'alla' => 'Sedan start'];
$per = (string) ($_GET['d'] ?? '30');
if (!isset($perioder[$per])) $per = '30';
$idag = new DateTimeImmutable('today');
$fran = $per === 'alla' ? 0 : $idag->modify('-' . ((int) $per - 1) . ' days')->getTimestamp();

// läs alla rader
$rader = [];
foreach (glob($DATA . '/????-??.php') ?: [] as $fil) {
  foreach (file($fil, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $l) {
    if ($l[0] !== '{') continue;
    $r = json_decode($l, true);
    if (is_array($r) && isset($r['t'])) $rader[] = $r;
  }
}
$forsta = $rader ? min(array_column($rader, 't')) : time();
if ($per === 'alla') $fran = (new DateTimeImmutable('@' . $forsta))->setTimezone(new DateTimeZone('Europe/Stockholm'))->setTime(0, 0)->getTimestamp();

$NAMN = ['/' => 'Startsidan', '/rita-hus.html' => 'Bygg online (3D)', '/offert.html' => 'Offertsidan', '/kontakt.html' => 'Kontakt',
  '/priser.html' => 'Priser', '/attefallshus.html' => 'Attefallshus', '/fritidshus.html' => 'Fritidshus', '/kupa-30.html' => 'Yasmine 30 m²',
  '/kupa-40.html' => 'Linnéa 40 m²', '/sadel-50.html' => 'Isabelle 50 m²', '/pulpet-70.html' => 'Pulpet 70', '/sadel-90.html' => 'Sadel 90',
  '/om-oss.html' => 'Om oss', '/sa-fungerar-det.html' => 'Så fungerar det', '/proffs.html' => 'Proffs'];
function sidnamn($p, $N) { if (isset($N[$p])) return $N[$p]; $s = preg_replace('/\.html$/', '', ltrim($p, '/')); return ucfirst(str_replace('-', ' ', $s)); }

$dagar = []; // 'Y-m-d' => [besökare => set, visningar => n]
for ($t = $fran; $t <= $idag->getTimestamp(); $t += 86400) $dagar[date('Y-m-d', $t)] = ['b' => [], 'v' => 0];
$besok = []; $sidor = []; $hand = ['offert' => 0, 'kontakt' => 0]; $nu = 0; $nuIds = [];
foreach ($rader as $r) {
  if ($r['t'] < $fran) continue;
  $d = date('Y-m-d', $r['t']);
  if (!isset($dagar[$d])) $dagar[$d] = ['b' => [], 'v' => 0];
  if (isset($r['h'])) { if (isset($hand[$r['h']])) $hand[$r['h']]++; continue; }
  $nyck = $d . '|' . $r['id'];
  $dagar[$d]['b'][$r['id']] = 1; $dagar[$d]['v']++;
  if (!isset($besok[$nyck])) $besok[$nyck] = ['k' => '', 'e' => $r['e'] ?? 'Dator', 's' => [], 'n' => 0];
  $b = &$besok[$nyck];
  if ($b['k'] === '' && ($r['k'] ?? '') !== '') $b['k'] = $r['k'];
  $b['s'][$r['p']] = 1; $b['n']++;
  unset($b);
  if (!isset($sidor[$r['p']])) $sidor[$r['p']] = ['b' => [], 'v' => 0];
  $sidor[$r['p']]['b'][$nyck] = 1; $sidor[$r['p']]['v']++;
  if ($r['t'] > time() - 1800) $nuIds[$r['id']] = 1;
}
ksort($dagar);
$antalB = count($besok);
$antalV = array_sum(array_map(fn($d) => $d['v'], $dagar));
$kallor = []; $enheter = []; $bygg = 0; $offs = 0; $enSida = 0;
foreach ($besok as $b) {
  $k = $b['k'] !== '' ? $b['k'] : 'Direkt';
  $kallor[$k] = ($kallor[$k] ?? 0) + 1;
  $enheter[$b['e']] = ($enheter[$b['e']] ?? 0) + 1;
  if (isset($b['s']['/rita-hus.html'])) $bygg++;
  if (isset($b['s']['/offert.html'])) $offs++;
  if ($b['n'] === 1) $enSida++;
}
arsort($kallor); arsort($enheter);
$sidLista = []; $trasiga = [];
foreach ($sidor as $p => $s) if ($p === '/404.html') continue; elseif ($p[0] === '!') $trasiga[] = ['url' => substr($p, 1), 'b' => count($s['b']), 'v' => $s['v']]; else $sidLista[] = ['p' => sidnamn($p, $NAMN), 'url' => $p, 'b' => count($s['b']), 'v' => $s['v']];
usort($sidLista, fn($a, $b) => $b['b'] <=> $a['b']);
$sidLista = array_slice($sidLista, 0, 12);
usort($trasiga, fn($a, $b) => $b['v'] <=> $a['v']);
$serie = [];
foreach ($dagar as $d => $x) $serie[] = [$d, count($x['b']), $x['v']];
$forfr = $hand['offert'] + $hand['kontakt'];

function e($s) { return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); }
function tal($n) { return number_format($n, 0, ',', ' '); }
$mans = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
$datum = fn($ts) => (int) date('j', $ts) . ' ' . $mans[(int) date('n', $ts) - 1];
$periodText = $datum($fran) . ' – ' . $datum(time());
$k = e($nyckel);
?><!DOCTYPE html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Besöksstatistik · Legohus Stockholm</title>
<link rel="icon" href="favicon.ico">
<style>
@font-face{font-family:Poppins;src:url(fonts/poppins-500.woff2) format("woff2");font-weight:500;font-display:swap}
@font-face{font-family:Poppins;src:url(fonts/poppins-600.woff2) format("woff2");font-weight:600;font-display:swap}
@font-face{font-family:Poppins;src:url(fonts/poppins-700.woff2) format("woff2");font-weight:700;font-display:swap}
@font-face{font-family:Manrope;src:url(fonts/manrope.woff2) format("woff2");font-weight:200 800;font-display:swap}
:root{--ben:#f7f5f0;--ben2:#efebe3;--vit:#fff;--kol:#1b1915;--t2:#4f4a42;--t3:#6c665c;--virke:#f0b56e;--virke-l:#fbead5;--virke-d:#8f5424;--skog:#3f6b50;--skog-l:#e3eee5;--kant:rgba(27,25,21,.1);
  --skugga:0 1px 2px rgba(27,25,21,.05),0 14px 34px -16px rgba(27,25,21,.22);
  --koppar:linear-gradient(-45deg,#6e3d14 0%,#9a5a24 30%,#c98a45 42%,#e0a35f 50%,#c98a45 58%,#9a5a24 70%,#6e3d14 100%)}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--ben);color:var(--kol);font:16px/1.6 Manrope,system-ui,sans-serif}
h1,h2,h3,.big{font-family:Poppins,system-ui,sans-serif}
h1{font-size:clamp(32px,4.6vw,52px);line-height:1.05;letter-spacing:-.03em;margin:0 0 10px;font-weight:700}
h1 em{font-style:normal;background:var(--koppar);-webkit-background-clip:text;background-clip:text;color:transparent}
h2{font-size:20px;margin:0 0 16px;font-weight:600}
.inre{width:min(1240px,100% - 2*clamp(16px,4vw,48px));margin:0 auto}
.topp{display:flex;align-items:center;gap:14px;margin-top:14px;background:rgba(255,255,255,.8);border:1px solid var(--kant);border-radius:999px;padding:10px 10px 10px 20px;box-shadow:var(--skugga)}
.topp img{height:22px}
.topp .live{margin-left:auto;display:flex;align-items:center;gap:8px;font:500 14px Poppins,sans-serif;color:var(--t2);padding-right:10px}
.topp .live i{width:9px;height:9px;border-radius:50%;background:#22a35a;box-shadow:0 0 0 0 rgba(34,163,90,.5);animation:puls 2s infinite}
@keyframes puls{70%{box-shadow:0 0 0 8px rgba(34,163,90,0)}100%{box-shadow:0 0 0 0 rgba(34,163,90,0)}}
.huvud{display:flex;justify-content:space-between;align-items:end;gap:20px;flex-wrap:wrap;margin:clamp(32px,5vw,56px) 0 24px}
.huvud p{margin:0;color:var(--t2)}
.val{display:inline-flex;background:var(--ben2);border-radius:999px;padding:4px;gap:2px;flex-wrap:wrap}
.val a{font:500 14px Poppins,sans-serif;color:var(--t2);text-decoration:none;padding:10px 16px;border-radius:999px}
.val a.pa{background:var(--vit);color:var(--kol);box-shadow:0 2px 8px -2px rgba(27,25,21,.2)}
.tal{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
.ruta,.kort{background:var(--vit);border:1px solid var(--kant);border-radius:24px;box-shadow:var(--skugga)}
.ruta{padding:20px 22px}
.big{display:block;font-size:clamp(30px,3.4vw,42px);line-height:1;font-weight:700;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.ruta span{display:block;font-weight:600;margin-top:10px}.ruta small{display:block;color:var(--t3);font-size:14px}
.ruta:first-child .big{background:var(--koppar);-webkit-background-clip:text;background-clip:text;color:transparent}
.kort{padding:clamp(20px,3vw,30px);margin-top:16px}
.fig{position:relative;height:280px}.fig svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.tips{position:absolute;pointer-events:none;background:var(--kol);color:var(--ben);border-radius:12px;padding:8px 12px;font-size:13px;line-height:1.4;white-space:nowrap;transform:translate(-50%,calc(-100% - 10px));opacity:0;transition:opacity .15s}
.tva{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}
.tva .kort{margin-top:16px}
.lista{display:grid;gap:12px}
.lista div{display:grid;grid-template-columns:minmax(0,11em) minmax(0,1fr) 3.5em;gap:12px;align-items:center;font-size:15px}
.lista .s{height:12px;background:var(--ben);border-radius:99px;overflow:hidden}.lista .s i{display:block;height:100%;background:var(--virke);border-radius:99px}
.lista.gron .s i{background:var(--skog)}
.lista b{text-align:right;font-variant-numeric:tabular-nums;font-family:Poppins,sans-serif}
.tom{color:var(--t3);margin:0}
table{width:100%;border-collapse:collapse;font-size:15px}
th,td{padding:10px 6px;border-bottom:1px solid var(--kant);text-align:left}tr:last-child td{border-bottom:0}
th{font:500 13px Poppins,sans-serif;color:var(--t3)}.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.not{color:var(--t3);font-size:13px;padding:28px 0 48px}
@media(max-width:900px){.tal{grid-template-columns:repeat(2,minmax(0,1fr))}.tva{grid-template-columns:minmax(0,1fr)}}
@media(max-width:480px){.lista div{grid-template-columns:minmax(0,8em) minmax(0,1fr) 3em}.ruta{padding:16px}.big{font-size:28px}}
</style>
</head>
<body>
<div class="inre">
  <div class="topp"><img src="images/legohus_logo.svg" alt="Legohus Stockholm"><span class="live"><i></i><?= tal(count($nuIds)) ?> på sajten just nu</span></div>

  <div class="huvud">
    <div><h1><em><?= tal($antalB) ?> besök</em> på hemsidan</h1><p><?= e($periodText) ?> · Räknat utan kakor. Varje besökare räknas en gång per dag.</p></div>
    <nav class="val" aria-label="Period"><?php foreach ($perioder as $id => $namn): ?><a href="?k=<?= $k ?>&amp;d=<?= $id ?>"<?= $id === $per ? ' class="pa" aria-current="page"' : '' ?>><?= e($namn) ?></a><?php endforeach; ?></nav>
  </div>

  <div class="tal">
    <div class="ruta"><b class="big"><?= tal($antalB) ?></b><span>besök</span><small><?= tal($antalV) ?> sidvisningar · <?= $antalB ? number_format($antalV / $antalB, 1, ',', '') : '0' ?> sidor per besök</small></div>
    <div class="ruta"><b class="big"><?= tal($bygg) ?></b><span>öppnade Bygg online</span><small><?= $antalB ? round($bygg / $antalB * 100) : 0 ?> % av besöken</small></div>
    <div class="ruta"><b class="big"><?= tal($offs) ?></b><span>tittade på en offert</span><small>sammanfattningen i Bygg online</small></div>
    <div class="ruta"><b class="big"><?= tal($forfr) ?></b><span>förfrågningar skickade</span><small><?= tal($hand['offert']) ?> offert · <?= tal($hand['kontakt']) ?> kontakt</small></div>
  </div>

  <div class="kort">
    <h2>Besök per dag</h2>
    <div class="fig" id="fig"><svg id="g" role="img" aria-label="Besök per dag"></svg><div class="tips" id="tips"></div></div>
  </div>

  <div class="tva">
    <div class="kort"><h2>Varifrån besökarna kom</h2>
      <?php if (!$kallor): ?><p class="tom">Inga besök ännu i perioden.</p><?php else: $m = max($kallor); ?>
      <div class="lista"><?php foreach ($kallor as $n => $v): ?><div><span><?= e($n) ?></span><span class="s"><i style="width:<?= round($v / $m * 100) ?>%"></i></span><b><?= tal($v) ?></b></div><?php endforeach; ?></div>
      <?php endif; ?>
    </div>
    <div class="kort"><h2>Enheter</h2>
      <?php if (!$enheter): ?><p class="tom">Inga besök ännu i perioden.</p><?php else: ?>
      <div class="lista gron"><?php foreach ($enheter as $n => $v): ?><div><span><?= e($n) ?></span><span class="s"><i style="width:<?= round($v / $antalB * 100) ?>%"></i></span><b><?= round($v / $antalB * 100) ?> %</b></div><?php endforeach; ?></div>
      <p class="tom" style="margin-top:18px;font-size:14px"><?= tal($enSida) ?> av <?= tal($antalB) ?> besök såg bara en sida.</p>
      <?php endif; ?>
    </div>
  </div>

  <div class="kort"><h2>Mest besökta sidor</h2>
    <?php if (!$sidLista): ?><p class="tom">Inga besök ännu i perioden.</p><?php else: ?>
    <div style="overflow-x:auto"><table><thead><tr><th>Sida</th><th class="n">Besök</th><th class="n">Visningar</th></tr></thead><tbody>
    <?php foreach ($sidLista as $s): ?><tr><td><?= e($s['p']) ?></td><td class="n"><?= tal($s['b']) ?></td><td class="n"><?= tal($s['v']) ?></td></tr><?php endforeach; ?>
    </tbody></table></div>
    <?php endif; ?>
  </div>
  <?php if ($trasiga): ?>
  <div class="kort"><h2>Adresser som inte finns</h2>
    <div style="overflow-x:auto"><table><thead><tr><th>Adress</th><th class="n">Besök</th><th class="n">Visningar</th></tr></thead><tbody>
    <?php foreach ($trasiga as $s): ?><tr><td><?= e($s['url']) ?></td><td class="n"><?= tal($s['b']) ?></td><td class="n"><?= tal($s['v']) ?></td></tr><?php endforeach; ?>
    </tbody></table></div>
  </div>
  <?php endif; ?>

  <p class="not">Räknaren startade <?= $rader ? e($datum($forsta) . ' ' . date('Y', $forsta)) : 'idag' ?>. Inga kakor och inga IP-adresser sparas. Robotar och sökmotorer räknas inte. ”Direkt” betyder att besökaren skrev in adressen, använde ett bokmärke eller kom från en app som inte talar om varifrån.</p>
</div>
<script>
{
const d=<?= json_encode($serie) ?>,man=['jan','feb','mar','apr','maj','jun','jul','aug','sep','okt','nov','dec'];
const s=document.getElementById('g'),tips=document.getElementById('tips');
const dt=x=>{const p=x.split('-');return +p[2]+' '+man[+p[1]-1]};
const draw=()=>{const W=s.clientWidth,H=s.clientHeight;if(!W)return;const L=30,R=6,T=10,B=28,w=W-L-R,h=H-T-B,n=d.length,bw=w/n;
 const top=Math.max(4,...d.map(x=>x[1])),ymax=Math.ceil(top/4)*4,y=v=>T+h-v/ymax*h;let o='';
 for(let v=0;v<=ymax;v+=ymax/4)o+=`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="#1b1915" stroke-opacity=".08"/><text x="${L-8}" y="${y(v)+4}" text-anchor="end" font-size="12" fill="#6c665c">${v}</text>`;
 const steg=Math.max(1,Math.ceil(n/(W<560?5:10)));
 d.forEach((x,i)=>{const bb=Math.min(bw*.68,56),xx=L+i*bw+(bw-bb)/2;
  o+=`<g data-i="${i}"><rect x="${L+i*bw}" y="${T}" width="${bw}" height="${h}" fill="transparent"/><rect x="${xx}" y="${y(x[1])}" width="${bb}" height="${y(0)-y(x[1])}" rx="${Math.min(6,bb/3)}" fill="#f0b56e"/></g>`;
  if((n-1-i)%steg===0)o+=`<text x="${xx+bb/2}" y="${H-8}" text-anchor="middle" font-size="12" fill="#6c665c">${dt(x[0])}</text>`});
 s.innerHTML=o;
 s.onpointermove=ev=>{const g=ev.target.closest('g');if(!g){tips.style.opacity=0;return}const i=+g.dataset.i,x=d[i];
  tips.innerHTML=`<b>${dt(x[0])}</b><br>${x[1]} besök · ${x[2]} sidvisningar`;tips.style.left=Math.min(Math.max(L+i*bw+bw/2,80),W-80)+'px';tips.style.top=y(x[1])+'px';tips.style.opacity=1};
 s.onpointerleave=()=>tips.style.opacity=0};
const ro=new ResizeObserver(draw);ro.observe(s);draw();
}
</script>
</body>
</html>
