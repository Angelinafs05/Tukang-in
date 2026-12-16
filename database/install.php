<?php
/**
 * Tukang-In Database Installer
 * Run via CLI: php database/install.php
 * Or open via Laragon: http://localhost/TungkangIn/database/install.php
 */

declare(strict_types=1);

require_once __DIR__ . '/../api/config.php';

$sqlFile = __DIR__ . '/tukang_in.sql';
if (!file_exists($sqlFile)) {
    http_response_code(500);
    echo "File tukang_in.sql tidak ditemukan.\n";
    exit(1);
}

$sql = file_get_contents($sqlFile);

try {
    $dsn = sprintf('mysql:host=%s;port=%s;charset=utf8mb4', DB_HOST, DB_PORT);
    $pdo = new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    ]);

    $pdo->exec($sql);

    // Verify table counts
    $pdo->exec('USE `' . DB_NAME . '`');
    $tables = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
    $usersCount = (int) $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
    $ordersCount = (int) $pdo->query('SELECT COUNT(*) FROM orders')->fetchColumn();

    echo "OK: Database `" . DB_NAME . "` berhasil dibuat!\n";
    echo "Total tabel: " . count($tables) . " (" . implode(', ', $tables) . ")\n";
    echo "Data master users: {$usersCount} | Transaksi orders: {$ordersCount}\n";
} catch (Throwable $e) {
    http_response_code(500);
    echo "ERROR: Gagal membuat database `" . DB_NAME . "`.\n";
    echo "Detail: " . $e->getMessage() . "\n";
    echo "Pastikan MySQL di Laragon sudah menyala (klik Start All di Laragon).\n";
    exit(1);
}
