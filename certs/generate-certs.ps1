# PowerShell Script to Generate Root CA and Microservice Certificates
$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $scriptDir

# Find OpenSSL
$openssl = $null
if (Get-Command "openssl" -ErrorAction SilentlyContinue) {
    $openssl = "openssl"
} elseif (Test-Path "C:\Program Files\Git\usr\bin\openssl.exe") {
    $openssl = "C:\Program Files\Git\usr\bin\openssl.exe"
} else {
    Write-Error "OpenSSL was not found. Please install OpenSSL or Git for Windows."
}

Write-Host "=== Using OpenSSL at: $openssl ===" -ForegroundColor Cyan

Write-Host "=== [1/5] Generating Root CA ===" -ForegroundColor Yellow
& $openssl genrsa -out ca.key 4096
& $openssl req -x509 -new -nodes -key ca.key -sha256 -days 3650 `
  -out ca.crt `
  -subj "/C=US/ST=California/L=San Francisco/O=ShopCloud/OU=DevOps/CN=ShopCloud-Root-CA" `
  -config openssl.cnf -extensions v3_ca

Write-Host "=== [2/5] Generating Auth Service Certificate ===" -ForegroundColor Yellow
& $openssl genrsa -out auth-service.key 2048
& $openssl req -new -key auth-service.key -out auth-service.csr `
  -subj "/C=US/ST=California/L=San Francisco/O=ShopCloud/OU=DevOps/CN=auth-service"
& $openssl x509 -req -in auth-service.csr -CA ca.crt -CAkey ca.key -CAcreateserial `
  -out auth-service.crt -days 825 -sha256 `
  -extfile openssl.cnf -extensions auth_service_san

Write-Host "=== [3/5] Generating Product Service Certificate ===" -ForegroundColor Yellow
& $openssl genrsa -out product-service.key 2048
& $openssl req -new -key product-service.key -out product-service.csr `
  -subj "/C=US/ST=California/L=San Francisco/O=ShopCloud/OU=DevOps/CN=product-service"
& $openssl x509 -req -in product-service.csr -CA ca.crt -CAkey ca.key -CAcreateserial `
  -out product-service.crt -days 825 -sha256 `
  -extfile openssl.cnf -extensions product_service_san

Write-Host "=== [4/6] Generating Order Service Certificate ===" -ForegroundColor Yellow
& $openssl genrsa -out order-service.key 2048
& $openssl req -new -key order-service.key -out order-service.csr `
  -subj "/C=US/ST=California/L=San Francisco/O=ShopCloud/OU=DevOps/CN=order-service"
& $openssl x509 -req -in order-service.csr -CA ca.crt -CAkey ca.key -CAcreateserial `
  -out order-service.crt -days 825 -sha256 `
  -extfile openssl.cnf -extensions order_service_san

Write-Host "=== [5/6] Generating Payment Service Certificate ===" -ForegroundColor Yellow
& $openssl genrsa -out payment-service.key 2048
& $openssl req -new -key payment-service.key -out payment-service.csr `
  -subj "/C=US/ST=California/L=San Francisco/O=ShopCloud/OU=DevOps/CN=payment-service"
& $openssl x509 -req -in payment-service.csr -CA ca.crt -CAkey ca.key -CAcreateserial `
  -out payment-service.crt -days 825 -sha256 `
  -extfile openssl.cnf -extensions payment_service_san

Write-Host "=== [6/6] Generating API Gateway / Ingress Certificate ===" -ForegroundColor Yellow
& $openssl genrsa -out gateway.key 2048
& $openssl req -new -key gateway.key -out gateway.csr `
  -subj "/C=US/ST=California/L=San Francisco/O=ShopCloud/OU=DevOps/CN=api.shopcloud.local"
& $openssl x509 -req -in gateway.csr -CA ca.crt -CAkey ca.key -CAcreateserial `
  -out gateway.crt -days 825 -sha256 `
  -extfile openssl.cnf -extensions gateway_san

# Remove temporary files
Remove-Item -Path "*.csr", "*.srl" -Force -ErrorAction SilentlyContinue

Write-Host "=== Certificate Generation Complete! ===" -ForegroundColor Green
Get-ChildItem -Path "*.crt", "*.key" | Select-Object Name, Length, LastWriteTime

