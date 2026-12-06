package config

import (
	"os"
	"testing"
)

func TestLoadConfig_Defaults(t *testing.T) {
	// Clear any environment overrides
	os.Unsetenv("PORT")
	os.Unsetenv("ENVIRONMENT")
	os.Unsetenv("DB_HOST")
	os.Unsetenv("TLS_ENABLED")
	os.Unsetenv("PAYMENT_SERVICE_URL")

	cfg := LoadConfig()

	if cfg.Port != "5003" {
		t.Errorf("Expected default Port to be '5003', got '%s'", cfg.Port)
	}
	if cfg.Environment != "development" {
		t.Errorf("Expected default Environment to be 'development', got '%s'", cfg.Environment)
	}
	if cfg.DBHost != "localhost" {
		t.Errorf("Expected default DBHost to be 'localhost', got '%s'", cfg.DBHost)
	}
	if cfg.TLSEnabled != false {
		t.Errorf("Expected default TLSEnabled to be false, got %v", cfg.TLSEnabled)
	}
	if cfg.PaymentServiceURL != "http://localhost:5004" {
		t.Errorf("Expected default PaymentServiceURL to be 'http://localhost:5004', got '%s'", cfg.PaymentServiceURL)
	}
}

func TestLoadConfig_EnvOverride(t *testing.T) {
	os.Setenv("PORT", "9090")
	os.Setenv("ENVIRONMENT", "production")
	os.Setenv("TLS_ENABLED", "true")
	os.Setenv("PAYMENT_SERVICE_URL", "https://payment-service:5004")
	defer func() {
		os.Unsetenv("PORT")
		os.Unsetenv("ENVIRONMENT")
		os.Unsetenv("TLS_ENABLED")
		os.Unsetenv("PAYMENT_SERVICE_URL")
	}()

	cfg := LoadConfig()

	if cfg.Port != "9090" {
		t.Errorf("Expected Port '9090', got '%s'", cfg.Port)
	}
	if cfg.Environment != "production" {
		t.Errorf("Expected Environment 'production', got '%s'", cfg.Environment)
	}
	if !cfg.TLSEnabled {
		t.Errorf("Expected TLSEnabled to be true, got %v", cfg.TLSEnabled)
	}
	if cfg.PaymentServiceURL != "https://payment-service:5004" {
		t.Errorf("Expected overridden PaymentServiceURL 'https://payment-service:5004', got '%s'", cfg.PaymentServiceURL)
	}
}
