#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const USAGE = `Usage: npm run clips -- <command> [options]

Commands:
  list [--json] [--limit N]   List finished clips with absolute file paths
  latest [--json]             Print the absolute path of the newest finished clip

Environment:
  DATA_DIR                     Muse Video data directory (default: ./data)
`;

function parseArgs(argv) {
  const args = [...argv];
  const command = args.shift() ?? 'list';
  const flags = { json: false, limit: 20 };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--json') flags.json = true;
    else if (arg === '--limit') {
      const value = Number(args[index + 1]);
      index += 1;
      if (Number.isInteger(value) && value > 0) flags.limit = value;
    } else if (arg === '--help' || arg === '-h') {
      return { command: 'help', flags };
    }
  }
  return { command, flags };
}

function resolveDataDir() {
  const raw = process.env.DATA_DIR;
  return path.resolve(raw || path.join(process.cwd(), 'data'));
}

function readClips(limit) {
  const dataDir = resolveDataDir();
  const dbPath = path.join(dataDir, 'muse.db');
  if (!fs.existsSync(dbPath)) {
    throw new Error(`No Muse Video database found at ${dbPath}. Start the app once so it can create data/muse.db.`);
  }
  const db = new DatabaseSync(dbPath);
  let rows;
  try {
    rows = db
      .prepare(
        `SELECT id, provider, model, mode, prompt, aspect_ratio, duration_seconds, resolution,
                estimated_cost_usd, created_at, completed_at, video_path, export_path
         FROM generations
         WHERE status = 'succeeded' AND (video_path IS NOT NULL OR export_path IS NOT NULL)
         ORDER BY COALESCE(completed_at, created_at) DESC
         LIMIT ?`,
      )
      .all(limit);
  } finally {
    db.close();
  }

  return rows
    .map((row) => {
      const absolute = row.export_path ? path.resolve(row.export_path) : path.resolve(dataDir, row.video_path);
      let bytes = null;
      try {
        bytes = fs.statSync(absolute).size;
      } catch {
        bytes = null;
      }
      return {
        id: row.id,
        provider: row.provider,
        model: row.model,
        mode: row.mode,
        prompt: row.prompt,
        aspectRatio: row.aspect_ratio,
        durationSeconds: row.duration_seconds,
        resolution: row.resolution,
        estimatedCostUsd: row.estimated_cost_usd,
        createdAt: row.created_at,
        completedAt: row.completed_at,
        exported: Boolean(row.export_path),
        exists: bytes !== null,
        bytes,
        path: absolute,
      };
    })
    .filter((clip) => clip.exists);
}

function truncate(text, max) {
  const single = String(text).replace(/\s+/g, ' ').trim();
  return single.length > max ? `${single.slice(0, max - 1)}…` : single;
}

function main() {
  const { command, flags } = parseArgs(process.argv.slice(2));
  if (command === 'help' || command === '--help' || command === '-h') {
    process.stdout.write(USAGE);
    return 0;
  }

  if (command === 'latest') {
    const [newest] = readClips(1);
    if (!newest) {
      process.stderr.write('No finished clips found.\n');
      return 1;
    }
    process.stdout.write(flags.json ? `${JSON.stringify(newest, null, 2)}\n` : `${newest.path}\n`);
    return 0;
  }

  if (command === 'list') {
    const clips = readClips(flags.limit);
    if (flags.json) {
      process.stdout.write(`${JSON.stringify(clips, null, 2)}\n`);
      return 0;
    }
    if (clips.length === 0) {
      process.stdout.write('No finished clips found.\n');
      return 0;
    }
    for (const clip of clips) {
      const size = clip.bytes === null ? '?' : `${(clip.bytes / (1024 * 1024)).toFixed(1)}MB`;
      process.stdout.write(
        `${clip.completedAt ?? clip.createdAt}  ${clip.provider.padEnd(7)}  ${clip.durationSeconds}s ${clip.resolution.padEnd(5)}  ${size.padStart(6)}  ${clip.path}\n    ${truncate(clip.prompt, 90)}\n`,
      );
    }
    return 0;
  }

  process.stderr.write(`Unknown command: ${command}\n\n${USAGE}`);
  return 2;
}

try {
  process.exitCode = main();
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : 'Unexpected error'}\n`);
  process.exitCode = 1;
}
