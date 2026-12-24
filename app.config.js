/* global __dirname */
const { execSync } = require('child_process');
const versionConfig = require('./version.json');

/**
 * 앱 설정의 대부분은 app.json 에 있다. 이 파일은 거기에 "지금 어떤 코드로 만들었는지"와
 * 디버그 전용 독립 패키지 설정을 덧붙인다.
 * 설정 화면의 "버전 정보" 칸이 buildInfo 값을 보여준다(src/components/version-info-card.tsx).
 *
 * - APP_VARIANT=debug (또는 EAS development 프로필):
 *   기존 정식 앱(com.meoreoseo.app / 멀어서)과 충돌·업데이트되지 않도록
 *   별도 패키지(com.meoreoseo.app.debug)와 이름(멀어서 (Debug))으로 독립 빌드된다.
 */

function git(command) {
  try {
    // 어느 폴더에서 실행하든 이 프로젝트 폴더의 git 기록을 읽는다.
    return execSync(`git ${command}`, { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return '';
  }
}

function buildInfo() {
  const fromServer = process.env.EAS_BUILD_GIT_COMMIT_HASH || process.env.VERCEL_GIT_COMMIT_SHA;
  const gitCommit = fromServer || git('rev-parse HEAD') || null;
  // 서버에서는 받은 코드 그대로 빌드하므로, 내 컴퓨터에서 만들 때만 "수정 중" 여부를 본다.
  const gitDirty = !fromServer && git('status --porcelain --untracked-files=no') !== '';
  // 로컬 빌드에서는 매번 바뀌는 현재 시각 대신 최근 커밋 시각을 써서 Gradle 에셋/패키징 캐시를 유지한다.
  const builtAt = fromServer
    ? new Date().toISOString()
    : git('show -s --format=%cI HEAD') || new Date().toISOString();
  return { gitCommit, gitDirty, builtAt };
}

module.exports = ({ config }) => {
  const isDebugVariant =
    process.env.APP_VARIANT === 'debug' ||
    process.env.EAS_BUILD_PROFILE === 'development';

  const basePackage = config.android?.package ?? 'com.meoreoseo.app';
  const baseBundleId = config.ios?.bundleIdentifier ?? basePackage;

  return {
    ...config,
    name: isDebugVariant ? `${config.name} (Debug)` : config.name,
    version: versionConfig.version,
    ios: {
      ...config.ios,
      bundleIdentifier: isDebugVariant ? `${baseBundleId}.debug` : baseBundleId,
    },
    android: {
      ...config.android,
      package: isDebugVariant ? `${basePackage}.debug` : basePackage,
    },
    extra: {
      ...config.extra,
      appVariant: isDebugVariant ? 'debug' : 'release',
      appVersionCodename: versionConfig.codename,
      buildInfo: buildInfo(),
    },
  };
};
