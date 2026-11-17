import fs from 'fs';
import path from 'path';

export function isServerlessReadOnlyEnv(): boolean {
  return Boolean(
    process.env.VERCEL ||
    process.env.VERCEL_ENV ||
    process.env.NOW_REGION ||
    process.env.AWS_LAMBDA_FUNCTION_NAME
  );
}

const SERVERLESS_DATA_DIR = path.join('/tmp', 'proficio_cred_data');

function ensureDir(dirPath: string): void {
  try {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  } catch {
    // Non-fatal if directory creation is unavailable
  }
}

export function getWritableDataPath(filename: string): string {
  const cleanName = path.basename(filename);
  if (isServerlessReadOnlyEnv()) {
    ensureDir(SERVERLESS_DATA_DIR);
    return path.join(SERVERLESS_DATA_DIR, cleanName);
  }
  return path.join(process.cwd(), cleanName);
}

export function getReadableDataPath(filename: string): string {
  const cleanName = path.basename(filename);
  if (isServerlessReadOnlyEnv()) {
    const tmpPath = path.join(SERVERLESS_DATA_DIR, cleanName);
    if (fs.existsSync(tmpPath)) {
      return tmpPath;
    }
    const bundledPath = path.join(process.cwd(), cleanName);
    if (fs.existsSync(bundledPath)) {
      return bundledPath;
    }
    return tmpPath;
  }
  return path.join(process.cwd(), cleanName);
}

export function getBundledAssetPath(...segments: string[]): string {
  const cwdCandidate = path.join(process.cwd(), ...segments);
  if (fs.existsSync(cwdCandidate)) {
    return cwdCandidate;
  }
  if (typeof __dirname !== 'undefined') {
    const dirCandidate = path.join(__dirname, '..', ...segments);
    if (fs.existsSync(dirCandidate)) {
      return dirCandidate;
    }
  }
  return cwdCandidate;
}
