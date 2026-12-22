import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const SEMVER_RE = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function writeText(relPath, content) {
  fs.writeFileSync(path.join(ROOT, relPath), content, 'utf8');
}

function replaceOnce(source, pattern, replacement, label) {
  if (!pattern.test(source)) {
    throw new Error(`[sync-version] ${label}에서 버전 패턴을 찾지 못했습니다.`);
  }
  return source.replace(pattern, replacement);
}

function formatBadgeText(version, codename) {
  const trimmed = (codename || '').trim();
  return trimmed ? `v${version} ${trimmed}` : `v${version}`;
}

function formatBadgeEncoded(version, codename) {
  return encodeURIComponent(formatBadgeText(version, codename));
}

function main() {
  const args = process.argv.slice(2);
  const checkOnly = args.includes('--check');
  const positional = args.filter((arg) => !arg.startsWith('--'));

  const versionJsonRaw = readText('version.json');
  const versionData = JSON.parse(versionJsonRaw);

  if (positional.length > 0) {
    if (checkOnly) {
      console.error('--check 옵션은 새 버전 인자와 함께 사용할 수 없습니다.');
      process.exit(1);
    }
    const nextVersion = positional[0].replace(/^v/i, '');
    if (!SEMVER_RE.test(nextVersion)) {
      console.error(`올바른 버전 형식이 아닙니다: "${positional[0]}" (예: 1.1.2)`);
      process.exit(1);
    }
    versionData.version = nextVersion;
    if (positional[1] !== undefined) {
      versionData.codename = positional[1];
    }
    const eol = versionJsonRaw.includes('\r\n') ? '\r\n' : '\n';
    const nextRaw = JSON.stringify(versionData, null, 2).replace(/\n/g, eol);
    writeText('version.json', versionJsonRaw.endsWith('\n') ? nextRaw + eol : nextRaw);
    console.log(
      `[updated] version.json -> ${formatBadgeText(versionData.version, versionData.codename)}`,
    );
  }

  const version = String(versionData.version || '').trim();
  const codename = String(versionData.codename || '').trim();
  if (!SEMVER_RE.test(version)) {
    console.error(`version.json의 version 값이 올바르지 않습니다: "${version}"`);
    process.exit(1);
  }

  const targets = [
    {
      file: 'app.json',
      update(text) {
        return replaceOnce(
          text,
          /("slug":\s*"meoreoseo",\r?\n\s*"version":\s*")[^"]+(")/,
          `$1${version}$2`,
          'app.json',
        );
      },
    },
    {
      file: 'package.json',
      update(text) {
        return replaceOnce(
          text,
          /("name":\s*"meoreoseo",\r?\n\s*"version":\s*")[^"]+(")/,
          `$1${version}$2`,
          'package.json',
        );
      },
    },
    {
      file: 'package-lock.json',
      update(text) {
        let next = replaceOnce(
          text,
          /(\{\r?\n\s*"name":\s*"meoreoseo",\r?\n\s*"version":\s*")[^"]+(")/,
          `$1${version}$2`,
          'package-lock.json (root)',
        );
        next = replaceOnce(
          next,
          /("":\s*\{\r?\n\s*"name":\s*"meoreoseo",\r?\n\s*"version":\s*")[^"]+(")/,
          `$1${version}$2`,
          'package-lock.json (packages[""])',
        );
        return next;
      },
    },
    {
      file: 'README.md',
      update(text) {
        const badgeText = formatBadgeText(version, codename);
        const badgeEncoded = formatBadgeEncoded(version, codename);
        return replaceOnce(
          text,
          /(<img\s+src="https:\/\/img\.shields\.io\/badge\/version-)[^-]+(-111318\?style=for-the-badge"\s+alt=")[^"]+("\s*\/>)/,
          `$1${badgeEncoded}$2${badgeText}$3`,
          'README.md',
        );
      },
    },
  ];

  const changed = [];
  for (const target of targets) {
    const before = readText(target.file);
    const after = target.update(before);
    if (before !== after) {
      changed.push(target.file);
      if (!checkOnly) {
        writeText(target.file, after);
        console.log(`[updated] ${target.file}`);
      } else {
        console.error(`[out-of-sync] ${target.file}`);
      }
    }
  }

  if (checkOnly) {
    if (changed.length > 0) {
      console.error(
        `version.json (${formatBadgeText(version, codename)})과 다른 파일이 있습니다. "npm run version:sync"를 실행해 주세요.`,
      );
      process.exit(1);
    }
    console.log(`모든 버전 파일이 version.json (${formatBadgeText(version, codename)})과 일치합니다.`);
    return;
  }

  if (changed.length === 0) {
    console.log(`이미 모든 파일이 ${formatBadgeText(version, codename)}으로 동기화되어 있습니다.`);
  } else {
    console.log(
      `총 ${changed.length}개 파일을 ${formatBadgeText(version, codename)}으로 동기화했습니다.`,
    );
  }
}

main();
