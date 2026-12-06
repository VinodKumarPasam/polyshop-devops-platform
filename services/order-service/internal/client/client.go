package client

import (
	"bytes"
	"crypto/tls"
	"crypto/x509"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"time"

	"github.com/shopcloud/order-service/internal/config"
)

type InterServiceClient struct {
	httpClient *http.Client
	cfg        *config.Config
}

type UserInfo struct {
	UserID int64  `json:"userId"`
	Email  string `json:"email"`
	Role   string `json:"role"`
}

type VerifyResponse struct {
	Valid bool      `json:"valid"`
	User  *UserInfo `json:"user,omitempty"`
	Error string    `json:"error,omitempty"`
}

type ReserveItem struct {
	ProductID string `json:"product_id"`
	Quantity  int    `json:"quantity"`
}

type ReserveRequest struct {
	Items []ReserveItem `json:"items"`
}

type ReserveResponse struct {
	Status string `json:"status"`
	Detail string `json:"detail,omitempty"`
}

func NewInterServiceClient(cfg *config.Config) (*InterServiceClient, error) {
	tlsConfig := &tls.Config{
		MinVersion: tls.VersionTLS12,
	}

	// Load custom Root CA certificate for secure internal HTTPS communication
	if cfg.CACertPath != "" {
		caCert, err := os.ReadFile(cfg.CACertPath)
		if err != nil {
			return nil, fmt.Errorf("failed to read CA certificate from %s: %w", cfg.CACertPath, err)
		}
		caCertPool := x509.NewCertPool()
		if !caCertPool.AppendCertsFromPEM(caCert) {
			return nil, fmt.Errorf("failed to append CA certificate to pool")
		}
		tlsConfig.RootCAs = caCertPool
	}

	transport := &http.Transport{
		TLSClientConfig:     tlsConfig,
		MaxIdleConns:        100,
		MaxIdleConnsPerHost: 20,
		IdleConnTimeout:     90 * time.Second,
	}

	httpClient := &http.Client{
		Transport: transport,
		Timeout:   10 * time.Second,
	}

	return &InterServiceClient{
		httpClient: httpClient,
		cfg:        cfg,
	}, nil
}

// VerifyToken calls auth-service over internal HTTPS to validate the JWT
func (c *InterServiceClient) VerifyToken(token string) (*UserInfo, error) {
	url := fmt.Sprintf("%s/api/auth/verify", c.cfg.AuthServiceURL)
	req, err := http.NewRequest("POST", url, nil)
	if err != nil {
		return nil, err
	}

	req.Header.Set("Authorization", fmt.Sprintf("Bearer %s", token))
	req.Header.Set("Content-Type", "application/json")

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("network error calling auth-service: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("token validation rejected by auth-service (status: %d)", resp.StatusCode)
	}

	var res VerifyResponse
	if err := json.NewDecoder(resp.Body).Decode(&res); err != nil {
		return nil, fmt.Errorf("failed to decode auth-service response: %w", err)
	}

	if !res.Valid || res.User == nil {
		return nil, fmt.Errorf("token is invalid: %s", res.Error)
	}

	return res.User, nil
}

// ReserveInventory calls product-service over internal HTTPS to reserve stock
func (c *InterServiceClient) ReserveInventory(items []ReserveItem) error {
	url := fmt.Sprintf("%s/api/products/reserve", c.cfg.ProductServiceURL)
	payload, err := json.Marshal(ReserveRequest{Items: items})
	if err != nil {
		return err
	}

	resp, err := c.httpClient.Post(url, "application/json", bytes.NewBuffer(payload))
	if err != nil {
		return fmt.Errorf("network error calling product-service: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		var errRes map[string]interface{}
		_ = json.NewDecoder(resp.Body).Decode(&errRes)
		return fmt.Errorf("inventory reservation failed with status %d: %v", resp.StatusCode, errRes)
	}

	return nil
}

type PaymentRequestPayload struct {
	OrderID        int64   `json:"orderId"`
	UserID         int64   `json:"userId"`
	Amount         float64 `json:"amount"`
	Currency       string  `json:"currency"`
	PaymentMethod  string  `json:"paymentMethod"`
	IdempotencyKey string  `json:"idempotencyKey,omitempty"`
}

type PaymentResponsePayload struct {
	TransactionID string `json:"transactionId"`
	Status        string `json:"status"`
	AuthCode      string `json:"authorizationCode,omitempty"`
}

// ProcessPayment calls payment-service to authorize and settle payment.
func (c *InterServiceClient) ProcessPayment(orderID, userID int64, amount float64, currency, paymentMethod string) (*PaymentResponsePayload, error) {
	url := fmt.Sprintf("%s/api/payments/process", c.cfg.PaymentServiceURL)
	payload, err := json.Marshal(PaymentRequestPayload{
		OrderID:        orderID,
		UserID:         userID,
		Amount:         amount,
		Currency:       currency,
		PaymentMethod:  paymentMethod,
		IdempotencyKey: fmt.Sprintf("order-%d", orderID),
	})
	if err != nil {
		return nil, err
	}

	resp, err := c.httpClient.Post(url, "application/json", bytes.NewBuffer(payload))
	if err != nil {
		return nil, fmt.Errorf("network error calling payment-service: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusCreated && resp.StatusCode != http.StatusOK {
		var errRes map[string]interface{}
		_ = json.NewDecoder(resp.Body).Decode(&errRes)
		return nil, fmt.Errorf("payment rejected by payment-service (status %d): %v", resp.StatusCode, errRes)
	}

	var res PaymentResponsePayload
	if err := json.NewDecoder(resp.Body).Decode(&res); err != nil {
		return nil, fmt.Errorf("failed to decode payment-service response: %w", err)
	}

	return &res, nil
}

