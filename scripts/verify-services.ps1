# =============================================================================
# ShopCloud: Service Health Verification Script (PowerShell)
# Usage: .\scripts\verify-services.ps1
# =============================================================================
$ErrorActionPreference = "Continue"

$services = @(
    @{ Name = "auth-service";    Url = "https://localhost:5001/health/live" },
    @{ Name = "product-service"; Url = "https://localhost:5002/health/live" },
    @{ Name = "order-service";   Url = "https://localhost:5003/health/live" },
    @{ Name = "payment-service"; Url = "http://localhost:5004/health/live"  },
    @{ Name = "frontend";        Url = "http://localhost:80/health/live"    }
)

$maxRetries = 5
$retryDelay = 3
$failed = 0

Write-Host ""
Write-Host "====================================================" -ForegroundColor Cyan
Write-Host " ShopCloud Service Health Verification"
Write-Host " Timestamp: $((Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ'))"
Write-Host "====================================================" -ForegroundColor Cyan
Write-Host ""

foreach ($svc in $services) {
    $status = "FAIL"
    $httpCode = "N/A"

    for ($attempt = 1; $attempt -le $maxRetries; $attempt++) {
        try {
            # Skip SSL validation for self-signed certs
            $response = Invoke-WebRequest -Uri $svc.Url -SkipCertificateCheck -TimeoutSec 5 -ErrorAction Stop
            $httpCode = $response.StatusCode
            if ($httpCode -eq 200) {
                $status = "OK"
                break
            }
        } catch {
            $httpCode = "ERR"
        }
        if ($attempt -lt $maxRetries) {
            Start-Sleep -Seconds $retryDelay
        }
    }

    if ($status -eq "OK") {
        Write-Host ("  ✓ {0,-20} {1}" -f $svc.Name, $svc.Url) -ForegroundColor Green
    } else {
        Write-Host ("  ✗ {0,-20} {1} (HTTP: {2})" -f $svc.Name, $svc.Url, $httpCode) -ForegroundColor Red
        $failed++
    }
}

Write-Host ""
Write-Host "====================================================" -ForegroundColor Cyan
if ($failed -eq 0) {
    Write-Host " Result: ALL $($services.Count) services are healthy!" -ForegroundColor Green
    exit 0
} else {
    Write-Host " Result: $failed/$($services.Count) services FAILED health checks" -ForegroundColor Red
    exit 1
}
