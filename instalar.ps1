# Painel de rotina - instalador para Windows
# Instala o Node.js e o Git se faltarem, baixa (ou atualiza) o painel,
# cria um atalho na Area de Trabalho e abre o painel.
# Rodar de novo atualiza o painel para a versao mais nova do GitHub.
# Os dados e o login ficam no Supabase (configure em public/js/config.js).

$ErrorActionPreference = 'Stop'
$Repo = 'https://github.com/GuiBarela/Rotina-Pessoal.git'
$Dest = Join-Path $env:USERPROFILE 'Rotina-Pessoal'
$NodeMin = [version]'18.0'

function Update-SessionPath {
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}
function Get-NodeVersion {
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) { return $null }
  $v = (& node -v) 2>$null
  if ($v -match '^v(\d+)\.(\d+)') { return [version]"$($Matches[1]).$($Matches[2])" }
  return $null
}
function Install-WithWinget([string]$Id, [string]$Name) {
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    throw "O winget nao foi encontrado. Instale o '$Name' manualmente (ou atualize o 'Instalador de Aplicativo' na Microsoft Store) e rode este script de novo."
  }
  Write-Host "Instalando $Name (pode pedir permissao de administrador)..." -ForegroundColor Yellow
  & winget install --id $Id -e --silent --accept-source-agreements --accept-package-agreements
  if ($LASTEXITCODE -ne 0) { & winget upgrade --id $Id -e --silent --accept-source-agreements --accept-package-agreements }
  Update-SessionPath
}

Write-Host ''
Write-Host '== Painel de rotina: instalacao ==' -ForegroundColor Cyan

# 1. Node.js 22.5 ou mais novo
$nv = Get-NodeVersion
if (-not $nv -or $nv -lt $NodeMin) {
  Install-WithWinget 'OpenJS.NodeJS.LTS' 'Node.js LTS'
  $nv = Get-NodeVersion
  if (-not $nv -or $nv -lt $NodeMin) {
    throw "Nao consegui deixar o Node.js na versao $NodeMin ou mais nova. Instale pelo site https://nodejs.org, feche e abra o PowerShell e rode de novo."
  }
}
Write-Host "[ok] Node.js $nv" -ForegroundColor Green

# 2. Git
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Install-WithWinget 'Git.Git' 'Git'
  if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw 'O Git foi instalado, mas ainda nao aparece. Feche e abra o PowerShell e rode de novo.' }
}
Write-Host '[ok] Git' -ForegroundColor Green

# 3. Baixar ou atualizar o painel (o repositorio e privado: o Git pode abrir o login do GitHub)
if (Test-Path (Join-Path $Dest '.git')) {
  Write-Host "Atualizando o painel em $Dest..."
  & git -C $Dest pull --ff-only
  if ($LASTEXITCODE -ne 0) { throw 'Nao consegui atualizar o painel (git pull falhou). Veja a mensagem acima.' }
} else {
  if (Test-Path $Dest) { throw "A pasta $Dest ja existe e nao e um repositorio do painel. Renomeie ou apague essa pasta e rode de novo." }
  Write-Host "Baixando o painel para $Dest..."
  & git clone $Repo $Dest
  if ($LASTEXITCODE -ne 0) { throw 'Nao consegui baixar o painel (git clone falhou). Confira se voce entrou na conta do GitHub que tem acesso ao repositorio.' }
}
Write-Host '[ok] Painel baixado' -ForegroundColor Green

# 4. Atalho na Area de Trabalho
try {
  $desktop = [Environment]::GetFolderPath('Desktop')
  $shell = New-Object -ComObject WScript.Shell
  $lnk = $shell.CreateShortcut((Join-Path $desktop 'Painel de rotina.lnk'))
  $lnk.TargetPath = Join-Path $Dest 'iniciar.bat'
  $lnk.WorkingDirectory = $Dest
  $lnk.Description = 'Abrir o Painel de rotina'
  $lnk.Save()
  Write-Host '[ok] Atalho "Painel de rotina" criado na Area de Trabalho' -ForegroundColor Green
} catch {
  Write-Host 'Nao foi possivel criar o atalho (nao e grave). Use o iniciar.bat dentro da pasta.' -ForegroundColor Yellow
}

# 5. Abrir
Write-Host ''
Write-Host 'Abrindo o painel em http://localhost:3210 ...' -ForegroundColor Cyan
Start-Process -FilePath (Join-Path $Dest 'iniciar.bat') -WorkingDirectory $Dest
