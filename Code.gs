/**
 * Greenfield Signatory Form Portal — Google Drive Auto-Sync Backend
 * Project 1005312 — EPC WORKS FOR RSGP AT RSHT 2 FOR H&G
 *
 * Automatically creates:
 *   Google Drive / Greenfield Signatory Vault /
 *     ├── signatory_records.json
 *     ├── WISON / (JP, PA, AA, PI, Permit Coordinator)
 *     ├── APS / (JP, PA, AA, PI, Permit Coordinator)
 *     └── <Subcontractor> / (JP, PA, AA, PI, Permit Coordinator)
 */

const ROOT_FOLDER_NAME = 'Greenfield Signatory Vault';
const INDEX_FILE_NAME = 'signatory_records.json';

function getOrCreateFolder_(parent, name) {
  const cleanName = String(name || 'General').trim() || 'General';
  const it = parent.getFoldersByName(cleanName);
  return it.hasNext() ? it.next() : parent.createFolder(cleanName);
}

function getRootFolder_() {
  const it = DriveApp.getFoldersByName(ROOT_FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(ROOT_FOLDER_NAME);
}

function readIndex_(root) {
  const it = root.getFilesByName(INDEX_FILE_NAME);
  if (!it.hasNext()) return { subcontractors: [], records: [], updatedAt: null };
  try {
    return JSON.parse(it.next().getBlob().getDataAsString());
  } catch (err) {
    return { subcontractors: [], records: [], updatedAt: null };
  }
}

function writeIndex_(root, payload) {
  const it = root.getFilesByName(INDEX_FILE_NAME);
  const content = JSON.stringify(payload, null, 2);
  if (it.hasNext()) {
    it.next().setContent(content);
  } else {
    root.createFile(INDEX_FILE_NAME, content, MimeType.PLAIN_TEXT);
  }
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    const root = getRootFolder_();
    const action = (e && e.parameter && e.parameter.action) || 'sync';

    if (action === 'ping') {
      return jsonOut_({ ok: true, folder: ROOT_FOLDER_NAME, folderUrl: root.getUrl() });
    }

    if (action === 'getPdf' && e.parameter.fileId) {
      const file = DriveApp.getFileById(e.parameter.fileId);
      return jsonOut_({
        ok: true,
        fileName: file.getName(),
        base64: Utilities.base64Encode(file.getBlob().getBytes())
      });
    }

    return jsonOut_({
      ok: true,
      folderUrl: root.getUrl(),
      data: readIndex_(root)
    });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    const root = getRootFolder_();
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    if (body.action === 'uploadPdf') {
      const subFolder = getOrCreateFolder_(root, body.subcontractor || 'WISON');
      const roleFolder = getOrCreateFolder_(subFolder, body.signatoryRole || 'JP');
      const bytes = Utilities.base64Decode(body.pdfBase64 || '');
      const fileName = body.fileName || 'Signatory_Form.pdf';
      const blob = Utilities.newBlob(bytes, 'application/pdf', fileName);

      // Replace existing file with same name in same role folder to avoid duplicates
      const existing = roleFolder.getFilesByName(fileName);
      while (existing.hasNext()) {
        existing.next().setTrashed(true);
      }

      const file = roleFolder.createFile(blob);
      return jsonOut_({
        ok: true,
        driveFileId: file.getId(),
        driveUrl: file.getUrl()
      });
    }

    if (body.action === 'deletePdf' && body.fileId) {
      try {
        DriveApp.getFileById(body.fileId).setTrashed(true);
      } catch (ignore) {}
      return jsonOut_({ ok: true });
    }

    if (body.action === 'saveIndex') {
      writeIndex_(root, {
        subcontractors: body.subcontractors || [],
        records: body.records || [],
        updatedAt: new Date().toISOString()
      });
      return jsonOut_({ ok: true, folderUrl: root.getUrl() });
    }

    return jsonOut_({ ok: false, error: 'Unknown action: ' + body.action });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  }
}
