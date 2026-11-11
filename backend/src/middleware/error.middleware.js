const logger = require("../config/logger");

const errorMiddleware = (err, req, res, next) => {
  logger.error("Request failed", {
    method: req.method,
    code: err.code || err.statusCode || "INTERNAL_ERROR",
  });

  if (err.code === "LIMIT_FILE_SIZE")
    return res
      .status(413)
      .json({
        success: false,
        field: "file",
        message: "File exceeds the configured upload size limit",
      });

  if (err instanceof require("multer").MulterError)
    return res.status(400).json({
      success: false,
      code: err.code,
      ...(err.field ? { field: err.field } : {}),
      message: "Invalid upload fields or upload limits exceeded",
    });

  // Busboy's syntax errors have no status/code. Scope this exact allowlist to
  // multipart requests so filesystem/provider failures remain server errors.
  if (req.is("multipart/form-data") && [
    "Multipart: Boundary not found",
    "Unexpected end of form",
    "Unexpected end of file",
    "Malformed part header",
  ].includes(err.message))
    return res.status(400).json({
      success: false,
      code: "MALFORMED_MULTIPART",
      message: "The upload was incomplete or malformed. Please select the files and retry.",
    });

  // Prisma-specific errors
  if (err.code === "P2034") {
    return res
      .status(409)
      .json({
        success: false,
        message: "This record changed during your request. Refresh and retry.",
      });
  }
  if (err.code === "P2002") {
    return res.status(409).json({
      success: false,
      message: "A record with this value already exists",
      field: err.meta?.target?.[0],
    });
  }
  if (err.code === "P2025") {
    return res
      .status(404)
      .json({ success: false, message: "Record not found" });
  }
  if (err.code === "P2003") {
    return res
      .status(400)
      .json({ success: false, message: "Related record not found" });
  }

  const statusCode = err.statusCode || err.status || 500;
  const message =
    process.env.NODE_ENV === "production" && statusCode === 500
      ? "Internal server error"
      : err.message || "Something went wrong";

  const response = { success: false };
  if (err.errors) response.errors = err.errors;
  if (err.issues) response.issues = err.issues;
  if (err.field) response.field = err.field;
  if (err.code) response.code = err.code;
  response.message = message;

  res.status(statusCode).json(response);
};

module.exports = errorMiddleware;
