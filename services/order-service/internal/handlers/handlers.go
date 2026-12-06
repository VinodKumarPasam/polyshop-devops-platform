package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/shopcloud/order-service/internal/client"
	"github.com/shopcloud/order-service/internal/database"
)

type Handler struct {
	storage *database.Storage
	client  *client.InterServiceClient
}

func NewHandler(storage *database.Storage, client *client.InterServiceClient) *Handler {
	return &Handler{
		storage: storage,
		client:  client,
	}
}

type OrderItemInput struct {
	ProductID string  `json:"product_id" binding:"required"`
	Quantity  int     `json:"quantity" binding:"required,gt=0"`
	Price     float64 `json:"price" binding:"required,gt=0"`
}

type CreateOrderInput struct {
	Items []OrderItemInput `json:"items" binding:"required,min=1"`
}

// Liveness Probe
func (h *Handler) HealthLive(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{
		"status":  "UP",
		"service": "order-service",
	})
}

// Readiness Probe
func (h *Handler) HealthReady(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), 3*time.Second)
	defer cancel()

	checks, allHealthy := h.storage.CheckHealth(ctx)
	if !allHealthy {
		c.JSON(http.StatusServiceUnavailable, gin.H{
			"status": "NOT_READY",
			"checks": checks,
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"status": "READY",
		"checks": checks,
	})
}

// CreateOrder handles order creation across multiple microservices
func (h *Handler) CreateOrder(c *gin.Context) {
	authHeader := c.GetHeader("Authorization")
	if !strings.HasPrefix(authHeader, "Bearer ") {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Missing or invalid Authorization header"})
		return
	}
	token := strings.TrimPrefix(authHeader, "Bearer ")

	// 1. Inter-service call to auth-service: Validate User Token over internal HTTPS
	user, err := h.client.VerifyToken(token)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Authentication failed", "details": err.Error()})
		return
	}

	var input CreateOrderInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// 2. Inter-service call to product-service: Reserve stock over internal HTTPS
	reserveItems := make([]client.ReserveItem, len(input.Items))
	var totalAmount float64
	for i, item := range input.Items {
		reserveItems[i] = client.ReserveItem{
			ProductID: item.ProductID,
			Quantity:  item.Quantity,
		}
		totalAmount += item.Price * float64(item.Quantity)
	}

	if err := h.client.ReserveInventory(reserveItems); err != nil {
		c.JSON(http.StatusConflict, gin.H{"error": "Inventory reservation failed", "details": err.Error()})
		return
	}

	// 3. Persist Order in order_db (PostgreSQL)
	tx, err := h.storage.DB.Begin()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to begin transaction"})
		return
	}
	defer tx.Rollback()

	var orderID int64
	err = tx.QueryRow(
		"INSERT INTO orders (user_id, user_email, total_amount, status) VALUES ($1, $2, $3, $4) RETURNING id",
		user.UserID, user.Email, totalAmount, "COMPLETED",
	).Scan(&orderID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create order record", "details": err.Error()})
		return
	}

	// 3. Inter-service call to payment-service: Authorize & Settle Payment over internal HTTPS
	paymentRes, err := h.client.ProcessPayment(int64(orderID), int64(user.UserID), totalAmount, "USD", "CREDIT_CARD")
	if err != nil {
		c.JSON(http.StatusPaymentRequired, gin.H{
			"error":   "Payment processing failed",
			"details": err.Error(),
		})
		return
	}

	for _, item := range input.Items {
		_, err = tx.Exec(
			"INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES ($1, $2, $3, $4)",
			orderID, item.ProductID, item.Quantity, item.Price,
		)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to insert order items", "details": err.Error()})
			return
		}
	}

	if err := tx.Commit(); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to commit order transaction"})
		return
	}

	// 4. Publish Event to Redis Pub/Sub
	eventPayload, _ := json.Marshal(gin.H{
		"event":          "ORDER_CREATED",
		"order_id":       orderID,
		"user_id":        user.UserID,
		"user_email":     user.Email,
		"totalAmount":    totalAmount,
		"payment_txn_id": paymentRes.TransactionID,
		"timestamp":      time.Now().UTC(),
	})
	_ = h.storage.Redis.Publish(context.Background(), "orders:events", eventPayload).Err()

	c.JSON(http.StatusCreated, gin.H{
		"message":        "Order placed and payment settled successfully",
		"order_id":       orderID,
		"total_amount":   totalAmount,
		"status":         "COMPLETED",
		"payment_txn_id": paymentRes.TransactionID,
		"auth_code":      paymentRes.AuthCode,
	})
}

// GetOrders retrieves all orders for the authenticated user
func (h *Handler) GetOrders(c *gin.Context) {
	authHeader := c.GetHeader("Authorization")
	if !strings.HasPrefix(authHeader, "Bearer ") {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Missing or invalid Authorization header"})
		return
	}
	token := strings.TrimPrefix(authHeader, "Bearer ")

	user, err := h.client.VerifyToken(token)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Authentication failed", "details": err.Error()})
		return
	}

	rows, err := h.storage.DB.Query(
		"SELECT id, total_amount, status, created_at FROM orders WHERE user_id = $1 ORDER BY created_at DESC",
		user.UserID,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to query orders"})
		return
	}
	defer rows.Close()

	type OrderRecord struct {
		ID          int       `json:"id"`
		TotalAmount float64   `json:"total_amount"`
		Status      string    `json:"status"`
		CreatedAt   time.Time `json:"created_at"`
	}

	var orders []OrderRecord
	for rows.Next() {
		var o OrderRecord
		if err := rows.Scan(&o.ID, &o.TotalAmount, &o.Status, &o.CreatedAt); err == nil {
			orders = append(orders, o)
		}
	}

	c.JSON(http.StatusOK, orders)
}
