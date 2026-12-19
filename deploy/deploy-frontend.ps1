# Frontendni kompyuterda build qilib, serverga yuboradi.
# Ishlatish (loyiha ildizidan):  .\deploy\deploy-frontend.ps1
# Serverda Node.js / npm kerak emas.

param(
    [string]$Server = "root@185.191.141.43",
    [string]$RemoteDir = "/opt/projects/nonvoy/frontend",
    [string]$Service = "nonvoy"
)

$ErrorActionPreference = "Stop"
$frontend = Join-Path $PSScriptRoot "..\frontend"

Write-Host "1/3 Build..." -ForegroundColor Cyan
Push-Location $frontend
try {
    if (-not (Test-Path "node_modules")) { npm ci; if ($LASTEXITCODE) { throw "npm ci xato" } }
    npm run build
    if ($LASTEXITCODE) { throw "npm run build xato" }
    if (-not (Test-Path "dist\index.html")) { throw "dist\index.html topilmadi" }
} finally { Pop-Location }

Write-Host "2/3 Serverga yuborish..." -ForegroundColor Cyan
# Avval vaqtinchalik papkaga yuklanadi: yuklash yarmida uzilsa, ishlab turgan sayt buzilmaydi
ssh $Server "rm -rf $RemoteDir/dist.new && mkdir -p $RemoteDir"
if ($LASTEXITCODE) { throw "SSH ulanish xato" }
scp -r (Join-Path $frontend "dist") "${Server}:$RemoteDir/dist.new"
if ($LASTEXITCODE) { throw "scp xato" }

Write-Host "3/3 Almashtirish va qayta ishga tushirish..." -ForegroundColor Cyan
ssh $Server "cd $RemoteDir && rm -rf dist.old && ( [ -d dist ] && mv dist dist.old || true ) && mv dist.new dist && systemctl restart $Service && sleep 2 && systemctl is-active $Service"
if ($LASTEXITCODE) { throw "Servisni qayta ishga tushirishda xato. Tekshiring: journalctl -u $Service -n 50" }

Write-Host "Tayyor: https://non.pishiq.uz" -ForegroundColor Green
