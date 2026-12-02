#!/usr/bin/env node
/**
 * Database Transfer & Import Tool (import-db.mjs)
 *
 * Interactive CLI for transferring this Laravel + MySQL app to another PC.
 * Uses PHP PDO directly — works even when `mysql` / `mysqldump` are NOT in PATH.
 *
 * Usage:
 *   node import-db.mjs                      (Interactive prompt menu)
 *   node import-db.mjs --file liquikit_app.sql  (Non-interactive import using .env)
 *   npm run db                              (Interactive prompt menu)
 *   npm run db:import                       (Prompted import from .sql file)
 *   npm run db:export                       (Export current DB to database/backups/db-backup.sql)
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { stdin as input, stdout as output } from 'node:process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = __dirname;
const ENV_PATH = path.join(ROOT_DIR, '.env');
const ENV_EXAMPLE_PATH = path.join(ROOT_DIR, '.env.example');
const BACKUP_DIR = path.join(ROOT_DIR, 'database', 'backups');
const DEFAULT_BACKUP_FILE = path.join(BACKUP_DIR, 'db-backup.sql');

// ---------------------------------------------------------------------------
// Helpers: .env reader & updater
// ---------------------------------------------------------------------------
function ensureEnvFile() {
    if (!fs.existsSync(ENV_PATH) && fs.existsSync(ENV_EXAMPLE_PATH)) {
        fs.copyFileSync(ENV_EXAMPLE_PATH, ENV_PATH);
        console.log('✓ Created .env from .env.example');
    }
}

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
        if (
            (val.startsWith('"') && val.endsWith('"')) ||
            (val.startsWith("'") && val.endsWith("'"))
        ) {
            val = val.slice(1, -1);
        }
        result[key] = val;
    }
    return result;
}

function updateEnvValues(updates) {
    if (!fs.existsSync(ENV_PATH)) return;
    let content = fs.readFileSync(ENV_PATH, 'utf8');
    for (const [key, value] of Object.entries(updates)) {
        const formatted = /\s/.test(String(value)) ? `"${value}"` : String(value);
        const regex = new RegExp(`^${key}=.*$`, 'm');
        if (regex.test(content)) {
            content = content.replace(regex, `${key}=${formatted}`);
        } else {
            content += `\n${key}=${formatted}`;
        }
    }
    fs.writeFileSync(ENV_PATH, content, 'utf8');
}

let resolvedPhpBin = null;

function resolvePhpBinary() {
    if (resolvedPhpBin) return resolvedPhpBin;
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
        const verId = Number((verRes.stdout || '').trim());
        if (verRes.status === 0 && verId >= 80401) {
            resolvedPhpBin = bin;
            return resolvedPhpBin;
        }
    }

    resolvedPhpBin = candidates[0] || 'php';
    return resolvedPhpBin;
}

function runPhpScript(phpCode, extraEnv = {}) {
    const phpBin = resolvePhpBinary();
    const res = spawnSync(phpBin, ['-r', phpCode], {
        cwd: ROOT_DIR,
        env: { ...process.env, ...extraEnv },
        stdio: 'inherit',
    });
    if (res.error) {
        throw new Error(`Failed to execute PHP (${phpBin}): ${res.error.message}`);
    }
    if (res.status !== 0) {
        throw new Error(`PHP exited with status code ${res.status}`);
    }
}

function runArtisan(args) {
    const phpBin = resolvePhpBinary();
    console.log(`\n→ ${phpBin} artisan ${args.join(' ')}`);
    const res = spawnSync(phpBin, ['artisan', ...args], {
        cwd: ROOT_DIR,
        stdio: 'inherit',
    });
    if (res.status !== 0) {
        throw new Error(`Artisan command failed with exit code ${res.status}`);
    }
}

// ---------------------------------------------------------------------------
// PHP PDO Actions (No mysql.exe / mysqldump.exe required in PATH)
// ---------------------------------------------------------------------------
function ensureDatabaseExists(db) {
    const php = `
        $host = getenv('T_DB_HOST');
        $port = getenv('T_DB_PORT');
        $name = getenv('T_DB_NAME');
        $user = getenv('T_DB_USER');
        $pass = getenv('T_DB_PASS');
        try {
            $pdo = new PDO("mysql:host={$host};port={$port};charset=utf8mb4", $user, $pass, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            ]);
            $safeName = str_replace('\`', '\`\`', $name);
            $pdo->exec("CREATE DATABASE IF NOT EXISTS \`{$safeName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
            echo "✓ Database '{$name}' is ready on {$host}:{$port}" . PHP_EOL;
        } catch (Throwable $e) {
            fwrite(STDERR, "✗ MySQL connection failed: " . $e->getMessage() . PHP_EOL);
            exit(1);
        }
    `;
    runPhpScript(php, {
        T_DB_HOST: db.host,
        T_DB_PORT: db.port,
        T_DB_NAME: db.database,
        T_DB_USER: db.username,
        T_DB_PASS: db.password,
    });
}

function exportDatabaseToSql(db, targetPath) {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });

    const php = `
        $host = getenv('T_DB_HOST');
        $port = getenv('T_DB_PORT');
        $name = getenv('T_DB_NAME');
        $user = getenv('T_DB_USER');
        $pass = getenv('T_DB_PASS');
        $out  = getenv('T_SQL_PATH');

        $pdo = new PDO("mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4", $user, $pass, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);

        $pdo->exec("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
        $pdo->beginTransaction();
        $fh = fopen($out, 'wb');
        if (!$fh) {
            fwrite(STDERR, "✗ Cannot write to {$out}" . PHP_EOL);
            exit(1);
        }

        fwrite($fh, "-- Streetside Cafe / LiquiKit SQL Backup\\n");
        fwrite($fh, "-- Generated: " . date('c') . "\\n");
        fwrite($fh, "-- Database: {$name}\\n\\n");
        fwrite($fh, "SET NAMES utf8mb4;\\n");
        fwrite($fh, "SET FOREIGN_KEY_CHECKS = 0;\\n\\n");

        $tables = $pdo->query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'")->fetchAll(PDO::FETCH_NUM);
        $count = 0;
        $rowCounts = [];

        foreach ($tables as $row) {
            $table = $row[0];
            $qTable = '\`' . str_replace('\`', '\`\`', $table) . '\`';

            $createRow = $pdo->query("SHOW CREATE TABLE {$qTable}")->fetch(PDO::FETCH_NUM);
            $createSql = $createRow[1];

            fwrite($fh, "-- --------------------------------------------------------\\n");
            fwrite($fh, "-- Table: {$table}\\n");
            fwrite($fh, "-- --------------------------------------------------------\\n");
            fwrite($fh, "DROP TABLE IF EXISTS {$qTable};\\n");
            fwrite($fh, $createSql . ";\\n\\n");

            $stmt = $pdo->query("SELECT * FROM {$qTable}");
            $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
            $rowCounts[$table] = count($rows);
            if (!empty($rows)) {
                $cols = array_map(fn($c) => '\`' . str_replace('\`', '\`\`', $c) . '\`', array_keys($rows[0]));
                $colList = implode(', ', $cols);

                foreach (array_chunk($rows, 100) as $chunk) {
                    $valuesSql = [];
                    foreach ($chunk as $r) {
                        $vals = [];
                        foreach ($r as $v) {
                            if ($v === null) {
                                $vals[] = 'NULL';
                            } else {
                                $vals[] = $pdo->quote((string) $v);
                            }
                        }
                        $valuesSql[] = '(' . implode(', ', $vals) . ')';
                    }
                    fwrite($fh, "INSERT INTO {$qTable} ({$colList}) VALUES\\n" . implode(",\\n", $valuesSql) . ";\\n");
                }
                fwrite($fh, "\\n");
            }
            $count++;
        }

        fwrite($fh, "SET FOREIGN_KEY_CHECKS = 1;\\n");
        fwrite($fh, "-- Transfer row counts: " . json_encode($rowCounts) . PHP_EOL);
        if (!fflush($fh) || !fclose($fh)) throw new RuntimeException("Backup write failed");
        $pdo->commit();
        echo "✓ Exported {$count} tables to {$out}" . PHP_EOL;
    `;

    const temporary = targetPath + '.' + process.pid + '.tmp';
    try {
        runPhpScript(php, {
            T_DB_HOST: db.host, T_DB_PORT: db.port, T_DB_NAME: db.database,
            T_DB_USER: db.username, T_DB_PASS: db.password, T_SQL_PATH: temporary,
        });
        fs.renameSync(temporary, targetPath);
    } finally {
        fs.rmSync(temporary, { force: true });
    }
}

function importSqlIntoDatabase(db, sqlPath, requireEmpty = false) {
    if (!fs.existsSync(sqlPath)) {
        throw new Error(`SQL file not found: ${sqlPath}`);
    }

    ensureDatabaseExists(db);

    const php = `
        $host = getenv('T_DB_HOST');
        $port = getenv('T_DB_PORT');
        $name = getenv('T_DB_NAME');
        $user = getenv('T_DB_USER');
        $pass = getenv('T_DB_PASS');
        $file = getenv('T_SQL_PATH');

        $pdo = new PDO("mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4", $user, $pass, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        ]);

        if (getenv('T_EMPTY') === '1' && $pdo->query('SHOW TABLES')->fetchColumn() !== false) {
            throw new RuntimeException("Restore requires an empty database. Choose a new DB_DATABASE in .env.");
        }
        $sql = file_get_contents($file);
        if ($sql === false) {
            fwrite(STDERR, "✗ Could not read SQL file: {$file}" . PHP_EOL);
            exit(1);
        }

        // Strip UTF-8 BOM if present
        $sql = preg_replace('/^\\xEF\\xBB\\xBF/', '', $sql);

        $pdo->exec("SET FOREIGN_KEY_CHECKS = 0");

        if (getenv('T_EMPTY') !== '1') {
            $existingTables = $pdo->query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'")->fetchAll(PDO::FETCH_NUM);
            foreach ($existingTables as $tRow) {
                $qExisting = chr(96) . str_replace(chr(96), chr(96).chr(96), $tRow[0]) . chr(96);
                $pdo->exec("DROP TABLE IF EXISTS {$qExisting}");
            }
            $existingViews = $pdo->query("SHOW FULL TABLES WHERE Table_type = 'VIEW'")->fetchAll(PDO::FETCH_NUM);
            foreach ($existingViews as $vRow) {
                $qView = chr(96) . str_replace(chr(96), chr(96).chr(96), $vRow[0]) . chr(96);
                $pdo->exec("DROP VIEW IF EXISTS {$qView}");
            }
        }

        // Quote-aware SQL statement splitter (handles -- comments, /* */ comments, escaped quotes)
        $len = strlen($sql);
        $buf = '';
        $inSingle = false;
        $inDouble = false;
        $inBacktick = false;
        $executed = 0;

        for ($i = 0; $i < $len; $i++) {
            $ch = $sql[$i];
            $next = ($i + 1 < $len) ? $sql[$i + 1] : '';

            // Handle line comments (-- or #) when outside quotes
            if (!$inSingle && !$inDouble && !$inBacktick) {
                if (($ch === '-' && $next === '-' && ($i + 2 >= $len || ctype_space($sql[$i + 2]))) || $ch === '#') {
                    while ($i < $len && $sql[$i] !== "\\n") {
                        $i++;
                    }
                    continue;
                }
                // Handle block comments /* ... */ (skip MySQL conditional /*! ... */ so they execute or skip cleanly)
                if ($ch === '/' && $next === '*' && (($i + 2 < $len) ? $sql[$i + 2] !== '!' : true)) {
                    $i += 2;
                    while ($i < $len && !($sql[$i] === '*' && ($i + 1 < $len && $sql[$i + 1] === '/'))) {
                        $i++;
                    }
                    $i++;
                    continue;
                }
            }

            if ($ch === "'" && !$inDouble && !$inBacktick) {
                $escaped = false;
                $k = $i - 1;
                while ($k >= 0 && $sql[$k] === '\\\\') {
                    $escaped = !$escaped;
                    $k--;
                }
                if (!$escaped) $inSingle = !$inSingle;
            } elseif ($ch === '"' && !$inSingle && !$inBacktick) {
                $escaped = false;
                $k = $i - 1;
                while ($k >= 0 && $sql[$k] === '\\\\') {
                    $escaped = !$escaped;
                    $k--;
                }
                if (!$escaped) $inDouble = !$inDouble;
            } elseif ($ch === '\`' && !$inSingle && !$inDouble) {
                $inBacktick = !$inBacktick;
            }

            if ($ch === ';' && !$inSingle && !$inDouble && !$inBacktick) {
                $stmt = trim($buf);
                if ($stmt !== '') {
                    $pdo->exec($stmt);
                    $executed++;
                }
                $buf = '';
            } else {
                $buf .= $ch;
            }
        }

        $tail = trim($buf);
        if ($tail !== '') {
            $pdo->exec($tail);
            $executed++;
        }

        $pdo->exec("SET FOREIGN_KEY_CHECKS = 1");
        if (preg_match('/^-- Transfer row counts: (.+)$/m', $sql, $match)) {
            foreach (json_decode($match[1], true, 512, JSON_THROW_ON_ERROR) as $table => $expected) {
                $quoted = chr(96) . str_replace(chr(96), chr(96).chr(96), $table) . chr(96);
                if ((int)$pdo->query("SELECT COUNT(*) FROM {$quoted}")->fetchColumn() !== $expected) {
                    throw new RuntimeException("Row count mismatch in {$table}");
                }
            }
            echo "Verified all exported table counts." . PHP_EOL;
        }
        echo "✓ Executed {$executed} SQL statements into '{$name}'" . PHP_EOL;
    `;

    runPhpScript(php, {
        T_DB_HOST: db.host,
        T_DB_PORT: db.port,
        T_DB_NAME: db.database,
        T_DB_USER: db.username,
        T_DB_PASS: db.password,
        T_SQL_PATH: sqlPath,
        T_EMPTY: requireEmpty ? '1' : '0',
    });
}

function findAvailableSqlFiles() {
    const candidates = [];
    if (fs.existsSync(BACKUP_DIR)) {
        for (const f of fs.readdirSync(BACKUP_DIR)) {
            if (f.toLowerCase().endsWith('.sql')) {
                candidates.push(path.join(BACKUP_DIR, f));
            }
        }
    }
    for (const f of fs.readdirSync(ROOT_DIR)) {
        if (f.toLowerCase().endsWith('.sql')) {
            candidates.push(path.join(ROOT_DIR, f));
        }
    }
    const dbDir = path.join(ROOT_DIR, 'database');
    if (fs.existsSync(dbDir)) {
        for (const f of fs.readdirSync(dbDir)) {
            if (f.toLowerCase().endsWith('.sql')) {
                candidates.push(path.join(dbDir, f));
            }
        }
    }
    return candidates;
}

// ---------------------------------------------------------------------------
// Main CLI Flow (TTY + piped-stdin safe prompt reader)
// ---------------------------------------------------------------------------
function createPrompter() {
    const rl = readline.createInterface({ input, output, terminal: Boolean(input.isTTY) });
    const queuedLines = [];
    const pendingResolvers = [];
    let closed = false;

    rl.on('line', (line) => {
        if (pendingResolvers.length > 0) {
            const resolve = pendingResolvers.shift();
            resolve(line);
        } else {
            queuedLines.push(line);
        }
    });

    rl.on('close', () => {
        closed = true;
        while (pendingResolvers.length > 0) {
            const resolve = pendingResolvers.shift();
            resolve('');
        }
    });

    async function promptRaw(query) {
        output.write(query);
        if (queuedLines.length > 0) {
            const val = queuedLines.shift();
            if (!input.isTTY) output.write(`${val}\n`);
            return val;
        }
        if (closed) return '';
        return new Promise((resolve) => {
            pendingResolvers.push((val) => {
                if (!input.isTTY) output.write(`${val}\n`);
                resolve(val);
            });
        });
    }

    async function ask(label, defaultValue = '') {
        const suffix = defaultValue !== '' ? ` (${defaultValue})` : '';
        const answer = (await promptRaw(`${label}${suffix}: `)).trim();
        return answer === '' ? defaultValue : answer;
    }

    return { ask, promptRaw, close: () => rl.close() };
}

async function main() {
    console.log('\n====================================================');
    console.log('  Streetside Café — Database Transfer & Setup (.mjs)');
    console.log('====================================================\n');

    ensureEnvFile();
    const env = parseEnvFile(ENV_PATH);

    const db = {
        host: env.DB_HOST || '127.0.0.1',
        port: env.DB_PORT || '3306',
        database: env.DB_DATABASE || 'liquikit_app',
        username: env.DB_USERNAME || 'root',
        password: env.DB_PASSWORD || '',
    };

    const args = process.argv.slice(2);

    // Quick non-interactive export: `npm run db:export`
    if (args.includes('--export')) {
        console.log(`Exporting database '${db.database}' (${db.host}:${db.port})...`);
        exportDatabaseToSql(db, DEFAULT_BACKUP_FILE);
        console.log(`\nDone! Copy this project folder (including database/backups/db-backup.sql) to your other PC, then run: npm run db\n`);
        return;
    }

    if (args.includes('--restore')) {
        if (env.DB_CONNECTION !== 'mysql') throw new Error('Configure MySQL in .env before restoring.');
        importSqlIntoDatabase(db, DEFAULT_BACKUP_FILE, true);
        runArtisan(['config:clear']);
        runArtisan(['migrate', '--force']);
        return;
    }

    // Non-interactive direct SQL file import: `node import-db.mjs --file liquikit_app.sql`
    const fileFlagIdx = args.findIndex((a) => a === '--file' || a.startsWith('--file='));
    if (fileFlagIdx !== -1) {
        const rawFile = args[fileFlagIdx].includes('=')
            ? args[fileFlagIdx].slice('--file='.length)
            : args[fileFlagIdx + 1];
        if (!rawFile) {
            throw new Error('Missing SQL file path after --file');
        }
        const resolvedSqlPath = path.resolve(ROOT_DIR, rawFile.replace(/^["']|["']$/g, ''));
        console.log(`Importing ${resolvedSqlPath} into '${db.database}' (${db.host}:${db.port})...`);
        importSqlIntoDatabase(db, resolvedSqlPath, false);
        runArtisan(['migrate', '--force']);
        runArtisan(['config:clear']);
        console.log('\n✓ Database imported successfully! Run `php artisan serve` to launch.\n');
        return;
    }

    const prompter = createPrompter();
    const { ask, promptRaw } = prompter;

    try {
        // 1. Choose mode
        let mode = '1';
        if (args.includes('--import')) {
            mode = '1';
        } else if (args.includes('--fresh')) {
            mode = '2';
        } else {
            console.log('Select what you want to do:');
            console.log('  [1] Import SQL backup into MySQL on this PC (Recommended after transfer)');
            console.log('  [2] Fresh database setup (Create DB + Migrate + Seed demo data)');
            console.log('  [3] Export current DB to database/backups/db-backup.sql (Before transfer)\n');
            mode = await ask('Enter choice [1/2/3]', '1');
        }

        // 2. Confirm MySQL connection details
        console.log('\n--- MySQL Connection (press Enter to keep defaults from .env) ---');
        db.host = await ask('DB Host', db.host);
        db.port = await ask('DB Port', db.port);
        db.database = await ask('DB Name', db.database);
        db.username = await ask('DB User', db.username);
        const passInput = (
            await promptRaw(
                `DB Password (${db.password ? '******' : 'empty'} — type "-" to clear): `,
            )
        ).trim();
        if (passInput === '-') {
            db.password = '';
        } else if (passInput !== '') {
            db.password = passInput;
        }

        // Save updated DB credentials to .env
        updateEnvValues({
            DB_CONNECTION: 'mysql',
            DB_HOST: db.host,
            DB_PORT: db.port,
            DB_DATABASE: db.database,
            DB_USERNAME: db.username,
            DB_PASSWORD: db.password,
        });
        console.log('✓ Updated .env with MySQL settings');

        // Ensure APP_KEY exists on new PC
        const refreshedEnv = parseEnvFile(ENV_PATH);
        if (!refreshedEnv.APP_KEY) {
            runArtisan(['key:generate', '--force']);
        }

        if (mode === '3') {
            const outRel = path.relative(ROOT_DIR, DEFAULT_BACKUP_FILE);
            const chosenOut = await ask('Save SQL backup to', outRel);
            const targetPath = path.resolve(ROOT_DIR, chosenOut);
            console.log('');
            exportDatabaseToSql(db, targetPath);
            console.log('\n✓ Ready to transfer! On the other PC, run: npm run db\n');
            return;
        }

        if (mode === '2') {
            console.log('');
            ensureDatabaseExists(db);
            runArtisan(['migrate:fresh', '--seed', '--force']);
            console.log('\n✓ Fresh database setup complete! Start the app with: php artisan serve\n');
            return;
        }

        // Mode 1: Import .sql file
        const sqlFiles = findAvailableSqlFiles();
        let defaultSql = sqlFiles[0]
            ? path.relative(ROOT_DIR, sqlFiles[0])
            : path.relative(ROOT_DIR, DEFAULT_BACKUP_FILE);

        if (sqlFiles.length > 0) {
            console.log('\nDetected SQL backup file(s):');
            sqlFiles.forEach((f, idx) => {
                console.log(`  [${idx + 1}] ${path.relative(ROOT_DIR, f)}`);
            });
        } else {
            console.log('\nTip: Place your .sql dump anywhere in the project or enter its full path below.');
        }

        const sqlInput = await ask('\nEnter SQL file path or number', sqlFiles.length > 0 ? '1' : defaultSql);
        let resolvedSqlPath;
        const asIndex = Number(sqlInput);
        if (
            Number.isInteger(asIndex) &&
            asIndex >= 1 &&
            asIndex <= sqlFiles.length &&
            !fs.existsSync(path.resolve(ROOT_DIR, sqlInput))
        ) {
            resolvedSqlPath = sqlFiles[asIndex - 1];
        } else {
            resolvedSqlPath = path.resolve(ROOT_DIR, sqlInput.replace(/^["']|["']$/g, ''));
        }

        console.log(`\nImporting ${resolvedSqlPath} into '${db.database}'...`);
        importSqlIntoDatabase(db, resolvedSqlPath);

        const runMig = await ask('\nRun pending Laravel migrations (`php artisan migrate`)? [Y/n]', 'Y');
        if (runMig.toLowerCase() !== 'n') {
            runArtisan(['migrate', '--force']);
        }

        runArtisan(['config:clear']);
        console.log('\n✓ Database imported successfully! Run `php artisan serve` to launch.\n');
    } finally {
        prompter.close();
    }
}

main().catch((err) => {
    console.error(`\n✗ Error: ${err.message}\n`);
    process.exit(1);
});
