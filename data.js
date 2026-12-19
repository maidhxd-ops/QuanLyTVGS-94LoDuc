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
}

function resetAppData() {
  localStorage.removeItem(STORAGE_KEY);
  return JSON.parse(JSON.stringify(DEFAULT_DATA));
}
