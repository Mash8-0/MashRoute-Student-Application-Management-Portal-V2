const fs = require("fs");
function validateFile(file) {
  if (!file?.path) throw { statusCode: 400, message: "File required" };
  const stat = fs.statSync(file.path);
  if (!stat.size || stat.size > 25 * 1024 * 1024)
    throw { statusCode: 400, message: "File must be between 1 byte and 25 MB" };
  const fd = fs.openSync(file.path, "r");
  const bytes = Buffer.alloc(12);
  try {
    fs.readSync(fd, bytes, 0, 12, 0);
  } finally {
    fs.closeSync(fd);
  }
  const signatures = {
    "application/pdf": () => bytes.subarray(0, 5).toString() === "%PDF-",
    "image/jpeg": () =>
      bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255,
    "image/png": () =>
      bytes
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    "image/webp": () =>
      bytes.subarray(0, 4).toString() === "RIFF" &&
      bytes.subarray(8, 12).toString() === "WEBP",
    "application/msword": () =>
      bytes
        .subarray(0, 8)
        .equals(Buffer.from([208, 207, 17, 224, 161, 177, 26, 225])),
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      () => bytes[0] === 80 && bytes[1] === 75,
  };
  if (!signatures[file.mimetype]?.())
    throw {
      statusCode: 400,
      message: "File contents do not match an allowed file type",
    };
}
module.exports = { validateFile };
