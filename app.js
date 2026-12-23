// Logic ứng dụng Quản lý Nội bộ Đoàn TVGS - Dự án 94 Lò Đúc

let appData = loadAppData();
const VALID_VIEWS = ['dashboard', 'diary', 'staff', 'docs'];
let currentView = 'dashboard';
let currentRoleKey = localStorage.getItem('tvgs_94loduc_role') || 'truong_doan';

// Trạng thái bộ lọc từng màn hình
const viewFilters = {
  diarySearch: '',
  diaryDiscipline: 'all',
  diaryPeriod: 'current_week',
  ncrStatus: 'all',
  ncrSeverity: 'all',
  qaTab: 'rfi',
  docsDirection: 'all',
  docsPeriod: 'current_week',
  reportFromDate: '',
  reportToDate: '',
  reportAllWeeks: false,
  scheduleContractor: 'all',
  scheduleStatus: 'all'
};

const VIEW_META = {
  dashboard: { title: 'Tổng quan & Tiến độ dự án', sub: 'Dự án Tổ hợp 94 Lò Đúc • Theo dõi tổng quan, tiến độ nhà thầu & nhật ký mới nhất' },
  diary: { title: 'Nhật ký giám sát hiện trường', sub: 'Ghi nhận thi công theo ca trực, vị trí và kiến nghị chi tiết' },
  schedule: { title: 'Quản lý tiến độ nhà thầu', sub: 'So sánh tiến độ kế hoạch vs thực tế, cảnh báo chậm và biện pháp bù tiến độ' },
  ncr: { title: 'Tồn tại & Lỗi thi công (NCR)', sub: 'Theo dõi biên bản hiện trường, hạn khắc phục và trạng thái đóng lỗi' },
  qa: { title: 'Hồ sơ & Nghiệm thu (QA/QC)', sub: 'Quản lý phiếu nghiệm thu (RFI), trình duyệt vật liệu & bản vẽ shopdrawing' },
  staff: { title: 'Nhân sự', sub: 'Danh sách thành viên đoàn TVGS, quản trị tài khoản và chấm công hằng ngày' },
  docs: { title: 'Báo cáo tuần', sub: 'Tổng hợp khối lượng tuần/lũy kế, kiến nghị nhật ký và công văn & nhận hồ sơ' }
};

// Utilities
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const AUTH_STORAGE_KEY = 'tvgs_94loduc_auth_user_v1';
let loggedInUser = null;
try {
  const savedAuth = localStorage.getItem(AUTH_STORAGE_KEY);
  if (savedAuth) loggedInUser = JSON.parse(savedAuth);
} catch (e) {}

function getPermissionsForAccountRole(accountRole) {
  if (accountRole === 'Admin') return ROLES.truong_doan.permissions;
  if (accountRole === 'Thư ký') return ROLES.thu_ky.permissions;
  return ROLES.tvgs_vien.permissions;
}

function getInitials(name) {
  const parts = String(name || 'TV').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[parts.length - 2][0] + parts[parts.length - 1][0]).toUpperCase();
}

function syncLoggedInUserFromStaff() {
  if (!loggedInUser || !loggedInUser.username) return;
  const uname = loggedInUser.username.toLowerCase();
  const matched = (appData.staff || []).find(s => (s.username || '').toLowerCase() === uname);
  if (!matched) return;
  if ((matched.accountStatus || 'Đang hoạt động') === 'Tạm khóa' && uname !== 'admin.mai') {
    loggedInUser = null;
    localStorage.removeItem(AUTH_STORAGE_KEY);
    showLoginGate(true);
    showToast('Tài khoản của bạn đã bị Admin tạm khóa.');
    return;
  }
  const latestRole = matched.accountRole || 'TVGS viên';
  const changed = loggedInUser.accountRole !== latestRole || loggedInUser.name !== matched.name;
  loggedInUser.name = matched.name;
  loggedInUser.role = matched.role || latestRole;
  loggedInUser.accountRole = latestRole;
  loggedInUser.accountStatus = matched.accountStatus || 'Đang hoạt động';
  if (changed) {
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(loggedInUser));
    } catch (e) {}
  }
}

function getCurrentRole() {
  if (loggedInUser) {
    syncLoggedInUserFromStaff();
  }
  if (loggedInUser) {
    const accRole = loggedInUser.accountRole || 'TVGS viên';
    return {
      id: loggedInUser.username || 'user',
      name: loggedInUser.name,
      title: `${loggedInUser.role || accRole} (${accRole})`,
      username: loggedInUser.username,
      initials: getInitials(loggedInUser.name),
      color: accRole === 'Admin' ? '#d97706' : accRole === 'Thư ký' ? '#059669' : '#2563eb',
      permissions: getPermissionsForAccountRole(accRole)
    };
  }
  return ROLES[currentRoleKey] || ROLES.truong_doan;
}

function showLoginGate(show) {
  const loginEl = document.getElementById('loginScreen');
  const appEl = document.getElementById('appShell');
  if (!loginEl || !appEl) return;
  loginEl.classList.toggle('hidden', !show);
  appEl.style.display = show ? 'none' : '';
}

function handleLoginSubmit(e) {
  e.preventDefault();
  const username = (document.getElementById('loginUsername').value || '').trim().toLowerCase();
  const password = (document.getElementById('loginPassword').value || '').trim();
  const errEl = document.getElementById('loginError');
  errEl.textContent = '';

  const staffList = appData.staff || [];
  let matched = staffList.find(s => (s.username || '').toLowerCase() === username);

  // Fallback đảm bảo tài khoản Admin gốc luôn đăng nhập được
  if (!matched && username === 'admin.mai') {
    matched = DEFAULT_DATA.staff[0];
  }

  if (!matched) {
    errEl.textContent = 'Không tìm thấy tài khoản này. Vui lòng liên hệ Admin (KS. Nguyễn Văn Mai).';
    return;
  }
  if ((matched.accountStatus || 'Đang hoạt động') === 'Tạm khóa') {
    errEl.textContent = 'Tài khoản này đang bị Admin tạm khóa.';
    return;
  }

  const expectedPass = matched.password || 'Tvgs@2026';
  if (password !== expectedPass) {
    errEl.textContent = 'Mật khẩu không chính xác.';
    return;
  }

  loggedInUser = {
    id: matched.id,
    name: matched.name,
    username: matched.username,
    role: matched.role,
    accountRole: matched.accountRole || 'TVGS viên'
  };
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(loggedInUser));
  showLoginGate(false);
  renderRoleCard();
  switchView(currentView);
  showToast(`Chào mừng ${loggedInUser.name} đăng nhập hệ thống!`);
}

function handleLogout() {
  if (!confirm('Bạn có chắc muốn đăng xuất khỏi hệ thống?')) return;
  loggedInUser = null;
  localStorage.removeItem(AUTH_STORAGE_KEY);
  const pwd = document.getElementById('loginPassword');
  if (pwd) pwd.value = '';
  const err = document.getElementById('loginError');
  if (err) err.textContent = '';
  showLoginGate(true);
}

function hasPermission(perm) {
  return getCurrentRole().permissions.includes(perm);
}

function toLocalISO(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function todayISO() {
  return toLocalISO(new Date());
}

function getTuesdayReportRange(refDate = new Date()) {
  const base = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
  const dayOfWeek = base.getDay(); // 0=CN, 1=T2, 2=T3, ..., 6=T7
  // 1 tuần báo cáo tính từ 17h00 Thứ 3 tuần này đến 17h00 Thứ 3 tuần sau
  const rawDiff = (dayOfWeek - 2 + 7) % 7;
  const diffToTuesday = (rawDiff === 0 && refDate.getHours() < 17) ? 7 : rawDiff;
  const start = new Date(base);
  start.setDate(base.getDate() - diffToTuesday);
  const end = new Date(start);
  end.setDate(start.getDate() + 7);
  return { from: toLocalISO(start), to: toLocalISO(end) };
}

function isItemInTuesday17hRange(item, fromDate, toDate) {
  const dateStr = item && item.date ? item.date : '';
  if (!dateStr || dateStr < fromDate || dateStr > toDate) return false;

  // Dùng thời điểm tạo (hoặc cập nhật cuối cùng) để phân định chính xác mốc 17h00 ngày Thứ 3
  const tsIso = (item && (item.createdAt || item.updatedAt)) || '';
  let dt = null;
  if (tsIso) {
    const parsed = new Date(tsIso);
    if (!isNaN(parsed.getTime()) && toLocalISO(parsed) === dateStr) {
      dt = parsed;
    }
  }

  // Ngày Thứ 3 đầu kỳ (bắt đầu từ 17h00): chỉ tính các mục tạo từ 17h00 trở đi
  if (dateStr === fromDate) {
    if (!dt) return false; // Mục cũ không có giờ được xem là nhập ban ngày -> thuộc kỳ tuần trước
    return dt.getHours() >= 17;
  }

  // Ngày Thứ 3 cuối kỳ (kết thúc lúc 17h00): chỉ tính các mục tạo trước 17h00
  if (dateStr === toDate) {
    if (!dt) return true; // Mục cũ không có giờ thuộc kỳ đang kết thúc
    return dt.getHours() < 17;
  }

  return true;
}

function shiftReportWeek(deltaDays) {
  viewFilters.reportAllWeeks = false;
  const def = getTuesdayReportRange();
  const curFrom = viewFilters.reportFromDate || def.from;
  const curTo = viewFilters.reportToDate || def.to;
  const parseISO = (s) => {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  const nextFrom = parseISO(curFrom);
  nextFrom.setDate(nextFrom.getDate() + deltaDays);
  const nextTo = parseISO(curTo);
  nextTo.setDate(nextTo.getDate() + deltaDays);
  viewFilters.reportFromDate = toLocalISO(nextFrom);
  viewFilters.reportToDate = toLocalISO(nextTo);
  renderCurrentView();
}

function resetReportToCurrentTuesdayWeek() {
  viewFilters.reportAllWeeks = false;
  const def = getTuesdayReportRange();
  viewFilters.reportFromDate = def.from;
  viewFilters.reportToDate = def.to;
  renderCurrentView();
}

function showReportPrevTuesdayWeek() {
  viewFilters.reportAllWeeks = false;
  const def = getTuesdayReportRange();
  const prevStart = new Date(def.from + 'T12:00:00');
  prevStart.setDate(prevStart.getDate() - 7);
  viewFilters.reportFromDate = toLocalISO(prevStart);
  viewFilters.reportToDate = def.from;
  renderCurrentView();
}

function showReportAllWeeks() {
  viewFilters.reportAllWeeks = true;
  renderCurrentView();
}

function formatDateVN(isoStr) {
  if (!isoStr) return '—';
  const parts = isoStr.split('-');
  if (parts.length !== 3) return isoStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatDateTimeVN(isoStr) {
  if (!isoStr) return '';
  const dt = new Date(isoStr);
  if (isNaN(dt.getTime())) return '';
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${hh}:${mm} • ${formatDateVN(toLocalISO(dt))}`;
}

function showToast(msg) {
  const container = document.getElementById('toastContainer');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3000);
}

function toggleSidebar(open) {
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebarBackdrop');
  sidebar.classList.toggle('open', open);
  backdrop.classList.toggle('open', open);
}

function openModal(title, htmlContent) {
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = htmlContent;
  document.getElementById('modalOverlay').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modalOverlay').classList.add('hidden');
}

function closeModalOnBackdrop(e) {
  if (e.target.id === 'modalOverlay') closeModal();
}

function isMainAdminUser() {
  return !!(loggedInUser && (loggedInUser.username || '').toLowerCase() === 'admin.mai');
}

function isAnyAdmin() {
  if (isMainAdminUser()) return true;
  return !!(loggedInUser && loggedInUser.accountRole === 'Admin');
}

function isOwnerRecord(authorName) {
  if (!loggedInUser || !authorName) return false;
  return String(loggedInUser.name || '').trim() === String(authorName).trim();
}

function canEditDiaryItem(d) {
  if (isAnyAdmin()) return true;
  if (!hasPermission('create_diary')) return false;
  return isOwnerRecord(d && d.author);
}

function canManageContractVolumes() {
  return isAnyAdmin();
}

function canEditGeneralRecItem(r) {
  return isAnyAdmin() || isOwnerRecord(r && r.author);
}

function canEditDocItem(doc) {
  if (isAnyAdmin()) return true;
  if (loggedInUser && loggedInUser.accountRole === 'Thư ký') return true;
  return isOwnerRecord(doc && doc.author);
}

function renderRoleCard() {
  const role = getCurrentRole();
  const switcher = document.getElementById('roleSwitcher');
  if (switcher) switcher.value = role.id;
  document.getElementById('roleUserCard').innerHTML = `
    <div class="avatar" style="background:${role.color}">${role.initials}</div>
    <div>
      <div class="role-user-name">${escapeHtml(role.name)}</div>
      <div class="role-user-title">${escapeHtml(role.title)}</div>
    </div>
  `;
  const resetBtn = document.getElementById('resetDataBtn');
  if (resetBtn) {
    resetBtn.style.display = isMainAdminUser() ? '' : 'none';
  }
}

function updateBadges() {
  const badge = document.getElementById('navNcrBadge');
  if (!badge) return;
  const openNcrs = appData.ncrs.filter(n => n.status !== 'Đã đóng').length;
  badge.textContent = openNcrs;
  badge.style.display = openNcrs > 0 ? 'inline-block' : 'none';
}

function switchView(viewName) {
  currentView = VALID_VIEWS.includes(viewName) ? viewName : 'dashboard';
  localStorage.setItem('tvgs_94loduc_view', currentView);
  document.querySelectorAll('.nav-item, .mobile-nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === currentView);
  });
  const meta = VIEW_META[currentView] || VIEW_META.dashboard;
  const titleEl = document.getElementById('pageTitle');
  const subEl = document.getElementById('pageSubtitle');
  if (titleEl) titleEl.textContent = meta.title;
  if (subEl) subEl.textContent = meta.sub;
  toggleSidebar(false);
  window.scrollTo({ top: 0, behavior: 'instant' });
  const topbar = document.querySelector('.topbar');
  if (topbar) topbar.classList.remove('topbar-hidden');
  renderCurrentView();
}

function renderCurrentView() {
  updateBadges();
  const container = document.getElementById('mainContent');
  switch (currentView) {
    case 'dashboard': container.innerHTML = renderDashboard(); break;
    case 'diary': container.innerHTML = renderDiaryView(); break;
    case 'schedule': container.innerHTML = renderScheduleView(); break;
    case 'ncr': container.innerHTML = renderNcrView(); break;
    case 'qa': container.innerHTML = renderQaView(); break;
    case 'staff': container.innerHTML = renderStaffView(); break;
    case 'docs': container.innerHTML = renderDocsView(); break;
  }
}

// ==========================================
// 1. DASHBOARD
// ==========================================
function getVolumeWeeklyQty(v, fromDate, toDate) {
  if (!v) return 0;
  const range = (!fromDate || !toDate) ? getTuesdayReportRange() : { from: fromDate, to: toDate };
  const f = range.from;
  const t = range.to;
  const normV = normalizeVolName(v.name);
  let total = 0;

  // 1. Cộng từ Nhật ký giám sát trong kỳ báo cáo (17h T3 -> 17h T3)
  (appData.diaries || []).forEach(d => {
    if (!isItemInTuesday17hRange(d, f, t)) return;
    if (!Array.isArray(d.completedVolumes)) return;
    d.completedVolumes.forEach(cv => {
      if (!cv) return;
      const matchId = cv.volumeId && v.id && cv.volumeId === v.id;
      const matchName = cv.name && normalizeVolName(cv.name) === normV;
      if (matchId || matchName) {
        total += Number(cv.qty || 0);
      }
    });
  });

  // 2. Cộng từ các lần nhập trực tiếp (+ SL) trong bảng Báo cáo thuộc kỳ này
  (v.inlineLogs || []).forEach(log => {
    if (isItemInTuesday17hRange(log, f, t)) {
      total += Number(log.qty || 0);
    }
  });

  return Number(total.toFixed(2));
}

function getVolumeScheduleMeta(v) {
  const schedules = appData.contractorSchedules || [];
  let matched = null;
  if (schedules.length > 0 && v && v.name) {
    const normV = normalizeVolName(v.name);
    matched = schedules.find(s => {
      const normS = normalizeVolName(s.packageName);
      return normS.includes(normV) || normV.includes(normS);
    });
    if (!matched) {
      if (normV.includes('coc') || normV.includes('cock')) {
        matched = schedules.find(s => normalizeVolName(s.packageName).includes('coc'));
      } else if (normV.includes('tuong vay')) {
        matched = schedules.find(s => normalizeVolName(s.packageName).includes('tuong vay'));
      }
    }
    if (!matched && schedules.length === 1) matched = schedules[0];
  }
  const completionDate = (v && v.completionDate) || (matched && matched.endDate) || '';
  const hasOwnVariance = v && v.varianceDays !== undefined && v.varianceDays !== null && v.varianceDays !== '';
  const varianceDays = hasOwnVariance ? Number(v.varianceDays) : (matched ? Number(matched.varianceDays || 0) : 0);
  return { completionDate, varianceDays, matched };
}

function renderVolumeVarianceBadge(days, darkBg) {
  const d = Number(days || 0);
  if (d < 0) {
    return darkBg
      ? `<span style="font-size:11.5px;padding:2px 8px;border-radius:999px;background:rgba(239,68,68,0.28);color:#fecaca;font-weight:700;white-space:nowrap;">Chậm ${Math.abs(d)} ngày</span>`
      : `<span class="badge badge-danger" style="font-size:11px;padding:2px 7px;">Chậm ${Math.abs(d)} ngày</span>`;
  }
  if (d > 0) {
    return darkBg
      ? `<span style="font-size:11.5px;padding:2px 8px;border-radius:999px;background:rgba(52,211,153,0.25);color:#a7f3d0;font-weight:700;white-space:nowrap;">Nhanh ${d} ngày</span>`
      : `<span class="badge badge-success" style="font-size:11px;padding:2px 7px;">Nhanh ${d} ngày</span>`;
  }
  return darkBg
    ? `<span style="font-size:11.5px;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,0.14);color:#e2f3ec;white-space:nowrap;">Đúng tiến độ</span>`
    : `<span class="badge badge-neutral" style="font-size:11px;padding:2px 7px;">Đúng hạn</span>`;
}

function renderDashboard() {
  const totalStaff = appData.staff.length;
  const presentStaff = appData.staff.filter(s => s.attendance === 'Có mặt' || s.attendance === 'Đi hiện trường').length;
  const todayDiaries = appData.diaries.filter(d => d.date === todayISO()).length;
  const activeDocs = appData.documents.filter(d => d.status !== 'Đã hoàn thành').length;

  // Dữ liệu tiến độ dự án & nhà thầu
  const schedules = appData.contractorSchedules || [];
  const contractors = Array.from(new Set(schedules.map(i => i.contractor)));
  const filteredSchedules = schedules.filter(i => {
    const matchC = viewFilters.scheduleContractor === 'all' || i.contractor === viewFilters.scheduleContractor;
    const matchS = viewFilters.scheduleStatus === 'all' || i.status === viewFilters.scheduleStatus;
    return matchC && matchS;
  });
  const reportVolumes = appData.contractVolumes || [];
  const validVolPcts = reportVolumes
    .filter(v => Number(v.contractQty || 0) > 0)
    .map(v => Math.min(100, (Number(v.cumulativeQty || 0) / Number(v.contractQty)) * 100));
  const avgProgress = validVolPcts.length > 0
    ? Math.round(validVolPcts.reduce((s, p) => s + p, 0) / validVolPcts.length)
    : (schedules.length
      ? Math.round(schedules.reduce((s, i) => s + Number(i.actualPct || 0), 0) / schedules.length)
      : appData.project.progress);
  const delayedCount = reportVolumes.length > 0
    ? reportVolumes.filter(v => getVolumeScheduleMeta(v).varianceDays < 0).length
    : schedules.filter(i => i.status === 'Chậm tiến độ').length;
  const totalTrackedItems = reportVolumes.length > 0 ? reportVolumes.length : schedules.length;

  // Biểu đồ nhân lực 7 ngày (tự động tổng hợp từ nhật ký nếu chưa có lịch sử)
  const manpowerData = (appData.manpowerHistory && appData.manpowerHistory.length > 0)
    ? appData.manpowerHistory
    : appData.diaries.slice(0, 7).reverse().map(d => ({ day: formatDateVN(d.date).slice(0, 5), count: Number(d.workers || 0) }));
  const maxWorkers = Math.max(1, ...manpowerData.map(m => m.count));
  const latestWorkers = manpowerData.length > 0 ? manpowerData[manpowerData.length - 1].count : 0;

  const hour = new Date().getHours();
  const greetingText = hour < 12 ? 'Chào buổi sáng' : hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
  const currentUserName = getCurrentRole().name || 'KS. Nguyễn Văn Mai';

  return `
    <div class="nf-greeting">
      <h2>${greetingText}, ${escapeHtml(currentUserName)}</h2>
      <p>Cổng quản lý nội bộ Đoàn Tư vấn Giám sát • ${escapeHtml(appData.project.name)}</p>
    </div>

    <div class="nf-hero-grid">
      <div class="nf-hero-banner">
        <div style="position:relative;z-index:1;">
          <div class="nf-hero-eyebrow">Cập nhật dự án • 94 Lò Đúc</div>
          <div class="nf-hero-title">Tiến độ tổng thể đạt ${avgProgress}% (${totalTrackedItems} hạng mục)</div>
          <div class="nf-hero-desc">
            ${delayedCount} hạng mục chậm • Quân số TVGS trực: ${presentStaff}/${totalStaff} kỹ sư
          </div>

          ${reportVolumes.length > 0 ? `
            <div style="margin-top:13px;background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.16);border-radius:10px;padding:8px 12px;display:flex;flex-direction:column;gap:6px;">
              ${reportVolumes.map((v, idx) => {
                const weekQty = getVolumeWeeklyQty(v);
                const cum = Number(v.cumulativeQty || 0);
                const total = Number(v.contractQty || 0);
                const pctText = total > 0 ? `${Math.min(100, (cum / total) * 100).toFixed(1)}%` : '';
                const meta = getVolumeScheduleMeta(v);
                const varBadge = renderVolumeVarianceBadge(meta.varianceDays, true);
                return `
                  <div onclick="switchView('docs')" title="Tuần / Lũy kế / Tổng HĐ — Bấm để xem chi tiết trong Báo cáo" style="cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:13px;padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.08);">
                    <strong style="color:#ffffff;"><span style="color:#a7d7c5;margin-right:4px;">${idx + 1}.</span>${escapeHtml(v.name)} <span style="font-weight:400;font-size:11.5px;color:#a7d7c5;">(KL thi công trong tuần/KL lũy kế/Tổng KL theo HSTK&HĐ)</span></strong>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <span style="color:#d1e7df;font-weight:600;">
                        <span style="color:#fde68a;" title="Trong tuần">${weekQty.toLocaleString('vi-VN')}</span>/${cum.toLocaleString('vi-VN')}${total > 0 ? '/' + total.toLocaleString('vi-VN') : ''} ${escapeHtml(v.unit || '')}${pctText ? ` (${pctText})` : ''}
                      </span>
                      ${meta.completionDate ? `<span style="font-size:11.5px;color:#a7d7c5;white-space:nowrap;">• HT: ${formatDateVN(meta.completionDate)}</span>` : ''}
                      ${varBadge}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          ` : ''}
        </div>
        <div class="nf-hero-actions">
          <button class="nf-hero-btn-ghost" onclick="switchView('docs')">Xem báo cáo tuần</button>
          ${hasPermission('create_diary') ? '<button class="nf-hero-btn" onclick="openDiaryModal()">📝 Ghi nhật ký giám sát</button>' : ''}
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Nhân lực nhà thầu trên công trường</h3>
          <span class="badge badge-info">Gần nhất: ${latestWorkers} người</span>
        </div>
        ${manpowerData.length === 0 ? '<div class="empty-state">Chưa có dữ liệu nhân lực. Biểu đồ sẽ tự động hiển thị khi anh em nhập Nhật ký giám sát.</div>' : `
          <div class="bar-chart">
            ${manpowerData.map(item => `
              <div class="bar-col">
                <span class="bar-val">${item.count}</span>
                <div class="bar-fill" style="height:${Math.round((item.count / maxWorkers) * 80)}px"></div>
                <span class="bar-label">${item.day}</span>
              </div>
            `).join('')}
          </div>
        `}
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Nhật ký giám sát mới nhất</h3>
          <button class="nf-link-btn" onclick="switchView('diary')">Xem tất cả</button>
        </div>
        ${appData.diaries.length === 0 ? '<div class="empty-state">Chưa có bản ghi nhật ký nào.</div>' : appData.diaries.slice(0, 3).map(d => `
          <div class="alert-item">
            <div>
              <div style="font-weight:600;font-size:13.5px;">${escapeHtml(d.workItem || d.summary)}</div>
              <div style="font-size:12px;color:#64748b;margin-top:2px;">
                ${formatDateVN(d.date)} • ${escapeHtml(d.contractor || 'Nhà thầu Delta')} • ${escapeHtml(d.author || '')}
              </div>
            </div>
            <span class="badge badge-info">${escapeHtml(d.discipline)}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

// ==========================================
// 2. NHẬT KÝ GIÁM SÁT
// ==========================================
function getDiaryRecommendationText(d) {
  if (!d || !d.recommendations) return '';
  const r = d.recommendations;
  if (r.general && r.general.trim()) return r.general.trim();
  const legacyParts = [];
  if (r.technical && r.technical.trim()) legacyParts.push(`Kỹ thuật nhà thầu: ${r.technical.trim()}`);
  if (r.workers && r.workers.trim()) legacyParts.push(`Nhân công: ${r.workers.trim()}`);
  if (r.materials && r.materials.trim()) legacyParts.push(`Vật tư: ${r.materials.trim()}`);
  if (r.equipment && r.equipment.trim()) legacyParts.push(`Máy móc thiết bị: ${r.equipment.trim()}`);
  return legacyParts.join('\n');
}

function renderDiaryView() {
  const curRange = getTuesdayReportRange();
  const prevStart = new Date(curRange.from + 'T12:00:00');
  prevStart.setDate(prevStart.getDate() - 7);
  const prevRange = { from: toLocalISO(prevStart), to: curRange.from };
  const activePeriod = viewFilters.diaryPeriod || 'current_week';

  const filtered = appData.diaries.filter(d => {
    const matchPeriod = activePeriod === 'all'
      ? true
      : activePeriod === 'prev_week'
        ? isItemInTuesday17hRange(d, prevRange.from, prevRange.to)
        : isItemInTuesday17hRange(d, curRange.from, curRange.to);
    const matchDisc = viewFilters.diaryDiscipline === 'all' || d.discipline === viewFilters.diaryDiscipline;
    const q = viewFilters.diarySearch.toLowerCase();
    const matchText = !q
      || (d.summary || '').toLowerCase().includes(q)
      || (d.workItem || '').toLowerCase().includes(q)
      || (d.location || '').toLowerCase().includes(q)
      || (d.contractor || '').toLowerCase().includes(q)
      || (d.author || '').toLowerCase().includes(q);
    return matchPeriod && matchDisc && matchText;
  });

  const periodRangeLabel = activePeriod === 'prev_week'
    ? `17h ${formatDateVN(prevRange.from)} → 17h ${formatDateVN(prevRange.to)}`
    : activePeriod === 'current_week'
      ? `17h ${formatDateVN(curRange.from)} → 17h ${formatDateVN(curRange.to)}`
      : 'Toàn bộ dự án';

  return `
    <div class="toolbar">
      <div class="filter-group">
        <div class="tab-pills">
          <button class="tab-pill ${activePeriod === 'current_week' ? 'active' : ''}" onclick="viewFilters.diaryPeriod='current_week';renderCurrentView()">Tuần này</button>
          <button class="tab-pill ${activePeriod === 'prev_week' ? 'active' : ''}" onclick="viewFilters.diaryPeriod='prev_week';renderCurrentView()">Tuần trước</button>
          <button class="tab-pill ${activePeriod === 'all' ? 'active' : ''}" onclick="viewFilters.diaryPeriod='all';renderCurrentView()">Tất cả</button>
        </div>
        <span class="badge badge-info" style="font-size:11.5px;">${periodRangeLabel}</span>
        <input class="input" type="text" placeholder="Tìm hạng mục, nhà thầu, kỹ sư..." value="${escapeHtml(viewFilters.diarySearch)}" oninput="viewFilters.diarySearch=this.value;renderCurrentView()" />
        <select class="select" onchange="viewFilters.diaryDiscipline=this.value;renderCurrentView()">
          <option value="all" ${viewFilters.diaryDiscipline === 'all' ? 'selected' : ''}>Tất cả bộ môn</option>
          <option value="Kết cấu" ${viewFilters.diaryDiscipline === 'Kết cấu' ? 'selected' : ''}>Kết cấu</option>
          <option value="Kiến trúc" ${viewFilters.diaryDiscipline === 'Kiến trúc' ? 'selected' : ''}>Kiến trúc</option>
          <option value="MEP" ${viewFilters.diaryDiscipline === 'MEP' ? 'selected' : ''}>MEP</option>
          <option value="An toàn (HSE)" ${viewFilters.diaryDiscipline === 'An toàn (HSE)' ? 'selected' : ''}>An toàn (HSE)</option>
        </select>
      </div>
      ${hasPermission('create_diary') ? '<button class="btn btn-primary" onclick="openDiaryModal()">+ Nhập nhật ký</button>' : '<span class="badge badge-neutral">Chế độ xem</span>'}
    </div>

    <div class="item-list">
      ${filtered.length === 0 ? '<div class="card empty-state">Không tìm thấy bản ghi nhật ký nào phù hợp.</div>' : filtered.map(d => {
        const recText = getDiaryRecommendationText(d);
        return `
          <div class="diary-card">
            <div class="item-header" style="margin-bottom:6px;">
              <div>
                <span class="item-code">${escapeHtml(d.id)}</span>
                <span class="item-title">Ngày ${formatDateVN(d.date)} — ${escapeHtml(d.discipline || 'Kết cấu')}</span>
              </div>
            </div>

            <div class="diary-location-bar" style="padding:6px 10px;gap:4px 8px;font-size:12.5px;margin-bottom:8px;align-items:center;">
              <span style="font-weight:600;color:#144d3f;">${escapeHtml(d.contractor || 'Nhà thầu Delta')}</span>
              <span style="color:#cbd5e1;">•</span>
              <span>🏗️ ${escapeHtml(d.workItem || 'Cọc khoan nhồi và Tường vây')}</span>
              <span style="color:#cbd5e1;">•</span>
              <span>👷 ${escapeHtml(d.author)}</span>
            </div>

            ${d.summary ? `<div class="item-body"><strong>Nội dung giám sát thi công:</strong> ${escapeHtml(d.summary)}</div>` : ''}

            ${(d.workers || d.workersRequired) ? `
              <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:8px;">
                <span style="font-size:12px;font-weight:700;color:#144d3f;">👷 Theo dõi nhân công nhà thầu:</span>
                <span class="badge ${(d.workersRequired && d.workers < d.workersRequired) ? 'badge-danger' : 'badge-info'}">
                  Thực tế: ${d.workers || 0}${d.workersRequired ? ` / Yêu cầu: ${d.workersRequired}` : ''} công nhân
                </span>
              </div>
            ` : ''}

            ${Array.isArray(d.completedVolumes) && d.completedVolumes.length > 0 ? `
              <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:10px;">
                <span style="font-size:12px;font-weight:700;color:#144d3f;">📊 Khối lượng thực hiện:</span>
                ${d.completedVolumes.map(cv => `
                  <span class="badge badge-success">+${Number(cv.qty || 0).toLocaleString('vi-VN')} ${escapeHtml(cv.unit || '')} ${escapeHtml(cv.name)}</span>
                `).join('')}
              </div>
            ` : ''}

            ${recText ? `
              <div class="rec-box">
                <div class="rec-box-title">Kiến nghị của Kỹ sư TVGS</div>
                <div style="font-size:13px;color:#334155;white-space:pre-line;line-height:1.5;">${escapeHtml(recText)}</div>
              </div>
            ` : ''}

            ${(() => {
              const atts = getDiaryAttachments(d);
              if (atts.length === 0) return '';
              const imgItems = atts.map((a, idx) => ({ ...a, idx })).filter(a => a.isImage);
              const fileItems = atts.map((a, idx) => ({ ...a, idx })).filter(a => !a.isImage);
              return `
                ${imgItems.length > 0 ? `
                  <div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:8px;align-items:flex-start;">
                    ${imgItems.map(a => `
                      <div style="display:flex;flex-direction:column;gap:4px;">
                        <img src="${a.data}" alt="${escapeHtml(a.name)}" class="attached-img" style="cursor:zoom-in;margin-top:0;" onclick="openAttachmentViewer('diary_att', '${d.id}', ${a.idx})" title="Bấm để xem phóng to: ${escapeHtml(a.name)}" />
                        <button class="btn btn-xs btn-outline" style="font-size:11px;" onclick="openAttachmentViewer('diary_att', '${d.id}', ${a.idx})">🔍 ${escapeHtml(a.name.length > 22 ? a.name.slice(0, 20) + '…' : a.name)}</button>
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
                ${fileItems.length > 0 ? `
                  <div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px;">
                    ${fileItems.map(a => `
                      <button class="btn btn-xs btn-outline" onclick="openAttachmentViewer('diary_att', '${d.id}', ${a.idx})">📎 Xem / Tải: ${escapeHtml(a.name)}</button>
                    `).join('')}
                  </div>
                ` : ''}
              `;
            })()}
            <div class="item-actions">
              <span style="font-size:12px;color:#64748b;">
                ${(d.updatedAt || d.createdAt)
                  ? `🕒 Cập nhật cuối: <strong>${formatDateTimeVN(d.updatedAt || d.createdAt)}</strong>${d.updatedBy ? ` (${escapeHtml(d.updatedBy)})` : ''}`
                  : `Ngày ${formatDateVN(d.date)} • Lưu trữ nội bộ đoàn TVGS`
                }
              </span>
              <div style="display:flex;gap:8px;">
                ${canEditDiaryItem(d) ? `<button class="btn btn-xs btn-outline" onclick="openDiaryModal('${d.id}')">✏️ Sửa nhật ký</button>` : ''}
              </div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function toggleDiaryMetaBox() {
  const box = document.getElementById('diaryMetaCollapse');
  const btn = document.getElementById('diaryMetaToggleBtn');
  if (!box || !btn) return;
  const isHidden = box.style.display === 'none';
  box.style.display = isHidden ? 'grid' : 'none';
  btn.textContent = isHidden ? '▲ Thu gọn thông tin chung' : '⚙ Thông tin chung (Kết cấu • Nhà thầu Delta • Cọc & Tường vây) ▾';
}

function getDiaryAttachments(d) {
  if (!d) return [];
  const list = Array.isArray(d.attachments) ? d.attachments.filter(a => a && a.data).map(a => ({ ...a })) : [];
  if (d.image && !list.some(a => a.data === d.image)) {
    list.unshift({
      id: 'legacy_img',
      name: d.attachmentName || `Anh_NhatKy_${d.id || 'TVGS'}.jpg`,
      data: d.image,
      isImage: true
    });
  }
  if (d.attachmentData && !list.some(a => a.data === d.attachmentData)) {
    list.push({
      id: 'legacy_file',
      name: d.attachmentName || `File_NhatKy_${d.id || 'TVGS'}`,
      data: d.attachmentData,
      isImage: String(d.attachmentData).startsWith('data:image/')
    });
  }
  return list;
}

function renderEditingDiaryAttachmentsHtml() {
  const list = window._editingDiaryAttachments || [];
  if (list.length === 0) return '';
  return `
    <div style="margin-bottom:8px;padding:8px 10px;background:#f8fafc;border:1px solid var(--border);border-radius:8px;">
      <div style="font-size:12px;font-weight:700;color:#334155;margin-bottom:6px;">File / ảnh đã đính kèm (${list.length}) — mặc định sẽ giữ nguyên:</div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;">
        ${list.map((a, idx) => `
          <div style="display:inline-flex;align-items:center;gap:6px;background:#ffffff;border:1px solid var(--border);border-radius:6px;padding:4px 8px;font-size:12px;">
            ${a.isImage ? `<img src="${a.data}" alt="" style="width:24px;height:24px;object-fit:cover;border-radius:4px;" />` : '<span>📎</span>'}
            <span style="max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escapeHtml(a.name)}">${escapeHtml(a.name)}</span>
            <button type="button" style="border:none;background:none;color:#dc2626;cursor:pointer;font-weight:700;padding:0 2px;" onclick="removeEditingDiaryAttachment(${idx})" title="Gỡ file này">✕</button>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function removeEditingDiaryAttachment(idx) {
  if (!Array.isArray(window._editingDiaryAttachments)) return;
  window._editingDiaryAttachments.splice(idx, 1);
  const el = document.getElementById('diaryExistingAttachmentsList');
  if (el) el.innerHTML = renderEditingDiaryAttachmentsHtml();
}

function openDiaryModal(editId) {
  if (!hasPermission('create_diary')) {
    showToast('Vai trò Thư ký chỉ xem nhật ký, không có quyền tạo/sửa nhật ký hiện trường.');
    return;
  }
  const existing = editId ? (appData.diaries || []).find(d => d.id === editId) : null;
  if (existing && !canEditDiaryItem(existing)) {
    showToast('Bạn chỉ được sửa nhật ký của chính mình. Chỉ Admin mới có quyền sửa mọi nhật ký.');
    return;
  }
  window._editingDiaryAttachments = existing ? getDiaryAttachments(existing) : [];
  const rec = (existing && existing.recommendations) || {};
  const dDate = (existing && existing.date) || todayISO();
  const dDisc = (existing && existing.discipline) || 'Kết cấu';
  const dContractor = (existing && existing.contractor) || 'Nhà thầu Delta';
  const dWorkItem = (existing && existing.workItem) || 'Cọc khoan nhồi và Tường vây';

  openModal(existing ? `Sửa nhật ký — ${existing.id}` : 'Nhập nhật ký giám sát', `
    <form class="diary-compact-form" onsubmit="submitDiaryForm(event, '${existing ? existing.id : ''}')">
      <div style="margin-bottom:8px;">
        <button type="button" id="diaryMetaToggleBtn" class="btn btn-outline btn-xs" style="width:100%;justify-content:space-between;background:#f8fafc;font-size:12px;color:#334155;padding:6px 10px;white-space:normal;text-align:left;line-height:1.35;" onclick="toggleDiaryMetaBox()">
          ⚙ Thông tin chung (${escapeHtml(dDisc)} • ${escapeHtml(dContractor)} • ${escapeHtml(dWorkItem)}) ▾
        </button>
        <div id="diaryMetaCollapse" class="form-grid" style="display:none;margin-top:8px;padding:10px;background:#f8fafc;border:1px solid var(--border);border-radius:8px;">
          <div class="form-group">
            <label class="form-label">Ngày ghi nhận</label>
            <input class="input" type="date" name="date" value="${escapeHtml(dDate)}" />
          </div>
          <div class="form-group">
            <label class="form-label">Bộ môn giám sát</label>
            <select class="select" name="discipline">
              <option value="Kết cấu" ${dDisc === 'Kết cấu' ? 'selected' : ''}>Kết cấu</option>
              <option value="Kiến trúc" ${dDisc === 'Kiến trúc' ? 'selected' : ''}>Kiến trúc</option>
              <option value="MEP" ${dDisc === 'MEP' ? 'selected' : ''}>MEP</option>
              <option value="An toàn (HSE)" ${dDisc === 'An toàn (HSE)' ? 'selected' : ''}>An toàn (HSE)</option>
            </select>
          </div>
          <div class="form-group full">
            <label class="form-label">Nhà thầu thi công</label>
            <input class="input" type="text" name="contractor" value="${escapeHtml(dContractor)}" />
          </div>
          <div class="form-group full" style="margin-bottom:0;">
            <label class="form-label">Hạng mục thi công</label>
            <input class="input" type="text" name="workItem" value="${escapeHtml(dWorkItem)}" list="workItemDefaults" />
            <datalist id="workItemDefaults">
              <option value="Cọc khoan nhồi và Tường vây"></option>
              <option value="Cọc khoan nhồi"></option>
              <option value="Tường vây"></option>
              <option value="Đào đất & Kết cấu tầng hầm"></option>
              <option value="Kết cấu phần thân"></option>
            </datalist>
          </div>
        </div>
      </div>

      <div class="diary-two-col">
        <!-- Cột trái: Nội dung giám sát & Kiến nghị -->
        <div>
          <div class="form-group">
            <label class="form-label" style="color:#144d3f;">1. Nội dung giám sát thi công</label>
            <textarea class="textarea" name="summary" placeholder="Ghi nhận nội dung giám sát thi công, vị trí và khối lượng thực hiện trong ngày...">${escapeHtml(existing ? existing.summary : '')}</textarea>
          </div>

          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label" style="color:#144d3f;">2. Kiến nghị của Kỹ sư TVGS</label>
            <textarea class="textarea" style="min-height:140px;" name="recGeneral" placeholder="Gợi ý ghi kiến nghị:&#10;- Kỹ thuật nhà thầu: bản vẽ, biện pháp, nghiệm thu...&#10;- Nhân công: quân số, tay nghề, an toàn lao động...&#10;- Vật tư: chủng loại, CO/CQ, tập kết, bảo quản...&#10;- Máy móc thiết bị: vận hành, kiểm định, tiến độ...">${escapeHtml(getDiaryRecommendationText(existing))}</textarea>
          </div>
        </div>

        <!-- Cột phải: Khối lượng, Nhân công & Đính kèm -->
        <div style="display:flex;flex-direction:column;gap:8px;">
          <div class="diary-compact-box">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;flex-wrap:wrap;">
              <label class="form-label" style="margin:0;color:#144d3f;">📊 Khối lượng trong ngày</label>
              <button type="button" class="btn btn-xs btn-outline" style="padding:2px 7px;font-size:11px;" onclick="addCustomDiaryVolumeRow()">+ Hạng mục</button>
            </div>
            <div id="diaryVolumesContainer" style="display:flex;flex-direction:column;gap:5px;">
              ${buildDiaryVolumeRowsHtml(existing)}
            </div>
          </div>

          <div class="diary-compact-box">
            <label class="form-label" style="margin:0 0 6px 0;color:#144d3f;display:block;">👷 Theo dõi nhân công nhà thầu</label>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <div>
                <label class="form-label" style="font-size:11px;color:#475569;">Thực tế (người)</label>
                <input class="input" style="width:100%;padding:5px 8px;font-size:12.5px;" type="number" min="0" name="workersActual" value="${existing && existing.workers ? existing.workers : ''}" placeholder="VD: 35" />
              </div>
              <div>
                <label class="form-label" style="font-size:11px;color:#475569;">Yêu cầu (người)</label>
                <input class="input" style="width:100%;padding:5px 8px;font-size:12.5px;" type="number" min="0" name="workersRequired" value="${existing && existing.workersRequired ? existing.workersRequired : ''}" placeholder="VD: 50" />
              </div>
            </div>
          </div>

          <div class="diary-compact-box">
            <label class="form-label" style="margin:0 0 5px 0;color:#144d3f;display:block;">📎 Đính kèm ảnh / file (giữ nguyên file cũ)</label>
            <div id="diaryExistingAttachmentsList">${renderEditingDiaryAttachmentsHtml()}</div>
            <input class="input" style="width:100%;padding:5px 8px;font-size:12px;" type="file" id="diaryImageInput" accept="image/*,.pdf,.doc,.docx,.xlsx,.xls" multiple />
          </div>
        </div>
      </div>

      <div class="form-actions" style="justify-content:space-between;">
        <div>
          ${existing && canEditDiaryItem(existing) ? `<button type="button" class="btn btn-xs btn-danger-outline" onclick="closeModal();deleteDiary('${existing.id}')">Xóa nhật ký</button>` : ''}
        </div>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn btn-outline btn-sm" onclick="closeModal()">Hủy</button>
          <button type="submit" class="btn btn-primary btn-sm">${existing ? 'Lưu thay đổi' : 'Lưu nhật ký'}</button>
        </div>
      </div>
    </form>
  `);
}

function normalizeVolName(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function buildDiaryVolumeRowsHtml(existingDiary) {
  const existingMap = new Map();
  if (existingDiary && Array.isArray(existingDiary.completedVolumes)) {
    existingDiary.completedVolumes.forEach(cv => {
      if (!cv || !cv.name) return;
      existingMap.set(cv.volumeId || normalizeVolName(cv.name), cv);
    });
  }

  const rows = [];
  const usedNames = new Set();

  (appData.contractVolumes || []).forEach(v => {
    const key = normalizeVolName(v.name);
    usedNames.add(key);
    const prev = existingMap.get(v.id) || existingMap.get(key);
    rows.push({
      volumeId: v.id,
      name: v.name,
      unit: v.unit || 'đv',
      qty: prev ? prev.qty : '',
      isPreset: true
    });
  });

  // Đảm bảo luôn có sẵn ô nhập nhanh cho Cọc khoan nhồi và Tường vây
  const hasCoc = Array.from(usedNames).some(n => n.includes('coc') || n.includes('cock'));
  if (!hasCoc) {
    const prev = existingMap.get(normalizeVolName('Cọc khoan nhồi'));
    rows.push({ volumeId: '', name: 'Cọc khoan nhồi', unit: 'cọc', qty: prev ? prev.qty : '', isPreset: true });
    usedNames.add(normalizeVolName('Cọc khoan nhồi'));
  }
  const hasTuongVay = Array.from(usedNames).some(n => n.includes('tuong vay'));
  if (!hasTuongVay) {
    const prev = existingMap.get(normalizeVolName('Tường vây'));
    rows.push({ volumeId: '', name: 'Tường vây', unit: 'tấm', qty: prev ? prev.qty : '', isPreset: true });
    usedNames.add(normalizeVolName('Tường vây'));
  }

  // Thêm các hạng mục tùy chỉnh đã lưu trong nhật ký (nếu có)
  if (existingDiary && Array.isArray(existingDiary.completedVolumes)) {
    existingDiary.completedVolumes.forEach(cv => {
      const key = normalizeVolName(cv.name);
      if (!usedNames.has(key)) {
        rows.push({ volumeId: cv.volumeId || '', name: cv.name, unit: cv.unit || '', qty: cv.qty || '', isPreset: false });
        usedNames.add(key);
      }
    });
  }

  return rows.map(r => `
    <div class="diary-vol-row" data-vol-id="${escapeHtml(r.volumeId)}">
      <input class="input diary-vol-name" type="text" value="${escapeHtml(r.name)}" placeholder="Tên hạng mục..." style="${r.isPreset ? 'background:#ffffff;font-weight:600;' : ''}" ${r.isPreset ? 'readonly' : ''} />
      <input class="input diary-vol-unit" type="text" value="${escapeHtml(r.unit)}" placeholder="ĐVT" style="text-align:center;" ${r.isPreset ? 'readonly' : ''} />
      <input class="input diary-vol-qty" type="number" step="any" min="0" value="${r.qty !== '' && r.qty !== undefined ? r.qty : ''}" placeholder="SL" style="font-weight:700;color:#144d3f;text-align:center;" />
    </div>
  `).join('');
}

function addCustomDiaryVolumeRow() {
  const container = document.getElementById('diaryVolumesContainer');
  if (!container) return;
  const div = document.createElement('div');
  div.className = 'diary-vol-row';
  div.dataset.volId = '';
  div.innerHTML = `
    <input class="input diary-vol-name" type="text" placeholder="Tên hạng mục khác..." />
    <input class="input diary-vol-unit" type="text" placeholder="ĐVT" style="text-align:center;" />
    <input class="input diary-vol-qty" type="number" step="any" min="0" placeholder="SL" style="font-weight:700;color:#144d3f;text-align:center;" />
  `;
  container.appendChild(div);
  const nameInput = div.querySelector('.diary-vol-name');
  if (nameInput) nameInput.focus();
}

function readDiaryVolumesFromForm() {
  const rows = document.querySelectorAll('#diaryVolumesContainer .diary-vol-row');
  const result = [];
  rows.forEach(row => {
    const name = (row.querySelector('.diary-vol-name')?.value || '').trim();
    const unit = (row.querySelector('.diary-vol-unit')?.value || '').trim() || 'đv';
    const qty = Number(row.querySelector('.diary-vol-qty')?.value || 0);
    const volumeId = row.dataset.volId || '';
    if (name && qty > 0) {
      result.push({ volumeId, name, unit, qty });
    }
  });
  return result;
}

function applyDiaryVolumesDelta(oldList, newList, dateVal) {
  if (!appData.contractVolumes) appData.contractVolumes = [];

  const findTarget = (entry) => {
    let target = entry.volumeId ? appData.contractVolumes.find(v => v.id === entry.volumeId) : null;
    if (!target && entry.name) {
      const norm = normalizeVolName(entry.name);
      target = appData.contractVolumes.find(v => normalizeVolName(v.name) === norm);
    }
    return target;
  };

  // 1. Trừ đi phần khối lượng cũ (khi sửa hoặc xóa nhật ký) để không bị cộng đúp
  (oldList || []).forEach(entry => {
    const qty = Number(entry.qty || 0);
    if (qty <= 0) return;
    const target = findTarget(entry);
    if (target) {
      target.cumulativeQty = Math.max(0, Number(((Number(target.cumulativeQty) || 0) - qty).toFixed(2)));
    }
  });

  // 2. Cộng dồn khối lượng mới vào contractVolumes (tự tạo hạng mục nếu chưa có)
  (newList || []).forEach(entry => {
    const qty = Number(entry.qty || 0);
    if (qty <= 0) return;
    let target = findTarget(entry);
    if (!target) {
      target = {
        id: `KL-${Date.now().toString().slice(-5)}-${Math.floor(Math.random() * 90 + 10)}`,
        name: entry.name,
        unit: entry.unit || 'đv',
        recentQty: 0,
        cumulativeQty: 0,
        contractQty: 0,
        updatedDate: dateVal || todayISO()
      };
      appData.contractVolumes.push(target);
    }
    entry.volumeId = target.id;
    target.cumulativeQty = Number(((Number(target.cumulativeQty) || 0) + qty).toFixed(2));
    target.recentQty = qty;
    target.updatedDate = dateVal || todayISO();
  });
}

function submitDiaryForm(e, editId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const fileInput = document.getElementById('diaryImageInput');
  const existing = editId ? (appData.diaries || []).find(d => d.id === editId) : null;
  const oldCompletedVolumes = existing && Array.isArray(existing.completedVolumes) ? existing.completedVolumes : [];
  const newCompletedVolumes = readDiaryVolumesFromForm();
  const keptAttachments = Array.isArray(window._editingDiaryAttachments)
    ? window._editingDiaryAttachments.slice()
    : (existing ? getDiaryAttachments(existing) : []);

  const saveRecord = (newAttachments) => {
    const finalAttachments = keptAttachments.concat(newAttachments || []);
    const dateVal = fd.get('date') || todayISO();
    applyDiaryVolumesDelta(oldCompletedVolumes, newCompletedVolumes, dateVal);
    const updatedFields = {
      date: dateVal,
      shift: fd.get('shift') || 'Cả ngày',
      weather: fd.get('weather') || (existing ? existing.weather : 'Chưa ghi nhận'),
      discipline: fd.get('discipline') || 'Kết cấu',
      contractor: fd.get('contractor') || 'Nhà thầu Delta',
      workItem: fd.get('workItem') || 'Cọc khoan nhồi và Tường vây',
      location: fd.get('location') || (existing ? existing.location : ''),
      workers: Number(fd.get('workersActual')) || 0,
      workersRequired: Number(fd.get('workersRequired')) || 0,
      equipment: fd.get('equipment') || (existing ? existing.equipment : ''),
      summary: fd.get('summary') || '',
      completedVolumes: newCompletedVolumes,
      recommendations: {
        general: (fd.get('recGeneral') || '').trim(),
        technical: '',
        workers: '',
        materials: '',
        equipment: ''
      },
      attachments: finalAttachments,
      updatedAt: new Date().toISOString(),
      updatedBy: getCurrentRole().name,
      image: '',
      attachmentName: '',
      attachmentData: ''
    };

    if (existing) {
      Object.assign(existing, updatedFields);
      saveAppData(appData);
      closeModal();
      showToast(`Đã cập nhật nhật ký ${existing.id}${newCompletedVolumes.length ? ' & cộng dồn khối lượng vào Báo cáo/Tổng quan' : ''}!`);
      renderCurrentView();
    } else {
      const newItem = {
        id: `NK-${dateVal.replace(/-/g, '')}-${String(appData.diaries.length + 1).padStart(2, '0')}`,
        author: getCurrentRole().name,
        createdAt: new Date().toISOString(),
        ...updatedFields
      };
      appData.diaries.unshift(newItem);
      saveAppData(appData);
      closeModal();
      showToast(`Đã lưu nhật ký giám sát${newCompletedVolumes.length ? ' & cộng dồn khối lượng vào Báo cáo/Tổng quan' : ''}!`);
      renderCurrentView();
    }
  };

  const selectedFiles = fileInput && fileInput.files ? Array.from(fileInput.files) : [];
  if (selectedFiles.length > 0) {
    if (getDriveScriptUrl()) showToast(`☁️ Đang tải ${selectedFiles.length} file lên Google Drive...`);
    Promise.all(selectedFiles.map((f, idx) => new Promise((resolve) => {
      readAttachmentFile(f, (dataUrl, isImg, driveMeta) => {
        if (!dataUrl) { resolve(null); return; }
        resolve({
          id: `att_${Date.now()}_${idx}`,
          name: f.name,
          data: dataUrl,
          isImage: !!isImg,
          driveUrl: driveMeta ? driveMeta.driveUrl : '',
          previewUrl: driveMeta ? driveMeta.previewUrl : '',
          downloadUrl: driveMeta ? driveMeta.downloadUrl : ''
        });
      }, 'NhatKy');
    }))).then((results) => {
      saveRecord(results.filter(Boolean));
    });
  } else {
    saveRecord([]);
  }
}

function getDriveScriptUrl() {
  const fromProject = appData && appData.project && appData.project.driveScriptUrl ? appData.project.driveScriptUrl.trim() : '';
  const fromLocal = (localStorage.getItem('tvgs_94loduc_drive_url') || '').trim();
  return fromProject || fromLocal;
}

async function uploadToGoogleDriveBridge(file, subFolder) {
  const scriptUrl = getDriveScriptUrl();
  if (!scriptUrl) return null;
  if (file.size > 20 * 1024 * 1024) {
    showToast('File vượt quá 20MB — vui lòng nén nhỏ hơn trước khi tải lên Google Drive.');
    return null;
  }
  const base64 = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const res = String(ev.target.result || '');
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error('Không đọc được file'));
    reader.readAsDataURL(file);
  });

  const resp = await fetch(scriptUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'upload',
      folder: subFolder || 'Khac',
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      base64
    })
  });
  const json = await resp.json();
  if (!json || !json.ok) {
    throw new Error((json && json.error) || 'Google Drive trả về lỗi');
  }
  return json;
}

function readAttachmentFile(file, callback, subFolder) {
  if (!file) { callback('', false, null); return; }
  const isImage = (file.type && file.type.startsWith('image/')) || /\.(png|jpe?g|gif|webp)$/i.test(file.name);

  if (getDriveScriptUrl()) {
    uploadToGoogleDriveBridge(file, subFolder || 'TaiLieu')
      .then((res) => {
        if (res && res.ok) {
          const displayUrl = isImage ? (res.thumbUrl || res.driveUrl) : (res.previewUrl || res.driveUrl);
          callback(displayUrl, isImage, res);
          return;
        }
        fallbackLocalAttachment(file, isImage, callback);
      })
      .catch((err) => {
        console.warn('Lỗi tải lên Google Drive, chuyển sang lưu dự phòng:', err);
        showToast('Không kết nối được Google Drive — đang lưu dự phòng trên Firebase.');
        fallbackLocalAttachment(file, isImage, callback);
      });
    return;
  }
  fallbackLocalAttachment(file, isImage, callback);
}

function fallbackLocalAttachment(file, isImage, callback) {
  if (isImage) {
    compressImageFile(file, 1000, 0.78, (compressed) => callback(compressed, true, null));
    return;
  }
  if (file.size > 4.5 * 1024 * 1024) {
    showToast('File vượt quá 4.5MB — hãy kết nối Google Drive (góc trái dưới) để tải file nặng tới 20MB.');
    callback('', false, null);
    return;
  }
  const reader = new FileReader();
  reader.onload = (ev) => callback(ev.target.result || '', false, null);
  reader.onerror = () => {
    showToast('Không thể đọc file đính kèm.');
    callback('', false, null);
  };
  reader.readAsDataURL(file);
}

function dataUrlToBlobUrl(dataUrl) {
  try {
    const parts = dataUrl.split(',');
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
    const bstr = atob(parts[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) u8arr[n] = bstr.charCodeAt(n);
    const blob = new Blob([u8arr], { type: mime });
    return URL.createObjectURL(blob);
  } catch (e) {
    return dataUrl;
  }
}

function downloadDataUrl(dataUrl, filename) {
  const url = dataUrlToBlobUrl(dataUrl);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || 'tai_lieu_tvgs';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function openAttachmentViewer(kind, id, attIndex) {
  let dataUrl = '';
  let fileName = 'Tài liệu đính kèm';
  let driveUrl = '';
  let previewUrl = '';
  let downloadUrl = '';
  let explicitImg = false;

  if (kind === 'diary_att') {
    const d = (appData.diaries || []).find(x => x.id === id);
    const atts = getDiaryAttachments(d);
    const att = atts[Number(attIndex) || 0];
    if (!att || !att.data) return;
    dataUrl = att.data;
    fileName = att.name || `Tep_NhatKy_${d.id}`;
    driveUrl = att.driveUrl || '';
    previewUrl = att.previewUrl || '';
    downloadUrl = att.downloadUrl || '';
    explicitImg = !!att.isImage;
  } else if (kind === 'diary') {
    const d = (appData.diaries || []).find(x => x.id === id);
    if (!d || !d.image) return;
    dataUrl = d.image;
    fileName = d.attachmentName || `Anh_NhatKy_${d.id}.jpg`;
    explicitImg = true;
  } else if (kind === 'diary_file') {
    const d = (appData.diaries || []).find(x => x.id === id);
    if (!d || !d.attachmentData) return;
    dataUrl = d.attachmentData;
    fileName = d.attachmentName || `File_NhatKy_${d.id}`;
  } else if (kind === 'doc') {
    const doc = (appData.documents || []).find(x => x.id === id);
    if (!doc || !doc.attachmentData) {
      showToast('File này được tải lên từ phiên bản cũ chưa lưu nội dung file — bạn vui lòng upload lại file nhé.');
      return;
    }
    dataUrl = doc.attachmentData;
    fileName = doc.attachmentName || `CongVan_${doc.id}`;
    driveUrl = doc.driveUrl || '';
    previewUrl = doc.previewUrl || '';
    downloadUrl = doc.downloadUrl || '';
  }

  const isRemoteDrive = /^https?:\/\//i.test(dataUrl);
  const isImg = explicitImg || dataUrl.startsWith('data:image/') || /lh3\.googleusercontent\.com/i.test(dataUrl);
  const isPdf = dataUrl.startsWith('data:application/pdf');
  const blobUrl = isRemoteDrive ? (driveUrl || dataUrl) : dataUrlToBlobUrl(dataUrl);
  window._lastViewerData = { dataUrl, fileName, downloadUrl, isRemoteDrive };

  let previewHtml = '';
  if (isImg) {
    previewHtml = `<div style="text-align:center;"><img src="${dataUrl}" alt="${escapeHtml(fileName)}" style="max-width:100%;max-height:65vh;border-radius:8px;border:1px solid var(--border);" /></div>`;
  } else if (isRemoteDrive) {
    const iframeSrc = previewUrl || dataUrl;
    previewHtml = `
      <iframe src="${iframeSrc}" style="width:100%;height:62vh;border:1px solid var(--border);border-radius:8px;" allow="autoplay"></iframe>
      <p style="font-size:12px;color:#64748b;margin-top:8px;">Tệp đang lưu trên <strong>Google Drive</strong>. Bấm <strong>Mở trên Google Drive</strong> hoặc <strong>Tải xuống</strong> nếu cần xem toàn màn hình.</p>
    `;
  } else if (isPdf) {
    previewHtml = `
      <iframe src="${blobUrl}" style="width:100%;height:62vh;border:1px solid var(--border);border-radius:8px;"></iframe>
      <p style="font-size:12px;color:#64748b;margin-top:8px;">Nếu điện thoại không hiển thị khung xem trực tiếp PDF, hãy bấm nút <strong>Mở tab mới</strong> hoặc <strong>Tải xuống</strong> bên dưới.</p>
    `;
  } else {
    previewHtml = `
      <div style="text-align:center;padding:24px 12px;background:#f8fafc;border-radius:8px;border:1px solid var(--border);">
        <div style="font-size:32px;margin-bottom:8px;">📄</div>
        <div style="font-weight:700;margin-bottom:4px;">${escapeHtml(fileName)}</div>
        <div style="font-size:12.5px;color:#64748b;">Định dạng file này cần tải xuống để mở bằng Word / Excel trên thiết bị của bạn.</div>
      </div>
    `;
  }

  openModal(`Xem tài liệu — ${fileName}`, `
    ${previewHtml}
    <div class="form-actions">
      <a class="btn btn-outline btn-sm" href="${blobUrl}" target="_blank" rel="noopener">↗ ${isRemoteDrive ? 'Mở trên Google Drive' : 'Mở tab mới'}</a>
      ${isRemoteDrive && downloadUrl
        ? `<a class="btn btn-primary btn-sm" href="${downloadUrl}" target="_blank" rel="noopener">⬇ Tải xuống</a>`
        : `<button type="button" class="btn btn-primary btn-sm" onclick="downloadDataUrl(window._lastViewerData.dataUrl, window._lastViewerData.fileName)">⬇ Tải xuống</button>`
      }
      <button type="button" class="btn btn-outline btn-sm" onclick="closeModal()">Đóng</button>
    </div>
  `);
}

function compressImageFile(file, maxWidth, quality, callback) {
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      let w = img.width;
      let h = img.height;
      if (w > maxWidth) {
        h = Math.round((h * maxWidth) / w);
        w = maxWidth;
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      callback(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => callback(ev.target.result);
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

function deleteDiary(id) {
  const target = (appData.diaries || []).find(d => d.id === id);
  if (target && !canEditDiaryItem(target)) {
    showToast('Chỉ Admin hoặc người tạo mới có quyền xóa nhật ký này.');
    return;
  }
  if (!confirm('Xóa bản ghi nhật ký này?')) return;
  if (target && Array.isArray(target.completedVolumes) && target.completedVolumes.length > 0) {
    applyDiaryVolumesDelta(target.completedVolumes, [], todayISO());
  }
  appData.diaries = appData.diaries.filter(d => d.id !== id);
  saveAppData(appData);
  showToast('Đã xóa nhật ký và cập nhật lại lũy kế khối lượng.');
  renderCurrentView();
}

// ==========================================
// 3. TỒN TẠI & LỖI THI CÔNG (NCR)
// ==========================================
function renderNcrStatusBadge(status) {
  if (status === 'Quá hạn') return '<span class="badge badge-danger">Quá hạn</span>';
  if (status === 'Đang mở') return '<span class="badge badge-warning">Đang mở</span>';
  if (status === 'Chờ kiểm tra') return '<span class="badge badge-info">Chờ kiểm tra</span>';
  return '<span class="badge badge-success">Đã đóng</span>';
}

function renderNcrView() {
  const filtered = appData.ncrs.filter(n => {
    const matchStatus = viewFilters.ncrStatus === 'all' || n.status === viewFilters.ncrStatus;
    const matchSev = viewFilters.ncrSeverity === 'all' || n.severity === viewFilters.ncrSeverity;
    return matchStatus && matchSev;
  });

  return `
    <div class="toolbar">
      <div class="filter-group">
        <select class="select" onchange="viewFilters.ncrStatus=this.value;renderCurrentView()">
          <option value="all" ${viewFilters.ncrStatus === 'all' ? 'selected' : ''}>Tất cả trạng thái</option>
          <option value="Quá hạn" ${viewFilters.ncrStatus === 'Quá hạn' ? 'selected' : ''}>Quá hạn</option>
          <option value="Đang mở" ${viewFilters.ncrStatus === 'Đang mở' ? 'selected' : ''}>Đang mở</option>
          <option value="Chờ kiểm tra" ${viewFilters.ncrStatus === 'Chờ kiểm tra' ? 'selected' : ''}>Chờ kiểm tra</option>
          <option value="Đã đóng" ${viewFilters.ncrStatus === 'Đã đóng' ? 'selected' : ''}>Đã đóng</option>
        </select>
        <select class="select" onchange="viewFilters.ncrSeverity=this.value;renderCurrentView()">
          <option value="all" ${viewFilters.ncrSeverity === 'all' ? 'selected' : ''}>Tất cả mức độ</option>
          <option value="Nghiêm trọng" ${viewFilters.ncrSeverity === 'Nghiêm trọng' ? 'selected' : ''}>Nghiêm trọng</option>
          <option value="Trung bình" ${viewFilters.ncrSeverity === 'Trung bình' ? 'selected' : ''}>Trung bình</option>
          <option value="Nhẹ" ${viewFilters.ncrSeverity === 'Nhẹ' ? 'selected' : ''}>Nhẹ</option>
        </select>
      </div>
      <button class="btn btn-accent" onclick="openNcrModal()">+ Lập phiếu lỗi (NCR)</button>
    </div>

    <div class="item-list">
      ${filtered.length === 0 ? '<div class="card empty-state">Không có phiếu lỗi (NCR) nào theo bộ lọc hiện tại.</div>' : filtered.map(n => {
        const sevClass = n.severity === 'Nghiêm trọng' ? 'sev-high' : n.severity === 'Trung bình' ? 'sev-med' : 'sev-low';
        return `
          <div class="ncr-card ${sevClass}">
            <div class="item-header">
              <div>
                <span class="item-code">${escapeHtml(n.id)}</span>
                <span class="item-title">${escapeHtml(n.title)}</span>
              </div>
              <div style="display:flex;gap:6px;align-items:center;">
                <span class="badge ${n.severity === 'Nghiêm trọng' ? 'badge-danger' : n.severity === 'Trung bình' ? 'badge-warning' : 'badge-neutral'}">${escapeHtml(n.severity)}</span>
                ${renderNcrStatusBadge(n.status)}
              </div>
            </div>
            <div class="meta-row">
              <span><strong>Vị trí:</strong> ${escapeHtml(n.location)}</span>
              <span><strong>Bộ môn:</strong> ${escapeHtml(n.discipline)}</span>
              <span><strong>Nhà thầu:</strong> ${escapeHtml(n.contractor)}</span>
              <span><strong>Hạn khắc phục:</strong> ${formatDateVN(n.dueDate)}</span>
              <span><strong>Phụ trách:</strong> ${escapeHtml(n.assignee)}</span>
            </div>
            <div class="item-body">${escapeHtml(n.description)}</div>
            ${n.image ? `<img src="${n.image}" alt="Ảnh lỗi hiện trường" class="attached-img" />` : ''}
            <div class="item-actions">
              <span style="font-size:12px;color:#94a3b8;">Ngày lập: ${formatDateVN(n.createdDate)}</span>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                ${n.status !== 'Chờ kiểm tra' && n.status !== 'Đã đóng' ? `<button class="btn btn-xs btn-outline" onclick="updateNcrStatus('${n.id}', 'Chờ kiểm tra')">Chuyển Chờ kiểm tra</button>` : ''}
                ${n.status !== 'Đã đóng' ? `<button class="btn btn-xs btn-success" onclick="updateNcrStatus('${n.id}', 'Đã đóng')">Đóng lỗi (Nghiệm thu đạt)</button>` : `<button class="btn btn-xs btn-outline" onclick="updateNcrStatus('${n.id}', 'Đang mở')">Mở lại</button>`}
              </div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function openNcrModal() {
  if (!hasPermission('create_ncr')) {
    showToast('Vai trò hiện tại không có quyền lập phiếu NCR hiện trường.');
    return;
  }
  openModal('Lập phiếu tồn tại / Lỗi thi công (NCR)', `
    <form onsubmit="submitNcrForm(event)">
      <div class="form-grid">
        <div class="form-group full">
          <label class="form-label">Tiêu đề lỗi / Tồn tại</label>
          <input class="input" type="text" name="title" placeholder="VD: Bê tông cột C4 bị rỗ mặt chân cột" required />
        </div>
        <div class="form-group">
          <label class="form-label">Khu vực / Vị trí</label>
          <input class="input" type="text" name="location" placeholder="VD: Tầng 12 - Trục A-B" required />
        </div>
        <div class="form-group">
          <label class="form-label">Bộ môn</label>
          <select class="select" name="discipline">
            <option value="Kết cấu">Kết cấu</option>
            <option value="Kiến trúc">Kiến trúc</option>
            <option value="MEP">MEP</option>
            <option value="An toàn (HSE)">An toàn (HSE)</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Nhà thầu chịu trách nhiệm</label>
          <input class="input" type="text" name="contractor" value="Tổng thầu Coteccons" required />
        </div>
        <div class="form-group">
          <label class="form-label">Mức độ nghiêm trọng</label>
          <select class="select" name="severity">
            <option value="Nghiêm trọng">Nghiêm trọng</option>
            <option value="Trung bình" selected>Trung bình</option>
            <option value="Nhẹ">Nhẹ</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Hạn khắc phục</label>
          <input class="input" type="date" name="dueDate" value="${todayISO()}" required />
        </div>
        <div class="form-group">
          <label class="form-label">Kỹ sư TVGS theo dõi</label>
          <input class="input" type="text" name="assignee" value="${escapeHtml(getCurrentRole().name)}" required />
        </div>
        <div class="form-group full">
          <label class="form-label">Mô tả chi tiết & Yêu cầu khắc phục</label>
          <textarea class="textarea" name="description" placeholder="Nêu rõ hiện trạng sai khác so với bản vẽ/tiêu chuẩn và yêu cầu biện pháp xử lý..." required></textarea>
        </div>
        <div class="form-group full">
          <label class="form-label">Ảnh hiện trường (tùy chọn)</label>
          <input class="input" type="file" id="ncrImageInput" accept="image/*" />
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Hủy</button>
        <button type="submit" class="btn btn-accent">Phát hành phiếu NCR</button>
      </div>
    </form>
  `);
}

function submitNcrForm(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const fileInput = document.getElementById('ncrImageInput');
  const saveRecord = (imgData) => {
    const newNcr = {
      id: `NCR-2026-${String(appData.ncrs.length + 11).padStart(3, '0')}`,
      title: fd.get('title'),
      location: fd.get('location'),
      discipline: fd.get('discipline'),
      contractor: fd.get('contractor'),
      severity: fd.get('severity'),
      status: 'Đang mở',
      createdDate: todayISO(),
      dueDate: fd.get('dueDate'),
      assignee: fd.get('assignee'),
      description: fd.get('description'),
      image: imgData || ''
    };
    appData.ncrs.unshift(newNcr);
    saveAppData(appData);
    closeModal();
    showToast(`Đã phát hành phiếu ${newNcr.id}!`);
    renderCurrentView();
  };

  if (fileInput && fileInput.files && fileInput.files[0]) {
    compressImageFile(fileInput.files[0], 800, 0.72, (compressed) => saveRecord(compressed));
  } else {
    saveRecord('');
  }
}

function updateNcrStatus(id, newStatus) {
  if (newStatus === 'Đã đóng' && !hasPermission('close_ncr') && !hasPermission('update_ncr')) {
    showToast('Vai trò Thư ký không có quyền đóng lỗi hiện trường.');
    return;
  }
  const item = appData.ncrs.find(n => n.id === id);
  if (!item) return;
  item.status = newStatus;
  saveAppData(appData);
  showToast(`Đã cập nhật ${id} sang trạng thái "${newStatus}".`);
  renderCurrentView();
}

// ==========================================
// 4. HỒ SƠ & NGHIỆM THU (QA/QC)
// ==========================================
function renderQaView() {
  const items = appData.qaItems.filter(q => q.category === viewFilters.qaTab);
  const tabLabels = {
    rfi: 'Phiếu nghiệm thu (RFI)',
    mar: 'Trình duyệt vật liệu (MAR)',
    shop: 'Bản vẽ Shopdrawing'
  };

  return `
    <div class="toolbar">
      <div class="tab-pills">
        <button class="tab-pill ${viewFilters.qaTab === 'rfi' ? 'active' : ''}" onclick="viewFilters.qaTab='rfi';renderCurrentView()">Phiếu nghiệm thu (RFI)</button>
        <button class="tab-pill ${viewFilters.qaTab === 'mar' ? 'active' : ''}" onclick="viewFilters.qaTab='mar';renderCurrentView()">Vật liệu (MAR)</button>
        <button class="tab-pill ${viewFilters.qaTab === 'shop' ? 'active' : ''}" onclick="viewFilters.qaTab='shop';renderCurrentView()">Shopdrawing</button>
      </div>
      <button class="btn btn-primary" onclick="openQaModal()">+ Thêm ${tabLabels[viewFilters.qaTab]}</button>
    </div>

    <div class="card">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Mã hồ sơ</th>
              <th>Nội dung</th>
              <th>Bộ môn</th>
              <th>Nhà thầu</th>
              <th>Ngày / Giờ</th>
              <th>TVGS phụ trách</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            ${items.length === 0 ? '<tr><td colspan="8" class="empty-state">Chưa có hồ sơ trong mục này.</td></tr>' : items.map(q => `
              <tr>
                <td><strong style="color:var(--primary)">${escapeHtml(q.id)}</strong></td>
                <td style="font-weight:500;">${escapeHtml(q.title)}</td>
                <td>${escapeHtml(q.discipline)}</td>
                <td>${escapeHtml(q.contractor)}</td>
                <td>${formatDateVN(q.date)} ${q.time ? '<br><small style="color:#64748b">' + escapeHtml(q.time) + '</small>' : ''}</td>
                <td>${escapeHtml(q.reviewer)}</td>
                <td>
                  <span class="badge ${q.status === 'Đạt' ? 'badge-success' : q.status === 'Không đạt' ? 'badge-danger' : 'badge-warning'}">${escapeHtml(q.status)}</span>
                </td>
                <td>
                  <div style="display:flex;gap:6px;">
                    ${q.status !== 'Đạt' ? `<button class="btn btn-xs btn-success" onclick="updateQaStatus('${q.id}', 'Đạt')">Duyệt Đạt</button>` : ''}
                    ${q.status !== 'Không đạt' ? `<button class="btn btn-xs btn-danger-outline" onclick="updateQaStatus('${q.id}', 'Không đạt')">Không đạt</button>` : ''}
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function openQaModal() {
  openModal('Thêm hồ sơ / Yêu cầu nghiệm thu', `
    <form onsubmit="submitQaForm(event)">
      <div class="form-grid">
        <div class="form-group">
          <label class="form-label">Loại hồ sơ</label>
          <select class="select" name="category">
            <option value="rfi" ${viewFilters.qaTab === 'rfi' ? 'selected' : ''}>Phiếu nghiệm thu (RFI)</option>
            <option value="mar" ${viewFilters.qaTab === 'mar' ? 'selected' : ''}>Trình duyệt vật liệu (MAR)</option>
            <option value="shop" ${viewFilters.qaTab === 'shop' ? 'selected' : ''}>Bản vẽ Shopdrawing</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Bộ môn</label>
          <select class="select" name="discipline">
            <option value="Kết cấu">Kết cấu</option>
            <option value="Kiến trúc">Kiến trúc</option>
            <option value="MEP">MEP</option>
          </select>
        </div>
        <div class="form-group full">
          <label class="form-label">Nội dung nghiệm thu / Trình duyệt</label>
          <input class="input" type="text" name="title" placeholder="VD: Nghiệm thu thép dầm sàn tầng 13..." required />
        </div>
        <div class="form-group">
          <label class="form-label">Nhà thầu trình</label>
          <input class="input" type="text" name="contractor" value="Tổng thầu Coteccons" required />
        </div>
        <div class="form-group">
          <label class="form-label">TVGS phụ trách</label>
          <input class="input" type="text" name="reviewer" value="${escapeHtml(getCurrentRole().name)}" required />
        </div>
        <div class="form-group">
          <label class="form-label">Ngày thực hiện</label>
          <input class="input" type="date" name="date" value="${todayISO()}" required />
        </div>
        <div class="form-group">
          <label class="form-label">Giờ nghiệm thu (nếu có)</label>
          <input class="input" type="time" name="time" value="14:00" />
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Hủy</button>
        <button type="submit" class="btn btn-primary">Lưu hồ sơ</button>
      </div>
    </form>
  `);
}

function submitQaForm(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const cat = fd.get('category');
  const prefix = cat === 'rfi' ? 'RFI' : cat === 'mar' ? 'MAR' : 'SHOP';
  const newItem = {
    id: `${prefix}-2026-${String(appData.qaItems.length + 101)}`,
    category: cat,
    title: fd.get('title'),
    discipline: fd.get('discipline'),
    contractor: fd.get('contractor'),
    date: fd.get('date'),
    time: fd.get('time'),
    status: 'Chờ duyệt',
    reviewer: fd.get('reviewer')
  };
  appData.qaItems.unshift(newItem);
  viewFilters.qaTab = cat;
  saveAppData(appData);
  closeModal();
  showToast(`Đã thêm ${newItem.id}!`);
  renderCurrentView();
}

function updateQaStatus(id, status) {
  const item = appData.qaItems.find(q => q.id === id);
  if (!item) return;
  item.status = status;
  saveAppData(appData);
  showToast(`Đã cập nhật ${id}: ${status}`);
  renderCurrentView();
}

// ==========================================
// 5. NHÂN SỰ & PHÂN CÔNG
// ==========================================
function renderStaffView() {
  const isAdmin = hasPermission('manage_users');
  const canAttend = hasPermission('manage_staff');
  const activeUsers = appData.staff.filter(s => (s.accountStatus || 'Đang hoạt động') === 'Đang hoạt động').length;

  return `
    <div class="card" style="margin-bottom:16px;background:linear-gradient(135deg,#fffbeb,#ffffff);border-color:#fde68a;">
      <div class="card-header" style="margin-bottom:0;">
        <div>
          <h3 class="card-title" style="color:#92400e;">Quản trị hệ thống (Admin): KS. Nguyễn Văn Mai — Tư vấn giám sát trưởng</h3>
          <p style="font-size:12.5px;color:#78350f;margin-top:2px;">
            Admin có toàn quyền tạo tài khoản (user), phân quyền vai trò, khóa/mở khóa và quản lý chấm công các thành viên trong đoàn TVGS.
          </p>
        </div>
        ${isAdmin ? '<button class="btn btn-accent" onclick="openStaffModal()">+ Tạo User thành viên</button>' : '<span class="badge badge-neutral">Chỉ Admin (KS. Nguyễn Văn Mai) được tạo User</span>'}
      </div>
    </div>

    <div class="toolbar">
      <div class="filter-group">
        <span class="badge badge-info">User đang hoạt động: ${activeUsers}/${appData.staff.length}</span>
        <span class="badge badge-success">Có mặt / Hiện trường: ${appData.staff.filter(s => s.attendance === 'Có mặt' || s.attendance === 'Đi hiện trường').length}</span>
        <span class="badge badge-neutral">Nghỉ phép / Công tác: ${appData.staff.filter(s => s.attendance !== 'Có mặt' && s.attendance !== 'Đi hiện trường').length}</span>
      </div>
    </div>

    <div class="card">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Họ và tên</th>
              <th>Tài khoản (User)</th>
              <th>Quyền hệ thống</th>
              <th>Chấm công hôm nay</th>
              ${isAdmin ? '<th>Quản trị User</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${appData.staff.map(s => {
              const isMainAdmin = (s.username || '').toLowerCase() === 'admin.mai';
              const isRoleAdmin = s.accountRole === 'Admin' || isMainAdmin;
              const status = s.accountStatus || 'Đang hoạt động';
              return `
                <tr>
                  <td>
                    <strong>${escapeHtml(s.name)}</strong>
                    <div style="font-size:11.5px;color:#94a3b8;">${escapeHtml(s.id)}</div>
                  </td>
                  <td>
                    <code style="background:#f1f5f9;padding:3px 7px;border-radius:5px;font-size:12px;font-weight:600;color:#0f172a;">${escapeHtml(s.username || s.id.toLowerCase())}</code>
                    <div style="margin-top:4px;">
                      <span class="badge ${status === 'Đang hoạt động' ? 'badge-success' : 'badge-danger'}">${escapeHtml(status)}</span>
                    </div>
                  </td>
                  <td>
                    <span class="badge ${isRoleAdmin ? 'badge-warning' : s.accountRole === 'Thư ký' ? 'badge-info' : 'badge-neutral'}">${escapeHtml(s.accountRole || 'TVGS viên')}</span>
                  </td>
                  <td>
                    <select class="select" style="padding:5px 8px;font-size:12.5px;" ${canAttend ? '' : 'disabled'} onchange="updateAttendance('${s.id}', this.value)">
                      <option value="Có mặt" ${s.attendance === 'Có mặt' ? 'selected' : ''}>🟢 Có mặt (Văn phòng)</option>
                      <option value="Đi hiện trường" ${s.attendance === 'Đi hiện trường' ? 'selected' : ''}>🔵 Đi hiện trường</option>
                      <option value="Công tác" ${s.attendance === 'Công tác' ? 'selected' : ''}>🟡 Công tác ngoài</option>
                      <option value="Nghỉ phép" ${s.attendance === 'Nghỉ phép' ? 'selected' : ''}>⚪ Nghỉ phép</option>
                    </select>
                  </td>
                  ${isAdmin ? `
                    <td>
                      ${isMainAdmin
                        ? `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                             <span style="font-size:12px;color:#b45309;font-weight:600;">Quản trị viên chính</span>
                             <button class="btn btn-xs btn-outline" onclick="openStaffModal('${s.id}')">✏️ Sửa</button>
                           </div>`
                        : `<div style="display:flex;gap:6px;flex-wrap:wrap;">
                            <button class="btn btn-xs btn-outline" onclick="openStaffModal('${s.id}')">✏️ Sửa</button>
                            <button class="btn btn-xs btn-outline" onclick="toggleUserStatus('${s.id}')">${status === 'Đang hoạt động' ? 'Khóa' : 'Mở khóa'}</button>
                            <button class="btn btn-xs btn-danger-outline" onclick="deleteStaffUser('${s.id}')">Xóa</button>
                          </div>`
                      }
                    </td>
                  ` : ''}
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function toggleUserStatus(staffId) {
  if (!hasPermission('manage_users')) {
    showToast('Chỉ Admin (KS. Nguyễn Văn Mai) mới có quyền khóa/mở tài khoản.');
    return;
  }
  const person = appData.staff.find(s => s.id === staffId);
  if (!person) return;
  person.accountStatus = (person.accountStatus || 'Đang hoạt động') === 'Đang hoạt động' ? 'Tạm khóa' : 'Đang hoạt động';
  saveAppData(appData);
  showToast(`Tài khoản ${person.username || person.name}: ${person.accountStatus}`);
  renderCurrentView();
}

function deleteStaffUser(staffId) {
  if (!hasPermission('manage_users')) return;
  const person = appData.staff.find(s => s.id === staffId);
  if (!person) return;
  if (!confirm(`Xóa tài khoản user "${person.name}" (${person.username || person.id}) khỏi hệ thống?`)) return;
  appData.staff = appData.staff.filter(s => s.id !== staffId);
  saveAppData(appData);
  showToast(`Đã xóa user ${person.name}.`);
  renderCurrentView();
}

function updateAttendance(staffId, status) {
  const person = appData.staff.find(s => s.id === staffId);
  if (!person) return;
  person.attendance = status;
  saveAppData(appData);
  showToast(`Đã chấm công ${person.name}: ${status}`);
  renderCurrentView();
}

function slugifyUsername(fullName) {
  return String(fullName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

function syncUsernameFromFullName(val) {
  const userInput = document.getElementById('newUserUsernameInput');
  if (userInput) {
    userInput.value = slugifyUsername(val);
  }
}

function openStaffModal(editId) {
  if (!hasPermission('manage_users')) {
    showToast('Chỉ Admin (KS. Nguyễn Văn Mai) mới có quyền tạo/sửa User thành viên.');
    return;
  }
  const existing = editId ? (appData.staff || []).find(s => s.id === editId) : null;
  const isMainAdmin = existing && (existing.username || '').toLowerCase() === 'admin.mai';
  const curRole = (existing && existing.accountRole) || 'TVGS viên';

  openModal(existing ? `Sửa tài khoản — ${existing.name}` : 'Tạo tài khoản (User) thành viên Đoàn TVGS', `
    <form onsubmit="submitStaffForm(event, '${existing ? existing.id : ''}')">
      <div class="form-grid">
        <div class="form-group full">
          <label class="form-label">Họ và tên đầy đủ</label>
          <input class="input" type="text" name="name" value="${escapeHtml(existing ? existing.name : '')}" placeholder="VD: Nguyễn Minh Quang" ${existing ? '' : 'oninput="syncUsernameFromFullName(this.value)"'} required />
        </div>
        <div class="form-group">
          <label class="form-label">Tên đăng nhập (chữ thường)</label>
          <input class="input" type="text" id="newUserUsernameInput" name="username" value="${escapeHtml(existing ? (existing.username || '') : '')}" placeholder="nguyenminhquang" oninput="this.value=this.value.toLowerCase().replace(/\\s+/g,'')" ${isMainAdmin ? 'readonly' : ''} required />
        </div>
        <div class="form-group">
          <label class="form-label">Mật khẩu</label>
          <input class="input" type="text" name="password" value="${escapeHtml(existing ? (existing.password || 'Tvgs@2026') : 'Tvgs@2026')}" required />
        </div>
        <div class="form-group full">
          <label class="form-label">Quyền tài khoản</label>
          <select class="select" name="accountRole" ${isMainAdmin ? 'disabled' : ''}>
            <option value="TVGS viên" ${curRole === 'TVGS viên' ? 'selected' : ''}>TVGS viên (Nhập nhật ký hiện trường)</option>
            <option value="Thư ký" ${curRole === 'Thư ký' ? 'selected' : ''}>Thư ký công trường (Công văn & Báo cáo)</option>
            <option value="Admin" ${curRole === 'Admin' ? 'selected' : ''}>Phó trưởng đoàn / Đồng Admin</option>
          </select>
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Hủy</button>
        <button type="submit" class="btn btn-accent">${existing ? 'Lưu thay đổi' : 'Tạo User ngay'}</button>
      </div>
    </form>
  `);
}

function submitStaffForm(e, editId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const fullName = (fd.get('name') || '').trim();
  const rawUser = (fd.get('username') || '').trim() || slugifyUsername(fullName);
  const existing = editId ? (appData.staff || []).find(s => s.id === editId) : null;

  if (existing) {
    const isMainAdmin = (existing.username || '').toLowerCase() === 'admin.mai';
    existing.name = fullName;
    if (!isMainAdmin) {
      existing.username = rawUser.toLowerCase().replace(/\s+/g, '');
      const newRole = fd.get('accountRole') || existing.accountRole;
      existing.accountRole = newRole;
      existing.role = newRole;
    }
    existing.password = (fd.get('password') || 'Tvgs@2026').trim();
    saveAppData(appData);
    closeModal();
    showToast(`Đã cập nhật tài khoản "${existing.username}" (${existing.name})!`);
    renderCurrentView();
    return;
  }

  const newStaff = {
    id: `NS-${String(appData.staff.length + 1).padStart(2, '0')}`,
    name: fullName,
    username: slugifyUsername(rawUser) || rawUser.toLowerCase(),
    password: (fd.get('password') || 'Tvgs@2026').trim(),
    accountRole: fd.get('accountRole'),
    accountStatus: 'Đang hoạt động',
    role: fd.get('accountRole'),
    specialty: '',
    zone: '',
    phone: '',
    attendance: 'Có mặt'
  };
  appData.staff.push(newStaff);
  saveAppData(appData);
  closeModal();
  showToast(`Đã tạo tài khoản user "${newStaff.username}" cho ${newStaff.name}.`);
  renderCurrentView();
}

// ==========================================
// 6. CÔNG VĂN & BÁO CÁO
// ==========================================
function formatTimePrefixVN(isoStr) {
  if (!isoStr) return '';
  const dt = new Date(isoStr);
  if (isNaN(dt.getTime())) return '';
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${hh}:${mm} `;
}

function renderDocsView() {
  const defaultRange = getTuesdayReportRange();
  const reportFromDate = viewFilters.reportFromDate || defaultRange.from;
  const reportToDate = viewFilters.reportToDate || defaultRange.to;
  const isAllWeeks = !!viewFilters.reportAllWeeks;
  const matchReportPeriod = (item) => isAllWeeks ? true : isItemInTuesday17hRange(item, reportFromDate, reportToDate);
  const periodTitleText = isAllWeeks ? 'Tất cả các tuần' : `${formatDateVN(reportFromDate)} → ${formatDateVN(reportToDate)}`;

  const prevStart = new Date(defaultRange.from + 'T12:00:00');
  prevStart.setDate(prevStart.getDate() - 7);
  const prevRange = { from: toLocalISO(prevStart), to: defaultRange.from };
  const docsPeriod = viewFilters.docsPeriod || 'current_week';
  const matchDocsPeriod = (item) => {
    if (docsPeriod === 'all') return true;
    if (docsPeriod === 'prev_week') return isItemInTuesday17hRange(item, prevRange.from, prevRange.to);
    return isItemInTuesday17hRange(item, defaultRange.from, defaultRange.to);
  };
  const docsPeriodTitle = docsPeriod === 'all'
    ? 'Tất cả các tuần'
    : docsPeriod === 'prev_week'
      ? `Tuần trước: 17h ${formatDateVN(prevRange.from)} → 17h ${formatDateVN(prevRange.to)}`
      : `Tuần này: 17h ${formatDateVN(defaultRange.from)} → 17h ${formatDateVN(defaultRange.to)}`;

  const filteredDocs = appData.documents.filter(d =>
    (viewFilters.docsDirection === 'all' || d.direction === viewFilters.docsDirection) &&
    matchDocsPeriod(d)
  );
  const activeDocs = filteredDocs.filter(d => d.status !== 'Đã hoàn thành').length;
  const presentStaff = appData.staff.filter(s => s.attendance === 'Có mặt' || s.attendance === 'Đi hiện trường').length;
  const volumes = appData.contractVolumes || [];

  // Lọc nhật ký trong kỳ báo cáo (17h Thứ 3 -> 17h Thứ 3 tuần sau, hoặc Tất cả các tuần)
  const diariesUpToDate = appData.diaries.filter(d => matchReportPeriod(d));
  const diaryRecItems = diariesUpToDate
    .map(d => {
      const recText = getDiaryRecommendationText(d);
      const workerTag = (d.workers > 0 || d.workersRequired > 0)
        ? `[Nhân công: ${d.workers || 0}${d.workersRequired ? '/' + d.workersRequired : ''}] `
        : '';
      const combined = (workerTag + recText).trim();
      return combined ? { date: d.date, timeIso: d.updatedAt || d.createdAt || '', author: d.author, text: combined } : null;
    })
    .filter(Boolean);
  const generalRecs = (appData.generalRecommendations || []).filter(r => matchReportPeriod(r));
  const totalRecCount = diaryRecItems.length + generalRecs.length;

  return `
    <div class="report-summary-box" style="margin-bottom:20px;">
      <div class="card-header report-top-header" style="margin-bottom:10px;align-items:flex-start;">
        <div>
          <h3 class="card-title">BÁO CÁO TUẦN TVGS — ${escapeHtml(appData.project.name)}</h3>
          <p style="font-size:12px;color:#64748b;">
            ${isAllWeeks
              ? 'Kỳ báo cáo: <strong>Toàn bộ tất cả các tuần</strong>'
              : `Kỳ (17h T3 → 17h T3): <strong>17h ${formatDateVN(reportFromDate)}</strong> → <strong>17h ${formatDateVN(reportToDate)}</strong>`
            }
          </p>
        </div>
        <div class="report-controls no-print">
          <div class="report-date-row">
            <input class="input" type="date" value="${reportFromDate}" onchange="viewFilters.reportAllWeeks=false;viewFilters.reportFromDate=this.value;renderCurrentView()" />
            <span style="font-size:12px;color:#64748b;font-weight:600;">→</span>
            <input class="input" type="date" value="${reportToDate}" onchange="viewFilters.reportAllWeeks=false;viewFilters.reportToDate=this.value;renderCurrentView()" />
          </div>
          <div class="report-btn-row" style="gap:6px;">
            <div class="tab-pills">
              <button class="tab-pill ${!isAllWeeks && reportFromDate === defaultRange.from ? 'active' : ''}" onclick="resetReportToCurrentTuesdayWeek()">Tuần này</button>
              <button class="tab-pill ${!isAllWeeks && reportToDate === defaultRange.from ? 'active' : ''}" onclick="showReportPrevTuesdayWeek()">Tuần trước</button>
              <button class="tab-pill ${isAllWeeks ? 'active' : ''}" onclick="showReportAllWeeks()">Tất cả</button>
            </div>
            <button class="btn btn-xs btn-outline" onclick="exportSummaryCSV()">⬇ Excel</button>
            <button class="btn btn-xs btn-primary" onclick="window.print()">🖨 In / PDF</button>
          </div>
        </div>
      </div>

      <!-- PHẦN I: KHỐI LƯỢNG THI CÔNG LŨY KẾ SO VỚI HỢP ĐỒNG -->
      <div class="card" style="margin-top:16px;">
        <div class="card-header">
          <h4 class="card-title">I. Khối lượng thi công thực tế & Lũy kế so với Hợp đồng</h4>
          ${canManageContractVolumes() ? '<button class="btn btn-xs btn-primary no-print" onclick="openVolumeModal()">+ Thêm hạng mục HĐ</button>' : '<span class="badge badge-neutral no-print">Chỉ Admin chỉnh sửa</span>'}
        </div>
        <!-- Desktop Table (co gọn vừa khít màn hình, đủ 7 cột) -->
        <div class="table-wrap report-vol-desktop">
          <table style="width:100%;font-size:12.5px;">
            <thead>
              <tr>
                <th style="padding:7px 4px;width:34px;text-align:center;">STT</th>
                <th style="padding:7px 6px;">Hạng mục</th>
                <th style="padding:7px 5px;width:48px;">ĐVT</th>
                <th style="padding:7px 6px;width:96px;">Mới nhất</th>
                <th style="padding:7px 6px;width:120px;text-align:right;" title="Trong tuần / Lũy kế / Tổng Hợp đồng">Tuần / LK / HĐ</th>
                <th style="padding:7px 6px;width:118px;">Tỷ lệ HT</th>
                <th style="padding:7px 6px;width:88px;text-align:center;">Ngày HT</th>
                <th style="padding:7px 6px;width:98px;text-align:center;">Nhanh / Chậm</th>
              </tr>
            </thead>
            <tbody>
              ${volumes.length === 0 ? '<tr><td colspan="8" class="empty-state">Chưa có hạng mục khối lượng hợp đồng.</td></tr>' : volumes.map((v, idx) => {
                const weekQty = isAllWeeks ? getVolumeWeeklyQty(v, '2000-01-01', defaultRange.to) : getVolumeWeeklyQty(v, reportFromDate, reportToDate);
                const pct = v.contractQty > 0 ? Math.min(100, (v.cumulativeQty / v.contractQty) * 100) : 0;
                const pctText = pct.toFixed(1) + '%';
                const meta = getVolumeScheduleMeta(v);
                return `
                  <tr>
                    <td style="padding:7px 4px;text-align:center;font-weight:700;color:var(--primary);">${idx + 1}</td>
                    <td style="padding:7px 6px;">
                      <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
                        <strong style="font-size:13px;">${escapeHtml(v.name)}</strong>
                        ${canManageContractVolumes() ? `<span class="no-print" style="display:inline-flex;gap:2px;">
                          <button type="button" style="border:none;background:none;cursor:pointer;font-size:11.5px;color:#64748b;padding:1px 2px;" onclick="openVolumeModal('${v.id}')" title="Sửa hạng mục">✏️</button>
                          <button type="button" style="border:none;background:none;cursor:pointer;font-size:11.5px;color:#dc2626;padding:1px 2px;" onclick="deleteVolumeItem('${v.id}')" title="Xóa hạng mục">🗑</button>
                        </span>` : ''}
                      </div>
                      <small style="color:#94a3b8;font-size:11px;">CN: ${formatDateVN(v.updatedDate)}</small>
                    </td>
                    <td style="padding:7px 5px;">${escapeHtml(v.unit)}</td>
                    <td style="padding:7px 6px;">
                      ${canManageContractVolumes() ? `<div class="no-print">
                        <input class="input" type="number" step="any" min="0" id="volAdd_${v.id}" placeholder="+ SL" style="width:74px;padding:3px 6px;font-size:12px;" onchange="addInlineVolume('${v.id}', 'volAdd_${v.id}')" onkeydown="if(event.key==='Enter'){event.preventDefault();this.blur();}" />
                      </div>` : ''}
                      <div style="font-size:11px;color:#64748b;margin-top:2px;">+${Number(v.recentQty || 0).toLocaleString('vi-VN')} ${escapeHtml(v.unit)}</div>
                    </td>
                    <td style="padding:7px 6px;text-align:right;white-space:nowrap;" title="Trong tuần: ${weekQty} / Lũy kế: ${v.cumulativeQty} / Tổng HĐ: ${v.contractQty}">
                      <strong style="color:#d97706;font-size:13px;">${weekQty.toLocaleString('vi-VN')}</strong><span style="color:#94a3b8;">/</span><strong style="color:var(--primary);font-size:13.5px;">${Number(v.cumulativeQty || 0).toLocaleString('vi-VN')}</strong><span style="color:#64748b;font-size:12px;">/${Number(v.contractQty || 0).toLocaleString('vi-VN')}</span>
                    </td>
                    <td style="padding:7px 6px;">
                      <div style="display:flex;align-items:center;gap:5px;">
                        <div class="progress-track" style="flex:1;height:6px;">
                          <div class="progress-fill" style="width:${pct}%;background:${pct >= 100 ? '#15803d' : '#144d3f'}"></div>
                        </div>
                        <span style="font-size:11.5px;font-weight:700;min-width:38px;text-align:right;">${pctText}</span>
                      </div>
                    </td>
                    <td style="padding:7px 6px;text-align:center;white-space:nowrap;font-size:12px;color:#334155;">
                      ${meta.completionDate ? formatDateVN(meta.completionDate) : '<span style="color:#94a3b8;">—</span>'}
                    </td>
                    <td style="padding:7px 6px;text-align:center;white-space:nowrap;">
                      ${renderVolumeVarianceBadge(meta.varianceDays, false)}
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <!-- Mobile Compact Cards (100% vừa màn hình điện thoại, đủ Ngày HT & Nhanh/Chậm) -->
        <div class="report-vol-mobile">
          ${volumes.length === 0 ? '<div class="empty-state" style="padding:18px 8px;font-size:12.5px;">Chưa có hạng mục khối lượng hợp đồng.</div>' : volumes.map((v, idx) => {
            const weekQty = isAllWeeks ? getVolumeWeeklyQty(v, '2000-01-01', defaultRange.to) : getVolumeWeeklyQty(v, reportFromDate, reportToDate);
            const pct = v.contractQty > 0 ? Math.min(100, (v.cumulativeQty / v.contractQty) * 100) : 0;
            const pctText = pct.toFixed(1) + '%';
            const meta = getVolumeScheduleMeta(v);
            return `
              <div class="vol-mobile-card">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                  <div style="display:flex;align-items:center;gap:5px;min-width:0;flex-wrap:wrap;">
                    <strong style="font-size:15px;color:#111827;line-height:1.35;"><span style="color:var(--primary);margin-right:4px;">${idx + 1}.</span>${escapeHtml(v.name)}</strong>
                    ${canManageContractVolumes() ? `<button type="button" class="no-print" style="border:none;background:none;cursor:pointer;font-size:14px;padding:0 3px;" onclick="openVolumeModal('${v.id}')" title="Sửa">✏️</button>
                    <button type="button" class="no-print" style="border:none;background:none;cursor:pointer;font-size:14px;padding:0 3px;" onclick="deleteVolumeItem('${v.id}')" title="Xóa">🗑</button>` : ''}
                  </div>
                  <div style="font-size:14.5px;font-weight:700;color:var(--primary);white-space:nowrap;" title="Trong tuần / Lũy kế / Tổng HĐ">
                    <span style="color:#d97706;">${weekQty.toLocaleString('vi-VN')}</span>/${Number(v.cumulativeQty || 0).toLocaleString('vi-VN')}/${Number(v.contractQty || 0).toLocaleString('vi-VN')} ${escapeHtml(v.unit)} <span style="color:#475569;">(${pctText})</span>
                  </div>
                </div>
                <div class="progress-track" style="height:7px;margin:8px 0;">
                  <div class="progress-fill" style="width:${pct}%;background:${pct >= 100 ? '#15803d' : '#144d3f'};"></div>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                  <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:13px;color:#334155;">
                    <span>HT: <strong>${meta.completionDate ? formatDateVN(meta.completionDate) : '—'}</strong></span>
                    ${renderVolumeVarianceBadge(meta.varianceDays, false)}
                  </div>
                  <div class="no-print" style="display:flex;align-items:center;gap:6px;">
                    <span style="font-size:13px;color:#64748b;">+${Number(v.recentQty || 0).toLocaleString('vi-VN')}</span>
                    ${canManageContractVolumes() ? `<input class="input" type="number" step="any" min="0" id="volAddMob_${v.id}" placeholder="+ SL" style="width:78px;padding:5px 8px;font-size:14px;" onchange="addInlineVolume('${v.id}', 'volAddMob_${v.id}')" onkeydown="if(event.key==='Enter'){event.preventDefault();this.blur();}" />` : ''}
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <!-- PHẦN II: TỔNG HỢP KIẾN NGHỊ (2 CỘT: NHẬT KÝ TVGS & KIẾN NGHỊ CHUNG) -->
      <div class="card" style="margin-top:16px;">
        <div class="card-header">
          <h4 class="card-title">II. Tổng hợp Kiến nghị (${periodTitleText})</h4>
          <span class="badge badge-warning">${totalRecCount} kiến nghị</span>
        </div>

        <div class="grid-equal" style="margin-bottom:0;">
          <!-- Cột 1: Kiến nghị từ Nhật ký TVGS -->
          <div style="background:#f8fafc;border:1px solid var(--border);border-radius:10px;padding:14px;">
            <div class="card-header" style="margin-bottom:10px;">
              <h5 style="font-size:13.5px;font-weight:700;color:#0f172a;">1. Kiến nghị từ Nhật ký Tư vấn giám sát</h5>
              <span class="badge badge-info">${diaryRecItems.length} kiến nghị</span>
            </div>
            ${diaryRecItems.length === 0
              ? '<div class="empty-state" style="padding:28px 12px;font-size:12.5px;">Chưa có kiến nghị nào từ Nhật ký trong kỳ báo cáo này.</div>'
              : `<div style="display:flex;flex-direction:column;gap:8px;">
                  ${diaryRecItems.map(it => `
                    <div style="background:#ffffff;border:1px solid var(--border);border-radius:8px;padding:8px 11px;font-size:12.5px;line-height:1.45;color:#0f172a;white-space:pre-line;">
                      <span style="font-weight:700;color:#144d3f;">${formatTimePrefixVN(it.timeIso)}${formatDateVN(it.date)}</span>
                      <span style="color:#64748b;"> (${escapeHtml(it.author)})</span>: ${escapeHtml(it.text)}
                    </div>
                  `).join('')}
                </div>`
            }
          </div>

          <!-- Cột 2: Kiến nghị chung của các thành viên trong đoàn -->
          <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:14px;display:flex;flex-direction:column;">
            <div class="card-header" style="margin-bottom:10px;">
              <h5 style="font-size:13.5px;font-weight:700;color:#92400e;">2. Kiến nghị chung của các thành viên trong đoàn</h5>
              <button class="btn btn-xs btn-accent no-print" onclick="openGeneralRecModal()">+ Thêm kiến nghị chung</button>
            </div>
            ${generalRecs.length === 0
              ? '<div class="empty-state" style="padding:28px 12px;font-size:12.5px;">Chưa có kiến nghị chung nào. Bấm <strong>"+ Thêm kiến nghị chung"</strong> để các thành viên trong đoàn đóng góp ý kiến.</div>'
              : `<div style="display:flex;flex-direction:column;gap:8px;">
                  ${generalRecs.map(r => `
                    <div style="background:#ffffff;border:1px solid #fde68a;border-radius:8px;padding:8px 11px;display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                      <div style="font-size:12.5px;line-height:1.45;color:#0f172a;">
                        <span style="font-weight:700;color:#92400e;">${formatTimePrefixVN(r.updatedAt || r.createdAt)}${formatDateVN(r.date)}</span>
                        <span style="color:#64748b;"> (${escapeHtml(r.author)})</span>:
                        ${escapeHtml(r.content)}
                      </div>
                      <div style="display:flex;gap:4px;flex-shrink:0;" class="no-print">
                        ${canEditGeneralRecItem(r) ? `<button class="btn btn-xs btn-outline" style="padding:2px 7px;font-size:10.5px;" onclick="openGeneralRecModal('${r.id}')">Sửa</button>
                        <button class="btn btn-xs btn-danger-outline" style="padding:2px 6px;font-size:10.5px;" onclick="deleteGeneralRec('${r.id}')">Xóa</button>` : ''}
                      </div>
                    </div>
                  `).join('')}
                </div>`
            }
          </div>
        </div>
      </div>
    </div>

    <!-- PHẦN III: CÔNG VĂN ĐI / ĐẾN & NHẬN HỒ SƠ -->
    <div class="toolbar no-print">
      <div class="tab-pills">
        <button class="tab-pill ${viewFilters.docsDirection === 'all' ? 'active' : ''}" onclick="viewFilters.docsDirection='all';renderCurrentView()">Tất cả</button>
        <button class="tab-pill ${viewFilters.docsDirection === 'Đi' ? 'active' : ''}" onclick="viewFilters.docsDirection='Đi';renderCurrentView()">Công văn Đi</button>
        <button class="tab-pill ${viewFilters.docsDirection === 'Đến' ? 'active' : ''}" onclick="viewFilters.docsDirection='Đến';renderCurrentView()">Công văn Đến</button>
        <button class="tab-pill ${viewFilters.docsDirection === 'Nhận hồ sơ' ? 'active' : ''}" onclick="viewFilters.docsDirection='Nhận hồ sơ';renderCurrentView()">Nhận hồ sơ</button>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-primary" onclick="openDocModal()">+ Nhập / Upload công văn & hồ sơ</button>
      </div>
    </div>

    <div class="card" id="docsDirectorySection">
      <div class="card-header">
        <div>
          <h4 class="card-title">III. Danh mục Công văn & Nhận hồ sơ TVGS</h4>
          <p style="font-size:12px;color:#64748b;margin-top:2px;">${docsPeriodTitle}</p>
        </div>
        <div class="tab-pills no-print">
          <button class="tab-pill ${docsPeriod === 'current_week' ? 'active' : ''}" onclick="viewFilters.docsPeriod='current_week';renderCurrentView()">Tuần này</button>
          <button class="tab-pill ${docsPeriod === 'prev_week' ? 'active' : ''}" onclick="viewFilters.docsPeriod='prev_week';renderCurrentView()">Tuần trước</button>
          <button class="tab-pill ${docsPeriod === 'all' ? 'active' : ''}" onclick="viewFilters.docsPeriod='all';renderCurrentView()">Tất cả</button>
        </div>
      </div>
      <!-- Desktop Table (co gọn vừa khít màn hình, không bị tên file dài đẩy tràn cột) -->
      <div class="table-wrap report-vol-desktop">
        <table style="width:100%;font-size:12.5px;">
          <thead>
            <tr>
              <th style="padding:7px 6px;width:82px;">Phân loại</th>
              <th style="padding:7px 6px;width:130px;">Số hiệu</th>
              <th style="padding:7px 6px;width:86px;">Ngày</th>
              <th style="padding:7px 6px;">Trích yếu nội dung</th>
              <th style="padding:7px 6px;width:115px;">Đơn vị</th>
              <th style="padding:7px 6px;width:130px;">File đính kèm</th>
              <th style="padding:7px 6px;width:126px;">Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            ${filteredDocs.length === 0 ? '<tr><td colspan="7" class="empty-state">Chưa có công văn hoặc hồ sơ nào trong kỳ báo cáo này.</td></tr>' : filteredDocs.map(d => {
              const shortFileName = d.attachmentName && d.attachmentName.length > 16
                ? d.attachmentName.slice(0, 14) + '…'
                : (d.attachmentName || '');
              return `
              <tr>
                <td style="padding:7px 6px;"><span class="badge ${d.direction === 'Đi' ? 'badge-info' : d.direction === 'Nhận hồ sơ' ? 'badge-success' : 'badge-neutral'}">${d.direction === 'Nhận hồ sơ' ? 'Nhận hồ sơ' : 'CV ' + escapeHtml(d.direction)}</span></td>
                <td style="padding:7px 6px;"><strong>${escapeHtml(d.number)}</strong></td>
                <td style="padding:7px 6px;white-space:nowrap;">${formatDateVN(d.date)}</td>
                <td style="padding:7px 6px;">${escapeHtml(d.subject)}</td>
                <td style="padding:7px 6px;">${escapeHtml(d.partner)}</td>
                <td style="padding:7px 6px;">
                  <span class="badge ${d.source === 'Google Drive' ? 'badge-success' : d.source === 'AI (Texo E)' ? 'badge-warning' : 'badge-neutral'}" style="font-size:11px;">${escapeHtml(d.source || 'Nhập trực tiếp')}</span>
                  ${d.attachmentName ? (
                    d.attachmentData
                      ? `<div style="margin-top:4px;"><button class="btn btn-xs btn-outline" style="color:var(--primary);max-width:124px;overflow:hidden;text-overflow:ellipsis;display:inline-block;" title="Xem / Tải: ${escapeHtml(d.attachmentName)}" onclick="openAttachmentViewer('doc', '${d.id}')">👁 ${escapeHtml(shortFileName)}</button></div>`
                      : `<div style="font-size:11px;color:#64748b;margin-top:3px;max-width:124px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escapeHtml(d.attachmentName)}">📎 ${escapeHtml(shortFileName)}</div>`
                  ) : ''}
                </td>
                <td style="padding:7px 6px;">
                  <div style="display:flex;flex-direction:column;align-items:flex-start;gap:4px;">
                    <span class="badge ${d.status === 'Đã hoàn thành' ? 'badge-success' : d.status === 'Chờ phản hồi' ? 'badge-warning' : 'badge-info'}">${escapeHtml(d.status)}</span>
                    <span class="no-print" style="display:inline-flex;gap:4px;align-items:center;">
                      ${canEditDocItem(d) ? `<button type="button" class="btn btn-xs btn-outline" style="padding:2px 6px;font-size:11px;" onclick="openDocModal('${d.id}')" title="Sửa công văn">✏️ Sửa</button>
                      <button type="button" style="border:none;background:none;cursor:pointer;font-size:12px;color:#dc2626;padding:1px 3px;" onclick="deleteDoc('${d.id}')" title="Xóa công văn">🗑</button>` : ''}
                    </span>
                  </div>
                </td>
              </tr>
            `;
            }).join('')}
          </tbody>
        </table>
      </div>

      <!-- Mobile Compact Cards (100% vừa 1 màn hình điện thoại, không cuộn ngang) -->
      <div class="report-vol-mobile">
        ${filteredDocs.length === 0 ? '<div class="empty-state" style="padding:18px 8px;font-size:13.5px;">Chưa có công văn nào trong kỳ báo cáo này.</div>' : filteredDocs.map(d => `
          <div class="vol-mobile-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:5px;">
              <div style="display:flex;align-items:center;gap:6px;min-width:0;flex-wrap:wrap;">
                <span class="badge ${d.direction === 'Đi' ? 'badge-info' : d.direction === 'Nhận hồ sơ' ? 'badge-success' : 'badge-neutral'}" style="font-size:11.5px;">${d.direction === 'Nhận hồ sơ' ? 'Nhận hồ sơ' : 'CV ' + escapeHtml(d.direction)}</span>
                <strong style="font-size:14.5px;color:#111827;">${escapeHtml(d.number)}</strong>
              </div>
              <span style="font-size:12.5px;color:#64748b;white-space:nowrap;">${formatDateVN(d.date)}</span>
            </div>
            <div style="font-size:14px;color:#1f2937;line-height:1.45;margin-bottom:6px;">${escapeHtml(d.subject)}</div>
            <div style="font-size:12.5px;color:#475569;margin-bottom:7px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
              <span><strong>Đơn vị:</strong> ${escapeHtml(d.partner)}</span>
              <span class="badge ${d.source === 'AI (Texo E)' ? 'badge-warning' : 'badge-neutral'}" style="font-size:11px;">${escapeHtml(d.source || 'Nhập trực tiếp')}</span>
              ${d.attachmentName ? (
                d.attachmentData
                  ? `<button class="btn btn-xs btn-outline" style="color:var(--primary);font-size:12px;padding:3px 8px;max-width:100%;overflow:hidden;text-overflow:ellipsis;" title="${escapeHtml(d.attachmentName)}" onclick="openAttachmentViewer('doc', '${d.id}')">👁 Xem file (${escapeHtml(d.attachmentName.length > 18 ? d.attachmentName.slice(0, 15) + '…' : d.attachmentName)})</button>`
                  : `<span style="font-size:12px;color:#64748b;max-width:100%;overflow:hidden;text-overflow:ellipsis;">📎 ${escapeHtml(d.attachmentName.length > 18 ? d.attachmentName.slice(0, 15) + '…' : d.attachmentName)}</span>`
              ) : ''}
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding-top:6px;border-top:1px solid var(--border);">
              <span class="badge ${d.status === 'Đã hoàn thành' ? 'badge-success' : d.status === 'Chờ phản hồi' ? 'badge-warning' : 'badge-info'}" style="font-size:12px;">${escapeHtml(d.status)}</span>
              <div class="no-print" style="display:flex;align-items:center;gap:6px;">
                ${canEditDocItem(d) ? `<button type="button" class="btn btn-xs btn-outline" style="padding:4px 9px;font-size:12px;" onclick="openDocModal('${d.id}')">✏️ Sửa</button>
                <button type="button" class="btn btn-xs btn-danger-outline" style="padding:4px 8px;font-size:12px;" onclick="deleteDoc('${d.id}')">🗑 Xóa</button>` : ''}
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function openGeneralRecModal(editId) {
  const existing = editId ? (appData.generalRecommendations || []).find(r => r.id === editId) : null;
  if (existing && !canEditGeneralRecItem(existing)) {
    showToast('Bạn chỉ được sửa kiến nghị của chính mình. Chỉ Admin mới được sửa mọi nội dung.');
    return;
  }
  const rDate = (existing && existing.date) || todayISO();
  const rTopic = (existing && existing.topic) || 'Chung';

  openModal(existing ? 'Sửa kiến nghị chung' : 'Thêm kiến nghị chung của thành viên trong đoàn', `
    <form onsubmit="submitGeneralRecForm(event, '${existing ? existing.id : ''}')">
      <div class="form-grid">
        <div class="form-group">
          <label class="form-label">Ngày kiến nghị</label>
          <input class="input" type="date" name="date" value="${escapeHtml(rDate)}" required />
        </div>
        <div class="form-group">
          <label class="form-label">Chủ đề (tùy chọn)</label>
          <select class="select" name="topic">
            <option value="Chung" ${rTopic === 'Chung' ? 'selected' : ''}>Kiến nghị chung</option>
            <option value="Tiến độ & Phối hợp" ${rTopic === 'Tiến độ & Phối hợp' ? 'selected' : ''}>Tiến độ & Phối hợp</option>
            <option value="Kỹ thuật & Hồ sơ" ${rTopic === 'Kỹ thuật & Hồ sơ' ? 'selected' : ''}>Kỹ thuật & Hồ sơ</option>
            <option value="An toàn & Vệ sinh" ${rTopic === 'An toàn & Vệ sinh' ? 'selected' : ''}>An toàn & Vệ sinh</option>
            <option value="Nội bộ đoàn TVGS" ${rTopic === 'Nội bộ đoàn TVGS' ? 'selected' : ''}>Nội bộ đoàn TVGS</option>
          </select>
        </div>
        <div class="form-group full">
          <label class="form-label">Nội dung kiến nghị</label>
          <textarea class="textarea" style="min-height:95px;" name="content" placeholder="Nhập nội dung kiến nghị gửi Trưởng đoàn / Chủ đầu tư / Nhà thầu Delta..." required>${escapeHtml(existing ? existing.content : '')}</textarea>
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Hủy</button>
        <button type="submit" class="btn btn-accent">${existing ? 'Lưu thay đổi' : 'Lưu kiến nghị chung'}</button>
      </div>
    </form>
  `);
}

function submitGeneralRecForm(e, editId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  if (!appData.generalRecommendations) appData.generalRecommendations = [];
  const existing = editId ? appData.generalRecommendations.find(r => r.id === editId) : null;
  if (existing) {
    existing.date = fd.get('date') || todayISO();
    existing.updatedAt = new Date().toISOString();
    existing.topic = fd.get('topic') || 'Chung';
    existing.content = (fd.get('content') || '').trim();
    saveAppData(appData);
    closeModal();
    showToast('Đã cập nhật kiến nghị chung.');
    renderCurrentView();
  } else {
    const nowIso = new Date().toISOString();
    appData.generalRecommendations.unshift({
      id: `KNC-${Date.now().toString().slice(-6)}`,
      date: fd.get('date') || todayISO(),
      createdAt: nowIso,
      updatedAt: nowIso,
      topic: fd.get('topic') || 'Chung',
      content: (fd.get('content') || '').trim(),
      author: getCurrentRole().name
    });
    saveAppData(appData);
    closeModal();
    showToast('Đã lưu kiến nghị chung vào Báo cáo.');
    renderCurrentView();
  }
}

function deleteGeneralRec(id) {
  const target = (appData.generalRecommendations || []).find(r => r.id === id);
  if (target && !canEditGeneralRecItem(target)) {
    showToast('Bạn không có quyền xóa kiến nghị này.');
    return;
  }
  if (!confirm('Xóa kiến nghị chung này?')) return;
  appData.generalRecommendations = (appData.generalRecommendations || []).filter(r => r.id !== id);
  saveAppData(appData);
  showToast('Đã xóa kiến nghị chung.');
  renderCurrentView();
}

function addInlineVolume(volId, inputId) {
  if (!canManageContractVolumes()) {
    showToast('Chỉ Admin mới có quyền chỉnh sửa trực tiếp bảng khối lượng hợp đồng.');
    return;
  }
  const input = document.getElementById(inputId || `volAdd_${volId}`);
  const added = input ? Number(input.value) : 0;
  if (!added || added <= 0) return;
  if (input) input.value = '';
  const item = (appData.contractVolumes || []).find(v => v.id === volId);
  if (!item) return;
  item.recentQty = added;
  item.cumulativeQty = Number(((Number(item.cumulativeQty) || 0) + added).toFixed(2));
  item.updatedDate = todayISO();
  if (!Array.isArray(item.inlineLogs)) item.inlineLogs = [];
  item.inlineLogs.push({ date: todayISO(), createdAt: new Date().toISOString(), qty: added });
  saveAppData(appData);
  showToast(`Đã tự động cộng +${added} ${item.unit} vào lũy kế "${item.name}" (Tổng: ${item.cumulativeQty}).`);
  renderCurrentView();
}

function deleteVolumeItem(volId) {
  if (!canManageContractVolumes()) {
    showToast('Chỉ Admin mới có quyền xóa hạng mục khối lượng hợp đồng.');
    return;
  }
  const item = (appData.contractVolumes || []).find(v => v.id === volId);
  if (!item) return;
  if (!confirm(`Xóa hạng mục "${item.name}" khỏi bảng khối lượng hợp đồng?`)) return;
  appData.contractVolumes = (appData.contractVolumes || []).filter(v => v.id !== volId);
  saveAppData(appData);
  showToast(`Đã xóa hạng mục "${item.name}".`);
  renderCurrentView();
}

function openVolumeModal(editId) {
  if (!canManageContractVolumes()) {
    showToast('Chỉ Admin mới có quyền thêm/sửa hạng mục khối lượng hợp đồng.');
    return;
  }
  const existing = editId ? (appData.contractVolumes || []).find(v => v.id === editId) : null;
  const existingVar = existing && existing.varianceDays !== undefined && existing.varianceDays !== '' ? Number(existing.varianceDays) : 0;
  const varType = existingVar < 0 ? 'delay' : existingVar > 0 ? 'ahead' : 'ontime';
  const varAbs = Math.abs(existingVar) || '';
  openModal(existing ? `Sửa hạng mục khối lượng — ${existing.name}` : 'Thêm hạng mục khối lượng theo Hợp đồng', `
    <form onsubmit="submitVolumeForm(event, '${existing ? existing.id : ''}')">
      <div class="form-grid">
        <div class="form-group full">
          <label class="form-label">Tên hạng mục thi công</label>
          <input class="input" type="text" name="name" value="${escapeHtml(existing ? existing.name : '')}" placeholder="VD: Cọc khoan nhồi D1200, Tường vây, Bê tông dầm sàn..." required />
        </div>
        <div class="form-group">
          <label class="form-label">Đơn vị tính</label>
          <input class="input" type="text" name="unit" value="${escapeHtml(existing ? existing.unit : '')}" placeholder="cọc, tấm, m³, tấn, m²..." required />
        </div>
        <div class="form-group">
          <label class="form-label">Tổng khối lượng Hợp đồng</label>
          <input class="input" type="number" step="any" min="0" name="contractQty" value="${existing ? existing.contractQty : ''}" required />
        </div>
        <div class="form-group">
          <label class="form-label">Lũy kế đã thực hiện</label>
          <input class="input" type="number" step="any" min="0" name="cumulativeQty" value="${existing ? existing.cumulativeQty : 0}" required />
        </div>
        <div class="form-group">
          <label class="form-label">Thực hiện mới nhất (kỳ này)</label>
          <input class="input" type="number" step="any" min="0" name="recentQty" value="${existing ? existing.recentQty : 0}" required />
        </div>
        <div class="form-group">
          <label class="form-label">Ngày hoàn thành (KH)</label>
          <input class="input" type="date" name="completionDate" value="${escapeHtml((existing && existing.completionDate) || '')}" />
        </div>
        <div class="form-group">
          <label class="form-label">Trạng thái & Số ngày nhanh / chậm</label>
          <div style="display:grid;grid-template-columns:1fr 90px;gap:6px;">
            <select class="select" name="varianceType">
              <option value="ontime" ${varType === 'ontime' ? 'selected' : ''}>Đúng hạn</option>
              <option value="delay" ${varType === 'delay' ? 'selected' : ''}>Chậm (ngày)</option>
              <option value="ahead" ${varType === 'ahead' ? 'selected' : ''}>Nhanh (ngày)</option>
            </select>
            <input class="input" type="number" inputmode="numeric" min="0" name="varianceAbsDays" value="${varAbs}" placeholder="Số ngày" />
          </div>
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Hủy</button>
        <button type="submit" class="btn btn-primary">${existing ? 'Lưu thay đổi' : 'Lưu hạng mục'}</button>
      </div>
    </form>
  `);
}

function submitVolumeForm(e, editId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  if (!appData.contractVolumes) appData.contractVolumes = [];
  const existing = editId ? appData.contractVolumes.find(v => v.id === editId) : null;
  const vType = fd.get('varianceType') || 'ontime';
  const vAbs = Math.abs(Number(fd.get('varianceAbsDays')) || 0);
  const parsedVar = vType === 'delay' ? -vAbs : vType === 'ahead' ? vAbs : 0;
  if (existing) {
    existing.name = (fd.get('name') || '').trim();
    existing.unit = (fd.get('unit') || '').trim();
    existing.recentQty = Number(fd.get('recentQty')) || 0;
    existing.cumulativeQty = Number(fd.get('cumulativeQty')) || 0;
    existing.contractQty = Number(fd.get('contractQty')) || 0;
    existing.completionDate = (fd.get('completionDate') || '').trim();
    existing.varianceDays = parsedVar;
    existing.updatedDate = todayISO();
    saveAppData(appData);
    closeModal();
    showToast(`Đã cập nhật hạng mục "${existing.name}".`);
    renderCurrentView();
  } else {
    appData.contractVolumes.push({
      id: `KL-${Date.now().toString().slice(-5)}`,
      name: (fd.get('name') || '').trim(),
      unit: (fd.get('unit') || '').trim(),
      recentQty: Number(fd.get('recentQty')) || 0,
      cumulativeQty: Number(fd.get('cumulativeQty')) || 0,
      contractQty: Number(fd.get('contractQty')) || 0,
      completionDate: (fd.get('completionDate') || '').trim(),
      varianceDays: parsedVar,
      updatedDate: todayISO()
    });
    saveAppData(appData);
    closeModal();
    showToast('Đã thêm hạng mục khối lượng hợp đồng.');
    renderCurrentView();
  }
}

function openAddVolumeModal(volId) {
  const item = (appData.contractVolumes || []).find(v => v.id === volId);
  if (!item) return;
  openModal(`Cộng khối lượng thực hiện — ${item.name}`, `
    <form onsubmit="submitAddVolumeForm(event, '${item.id}')">
      <div class="form-grid">
        <div class="form-group full">
          <div style="font-size:13px;color:#475569;background:#f8fafc;padding:10px;border-radius:8px;border:1px solid var(--border);">
            Lũy kế hiện tại: <strong>${item.cumulativeQty.toLocaleString('vi-VN')} / ${item.contractQty.toLocaleString('vi-VN')} ${escapeHtml(item.unit)}</strong>
          </div>
        </div>
        <div class="form-group full">
          <label class="form-label">Khối lượng thực hiện thêm (${escapeHtml(item.unit)})</label>
          <input class="input" type="number" step="any" min="0" name="addedQty" placeholder="VD: 2" required />
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Hủy</button>
        <button type="submit" class="btn btn-primary">Cập nhật lũy kế</button>
      </div>
    </form>
  `);
}

function submitAddVolumeForm(e, volId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const added = Number(fd.get('addedQty')) || 0;
  const item = (appData.contractVolumes || []).find(v => v.id === volId);
  if (!item) return;
  item.recentQty = added;
  item.cumulativeQty = Number((item.cumulativeQty + added).toFixed(2));
  item.updatedDate = todayISO();
  saveAppData(appData);
  closeModal();
  showToast(`Đã cộng +${added} ${item.unit} vào lũy kế "${item.name}".`);
  renderCurrentView();
}

function openTexoAiModal() {
  const defaultRange = getTuesdayReportRange();
  const reportFromDate = viewFilters.reportFromDate || defaultRange.from;
  const reportToDate = viewFilters.reportToDate || defaultRange.to;
  const autoBullets = appData.diaries
    .filter(d => d.date && d.date >= reportFromDate && d.date <= reportToDate)
    .slice(0, 3)
    .map(d => {
      const txt = getDiaryRecommendationText(d);
      return txt ? `[${formatDateVN(d.date)} - ${d.location || d.workItem}]: ${txt.replace(/\n+/g, '; ')}` : '';
    })
    .filter(Boolean)
    .join('\n');

  openModal('✨ Tổng hợp công văn bằng AI (Texo E)', `
    <form onsubmit="submitTexoAiForm(event)">
      <div class="form-grid">
        <div class="form-group full">
          <div style="font-size:12.5px;color:#92400e;background:#fffbeb;border:1px solid #fde68a;padding:10px 12px;border-radius:8px;">
            Dán nội dung tổng hợp từ <strong>Texo E</strong> hoặc dùng bản nháp tự động gom từ kiến nghị Nhật ký hiện trường bên dưới để phát hành thành Công văn TVGS.
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Số hiệu công văn</label>
          <input class="input" type="text" name="number" value="${appData.documents.length + 46}/CV-TVGS94LD" required />
        </div>
        <div class="form-group">
          <label class="form-label">Đơn vị nhận</label>
          <input class="input" type="text" name="partner" value="Nhà thầu Delta" required />
        </div>
        <div class="form-group full">
          <label class="form-label">Nội dung tổng hợp từ Texo E / Nhật ký TVGS</label>
          <textarea class="textarea" style="min-height:110px;" name="subject" required>${escapeHtml(autoBullets ? 'V/v đôn đốc khắc phục kiến nghị hiện trường: ' + autoBullets : 'Tổng hợp kiến nghị kỹ thuật, vật tư và an toàn từ Texo E')}</textarea>
        </div>
        <div class="form-group full">
          <label class="form-label">Đính kèm file xuất từ Texo E (PDF / DOCX - tùy chọn)</label>
          <input class="input" type="file" id="texoFileInput" accept=".pdf,.doc,.docx,.xlsx,.png,.jpg" />
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Hủy</button>
        <button type="submit" class="btn btn-accent">Lưu công văn từ AI (Texo E)</button>
      </div>
    </form>
  `);
}

function submitTexoAiForm(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const fileInput = document.getElementById('texoFileInput');
  const file = fileInput && fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
  const finishSave = (fileData, driveMeta) => {
    appData.documents.unshift({
      id: `CV-2026-${String(appData.documents.length + 46)}`,
      direction: 'Đi',
      number: fd.get('number'),
      date: todayISO(),
      subject: fd.get('subject'),
      partner: fd.get('partner'),
      status: 'Đang theo dõi',
      source: 'AI (Texo E)',
      attachmentName: file ? file.name : '',
      attachmentData: fileData || '',
      driveUrl: driveMeta ? driveMeta.driveUrl : '',
      previewUrl: driveMeta ? driveMeta.previewUrl : '',
      downloadUrl: driveMeta ? driveMeta.downloadUrl : ''
    });
    saveAppData(appData);
    closeModal();
    showToast('Đã lưu công văn tổng hợp từ AI (Texo E)!');
    renderCurrentView();
  };
  if (file) {
    if (getDriveScriptUrl()) showToast('☁️ Đang tải file công văn lên Google Drive...');
    readAttachmentFile(file, (dataUrl, _isImg, driveMeta) => finishSave(dataUrl, driveMeta), 'CongVan');
  } else finishSave('', null);
}

function openDocModal(editId) {
  const existing = editId ? (appData.documents || []).find(d => d.id === editId) : null;
  if (existing && !canEditDocItem(existing)) {
    showToast('Bạn chỉ được sửa công văn / hồ sơ do chính mình tạo. Chỉ Admin và Thư ký mới có quyền sửa mọi công văn.');
    return;
  }
  const dDir = (existing && existing.direction) || 'Đi';
  const dDate = (existing && existing.date) || todayISO();
  const dPartner = (existing && existing.partner) || 'Nhà thầu Delta';
  const dStatus = (existing && existing.status) || 'Đang theo dõi';

  openModal(existing ? `Sửa công văn / hồ sơ — ${existing.number}` : 'Nhập / Upload công văn & nhận hồ sơ', `
    <form onsubmit="submitDocForm(event, '${existing ? existing.id : ''}')">
      <div class="form-grid">
        <div class="form-group">
          <label class="form-label">Phân loại</label>
          <select class="select" name="direction">
            <option value="Đi" ${dDir === 'Đi' ? 'selected' : ''}>Công văn Đi</option>
            <option value="Đến" ${dDir === 'Đến' ? 'selected' : ''}>Công văn Đến</option>
            <option value="Nhận hồ sơ" ${dDir === 'Nhận hồ sơ' ? 'selected' : ''}>Nhận hồ sơ</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Số hiệu văn bản</label>
          <input class="input" type="text" name="number" value="${escapeHtml(existing ? existing.number : '')}" placeholder="VD: 46/CV-TVGS94LD" required />
        </div>
        <div class="form-group">
          <label class="form-label">Ngày văn bản</label>
          <input class="input" type="date" name="date" value="${escapeHtml(dDate)}" required />
        </div>
        <div class="form-group">
          <label class="form-label">Đơn vị gửi / nhận</label>
          <input class="input" type="text" name="partner" value="${escapeHtml(dPartner)}" required />
        </div>
        <div class="form-group full">
          <label class="form-label">Trích yếu nội dung</label>
          <textarea class="textarea" name="subject" required>${escapeHtml(existing ? existing.subject : '')}</textarea>
        </div>
        <div class="form-group">
          <label class="form-label">Trạng thái xử lý</label>
          <select class="select" name="status">
            <option value="Đang theo dõi" ${dStatus === 'Đang theo dõi' ? 'selected' : ''}>Đang theo dõi</option>
            <option value="Chờ phản hồi" ${dStatus === 'Chờ phản hồi' ? 'selected' : ''}>Chờ phản hồi</option>
            <option value="Đã hoàn thành" ${dStatus === 'Đã hoàn thành' ? 'selected' : ''}>Đã hoàn thành</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Upload file công văn (PDF/DOCX/Ảnh)</label>
          <input class="input" type="file" id="docFileInput" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg" />
          ${existing && existing.attachmentName ? `<small style="color:#64748b;">Đang giữ file cũ: ${escapeHtml(existing.attachmentName)}. Chọn file mới nếu muốn thay.</small>` : ''}
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Hủy</button>
        <button type="submit" class="btn btn-primary">${existing ? 'Lưu thay đổi' : 'Lưu công văn'}</button>
      </div>
    </form>
  `);
}

function submitDocForm(e, editId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const fileInput = document.getElementById('docFileInput');
  const file = fileInput && fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
  const existing = editId ? (appData.documents || []).find(d => d.id === editId) : null;

  const finishSave = (fileData, driveMeta) => {
    if (existing) {
      existing.direction = fd.get('direction');
      existing.number = fd.get('number');
      existing.date = fd.get('date');
      existing.subject = fd.get('subject');
      existing.partner = fd.get('partner');
      existing.status = fd.get('status');
      if (file) {
        existing.source = driveMeta ? 'Google Drive' : 'Upload file';
        existing.attachmentName = file.name;
        existing.attachmentData = fileData || '';
        existing.driveUrl = driveMeta ? driveMeta.driveUrl : '';
        existing.previewUrl = driveMeta ? driveMeta.previewUrl : '';
        existing.downloadUrl = driveMeta ? driveMeta.downloadUrl : '';
      }
      saveAppData(appData);
      closeModal();
      showToast(`Đã cập nhật công văn "${existing.number}"!`);
      if (viewFilters.docsDirection !== 'all' && viewFilters.docsDirection !== existing.direction) {
        viewFilters.docsDirection = 'all';
      }
      if (currentView !== 'docs') switchView('docs');
      else renderCurrentView();
      setTimeout(() => {
        const el = document.getElementById('docsDirectorySection');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      const savedDir = fd.get('direction');
      appData.documents.unshift({
        id: `CV-2026-${Date.now().toString().slice(-5)}`,
        direction: savedDir,
        number: fd.get('number'),
        date: fd.get('date'),
        createdAt: new Date().toISOString(),
        author: getCurrentRole().name,
        subject: fd.get('subject'),
        partner: fd.get('partner'),
        status: fd.get('status'),
        source: file ? (driveMeta ? 'Google Drive' : 'Upload file') : 'Nhập trực tiếp',
        attachmentName: file ? file.name : '',
        attachmentData: fileData || '',
        driveUrl: driveMeta ? driveMeta.driveUrl : '',
        previewUrl: driveMeta ? driveMeta.previewUrl : '',
        downloadUrl: driveMeta ? driveMeta.downloadUrl : ''
      });
      saveAppData(appData);
      closeModal();
      showToast(driveMeta ? 'Đã lưu & tải file lên Google Drive!' : 'Đã lưu công văn / hồ sơ!');
      if (viewFilters.docsDirection !== 'all' && viewFilters.docsDirection !== savedDir) {
        viewFilters.docsDirection = 'all';
      }
      if (viewFilters.docsPeriod === 'prev_week') {
        viewFilters.docsPeriod = 'current_week';
      }
      if (currentView !== 'docs') switchView('docs');
      else renderCurrentView();
      setTimeout(() => {
        const el = document.getElementById('docsDirectorySection');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };
  if (file) {
    if (getDriveScriptUrl()) showToast('☁️ Đang tải file công văn lên Google Drive...');
    readAttachmentFile(file, (dataUrl, _isImg, driveMeta) => finishSave(dataUrl, driveMeta), 'CongVan');
  } else finishSave('', null);
}

function deleteDoc(id) {
  const target = (appData.documents || []).find(d => d.id === id);
  if (!target) return;
  if (!canEditDocItem(target)) {
    showToast('Bạn không có quyền xóa công văn / hồ sơ này.');
    return;
  }
  if (!confirm(`Xóa công văn "${target.number}"?`)) return;
  appData.documents = (appData.documents || []).filter(d => d.id !== id);
  saveAppData(appData);
  showToast(`Đã xóa công văn "${target.number}".`);
  renderCurrentView();
}

function exportSummaryCSV() {
  const defaultRange = getTuesdayReportRange();
  const reportFromDate = viewFilters.reportFromDate || defaultRange.from;
  const reportToDate = viewFilters.reportToDate || defaultRange.to;
  const isAllWeeks = !!viewFilters.reportAllWeeks;
  const volumes = appData.contractVolumes || [];
  const diariesInPeriod = isAllWeeks ? appData.diaries : appData.diaries.filter(d => isItemInTuesday17hRange(d, reportFromDate, reportToDate));
  const generalRecs = isAllWeeks ? (appData.generalRecommendations || []) : (appData.generalRecommendations || []).filter(r => isItemInTuesday17hRange(r, reportFromDate, reportToDate));

  const rows = [
    ['BÁO CÁO TUẦN TVGS - DỰ ÁN 94 LÒ ĐÚC', isAllWeeks ? 'Kỳ báo cáo: Toàn bộ tất cả các tuần' : `Kỳ báo cáo: 17h ${formatDateVN(reportFromDate)} đến 17h ${formatDateVN(reportToDate)}`],
    [],
    ['I. KHỐI LƯỢNG THI CÔNG LŨY KẾ SO VỚI HỢP ĐỒNG'],
    ['STT', 'Hạng mục thi công', 'ĐVT', 'Trong tuần', 'Lũy kế thực hiện', 'Tổng theo Hợp đồng', 'Tỷ lệ hoàn thành (%)', 'Ngày hoàn thành', 'Nhanh/Chậm (ngày)'],
    ...volumes.map((v, idx) => {
      const weekQty = isAllWeeks ? getVolumeWeeklyQty(v, '2000-01-01', defaultRange.to) : getVolumeWeeklyQty(v, reportFromDate, reportToDate);
      const pct = v.contractQty > 0 ? ((v.cumulativeQty / v.contractQty) * 100).toFixed(1) + '%' : '0%';
      const meta = getVolumeScheduleMeta(v);
      const varLabel = meta.varianceDays < 0 ? `Chậm ${Math.abs(meta.varianceDays)} ngày` : meta.varianceDays > 0 ? `Nhanh ${meta.varianceDays} ngày` : 'Đúng hạn';
      return [idx + 1, v.name, v.unit, weekQty, v.cumulativeQty, v.contractQty, pct, meta.completionDate ? formatDateVN(meta.completionDate) : '', varLabel];
    }),
    [],
    ['II.1. TỔNG HỢP KIẾN NGHỊ TỪ NHẬT KÝ GIÁM SÁT'],
    ['Ngày', 'Kỹ sư trực', 'Hạng mục', 'Nhân công (TT/YC)', 'Nội dung kiến nghị'],
    ...diariesInPeriod.map(d => {
      const workerRatio = (d.workers > 0 || d.workersRequired > 0) ? `${d.workers || 0}/${d.workersRequired || 0}` : '';
      return [d.date, d.author, d.workItem || '', workerRatio, getDiaryRecommendationText(d)];
    }),
    [],
    ['II.2. KIẾN NGHỊ CHUNG CỦA CÁC THÀNH VIÊN TRONG ĐOÀN'],
    ['Ngày', 'Thành viên', 'Nội dung kiến nghị'],
    ...generalRecs.map(r => [r.date, r.author, r.content])
  ];
  const csvContent = '\uFEFF' + rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `BaoCao_Tuan_TVGS_94LoDuc_${reportFromDate}_den_${reportToDate}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`Đã xuất Báo cáo tuần (${formatDateVN(reportFromDate)} → ${formatDateVN(reportToDate)}) ra Excel/CSV.`);
}

// ==========================================
// QUICK ACTION & INIT
// ==========================================
function openQuickActionModal() {
  openModal('Thao tác nhanh tại hiện trường', `
    <div style="display:grid;gap:10px;">
      <button class="btn btn-primary" onclick="closeModal();openDiaryModal()">📝 Ghi nhật ký giám sát ca trực</button>
      <button class="btn btn-accent" onclick="closeModal();openScheduleModal()">📅 Thêm hạng mục tiến độ nhà thầu</button>
      <button class="btn btn-outline" onclick="closeModal();openDocModal()">📄 Nhập / Upload công văn đi - đến</button>
    </div>
  `);
}

// ==========================================
// 7. QUẢN LÝ TIẾN ĐỘ NHÀ THẦU
// ==========================================
function renderScheduleStatusBadge(status) {
  if (status === 'Chậm tiến độ') return '<span class="badge badge-danger">Chậm tiến độ</span>';
  if (status === 'Nguy cơ chậm') return '<span class="badge badge-warning">Nguy cơ chậm</span>';
  if (status === 'Hoàn thành') return '<span class="badge badge-info">Hoàn thành</span>';
  return '<span class="badge badge-success">Đúng tiến độ</span>';
}

function renderScheduleView() {
  const list = appData.contractorSchedules || [];
  const contractors = Array.from(new Set(list.map(i => i.contractor)));

  const filtered = list.filter(i => {
    const matchC = viewFilters.scheduleContractor === 'all' || i.contractor === viewFilters.scheduleContractor;
    const matchS = viewFilters.scheduleStatus === 'all' || i.status === viewFilters.scheduleStatus;
    return matchC && matchS;
  });

  const onTrackCount = list.filter(i => i.status === 'Đúng tiến độ' || i.status === 'Hoàn thành').length;
  const riskCount = list.filter(i => i.status === 'Nguy cơ chậm').length;
  const delayedCount = list.filter(i => i.status === 'Chậm tiến độ').length;
  const avgActual = list.length ? Math.round(list.reduce((s, i) => s + Number(i.actualPct || 0), 0) / list.length) : 0;

  return `
    <div class="kpi-grid">
      <div class="card kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Tiến độ trung bình các gói</span>
          <span class="kpi-icon" style="background:#eff6ff;color:#2563eb;">📊</span>
        </div>
        <div class="kpi-value">${avgActual}%</div>
        <div class="kpi-meta">Theo dõi ${list.length} hạng mục của ${contractors.length} nhà thầu</div>
      </div>
      <div class="card kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Đúng / Vượt tiến độ</span>
          <span class="kpi-icon" style="background:#ecfdf5;color:#059669;">✅</span>
        </div>
        <div class="kpi-value">${onTrackCount}</div>
        <div class="kpi-meta">Bám sát mốc kế hoạch hợp đồng</div>
      </div>
      <div class="card kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Nguy cơ chậm</span>
          <span class="kpi-icon" style="background:#fffbeb;color:#d97706;">⏱️</span>
        </div>
        <div class="kpi-value">${riskCount}</div>
        <div class="kpi-meta">Cần TVGS đôn đốc sát sao</div>
      </div>
      <div class="card kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Đang chậm tiến độ</span>
          <span class="kpi-icon" style="background:#fef2f2;color:#dc2626;">🚨</span>
        </div>
        <div class="kpi-value" style="color:${delayedCount > 0 ? '#dc2626' : 'inherit'}">${delayedCount}</div>
        <div class="kpi-meta">Cần yêu cầu biện pháp bù tiến độ</div>
      </div>
    </div>

    <div class="toolbar">
      <div class="filter-group">
        <select class="select" onchange="viewFilters.scheduleContractor=this.value;renderCurrentView()">
          <option value="all" ${viewFilters.scheduleContractor === 'all' ? 'selected' : ''}>Tất cả nhà thầu</option>
          ${contractors.map(c => `<option value="${escapeHtml(c)}" ${viewFilters.scheduleContractor === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
        </select>
        <select class="select" onchange="viewFilters.scheduleStatus=this.value;renderCurrentView()">
          <option value="all" ${viewFilters.scheduleStatus === 'all' ? 'selected' : ''}>Tất cả trạng thái</option>
          <option value="Đúng tiến độ" ${viewFilters.scheduleStatus === 'Đúng tiến độ' ? 'selected' : ''}>Đúng tiến độ</option>
          <option value="Nguy cơ chậm" ${viewFilters.scheduleStatus === 'Nguy cơ chậm' ? 'selected' : ''}>Nguy cơ chậm</option>
          <option value="Chậm tiến độ" ${viewFilters.scheduleStatus === 'Chậm tiến độ' ? 'selected' : ''}>Chậm tiến độ</option>
          <option value="Hoàn thành" ${viewFilters.scheduleStatus === 'Hoàn thành' ? 'selected' : ''}>Hoàn thành</option>
        </select>
      </div>
      <button class="btn btn-primary" onclick="openScheduleModal()">+ Thêm hạng mục tiến độ</button>
    </div>

    <div class="card">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Nhà thầu & Hạng mục</th>
              <th>Thời gian kế hoạch</th>
              <th style="min-width:190px;">Kế hoạch vs Thực tế</th>
              <th>Chênh lệch</th>
              <th>Trạng thái</th>
              <th>Ghi chú / Biện pháp bù tiến độ</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.length === 0 ? '<tr><td colspan="7" class="empty-state">Không có hạng mục tiến độ nào phù hợp.</td></tr>' : filtered.map(item => {
              const diffPct = item.actualPct - item.plannedPct;
              const barColor = item.status === 'Chậm tiến độ' ? '#ef4444' : item.status === 'Nguy cơ chậm' ? '#f59e0b' : '#10b981';
              const varText = item.varianceDays < 0
                ? `<span style="color:#dc2626;font-weight:700;">Chậm ${Math.abs(item.varianceDays)} ngày</span>`
                : item.varianceDays > 0
                  ? `<span style="color:#059669;font-weight:700;">Sớm ${item.varianceDays} ngày</span>`
                  : `<span style="color:#475569;font-weight:600;">Đúng hạn</span>`;
              return `
                <tr>
                  <td>
                    <div style="font-weight:700;color:var(--text-main);">${escapeHtml(item.packageName)}</div>
                    <div style="font-size:12px;color:var(--primary);font-weight:600;margin-top:2px;">${escapeHtml(item.contractor)} • <span style="color:#94a3b8;font-weight:400;">${escapeHtml(item.id)}</span></div>
                  </td>
                  <td style="white-space:nowrap;font-size:12.5px;">
                    ${formatDateVN(item.startDate)}<br>→ <strong>${formatDateVN(item.endDate)}</strong>
                  </td>
                  <td>
                    <div style="font-size:11.5px;color:#64748b;display:flex;justify-content:space-between;margin-bottom:3px;">
                      <span>Kế hoạch: <strong>${item.plannedPct}%</strong></span>
                      <span>Thực tế: <strong style="color:${barColor}">${item.actualPct}%</strong> (${diffPct >= 0 ? '+' : ''}${diffPct}%)</span>
                    </div>
                    <div class="progress-track" style="height:6px;margin-bottom:4px;">
                      <div class="progress-fill" style="width:${item.plannedPct}%;background:#94a3b8;"></div>
                    </div>
                    <div class="progress-track" style="height:8px;">
                      <div class="progress-fill" style="width:${item.actualPct}%;background:${barColor};"></div>
                    </div>
                  </td>
                  <td style="white-space:nowrap;">${varText}</td>
                  <td>${renderScheduleStatusBadge(item.status)}</td>
                  <td style="font-size:12.5px;color:#475569;max-width:260px;">${escapeHtml(item.note || '—')}</td>
                  <td>
                    <div style="display:flex;gap:6px;">
                      <button class="btn btn-xs btn-outline" onclick="openUpdateScheduleModal('${item.id}')">Cập nhật</button>
                      ${hasPermission('manage_docs') ? `<button class="btn btn-xs btn-danger-outline" onclick="deleteSchedule('${item.id}')">Xóa</button>` : ''}
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function openScheduleModal() {
  const savedGeminiKey = localStorage.getItem('tvgs_gemini_api_key') || '';
  openModal('Thêm mốc tiến độ / Upload file mềm', `
    <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:14px;margin-bottom:16px;">
      <div style="font-weight:700;color:#92400e;font-size:13.5px;margin-bottom:4px;">
        📤 Tự động nạp mốc tiến độ từ File mềm (Excel / CSV / PDF / Ảnh)
      </div>
      <p style="font-size:12px;color:#78350f;margin-bottom:10px;">
        Hỗ trợ <strong>Excel (.xlsx, .xls)</strong>, <strong>CSV</strong>, và bóc tách <strong>PDF / Ảnh chụp bảng tiến độ</strong> bằng <strong>AI Gemini</strong> (đọc được cả PDF scan & biểu đồ Gantt).
      </p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px;">
        <input class="input" type="file" id="scheduleFileUpload" accept=".xlsx,.xls,.csv,.pdf,.png,.jpg,.jpeg,.mpp,.txt" style="flex:1;min-width:200px;padding:6px 8px;font-size:12.5px;" />
        <button type="button" class="btn btn-accent btn-sm" onclick="handleScheduleFileUpload()">✨ Đọc & Nạp mốc</button>
        <button type="button" class="btn btn-outline btn-xs" onclick="downloadScheduleTemplate()">⬇ Tải file mẫu CSV</button>
      </div>
      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
        <input class="input" type="password" id="geminiApiKeyInput" value="${escapeHtml(savedGeminiKey)}" placeholder="Dán Gemini API Key của bạn (lưu riêng trên máy để đọc PDF bằng AI)..." style="flex:1;min-width:200px;padding:5px 8px;font-size:12px;" onchange="localStorage.setItem('tvgs_gemini_api_key', this.value.trim())" />
        <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener" style="font-size:11.5px;color:#2563eb;text-decoration:underline;white-space:nowrap;">Lấy Key miễn phí ↗</a>
      </div>
      <div id="scheduleUploadStatus" style="font-size:12px;margin-top:8px;color:#059669;font-weight:600;"></div>
    </div>

    <div style="font-size:12px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:10px;">
      Hoặc nhập bổ sung 1 mốc thủ công
    </div>

    <form onsubmit="submitScheduleForm(event)">
      <div class="form-grid">
        <div class="form-group full">
          <label class="form-label">Tên nhà thầu</label>
          <input class="input" type="text" name="contractor" value="Nhà thầu Delta" required />
        </div>
        <div class="form-group full">
          <label class="form-label">Hạng mục / Gói thầu thi công</label>
          <input class="input" type="text" name="packageName" value="Cọc khoan nhồi và Tường vây" required />
        </div>
        <div class="form-group">
          <label class="form-label">Ngày bắt đầu kế hoạch</label>
          <input class="input" type="date" name="startDate" value="${todayISO()}" required />
        </div>
        <div class="form-group">
          <label class="form-label">Ngày kết thúc kế hoạch</label>
          <input class="input" type="date" name="endDate" value="${todayISO()}" required />
        </div>
        <div class="form-group">
          <label class="form-label">% Kế hoạch hiện tại</label>
          <input class="input" type="number" min="0" max="100" name="plannedPct" value="50" required />
        </div>
        <div class="form-group">
          <label class="form-label">% Thực tế đạt được</label>
          <input class="input" type="number" min="0" max="100" name="actualPct" value="50" required />
        </div>
        <div class="form-group">
          <label class="form-label">Chênh lệch ngày (- chậm / + sớm)</label>
          <input class="input" type="number" name="varianceDays" value="0" required />
        </div>
        <div class="form-group">
          <label class="form-label">Đánh giá trạng thái</label>
          <select class="select" name="status">
            <option value="Đúng tiến độ">Đúng tiến độ</option>
            <option value="Nguy cơ chậm">Nguy cơ chậm</option>
            <option value="Chậm tiến độ">Chậm tiến độ</option>
            <option value="Hoàn thành">Hoàn thành</option>
          </select>
        </div>
        <div class="form-group full">
          <label class="form-label">Ghi chú nguyên nhân / Yêu cầu bù tiến độ</label>
          <textarea class="textarea" name="note" placeholder="Nêu vướng mắc, nhân lực, vật tư và biện pháp đôn đốc..."></textarea>
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Hủy</button>
        <button type="submit" class="btn btn-primary">Lưu mốc thủ công</button>
      </div>
    </form>
  `);
}

function downloadScheduleTemplate() {
  const rows = [
    ['Nhà thầu', 'Hạng mục thi công', 'Ngày bắt đầu (YYYY-MM-DD)', 'Ngày kết thúc (YYYY-MM-DD)', '% Kế hoạch', '% Thực tế', 'Chênh lệch ngày', 'Trạng thái', 'Ghi chú'],
    ['Nhà thầu Delta', 'Thi công cọc khoan nhồi', '2026-12-20', '2027-02-15', '20', '20', '0', 'Đúng tiến độ', 'Mốc từ tiến độ tổng được duyệt'],
    ['Nhà thầu Delta', 'Thi công tường vây', '2026-12-25', '2027-03-01', '10', '8', '-2', 'Nguy cơ chậm', 'Đang triển khai theo kế hoạch']
  ];
  const csvContent = '\uFEFF' + rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Mau_TienDo_NhaThau_94LoDuc.csv';
  a.click();
  URL.revokeObjectURL(url);
  showToast('Đã tải file mẫu CSV tiến độ.');
}

function parseCSVText(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim() !== '');
  return lines.map(line => {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') { current += '"'; i++; }
        else inQuotes = !inQuotes;
      } else if ((ch === ',' || ch === ';') && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  });
}

function normalizeDateCell(val) {
  if (val === null || val === undefined || val === '') return todayISO();
  // Hỗ trợ số ngày tuần tự của Excel (VD: 46375)
  if (typeof val === 'number' && val > 30000 && val < 70000) {
    const dt = new Date(Math.round((val - 25569) * 86400 * 1000));
    if (!isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  }
  const s = String(val).trim();
  if (/^\d{5}$/.test(s)) {
    const num = Number(s);
    if (num > 30000 && num < 70000) {
      const dt = new Date(Math.round((num - 25569) * 86400 * 1000));
      if (!isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
    }
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dm4 = s.match(/(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/);
  if (dm4) return `${dm4[3]}-${dm4[2].padStart(2, '0')}-${dm4[1].padStart(2, '0')}`;
  const dm2 = s.match(/(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2})\b/);
  if (dm2) return `20${dm2[3]}-${dm2[2].padStart(2, '0')}-${dm2[1].padStart(2, '0')}`;
  return todayISO();
}

function ingestScheduleRows(rows, fileName) {
  if (!appData.contractorSchedules) appData.contractorSchedules = [];
  let added = 0;

  // Tự động dò dòng tiêu đề & vị trí cột thông minh (hỗ trợ cả file mẫu lẫn file MS Project / Excel bất kỳ)
  let headerIdx = -1;
  let colMap = { contractor: -1, task: -1, start: -1, end: -1, planned: -1, actual: -1, variance: -1, status: -1, note: -1 };

  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const cells = (rows[i] || []).map(c => String(c || '').toLowerCase().trim());
    const joined = cells.join(' ');
    if (/hạng mục|tên công việc|công tác|task name|nội dung|gói thầu|bắt đầu|start/i.test(joined)) {
      headerIdx = i;
      cells.forEach((c, idx) => {
        if (/nhà thầu|đơn vị|contractor/i.test(c) && colMap.contractor === -1) colMap.contractor = idx;
        else if (/hạng mục|tên công việc|công tác|task|nội dung|gói thầu|package/i.test(c) && colMap.task === -1) colMap.task = idx;
        else if (/bắt đầu|khởi công|start/i.test(c) && colMap.start === -1) colMap.start = idx;
        else if (/kết thúc|hoàn thành|finish|end/i.test(c) && !/%/.test(c) && colMap.end === -1) colMap.end = idx;
        else if (/kế hoạch|planned/i.test(c) && colMap.planned === -1) colMap.planned = idx;
        else if (/thực tế|actual|% hoàn thành|progress/i.test(c) && colMap.actual === -1) colMap.actual = idx;
        else if (/chênh lệch|variance/i.test(c) && colMap.variance === -1) colMap.variance = idx;
        else if (/trạng thái|status/i.test(c) && colMap.status === -1) colMap.status = idx;
        else if (/ghi chú|note/i.test(c) && colMap.note === -1) colMap.note = idx;
      });
      break;
    }
  }

  // Fallback theo file mẫu nếu không dò được tiêu đề
  if (colMap.task === -1) {
    colMap = { contractor: 0, task: 1, start: 2, end: 3, planned: 4, actual: 5, variance: 6, status: 7, note: 8 };
  }

  const startRow = headerIdx >= 0 ? headerIdx + 1 : 0;
  for (let i = startRow; i < rows.length; i++) {
    const r = rows[i];
    if (!r || r.length === 0) continue;
    const taskVal = String(r[colMap.task] || '').trim();
    if (!taskVal || taskVal.length < 2) continue;
    const contractorVal = colMap.contractor >= 0 && r[colMap.contractor] ? String(r[colMap.contractor]).trim() : 'Nhà thầu Delta';
    const startVal = colMap.start >= 0 ? normalizeDateCell(r[colMap.start]) : todayISO();
    const endVal = colMap.end >= 0 ? normalizeDateCell(r[colMap.end]) : startVal;
    const planned = colMap.planned >= 0 ? (Number(String(r[colMap.planned] || '0').replace(/[^0-9.\-]/g, '')) || 0) : 0;
    const actual = colMap.actual >= 0 ? (Number(String(r[colMap.actual] || '0').replace(/[^0-9.\-]/g, '')) || 0) : 0;
    const variance = colMap.variance >= 0 ? (Number(String(r[colMap.variance] || '0').replace(/[^0-9.\-]/g, '')) || 0) : 0;
    const statusRaw = colMap.status >= 0 ? String(r[colMap.status] || '').trim() : '';
    const status = statusRaw || (actual >= 100 ? 'Hoàn thành' : variance < -3 ? 'Chậm tiến độ' : variance < 0 ? 'Nguy cơ chậm' : 'Đúng tiến độ');
    const noteVal = colMap.note >= 0 && r[colMap.note] ? String(r[colMap.note]).trim() : `Tự động nạp từ file: ${fileName}`;

    appData.contractorSchedules.unshift({
      id: `TD-${String(appData.contractorSchedules.length + 1).padStart(2, '0')}`,
      contractor: contractorVal,
      packageName: taskVal,
      startDate: startVal,
      endDate: endVal,
      plannedPct: Math.min(100, Math.max(0, planned)),
      actualPct: Math.min(100, Math.max(0, actual)),
      varianceDays: variance,
      status: status,
      note: noteVal
    });
    added++;
  }
  return added;
}

function handleScheduleFileUpload() {
  const input = document.getElementById('scheduleFileUpload');
  const statusEl = document.getElementById('scheduleUploadStatus');
  if (!input || !input.files || !input.files[0]) {
    showToast('Vui lòng chọn file mềm tiến độ (.xlsx, .csv, .pdf, .mpp) trước.');
    return;
  }
  const file = input.files[0];
  const ext = file.name.split('.').pop().toLowerCase();

  if (ext === 'csv' || ext === 'txt') {
    const reader = new FileReader();
    reader.onload = (e) => {
      const rows = parseCSVText(e.target.result);
      const count = ingestScheduleRows(rows, file.name);
      if (count > 0) {
        saveAppData(appData);
        closeModal();
        showToast(`Đã tự động nạp ${count} mốc tiến độ từ file ${file.name}!`);
        renderCurrentView();
      } else {
        statusEl.style.color = '#dc2626';
        statusEl.textContent = 'Không tìm thấy dòng dữ liệu hợp lệ trong file CSV.';
      }
    };
    reader.readAsText(file, 'UTF-8');
  } else if ((ext === 'xlsx' || ext === 'xls') && typeof XLSX !== 'undefined') {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
        const count = ingestScheduleRows(rows, file.name);
        if (count > 0) {
          saveAppData(appData);
          closeModal();
          showToast(`Đã đọc Excel và tự động nạp ${count} mốc tiến độ từ ${file.name}!`);
          renderCurrentView();
        } else {
          statusEl.style.color = '#dc2626';
          statusEl.textContent = 'File Excel chưa đúng cấu trúc cột (cần tối thiểu: Nhà thầu, Hạng mục).';
        }
      } catch (err) {
        statusEl.style.color = '#dc2626';
        statusEl.textContent = 'Lỗi đọc file Excel: ' + err.message;
      }
    };
    reader.readAsArrayBuffer(file);
  } else if (ext === 'pdf' || ext === 'png' || ext === 'jpg' || ext === 'jpeg') {
    const keyInput = document.getElementById('geminiApiKeyInput');
    const apiKey = (keyInput ? keyInput.value.trim() : '') || (localStorage.getItem('tvgs_gemini_api_key') || '').trim();
    if (apiKey) {
      localStorage.setItem('tvgs_gemini_api_key', apiKey);
      statusEl.style.color = '#2563eb';
      statusEl.textContent = '✨ Đang gửi file sang AI Gemini để bóc tách chi tiết các mốc tiến độ...';
      extractScheduleWithGemini(file, apiKey, statusEl);
    } else if (ext === 'pdf' && typeof pdfjsLib !== 'undefined') {
      statusEl.style.color = '#b45309';
      statusEl.textContent = '⏳ Chưa nhập Gemini API Key — đang thử đọc chữ PDF cơ bản bằng PDF.js...';
      extractScheduleFromPDF(file, statusEl);
    } else {
      statusEl.style.color = '#dc2626';
      statusEl.textContent = 'Vui lòng dán Gemini API Key ở ô bên trên để AI đọc file ảnh/PDF tiến độ.';
    }
  } else {
    // MPP hoặc trường hợp offline
    if (!appData.contractorSchedules) appData.contractorSchedules = [];
    appData.contractorSchedules.unshift({
      id: `TD-${String(appData.contractorSchedules.length + 1).padStart(2, '0')}`,
      contractor: 'Tổng thầu (Theo hồ sơ tiến độ duyệt)',
      packageName: `Mốc tiến độ tổng trích xuất từ: ${file.name}`,
      startDate: todayISO(),
      endDate: todayISO(),
      plannedPct: 0,
      actualPct: 0,
      varianceDays: 0,
      status: 'Đúng tiến độ',
      note: `Đã đính kèm file tiến độ được duyệt (${file.name}).`
    });
    saveAppData(appData);
    closeModal();
    showToast(`Đã ghi nhận file tiến độ "${file.name}" vào bảng tiến độ dự án.`);
    renderCurrentView();
  }
}

function normalizeShortDate(str) {
  const s = String(str || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m4 = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
  if (m4) return `${m4[3]}-${m4[2].padStart(2, '0')}-${m4[1].padStart(2, '0')}`;
  const m2 = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2})$/);
  if (m2) return `20${m2[3]}-${m2[2].padStart(2, '0')}-${m2[1].padStart(2, '0')}`;
  return todayISO();
}

async function extractScheduleWithGemini(file, apiKey, statusEl) {
  try {
    const base64Data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    const mimeType = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
    const promptText = `Bạn là kỹ sư tư vấn giám sát xây dựng. Hãy đọc tài liệu tiến độ thi công đính kèm và TÁCH RIÊNG từng hạng mục / đầu việc chi tiết thành các phần tử riêng biệt trong một mảng JSON hợp lệ (chỉ trả về JSON array thuần, không kèm markdown hay giải thích).
Mỗi hạng mục / đầu việc phải là 1 phần tử riêng với mốc ngày bắt đầu và kết thúc riêng biệt, gồm đúng các khóa sau:
- "contractor": tên nhà thầu (nếu tài liệu không ghi rõ thì mặc định ghi "Nhà thầu Delta")
- "packageName": tên hạng mục / công việc thi công cụ thể (tách rõ từng hạng mục, không gộp chung)
- "startDate": ngày bắt đầu định dạng YYYY-MM-DD (nếu không rõ ghi "${todayISO()}")
- "endDate": ngày kết thúc định dạng YYYY-MM-DD (nếu không rõ ghi "${todayISO()}")
- "plannedPct": số nguyên 0-100 (% kế hoạch, nếu không có ghi 0)
- "actualPct": số nguyên 0-100 (% thực tế, nếu không có ghi 0)
- "varianceDays": số nguyên ngày chênh lệch (âm là chậm, dương là sớm, mặc định 0)
- "status": một trong 4 giá trị: "Đúng tiến độ", "Nguy cơ chậm", "Chậm tiến độ", "Hoàn thành"
- "note": ghi chú ngắn nếu có (hoặc "Trích xuất bởi AI Gemini từ ${file.name}")`;

    let models = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.0-flash', 'gemini-2.5-flash'];
    let data = null;
    let lastError = '';

    // Nếu cần, tự động dò danh sách model khả dụng từ API Key
    const tryModels = async (modelList) => {
      for (const modelName of modelList) {
        statusEl.style.color = '#2563eb';
        statusEl.textContent = `✨ Đang bóc tách tiến độ bằng AI (${modelName})...`;
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{
                parts: [
                  { text: promptText },
                  { inline_data: { mime_type: mimeType, data: base64Data } }
                ]
              }],
              generationConfig: {
                temperature: 0.1,
                responseMimeType: 'application/json'
              }
            })
          }
        );
        const json = await resp.json();
        if (resp.ok) return json;
        lastError = (json && json.error && json.error.message) || `HTTP ${resp.status}`;
        if (resp.status === 400 && /API key/i.test(lastError)) return null;
        if (resp.status === 401 || resp.status === 403) return null;
      }
      return null;
    };

    data = await tryModels(models);

    if (!data && !/API key/i.test(lastError)) {
      try {
        const listResp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
        const listJson = await listResp.json();
        const available = (listJson.models || [])
          .filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /gemini/i.test(m.name))
          .map(m => m.name.replace(/^models\//, ''))
          .filter(name => !models.includes(name));
        const preferred = [
          ...available.filter(n => /flash/i.test(n)),
          ...available.filter(n => !/flash/i.test(n))
        ].slice(0, 4);
        if (preferred.length > 0) {
          data = await tryModels(preferred);
        }
      } catch (e) {}
    }

    if (!data) {
      throw new Error(lastError || 'Không kết nối được AI Gemini.');
    }

    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    let parsed = null;
    try {
      parsed = JSON.parse(cleaned);
    } catch (e) {
      const arrMatch = cleaned.match(/\[[\s\S]*\]/);
      if (arrMatch) parsed = JSON.parse(arrMatch[0]);
    }
    let items = Array.isArray(parsed)
      ? parsed
      : (parsed && typeof parsed === 'object' ? (parsed.items || parsed.milestones || parsed.tasks || parsed.data || Object.values(parsed).find(v => Array.isArray(v))) : null);

    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('AI không tìm thấy mốc tiến độ nào trong tài liệu này.');
    }

    if (!appData.contractorSchedules) appData.contractorSchedules = [];
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      appData.contractorSchedules.unshift({
        id: `TD-${String(appData.contractorSchedules.length + 1).padStart(2, '0')}`,
        contractor: String(it.contractor || 'Nhà thầu Delta'),
        packageName: String(it.packageName || 'Hạng mục tiến độ'),
        startDate: normalizeShortDate(it.startDate),
        endDate: normalizeShortDate(it.endDate),
        plannedPct: Math.min(100, Math.max(0, Number(it.plannedPct) || 0)),
        actualPct: Math.min(100, Math.max(0, Number(it.actualPct) || 0)),
        varianceDays: Number(it.varianceDays) || 0,
        status: ['Đúng tiến độ', 'Nguy cơ chậm', 'Chậm tiến độ', 'Hoàn thành'].includes(it.status) ? it.status : 'Đúng tiến độ',
        note: String(it.note || `Bóc tách AI Gemini từ: ${file.name}`)
      });
    }

    saveAppData(appData);
    closeModal();
    showToast(`✨ AI Gemini đã bóc tách thành công ${items.length} mốc tiến độ chi tiết!`);
    renderCurrentView();
  } catch (err) {
    console.warn('Lỗi Gemini API:', err);
    statusEl.style.color = '#dc2626';
    statusEl.textContent = 'Lỗi AI Gemini: ' + (err && err.message ? err.message : 'Kiểm tra lại Gemini API Key.');
  }
}

async function extractScheduleFromPDF(file, statusEl) {
  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

    const allLines = [];
    const maxPages = Math.min(pdf.numPages, 25);
    for (let p = 1; p <= maxPages; p++) {
      const page = await pdf.getPage(p);
      const textContent = await page.getTextContent();
      const rowMap = new Map();
      for (const item of textContent.items) {
        if (!item.str || !item.str.trim()) continue;
        const y = Math.round(item.transform[5] / 5) * 5;
        const x = item.transform[4];
        if (!rowMap.has(y)) rowMap.set(y, []);
        rowMap.get(y).push({ x, text: item.str.trim() });
      }
      const sortedYs = Array.from(rowMap.keys()).sort((a, b) => b - a);
      for (const y of sortedYs) {
        const line = rowMap.get(y).sort((a, b) => a.x - b.x).map(i => i.text).join(' ').replace(/\s+/g, ' ').trim();
        if (line.length >= 4) allLines.push(line);
      }
    }

    if (allLines.length === 0) {
      statusEl.style.color = '#dc2626';
      statusEl.textContent = 'File PDF này là bản scan ảnh (không chứa chữ) nên trình duyệt chưa đọc tự động được. Bạn hãy xuất file tiến độ ra Excel (.xlsx/.csv) hoặc gửi file PDF vào khung chat để AI bóc tách giúp nhé.';
      return;
    }

    const dateRegex = /\b(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}|\d{4}-\d{2}-\d{2})\b/g;
    const pctRegex = /(\d{1,3})\s*%/;
    const headerNoise = /^(stt|id|task name|tên công việc|hạng mục|bắt đầu|kết thúc|start|finish|duration|thời gian|page\s+\d|trang\s+\d)/i;

    const extracted = [];
    let detectedContractor = 'Nhà thầu Delta';
    for (const line of allLines.slice(0, 15)) {
      const cm = line.match(/(?:nhà thầu|đơn vị thi công|contractor)\s*[:\-]\s*(.+)/i);
      if (cm && cm[1]) {
        detectedContractor = cm[1].trim().slice(0, 60);
        break;
      }
    }

    for (const line of allLines) {
      if (headerNoise.test(line)) continue;
      const dates = line.match(dateRegex) || [];
      if (dates.length === 0) continue;

      const pctMatch = line.match(pctRegex);
      const actualPct = pctMatch ? Math.min(100, Number(pctMatch[1])) : 0;

      // Lấy tên công việc bằng cách bỏ ngày tháng, số ngày và ký tự dư
      let taskName = line
        .replace(dateRegex, ' ')
        .replace(pctRegex, ' ')
        .replace(/\b\d+\s*(ngày|days?|d|tuần|weeks?)\b/gi, ' ')
        .replace(/^\s*\d+[\.\)\-\s]+/, '')
        .replace(/\s+/g, ' ')
        .trim();

      if (taskName.length < 4) continue;
      if (taskName.length > 140) taskName = taskName.slice(0, 140) + '…';

      const startDate = normalizeShortDate(dates[0]);
      const endDate = dates.length >= 2 ? normalizeShortDate(dates[1]) : startDate;

      extracted.push({
        contractor: detectedContractor,
        packageName: taskName,
        startDate,
        endDate,
        plannedPct: actualPct,
        actualPct: actualPct,
        varianceDays: 0,
        status: actualPct >= 100 ? 'Hoàn thành' : 'Đúng tiến độ',
        note: `Bóc tách tự động từ PDF: ${file.name}`
      });
    }

    if (extracted.length === 0) {
      statusEl.style.color = '#dc2626';
      statusEl.textContent = `Đã đọc được ${allLines.length} dòng chữ từ PDF nhưng chưa nhận diện thấy cột ngày tháng (VD: 20/12/2026). Bạn hãy tải file Excel/CSV hoặc gửi file PDF vào khung chat để mình xử lý chi tiết nhé.`;
      return;
    }

    if (!appData.contractorSchedules) appData.contractorSchedules = [];
    for (let i = extracted.length - 1; i >= 0; i--) {
      const item = extracted[i];
      appData.contractorSchedules.unshift({
        id: `TD-${String(appData.contractorSchedules.length + 1).padStart(2, '0')}`,
        ...item
      });
    }
    saveAppData(appData);
    closeModal();
    showToast(`Đã bóc tách thành công ${extracted.length} mốc tiến độ chi tiết từ ${file.name}!`);
    renderCurrentView();
  } catch (err) {
    console.warn('Lỗi đọc PDF:', err);
    statusEl.style.color = '#dc2626';
    statusEl.textContent = 'Không thể đọc file PDF này: ' + (err && err.message ? err.message : 'Lỗi định dạng');
  }
}

function submitScheduleForm(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  if (!appData.contractorSchedules) appData.contractorSchedules = [];
  appData.contractorSchedules.unshift({
    id: `TD-${String(appData.contractorSchedules.length + 1).padStart(2, '0')}`,
    contractor: fd.get('contractor'),
    packageName: fd.get('packageName'),
    startDate: fd.get('startDate'),
    endDate: fd.get('endDate'),
    plannedPct: Number(fd.get('plannedPct')) || 0,
    actualPct: Number(fd.get('actualPct')) || 0,
    varianceDays: Number(fd.get('varianceDays')) || 0,
    status: fd.get('status'),
    note: fd.get('note')
  });
  saveAppData(appData);
  closeModal();
  showToast('Đã thêm hạng mục tiến độ nhà thầu.');
  renderCurrentView();
}

function updateScheduleDateInline(id, field, val) {
  const item = (appData.contractorSchedules || []).find(i => i.id === id);
  if (!item || !val) return;
  item[field] = val;
  saveAppData(appData);
  showToast(`Đã cập nhật ${field === 'startDate' ? 'Mốc bắt đầu' : 'Mốc kết thúc'} (${formatDateVN(val)}) cho "${item.packageName}".`);
  renderCurrentView();
}

function openUpdateScheduleModal(id) {
  const item = (appData.contractorSchedules || []).find(i => i.id === id);
  if (!item) return;
  openModal(`Cập nhật tiến độ — ${item.packageName}`, `
    <form onsubmit="submitUpdateScheduleForm(event, '${item.id}')">
      <div class="form-grid">
        <div class="form-group">
          <label class="form-label">Mốc bắt đầu</label>
          <input class="input" type="date" name="startDate" value="${escapeHtml(item.startDate || '')}" />
        </div>
        <div class="form-group">
          <label class="form-label">Mốc kết thúc</label>
          <input class="input" type="date" name="endDate" value="${escapeHtml(item.endDate || '')}" />
        </div>
        <div class="form-group">
          <label class="form-label">% Kế hoạch hiện tại</label>
          <input class="input" type="number" min="0" max="100" name="plannedPct" value="${item.plannedPct}" required />
        </div>
        <div class="form-group">
          <label class="form-label">% Thực tế đạt được</label>
          <input class="input" type="number" min="0" max="100" name="actualPct" value="${item.actualPct}" required />
        </div>
        <div class="form-group">
          <label class="form-label">Chênh lệch ngày (- chậm / + sớm)</label>
          <input class="input" type="number" name="varianceDays" value="${item.varianceDays}" required />
        </div>
        <div class="form-group">
          <label class="form-label">Trạng thái</label>
          <select class="select" name="status">
            <option value="Đúng tiến độ" ${item.status === 'Đúng tiến độ' ? 'selected' : ''}>Đúng tiến độ</option>
            <option value="Nguy cơ chậm" ${item.status === 'Nguy cơ chậm' ? 'selected' : ''}>Nguy cơ chậm</option>
            <option value="Chậm tiến độ" ${item.status === 'Chậm tiến độ' ? 'selected' : ''}>Chậm tiến độ</option>
            <option value="Hoàn thành" ${item.status === 'Hoàn thành' ? 'selected' : ''}>Hoàn thành</option>
          </select>
        </div>
        <div class="form-group full">
          <label class="form-label">Ghi chú / Biện pháp bù tiến độ</label>
          <textarea class="textarea" name="note">${escapeHtml(item.note || '')}</textarea>
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Hủy</button>
        <button type="submit" class="btn btn-primary">Lưu cập nhật</button>
      </div>
    </form>
  `);
}

function submitUpdateScheduleForm(e, id) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const item = (appData.contractorSchedules || []).find(i => i.id === id);
  if (!item) return;
  if (fd.get('startDate')) item.startDate = fd.get('startDate');
  if (fd.get('endDate')) item.endDate = fd.get('endDate');
  item.plannedPct = Number(fd.get('plannedPct')) || 0;
  item.actualPct = Number(fd.get('actualPct')) || 0;
  item.varianceDays = Number(fd.get('varianceDays')) || 0;
  item.status = fd.get('status');
  item.note = fd.get('note');
  saveAppData(appData);
  closeModal();
  showToast(`Đã cập nhật tiến độ "${item.packageName}".`);
  renderCurrentView();
}

function deleteSchedule(id) {
  if (!confirm('Xóa hạng mục tiến độ này?')) return;
  appData.contractorSchedules = (appData.contractorSchedules || []).filter(i => i.id !== id);
  saveAppData(appData);
  showToast('Đã xóa hạng mục tiến độ.');
  renderCurrentView();
}

function openDriveConfigModal() {
  const currentUrl = getDriveScriptUrl();
  const folderUrl = (appData.project && appData.project.driveFolderUrl) || '';
  const isAdmin = hasPermission('manage_users');
  openModal('☁️ Kết nối Google Drive & Sao lưu dữ liệu', `
    <div style="font-size:13px;line-height:1.55;color:#334155;">
      <div style="background:#edf5f2;border:1px solid #a7d7c5;border-radius:9px;padding:10px 12px;margin-bottom:12px;">
        <strong style="color:#144d3f;">Mô hình Kết hợp tối ưu (Firebase + Google Drive):</strong><br/>
        • <strong>Firebase</strong> lưu chữ/số liệu (đồng bộ tức thì 0,1 giây giữa mọi thiết bị).<br/>
        • <strong>Google Drive</strong> lưu <strong>ảnh hiện trường gốc, file công văn nặng (tới 20MB)</strong> vào thư mục <code>TVGS_94_Lo_Duc_Files</code> và <strong>sao lưu toàn bộ dữ liệu</strong>.
      </div>

      <div class="form-group">
        <label class="form-label">Trạng thái kết nối Google Drive</label>
        <div id="driveStatusLine" style="font-size:13px;font-weight:600;color:${currentUrl ? '#15803d' : '#64748b'};">
          ${currentUrl ? '🟢 Đã cấu hình đường dẫn Google Drive Web App' : '⚪ Chưa kết nối (đang lưu file dự phòng trong Firebase)'}
        </div>
        ${folderUrl ? `<div style="margin-top:4px;"><a href="${escapeHtml(folderUrl)}" target="_blank" rel="noopener" style="color:var(--primary);font-weight:600;">📂 Mở thư mục TVGS_94_Lo_Duc_Files trên Google Drive ↗</a></div>` : ''}
      </div>

      <div class="form-group">
        <label class="form-label">Đường dẫn Google Apps Script Web App (kết thúc bằng <code>/exec</code>)</label>
        <input class="input" type="url" id="driveScriptUrlInput" value="${escapeHtml(currentUrl)}" placeholder="https://script.google.com/macros/s/.../exec" ${isAdmin ? '' : 'readonly'} />
        ${!isAdmin ? '<small style="color:#64748b;">Chỉ Admin (KS. Nguyễn Văn Mai) mới có quyền thay đổi đường dẫn Google Drive chung của đoàn.</small>' : ''}
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        ${isAdmin ? '<button type="button" class="btn btn-primary btn-sm" onclick="saveAndTestDriveConfig()">💾 Lưu & Kiểm tra kết nối</button>' : ''}
        <button type="button" class="btn btn-outline btn-sm" style="color:var(--primary);border-color:#a7d7c5;" onclick="backupAllDataToGoogleDrive()">☁️ Sao lưu dữ liệu lên Drive ngay</button>
      </div>

      <details style="background:#f8fafc;border:1px solid var(--border);border-radius:8px;padding:9px 11px;font-size:12px;color:#475569;">
        <summary style="cursor:pointer;font-weight:700;color:#144d3f;">📖 Hướng dẫn lấy link Google Drive Web App (chỉ làm 1 lần, mất 2 phút)</summary>
        <ol style="padding-left:18px;margin-top:8px;display:flex;flex-direction:column;gap:4px;">
          <li>Mở <a href="https://script.google.com" target="_blank" rel="noopener" style="color:var(--primary);font-weight:600;">script.google.com</a> → bấm <strong>Dự án mới (New project)</strong>.</li>
          <li>Xóa code mẫu, dán toàn bộ nội dung file <code>GoogleDrive_AppsScript.gs</code> vào rồi bấm Lưu (<code>Ctrl+S</code>).</li>
          <li>Bấm <strong>Triển khai (Deploy)</strong> → <strong>Tùy chọn triển khai mới (New deployment)</strong> → chọn loại <strong>Ứng dụng web (Web app)</strong>.</li>
          <li>Mục <em>Thực thi dưới dạng</em> chọn <strong>Tôi (Me)</strong>; mục <em>Ai có quyền truy cập</em> chọn <strong>Bất kỳ ai (Anyone)</strong> → bấm <strong>Triển khai</strong> & cấp quyền Drive.</li>
          <li>Copy đường link kết thúc bằng <code>/exec</code> dán vào ô trên rồi bấm <strong>Lưu & Kiểm tra kết nối</strong> — cả đoàn sẽ tự động dùng chung!</li>
        </ol>
      </details>
    </div>
    <div class="form-actions">
      <button type="button" class="btn btn-outline btn-sm" onclick="closeModal()">Đóng</button>
    </div>
  `);
}

async function saveAndTestDriveConfig() {
  const input = document.getElementById('driveScriptUrlInput');
  const statusEl = document.getElementById('driveStatusLine');
  const url = (input ? input.value : '').trim();
  if (!appData.project) appData.project = {};
  if (!url) {
    appData.project.driveScriptUrl = '';
    appData.project.driveFolderUrl = '';
    localStorage.removeItem('tvgs_94loduc_drive_url');
    saveAppData(appData);
    showToast('Đã ngắt kết nối Google Drive.');
    openDriveConfigModal();
    return;
  }
  if (!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/i.test(url)) {
    if (statusEl) {
      statusEl.style.color = '#dc2626';
      statusEl.textContent = '🔴 Đường dẫn chưa đúng định dạng (phải là link https://script.google.com/macros/s/.../exec).';
    }
    return;
  }
  if (statusEl) {
    statusEl.style.color = '#d97706';
    statusEl.textContent = '🟡 Đang kiểm tra kết nối tới Google Drive...';
  }
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'ping' })
    });
    const json = await resp.json();
    if (!json || !json.ok) throw new Error((json && json.error) || 'Không nhận được phản hồi hợp lệ');
    appData.project.driveScriptUrl = url;
    appData.project.driveFolderUrl = json.folderUrl || '';
    localStorage.setItem('tvgs_94loduc_drive_url', url);
    saveAppData(appData);
    showToast(`🟢 Đã kết nối Google Drive thành công! Thư mục: ${json.folderName || 'TVGS_94_Lo_Duc_Files'}`);
    openDriveConfigModal();
  } catch (err) {
    if (statusEl) {
      statusEl.style.color = '#dc2626';
      statusEl.textContent = '🔴 Không kết nối được: ' + (err && err.message ? err.message : 'Hãy kiểm tra quyền Anyone khi Deploy');
    }
  }
}

async function backupAllDataToGoogleDrive() {
  const url = getDriveScriptUrl();
  if (!url) {
    showToast('Bạn hãy dán đường dẫn Google Drive Web App và bấm Lưu trước khi sao lưu nhé.');
    return;
  }
  showToast('☁️ Đang sao lưu toàn bộ dữ liệu lên Google Drive...');
  try {
    const now = new Date();
    const stamp = `${todayISO()}_${String(now.getHours()).padStart(2, '0')}h${String(now.getMinutes()).padStart(2, '0')}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'backup',
        fileName: `Backup_TVGS_94LoDuc_${stamp}.json`,
        content: appData
      })
    });
    const json = await resp.json();
    if (!json || !json.ok) throw new Error((json && json.error) || 'Sao lưu thất bại');
    showToast(`🟢 Đã sao lưu thành công file "${json.name}" lên Google Drive!`);
  } catch (err) {
    showToast('🔴 Lỗi sao lưu Google Drive: ' + (err && err.message ? err.message : 'Thử lại sau'));
  }
}

function handleResetDemo() {
  if (!isMainAdminUser()) {
    showToast('Chỉ Quản trị viên chính (KS. Nguyễn Văn Mai — admin.mai) mới có quyền đặt lại dữ liệu trống.');
    return;
  }
  openModal('⚠️ Xác nhận đặt lại dữ liệu trống', `
    <div style="font-size:13.5px;line-height:1.55;color:#334155;">
      <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:9px;padding:11px 13px;margin-bottom:12px;color:#991b1b;">
        <strong>Cảnh báo:</strong> Thao tác này sẽ xóa toàn bộ dữ liệu phát sinh trên hệ thống của cả đoàn:
        <ul style="padding-left:18px;margin-top:6px;">
          <li>Toàn bộ <strong>Nhật ký giám sát</strong></li>
          <li>Toàn bộ <strong>Kiến nghị chung</strong> & <strong>Công văn / Hồ sơ</strong></li>
          <li>Bảng <strong>Khối lượng thi công thực tế</strong></li>
        </ul>
      </div>
      <div style="background:#ecfdf5;border:1px solid #a7f3d0;border-radius:9px;padding:9px 12px;margin-bottom:12px;color:#065f46;font-size:12.5px;">
        ✅ <strong>Vẫn được giữ nguyên:</strong> Tiến độ dự án, kết nối Google Drive và toàn bộ danh sách tài khoản (User).
      </div>
      <label style="display:flex;align-items:flex-start;gap:8px;cursor:pointer;font-size:13px;font-weight:600;color:#111827;">
        <input type="checkbox" id="confirmResetCheckbox" style="margin-top:3px;" onchange="const b=document.getElementById('confirmResetExecBtn');if(b)b.disabled=!this.checked;" />
        <span>Tôi (KS. Nguyễn Văn Mai) đã kiểm tra kỹ và chắc chắn muốn đặt lại dữ liệu trống.</span>
      </label>
    </div>
    <div class="form-actions">
      <button type="button" class="btn btn-outline" onclick="closeModal()">Hủy bỏ</button>
      <button type="button" id="confirmResetExecBtn" class="btn btn-danger-outline" style="background:#dc2626;color:#ffffff;border-color:#dc2626;" disabled onclick="confirmExecuteResetData()">Xác nhận đặt lại</button>
    </div>
  `);
}

function confirmExecuteResetData() {
  if (!isMainAdminUser()) return;
  const chk = document.getElementById('confirmResetCheckbox');
  if (!chk || !chk.checked) return;
  if (!confirm('Xác nhận lần cuối: Bạn thực sự muốn đặt lại dữ liệu trống?')) return;
  appData = resetAppData(appData);
  closeModal();
  showToast('Đã đặt lại dữ liệu trống (giữ nguyên Tiến độ dự án và các tài khoản User).');
  renderCurrentView();
}

function initApp() {
  // Ngày hiện tại trên topbar
  const now = new Date();
  document.getElementById('currentDateBadge').textContent = now.toLocaleDateString('vi-VN', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });

  // Sự kiện điều hướng sidebar
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  // Sự kiện đổi vai trò (nếu có)
  const roleSwitcherEl = document.getElementById('roleSwitcher');
  if (roleSwitcherEl) {
    roleSwitcherEl.addEventListener('change', (e) => {
      currentRoleKey = e.target.value;
      localStorage.setItem('tvgs_94loduc_role', currentRoleKey);
      renderRoleCard();
      showToast(`Đã chuyển sang vai trò: ${getCurrentRole().title}`);
      renderCurrentView();
    });
  }

  // Kiểm tra trạng thái đăng nhập khi mở trang
  if (!loggedInUser) {
    showLoginGate(true);
  } else {
    showLoginGate(false);
    renderRoleCard();
    switchView(currentView);
  }

  // Cho phép bấm vào badge đám mây để xem hướng dẫn bật Firestore nếu chưa kết nối
  const cloudBadge = document.getElementById('cloudSyncBadge');
  if (cloudBadge) {
    cloudBadge.style.cursor = 'pointer';
    cloudBadge.addEventListener('click', () => {
      openModal('Trạng thái đồng bộ đám mây Firebase', `
        <div style="font-size:13.5px;line-height:1.6;color:#334155;">
          <p style="margin-bottom:10px;">Dự án Firebase đang kết nối: <strong>web-94-lo-duc</strong>.</p>
          <p style="margin-bottom:8px;">Nếu trạng thái hiện <strong>🔴 Chưa bật Firestore</strong> hoặc treo ở <strong>🟡 Đang kết nối</strong>, bạn cần bật Firestore trong Firebase Console (chỉ làm 1 lần duy nhất):</p>
          <ol style="padding-left:20px;margin-bottom:12px;">
            <li>Mở <strong>console.firebase.google.com</strong> → chọn dự án <strong>web-94-lo-duc</strong>.</li>
            <li>Menu bên trái bấm <strong>Build</strong> → <strong>Firestore Database</strong>.</li>
            <li>Bấm nút <strong>Create database</strong> → chọn khu vực <strong>asia-southeast1 (Singapore)</strong> → <strong>Next</strong>.</li>
            <li>Chọn <strong>Start in test mode</strong> → bấm <strong>Create</strong>.</li>
          </ol>
          <p style="font-size:12.5px;color:#059669;">Sau khi tạo xong, nhấn F5 là trạng thái sẽ tự chuyển sang <strong>🟢 Đám mây: Đã đồng bộ</strong>.</p>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn-primary" onclick="closeModal()">Đã hiểu</button>
        </div>
      `);
    });
  }

  // Tự động ẩn thanh tiêu đề trên điện thoại khi cuộn xuống xem nội dung
  let lastScrollY = 0;
  window.addEventListener('scroll', () => {
    const topbar = document.querySelector('.topbar');
    if (!topbar) return;
    if (window.innerWidth > 768) {
      topbar.classList.remove('topbar-hidden');
      return;
    }
    const y = window.scrollY || 0;
    if (y > 40 && y > lastScrollY) {
      topbar.classList.add('topbar-hidden');
    } else if (y <= 15 || y < lastScrollY - 12) {
      topbar.classList.remove('topbar-hidden');
    }
    lastScrollY = y;
  }, { passive: true });

  // Kết nối đồng bộ dữ liệu thời gian thực với Firebase Realtime Database
  if (typeof initFirebaseSync === 'function') {
    initFirebaseSync((remoteData) => {
      appData = remoteData;
      syncLoggedInUserFromStaff();
      if (loggedInUser) {
        renderRoleCard();
        renderCurrentView();
      }
    });
  }
}

document.addEventListener('DOMContentLoaded', initApp);
