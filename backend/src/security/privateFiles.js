const path = require("path");
const fs = require("fs/promises");
const { getDriveClient } = require("../config/drive");
function driveId(value) {
  try {
    const url = new URL(value);
    if (!["drive.google.com", "www.googleapis.com"].includes(url.hostname))
      return null;
    return (
      url.searchParams.get("id") ||
      url.pathname.match(/\/d\/([\w-]+)/)?.[1] ||
      null
    );
  } catch {
    return null;
  }
}
async function readStoredFile(row) {
  const id = row.publicId || driveId(row.fileUrl);
  if (id) {
    const response = await getDriveClient().files.get(
      { fileId: id, alt: "media", supportsAllDrives: true },
      { responseType: "stream", timeout: 15000 },
    );
    const chunks = [];
    let size = 0;
    for await (const chunk of response.data) {
      size += chunk.length;
      if (size > 25 * 1024 * 1024) {
        response.data.destroy();
        throw {
          statusCode: 413,
          message: "Stored file exceeds the download limit",
        };
      }
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
  const value = String(row.fileUrl || "");
  let pathname = value;
  if (/^https?:/.test(value)) {
    const url = new URL(value);
    const allowed = [
      process.env.PUBLIC_API_URL,
      process.env.BACKEND_URL,
      "http://localhost:3001",
    ]
      .filter(Boolean)
      .map((v) => new URL(v).origin);
    if (!allowed.includes(url.origin))
      throw {
        statusCode: 422,
        message: "Legacy storage requires controlled migration",
      };
    pathname = url.pathname;
  }
  const root = path.resolve(__dirname, "../../uploads");
  if (!pathname.startsWith("/uploads/"))
    throw { statusCode: 404, message: "File unavailable" };
  const candidate = path.resolve(
    root,
    decodeURIComponent(pathname.slice("/uploads/".length)),
  );
  if (!candidate.startsWith(`${root}${path.sep}`))
    throw { statusCode: 403, message: "Invalid storage path" };
  const real = await fs.realpath(candidate);
  if (!real.startsWith(`${await fs.realpath(root)}${path.sep}`))
    throw { statusCode: 403, message: "Invalid storage path" };
  if ((await fs.stat(real)).size > 25 * 1024 * 1024)
    throw {
      statusCode: 413,
      message: "Stored file exceeds the download limit",
    };
  return fs.readFile(real);
}
module.exports = { readStoredFile, driveId };
