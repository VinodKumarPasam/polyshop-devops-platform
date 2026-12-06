package database

import (
	"context"
	"database/sql"
	"fmt"
	"log"
	"time"

	_ "github.com/lib/pq"
	"github.com/redis/go-redis/v9"
	"github.com/shopcloud/order-service/internal/config"
)

type Storage struct {
	DB    *sql.DB
	Redis *redis.Client
}

func InitStorage(cfg *config.Config, maxRetries int, delay time.Duration) (*Storage, error) {
	// 1. Connect to PostgreSQL with retry loop
	connStr := fmt.Sprintf(
		"host=%s port=%s user=%s password=%s dbname=%s sslmode=%s",
		cfg.DBHost, cfg.DBPort, cfg.DBUser, cfg.DBPassword, cfg.DBName, cfg.DBSSLMode,
	)

	var db *sql.DB
	var err error

	for attempt := 1; attempt <= maxRetries; attempt++ {
		log.Printf("[Database] Connecting to PostgreSQL (%d/%d) at %s:%s...", attempt, maxRetries, cfg.DBHost, cfg.DBPort)
		db, err = sql.Open("postgres", connStr)
		if err == nil {
			err = db.Ping()
		}

		if err == nil {
			log.Println("[Database] Connected successfully to PostgreSQL.")
			break
		}

		log.Printf("[Database] Connection failed: %v. Retrying in %v...", err, delay)
		if attempt == maxRetries {
			return nil, fmt.Errorf("failed to connect to PostgreSQL after %d attempts: %w", maxRetries, err)
		}
		time.Sleep(delay)
		delay = time.Duration(float64(delay) * 1.5)
	}

	// Auto-migrate tables
	migrationQuery := `
	CREATE TABLE IF NOT EXISTS orders (
		id SERIAL PRIMARY KEY,
		user_id INT NOT NULL,
		user_email VARCHAR(255) NOT NULL,
		total_amount NUMERIC(10, 2) NOT NULL,
		currency VARCHAR(3) DEFAULT 'USD',
		status VARCHAR(50) DEFAULT 'COMPLETED',
		payment_txn_id VARCHAR(100),
		created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
		updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS order_items (
		id SERIAL PRIMARY KEY,
		order_id INT REFERENCES orders(id) ON DELETE CASCADE,
		product_id VARCHAR(100) NOT NULL,
		product_name VARCHAR(255),
		quantity INT NOT NULL,
		unit_price NUMERIC(10, 2) NOT NULL
	);
	`
	if _, err := db.Exec(migrationQuery); err != nil {
		return nil, fmt.Errorf("failed to run database migrations: %w", err)
	}
	log.Println("[Database] PostgreSQL tables migrated successfully.")

	// 2. Connect to Redis
	rdb := redis.NewClient(&redis.Options{
		Addr:     fmt.Sprintf("%s:%s", cfg.RedisHost, cfg.RedisPort),
		Password: cfg.RedisPassword,
		DB:       0,
	})

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := rdb.Ping(ctx).Err(); err != nil {
		log.Printf("[Redis Warning] Initial Redis ping failed: %v (service will continue)", err)
	} else {
		log.Println("[Redis] Successfully connected to Redis.")
	}

	return &Storage{
		DB:    db,
		Redis: rdb,
	}, nil
}

func (s *Storage) CheckHealth(ctx context.Context) (map[string]interface{}, bool) {
	checks := make(map[string]interface{})
	allHealthy := true

	// Check Postgres
	if err := s.DB.PingContext(ctx); err != nil {
		checks["postgres"] = map[string]string{"status": "disconnected", "error": err.Error()}
		allHealthy = false
	} else {
		checks["postgres"] = map[string]string{"status": "connected"}
	}

	// Check Redis
	if err := s.Redis.Ping(ctx).Err(); err != nil {
		checks["redis"] = map[string]string{"status": "disconnected", "error": err.Error()}
		// Redis is considered non-fatal for readiness (order events are best-effort).
		// If you want Redis to be a hard dependency, uncomment: allHealthy = false
	} else {
		checks["redis"] = map[string]string{"status": "connected"}
	}

	return checks, allHealthy
}
