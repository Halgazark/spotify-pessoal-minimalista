// O movimento do Modo CD no WebKit (o motor do Safari) ou no Firefox. node tests/motor.mjs webkit
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const which = process.argv[2] || 'webkit';
console.log(spawnSync('npx', ['--prefix', '/tmp/pw', 'playwright', 'install', '--with-deps', which], { encoding: 'utf8' }).status);
if (which !== 'webkit') console.log(spawnSync('sudo apt-get install -y -q pulseaudio pulseaudio-utils >/dev/null 2>&1; pulseaudio --start --exit-idle-time=-1; sleep 1; pactl load-module module-null-sink sink_name=mudo; pactl set-default-sink mudo', { shell: true, encoding: 'utf8' }).status);
const src = fs.readFileSync(new URL('./navegador.mjs', import.meta.url), 'utf8');
fs.writeFileSync(new URL('./rev-nav2.mjs', import.meta.url), src.replace('pw.chromium.launch({', `pw.${which}.launch({`).replace("args: ['--autoplay-policy=no-user-gesture-required', ...args]", which === 'firefox' ? "firefoxUserPrefs: { 'media.autoplay.default': 0 }" : 'args: []'));
const mov = fs.readFileSync(new URL('./movimento.mjs', import.meta.url), 'utf8');
fs.writeFileSync(new URL('./movimento2.mjs', import.meta.url), mov.replace("'./navegador.mjs'", "'./rev-nav2.mjs'").replace("{ ...t.devices[PHONE], viewport: { width: 390, height: 844 } }", "{ hasTouch: true, viewport: { width: 390, height: 844 } }").replace('await start()', 'await start({ expected: /./ })'));
const r = spawnSync('node', [new URL('./movimento2.mjs', import.meta.url).pathname], { encoding: 'utf8', timeout: 600000 });
console.log('MOTOR ' + which + '\n' + r.stdout.split('\n').map((l) => l.slice(0, 700)).join('\n') + r.stderr.slice(0, 1500));
