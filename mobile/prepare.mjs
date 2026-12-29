// Copies ../web into www and sets the server the phone app talks to.
//   node prepare.mjs http://192.168.1.5:8765
//   node prepare.mjs none      for the public download: no home address inside
// With no address, uses the public server in ../web/js/config.js, or else this computer's Wi-Fi address.
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';

function wifi() {
  const all = Object.entries(networkInterfaces()).flatMap(([name, list]) => list.filter((a) => a.family === 'IPv4' && !a.internal).map((a) => ({ name, ip: a.address })));
  const pick = all.find((a) => /wi-?fi|wlan/i.test(a.name)) || all.find((a) => /^(192\.168|10)\./.test(a.ip)) || all[0];
  return pick ? `http://${pick.ip}:8765` : '';
}

const server = process.argv[2] === 'none' ? '' : process.argv[2] || readFileSync('../web/js/config.js', 'utf8').match(/DEFAULT_SERVER = '(.*)'/)?.[1] || wifi();
rmSync('www', { recursive: true, force: true });
cpSync('../web', 'www', { recursive: true });
rmSync('www/js/package.json', { force: true });
rmSync('www/data/i18n/overrides.json', { force: true });
rmSync('www/sw.js', { force: true });
rmSync('www/site', { recursive: true, force: true });
writeFileSync('www/js/config.js', `export const DEFAULT_SERVER = ${JSON.stringify(server)};\n`);
console.log(`www is ready. The app will use ${server || '(no server)'}`);
