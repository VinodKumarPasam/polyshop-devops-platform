// =============================================================================
// Product Service MongoDB Initialization Script
// Executed by MongoDB entrypoint (/docker-entrypoint-initdb.d/)
// =============================================================================

// Switch to the product database
db = db.getSiblingDB('product_db');

// Create collections with schema validation (enforced at DB level)
db.createCollection('products', {
    validator: {
        $jsonSchema: {
            bsonType: 'object',
            required: ['sku', 'name', 'price', 'stock'],
            properties: {
                sku:         { bsonType: 'string', description: 'Stock Keeping Unit - must be unique' },
                name:        { bsonType: 'string', description: 'Product display name' },
                description: { bsonType: 'string', description: 'Product description' },
                price:       { bsonType: 'double', minimum: 0, description: 'Price in USD' },
                stock:       { bsonType: 'int', minimum: 0, description: 'Available inventory count' },
                category:    { bsonType: 'string', description: 'Product category' },
                tags:        { bsonType: 'array', items: { bsonType: 'string' }, description: 'Search tags' },
                created_at:  { bsonType: 'date', description: 'Document creation timestamp' },
                updated_at:  { bsonType: 'date', description: 'Last update timestamp' }
            }
        }
    }
});

// Create indexes for performance
db.products.createIndex({ sku: 1 }, { unique: true, name: 'idx_sku_unique' });
db.products.createIndex({ category: 1 }, { name: 'idx_category' });
db.products.createIndex({ name: 'text', description: 'text' }, { name: 'idx_text_search' });
db.products.createIndex({ price: 1 }, { name: 'idx_price' });

// Seed initial product catalog
db.products.insertMany([
    {
        sku: 'DEVOPS-HANDBOOK-001',
        name: 'The DevOps Handbook',
        description: 'Comprehensive guide to implementing DevOps practices in enterprise environments',
        price: 49.99,
        stock: NumberInt(250),
        category: 'Books',
        tags: ['devops', 'kubernetes', 'ci-cd', 'automation'],
        created_at: new Date(),
        updated_at: new Date()
    },
    {
        sku: 'K8S-CLUSTER-LIC-001',
        name: 'Kubernetes Enterprise License',
        description: 'Annual enterprise license for managed Kubernetes cluster with 24x7 support',
        price: 2499.00,
        stock: NumberInt(50),
        category: 'Licenses',
        tags: ['kubernetes', 'enterprise', 'support', 'cluster'],
        created_at: new Date(),
        updated_at: new Date()
    },
    {
        sku: 'AWS-TRAINING-001',
        name: 'AWS Solutions Architect Training Bundle',
        description: 'Complete training material for AWS Solutions Architect Professional certification',
        price: 199.99,
        stock: NumberInt(500),
        category: 'Training',
        tags: ['aws', 'cloud', 'certification', 'training'],
        created_at: new Date(),
        updated_at: new Date()
    },
    {
        sku: 'MONITOR-STACK-001',
        name: 'Prometheus + Grafana Monitoring Stack',
        description: 'Pre-configured enterprise monitoring solution with alerting and dashboards',
        price: 899.00,
        stock: NumberInt(100),
        category: 'Tools',
        tags: ['monitoring', 'prometheus', 'grafana', 'observability'],
        created_at: new Date(),
        updated_at: new Date()
    },
    {
        sku: 'SECURITY-SCANNER-001',
        name: 'Container Security Scanner Annual Plan',
        description: 'Automated vulnerability scanning for Docker images and Kubernetes workloads',
        price: 1299.00,
        stock: NumberInt(75),
        category: 'Security',
        tags: ['security', 'docker', 'scanning', 'compliance'],
        created_at: new Date(),
        updated_at: new Date()
    }
]);

print('=== MongoDB initialization complete: product_db seeded with 5 products ===');
