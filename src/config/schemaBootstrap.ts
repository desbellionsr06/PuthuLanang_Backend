import { RowDataPacket } from 'mysql2';
import { db } from './db';
import { env } from './env';

let schemaReadyPromise: Promise<void> | null = null;

async function ensureColumn(table: string, column: string, alterSql: string): Promise<void> {
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS n FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  if (Number(rows[0]?.n ?? 0) === 0) {
    await db.query(alterSql);
    console.log(`✅ Kolom ${table}.${column} berhasil ditambahkan.`);
  }
}

/**
 * Memastikan seluruh tabel dari 3 kategori baseline (Pengguna & Peran, Data Master, Transaksi/Log/Hasil AI)
 * tersedia di MySQL tanpa merusak data atau kolom eksisting.
 */
export async function bootstrapDatabaseSchema(): Promise<void> {
  const conn = await db.getConnection();
  try {
    console.log(
      `✅ Berhasil terhubung ke database MySQL (${env.DB_USER}@${env.DB_HOST}:${env.DB_PORT}/${env.DB_NAME}).`
    );
  } finally {
    conn.release();
  }

  // 1. Kategori Pengguna & Peran
  await db.query(`
    CREATE TABLE IF NOT EXISTS roles (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(30) NOT NULL UNIQUE
    )
  `);
  await db.query(
    `INSERT IGNORE INTO roles (id, name) VALUES (1, 'customer'), (2, 'owner'), (3, 'cashier'), (4, 'manager')`
  );

  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      role_id INT NOT NULL DEFAULT 1,
      nama VARCHAR(100) NOT NULL,
      no_whatsapp VARCHAR(30) NOT NULL UNIQUE,
      password VARCHAR(255) NOT NULL,
      fcm_token VARCHAR(255) NULL,
      is_verified TINYINT(1) DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await ensureColumn('users', 'role_id', 'ALTER TABLE users ADD COLUMN role_id INT NOT NULL DEFAULT 1 AFTER id');
  await ensureColumn('users', 'fcm_token', 'ALTER TABLE users ADD COLUMN fcm_token VARCHAR(255) NULL AFTER password');
  await ensureColumn('users', 'is_verified', 'ALTER TABLE users ADD COLUMN is_verified TINYINT(1) DEFAULT 1');

  await db.query(`
    CREATE TABLE IF NOT EXISTS otp_codes (
      id INT AUTO_INCREMENT PRIMARY KEY,
      no_whatsapp VARCHAR(30) NOT NULL,
      otp_code VARCHAR(10) NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 2. Kategori Data Master
  await db.query(`
    CREATE TABLE IF NOT EXISTS menu (
      id VARCHAR(80) PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      price INT NOT NULL DEFAULT 0,
      category VARCHAR(50) DEFAULT 'pusaka',
      description TEXT NULL,
      image VARCHAR(255) NULL,
      stock INT DEFAULT 100,
      rating DECIMAL(3, 1) DEFAULT 5.0,
      nama VARCHAR(100) NULL,
      harga INT NULL,
      kategori VARCHAR(50) NULL,
      deskripsi TEXT NULL,
      gambar VARCHAR(255) NULL,
      tersedia TINYINT(1) DEFAULT 1,
      estimasi_waktu_kukus INT NULL DEFAULT 15,
      takaran_porsi VARCHAR(100) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await ensureColumn('menu', 'deskripsi', 'ALTER TABLE menu ADD COLUMN deskripsi TEXT NULL');
  await ensureColumn('menu', 'gambar', 'ALTER TABLE menu ADD COLUMN gambar VARCHAR(255) NULL');
  await ensureColumn('menu', 'tersedia', 'ALTER TABLE menu ADD COLUMN tersedia TINYINT(1) DEFAULT 1');
  await ensureColumn(
    'menu',
    'estimasi_waktu_kukus',
    'ALTER TABLE menu ADD COLUMN estimasi_waktu_kukus INT NULL DEFAULT 15'
  );
  await ensureColumn('menu', 'takaran_porsi', 'ALTER TABLE menu ADD COLUMN takaran_porsi VARCHAR(100) NULL');

  await db.query(`
    CREATE TABLE IF NOT EXISTS outlets (
      id INT AUTO_INCREMENT PRIMARY KEY,
      nama_outlet VARCHAR(100) NOT NULL UNIQUE,
      alamat TEXT NOT NULL,
      latitude DECIMAL(10, 8) NOT NULL,
      longitude DECIMAL(11, 8) NOT NULL,
      kapasitas_slot INT NOT NULL DEFAULT 30
    )
  `);
  await db.query(`
    INSERT IGNORE INTO outlets (nama_outlet, alamat, latitude, longitude, kapasitas_slot)
    VALUES ('Gerai Pusat Celaket', 'Jl. Jaksa Agung Suprapto No. 73, Klojen, Malang', -7.96310000, 112.63350000, 40)
  `);

  // 3. Kategori Transaksi, Log & Hasil AI
  await db.query(`
    CREATE TABLE IF NOT EXISTS orders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NULL,
      name VARCHAR(100) NULL,
      phone VARCHAR(20) NULL,
      pickup_time VARCHAR(50) NULL,
      pickup_date DATE NULL,
      total INT NOT NULL DEFAULT 0,
      payment_method VARCHAR(30) NOT NULL DEFAULT 'cash',
      payment_status VARCHAR(30) NOT NULL DEFAULT 'pending',
      snap_token VARCHAR(255) NULL,
      snap_redirect_url VARCHAR(500) NULL,
      summary_items TEXT NULL,
      notes TEXT NULL,
      qr_token VARCHAR(64) NULL,
      antrean INT NULL,
      status VARCHAR(30) DEFAULT 'Sedang Dikukus',
      estimated_minutes INT NULL,
      estimated_ready_at DATETIME NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await ensureColumn('orders', 'user_id', 'ALTER TABLE orders ADD COLUMN user_id INT NULL');
  await ensureColumn('orders', 'name', 'ALTER TABLE orders ADD COLUMN name VARCHAR(100) NULL');
  await ensureColumn('orders', 'phone', 'ALTER TABLE orders ADD COLUMN phone VARCHAR(20) NULL');
  await ensureColumn('orders', 'summary_items', 'ALTER TABLE orders ADD COLUMN summary_items TEXT NULL');
  await ensureColumn('orders', 'payment_method', "ALTER TABLE orders ADD COLUMN payment_method VARCHAR(30) NOT NULL DEFAULT 'cash'");
  await ensureColumn('orders', 'payment_status', "ALTER TABLE orders ADD COLUMN payment_status VARCHAR(30) NOT NULL DEFAULT 'pending'");
  await ensureColumn('orders', 'snap_token', 'ALTER TABLE orders ADD COLUMN snap_token VARCHAR(255) NULL');
  await ensureColumn('orders', 'snap_redirect_url', 'ALTER TABLE orders ADD COLUMN snap_redirect_url VARCHAR(500) NULL');
  await ensureColumn('orders', 'estimated_minutes', 'ALTER TABLE orders ADD COLUMN estimated_minutes INT NULL');
  await ensureColumn('orders', 'estimated_ready_at', 'ALTER TABLE orders ADD COLUMN estimated_ready_at DATETIME NULL');

  await db.query(`
    CREATE TABLE IF NOT EXISTS ai_predictions_logs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      feature_type ENUM('queue_estimator', 'menu_recommendation') NOT NULL,
      requested_by_user_id INT NULL,
      anonymized_input JSON NOT NULL,
      validated_output JSON NOT NULL,
      confidence_score VARCHAR(60) NULL,
      verification_status ENUM('pending', 'verified', 'rejected') DEFAULT 'pending',
      verified_by_user_id INT NULL,
      verification_notes TEXT NULL,
      verified_at DATETIME NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS push_notifications_log (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      title VARCHAR(150) NOT NULL,
      body TEXT NOT NULL,
      status ENUM('queued', 'sent', 'failed') DEFAULT 'queued',
      is_read TINYINT(1) DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

/**
 * Lazy/idempotent schema initializer.
 * Jika startup sempat gagal karena DB belum siap atau baru direstore,
 * pemanggilan pertama yang berhasil akan menandai skema siap.
 */
export async function ensureSchemaReady(): Promise<void> {
  if (!schemaReadyPromise) {
    schemaReadyPromise = bootstrapDatabaseSchema().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}


