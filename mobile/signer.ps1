# Signe l'APK, puis vérifie la clé utilisée.
#   powershell -ExecutionPolicy Bypass -File mobile\signer.ps1               (clé habituelle)
#   powershell -ExecutionPolicy Bypass -File mobile\signer.ps1 -NouvelleCle  (crée la clé si elle n'existe pas)
# Les mots de passe sont demandés par keytool et apksigner, et ne sont écrits nulle part.
# Avant : copier <SDK>\build-tools\<version>\lib\apksigner.jar dans mobile\release\outils.
param([string]$Cle, [switch]$NouvelleCle)
$ErrorActionPreference = 'Stop'

# Empreinte (publique) du certificat utilisé depuis la version 1.2.0 (la clé de la 1.0 est perdue).
$Empreinte = '5aed422cc7be445f50a4ae095836993ca79f7984ad1f1a10fc2674376e207e4e'
$Source = Join-Path $PSScriptRoot 'release\DocuSur-Android-a-signer.apk'
$Cible = Join-Path $PSScriptRoot 'release\DocuSur-Android.apk'
$Signeur = Join-Path $PSScriptRoot 'release\outils\apksigner.jar'
if (-not $Cle) { $Cle = Join-Path $HOME '.kayzen\docusur-android\docusur.jks' }

function Stop-Script([string]$Message) { Write-Host $Message -ForegroundColor Red; exit 1 }

foreach ($Fichier in $Source, $Signeur) { if (-not (Test-Path $Fichier)) { Stop-Script "Fichier introuvable : $Fichier" } }
$Keytool = Get-ChildItem "$env:ProgramFiles\Java\jdk-*\bin\keytool.exe" -ErrorAction SilentlyContinue | Sort-Object FullName | Select-Object -Last 1
if (-not $Keytool) { Stop-Script 'Java (JDK) est introuvable dans Program Files.' }
$Java = Join-Path $Keytool.DirectoryName 'java.exe'

if (-not (Test-Path $Cle)) {
    if (-not $NouvelleCle) { Stop-Script "Clé introuvable : $Cle" }
    New-Item -ItemType Directory -Force (Split-Path $Cle) | Out-Null
    Write-Host 'Création de la clé. Choisissez un mot de passe (6 caractères au moins) et tapez-le deux fois.'
    Write-Host 'Rien ne s''affiche pendant la saisie, c''est normal. Notez-le : il ne peut pas être retrouvé.'
    & $Keytool.FullName -genkeypair -keystore $Cle -storetype PKCS12 -alias docusur -keyalg RSA -keysize 4096 -validity 10950 -dname 'CN=DocuSur, O=KAYZEN EI, L=Lyon, C=FR'
    if ($LASTEXITCODE -ne 0) { Stop-Script 'La clé n''a pas été créée. Relancez la commande.' }
}

if (Test-Path $Cible) { Remove-Item $Cible }
# Un mot de passe refusé est redemandé, sans relancer la commande.
$Essais = 5
for ($Essai = 1; $Essai -le $Essais; $Essai++) {
    Write-Host ''
    Write-Host "Essai $Essai sur $Essais : tapez le mot de passe de la clé, puis Entrée (rien ne s'affiche, c'est normal)." -ForegroundColor Cyan
    & $Java -jar $Signeur sign --v4-signing-enabled false --ks $Cle --out $Cible $Source
    if ($LASTEXITCODE -eq 0) { break }
    Write-Host 'La signature a échoué : le mot de passe est sans doute incorrect.' -ForegroundColor Yellow
}
if ($LASTEXITCODE -ne 0) { Stop-Script 'Arrêt après 5 essais. Relancez la commande pour réessayer.' }

$Certificat = & $Java -jar $Signeur verify --print-certs $Cible | Out-String
if ($LASTEXITCODE -ne 0) { Remove-Item $Cible; Stop-Script 'L''APK signé n''est pas valide : il a été supprimé.' }
if (-not $NouvelleCle -and $Certificat -notmatch $Empreinte) {
    Remove-Item $Cible
    Stop-Script 'Ce n''est pas la clé de DocuSûr : le fichier signé a été supprimé.'
}
Write-Host "APK signé : $Cible" -ForegroundColor Green
Write-Host "Clé : $Cle (gardez-en une copie ailleurs, avec son mot de passe)."
