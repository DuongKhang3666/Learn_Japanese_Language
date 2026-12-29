// Build APK trên máy: npm run apk → apk/nihongo-v<phiên bản>.apk
// Cần Android SDK và JDK 21 (JDK 25 không chạy được với Gradle của dự án). Đặt JAVA_HOME, ANDROID_HOME nếu máy cài ở chỗ khác.
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const jdks = 'C:/Program Files/Android/openjdk';
const jdk21 = existsSync(jdks) ? readdirSync(jdks).find((d) => d.startsWith('jdk-21')) : undefined;
const env = {
  ...process.env,
  JAVA_HOME: process.env.JAVA_HOME || (jdk21 && join(jdks, jdk21)),
  ANDROID_HOME: process.env.ANDROID_HOME || join(homedir(), 'AppData/Local/Android/Sdk'),
};
if (!env.JAVA_HOME) throw new Error('Chưa thấy JDK 21, hãy đặt JAVA_HOME.');
const run = (cmd, cwd = '.') => execSync(cmd, { cwd, env, stdio: 'inherit' });

run('npm run build');
run('npx cap sync android');
run(process.platform === 'win32' ? '.\\gradlew.bat :app:assembleRelease --console=plain -q' : './gradlew :app:assembleRelease --console=plain -q', 'android');

mkdirSync('apk', { recursive: true });
const out = `apk/nihongo-v${version}.apk`;
copyFileSync('android/app/build/outputs/apk/release/app-release.apk', out);
console.log(`${out} (${(statSync(out).size / 1048576).toFixed(1)} MB)`);
