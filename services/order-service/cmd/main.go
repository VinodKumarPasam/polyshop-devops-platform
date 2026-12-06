package main

import (
	"context"
	"crypto/tls"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/shopcloud/order-service/internal/client"
	"github.com/shopcloud/order-service/internal/config"
	"github.com/shopcloud/order-service/internal/database"
	"github.com/shopcloud/order-service/internal/handlers"
)

func JSONLoggerMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		c.Next()
		duration := time.Since(start)

		logData := map[string]interface{}{
			"timestamp":  time.Now().UTC().Format(time.RFC3339),
			"service":    "order-service",
			"method":     c.Request.Method,
			"path":       c.Request.URL.Path,
			"status":     c.Writer.Status(),
			"durationMs": duration.Milliseconds(),
			"client_ip":  c.ClientIP(),
		}
		jsonBytes, _ := json.Marshal(logData)
		fmt.Println(string(jsonBytes))
	}
}

func main() {
	cfg := config.LoadConfig()

	if cfg.Environment == "production" {
		gin.SetMode(gin.ReleaseMode)
	}

	// 1. Initialize Database & Redis
	storage, err := database.InitStorage(cfg, 10, 2*time.Second)
	if err != nil {
		log.Fatalf("[order-service] Fatal database error: %v", err)
	}
	defer storage.DB.Close()
	defer storage.Redis.Close()

	// 2. Initialize Inter-Service HTTPS Client
	interServiceClient, err := client.NewInterServiceClient(cfg)
	if err != nil {
		log.Fatalf("[order-service] Failed to initialize inter-service client: %v", err)
	}

	// 3. Setup Router
	r := gin.New()
	r.Use(gin.Recovery())
	r.Use(JSONLoggerMiddleware())

	h := handlers.NewHandler(storage, interServiceClient)

	// Health probes
	r.GET("/health/live", h.HealthLive)
	r.GET("/health/ready", h.HealthReady)

	// Order API endpoints
	api := r.Group("/api/orders")
	{
		api.POST("", h.CreateOrder)
		api.GET("", h.GetOrders)
	}

	r.GET("/", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"service": "order-service",
			"status":  "running",
			"version": "1.0.0",
			"tls":     cfg.TLSEnabled,
		})
	})

	addr := fmt.Sprintf("0.0.0.0:%s", cfg.Port)
	srv := &http.Server{
		Addr:    addr,
		Handler: r,
	}

	// 4. Start HTTP or HTTPS Server
	go func() {
		if cfg.TLSEnabled {
			log.Printf("[order-service] Starting HTTPS server on port %s", cfg.Port)
			srv.TLSConfig = &tls.Config{
				MinVersion: tls.VersionTLS12,
			}
			if err := srv.ListenAndServeTLS(cfg.TLSCertPath, cfg.TLSKeyPath); err != nil && err != http.ErrServerClosed {
				log.Fatalf("[order-service] Failed to start HTTPS server: %v", err)
			}
		} else {
			log.Printf("[order-service] Starting HTTP server on port %s (TLS disabled)", cfg.Port)
			if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
				log.Fatalf("[order-service] Failed to start HTTP server: %v", err)
			}
		}
	}()

	// 5. Graceful Shutdown on SIGTERM or SIGINT
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	sig := <-quit
	log.Printf("[order-service] Received signal %v. Initiating graceful shutdown...", sig)

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := srv.Shutdown(ctx); err != nil {
		log.Fatalf("[order-service] Server forced to shutdown: %v", err)
	}

	log.Println("[order-service] Server gracefully exited.")
}
