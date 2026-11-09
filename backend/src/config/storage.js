const path = require('node:path');
const fs = require('node:fs');
const legacyRoot = path.resolve(__dirname, '../../uploads');
const uploadsRoot = path.resolve(process.env.UPLOADS_ROOT || legacyRoot);
function privatePath(name) {
  const directory = path.join(uploadsRoot, 'private');
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  return path.join(directory, name);
}
module.exports = { uploadsRoot, legacyRoot, privatePath };
