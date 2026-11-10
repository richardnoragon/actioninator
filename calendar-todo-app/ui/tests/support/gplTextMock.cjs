// Match Vite's ?raw import in Jest while testing the actual bundled license text.
module.exports = require('node:fs').readFileSync(
  require('node:path').join(__dirname, '../../src/help/gpl-3.0.txt'), 'utf8'
);
