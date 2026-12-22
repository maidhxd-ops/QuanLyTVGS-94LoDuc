// Dữ liệu mẫu ban đầu cho Hệ thống Quản lý Nội bộ Đoàn TVGS - Dự án 94 Lò Đúc
const STORAGE_KEY = 'tvgs_94loduc_data_v6';

const ROLES = {
  truong_doan: {
    id: 'truong_doan',
    name: 'KS. Nguyễn Văn Mai',
    title: 'Tư vấn giám sát trưởng (Admin)',
    username: 'admin.mai',
    initials: 'NM',
    color: '#d97706',
    permissions: ['admin', 'view_all', 'create_diary', 'create_ncr', 'close_ncr', 'approve_qa', 'manage_staff', 'manage_users', 'manage_docs', 'export_report']
  },
  tvgs_vien: {
    id: 'tvgs_vien',
    name: 'KS. Trần Minh Tuấn',
    title: 'TVGS viên (Kết cấu)',
    username: 'tuan.kc',
    initials: 'TT',
    color: '#2563eb',
    permissions: ['view_all', 'create_diary', 'create_ncr', 'update_ncr', 'create_qa']
  },
  thu_ky: {
    id: 'thu_ky',
    name: 'CN. Phạm Thu Hà',
    title: 'Thư ký công trường',
    username: 'ha.thuky',
    initials: 'TH',
    color: '#059669',
    permissions: ['view_all', 'manage_staff', 'manage_docs', 'export_report', 'create_qa']
  }
};

const DEFAULT_DATA = {
  project: {
    name: 'Dự án Tổ hợp 94 Lò Đúc',
    code: 'TVGS-94LD',
    location: '94 Lò Đúc, Hai Bà Trưng, Hà Nội',
    progress: 0,
    phase: 'Đang cập nhật theo dữ liệu thực tế',
    driveScriptUrl: 'https://script.google.com/macros/s/AKfycby7OsQwCdgzv3YUMx37pnv7G_rQAEIk6tHx6IETfnGdPQtrQ_rzzULRO7iioqAD4_b9mQ/exec',
    driveFolderUrl: 'https://drive.google.com/drive/folders/13F-_LlVGjff6c8dXucpeMIJijeKKEIsv'
  },
  diaries: [],
  ncrs: [],
  qaItems: [],
  staff: [
    {
      id: 'NS-01',
      name: 'KS. Nguyễn Văn Mai',
      username: 'admin.mai',
      password: 'Tvgs@2026',
      accountRole: 'Admin',
      accountStatus: 'Đang hoạt động',
      role: 'Tư vấn giám sát trưởng',
      specialty: 'Quản trị hệ thống / Quản lý chung',
      zone: 'Toàn dự án 94 Lò Đúc',
      phone: '',
      attendance: 'Có mặt'
    }
  ],
  documents: [],
  generalRecommendations: [],
  contractVolumes: [],
  manpowerHistory: [],
  contractorSchedules: []
};

// Cấu hình Firebase Realtime Database (Dự án: web-94-lo-duc)
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyC_QbNsw1xdfE5ol2csVkuFEvJ8ZW9mdPA",
  authDomain: "web-94-lo-duc.firebaseapp.com",
  databaseURL: "https://web-94-lo-duc-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "web-94-lo-duc",
  storageBucket: "web-94-lo-duc.firebasestorage.app",
  messagingSenderId: "544712791768",
  appId: "1:544712791768:web:3e803885aac67fffcd29ad",
  measurementId: "G-YEKM0S77SJ"
};

let rtdbRef = null;
let isApplyingCloudUpdate = false;

function normalizeAppData(raw) {
  const base = JSON.parse(JSON.stringify(DEFAULT_DATA));
  if (!raw || typeof raw !== 'object') return base;
  return {
    project: raw.project ? { ...base.project, ...raw.project } : base.project,
    diaries: Array.isArray(raw.diaries) ? raw.diaries : [],
    ncrs: Array.isArray(raw.ncrs) ? raw.ncrs : [],
    qaItems: Array.isArray(raw.qaItems) ? raw.qaItems : [],
    staff: Array.isArray(raw.staff) && raw.staff.length > 0 ? raw.staff : base.staff,
    documents: Array.isArray(raw.documents) ? raw.documents : [],
    generalRecommendations: Array.isArray(raw.generalRecommendations) ? raw.generalRecommendations : [],
    contractVolumes: Array.isArray(raw.contractVolumes) ? raw.contractVolumes : [],
    manpowerHistory: Array.isArray(raw.manpowerHistory) ? raw.manpowerHistory : [],
    contractorSchedules: Array.isArray(raw.contractorSchedules) ? raw.contractorSchedules : []
  };
}

function updateCloudBadge(status, text) {
  const el = document.getElementById('cloudSyncBadge');
  if (!el) return;
  el.textContent = text;
  if (status === 'online') {
    el.style.background = '#ecfdf5';
    el.style.color = '#047857';
  } else if (status === 'syncing') {
    el.style.background = '#fffbeb';
    el.style.color = '#b45309';
  } else {
    el.style.background = '#fef2f2';
    el.style.color = '#b91c1c';
  }
}

function initFirebaseSync(onRemoteUpdate) {
  if (typeof firebase === 'undefined') {
    updateCloudBadge('offline', '⚪ Chế độ Offline');
    return;
  }
  try {
    if (!firebase.apps.length) {
      firebase.initializeApp(FIREBASE_CONFIG);
    }
    const db = firebase.database();
    rtdbRef = db.ref('tvgs_projects/du_an_94_lo_duc');

    updateCloudBadge('syncing', '🟡 Đang kết nối đám mây...');

    rtdbRef.on(
      'value',
      (snapshot) => {
        const val = snapshot.val();
        if (val && val.payload) {
          const remoteData = normalizeAppData(val.payload);
          isApplyingCloudUpdate = true;
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(remoteData));
          } catch (e) {}
          if (typeof onRemoteUpdate === 'function') {
            onRemoteUpdate(remoteData);
          }
          isApplyingCloudUpdate = false;
          updateCloudBadge('online', '🟢 Đám mây: Đã đồng bộ');
        } else {
          // Khởi tạo lần đầu tiên lên Realtime Database
          rtdbRef.set({
            payload: loadAppData(),
            updatedAt: new Date().toISOString()
          }).then(() => {
            updateCloudBadge('online', '🟢 Đám mây: Đã đồng bộ');
          }).catch((err) => {
            console.warn('Lỗi khởi tạo Realtime DB:', err);
            updateCloudBadge('offline', '🔴 Kiểm tra Rules Realtime DB');
          });
        }
      },
      (err) => {
        console.warn('Lỗi lắng nghe Realtime DB:', err);
        updateCloudBadge('offline', '🔴 Lỗi quyền đọc/ghi DB');
      }
    );
  } catch (e) {
    console.warn('Không thể khởi tạo Firebase:', e);
    updateCloudBadge('offline', '🔴 Lỗi kết nối Firebase');
  }
}

function loadAppData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return normalizeAppData(JSON.parse(raw));
    }
  } catch (e) {
    console.warn('Không thể đọc dữ liệu từ localStorage:', e);
  }
  return JSON.parse(JSON.stringify(DEFAULT_DATA));
}

function saveAppData(data) {
  const clean = normalizeAppData(data);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch (e) {
    console.warn('Không thể lưu dữ liệu vào localStorage:', e);
  }
  if (rtdbRef && !isApplyingCloudUpdate) {
    updateCloudBadge('syncing', '🟡 Đang đồng bộ...');
    rtdbRef.set({
      payload: clean,
      updatedAt: new Date().toISOString()
    }).then(() => {
      updateCloudBadge('online', '🟢 Đám mây: Đã đồng bộ');
    }).catch((err) => {
      console.warn('Lỗi lưu lên Realtime DB:', err);
      updateCloudBadge('offline', '🔴 Lỗi quyền ghi đám mây');
    });
  }
}

function resetAppData(currentData) {
  const current = currentData || loadAppData();
  const fresh = JSON.parse(JSON.stringify(DEFAULT_DATA));
  // Giữ nguyên Tiến độ dự án và danh sách tài khoản (User)
  if (current && Array.isArray(current.contractorSchedules)) {
    fresh.contractorSchedules = JSON.parse(JSON.stringify(current.contractorSchedules));
  }
  if (current && Array.isArray(current.staff) && current.staff.length > 0) {
    fresh.staff = JSON.parse(JSON.stringify(current.staff));
  }
  if (current && current.project) {
    fresh.project = { ...fresh.project, ...current.project };
  }
  saveAppData(fresh);
  return fresh;
}
