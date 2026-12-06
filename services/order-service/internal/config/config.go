package config

import (
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

type Config struct {
	Port              string
	Environment       string
	LogLevel          string
	DBHost            string
	DBPort            string
	DBUser            string
	DBPassword        string
	DBName            string
	DBSSLMode         string
	RedisHost         string
	RedisPort         string
	RedisPassword     string
	AuthServiceURL    string
	ProductServiceURL string
	PaymentServiceURL string
	TLSEnabled        bool
	TLSCertPath       string
	TLSKeyPath        string
	CACertPath        string
}

func readSecretOrEnv(key, defaultValue string) string {
	fileKey := key + "_FILE"
	if filePath := os.Getenv(fileKey); filePath != "" {
		if content, err := os.ReadFile(filepath.Clean(filePath)); err == nil {
			return strings.TrimSpace(string(content))
		}
	}
	if val := os.Getenv(key); val != "" {
		return val
	}
	return defaultValue
}

func LoadConfig() *Config {
	tlsEnabled, _ := strconv.ParseBool(readSecretOrEnv("TLS_ENABLED", "false"))

	return &Config{
		Port:              readSecretOrEnv("PORT", "5003"),
		Environment:       readSecretOrEnv("ENVIRONMENT", "development"),
		LogLevel:          readSecretOrEnv("LOG_LEVEL", "info"),
		DBHost:            readSecretOrEnv("DB_HOST", "localhost"),
		DBPort:            readSecretOrEnv("DB_PORT", "5432"),
		DBUser:            readSecretOrEnv("DB_USER", "order_user"),
		DBPassword:        readSecretOrEnv("DB_PASSWORD", "order_secure_pass"),
		DBName:            readSecretOrEnv("DB_NAME", "order_db"),
		DBSSLMode:         readSecretOrEnv("DB_SSLMODE", "disable"),
		RedisHost:         readSecretOrEnv("REDIS_HOST", "localhost"),
		RedisPort:         readSecretOrEnv("REDIS_PORT", "6379"),
		RedisPassword:     readSecretOrEnv("REDIS_PASSWORD", ""),
		AuthServiceURL:    readSecretOrEnv("AUTH_SERVICE_URL", "https://localhost:5001"),
		ProductServiceURL: readSecretOrEnv("PRODUCT_SERVICE_URL", "https://localhost:5002"),
		PaymentServiceURL: readSecretOrEnv("PAYMENT_SERVICE_URL", "http://localhost:5004"),
		TLSEnabled:        tlsEnabled,
		TLSCertPath:       readSecretOrEnv("TLS_CERT_PATH", ""),
		TLSKeyPath:        readSecretOrEnv("TLS_KEY_PATH", ""),
		CACertPath:        readSecretOrEnv("CA_CERT_PATH", ""),
	}
}
