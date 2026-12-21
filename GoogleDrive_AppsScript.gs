// =====================================================================
// GOOGLE APPS SCRIPT — KẾT NỐI GOOGLE DRIVE CHO TVGS 94 LÒ ĐÚC
// Hướng dẫn cài đặt (chỉ làm 1 lần duy nhất, mất 2 phút):
// 1. Truy cập https://script.google.com → bấm "Dự án mới" (New project).
// 2. Xóa hết code mẫu, dán toàn bộ nội dung file này vào rồi bấm Lưu (Ctrl+S).
// 3. Bấm "Triển khai" (Deploy) → "Tùy chọn triển khai mới" (New deployment).
// 4. Chọn loại "Ứng dụng web" (Web app):
//    - Thực thi dưới dạng (Execute as): Tôi (Me)
//    - Ai có quyền truy cập (Who has access): Bất kỳ ai (Anyone)
// 5. Bấm "Triển khai" → cấp quyền truy cập Google Drive → copy đường link Web App (/exec)
//    và dán vào mục "☁️ Kết nối Google Drive" trên trang web TVGS 94 Lò Đúc!
// =====================================================================

const ROOT_FOLDER_NAME = 'TVGS_94_Lo_Duc_Files';

function getOrCreateFolder(parent, name) {
  const iter = parent.getFoldersByName(name);
  if (iter.hasNext()) return iter.next();
  return parent.createFolder(name);
}

function getTargetFolder(subFolderName) {
  const root = getOrCreateFolder(DriveApp, ROOT_FOLDER_NAME);
  if (!subFolderName) return root;
  return getOrCreateFolder(root, subFolderName);
}

function doGet() {
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, message: 'TVGS 94 Lo Duc Google Drive Bridge is running!' }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = body.action || 'upload';

    if (action === 'ping') {
      const root = getTargetFolder('');
      return jsonResponse({ ok: true, folderName: root.getName(), folderUrl: root.getUrl() });
    }

    if (action === 'backup') {
      const folder = getTargetFolder('Backup');
      const fileName = body.fileName || ('Backup_TVGS_94LoDuc_' + new Date().toISOString().slice(0, 10) + '.json');
      const content = typeof body.content === 'string' ? body.content : JSON.stringify(body.content || {}, null, 2);
      const blob = Utilities.newBlob(content, 'application/json', fileName);
      const file = folder.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      return jsonResponse({
        ok: true,
        fileId: file.getId(),
        name: file.getName(),
        driveUrl: file.getUrl(),
        folderUrl: folder.getUrl()
      });
    }

    // Mặc định: upload file / ảnh đính kèm (Nhật ký hoặc Công văn)
    const subFolder = body.folder || 'Khac';
    const folder = getTargetFolder(subFolder);
    const fileName = body.fileName || ('TVGS_' + Date.now());
    const mimeType = body.mimeType || 'application/octet-stream';
    const base64Data = body.base64 || '';

    if (!base64Data) {
      return jsonResponse({ ok: false, error: 'Thiếu dữ liệu file base64.' });
    }

    const bytes = Utilities.base64Decode(base64Data);
    const blob = Utilities.newBlob(bytes, mimeType, fileName);
    const file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    const fileId = file.getId();

    return jsonResponse({
      ok: true,
      fileId: fileId,
      name: file.getName(),
      mimeType: mimeType,
      driveUrl: 'https://drive.google.com/file/d/' + fileId + '/view',
      previewUrl: 'https://drive.google.com/file/d/' + fileId + '/preview',
      thumbUrl: 'https://lh3.googleusercontent.com/d/' + fileId + '=w1200',
      downloadUrl: 'https://drive.google.com/uc?export=download&id=' + fileId
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
