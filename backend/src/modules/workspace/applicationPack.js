const { readStoredFile } = require("../../security/privateFiles");
const { zip } = require("../../utils/zip");

function submissionSnapshot(context) {
  const {
    application: app,
    student,
    qualifications,
    englishAttempts,
    documents,
    reviews,
    requirements,
    intake,
  } = context;
  return {
    application: Object.fromEntries(
      [
        "id",
        "referenceNo",
        "studentId",
        "universityId",
        "program",
        "programmeId",
        "campus",
        "campusId",
        "intake",
        "intakeId",
        "intakeYear",
        "country",
        "qualificationIds",
        "englishAttemptIds",
        "requirementVersionId",
      ].map((key) => [key, app[key]]),
    ),
    student,
    qualifications,
    englishAttempts,
    documents,
    reviews,
    requirements,
    intake,
  };
}

async function applicationPack(record, documents) {
  if (documents.length > 100)
    throw {
      statusCode: 413,
      message:
        "Export up to 100 documents per pack. Download additional documents individually.",
    };
  const files = [
    {
      name: "application.json",
      bytes: Buffer.from(JSON.stringify(record, null, 2)),
    },
  ];
  let size = files[0].bytes.length;
  for (const doc of documents) {
    const bytes = await readStoredFile(doc);
    size += bytes.length;
    if (size > 100 * 1024 * 1024)
      throw {
        statusCode: 413,
        message:
          "Application pack exceeds 100 MB. Download large documents individually.",
      };
    files.push({
      name: `documents/${doc.id}-${String(doc.originalName || "document").replace(/[^a-zA-Z0-9._-]/g, "_")}`,
      bytes,
    });
  }
  return zip(files);
}

module.exports = { submissionSnapshot, applicationPack };
