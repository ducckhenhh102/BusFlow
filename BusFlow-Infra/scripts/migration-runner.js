#!/usr/bin/env node
'use strict';

/**
 * QA-036 / QA-039: Shared production-safe migration runner.
 * - Reads DATABASE_URL strictly from environment (NEVER from CLI arguments, NEVER logged).
 * - Holds a real PostgreSQL session advisory lock on a live pg.Client for the exact lifetime
 *   of preflight -> prisma migrate deploy -> backfill (ZERO pg_sleep(600), ZERO orphan locks).
 * - Explicitly unlocks (pg_advisory_unlock) and closes the DB connection in finally and on SIGINT/SIGTERM.
 */

const fs = require('fs');
const { spawnSync } = require('child_process');
let Client;
try {
  ({ Client } = require('pg'));
} catch {
  ({ Client } = require('/app/node_modules/pg'));
}

function sanitizeMessage(msg) {
  return String(msg || '').replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, 'postgresql://***REDACTED***');
}

function parseArgs(argv) {
  const opts = {
    runMigrate: false,
    runBackfill: false,
    preflightPath: '/scripts/preflight.sql',
    backfillPath: '/scripts/backfill-reschedule-binding.sql',
    lockKey: Number(process.env.LOCK_KEY || '847291042'),
    lockHoldSeconds: Number(process.env.LOCK_HOLD_SECONDS || '0'),
  };
  for (let i = 2; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--run-migrate') opts.runMigrate = true;
    else if (a === '--run-backfill') opts.runBackfill = true;
    else if (a === '--preflight' && argv[i + 1]) opts.preflightPath = argv[++i];
    else if (a === '--backfill' && argv[i + 1]) opts.backfillPath = argv[++i];
    else {
      console.error(`Unknown argument: ${a}`);
      process.exit(2);
    }
  }
  return opts;
}

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const opts = parseArgs(process.argv);
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('ERROR: DATABASE_URL environment variable is required.');
    process.exit(2);
  }
  if (!Number.isInteger(opts.lockKey)) {
    console.error('ERROR: LOCK_KEY must be a valid integer.');
    process.exit(2);
  }

  const client = new Client({
    connectionString: databaseUrl,
    application_name: 'busflow-migration-runner',
  });

  let lockAcquired = false;
  let lockLost = false;
  let shuttingDown = false;

  client.on('error', (err) => {
    lockLost = true;
    console.error(`ERROR: Migration lock session error: ${sanitizeMessage(err.message)}`);
  });
  client.on('end', () => {
    if (!shuttingDown && lockAcquired) {
      lockLost = true;
    }
  });

  const releaseAndExit = async (signal, code) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.error(`[Signal] Received ${signal}; releasing migration advisory lock...`);
    try {
      if (lockAcquired && !lockLost) {
        await client.query('SELECT pg_advisory_unlock($1)', [opts.lockKey]);
        lockAcquired = false;
      }
    } catch {
      // Connection teardown below also releases session advisory lock on server
    }
    try {
      await client.end();
    } catch {
      // ignore
    }
    process.exit(code);
  };

  process.on('SIGINT', () => { void releaseAndExit('SIGINT', 130); });
  process.on('SIGTERM', () => { void releaseAndExit('SIGTERM', 143); });

  try {
    await client.connect();

    // 1) Verify connected DB identity without logging credentials
    const dbRes = await client.query('SELECT current_database() AS db');
    const connectedDb = dbRes.rows[0] && dbRes.rows[0].db ? String(dbRes.rows[0].db) : '';
    if (!connectedDb) {
      throw new Error('Failed to verify connected PostgreSQL database.');
    }
    console.log(`[Target] Connected to PostgreSQL database='${connectedDb}'`);

    const expectedDb = process.env.EXPECTED_DB_NAME || '';
    if (expectedDb && connectedDb !== expectedDb) {
      throw new Error(`Target database mismatch: connected='${connectedDb}', expected='${expectedDb}'.`);
    }

    // 2) Acquire PostgreSQL session advisory lock and verify database boolean response
    const lockRes = await client.query('SELECT pg_try_advisory_lock($1) AS acquired', [opts.lockKey]);
    if (!lockRes.rows[0] || lockRes.rows[0].acquired !== true) {
      throw new Error(
        `MIGRATION_LOCK_BUSY: Another migration runner currently holds advisory lock ${opts.lockKey}.`,
      );
    }
    lockAcquired = true;
    console.log(`[Lock] Acquired PostgreSQL advisory lock ${opts.lockKey}`);

    if (opts.lockHoldSeconds > 0) {
      await sleep(opts.lockHoldSeconds * 1000);
    }

    if (lockLost) {
      throw new Error('MIGRATION_LOCK_LOST: Lock-holding PostgreSQL session was disconnected.');
    }

    // 3) Run read-only preflight SQL
    console.log(`[Preflight] Inspecting database '${connectedDb}' for migration blockers...`);
    const preflightSql = fs.readFileSync(opts.preflightPath, 'utf8');
    const preflightRes = await client.query(preflightSql);
    const blockers = [];
    let isFresh = false;
    const blockingChecks = new Set([
      'NEGATIVE_LOYALTY_POINTS',
      'DUPLICATE_ACTIVE_DOI_SOAT_REFUND',
      'DUPLICATE_ACTIVE_REQUEST_REFUND',
    ]);

    for (const row of preflightRes.rows) {
      const name = String(row.check_name || '').trim();
      const cnt = Number(row.anomaly_count || 0);
      console.log(`PREFLIGHT:${name}=${cnt}`);
      if (name === 'FRESH_INSTALL' && cnt === 1) {
        isFresh = true;
      }
      if (blockingChecks.has(name) && cnt > 0) {
        blockers.push(`${name}=${cnt}`);
      }
    }

    if (blockers.length > 0) {
      throw new Error(
        `PREFLIGHT_BLOCKED: Resolve data anomalies before running prisma migrate deploy: ${blockers.join(', ')}`,
      );
    }
    if (isFresh) {
      console.log('[Preflight] Fresh database detected (no existing business tables). Proceeding safely.');
    }

    // 4) Run Prisma migrate deploy while holding advisory lock (env inherited, zero secrets in argv)
    if (opts.runMigrate) {
      if (lockLost) {
        throw new Error('MIGRATION_LOCK_LOST: Refusing to run prisma migrate deploy without active lock.');
      }
      console.log(`[Migrate] Running prisma migrate deploy against '${connectedDb}'...`);
      const mig = spawnSync('npx', ['prisma', 'migrate', 'deploy'], {
        stdio: 'inherit',
        env: {
          ...process.env,
          DATABASE_READ_URL: process.env.DATABASE_READ_URL || databaseUrl,
          NPM_CONFIG_UPDATE_NOTIFIER: 'false',
        },
      });
      if (mig.error) {
        throw new Error(`Failed to execute prisma migrate deploy: ${sanitizeMessage(mig.error.message)}`);
      }
      if (mig.status !== 0) {
        throw new Error(`prisma migrate deploy failed with exit code ${mig.status}`);
      }
    }

    // 5) Run safe idempotent backfill while still holding advisory lock
    if (opts.runBackfill) {
      if (lockLost) {
        throw new Error('MIGRATION_LOCK_LOST: Refusing to run backfill without active lock.');
      }
      console.log(`[Backfill] Running safe idempotent reschedule binding backfill on '${connectedDb}'...`);
      const backfillSql = fs.readFileSync(opts.backfillPath, 'utf8');
      const backfillRes = await client.query(backfillSql);
      const resultList = Array.isArray(backfillRes) ? backfillRes : [backfillRes];
      const lastSelect = resultList[resultList.length - 1];
      if (lastSelect && Array.isArray(lastSelect.rows)) {
        for (const r of lastSelect.rows) {
          console.log(`BACKFILL:${JSON.stringify(r)}`);
        }
      }
    }

    console.log('MIGRATION_WORKFLOW=PASS');
  } catch (err) {
    console.error(`ERROR: ${sanitizeMessage(err && err.message ? err.message : err)}`);
    process.exitCode = 1;
  } finally {
    shuttingDown = true;
    try {
      if (lockAcquired && !lockLost) {
        await client.query('SELECT pg_advisory_unlock($1)', [opts.lockKey]);
        lockAcquired = false;
        console.log(`[Lock] Released PostgreSQL advisory lock ${opts.lockKey}`);
      }
    } catch {
      // Connection end below also releases session lock
    }
    try {
      await client.end();
    } catch {
      // ignore
    }
  }
}

void main();
