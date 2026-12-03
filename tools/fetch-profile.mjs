/* App Store Connect から App Store 用プロビジョニングプロファイルを取り出す。
 *
 * CI で使う: 署名用 .p8 があれば、プロファイルの base64 シークレットを用意しなくても
 * App Store Connect の API から直接ダウンロードできる（パスワPASSWORD もファイルも不要）。
 *
 *   node tools/fetch-profile.mjs --key <AuthKey_XXX.p8> --key-id <KEY_ID> \
 *        --issuer <ISSUER_ID> --name "MojiRitori App Store" --out <profile.mobileprovision>
 *
 * 見つからないときは終了コード 1。標準出力に UUID と名前を出す。
 */
import crypto from 'node:crypto';
import fs from 'node:fs';

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const keyPath = arg('key');
const keyId = arg('key-id');
const issuer = arg('issuer');
const name = arg('name', 'MojiRitori App Store');
const out = arg('out');

if (!keyPath || !keyId || !issuer || !out) {
  console.error('usage: node tools/fetch-profile.mjs --key <p8> --key-id <id> --issuer <id> --out <file> [--name <profile name>]');
  process.exit(2);
}

const pem = fs.readFileSync(keyPath, 'utf8');
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const header = b64({ alg: 'ES256', kid: keyId, typ: 'JWT' });
const payload = b64({ iss: issuer, iat: now, exp: now + 600, aud: 'appstoreconnect-v1' });
const data = `${header}.${payload}`;
const sig = crypto.sign('sha256', Buffer.from(data), { key: pem, dsaEncoding: 'ieee-p1363' }).toString('base64url');
const token = `${data}.${sig}`;

const res = await fetch(
  `https://api.appstoreconnect.apple.com/v1/profiles?filter[name]=${encodeURIComponent(name)}&limit=10`,
  { headers: { Authorization: `Bearer ${token}` } },
);
if (!res.ok) {
  console.error('App Store Connect answered ' + res.status + ': ' + (await res.text()).slice(0, 300));
  process.exit(1);
}
const body = await res.json();
const profile = (body.data || []).find((p) => p.attributes.profileType === 'IOS_APP_STORE') || (body.data || [])[0];
if (!profile) {
  console.error('no provisioning profile named "' + name + '" in this team');
  process.exit(1);
}
const content = profile.attributes.profileContent;
if (!content) {
  console.error('profile ' + profile.id + ' has no content');
  process.exit(1);
}
fs.writeFileSync(out, Buffer.from(content, 'base64'));
console.log('PROFILE_NAME=' + profile.attributes.name);
console.log('PROFILE_UUID=' + profile.attributes.uuid);
console.log('wrote ' + out + ' (' + fs.statSync(out).size + ' bytes)');
