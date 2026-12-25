# Signe l'APK avec la clé de DocuSûr, puis vérifie que c'est la bonne clé :
# sans elle, la mise à jour ne remplacerait pas l'application déjà installée.
# Le mot de passe est demandé par apksigner et n'est écrit nulle part.
#   powershell -ExecutionPolicy Bypass -File mobile\signer.ps1
param([string]$Cle)
$ErrorActionPreference = 'Stop'

# Empreinte (publique) du certificat des versions déjà publiées.
$Empreinte = '8a68f48fa9c31da5c548d659231d8395f42cc91784567a5a734b8f9a359db852'
$Source = Join-Path $PSScriptRoot 'release\DocuSur-Android-a-signer.apk'
$Cible = Join-Path $PSScriptRoot 'release\DocuSur-Android.apk'

if (-not (Test-Path $Source)) { throw "APK à signer introuvable : $Source" }
$Outil = Get-ChildItem "$env:LOCALAPPDATA\Android\Sdk\build-tools\*\apksigner.bat" | Sort-Object FullName | Select-Object -Last 1
if (-not $Outil) { throw 'apksigner est introuvable dans le SDK Android.' }

if (-not $Cle) {
    Add-Type -AssemblyName System.Windows.Forms
    $Choix = New-Object System.Windows.Forms.OpenFileDialog
    $Choix.Title = 'Choisissez le fichier de clé de DocuSûr'
    $Choix.Filter = 'Fichiers de clé (*.jks;*.keystore;*.p12)|*.jks;*.keystore;*.p12|Tous les fichiers|*.*'
    if ($Choix.ShowDialog() -ne 'OK') { Write-Host 'Annulé : rien n''a été signé.'; exit 1 }
    $Cle = $Choix.FileName
}

if (Test-Path $Cible) { Remove-Item $Cible }
Write-Host 'Tapez le mot de passe de la clé, puis Entrée (rien ne s''affiche, c''est normal).'
& $Outil.FullName sign --v4-signing-enabled false --ks $Cle --out $Cible $Source
if ($LASTEXITCODE -ne 0) { Write-Host 'Échec de la signature : mot de passe ou fichier de clé incorrect.' -ForegroundColor Red; exit 1 }

$Certificat = & $Outil.FullName verify --print-certs $Cible | Out-String
if ($LASTEXITCODE -ne 0 -or $Certificat -notmatch $Empreinte) {
    Remove-Item $Cible
    Write-Host 'Ce n''est pas la clé de DocuSûr : le fichier signé a été supprimé.' -ForegroundColor Red
    exit 1
}
Write-Host "C'est la bonne clé. APK signé : $Cible" -ForegroundColor Green
