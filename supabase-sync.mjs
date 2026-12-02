#!/usr/bin/env node
/**
 * MySQL (local .env) -> Supabase PostgreSQL sync & schema generator (supabase-sync.mjs)
 *
 * Keeps local MySQL development (.env) completely untouched.
 *
 * Usage:
 *   node supabase-sync.mjs --schema-only
 *       Generates supabase/migrations/20261203000000_init_from_mysql.sql from local MySQL.
 *
 *   node supabase-sync.mjs --url "postgresql://postgres:PASSWORD@db.xxxx.supabase.co:5432/postgres?sslmode=require"
 *       Creates all tables and copies all rows from local MySQL into Supabase Postgres.
 *
 *   SUPABASE_DB_URL="postgresql://..." npm run db:supabase
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = __dirname;
const ENV_PATH = path.join(ROOT_DIR, '.env');
const MIGRATION_FILE = path.join(ROOT_DIR, 'supabase', 'migrations', '20261203000000_init_from_mysql.sql');

function parseEnvFile(filePath) {
    if (!fs.existsSync(filePath)) return {};
    const content = fs.readFileSync(filePath, 'utf8');
    const result = {};
    for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eqIdx = line.indexOf('=');
        if (eqIdx === -1) continue;
        const key = line.slice(0, eqIdx).trim();
        let val = line.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
        }
        result[key] = val;
    }
    return result;
}

function resolvePhpBinary() {
    const candidates = [];
    if (process.env.PHP_BINARY) candidates.push(process.env.PHP_BINARY);
    if (process.platform === 'win32') {
        const whereRes = spawnSync('where.exe', ['php'], { encoding: 'utf8' });
        if (whereRes.status === 0 && whereRes.stdout) {
            for (const line of whereRes.stdout.split(/\r?\n/)) {
                const p = line.trim();
                if (p && !candidates.includes(p)) candidates.push(p);
            }
        }
    }
    if (!candidates.includes('php')) candidates.push('php');
    for (const bin of candidates) {
        const verRes = spawnSync(bin, ['-r', 'echo PHP_VERSION_ID;'], { encoding: 'utf8' });
        if (verRes.status === 0 && Number((verRes.stdout || '').trim()) >= 80401) {
            return bin;
        }
    }
    return candidates[0] || 'php';
}

const args = process.argv.slice(2);
const schemaOnly = args.includes('--schema-only');
const urlIdx = args.findIndex((a) => a === '--url' || a.startsWith('--url='));
let supabaseUrl = process.env.SUPABASE_DB_URL || '';
if (urlIdx !== -1) {
    supabaseUrl = args[urlIdx].includes('=')
        ? args[urlIdx].slice('--url='.length)
        : (args[urlIdx + 1] || '');
}

if (!schemaOnly && !supabaseUrl) {
    console.error('\nUsage:');
    console.error('  node supabase-sync.mjs --schema-only');
    console.error('  node supabase-sync.mjs --url "postgresql://postgres:PASSWORD@db.xxxx.supabase.co:5432/postgres?sslmode=require"\n');
    process.exit(1);
}

const env = parseEnvFile(ENV_PATH);
const phpBin = resolvePhpBinary();

const phpScript = String.raw`
$mysqlHost = getenv('M_HOST') ?: '127.0.0.1';
$mysqlPort = getenv('M_PORT') ?: '3306';
$mysqlDb   = getenv('M_DB') ?: 'liquikit_app';
$mysqlUser = getenv('M_USER') ?: 'root';
$mysqlPass = getenv('M_PASS') ?: '';
$schemaOnly = getenv('S_SCHEMA_ONLY') === '1';
$outFile    = getenv('S_OUT_FILE');
$supaUrl    = getenv('S_PG_URL');

$mysql = new PDO("mysql:host={$mysqlHost};port={$mysqlPort};dbname={$mysqlDb};charset=utf8mb4", $mysqlUser, $mysqlPass, [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
]);

$tables = $mysql->query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'")->fetchAll(PDO::FETCH_NUM);
$tableNames = array_map(fn($r) => $r[0], $tables);

function mapMySqlType(array $col): array {
    $dataType = strtolower($col['DATA_TYPE']);
    $colType = strtolower($col['COLUMN_TYPE']);
    if ($colType === 'tinyint(1)') return ['BOOLEAN', true];
    return match ($dataType) {
        'bigint' => ['BIGINT', false],
        'int', 'integer', 'mediumint' => ['INTEGER', false],
        'smallint', 'tinyint' => ['SMALLINT', false],
        'decimal', 'numeric' => ['NUMERIC(' . ($col['NUMERIC_PRECISION'] ?? 12) . ',' . ($col['NUMERIC_SCALE'] ?? 2) . ')', false],
        'float', 'double' => ['DOUBLE PRECISION', false],
        'varchar' => ['VARCHAR(' . ($col['CHARACTER_MAXIMUM_LENGTH'] ?? 255) . ')', false],
        'char' => ['CHAR(' . ($col['CHARACTER_MAXIMUM_LENGTH'] ?? 1) . ')', false],
        'text', 'mediumtext', 'longtext', 'tinytext' => ['TEXT', false],
        'json' => ['JSONB', false],
        'datetime', 'timestamp' => ['TIMESTAMP', false],
        'date' => ['DATE', false],
        'time' => ['TIME', false],
        'enum', 'set' => ['VARCHAR(255)', false],
        'blob', 'mediumblob', 'longblob', 'binary', 'varbinary' => ['BYTEA', false],
        default => ['TEXT', false],
    };
}

$ddls = [];
$boolColsByTable = [];
$autoIncByTable = [];

foreach ($tableNames as $table) {
    $stmt = $mysql->prepare("
        SELECT COLUMN_NAME, DATA_TYPE, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT,
               EXTRA, CHARACTER_MAXIMUM_LENGTH, NUMERIC_PRECISION, NUMERIC_SCALE
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
        ORDER BY ORDINAL_POSITION
    ");
    $stmt->execute([$mysqlDb, $table]);
    $cols = $stmt->fetchAll();

    $pkStmt = $mysql->prepare("
        SELECT COLUMN_NAME
        FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND CONSTRAINT_NAME = 'PRIMARY'
        ORDER BY ORDINAL_POSITION
    ");
    $pkStmt->execute([$mysqlDb, $table]);
    $pkCols = array_column($pkStmt->fetchAll(), 'COLUMN_NAME');

    $colDefs = [];
    $boolColsByTable[$table] = [];

    foreach ($cols as $col) {
        $name = $col['COLUMN_NAME'];
        [$pgType, $isBool] = mapMySqlType($col);
        if ($isBool) $boolColsByTable[$table][$name] = true;

        $def = '"' . $name . '" ' . $pgType;
        if (str_contains(strtolower((string)$col['EXTRA']), 'auto_increment')) {
            $def .= ' GENERATED BY DEFAULT AS IDENTITY';
            $autoIncByTable[$table] = $name;
        } elseif ($col['COLUMN_DEFAULT'] !== null) {
            $d = (string)$col['COLUMN_DEFAULT'];
            if (strtoupper($d) === 'NULL') {
                // nullable default
            } elseif (strtoupper($d) === 'CURRENT_TIMESTAMP' || strtoupper($d) === 'CURRENT_TIMESTAMP()') {
                $def .= ' DEFAULT CURRENT_TIMESTAMP';
            } elseif ($isBool) {
                $cleanD = trim($d, "'");
                $def .= ' DEFAULT ' . (($cleanD === '1' || strtolower($cleanD) === 'true') ? 'TRUE' : 'FALSE');
            } elseif (is_numeric($d)) {
                $def .= ' DEFAULT ' . $d;
            } else {
                $cleanD = (str_starts_with($d, "'") && str_ends_with($d, "'"))
                    ? str_replace("''", "'", substr($d, 1, -1))
                    : $d;
                $def .= " DEFAULT '" . str_replace("'", "''", $cleanD) . "'";
            }
        }
        if ($col['IS_NULLABLE'] === 'NO') $def .= ' NOT NULL';
        $colDefs[] = $def;
    }

    if (!empty($pkCols)) {
        $pkList = implode(', ', array_map(fn($c) => '"' . $c . '"', $pkCols));
        $colDefs[] = "PRIMARY KEY ({$pkList})";
    }

    $ddls[$table] = "CREATE TABLE IF NOT EXISTS \"{$table}\" (\n  " . implode(",\n  ", $colDefs) . "\n);";
}

if ($schemaOnly) {
    @mkdir(dirname($outFile), 0777, true);
    $sql = "-- Auto-generated PostgreSQL schema from local MySQL ({$mysqlDb})\n\n" . implode("\n\n", $ddls) . "\n";
    file_put_contents($outFile, $sql);
    echo "✓ Generated Supabase migration (" . count($ddls) . " tables): {$outFile}\n";
    exit(0);
}

$parts = parse_url($supaUrl);
$pgHost = $parts['host'] ?? '';
$pgPort = $parts['port'] ?? 5432;
$pgDb   = ltrim($parts['path'] ?? '/postgres', '/');
$pgUser = urldecode($parts['user'] ?? 'postgres');
$pgPass = urldecode($parts['pass'] ?? '');

$pg = new PDO("pgsql:host={$pgHost};port={$pgPort};dbname={$pgDb};sslmode=require", $pgUser, $pgPass, [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
]);

echo "Connected to local MySQL ({$mysqlDb}) and Supabase Postgres ({$pgHost}).\n";

foreach ($ddls as $table => $ddl) {
    $pg->exec("DROP TABLE IF EXISTS \"{$table}\" CASCADE;");
    $pg->exec($ddl);
}
echo "✓ Created " . count($ddls) . " tables in Supabase.\n";

$totalRows = 0;
foreach ($tableNames as $table) {
    $rows = $mysql->query('SELECT * FROM ' . chr(96) . $table . chr(96))->fetchAll();
    if (empty($rows)) continue;

    $cols = array_keys($rows[0]);
    $colList = implode(', ', array_map(fn($c) => '"' . $c . '"', $cols));
    $rowPlaceholder = '(' . implode(', ', array_fill(0, count($cols), '?')) . ')';

    $pg->beginTransaction();
    foreach (array_chunk($rows, 200) as $chunk) {
        $placeholders = implode(', ', array_fill(0, count($chunk), $rowPlaceholder));
        $insertSql = "INSERT INTO \"{$table}\" ({$colList}) VALUES {$placeholders}";
        $vals = [];
        foreach ($chunk as $row) {
            foreach ($cols as $c) {
                $v = $row[$c];
                if ($v !== null && isset($boolColsByTable[$table][$c])) {
                    $v = ((string)$v === '1' || $v === true) ? 'true' : 'false';
                }
                $vals[] = $v;
            }
        }
        $pg->prepare($insertSql)->execute($vals);
    }
    $pg->commit();

    $count = count($rows);
    $totalRows += $count;
    echo "  ✓ {$table}: {$count} rows\n";

    if (isset($autoIncByTable[$table])) {
        $idCol = $autoIncByTable[$table];
        $pg->exec("SELECT setval(pg_get_serial_sequence('\"{$table}\"', '{$idCol}'), COALESCE((SELECT MAX(\"{$idCol}\") FROM \"{$table}\"), 1), true)");
    }
}

echo "\n✓ Synced {$totalRows} total rows across " . count($tableNames) . " tables to Supabase!\n";
`;

const phpArgs = schemaOnly ? ['-r', phpScript] : ['-d', 'extension=pdo_pgsql', '-r', phpScript];
const res = spawnSync(phpBin, phpArgs, {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    env: {
        ...process.env,
        M_HOST: env.DB_HOST || '127.0.0.1',
        M_PORT: env.DB_PORT || '3306',
        M_DB: env.DB_DATABASE || 'liquikit_app',
        M_USER: env.DB_USERNAME || 'root',
        M_PASS: env.DB_PASSWORD || '',
        S_SCHEMA_ONLY: schemaOnly ? '1' : '0',
        S_OUT_FILE: MIGRATION_FILE,
        S_PG_URL: supabaseUrl,
    },
});

if (res.status !== 0) {
    process.exit(res.status || 1);
}
