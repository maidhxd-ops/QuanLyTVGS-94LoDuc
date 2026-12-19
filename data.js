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
    phase: 'Đang cập nhật theo dữ liệu thực tế'
  },
  diaries: [],
  ncrs: [],
  qaItems: [],
  staff: [
    {
      id: 'NS-01',
      name: 'KS. Nguyễn Văn Mai',
      username: 'admin.mai',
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
  contractVolumes: [],
  manpowerHistory: [],
  contractorSchedules: []
};

// Cấu hình Firebase Cloud Firestore (Dự án: web-94-lo-duc)
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyC_QbNsw1xdfE5ol2csVkuFEvJ8ZW9mdPA",
  authDomain: "web-94-lo-duc.firebaseapp.com",
  projectId: "web-94-lo-duc",
  storageBucket: "web-94-lo-duc.firebasestorage.app",
  messagingSenderId: "544712791768",
  appId: "1:544712791768:web:3e803885aac67fffcd29ad",
  measurementId: "G-YEKM0S77SJ"
};

let firestoreDocRef = null;
let isApplyingCloudUpdate = false;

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
    const db = firebase.firestore();
    try {
      db.settings({ experimentalAutoDetectLongPolling: true });
    } catch (e) {}

    firestoreDocRef = db.collection('tvgs_projects').doc('du_an_94_lo_duc');

    updateCloudBadge('syncing', '🟡 Đang kết nối đám mây...');

    let settled = false;
    const connectTimer = setTimeout(() => {
      if (!settled) {
        updateCloudBadge('offline', '🔴 Chưa bật Firestore (Xem hướng dẫn)');
      }
    }, 8000);

    firestoreDocRef.onSnapshot(
      (doc) => {
        settled = true;
        clearTimeout(connectTimer);
        if (doc.exists && doc.data() && doc.data().payload) {
          const remoteData = doc.data().payload;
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
          // Khởi tạo document lần đầu tiên trên Firestore từ dữ liệu mặc định
          firestoreDocRef.set({
            payload: loadAppData(),
            updatedAt: new Date().toISOString()
          }).then(() => {
            updateCloudBadge('online', '🟢 Đám mây: Đã đồng bộ');
          }).catch((err) => {
            console.warn('Lỗi khởi tạo Firestore:', err);
            updateCloudBadge('offline', '🔴 Chưa bật Firestore');
          });
        }
      },
      (err) => {
        settled = true;
        clearTimeout(connectTimer);
        console.warn('Lỗi lắng nghe Firestore:', err);
        updateCloudBadge('offline', '🔴 Chưa bật Firestore / Lỗi quyền');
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
      return JSON.parse(raw);
    }
  } catch (e) {
    console.warn('Không thể đọc dữ liệu từ localStorage:', e);
  }
  return JSON.parse(JSON.stringify(DEFAULT_DATA));
}

function saveAppData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.warn('Không thể lưu dữ liệu vào localStorage:', e);
  }
  if (firestoreDocRef && !isApplyingCloudUpdate) {
    updateCloudBadge('syncing', '🟡 Đang đồng bộ...');
    firestoreDocRef.set({
      payload: data,
      updatedAt: new Date().toISOString()
    }).then(() => {
      updateCloudBadge('online', '🟢 Đám mây: Đã đồng bộ');
    }).catch((err) => {
      console.warn('Lỗi lưu lên Firestore:', err);
      updateCloudBadge('offline', '🔴 Lỗi đồng bộ đám mây');
    });
  }
}

function resetAppData() {
  localStorage.removeItem(STORAGE_KEY);
  const fresh = JSON.parse(JSON.stringify(DEFAULT_DATA));
  saveAppData(fresh);
  return fresh;
}
