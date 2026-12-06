package client

import (
	"encoding/json"
	"testing"

	"github.com/shopcloud/order-service/internal/config"
)

func TestNewInterServiceClient(t *testing.T) {
	cfg := &config.Config{
		AuthServiceURL:    "https://auth-service:5001",
		ProductServiceURL: "https://product-service:5002",
		PaymentServiceURL: "https://payment-service:5004",
		CACertPath:        "", // empty means system pool
	}

	client, err := NewInterServiceClient(cfg)
	if err != nil {
		t.Fatalf("Failed to initialize InterServiceClient: %v", err)
	}

	if client == nil {
		t.Fatal("Expected non-nil InterServiceClient")
	}

	if client.httpClient == nil {
		t.Fatal("Expected initialized internal httpClient")
	}
}

func TestPaymentPayloadSerialization(t *testing.T) {
	payload := PaymentRequestPayload{
		OrderID:        1001,
		UserID:         42,
		Amount:         299.99,
		Currency:       "USD",
		PaymentMethod:  "CREDIT_CARD",
		IdempotencyKey: "idemp-test-123",
	}

	bytes, err := json.Marshal(payload)
	if err != nil {
		t.Fatalf("Failed to marshal PaymentRequestPayload: %v", err)
	}

	var decoded map[string]interface{}
	if err := json.Unmarshal(bytes, &decoded); err != nil {
		t.Fatalf("Failed to unmarshal JSON: %v", err)
	}

	if decoded["orderId"].(float64) != 1001 {
		t.Errorf("Expected orderId 1001, got %v", decoded["orderId"])
	}
	if decoded["amount"].(float64) != 299.99 {
		t.Errorf("Expected amount 299.99, got %v", decoded["amount"])
	}
	if decoded["currency"] != "USD" {
		t.Errorf("Expected currency 'USD', got %v", decoded["currency"])
	}
}
