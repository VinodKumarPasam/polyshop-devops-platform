# =============================================================================
# ShopCloud: Unified Test Runner for All Microservices (PowerShell)
# Usage: .\scripts\run-all-tests.ps1
# =============================================================================
$ErrorActionPreference = "Continue"
$ProjectRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)

$failed = 0
$total = 0

function Run-ServiceTest {
    param([string]$Name, [string]$Dir, [string]$Cmd)
    $script:total++

    Write-Host ""
    Write-Host ("--- Testing: {0} ---" -f $Name) -ForegroundColor Yellow

    Push-Location $Dir
    try {
        Invoke-Expression $Cmd
        if ($LASTEXITCODE -eq 0) {
            Write-Host ("  {0}: ALL TESTS PASSED" -f $Name) -ForegroundColor Green
        } else {
            Write-Host ("  {0}: TESTS FAILED (exit code: {1})" -f $Name, $LASTEXITCODE) -ForegroundColor Red
            $script:failed = $script:failed + 1
        }
    } catch {
        Write-Host ("  {0}: ERROR - {1}" -f $Name, $_) -ForegroundColor Red
        $script:failed = $script:failed + 1
    } finally {
        Pop-Location
    }
}

Write-Host "====================================================" -ForegroundColor Cyan
Write-Host " ShopCloud: Running All Unit Tests"
Write-Host " Timestamp: $((Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ'))"
Write-Host "====================================================" -ForegroundColor Cyan

Run-ServiceTest -Name "auth-service"    -Dir "$ProjectRoot\services\auth-service"    -Cmd "npm test"
Run-ServiceTest -Name "product-service" -Dir "$ProjectRoot\services\product-service" -Cmd "python -m pytest tests/ -v --tb=short"
Run-ServiceTest -Name "order-service"   -Dir "$ProjectRoot\services\order-service"   -Cmd "go test -v ./..."
Run-ServiceTest -Name "payment-service" -Dir "$ProjectRoot\services\payment-service" -Cmd "mvn test -B -q"
Run-ServiceTest -Name "frontend"        -Dir "$ProjectRoot\services\frontend"        -Cmd "npm test"

Write-Host ""
Write-Host "====================================================" -ForegroundColor Cyan
if ($failed -eq 0) {
    Write-Host " Result: ALL $total services passed their tests!" -ForegroundColor Green
    exit 0
} else {
    Write-Host " Result: ${failed}/${total} services FAILED tests" -ForegroundColor Red
    exit 1
}
