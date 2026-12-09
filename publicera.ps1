<#
  Laddar upp hemsidan till Loopias webbhotell (legohusstockholm.se) med krypterad
  FTP - explicit FTP över TLS, som Loopia rekommenderar.

  Kör i PowerShell, i mappen idealhus:
      powershell -ExecutionPolicy Bypass -File .\publicera.ps1

  Du skriver själv in FTP-användaren och lösenordet från Loopias kundzon.
  De sparas ingenstans. Bara filerna i publicera-filer.txt laddas upp
  (listan skrivs av _extra.py). Se vad som skulle laddas upp, utan att
  ladda upp något:
      powershell -ExecutionPolicy Bypass -File .\publicera.ps1 -Prova
#>
param([switch]$Prova, [string[]]$Bara)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

# Loggen visar hur det gick, utan användarnamn och lösenord.
$Logg = Join-Path $env:TEMP 'idealhus-publicera.log'
Set-Content -LiteralPath $Logg -Value ("Start " + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss')) -Encoding UTF8
function Logga([string]$rad) {
    Write-Host $rad
    Add-Content -LiteralPath $Logg -Value $rad -Encoding UTF8
}
trap {
    Logga ("FEL: " + $_.Exception.Message)
    Write-Host ""
    Read-Host 'Något gick fel (se ovan). Tryck Enter för att stänga'
    exit 1
}

$Server = 'ftpcluster.loopia.se'
# FTP-kontot heter fortfarande idealhus.se, men sajten ligger i den nya
# domänens mapp.
$Doman = 'legohusstockholm.se'

$filer = @(Get-Content -LiteralPath 'publicera-filer.txt' -Encoding UTF8 |
    Where-Object { $_ -and -not $_.StartsWith('#') })
# -Bara fil1,fil2: ladda bara upp de filerna (de måste finnas i listan).
# (med powershell -File kommer listan som en enda text: dela den vid kommatecken)
if ($Bara) { $Bara = @($Bara | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ }) }
if ($Bara) { $filer = @($filer | Where-Object { $Bara -contains $_ }) }
# Det användaren valde (IndexNow meddelar bara de sidorna, inte sidor som läggs till automatiskt nedan).
$valda = @($filer)
# CSS per sida (2026-12-08, _delacss.mjs): sidorna laddas upp med en egen, rensad stilmall (sida-<namn>.css)
# i stället för de fem gemensamma. Rensningen beror på stilmallarna OCH på skripten (klasser som skripten
# lägger till behålls), så ändras någon av dem byggs och laddas ALLA sidor upp på nytt; annars kunde en
# sida bli kvar med en gammal stilmall.
$gemensamma = @('styles.css', 'design.css', 'nya-hus.css', 'ios.css', 'glas.css')
$allaSidor = @(Get-Content -LiteralPath 'publicera-filer.txt' -Encoding UTF8 | Where-Object { $_ -match '^[^/#]+\.html$' })
if (@($filer | Where-Object { $gemensamma -contains $_ -or $_ -match '^[^/]+\.(js|php)$' }).Count) {
    foreach ($s in $allaSidor) { if ($filer -notcontains $s) { $filer += $s } }
}
$saknas = @($filer | Where-Object { -not (Test-Path -LiteralPath $_) })
if ($saknas.Count) { throw ("Filer saknas: " + ($saknas -join ', ') + " - kör byggskripten först.") }
# CSS laddas upp minifierad (2026-12-08, PageSpeed): _minifiera.mjs skriver kopior i _min/ utan
# kommentarer och onödiga mellanrum. Originalen här ändras inte. Utan Node laddas originalen upp.
# CSS och skript får också en förkomprimerad kopia (_min/<fil>.br, brotli på högsta nivån) som laddas upp
# bredvid filen; .htaccess skickar den till webbläsare som klarar brotli. Utan Node: inga .br-filer, och
# gamla .br-filer på servern för de filerna skulle då vara inaktuella, så då stoppas uppladdningen.
$kodFiler = @($filer | Where-Object { $_ -like '*.css' -or $_ -like '*.js' })
if ($kodFiler.Count) {
    if (-not (Get-Command node -ErrorAction SilentlyContinue) -or -not (Test-Path -LiteralPath '_minifiera.mjs')) {
        throw "Node behövs för att minifiera och förkomprimera CSS och skript (_minifiera.mjs)."
    }
    & node _minifiera.mjs @kodFiler | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "_minifiera.mjs misslyckades." }
    foreach ($k in $kodFiler) {
        if (-not (Test-Path -LiteralPath (Join-Path '_min' "$k.br"))) { throw "Förkomprimerad kopia saknas: _min/$k.br" }
        $filer += "$k.br"
    }
}
$htmlFiler = @($filer | Where-Object { $_ -match '^[^/]+\.html$' })
if ($htmlFiler.Count) {
    if (-not (Get-Command node -ErrorAction SilentlyContinue) -or -not (Test-Path -LiteralPath '_delacss.mjs')) {
        throw "Node behövs för CSS per sida (_delacss.mjs)."
    }
    & node _delacss.mjs @htmlFiler | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "_delacss.mjs misslyckades." }
    foreach ($h in $htmlFiler) {
        if (Test-Path -LiteralPath (Join-Path '_min' $h)) {
            $css = 'sida-' + ($h -replace '\.html$', '') + '.css'
            $filer += $css; $filer += "$css.br"
        }
    }
}
# Filen som faktiskt laddas upp: den minifierade kopian om den finns och är nyare än originalet
# (skripten minifieras bara om esbuild finns i _bygg/, annars tas en gammal kopia bort och originalet går upp).
function Kalla([string]$fil) {
    $min = Join-Path '_min' $fil
    if ($fil -like '*.br' -or $fil -like 'sida-*.css') { return $min }
    # sidor med CSS per sida: kopian med den egna stilmallen (byggd nyss av _delacss.mjs)
    if ($fil -match '^[^/]+\.html$' -and (Test-Path -LiteralPath $min) -and
        (Get-Item -LiteralPath $min).LastWriteTime -ge (Get-Item -LiteralPath $fil).LastWriteTime) { return $min }
    if (($fil -like '*.css' -or $fil -like '*.js') -and (Test-Path -LiteralPath $min) -and
        (Get-Item -LiteralPath $min).LastWriteTime -ge (Get-Item -LiteralPath $fil).LastWriteTime) { return $min }
    return $fil
}
$storlek = ($filer | ForEach-Object { (Get-Item -LiteralPath (Kalla $_) -Force).Length } | Measure-Object -Sum).Sum
Write-Host ("{0} filer, {1:N1} MB" -f $filer.Count, ($storlek / 1MB))

if ($Prova) {
    $filer | ForEach-Object { Write-Host "  $_" }
    return
}

Write-Host ""
Write-Host "Ladda upp Legohus Stockholm till Loopia" -ForegroundColor Cyan
Write-Host ""

# Uppladdningen görs av curl, som finns i Windows. curl frågar själv
# efter lösenordet en gång och skickar det exakt som det skrivs - .NET:s
# egen FTP-klient fick inte in lösenordet hos Loopia.
$curl = Join-Path $env:SystemRoot 'System32\curl.exe'
if (-not (Test-Path -LiteralPath $curl)) { throw "Hittar inte curl.exe i Windows." }

# Lösenordet skrivs i Windows vanliga inloggningsruta - där går det att
# skriva och klistra in som i vilken ruta som helst. Det lämnas direkt
# till curl via standard in, så det syns inte på skärmen eller i loggen.
$kred = Get-Credential -UserName 'idealhus.se' -Message 'Lösenordet för FTP-kontot hos Loopia. Du kan klistra in med Ctrl+V.'
if (-not $kred) { throw "Avbrutet - inget lösenord angavs." }
$anvandare = $kred.UserName.TrimStart('\')
$losen = $kred.GetNetworkCredential().Password
function Citera([string]$t) { return $t.Replace([string][char]92, [string][char]92 + [char]92).Replace('"', [string][char]92 + '"') }
$config = 'user = "' + (Citera $anvandare) + ':' + (Citera $losen) + '"'
$losen = $null

# FTP-kontot har "Hela hemkatalogen", så domänens mapp ligger under roten.
$rot = "$Doman/public_html"
# TLS 1.2: med TLS 1.3 begärde Loopias server omförhandling mitt i
# överföringen, och flera filer blev tomma på servern. Anslutningar
# misslyckas ibland helt, så kort väntan och nya försök (inte
# --retry-all-errors: fel lösenord ska inte provas om och om igen).
$grund = @('--ssl-reqd', '--ssl-no-revoke', '--tls-max', '1.2', '--ftp-create-dirs', '--ftp-pasv',
           '--fail', '--show-error', '--silent', '--connect-timeout', '10', '--retry', '3')

# I omgångar om 60 filer: alla filer i ett enda curl-kommando gav en
# kommandorad längre än Windows tillåter ("Filnamnet eller
# filnamnstillägget är för långt") när sajten passerade ~250 filer.
function LaddaUpp([string[]]$lista, [string]$cfg) {
    $sista = 0
    for ($i = 0; $i -lt $lista.Count; $i += 60) {
        $del = $lista[$i..([Math]::Min($i + 59, $lista.Count - 1))]
        $arg = $grund + @('--config', $cfg)
        foreach ($fil in $del) { $arg += @('--upload-file', (Kalla $fil), "ftp://$Server/$rot/$fil") }
        Write-Host ("  filer {0}-{1} av {2}" -f ($i + 1), ($i + $del.Count), $lista.Count)
        & $curl @arg
        $kod = $LASTEXITCODE
        if ($kod -eq 67) { return 67 }
        if ($kod -ne 0) { $sista = $kod }
    }
    return $sista
}

# Filen på webben ska vara lika stor som filen här. .htaccess visas
# aldrig på webben och kan inte kontrolleras så.
function Felaktiga([string[]]$lista) {
    $fel = @()
    foreach ($fil in $lista) {
        if ($fil -like '*.htaccess') { continue }
        # .php körs på servern (källkoden visas aldrig), så storleken går inte att jämföra
        if ($fil -like '*.php') { continue }
        $lokal = (Get-Item -LiteralPath (Kalla $fil) -Force).Length
        # Samma TLS-gräns som vid uppladdningen (annars blev även hämtningar
        # ibland avkortade och filen såg fel ut), och en tidsgräns så att
        # en hängande hämtning inte stoppar skriptet.
        # Ibland går det inte att ansluta alls (Windows väntar då 21 s), så
        # kort väntan och nya försök.
        $webb = & $curl --silent --ssl-no-revoke --tls-max 1.2 --max-time 120 --connect-timeout 8 `
            --retry 4 --retry-all-errors --retry-delay 1 --output NUL --write-out '%{size_download}' `
            "https://$Doman/$fil`?kontroll=$([guid]::NewGuid().ToString('N'))"
        if ([int64]$webb -ne $lokal) { $fel += $fil }
    }
    return ,$fel
}

Logga "Laddar upp $($filer.Count) filer som $anvandare ..."
# Uppgifterna till curl i en tillfällig fil (UTF-8 utan BOM - Windows
# PowerShell lade annars ett osynligt tecken först som curl inte förstod).
# Filen tas bort direkt efteråt, vad som än händer.
$tillfallig = Join-Path $env:TEMP ('idealhus-' + [guid]::NewGuid().ToString('N') + '.cfg')
try {
    [System.IO.File]::WriteAllText($tillfallig, $config + "`n", (New-Object System.Text.UTF8Encoding $false))
    $config = $null
    $kod = LaddaUpp $filer $tillfallig
    if ($kod -eq 67) { throw "Loopia godkände inte användarnamnet eller lösenordet (curl 67). Kontrollera lösenordet på FTP-kontot." }
    if ($kod -ne 0) { Logga "Uppladdningen avbröts (curl-kod $kod), kontrollerar vad som kom fram." }

    # Kontrollera och ladda upp igen det som inte blev rätt, upp till fem
    # varv. Ett avbrott här (t.ex. curl 18) fångas av nästa kontroll.
    for ($varv = 1; $varv -le 5; $varv++) {
        Logga "Kontrollerar filerna på https://$Doman ..."
        $fel = Felaktiga $filer
        if ($fel.Count -eq 0) { break }
        Logga ("{0} filer blev inte rätt, laddar upp dem igen: {1}" -f $fel.Count, ($fel -join ', '))
        $kod = LaddaUpp $fel $tillfallig
        if ($kod -ne 0) { Logga "Omladdningen avbröts (curl-kod $kod), försöker igen." }
    }
    $fel = Felaktiga $filer
    if ($fel.Count) { throw ("Dessa filer blev fortfarande inte rätt: " + ($fel -join ', ')) }
} finally {
    Remove-Item -LiteralPath $tillfallig -Force -ErrorAction SilentlyContinue
}

Logga "Klart. Alla $($filer.Count) filer är uppladdade och kontrollerade på https://$Doman."

# IndexNow: säger till Bing (som ChatGPT-sökningen använder), Yandex med
# flera att de uppladdade sidorna är nya eller ändrade, så de läses in
# snabbare. Nyckeln ligger i nyckelfilen på sajten. Går det inte är
# uppladdningen ändå klar.
$IndexNowNyckel = 'c41219981449ef0cdfc4634202fac7c8'
$sidor = @($valda | Where-Object { $_ -match '\.(html|xml|txt)$' -and $_ -notmatch '^(404|huskort|offert)\.html$' -and $_ -ne "$IndexNowNyckel.txt" } |
    ForEach-Object { if ($_ -eq 'index.html') { "https://$Doman/" } else { "https://$Doman/$_" } })
if ($sidor.Count) {
    try {
        $kropp = @{ host = $Doman; key = $IndexNowNyckel; keyLocation = "https://$Doman/$IndexNowNyckel.txt"; urlList = $sidor } | ConvertTo-Json
        Invoke-RestMethod -Uri 'https://api.indexnow.org/indexnow' -Method Post -ContentType 'application/json; charset=utf-8' `
            -Body ([System.Text.Encoding]::UTF8.GetBytes($kropp)) -TimeoutSec 30 | Out-Null
        Logga "IndexNow: Bing med flera har fått veta om $($sidor.Count) sidor."
    } catch {
        Logga ("IndexNow gick inte just nu (" + $_.Exception.Message + "). Sidorna hittas ändå via sitemap.")
    }
}
Write-Host ""
Read-Host 'Klart! Tryck Enter för att stänga fönstret'
