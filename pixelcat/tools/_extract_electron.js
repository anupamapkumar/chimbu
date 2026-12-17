const extract = require('extract-zip');
const fs = require('fs');
const path = require('path');
const zip = path.join(process.env.LOCALAPPDATA, 'electron', 'Cache', 'electron-v33.4.11-win32-x64.zip');
const dest = path.join(__dirname, '..', 'node_modules', 'electron', 'dist');
console.log('zip', zip, fs.existsSync(zip));
console.log('dest', dest);
extract(zip, { dir: dest }).then(() => {
  console.log('extracted', fs.existsSync(path.join(dest, 'electron.exe')));
  fs.writeFileSync(path.join(__dirname, '..', 'node_modules', 'electron', 'path.txt'), 'electron.exe');
}).catch((e) => {
  console.error('EXTRACT FAIL', e);
  process.exit(1);
});
