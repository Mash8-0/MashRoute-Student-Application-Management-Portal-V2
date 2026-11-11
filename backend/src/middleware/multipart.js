const fs = require('node:fs');
const multer = require('multer');

function diskStorage(options) {
  const storage = multer.diskStorage(options);
  const handleFile = storage._handleFile.bind(storage);
  storage._handleFile = (req, file, callback) => {
    handleFile(req, file, (error, info) => {
      if (!error || !file.path) return callback(error, info);
      // Multer can discard a failed file before its request cleanup sees it.
      // DiskStorage's pipeline has closed the stream before this callback;
      // remove only that failed file, including truncated multipart bodies.
      fs.unlink(file.path, cleanupError => {
        // The request abort handler may already have removed the same file.
        if (cleanupError && cleanupError.code !== 'ENOENT') {
          cleanupError.cause = error;
          return callback(cleanupError);
        }
        callback(error, info);
      });
    });
  };
  return storage;
}

function multipart(options) {
  if (options?.dest && !options.storage) {
    return multer({ ...options, storage: diskStorage({ destination: options.dest }) });
  }
  return multer(options);
}

module.exports = Object.assign(multipart, multer, { diskStorage });
