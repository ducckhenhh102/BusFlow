$ErrorActionPreference = 'Stop'

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$BaseFile = Join-Path $RepoRoot 'BusFlow-Infra\docker-compose.yml'
$ProdFile = Join-Path $RepoRoot 'BusFlow-Infra\docker-compose.prod.yml'

# Supply non-secret dummy values only for syntax/interpolation validation
$env:DATABASE_URL = 'postgresql://u:p@postgres:5432/busflow'
$env:REDIS_URL = 'redis://redis:6379'
$env:RABBITMQ_URL = 'amqp://u:p@rabbitmq:5672'
$env:MINIO_ACCESS_KEY = 'placeholder-access'
$env:MINIO_SECRET_KEY = 'placeholder-secret'
$env:JWT_SECRET = 'placeholder-jwt-secret-minimum-32-chars'
$env:JWT_REFRESH_SECRET = 'placeholder-refresh-secret-min-32-chars'
$env:QR_HMAC_SECRET = 'placeholder-qr-hmac-secret-min-32-chars'
$env:PAYMENT_WEBHOOK_SECRET = 'placeholder-webhook-secret-min-32-chars'

$JsonRaw = docker compose -f $BaseFile -f $ProdFile config --format json
if ($LASTEXITCODE -ne 0) { throw "docker compose prod config failed" }

$Cfg = $JsonRaw | ConvertFrom-Json
$PublishedByService = @{}

foreach ($prop in $Cfg.services.PSObject.Properties) {
  $svcName = $prop.Name
  $svc = $prop.Value

  if ($svc.network_mode -eq 'host') {
    throw "FORBIDDEN: service '$svcName' uses network_mode=host"
  }

  $ports = @()
  if ($svc.ports) {
    foreach ($p in $svc.ports) {
      $ports += [int]$p.published
    }
  }
  if ($ports.Count -gt 0) {
    $PublishedByService[$svcName] = ($ports | Sort-Object)
  }
}

$ServicesWithPorts = @($PublishedByService.Keys | Sort-Object)
if ($ServicesWithPorts.Count -ne 1 -or $ServicesWithPorts[0] -ne 'gateway') {
  throw "Expected ONLY gateway to publish ports in production, found: $($PublishedByService | ConvertTo-Json -Compress)"
}

$GatewayPorts = @($PublishedByService['gateway'])
if ($GatewayPorts.Count -ne 2 -or $GatewayPorts[0] -ne 80 -or $GatewayPorts[1] -ne 443) {
  throw "Expected gateway published ports [80, 443], found: $($GatewayPorts -join ',')"
}

if ($Cfg.services.api.env_file -and $Cfg.services.api.env_file.Count -gt 0) {
  throw "FORBIDDEN: production api still inherits env_file"
}
if ($Cfg.services.api.volumes -and $Cfg.services.api.volumes.Count -gt 0) {
  throw "FORBIDDEN: production api still inherits dev volumes"
}
$ApiCmd = ($Cfg.services.api.command -join ' ')
if ($ApiCmd -match 'prisma\s+migrate\s+deploy') {
  throw "FORBIDDEN: production api command must not run prisma migrate deploy directly (must use gated migration step)"
}

Write-Output "PROD_COMPOSE_PORTS_VERIFIED=gateway:[80,443]"
Write-Output "PROD_COMPOSE_INTERNAL_PORTS=0"
Write-Output "PROD_COMPOSE_DECOUPLED_MIGRATION=PASS"
Write-Output "PROD_COMPOSE_CHECK=PASS"
