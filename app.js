'use strict';

const SUPABASE_URL = 'https://owontelkhublqnaftcws.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_fQgcCvHAOt1YMUoWpr4o9Q_9ZqyDXty';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const TICKET_LOAD_LIMIT = 2000;
const PAYMENT_LOAD_LIMIT = 3000;
const SHIFT_STORAGE_KEY = 'sd_smartwash_shifts_v1';
const COMM_CFG_STORAGE_KEY = 'sd_smartwash_commission_cfg_v1';
const ANPR_CFG_STORAGE_KEY = 'sd_smartwash_anpr_cfg_v1';
const USER_PERMS_STORAGE_KEY = 'sd_smartwash_user_perms_v1';
const DUAL_ASSIGN_STORAGE_KEY = 'sd_smartwash_dual_assign_v1';
const SVC_ASSIGN_STORAGE_KEY = 'sd_smartwash_svc_assign_v1';

const FEATURE_PERMISSIONS = [
  { key: 'page_dashboard', group: 'pages', label: 'Dashboard', desc: 'View daily summary & vehicles currently on site' },
  { key: 'page_new', group: 'pages', label: 'New Vehicle / Ticket', desc: 'Register arriving vehicles & carpets & create tickets' },
  { key: 'page_vehicles', group: 'pages', label: 'Vehicle Board', desc: 'Browse, filter, and open wash & carpet tickets' },
  { key: 'page_customers', group: 'pages', label: 'Customers', desc: 'View customer directory & visit history' },
  { key: 'page_shifts', group: 'pages', label: 'Shifts & Commissions', desc: 'View shift logs & commission summaries' },
  { key: 'page_services', group: 'pages', label: 'Services & Pricing', desc: 'Add, edit, or remove wash service packages' },
  { key: 'page_reports', group: 'pages', label: 'Ticket & Sales Reports', desc: 'View financial reports & export CSV/PDF' },
  { key: 'page_staff', group: 'pages', label: 'Staff Management', desc: 'Create staff, change roles & configure user access' },
  { key: 'action_ticket_status', group: 'actions', label: 'Update Wash Status', desc: 'Start wash, finish wash, and check out tickets' },
  { key: 'action_ticket_assign', group: 'actions', label: 'Assign Attendants', desc: 'Assign or reassign attendants on tickets' },
  { key: 'action_ticket_edit', group: 'actions', label: 'Edit Tickets', desc: 'Edit vehicle plate, customer, services, discount & notes' },
  { key: 'action_ticket_cancel', group: 'actions', label: 'Cancel Tickets', desc: 'Cancel active tickets (paid tickets require admin)' },
  { key: 'action_payment_record', group: 'actions', label: 'Payments & Sales Totals', desc: 'Record M-Pesa/Cash/Card payments & see sales totals' },
  { key: 'action_receipt_print', group: 'actions', label: 'Print Receipts', desc: 'Print thermal/PDF customer receipts' },
  { key: 'action_anpr_use', group: 'actions', label: 'ANPR Camera & Scan', desc: 'Use ANPR gate queue, camera capture & OCR scan' },
  { key: 'action_anpr_config', group: 'actions', label: 'ANPR Hardware Settings', desc: 'Configure ANPR gateway, confidence & webhooks' },
  { key: 'action_commission_all', group: 'actions', label: 'Team Commissions & Rules', desc: 'View all staff commissions, edit rules & export CSV' },
  { key: 'action_shift_clock', group: 'actions', label: 'Shift Clock-In / Out', desc: 'Clock in/out of shifts (always disabled for administrators)' }
];

const ROLE_DEFAULT_PERMISSIONS = {
  administrator: {
    page_dashboard: true,
    page_new: true,
    page_vehicles: true,
    page_customers: true,
    page_shifts: true,
    page_services: true,
    page_reports: true,
    page_staff: true,
    action_ticket_status: true,
    action_ticket_assign: true,
    action_ticket_edit: true,
    action_ticket_cancel: true,
    action_payment_record: true,
    action_receipt_print: true,
    action_anpr_use: true,
    action_anpr_config: true,
    action_commission_all: true,
    action_shift_clock: false
  },
  receptionist: {
    page_dashboard: true,
    page_new: true,
    page_vehicles: true,
    page_customers: true,
    page_shifts: true,
    page_services: false,
    page_reports: false,
    page_staff: false,
    action_ticket_status: true,
    action_ticket_assign: true,
    action_ticket_edit: true,
    action_ticket_cancel: true,
    action_payment_record: false,
    action_receipt_print: true,
    action_anpr_use: true,
    action_anpr_config: false,
    action_commission_all: false,
    action_shift_clock: true
  },
  cashier: {
    page_dashboard: true,
    page_new: false,
    page_vehicles: true,
    page_customers: true,
    page_shifts: true,
    page_services: false,
    page_reports: false,
    page_staff: false,
    action_ticket_status: true,
    action_ticket_assign: false,
    action_ticket_edit: false,
    action_ticket_cancel: false,
    action_payment_record: true,
    action_receipt_print: true,
    action_anpr_use: false,
    action_anpr_config: false,
    action_commission_all: false,
    action_shift_clock: true
  },
  attendant: {
    page_dashboard: true,
    page_new: false,
    page_vehicles: true,
    page_customers: true,
    page_shifts: true,
    page_services: false,
    page_reports: false,
    page_staff: false,
    action_ticket_status: true,
    action_ticket_assign: false,
    action_ticket_edit: false,
    action_ticket_cancel: false,
    action_payment_record: false,
    action_receipt_print: true,
    action_anpr_use: false,
    action_anpr_config: false,
    action_commission_all: false,
    action_shift_clock: true
  }
};

let user = null;
let profile = null;
let services = [];
let tickets = [];
let customers = [];
let vehicles = [];
let payments = [];
let profiles = [];
let notifications = [];
let customerDirectory = [];
let anprEvents = [];
let notifChannel = null;
let anprChannel = null;
let activeAnprEventId = null;
let activeCameraStream = null;
let activeModalCleanup = null;
let loadInFlight = null;
let shiftTimerInterval = null;
let currentPage = 'dashboard';
let topServicesPeriod = 'month';
let toastTimer = null;
let coAssignColumnSupported = true;
let serviceAssignColumnSupported = true;
let newTicketAtt2ServiceIds = new Set();

const $ = id => document.getElementById(id);

const money = n => 'KSh ' + Number(n || 0).toLocaleString('en-KE', { maximumFractionDigits: 0 });
const now = () => new Date().toISOString();
const today = () => new Date().toLocaleDateString('en-CA');

function localDateKey(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-CA');
}

function fmt(t) {
  if (!t) return '—';
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-KE', { dateStyle: 'short', timeStyle: 'short' });
}

function fmtActivityDate(t) {
  if (!t) return '—';
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return '—';
  const pad = n => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fmtDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '—';
  const totalMins = Math.floor(ms / 60000);
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m`;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

function csvCell(v) {
  let str = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function normalizePlate(raw) {
  return String(raw || '').trim().toUpperCase().replace(/\s+/g, ' ');
}

function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('254') && digits.length === 12) return '0' + digits.slice(3);
  return digits;
}

function toast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3800);
}

function fail(err) {
  console.error(err);
  toast(err?.message || 'Something went wrong. Please try again.');
}

// ---------- DUAL ATTENDANT & SERVICE ALLOCATION HELPERS ----------
function loadLocalDualAssignStore() {
  try {
    const raw = localStorage.getItem(DUAL_ASSIGN_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveLocalDualAssign(ticketId, coAttendantId) {
  if (!ticketId) return;
  const store = loadLocalDualAssignStore();
  if (coAttendantId) store[ticketId] = coAttendantId;
  else delete store[ticketId];
  localStorage.setItem(DUAL_ASSIGN_STORAGE_KEY, JSON.stringify(store));
}

function loadLocalServiceAssignStore() {
  try {
    const raw = localStorage.getItem(SVC_ASSIGN_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveLocalServiceAssignMap(ticketId, lineMap) {
  if (!ticketId) return;
  const store = loadLocalServiceAssignStore();
  if (lineMap && Object.keys(lineMap).length) store[ticketId] = lineMap;
  else delete store[ticketId];
  localStorage.setItem(SVC_ASSIGN_STORAGE_KEY, JSON.stringify(store));
}

function getTicketAttendantIds(t) {
  if (!t) return [];
  const primary = t.assigned_to || null;
  const secondaryRaw = t.co_assigned_to !== undefined
    ? t.co_assigned_to
    : (loadLocalDualAssignStore()[t.id] || null);
  const secondary = secondaryRaw && secondaryRaw !== primary ? secondaryRaw : null;
  const fromLines = (t.ticket_services || [])
    .map(l => getServiceLineAttendantId(t, l))
    .filter(Boolean);
  return [...new Set([primary, secondary, ...fromLines].filter(Boolean))];
}

function getServiceLineAttendantId(t, line) {
  if (!t || !line) return t?.assigned_to || null;
  const localMap = loadLocalServiceAssignStore()[t.id] || {};
  const explicit = line.assigned_to !== undefined
    ? line.assigned_to
    : (localMap[line.id] !== undefined ? localMap[line.id] : (line.service_id ? localMap[line.service_id] : null));
  return explicit || t.assigned_to || null;
}

function isTicketAssigned(t) {
  return getTicketAttendantIds(t).length > 0;
}

function isTicketAssignedTo(t, staffId) {
  if (!staffId) return false;
  return getTicketAttendantIds(t).includes(staffId);
}

function getTicketAttendantLabel(t) {
  const ids = getTicketAttendantIds(t);
  if (!ids.length) return '';
  return ids.map(id => getAttendantName(id) || 'Assigned Staff').join(' & ');
}

function resolveAttendantPair(primaryId, secondaryId) {
  const p1 = primaryId || null;
  const p2 = secondaryId || null;
  if (!p1 && p2) return { primary: p2, secondary: null };
  if (p1 && p2 && p1 === p2) return { primary: p1, secondary: null };
  return { primary: p1, secondary: p2 };
}

function loadLocalUserPermsStore() {
  try {
    const raw = localStorage.getItem(USER_PERMS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveLocalUserPerms(staffId, permsObj) {
  const store = loadLocalUserPermsStore();
  if (permsObj) store[staffId] = permsObj;
  else delete store[staffId];
  localStorage.setItem(USER_PERMS_STORAGE_KEY, JSON.stringify(store));
}

function getUserEffectivePermissions(targetProfile = profile) {
  if (!targetProfile) return {};
  const defaults = ROLE_DEFAULT_PERMISSIONS[targetProfile.role] || ROLE_DEFAULT_PERMISSIONS.attendant;
  const dbPerms = targetProfile.permissions && typeof targetProfile.permissions === 'object'
    ? targetProfile.permissions
    : null;
  const localPerms = loadLocalUserPermsStore()[targetProfile.id] || null;
  const merged = { ...defaults, ...(localPerms || {}), ...(dbPerms || {}) };

  if (targetProfile.role === 'administrator') {
    merged.action_shift_clock = false;
    merged.page_staff = true;
  }
  return merged;
}

function hasPerm(permKey, targetProfile = profile) {
  if (!targetProfile) return false;
  return Boolean(getUserEffectivePermissions(targetProfile)[permKey]);
}

function hasCustomPermissions(targetProfile) {
  if (!targetProfile) return false;
  const defaults = ROLE_DEFAULT_PERMISSIONS[targetProfile.role] || ROLE_DEFAULT_PERMISSIONS.attendant;
  const effective = getUserEffectivePermissions(targetProfile);
  return FEATURE_PERMISSIONS.some(f => {
    if (targetProfile.role === 'administrator' && (f.key === 'action_shift_clock' || f.key === 'page_staff')) return false;
    return Boolean(effective[f.key]) !== Boolean(defaults[f.key]);
  });
}

function canAdmin() { return profile?.role === 'administrator'; }
function canFront() { return hasPerm('page_new'); }
function canPay() { return hasPerm('action_payment_record'); }

function applyRolePermissions() {
  document.querySelectorAll('[data-perm]').forEach(el => {
    el.classList.toggle('hidden', !hasPerm(el.dataset.perm));
  });
  const canClockIn = !canAdmin() && hasPerm('action_shift_clock');
  if ($('topShiftBtn')) $('topShiftBtn').classList.toggle('hidden', !canClockIn);
  if ($('myShiftCard')) $('myShiftCard').classList.toggle('hidden', !canClockIn);
  if ($('dashNewBtn')) $('dashNewBtn').classList.toggle('hidden', !hasPerm('page_new'));
  if ($('boardNewBtn')) $('boardNewBtn').classList.toggle('hidden', !hasPerm('page_new'));
  if ($('anprPanel')) $('anprPanel').classList.toggle('hidden', !hasPerm('action_anpr_use'));
  if ($('plateScanBtn')) $('plateScanBtn').classList.toggle('hidden', !hasPerm('action_anpr_use'));
  if ($('anprConfigBtn')) $('anprConfigBtn').classList.toggle('hidden', !hasPerm('action_anpr_config'));
  if ($('commissionSettingsBtn')) $('commissionSettingsBtn').classList.toggle('hidden', !hasPerm('action_commission_all'));
  if ($('exportCommissionCsvBtn')) $('exportCommissionCsvBtn').classList.toggle('hidden', !hasPerm('action_commission_all'));
  if ($('shiftAttendantWrap')) $('shiftAttendantWrap').classList.toggle('hidden', !hasPerm('action_commission_all'));
  if ($('adminTopServicesCard')) $('adminTopServicesCard').classList.toggle('hidden', !canAdmin());
}

function stopCameraStream() {
  if (activeCameraStream) {
    activeCameraStream.getTracks().forEach(track => track.stop());
    activeCameraStream = null;
  }
}

function resetAppState() {
  if (notifChannel) {
    sb.removeChannel(notifChannel);
    notifChannel = null;
  }
  if (anprChannel) {
    sb.removeChannel(anprChannel);
    anprChannel = null;
  }
  stopCameraStream();
  if (shiftTimerInterval) {
    clearInterval(shiftTimerInterval);
    shiftTimerInterval = null;
  }
  user = null;
  profile = null;
  services = [];
  tickets = [];
  customers = [];
  vehicles = [];
  payments = [];
  profiles = [];
  notifications = [];
  customerDirectory = [];
  anprEvents = [];
  activeAnprEventId = null;
  newTicketAtt2ServiceIds = new Set();
  currentPage = 'dashboard';
  topServicesPeriod = 'month';
  closeModal();
  $('notifPane')?.classList.add('hidden');
  closeProfileMenu();
  if ($('topGreeting')) $('topGreeting').textContent = '';
  if ($('who')) $('who').innerHTML = '';
  if ($('profileAvatar')) $('profileAvatar').textContent = '--';
  if ($('profileMenuName')) $('profileMenuName').textContent = '—';
  if ($('profileMenuEmail')) $('profileMenuEmail').textContent = '—';
  ['dashVehicles', 'dashActivities', 'topServicesChart', 'allVehicles', 'customerList', 'serviceList', 'reportTable', 'staffList', 'commissionTable', 'shiftHistoryTable', 'anprQueue'].forEach(id => {
    if ($(id)) $(id).innerHTML = '';
  });
}

// ---------- DATE PRESET HELPERS ----------
function getPresetRange(preset) {
  const nowDate = new Date();
  const to = today();
  if (preset === 'today') return { from: to, to };
  if (preset === 'yesterday') {
    const y = new Date(nowDate);
    y.setDate(y.getDate() - 1);
    const yKey = y.toLocaleDateString('en-CA');
    return { from: yKey, to: yKey };
  }
  if (preset === 'week') {
    const d = new Date(nowDate);
    const day = d.getDay();
    const diff = day === 0 ? 6 : day - 1;
    d.setDate(d.getDate() - diff);
    return { from: d.toLocaleDateString('en-CA'), to };
  }
  if (preset === 'month') {
    const first = new Date(nowDate.getFullYear(), nowDate.getMonth(), 1);
    return { from: first.toLocaleDateString('en-CA'), to };
  }
  return { from: '', to: '' };
}

function applyPreset(group, preset) {
  const { from, to } = getPresetRange(preset);
  if (group === 'report') {
    $('repFromDate').value = from;
    $('repToDate').value = to;
    document.querySelectorAll('[data-preset-group="report"]').forEach(b => b.classList.toggle('active', b.dataset.preset === preset));
    renderReports();
  } else if (group === 'shift') {
    $('shiftFromDate').value = from;
    $('shiftToDate').value = to;
    document.querySelectorAll('[data-preset-group="shift"]').forEach(b => b.classList.toggle('active', b.dataset.preset === preset));
    renderShiftsAndCommissions();
  }
}

// ---------- NOTIFICATIONS & PROFILE MENU ----------
function closeProfileMenu() {
  $('profileMenu')?.classList.add('hidden');
  $('profileMenuBtn')?.setAttribute('aria-expanded', 'false');
}

document.addEventListener('click', e => {
  const notifWrap = $('notifWrap');
  if (notifWrap && !notifWrap.contains(e.target)) {
    $('notifPane')?.classList.add('hidden');
  }
  const profileWrap = $('profileWrap');
  if (profileWrap && !profileWrap.contains(e.target)) {
    closeProfileMenu();
  }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    $('notifPane')?.classList.add('hidden');
    closeProfileMenu();
  }
});

$('notifBellBtn').addEventListener('click', e => {
  e.stopPropagation();
  closeProfileMenu();
  $('notifPane').classList.toggle('hidden');
});

$('profileMenuBtn')?.addEventListener('click', e => {
  e.stopPropagation();
  $('notifPane')?.classList.add('hidden');
  const menu = $('profileMenu');
  if (!menu) return;
  const willOpen = menu.classList.contains('hidden');
  menu.classList.toggle('hidden', !willOpen);
  $('profileMenuBtn')?.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
});

$('viewProfileBtn')?.addEventListener('click', () => {
  closeProfileMenu();
  openMyProfileModal();
});

$('markAllReadBtn').addEventListener('click', markAllNotificationsRead);

async function loadNotifications() {
  if (!user) return;
  const { data, error } = await sb
    .from('notifications')
    .select('*')
    .eq('recipient_id', user.id)
    .order('created_at', { ascending: false })
    .limit(50);
  if (!error && data) {
    notifications = data;
    renderNotifications();
  }
}

function renderNotifications() {
  const unread = notifications.filter(n => !n.is_read).length;
  const badge = $('notifBadge');
  badge.textContent = unread > 99 ? '99+' : String(unread);
  badge.classList.toggle('hidden', unread === 0);

  $('notifList').innerHTML = notifications.length
    ? notifications.map(n => `
        <div class="notif-item ${n.is_read ? '' : 'unread'}" data-action="open-notif" data-id="${esc(n.id)}" data-ticket-id="${esc(n.ticket_id || '')}">
          <div class="notif-dot"></div>
          <div>
            <div class="notif-title">${esc(n.title)}</div>
            <div class="notif-body">${esc(n.body)}</div>
            <div class="notif-time">${esc(fmt(n.created_at))}</div>
          </div>
        </div>
      `).join('')
    : '<div class="empty">No notifications yet.</div>';
}

async function openNotification(notifId, ticketId) {
  $('notifPane').classList.add('hidden');
  const item = notifications.find(n => n.id === notifId);
  if (item && !item.is_read) {
    item.is_read = true;
    renderNotifications();
    await sb.from('notifications').update({ is_read: true }).eq('id', notifId);
  }
  if (ticketId) {
    await loadAll();
    openTicket(ticketId);
  }
}

async function markAllNotificationsRead() {
  if (!user) return;
  notifications.forEach(n => { n.is_read = true; });
  renderNotifications();
  await sb.from('notifications').update({ is_read: true }).eq('recipient_id', user.id).eq('is_read', false);
}

function subscribeNotifications() {
  if (notifChannel) sb.removeChannel(notifChannel);
  notifChannel = sb
    .channel('staff-notifs-' + user.id)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${user.id}` },
      payload => {
        if (!notifications.some(n => n.id === payload.new.id)) {
          notifications.unshift(payload.new);
          renderNotifications();
          toast(`${payload.new.title}: ${payload.new.body}`);
        }
        loadAll();
      }
    )
    .subscribe();
}

function getRelevantStaffIds(roles, extraIds = []) {
  const roleIds = profiles
    .filter(p => p.active && roles.includes(p.role))
    .map(p => p.id);
  return [...new Set([...roleIds, ...extraIds])].filter(uid => uid && uid !== user?.id);
}

async function dispatchTicketNotification({
  recipientIds,
  title,
  body,
  subject,
  ticketNumber,
  plateNumber,
  ticketId = null,
  skipDbInsert = true
}) {
  const uniqueIds = [...new Set((recipientIds || []).filter(uid => uid && uid !== user?.id))];
  if (!uniqueIds.length) return;

  if (!skipDbInsert) {
    try {
      await sb.from('notifications').insert(
        uniqueIds.map(recipient_id => ({
          recipient_id,
          ticket_id: ticketId,
          title,
          body
        }))
      );
    } catch (dbErr) {
      console.warn('Direct notification insert warning:', dbErr);
    }
  }

  try {
    const { data: mailRes, error: mailErr } = await sb.functions.invoke('notify-ticket-event', {
      body: {
        recipient_ids: uniqueIds,
        subject,
        title,
        message: body,
        ticket_number: ticketNumber,
        plate_number: plateNumber,
        ticket_id: ticketId,
        skip_db_insert: skipDbInsert,
        app_url: window.location.origin
      }
    });
    if (mailErr || mailRes?.error) {
      console.warn('Notification dispatch warning:', mailErr || mailRes?.error);
    }
  } catch (e) {
    console.warn('Notification dispatch exception:', e);
  }
}

// ---------- AUTH ----------
$('toggleLoginPass').addEventListener('click', () => {
  const inp = $('password');
  const show = inp.type === 'password';
  inp.type = show ? 'text' : 'password';
  $('toggleLoginPass').textContent = show ? 'Hide' : 'Show';
});

$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  $('loginBtn').disabled = true;
  $('loginError').classList.add('hidden');
  try {
    const { error } = await sb.auth.signInWithPassword({
      email: $('email').value.trim(),
      password: $('password').value
    });
    if (error) throw error;
    await boot();
  } catch (err) {
    $('loginError').textContent = err.message || 'Sign in failed.';
    $('loginError').classList.remove('hidden');
  } finally {
    $('loginBtn').disabled = false;
  }
});

$('logoutBtn').addEventListener('click', async () => {
  closeProfileMenu();
  await sb.auth.signOut();
  resetAppState();
  $('appView').classList.add('hidden');
  $('loginView').classList.remove('hidden');
});

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '--';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function openMyProfileModal() {
  if (!user || !profile) return;
  const canClockIn = !canAdmin() && hasPerm('action_shift_clock');
  const activeShift = canClockIn ? getActiveShift() : null;
  const enabledCount = FEATURE_PERMISSIONS.filter(f => hasPerm(f.key)).length;
  $('modal').className = 'modal';
  $('modal').innerHTML = `
    <div class="modalbox narrow">
      <div class="pagehead">
        <div>
          <h2>My Profile</h2>
          <div class="sub">${esc(user.email || '')}</div>
        </div>
        <button type="button" class="light btn-sm" data-action="close-modal">&#10005;</button>
      </div>
      <div class="ticket-summary-bar" style="margin-top:0">
        <span>Name: <b>${esc(profile.full_name || '—')}</b></span>
        <span>Role: <b style="text-transform:capitalize">${esc(profile.role || '—')}</b></span>
        <span>Status: <span class="pill ${profile.active ? 'completed' : 'cancelled'}">${profile.active ? 'Active' : 'Inactive'}</span></span>
      </div>
      <p class="muted" style="font-size:12px">
        Joined: ${esc(fmt(profile.created_at))}
        ${canClockIn ? `&middot; Shift: <b>${activeShift ? `On shift since ${esc(fmt(activeShift.started_at))}` : 'Off shift'}</b>` : ''}
        &middot; Enabled features: <b>${enabledCount}</b>
      </p>
      <hr>
      <h3 style="margin-bottom:6px">Change Password</h3>
      <form id="changePasswordForm">
        <div class="field">
          <label for="newAccountPass">New password (min. 6 characters)</label>
          <input id="newAccountPass" type="password" minlength="6" required autocomplete="new-password" placeholder="Enter new password">
        </div>
        <div class="field">
          <label for="confirmAccountPass">Confirm new password</label>
          <input id="confirmAccountPass" type="password" minlength="6" required autocomplete="new-password" placeholder="Re-enter new password">
        </div>
        <div class="actions" style="justify-content:flex-end">
          <button type="button" class="light" data-action="close-modal">Close</button>
          <button type="submit" class="btn" id="savePassBtn">Update password</button>
        </div>
      </form>
    </div>
  `;

  $('changePasswordForm').addEventListener('submit', async e => {
    e.preventDefault();
    const p1 = $('newAccountPass').value;
    const p2 = $('confirmAccountPass').value;
    if (p1.length < 6) return toast('Password must be at least 6 characters.');
    if (p1 !== p2) return toast('Passwords do not match.');
    const btn = $('savePassBtn');
    btn.disabled = true;
    try {
      const { error } = await sb.auth.updateUser({ password: p1 });
      if (error) throw error;
      closeModal();
      toast('Password updated.');
    } catch (err) {
      fail(err);
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}

function syncTopUserHeader() {
  if (!profile || !user) return;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : (hour < 17 ? 'Good afternoon' : 'Good evening');
  const displayName = profile.full_name || user.email || 'Team Member';
  if ($('topGreeting')) {
    $('topGreeting').textContent = `${greeting}, ${displayName}`;
  }
  if ($('who')) {
    $('who').innerHTML = `<span class="who-name">${esc(displayName)}</span><span class="who-role">${esc(profile.role)}</span>`;
  }
  if ($('profileAvatar')) $('profileAvatar').textContent = getInitials(displayName);
  if ($('profileMenuName')) $('profileMenuName').textContent = displayName;
  if ($('profileMenuEmail')) $('profileMenuEmail').textContent = user.email || profile.email || profile.role;
}

sb.auth.onAuthStateChange(async event => {
  if (event === 'SIGNED_OUT') {
    resetAppState();
    $('appView').classList.add('hidden');
    $('loginView').classList.remove('hidden');
  } else if (event === 'PASSWORD_RECOVERY') {
    try {
      if (!profile) await boot();
      openMyProfileModal();
      $('newAccountPass')?.focus();
      toast('Enter your new password below.');
    } catch (err) {
      fail(err);
    }
  }
});

async function boot() {
  const { data: { user: u }, error } = await sb.auth.getUser();
  if (error || !u) {
    $('loginView').classList.remove('hidden');
    return;
  }
  user = u;
  const p = await sb.from('profiles').select('*').eq('id', user.id).single();
  if (p.error) throw p.error;
  if (!p.data.active) {
    await sb.auth.signOut();
    resetAppState();
    throw new Error('Your staff account is inactive. Contact the administrator.');
  }
  profile = p.data;
  syncTopUserHeader();
  applyRolePermissions();

  if (!$('shiftFromDate').value && !$('shiftToDate').value) {
    applyPreset('shift', 'month');
  }
  applyPreset('report', 'all');

  if ($('carpetRowsContainer') && !$('carpetRowsContainer').children.length) {
    addCarpetRow();
  }

  $('loginView').classList.add('hidden');
  $('appView').classList.remove('hidden');
  await Promise.all([loadAll(), loadNotifications(), initAnprIntegration()]);
  subscribeNotifications();
  startShiftTimer();
  showPage('dashboard');
}

async function loadAll() {
  if (!user) return;
  if (loadInFlight) return loadInFlight;

  loadInFlight = (async () => {
    const [s, t, c, v, pr, p] = await Promise.all([
      sb.from('services').select('*').eq('active', true).order('name'),
      sb.from('tickets').select('*,vehicles(*),customers(*),ticket_services(*)').order('entry_at', { ascending: false }).limit(TICKET_LOAD_LIMIT),
      sb.from('customers').select('*').order('created_at', { ascending: false }).limit(TICKET_LOAD_LIMIT),
      sb.from('vehicles').select('*').limit(TICKET_LOAD_LIMIT),
      sb.from('profiles').select('*').order('full_name'),
      sb.from('payments').select('*').order('paid_at', { ascending: false }).limit(PAYMENT_LOAD_LIMIT)
    ]);

    for (const x of [s, t, c, v, pr]) {
      if (x.error) throw x.error;
    }

    const localDual = loadLocalDualAssignStore();
    const localSvcAssign = loadLocalServiceAssignStore();
    services = s.data || [];
    tickets = (t.data || []).map(tk => {
      const merged = tk.co_assigned_to === undefined && localDual[tk.id]
        ? { ...tk, co_assigned_to: localDual[tk.id] }
        : { ...tk };
      const lineMap = localSvcAssign[tk.id];
      if (lineMap && Array.isArray(merged.ticket_services)) {
        merged.ticket_services = merged.ticket_services.map(line => {
          if (line.assigned_to !== undefined && line.assigned_to !== null) return line;
          const mapped = lineMap[line.id] || (line.service_id ? lineMap[line.service_id] : null);
          return mapped ? { ...line, assigned_to: mapped } : line;
        });
      }
      return merged;
    });
    customers = c.data || [];
    vehicles = v.data || [];
    profiles = pr.data || [];
    payments = !p.error ? (p.data || []) : [];

    const freshSelf = profiles.find(x => x.id === user?.id);
    if (freshSelf) {
      profile = freshSelf;
      syncTopUserHeader();
      applyRolePermissions();
    }

    populateAttendantDropdowns();
    renderAll();
  })();

  try {
    await loadInFlight;
  } finally {
    loadInFlight = null;
  }
}

function getAttendantName(attendantId) {
  if (!attendantId) return null;
  const st = profiles.find(p => p.id === attendantId);
  return st ? st.full_name : 'Assigned Staff';
}

function isAttendantProfile(p) {
  return p?.role === 'attendant';
}

function populateAttendantDropdowns() {
  const activeAttendants = profiles.filter(p => p.active && isAttendantProfile(p));
  const optionsHtml = `<option value="">-- Unassigned --</option>` +
    activeAttendants.map(p => `<option value="${esc(p.id)}">${esc(p.full_name)}</option>`).join('');
  const secondOptionsHtml = `<option value="">-- None (Single attendant) --</option>` +
    activeAttendants.map(p => `<option value="${esc(p.id)}">${esc(p.full_name)}</option>`).join('');

  ['assignAttendant', 'carpetAssignAttendant'].forEach(selId => {
    const sel = $(selId);
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = optionsHtml;
    if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
  });

  const secondSel = $('assignAttendant2');
  if (secondSel) {
    const prev2 = secondSel.value;
    secondSel.innerHTML = secondOptionsHtml;
    if ([...secondSel.options].some(o => o.value === prev2)) secondSel.value = prev2;
  }

  const assignedIdsInTickets = new Set();
  tickets.forEach(t => getTicketAttendantIds(t).forEach(id => assignedIdsInTickets.add(id)));
  const filterAttendants = profiles.filter(p => isAttendantProfile(p) || assignedIdsInTickets.has(p.id));
  const attendantFilterHtml = `<option value="all">All attendants</option>` +
    filterAttendants.map(p => `<option value="${esc(p.id)}">${esc(p.full_name)}</option>`).join('');

  ['boardAttendantFilter', 'repAttendantFilter', 'shiftAttendantFilter'].forEach(id => {
    const sel = $(id);
    if (!sel) return;
    const cur = sel.value;
    sel.innerHTML = id === 'shiftAttendantFilter'
      ? `<option value="all">All Staff</option>` + profiles.map(p => `<option value="${esc(p.id)}">${esc(p.full_name)}</option>`).join('')
      : attendantFilterHtml;
    if ([...sel.options].some(o => o.value === cur)) sel.value = cur;
  });
}

// ---------- NAVIGATION & NEW TICKET TABS ----------
const ALL_PAGES = ['dashboard', 'new', 'vehicles', 'customers', 'shifts', 'services', 'reports', 'staff'];

function showPage(p) {
  const reqPerm = `page_${p}`;
  if (!hasPerm(reqPerm)) {
    const fallback = ALL_PAGES.find(name => hasPerm(`page_${name}`));
    if (!fallback) {
      toast('No pages are enabled for your account. Contact an administrator.');
      return;
    }
    if (p !== fallback) toast('You do not have access to this section.');
    p = fallback;
  }

  currentPage = p;
  document.querySelectorAll('.page').forEach(x => x.classList.add('hidden'));
  $('page-' + p)?.classList.remove('hidden');
  document.querySelectorAll('[data-page]').forEach(x => x.classList.toggle('active', x.dataset.page === p));
  renderAll();
}

document.querySelectorAll('[data-page]').forEach(b => {
  b.addEventListener('click', () => showPage(b.dataset.page));
});

$('dashNewBtn')?.addEventListener('click', () => showPage('new'));
$('boardNewBtn')?.addEventListener('click', () => showPage('new'));
$('topShiftBtn')?.addEventListener('click', () => showPage('shifts'));

function switchNewTicketTab(tabName) {
  const isCarpet = tabName === 'carpet';
  $('tabRegisterVehicle')?.classList.toggle('active', !isCarpet);
  $('tabRegisterVehicle')?.setAttribute('aria-selected', String(!isCarpet));
  $('tabRegisterCarpet')?.classList.toggle('active', isCarpet);
  $('tabRegisterCarpet')?.setAttribute('aria-selected', String(isCarpet));

  $('panelRegisterVehicle')?.classList.toggle('hidden', isCarpet);
  $('panelRegisterCarpet')?.classList.toggle('hidden', !isCarpet);

  if ($('newPageTitle')) {
    $('newPageTitle').textContent = isCarpet ? 'Register carpet' : 'Register vehicle';
  }
  if ($('newPageSub')) {
    $('newPageSub').textContent = isCarpet
      ? 'Create a carpet cleaning ticket (supports multiple carpet sizes on one order) and assign an attendant.'
      : 'Create a cloud ticket for an arriving vehicle.';
  }
}

$('tabRegisterVehicle')?.addEventListener('click', () => switchNewTicketTab('vehicle'));
$('tabRegisterCarpet')?.addEventListener('click', () => switchNewTicketTab('carpet'));

// ---------- TICKET HELPERS ----------
function isCarpetTicket(t) {
  return !t?.vehicle_id && (t?.ticket_services || []).some(ts =>
    String(ts.service_name_snapshot || '').toLowerCase().startsWith('carpet cleaning')
  );
}

function ticketSubjectLabel(t) {
  if (t?.vehicles?.plate_number) return t.vehicles.plate_number;
  if (isCarpetTicket(t)) {
    const lines = t.ticket_services || [];
    if (lines.length > 1) return `CARPETS (${lines.length} sizes)`;
    return lines[0] ? lines[0].service_name_snapshot : 'CARPET CLEANING';
  }
  return 'NO PLATE';
}

function ticketStatus(t) { return t.status || 'waiting'; }

function statusPill(t) {
  const s = ticketStatus(t);
  return `<span class="pill ${esc(s)}">${esc(s)}</span>`;
}

function attendantPill(t) {
  const ids = getTicketAttendantIds(t);
  if (!ids.length) {
    return `<span class="pill unassigned-pill">Unassigned</span>`;
  }
  return ids.map(id => {
    const name = getAttendantName(id) || 'Assigned Staff';
    return `<span class="pill assigned-pill">&#128100; ${esc(name)}</span>`;
  }).join(' ');
}

function serviceNames(t) {
  const attIds = getTicketAttendantIds(t);
  const showOwners = attIds.length > 1;
  return (t.ticket_services || []).map(x => {
    const qty = Number(x.quantity || 1);
    const base = qty > 1 ? `${x.service_name_snapshot} (x${qty})` : x.service_name_snapshot;
    if (!showOwners) return base;
    const ownerName = getAttendantName(getServiceLineAttendantId(t, x));
    return ownerName ? `${base} [${ownerName}]` : base;
  }).join(', ');
}

function lineTotal(x) {
  if (x.line_total_kes != null) return Number(x.line_total_kes);
  return Number(x.unit_price_kes || 0) * Number(x.quantity || 1);
}

function ticketPayments(ticketId) {
  return payments.filter(p => p.ticket_id === ticketId && p.status === 'recorded');
}

function totalPaid(t) {
  return ticketPayments(t.id).reduce((a, p) => a + Number(p.amount_kes || 0), 0);
}

function ticketTable(list, actions = true) {
  return list.length
    ? `<table>
        <thead>
          <tr>
            <th>Ticket</th>
            <th>Plate / Item</th>
            <th>Attendant(s)</th>
            <th>Services</th>
            <th>Entry</th>
            <th>Status</th>
            <th>Total</th>
            ${actions ? '<th></th>' : ''}
          </tr>
        </thead>
        <tbody>
          ${list.map(t => `
            <tr>
              <td><b>${esc(t.ticket_number)}</b></td>
              <td><b>${esc(ticketSubjectLabel(t))}</b></td>
              <td>${attendantPill(t)}</td>
              <td>${esc(serviceNames(t) || '—')}</td>
              <td>${esc(fmt(t.entry_at))}</td>
              <td>${statusPill(t)}</td>
              <td>${money(t.total_kes)}</td>
              ${actions ? `<td><button type="button" class="light btn-sm" data-action="open-ticket" data-id="${esc(t.id)}">Open</button></td>` : ''}
            </tr>
          `).join('')}
        </tbody>
      </table>`
    : '<div class="empty">No records found.</div>';
}

// ---------- DASHBOARD ----------
function renderDashboard() {
  const todayKey = today();
  const nonCancelled = tickets.filter(t => ticketStatus(t) !== 'cancelled');
  const day = nonCancelled.filter(t => localDateKey(t.entry_at) === todayKey);
  const activeIds = new Set(nonCancelled.map(t => t.id));
  const rev = payments
    .filter(p => p.status === 'recorded' && localDateKey(p.paid_at) === todayKey && (!tickets.length || activeIds.has(p.ticket_id)))
    .reduce((a, p) => a + Number(p.amount_kes || 0), 0);
  const activeTickets = nonCancelled.filter(t => !t.exit_at);

  $('todayLabel').textContent = new Date().toLocaleDateString('en-KE', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
  $('carsToday').textContent = String(day.length);
  $('salesToday').textContent = canPay() ? money(rev) : '—';
  $('onsite').textContent = String(activeTickets.length);
  $('unassignedOnSite').textContent = String(activeTickets.filter(t => !isTicketAssigned(t)).length);
  $('dashVehicles').innerHTML = ticketTable(activeTickets.slice(0, 10));
  renderRecentActivities();
  renderTopServicesChart();
}

function renderRecentActivities() {
  const recentTickets = tickets.slice(0, 10);
  $('dashActivities').innerHTML = recentTickets.length
    ? recentTickets.map(t => {
      const label = ticketSubjectLabel(t);
      return `<div class="recent-ticket-row" data-action="open-ticket" data-id="${esc(t.id)}">
          <b>${esc(label)}</b> &middot; <span class="tk">${esc(t.ticket_number)}</span> &middot; ${statusPill(t)} &middot; <span class="dt">${esc(fmtActivityDate(t.entry_at))}</span>
        </div>`;
    }).join('')
    : '<div class="empty">No recent tickets.</div>';
}

function renderTopServicesChart() {
  const card = $('adminTopServicesCard');
  const container = $('topServicesChart');
  if (!card || !container) return;

  const isAdminUser = canAdmin();
  card.classList.toggle('hidden', !isAdminUser);
  if (!isAdminUser) return;

  const metric = $('topServicesMetric')?.value || 'revenue';
  const { from } = topServicesPeriod === 'all' ? { from: '' } : getPresetRange(topServicesPeriod);

  const periodLabels = {
    today: 'Today',
    week: 'This Week',
    month: 'This Month',
    all: 'All Loaded Tickets'
  };
  if ($('topServicesSub')) {
    $('topServicesSub').textContent = `${periodLabels[topServicesPeriod] || 'This Month'} · Ranked by ${metric === 'count' ? 'wash / item count' : 'gross service revenue'}`;
  }

  const serviceStats = new Map();

  tickets.forEach(t => {
    if (ticketStatus(t) === 'cancelled') return;
    const entryDay = localDateKey(t.entry_at);
    if (from && (!entryDay || entryDay < from)) return;

    (t.ticket_services || []).forEach(line => {
      const rawName = (line.service_name_snapshot || 'Unnamed Service').trim();
      const name = rawName.toLowerCase().startsWith('carpet cleaning') ? 'Carpet Cleaning' : rawName;
      const qty = Math.max(1, Number(line.quantity || 1));
      const rev = lineTotal(line);

      if (!serviceStats.has(name)) {
        serviceStats.set(name, { name, count: 0, revenue: 0 });
      }
      const item = serviceStats.get(name);
      item.count += qty;
      item.revenue += rev;
    });
  });

  const sorted = [...serviceStats.values()].sort((a, b) =>
    metric === 'count'
      ? (b.count - a.count || b.revenue - a.revenue)
      : (b.revenue - a.revenue || b.count - a.count)
  );

  if (!sorted.length) {
    container.innerHTML = '<div class="empty">No service sales recorded in this period.</div>';
    return;
  }

  const topItems = sorted.slice(0, 8);
  const maxVal = Math.max(1, ...topItems.map(x => (metric === 'count' ? x.count : x.revenue)));
  const totalAllVal = sorted.reduce((acc, x) => acc + (metric === 'count' ? x.count : x.revenue), 0);

  container.innerHTML = `
    <div class="svc-chart-list">
      ${topItems.map((item, idx) => {
    const val = metric === 'count' ? item.count : item.revenue;
    const pctWidth = Math.max(4, Math.round((val / maxVal) * 100));
    const sharePct = totalAllVal > 0 ? Math.round((val / totalAllVal) * 100) : 0;
    const primaryLabel = metric === 'count'
      ? `${item.count} item${item.count === 1 ? '' : 's'}`
      : money(item.revenue);
    const secondaryLabel = metric === 'count'
      ? `${money(item.revenue)} · ${sharePct}%`
      : `${item.count} item${item.count === 1 ? '' : 's'} · ${sharePct}%`;

    return `
          <div class="svc-chart-row">
            <div class="svc-chart-meta">
              <div class="svc-chart-name">
                <span class="svc-rank-badge">#${idx + 1}</span>
                <span>${esc(item.name)}</span>
              </div>
              <div class="svc-chart-values">
                <b>${esc(primaryLabel)}</b> &middot; ${esc(secondaryLabel)}
              </div>
            </div>
            <div class="svc-chart-track">
              <div class="svc-chart-fill" style="width:${pctWidth}%"></div>
            </div>
          </div>
        `;
  }).join('')}
    </div>
  `;
}

document.querySelectorAll('[data-svc-period]').forEach(btn => {
  btn.addEventListener('click', () => {
    topServicesPeriod = btn.dataset.svcPeriod;
    document.querySelectorAll('[data-svc-period]').forEach(b => b.classList.toggle('active', b === btn));
    renderTopServicesChart();
  });
});

$('topServicesMetric')?.addEventListener('change', renderTopServicesChart);

// ---------- FILTERING & VEHICLE BOARD ----------
function filterTicketList(list, { assignFilter, attendantFilter, statusFilter, fromDate, toDate, search }) {
  const q = (search || '').trim().toLowerCase();
  return list.filter(t => {
    if (assignFilter === 'assigned' && !isTicketAssigned(t)) return false;
    if (assignFilter === 'unassigned' && isTicketAssigned(t)) return false;
    if (attendantFilter && attendantFilter !== 'all' && !isTicketAssignedTo(t, attendantFilter)) return false;
    if (statusFilter && statusFilter !== 'all' && ticketStatus(t) !== statusFilter) return false;

    const entryDay = localDateKey(t.entry_at);
    if (fromDate && (!entryDay || entryDay < fromDate)) return false;
    if (toDate && (!entryDay || entryDay > toDate)) return false;

    if (q) {
      const hay = [
        t.ticket_number,
        ticketSubjectLabel(t),
        t.vehicles?.plate_number,
        t.vehicles?.make_model,
        t.customers?.full_name,
        t.customers?.phone,
        serviceNames(t),
        getTicketAttendantLabel(t),
        entryDay
      ].filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderVehicles() {
  const filtered = filterTicketList(tickets, {
    assignFilter: $('boardAssignFilter')?.value || 'all',
    attendantFilter: $('boardAttendantFilter')?.value || 'all',
    statusFilter: $('boardStatusFilter')?.value || 'all',
    search: $('boardSearch')?.value || ''
  });
  $('allVehicles').innerHTML = ticketTable(filtered, true);
}

['boardAssignFilter', 'boardAttendantFilter', 'boardStatusFilter'].forEach(id => {
  $(id)?.addEventListener('change', renderVehicles);
});
$('boardSearch')?.addEventListener('input', renderVehicles);

// ---------- NEW VEHICLE TICKET FORM ----------
function renderServiceChoices() {
  const container = $('serviceChoices');
  if (!container) return;
  const previouslyChecked = new Set([...container.querySelectorAll('.svc:checked')].map(x => x.value));
  container.innerHTML = services.map(s => `
    <label class="service">
      <input type="checkbox" class="svc" value="${esc(s.id)}" ${previouslyChecked.has(s.id) ? 'checked' : ''}>
      <span>${esc(s.name)}</span>
      <span>${money(s.price_kes)}</span>
    </label>
  `).join('');
  updateNewTicketSummary();
  renderDualServiceSplitSelector();
}

function renderDualServiceSplitSelector() {
  const box = $('dualServiceSplitBox');
  const grid = $('dualServiceSplitChoices');
  if (!box || !grid) return;

  const att1Id = $('assignAttendant')?.value || '';
  const att2Id = $('assignAttendant2')?.value || '';
  const chosenServices = [...document.querySelectorAll('#serviceChoices .svc:checked')]
    .map(x => services.find(s => s.id === x.value))
    .filter(Boolean);

  const chosenIds = new Set(chosenServices.map(s => s.id));
  for (const sid of [...newTicketAtt2ServiceIds]) {
    if (!chosenIds.has(sid)) newTicketAtt2ServiceIds.delete(sid);
  }

  if (!att2Id || att1Id === att2Id || !chosenServices.length) {
    box.classList.add('hidden');
    grid.innerHTML = '';
    return;
  }

  const att2Name = getAttendantName(att2Id) || 'Second Attendant';
  const att1Name = att1Id ? (getAttendantName(att1Id) || 'Primary Attendant') : 'Primary Attendant (Unassigned)';
  if ($('dualSplitAtt2Name')) $('dualSplitAtt2Name').textContent = att2Name;
  if ($('dualSplitAtt1Name')) $('dualSplitAtt1Name').textContent = att1Name;

  box.classList.remove('hidden');
  grid.innerHTML = chosenServices.map(s => `
    <label class="dual-split-item">
      <input type="checkbox" class="dual-svc-chk" value="${esc(s.id)}" ${newTicketAtt2ServiceIds.has(s.id) ? 'checked' : ''}>
      <span>${esc(s.name)}</span>
      <b>${money(s.price_kes)}</b>
    </label>
  `).join('');
}

$('dualServiceSplitChoices')?.addEventListener('change', e => {
  const chk = e.target.closest('.dual-svc-chk');
  if (!chk) return;
  if (chk.checked) newTicketAtt2ServiceIds.add(chk.value);
  else newTicketAtt2ServiceIds.delete(chk.value);
});

$('assignAttendant')?.addEventListener('change', renderDualServiceSplitSelector);
$('assignAttendant2')?.addEventListener('change', renderDualServiceSplitSelector);

function updateNewTicketSummary() {
  const chosen = [...document.querySelectorAll('#serviceChoices .svc:checked')]
    .map(x => services.find(s => s.id === x.value))
    .filter(Boolean);
  const subtotal = chosen.reduce((a, s) => a + Number(s.price_kes || 0), 0);
  const discount = Math.max(0, Number($('discount')?.value) || 0);
  const total = Math.max(0, subtotal - discount);

  if ($('newSvcCount')) $('newSvcCount').textContent = String(chosen.length);
  if ($('newSubtotal')) $('newSubtotal').textContent = money(subtotal);
  if ($('newDiscountPreview')) $('newDiscountPreview').textContent = money(discount);
  if ($('newTotalPreview')) $('newTotalPreview').textContent = money(total);
}

$('serviceChoices')?.addEventListener('change', () => {
  updateNewTicketSummary();
  renderDualServiceSplitSelector();
});
$('discount')?.addEventListener('input', updateNewTicketSummary);

function handlePlateLookup() {
  const plate = normalizePlate($('plate')?.value);
  const hint = $('plateLookupHint');
  if (!hint) return;
  if (!plate || plate.length < 3) {
    hint.textContent = '';
    return;
  }
  const existingVehicle = vehicles.find(v => normalizePlate(v.plate_number) === plate);
  if (!existingVehicle) {
    hint.textContent = '';
    return;
  }
  const pastCount = tickets.filter(t => t.vehicle_id === existingVehicle.id && ticketStatus(t) !== 'cancelled').length;
  const linkedCust = customers.find(c => c.id === existingVehicle.customer_id);
  hint.textContent = `Returning vehicle (${pastCount} previous visit${pastCount === 1 ? '' : 's'})`;

  if (!$('vehicle').value.trim() && existingVehicle.make_model) {
    $('vehicle').value = existingVehicle.make_model;
  }
  if (linkedCust) {
    if (!$('customer').value.trim() && linkedCust.full_name) $('customer').value = linkedCust.full_name;
    if (!$('phone').value.trim() && linkedCust.phone) $('phone').value = linkedCust.phone;
  }
}

$('plate')?.addEventListener('blur', handlePlateLookup);

async function resolveOrCreateCustomer(customerName, phone, fallbackCustomerId = null) {
  const cleanName = customerName.trim();
  const cleanPhone = phone.trim();
  if (!cleanName && !cleanPhone) return fallbackCustomerId;

  const normPhone = normalizePhone(cleanPhone);
  if (normPhone) {
    const existingLocal = customers.find(c => normalizePhone(c.phone) === normPhone);
    if (existingLocal) {
      if (cleanName && !existingLocal.full_name) {
        await sb.from('customers').update({ full_name: cleanName }).eq('id', existingLocal.id);
      }
      return existingLocal.id;
    }
  }

  const q = await sb.from('customers').insert({
    full_name: cleanName || null,
    phone: cleanPhone || null
  }).select().single();
  if (q.error) throw q.error;
  return q.data.id;
}

$('ticketForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (!canFront()) return toast('Your role cannot register vehicles.');

  const btn = $('createTicketBtn');
  btn.disabled = true;

  try {
    const chosen = [...document.querySelectorAll('#serviceChoices .svc:checked')]
      .map(x => services.find(s => s.id === x.value))
      .filter(Boolean);
    if (!chosen.length) throw new Error('Select at least one service.');

    const subtotal = chosen.reduce((a, s) => a + Number(s.price_kes || 0), 0);
    const discount = Math.max(0, Math.round(Number($('discount').value) || 0));
    if (discount > subtotal) throw new Error('Discount cannot exceed subtotal.');

    const plate = normalizePlate($('plate').value);
    if (!plate || plate.length < 3) throw new Error('Enter a valid vehicle number plate.');

    const makeModel = $('vehicle').value.trim();
    const customerName = $('customer').value.trim();
    const phone = $('phone').value.trim();

    const vRes = await sb.from('vehicles').select('*').eq('plate_number', plate).maybeSingle();
    if (vRes.error) throw vRes.error;

    const existingVehicle = vRes.data;
    const customerId = await resolveOrCreateCustomer(customerName, phone, existingVehicle?.customer_id || null);

    let vehicleId;
    if (existingVehicle) {
      vehicleId = existingVehicle.id;
      const up = await sb.from('vehicles').update({
        make_model: makeModel || existingVehicle.make_model,
        customer_id: customerId || existingVehicle.customer_id
      }).eq('id', vehicleId);
      if (up.error) throw up.error;
    } else {
      const ins = await sb.from('vehicles').insert({
        plate_number: plate,
        make_model: makeModel || null,
        customer_id: customerId
      }).select().single();
      if (ins.error) throw ins.error;
      vehicleId = ins.data.id;
    }

    const rawAtt1 = $('assignAttendant').value || null;
    const rawAtt2 = $('assignAttendant2')?.value || null;
    if (rawAtt1 && rawAtt2 && rawAtt1 === rawAtt2) {
      throw new Error('Select two different attendants for dual assignment.');
    }
    if (rawAtt2 && !rawAtt1) {
      throw new Error('Select a Primary Attendant before adding a Second Attendant.');
    }
    const { primary: assignedTo, secondary: coAssignedTo } = resolveAttendantPair(rawAtt1, rawAtt2);

    for (const attId of [assignedTo, coAssignedTo].filter(Boolean)) {
      const targetAtt = profiles.find(p => p.id === attId);
      if (!targetAtt || !targetAtt.active || !isAttendantProfile(targetAtt)) {
        throw new Error('Tickets can only be assigned to active attendants.');
      }
    }

    const num = 'SD-' + new Date().toISOString().replace(/\D/g, '').slice(2, 14) + '-' + Math.floor(Math.random() * 90 + 10);
    const basePayload = {
      ticket_number: num,
      vehicle_id: vehicleId,
      customer_id: customerId,
      assigned_to: assignedTo,
      status: 'waiting',
      created_by: user.id,
      subtotal_kes: subtotal,
      discount_kes: discount,
      total_kes: subtotal - discount,
      notes: $('notes').value.trim() || null
    };

    let tRes = await sb.from('tickets').insert(
      coAssignColumnSupported ? { ...basePayload, co_assigned_to: coAssignedTo } : basePayload
    ).select().single();

    if (tRes.error && /co_assigned_to|column|schema cache/i.test(tRes.error.message || '')) {
      coAssignColumnSupported = false;
      tRes = await sb.from('tickets').insert(basePayload).select().single();
    }
    if (tRes.error) throw tRes.error;

    if (coAssignedTo) {
      saveLocalDualAssign(tRes.data.id, coAssignedTo);
    }

    const att2AssignedSvcIds = coAssignedTo ? new Set(newTicketAtt2ServiceIds) : new Set();
    const baseLines = chosen.map(s => ({
      ticket_id: tRes.data.id,
      service_id: s.id,
      service_name_snapshot: s.name,
      unit_price_kes: s.price_kes,
      quantity: 1
    }));
    const linesWithAssign = baseLines.map(l => ({
      ...l,
      assigned_to: att2AssignedSvcIds.has(l.service_id) ? coAssignedTo : assignedTo
    }));

    let liRes = await sb.from('ticket_services').insert(
      serviceAssignColumnSupported ? linesWithAssign : baseLines
    ).select();

    if (liRes.error && /assigned_to|column|schema cache/i.test(liRes.error.message || '')) {
      serviceAssignColumnSupported = false;
      liRes = await sb.from('ticket_services').insert(baseLines).select();
    }
    if (liRes.error) {
      await sb.from('tickets').delete().eq('id', tRes.data.id);
      throw liRes.error;
    }

    if (coAssignedTo) {
      const localMap = {};
      (liRes.data || baseLines).forEach(row => {
        const owner = att2AssignedSvcIds.has(row.service_id) ? coAssignedTo : assignedTo;
        if (row.id) localMap[row.id] = owner;
        if (row.service_id) localMap[row.service_id] = owner;
      });
      saveLocalServiceAssignMap(tRes.data.id, localMap);
    }

    if (activeAnprEventId) {
      await claimAnprEvent(activeAnprEventId, tRes.data.id);
      activeAnprEventId = null;
    }

    const svcNames = chosen.map(s => s.name).join(', ');
    const assignedIds = [assignedTo, coAssignedTo].filter(Boolean);
    const attNamesLabel = assignedIds.map(id => getAttendantName(id)).filter(Boolean).join(' & ');
    const adminIds = getRelevantStaffIds(['administrator']);
    if (adminIds.length) {
      await dispatchTicketNotification({
        recipientIds: adminIds,
        title: `New Ticket Created (${plate})`,
        body: `${profile.full_name} created ticket ${num} (${plate}) for ${svcNames}${attNamesLabel ? ` — assigned to ${attNamesLabel}` : ' (Unassigned)'}.`,
        subject: `New Wash Ticket: ${plate} (${num})`,
        ticketNumber: num,
        plateNumber: plate,
        ticketId: tRes.data.id,
        skipDbInsert: false
      });
    }
    const notifyAttendants = assignedIds.filter(id => id !== user?.id);
    if (notifyAttendants.length) {
      await dispatchTicketNotification({
        recipientIds: notifyAttendants,
        title: `New Ticket Assigned (${plate})`,
        body: `${profile.full_name} assigned you to new ticket ${num} (${plate}) for ${svcNames}.`,
        subject: `New Ticket Assigned: ${plate} (${num})`,
        ticketNumber: num,
        plateNumber: plate,
        ticketId: tRes.data.id,
        skipDbInsert: true
      });
    }

    $('ticketForm').reset();
    $('discount').value = '0';
    $('plateLookupHint').textContent = '';
    newTicketAtt2ServiceIds = new Set();
    renderDualServiceSplitSelector();
    updateNewTicketSummary();
    toast('Ticket created: ' + num);
    await loadAll();
    showPage('vehicles');
    openTicket(tRes.data.id);
  } catch (err) {
    fail(err);
  } finally {
    btn.disabled = false;
  }
});

// ---------- NEW CARPET TICKET FORM (MULTIPLE CARPET SIZES) ----------
let carpetRowSeq = 0;

function createCarpetRowElement() {
  carpetRowSeq += 1;
  const uid = carpetRowSeq;
  const row = document.createElement('div');
  row.className = 'carpet-item-row';
  row.innerHTML = `
    <div class="carpet-item-top">
      <span class="carpet-row-title">Carpet #1</span>
      <button type="button" class="red btn-sm carpet-remove-btn hidden" title="Remove this carpet">&#10005; Remove</button>
    </div>
    <div class="carpet-item-grid">
      <div class="field">
        <label for="carpetSizeSelect_${uid}">Carpet size *</label>
        <select id="carpetSizeSelect_${uid}" class="carpet-size-select" required>
          <option value="Small (4x6 ft)">Small (4x6 ft)</option>
          <option value="Medium (5x8 ft)" selected>Medium (5x8 ft)</option>
          <option value="Large (6x9 ft)">Large (6x9 ft)</option>
          <option value="Extra Large (8x11 ft)">Extra Large (8x11 ft)</option>
          <option value="Runner / Hallway">Runner / Hallway</option>
          <option value="custom">Custom size (Specify manually)...</option>
        </select>
        <input id="carpetCustomSize_${uid}" class="carpet-custom-size hidden" maxlength="60" style="margin-top:8px"
          placeholder="Enter size (e.g. 10x12 ft)">
      </div>
      <div class="field">
        <label for="carpetQuantity_${uid}">Quantity *</label>
        <input id="carpetQuantity_${uid}" class="carpet-quantity" type="number" min="1" step="1" value="1" required>
      </div>
      <div class="field">
        <label for="carpetUnitPrice_${uid}">Price per carpet (KSh) *</label>
        <input id="carpetUnitPrice_${uid}" class="carpet-unit-price" type="number" min="0" step="1" required placeholder="e.g. 1000">
      </div>
    </div>
  `;
  return row;
}

function syncCarpetRowNumbers() {
  const container = $('carpetRowsContainer');
  if (!container) return;
  const rows = [...container.querySelectorAll('.carpet-item-row')];
  rows.forEach((row, idx) => {
    const title = row.querySelector('.carpet-row-title');
    if (title) title.textContent = `Carpet #${idx + 1}`;
    const rmBtn = row.querySelector('.carpet-remove-btn');
    if (rmBtn) rmBtn.classList.toggle('hidden', rows.length <= 1);
  });
}

function addCarpetRow() {
  const container = $('carpetRowsContainer');
  if (!container) return;
  const row = createCarpetRowElement();
  container.appendChild(row);
  syncCarpetRowNumbers();
  updateCarpetTicketSummary();
  return row;
}

function resetCarpetRows() {
  const container = $('carpetRowsContainer');
  if (!container) return;
  container.innerHTML = '';
  addCarpetRow();
}

function getCarpetRowsValues() {
  const container = $('carpetRowsContainer');
  const rows = container ? [...container.querySelectorAll('.carpet-item-row')] : [];
  return rows.map((row, idx) => {
    const sizeSelectVal = row.querySelector('.carpet-size-select')?.value || 'Medium (5x8 ft)';
    const customInp = row.querySelector('.carpet-custom-size');
    const customSizeVal = customInp?.value.trim() || '';
    const sizeLabel = sizeSelectVal === 'custom' ? (customSizeVal || 'Custom size') : sizeSelectVal;
    const qty = Math.max(1, Math.round(Number(row.querySelector('.carpet-quantity')?.value) || 1));
    const unitPrice = Math.max(0, Math.round(Number(row.querySelector('.carpet-unit-price')?.value) || 0));
    return {
      index: idx + 1,
      sizeSelectVal,
      customSizeVal,
      customInp,
      sizeLabel,
      qty,
      unitPrice,
      lineTotal: qty * unitPrice
    };
  });
}

function updateCarpetTicketSummary() {
  const items = getCarpetRowsValues();
  const totalQty = items.reduce((a, x) => a + x.qty, 0);
  const grandTotal = items.reduce((a, x) => a + x.lineTotal, 0);
  const sizeSummary = items.length === 1
    ? items[0].sizeLabel
    : `${items.length} sizes (${items.map(x => `${x.sizeLabel} x${x.qty}`).join(', ')})`;

  if ($('carpetSizePreview')) $('carpetSizePreview').textContent = sizeSummary;
  if ($('carpetQtyPreview')) $('carpetQtyPreview').textContent = String(totalQty);
  if ($('carpetTotalPreview')) $('carpetTotalPreview').textContent = money(grandTotal);
}

$('addCarpetRowBtn')?.addEventListener('click', () => {
  const newRow = addCarpetRow();
  newRow?.querySelector('.carpet-size-select')?.focus();
});

$('carpetRowsContainer')?.addEventListener('change', e => {
  const sel = e.target.closest('.carpet-size-select');
  if (!sel) return;
  const row = sel.closest('.carpet-item-row');
  const customInp = row?.querySelector('.carpet-custom-size');
  if (customInp) {
    if (sel.value === 'custom') {
      customInp.classList.remove('hidden');
      customInp.required = true;
      customInp.focus();
    } else {
      customInp.classList.add('hidden');
      customInp.required = false;
      customInp.value = '';
    }
  }
  updateCarpetTicketSummary();
});

$('carpetRowsContainer')?.addEventListener('input', e => {
  if (e.target.matches('.carpet-custom-size, .carpet-quantity, .carpet-unit-price')) {
    updateCarpetTicketSummary();
  }
});

$('carpetRowsContainer')?.addEventListener('click', e => {
  const rmBtn = e.target.closest('.carpet-remove-btn');
  if (!rmBtn) return;
  const container = $('carpetRowsContainer');
  if (!container || container.querySelectorAll('.carpet-item-row').length <= 1) return;
  rmBtn.closest('.carpet-item-row')?.remove();
  syncCarpetRowNumbers();
  updateCarpetTicketSummary();
});

$('carpetForm')?.addEventListener('submit', async e => {
  e.preventDefault();
  if (!canFront()) return toast('Your role cannot register carpet tickets.');

  const btn = $('createCarpetTicketBtn');
  btn.disabled = true;

  try {
    const customerName = $('carpetCustomer').value.trim();
    const phone = $('carpetPhone').value.trim();
    if (!customerName) throw new Error('Enter customer name.');
    if (!phone) throw new Error('Enter customer phone number.');

    const items = getCarpetRowsValues();
    if (!items.length) throw new Error('Add at least one carpet.');

    for (const item of items) {
      if (item.sizeSelectVal === 'custom' && !item.customSizeVal) {
        item.customInp?.focus();
        throw new Error(`Specify the custom carpet size for Carpet #${item.index}.`);
      }
      if (item.qty < 1) throw new Error(`Quantity must be at least 1 for Carpet #${item.index}.`);
      if (item.unitPrice <= 0) throw new Error(`Enter a valid price per carpet for Carpet #${item.index}.`);
    }

    const total = items.reduce((a, x) => a + x.lineTotal, 0);
    const totalPieces = items.reduce((a, x) => a + x.qty, 0);

    const assignedTo = $('carpetAssignAttendant').value || null;
    if (assignedTo) {
      const targetAtt = profiles.find(p => p.id === assignedTo);
      if (!targetAtt || !targetAtt.active || !isAttendantProfile(targetAtt)) {
        throw new Error('Tickets can only be assigned to active attendants.');
      }
    }

    const customerId = await resolveOrCreateCustomer(customerName, phone, null);
    const num = 'SD-' + new Date().toISOString().replace(/\D/g, '').slice(2, 14) + '-' + Math.floor(Math.random() * 90 + 10);
    const itemTag = items.length === 1
      ? `Carpet (${items[0].sizeLabel})`
      : `Carpets (${items.length} sizes, ${totalPieces} pcs)`;

    const tRes = await sb.from('tickets').insert({
      ticket_number: num,
      vehicle_id: null,
      customer_id: customerId,
      assigned_to: assignedTo,
      status: 'waiting',
      created_by: user.id,
      subtotal_kes: total,
      discount_kes: 0,
      total_kes: total,
      notes: $('carpetNotes').value.trim() || null
    }).select().single();
    if (tRes.error) throw tRes.error;

    const linePayloads = items.map(item => ({
      ticket_id: tRes.data.id,
      service_id: null,
      service_name_snapshot: `Carpet Cleaning - ${item.sizeLabel}`,
      unit_price_kes: item.unitPrice,
      quantity: item.qty
    }));

    const liRes = await sb.from('ticket_services').insert(linePayloads);
    if (liRes.error) {
      await sb.from('tickets').delete().eq('id', tRes.data.id);
      throw liRes.error;
    }

    const attName = getAttendantName(assignedTo);
    const descText = `${items.map(x => `${x.sizeLabel} x${x.qty}`).join(', ')} (Total: ${money(total)})`;
    const adminIds = getRelevantStaffIds(['administrator']);
    if (adminIds.length) {
      await dispatchTicketNotification({
        recipientIds: adminIds,
        title: `New Carpet Ticket (${itemTag})`,
        body: `${profile.full_name} created carpet ticket ${num} for ${customerName} — ${descText}${attName ? ` — assigned to ${attName}` : ' (Unassigned)'}.`,
        subject: `New Carpet Ticket: ${itemTag} (${num})`,
        ticketNumber: num,
        plateNumber: itemTag,
        ticketId: tRes.data.id,
        skipDbInsert: false
      });
    }
    if (assignedTo && assignedTo !== user?.id) {
      await dispatchTicketNotification({
        recipientIds: [assignedTo],
        title: `New Carpet Ticket Assigned (${itemTag})`,
        body: `${profile.full_name} assigned you to carpet ticket ${num} for ${customerName} — ${descText}.`,
        subject: `Carpet Ticket Assigned: ${itemTag} (${num})`,
        ticketNumber: num,
        plateNumber: itemTag,
        ticketId: tRes.data.id,
        skipDbInsert: true
      });
    }

    $('carpetForm').reset();
    resetCarpetRows();
    toast('Carpet ticket created: ' + num);
    await loadAll();
    showPage('vehicles');
    openTicket(tRes.data.id);
  } catch (err) {
    fail(err);
  } finally {
    btn.disabled = false;
  }
});

// ---------- MODALS & TICKET ACTIONS ----------
function closeModal() {
  if (typeof activeModalCleanup === 'function') {
    try { activeModalCleanup(); } catch { }
    activeModalCleanup = null;
  }
  stopCameraStream();
  const m = $('modal');
  if (!m) return;
  m.className = 'hidden';
  m.innerHTML = '';
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('modal').classList.contains('hidden')) {
    closeModal();
  }
});

$('modal').addEventListener('click', e => {
  if (e.target === $('modal')) {
    closeModal();
  }
});

function showConfirmModal({ title, message, confirmLabel = 'Confirm', danger = true, onConfirm }) {
  $('modal').className = 'modal';
  $('modal').innerHTML = `
    <div class="modalbox narrow">
      <div class="pagehead">
        <div><h2>${esc(title)}</h2></div>
        <button type="button" class="light btn-sm" data-action="close-modal">&#10005;</button>
      </div>
      <p>${esc(message)}</p>
      <div class="actions" style="justify-content:flex-end">
        <button type="button" class="light" data-action="close-modal">Cancel</button>
        <button type="button" class="${danger ? 'btn' : 'green'}" id="confirmOkBtn">${esc(confirmLabel)}</button>
      </div>
    </div>
  `;
  $('confirmOkBtn').addEventListener('click', async () => {
    $('confirmOkBtn').disabled = true;
    try {
      await onConfirm();
    } finally {
      if ($('confirmOkBtn')) $('confirmOkBtn').disabled = false;
    }
  });
}

function openTicket(id) {
  const t = tickets.find(x => x.id === id);
  if (!t) return;

  const status = ticketStatus(t);
  const isClosed = status === 'closed';
  const isCancelled = status === 'cancelled';
  const ticketPmts = ticketPayments(t.id);
  const paid = totalPaid(t);
  const bal = Number(t.total_kes || 0) - paid;
  const isCarpet = isCarpetTicket(t);

  let acts = '';
  if (hasPerm('action_ticket_status') && status === 'waiting') acts += `<button type="button" class="btn" data-action="change-status" data-id="${esc(id)}" data-status="washing">Start service</button>`;
  if (hasPerm('action_ticket_status') && status === 'washing') acts += `<button type="button" class="btn" data-action="change-status" data-id="${esc(id)}" data-status="completed">Finish service</button>`;
  if (hasPerm('action_payment_record') && bal > 0 && !isCancelled) acts += `<button type="button" class="green" data-action="open-payment" data-id="${esc(id)}">Record payment</button>`;
  if (hasPerm('action_receipt_print')) acts += `<button type="button" class="light" data-action="print-receipt" data-id="${esc(id)}">Print receipt</button>`;
  if (hasPerm('action_ticket_status') && !t.exit_at && status === 'completed' && bal <= 0) acts += `<button type="button" class="gold" data-action="change-status" data-id="${esc(id)}" data-status="closed">Check out</button>`;
  if (hasPerm('action_ticket_edit') && !isClosed && !isCancelled && !isCarpet) {
    acts += `<button type="button" class="light" data-action="edit-ticket" data-id="${esc(id)}">Edit ticket</button>`;
  }
  if (hasPerm('action_ticket_cancel') && !isClosed && !isCancelled) {
    acts += `<button type="button" class="red" data-action="cancel-ticket" data-id="${esc(id)}">Cancel ticket</button>`;
  }

  const canAssign = hasPerm('action_ticket_assign');
  const assignedIds = getTicketAttendantIds(t);
  const primaryId = t.assigned_to || assignedIds[0] || '';
  const secondaryId = (t.co_assigned_to && t.co_assigned_to !== primaryId)
    ? t.co_assigned_to
    : (assignedIds.find(uid => uid !== primaryId) || '');
  const selectableAttendants = profiles.filter(p => (p.active && isAttendantProfile(p)) || assignedIds.includes(p.id));
  const lines = t.ticket_services || [];

  const buildAssignOpts = (emptyLabel, selectedId) => `<option value="">${emptyLabel}</option>` +
    selectableAttendants.map(p => {
      const suffix = !isAttendantProfile(p) ? ` (${esc(p.role)})` : (!p.active ? ' (inactive)' : '');
      return `<option value="${esc(p.id)}" ${selectedId === p.id ? 'selected' : ''}>${esc(p.full_name)}${suffix}</option>`;
    }).join('');

  $('modal').className = 'modal';
  $('modal').innerHTML = `<div class="modalbox">
    <div class="pagehead">
      <div>
        <h2>${esc(t.ticket_number)}</h2>
        <div class="sub">${esc(ticketSubjectLabel(t))}${t.vehicles?.make_model ? ` (${esc(t.vehicles.make_model)})` : ''} &middot; ${esc(fmt(t.entry_at))}</div>
      </div>
      <button type="button" class="light btn-sm" data-action="close-modal">&#10005;</button>
    </div>
    <div class="two">
      <div>Customer: <b>${esc(t.customers?.full_name || 'Walk-in')}</b></div>
      <div>Phone: ${esc(t.customers?.phone || '—')}</div>
    </div>
    ${t.notes ? `<div class="notice ${isCancelled ? 'danger' : ''}" style="margin-top:12px"><b>Notes:</b> ${esc(t.notes)}</div>` : ''}
    <div class="field" style="margin-top:14px">
      <label for="modalAttendantSelect">${isCarpet ? 'Assigned Attendant' : 'Assigned Attendant(s)'}</label>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <select id="modalAttendantSelect" style="flex:1;min-width:170px" ${isClosed || isCancelled || !canAssign ? 'disabled' : ''}>${buildAssignOpts('-- Unassigned --', primaryId)}</select>
        ${!isCarpet ? `<select id="modalAttendantSelect2" style="flex:1;min-width:170px" ${isClosed || isCancelled || !canAssign ? 'disabled' : ''}>${buildAssignOpts('-- Second attendant (None) --', secondaryId)}</select>` : ''}
        ${!isClosed && !isCancelled && canAssign ? `<button class="btn" type="button" data-action="save-attendant" data-id="${esc(id)}">Save</button>` : ''}
      </div>
    </div>

    ${!isCarpet && !isClosed && !isCancelled && canAssign && lines.length ? `
      <div id="modalDualSplitBox" class="dual-split-box ${secondaryId ? '' : 'hidden'}">
        <div class="dual-split-head">
          <b>Allocate Services to <span id="modalDualAtt2Name">${esc(getAttendantName(secondaryId) || 'Second Attendant')}</span></b>
          <span class="muted">Unchecked services stay with <b id="modalDualAtt1Name">${esc(getAttendantName(primaryId) || 'Primary Attendant')}</b></span>
        </div>
        <div class="dual-split-grid">
          ${lines.map((x, idx) => {
    const lineKey = x.id || x.service_id || String(idx);
    const isAtt2 = Boolean(secondaryId) && getServiceLineAttendantId(t, x) === secondaryId;
    return `
              <label class="dual-split-item">
                <input type="checkbox" class="modal-dual-svc-chk" data-line-key="${esc(lineKey)}" ${isAtt2 ? 'checked' : ''}>
                <span>${esc(x.service_name_snapshot)}</span>
                <b>${money(lineTotal(x))}</b>
              </label>
            `;
  }).join('')}
        </div>
      </div>
    ` : ''}

    <hr>
    <h3>Services</h3>
    ${lines.map(x => {
    const qty = Number(x.quantity || 1);
    const qtyLabel = qty > 1 ? ` (x${qty} @ ${money(x.unit_price_kes)})` : '';
    const lineOwnerId = getServiceLineAttendantId(t, x);
    const lineOwnerName = getAttendantName(lineOwnerId);
    const ownerBadge = (assignedIds.length > 1 && lineOwnerName)
      ? `<span class="svc-owner-tag ${lineOwnerId === secondaryId ? 'secondary' : ''}">${esc(lineOwnerName)}</span>`
      : '';
    return `<p>${esc(x.service_name_snapshot)}${esc(qtyLabel)}${ownerBadge} <b style="float:right">${money(lineTotal(x))}</b></p>`;
  }).join('') || '<p class="muted">No services recorded.</p>'}
    <p>Subtotal <b style="float:right">${money(t.subtotal_kes)}</b></p>
    <p>Discount <b style="float:right">-${money(t.discount_kes)}</b></p>
    <h3>Total <b style="float:right">${money(t.total_kes)}</b></h3>
    <p>Paid <b>${money(paid)}</b> &middot; Balance <b>${money(Math.max(0, bal))}</b></p>
    ${ticketPmts.length ? `
      <div class="payment-log">
        <div class="statlabel" style="margin-bottom:4px">Recorded Payments</div>
        ${ticketPmts.map(pm => `
          <div class="payment-log-item">
            <span>${esc((pm.method || '').toUpperCase())} &middot; ${esc(fmt(pm.paid_at))}</span>
            <b>${money(pm.amount_kes)}</b>
          </div>
        `).join('')}
      </div>
    ` : ''}
    <p style="margin-top:12px">Status: ${statusPill(t)} &nbsp; ${attendantPill(t)}</p>
    <p class="muted">Entry ${esc(fmt(t.entry_at))} &middot; Start ${esc(fmt(t.service_started_at))} &middot; Finish ${esc(fmt(t.service_finished_at))} &middot; Exit ${esc(fmt(t.exit_at))}</p>
    <div class="actions">${acts}</div>
    <div class="actions"><button type="button" class="light" data-action="close-modal">Close</button></div>
  </div>`;

  const syncModalDualSplit = () => {
    const box = $('modalDualSplitBox');
    if (!box) return;
    const p1 = $('modalAttendantSelect')?.value || '';
    const p2 = $('modalAttendantSelect2')?.value || '';
    if (!p2 || p1 === p2) {
      box.classList.add('hidden');
      return;
    }
    box.classList.remove('hidden');
    if ($('modalDualAtt2Name')) $('modalDualAtt2Name').textContent = getAttendantName(p2) || 'Second Attendant';
    if ($('modalDualAtt1Name')) $('modalDualAtt1Name').textContent = getAttendantName(p1) || 'Primary Attendant';
  };

  $('modalAttendantSelect')?.addEventListener('change', syncModalDualSplit);
  $('modalAttendantSelect2')?.addEventListener('change', syncModalDualSplit);
}

async function assignTicketAttendant(id) {
  if (!hasPerm('action_ticket_assign')) return toast('You do not have permission to assign attendants.');
  try {
    const ticket = tickets.find(x => x.id === id);
    const raw1 = $('modalAttendantSelect')?.value || null;
    const raw2 = $('modalAttendantSelect2')?.value || null;
    if (raw1 && raw2 && raw1 === raw2) {
      return toast('Select two different attendants for dual assignment.');
    }
    if (raw2 && !raw1) {
      return toast('Select a Primary Attendant before adding a Second Attendant.');
    }

    const { primary: attendantId, secondary: coAttendantId } = resolveAttendantPair(raw1, raw2);
    const prevIds = getTicketAttendantIds(ticket);

    for (const attId of [attendantId, coAttendantId].filter(Boolean)) {
      if (!prevIds.includes(attId)) {
        const targetAtt = profiles.find(p => p.id === attId);
        if (!targetAtt || !targetAtt.active || !isAttendantProfile(targetAtt)) {
          return toast('Tickets can only be assigned to active attendants.');
        }
      }
    }

    let { error } = await sb.from('tickets').update(
      coAssignColumnSupported
        ? { assigned_to: attendantId, co_assigned_to: coAttendantId }
        : { assigned_to: attendantId }
    ).eq('id', id);

    if (error && /co_assigned_to|column|schema cache/i.test(error.message || '')) {
      coAssignColumnSupported = false;
      const retry = await sb.from('tickets').update({ assigned_to: attendantId }).eq('id', id);
      error = retry.error;
    }
    if (error) throw error;

    saveLocalDualAssign(id, coAttendantId);

    const checkedKeys = new Set(
      [...document.querySelectorAll('#modalDualSplitBox .modal-dual-svc-chk:checked')]
        .map(chk => chk.dataset.lineKey)
    );

    const lines = ticket?.ticket_services || [];
    const localMap = {};
    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      const lineKey = line.id || line.service_id || String(idx);
      const lineOwner = (coAttendantId && checkedKeys.has(lineKey)) ? coAttendantId : attendantId;
      if (line.id) localMap[line.id] = lineOwner;
      if (line.service_id) localMap[line.service_id] = lineOwner;

      if (serviceAssignColumnSupported && line.id) {
        const { error: lineErr } = await sb
          .from('ticket_services')
          .update({ assigned_to: lineOwner })
          .eq('id', line.id);
        if (lineErr && /assigned_to|column|schema cache/i.test(lineErr.message || '')) {
          serviceAssignColumnSupported = false;
        } else if (lineErr) {
          throw lineErr;
        }
      }
    }
    saveLocalServiceAssignMap(id, coAttendantId ? localMap : null);

    const newIds = [attendantId, coAttendantId].filter(Boolean);

    if (ticket) {
      const subjectLabel = ticketSubjectLabel(ticket);
      const newNamesLabel = newIds.map(uid => getAttendantName(uid)).filter(Boolean).join(' & ');
      const adminIds = getRelevantStaffIds(['administrator']);
      if (adminIds.length) {
        await dispatchTicketNotification({
          recipientIds: adminIds,
          title: `Ticket Assignment Updated (${subjectLabel})`,
          body: `${profile.full_name} ${newNamesLabel ? `assigned ${newNamesLabel}` : 'unassigned attendant'} on ticket ${ticket.ticket_number} (${subjectLabel}).`,
          subject: `Ticket Assignment Updated: ${subjectLabel} (${ticket.ticket_number})`,
          ticketNumber: ticket.ticket_number,
          plateNumber: subjectLabel,
          ticketId: id,
          skipDbInsert: false
        });
      }
      const affectedUsers = [...new Set([...newIds, ...prevIds])].filter(uid => uid && uid !== user?.id);
      if (affectedUsers.length) {
        await dispatchTicketNotification({
          recipientIds: affectedUsers,
          title: `Ticket Assignment Updated (${subjectLabel})`,
          body: `${profile.full_name} ${newNamesLabel ? `assigned ${newNamesLabel}` : 'unassigned attendant'} on ticket ${ticket.ticket_number} (${subjectLabel}).`,
          subject: `Ticket Assignment Updated: ${subjectLabel} (${ticket.ticket_number})`,
          ticketNumber: ticket.ticket_number,
          plateNumber: subjectLabel,
          ticketId: id,
          skipDbInsert: true
        });
      }
    }

    await loadAll();
    openTicket(id);
    toast(newIds.length ? 'Attendant(s) & service allocations saved.' : 'Ticket marked unassigned.');
  } catch (e) {
    fail(e);
  }
}

async function changeStatus(id, status) {
  if (!hasPerm('action_ticket_status')) return toast('You do not have permission to update ticket status.');
  try {
    const ticket = tickets.find(x => x.id === id);
    if (!ticket) return;
    if (ticketStatus(ticket) === 'cancelled') return toast('Cancelled tickets cannot be updated.');

    const patch = { status };
    if (status === 'washing') patch.service_started_at = now();
    if (status === 'completed') patch.service_finished_at = now();
    if (status === 'closed') patch.exit_at = now();

    const { error } = await sb.from('tickets').update(patch).eq('id', id);
    if (error) throw error;

    const subjectLabel = ticketSubjectLabel(ticket);
    const targetRoles = status === 'completed'
      ? ['administrator', 'receptionist', 'cashier']
      : ['administrator', 'receptionist'];
    const roleRecipients = getRelevantStaffIds(targetRoles);

    if (roleRecipients.length) {
      await dispatchTicketNotification({
        recipientIds: roleRecipients,
        title: `Ticket ${status.toUpperCase()} (${subjectLabel})`,
        body: `${profile.full_name} updated ticket ${ticket.ticket_number} (${subjectLabel}) status to "${status}".`,
        subject: `Ticket ${status.toUpperCase()}: ${subjectLabel} (${ticket.ticket_number})`,
        ticketNumber: ticket.ticket_number,
        plateNumber: subjectLabel,
        ticketId: id,
        skipDbInsert: false
      });
    }
    const assignedRecipients = getTicketAttendantIds(ticket).filter(uid => uid !== user?.id);
    if (assignedRecipients.length) {
      await dispatchTicketNotification({
        recipientIds: assignedRecipients,
        title: `Ticket ${status.toUpperCase()} (${subjectLabel})`,
        body: `${profile.full_name} updated your assigned ticket ${ticket.ticket_number} (${subjectLabel}) status to "${status}".`,
        subject: `Ticket ${status.toUpperCase()}: ${subjectLabel} (${ticket.ticket_number})`,
        ticketNumber: ticket.ticket_number,
        plateNumber: subjectLabel,
        ticketId: id,
        skipDbInsert: true
      });
    }

    await loadAll();
    openTicket(id);
    toast('Ticket updated & relevant staff notified.');
  } catch (e) {
    fail(e);
  }
}

// ---------- PAYMENT MODAL ----------
function openPaymentModal(id) {
  if (!canPay()) return toast('Your role cannot record payments.');
  const t = tickets.find(x => x.id === id);
  if (!t) return;
  const paid = totalPaid(t);
  const bal = Math.max(0, Number(t.total_kes || 0) - paid);
  if (bal <= 0) return toast('Ticket is already fully paid.');

  let selectedMethod = 'mpesa';
  const methodLabels = { mpesa: 'M-Pesa', cash: 'Cash', card: 'Card' };
  const subjectLabel = ticketSubjectLabel(t);

  $('modal').className = 'modal';
  $('modal').innerHTML = `
    <div class="modalbox narrow">
      <div class="pagehead">
        <div>
          <h2>Record payment</h2>
          <div class="sub">${esc(t.ticket_number)} &middot; ${esc(subjectLabel)}</div>
        </div>
        <button type="button" class="light btn-sm" data-action="open-ticket" data-id="${esc(id)}">&#8592; Back</button>
      </div>
      <div class="ticket-summary-bar" style="margin-top:0">
        <span>Total: <b>${money(t.total_kes)}</b></span>
        <span>Paid: <b>${money(paid)}</b></span>
        <span>Balance: <b style="color:var(--brand-red)">${money(bal)}</b></span>
      </div>
      <form id="paymentModalForm">
        <div class="field">
          <label for="payAmount">Amount received (KSh) *</label>
          <div class="input-group">
            <input id="payAmount" type="number" min="1" max="${bal}" step="1" value="${bal}" required>
            <button type="button" class="light btn-sm" id="payFullBtn">Full</button>
            <button type="button" class="light btn-sm" id="payHalfBtn">50%</button>
          </div>
        </div>
        <div class="field">
          <label>Payment method *</label>
          <div class="method-grid" id="payMethodGrid">
            <button type="button" class="method-btn active" data-method="mpesa">M-Pesa</button>
            <button type="button" class="method-btn" data-method="cash">Cash</button>
            <button type="button" class="method-btn" data-method="card">Card</button>
          </div>
        </div>
        <div class="actions" style="justify-content:flex-end">
          <button type="button" class="light" data-action="open-ticket" data-id="${esc(id)}">Cancel</button>
          <button type="submit" class="green" id="submitPaymentBtn">Save payment</button>
        </div>
      </form>
    </div>
  `;

  $('payFullBtn').addEventListener('click', () => { $('payAmount').value = String(bal); });
  $('payHalfBtn').addEventListener('click', () => { $('payAmount').value = String(Math.max(1, Math.round(bal / 2))); });

  $('payMethodGrid').addEventListener('click', e => {
    const btn = e.target.closest('[data-method]');
    if (!btn) return;
    selectedMethod = btn.dataset.method;
    $('payMethodGrid').querySelectorAll('.method-btn').forEach(b => b.classList.toggle('active', b === btn));
  });

  $('paymentModalForm').addEventListener('submit', async e => {
    e.preventDefault();
    const amount = Math.round(Number($('payAmount').value));
    if (!Number.isFinite(amount) || amount <= 0 || amount > bal) {
      return toast(`Enter an amount between KSh 1 and ${money(bal)}.`);
    }
    const submitBtn = $('submitPaymentBtn');
    submitBtn.disabled = true;
    try {
      const { error } = await sb.from('payments').insert({
        ticket_id: id,
        amount_kes: amount,
        method: selectedMethod,
        received_by: user.id,
        status: 'recorded'
      });
      if (error) throw error;

      const recipients = getRelevantStaffIds(['administrator', 'receptionist'], getTicketAttendantIds(t));
      await dispatchTicketNotification({
        recipientIds: recipients,
        title: `Payment Recorded (${subjectLabel})`,
        body: `${profile.full_name} recorded ${money(amount)} (${methodLabels[selectedMethod]}) for ticket ${t.ticket_number} (${subjectLabel}).`,
        subject: `Payment Recorded: ${subjectLabel} (${t.ticket_number})`,
        ticketNumber: t.ticket_number,
        plateNumber: subjectLabel,
        ticketId: id,
        skipDbInsert: false
      });

      await loadAll();
      openTicket(id);
      toast('Payment recorded & staff notified.');
    } catch (err) {
      fail(err);
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

// ---------- EDIT TICKET MODAL ----------
function openEditTicketModal(id) {
  if (!hasPerm('action_ticket_edit')) return toast('You do not have permission to edit tickets.');
  const t = tickets.find(x => x.id === id);
  if (!t) return;
  if (['closed', 'cancelled'].includes(ticketStatus(t))) {
    return toast('Closed or cancelled tickets cannot be edited.');
  }

  const paid = totalPaid(t);
  const currentServiceIds = new Set((t.ticket_services || []).map(x => x.service_id).filter(Boolean));
  const legacyLines = (t.ticket_services || []).filter(x => !x.service_id || !services.some(s => s.id === x.service_id));

  $('modal').className = 'modal';
  $('modal').innerHTML = `
    <div class="modalbox">
      <div class="pagehead">
        <div>
          <h2>Edit ticket ${esc(t.ticket_number)}</h2>
          <div class="sub">Plate: ${esc(t.vehicles?.plate_number || '')} &middot; Paid so far: ${money(paid)}</div>
        </div>
        <button type="button" class="light btn-sm" data-action="open-ticket" data-id="${esc(id)}">&#8592; Back</button>
      </div>
      <form id="editTicketForm">
        <div class="two">
          <div class="field">
            <label for="editPlate">Vehicle number plate *</label>
            <input id="editPlate" required maxlength="18" value="${esc(t.vehicles?.plate_number || '')}" style="text-transform:uppercase">
          </div>
          <div class="field">
            <label for="editVehicleModel">Make / model &amp; colour</label>
            <input id="editVehicleModel" maxlength="100" value="${esc(t.vehicles?.make_model || '')}">
          </div>
          <div class="field">
            <label for="editCustomerName">Customer name</label>
            <input id="editCustomerName" maxlength="100" value="${esc(t.customers?.full_name || '')}">
          </div>
          <div class="field">
            <label for="editCustomerPhone">Phone</label>
            <input id="editCustomerPhone" maxlength="25" value="${esc(t.customers?.phone || '')}">
          </div>
        </div>

        <div class="field">
          <label>Services *</label>
          <div class="services" id="editServiceChoices">
            ${services.map(s => `
              <label class="service">
                <input type="checkbox" class="edit-svc" value="${esc(s.id)}" ${currentServiceIds.has(s.id) ? 'checked' : ''}>
                <span>${esc(s.name)}</span>
                <span>${money(s.price_kes)}</span>
              </label>
            `).join('')}
          </div>
          ${legacyLines.length ? `<div class="notice info">Archived services on this ticket (${legacyLines.map(l => esc(l.service_name_snapshot)).join(', ')}) will be preserved unless replaced.</div>` : ''}
        </div>

        <div class="two">
          <div class="field">
            <label for="editDiscount">Discount (KSh)</label>
            <input id="editDiscount" type="number" min="0" step="1" value="${Number(t.discount_kes || 0)}">
          </div>
          <div class="field">
            <label for="editNotes">Notes</label>
            <input id="editNotes" maxlength="300" value="${esc(t.notes || '')}">
          </div>
        </div>

        <div class="ticket-summary-bar">
          <span>Subtotal: <b id="editSubtotalPreview">${money(t.subtotal_kes)}</b></span>
          <span>Discount: <b id="editDiscountPreview">${money(t.discount_kes)}</b></span>
          <span>New Total: <b id="editTotalPreview" style="color:var(--brand-red)">${money(t.total_kes)}</b></span>
        </div>

        <div class="actions" style="justify-content:flex-end">
          <button type="button" class="light" data-action="open-ticket" data-id="${esc(id)}">Cancel</button>
          <button type="submit" class="btn" id="saveEditTicketBtn">Save changes</button>
        </div>
      </form>
    </div>
  `;

  function refreshEditSummary() {
    const chosen = [...document.querySelectorAll('#editServiceChoices .edit-svc:checked')]
      .map(x => services.find(s => s.id === x.value))
      .filter(Boolean);
    const sub = chosen.reduce((a, s) => a + Number(s.price_kes || 0), 0) +
      legacyLines.reduce((a, l) => a + lineTotal(l), 0);
    const disc = Math.max(0, Math.round(Number($('editDiscount').value) || 0));
    $('editSubtotalPreview').textContent = money(sub);
    $('editDiscountPreview').textContent = money(disc);
    $('editTotalPreview').textContent = money(Math.max(0, sub - disc));
  }

  $('editServiceChoices').addEventListener('change', refreshEditSummary);
  $('editDiscount').addEventListener('input', refreshEditSummary);
  refreshEditSummary();

  $('editTicketForm').addEventListener('submit', async e => {
    e.preventDefault();
    const saveBtn = $('saveEditTicketBtn');
    saveBtn.disabled = true;

    try {
      const chosen = [...document.querySelectorAll('#editServiceChoices .edit-svc:checked')]
        .map(x => services.find(s => s.id === x.value))
        .filter(Boolean);
      if (!chosen.length && !legacyLines.length) throw new Error('Select at least one service.');

      const subtotal = chosen.reduce((a, s) => a + Number(s.price_kes || 0), 0) +
        legacyLines.reduce((a, l) => a + lineTotal(l), 0);
      const discount = Math.max(0, Math.round(Number($('editDiscount').value) || 0));
      if (discount > subtotal) throw new Error('Discount cannot exceed subtotal.');

      const newTotal = subtotal - discount;
      if (newTotal < paid) {
        throw new Error(`New total (${money(newTotal)}) cannot be less than already recorded payments (${money(paid)}).`);
      }

      const newPlate = normalizePlate($('editPlate').value);
      if (!newPlate || newPlate.length < 3) throw new Error('Enter a valid number plate.');

      const newModel = $('editVehicleModel').value.trim();
      const newCustName = $('editCustomerName').value.trim();
      const newCustPhone = $('editCustomerPhone').value.trim();

      let customerId = t.customer_id;
      if (customerId) {
        const upCust = await sb.from('customers').update({
          full_name: newCustName || null,
          phone: newCustPhone || null
        }).eq('id', customerId);
        if (upCust.error) throw upCust.error;
      } else if (newCustName || newCustPhone) {
        customerId = await resolveOrCreateCustomer(newCustName, newCustPhone, null);
      }

      if (t.vehicle_id) {
        const upVeh = await sb.from('vehicles').update({
          plate_number: newPlate,
          make_model: newModel || null,
          customer_id: customerId || t.vehicles?.customer_id || null
        }).eq('id', t.vehicle_id);
        if (upVeh.error) throw upVeh.error;
      }

      const existingActiveLines = (t.ticket_services || []).filter(x => x.service_id && services.some(s => s.id === x.service_id));
      const chosenIds = new Set(chosen.map(s => s.id));
      const existingIds = new Set(existingActiveLines.map(x => x.service_id));

      const toDeleteIds = existingActiveLines.filter(x => !chosenIds.has(x.service_id)).map(x => x.id).filter(Boolean);
      const baseToInsert = chosen.filter(s => !existingIds.has(s.id)).map(s => ({
        ticket_id: id,
        service_id: s.id,
        service_name_snapshot: s.name,
        unit_price_kes: s.price_kes,
        quantity: 1
      }));
      const toInsertWithOwner = baseToInsert.map(row => ({
        ...row,
        assigned_to: t.assigned_to || null
      }));

      if (toDeleteIds.length) {
        const delRes = await sb.from('ticket_services').delete().in('id', toDeleteIds);
        if (delRes.error) throw delRes.error;
      }
      if (baseToInsert.length) {
        let insRes = await sb.from('ticket_services').insert(
          serviceAssignColumnSupported ? toInsertWithOwner : baseToInsert
        );
        if (insRes.error && /assigned_to|column|schema cache/i.test(insRes.error.message || '')) {
          serviceAssignColumnSupported = false;
          insRes = await sb.from('ticket_services').insert(baseToInsert);
        }
        if (insRes.error) throw insRes.error;
      }

      const upTicket = await sb.from('tickets').update({
        customer_id: customerId,
        subtotal_kes: subtotal,
        discount_kes: discount,
        total_kes: newTotal,
        notes: $('editNotes').value.trim() || null
      }).eq('id', id);
      if (upTicket.error) throw upTicket.error;

      const roleRecipients = getRelevantStaffIds(['administrator', 'cashier']);
      if (roleRecipients.length) {
        await dispatchTicketNotification({
          recipientIds: roleRecipients,
          title: `Ticket Edited (${newPlate})`,
          body: `${profile.full_name} updated ticket ${t.ticket_number} (${newPlate}). New total: ${money(newTotal)}.`,
          subject: `Ticket Updated: ${newPlate} (${t.ticket_number})`,
          ticketNumber: t.ticket_number,
          plateNumber: newPlate,
          ticketId: id,
          skipDbInsert: false
        });
      }
      const assignedRecipients = getTicketAttendantIds(t).filter(uid => uid !== user?.id);
      if (assignedRecipients.length) {
        await dispatchTicketNotification({
          recipientIds: assignedRecipients,
          title: `Ticket Updated (${newPlate})`,
          body: `${profile.full_name} updated details on your assigned ticket ${t.ticket_number} (${newPlate}).`,
          subject: `Ticket Updated: ${newPlate} (${t.ticket_number})`,
          ticketNumber: t.ticket_number,
          plateNumber: newPlate,
          ticketId: id,
          skipDbInsert: true
        });
      }

      await loadAll();
      openTicket(id);
      toast('Ticket updated.');
    } catch (err) {
      fail(err);
    } finally {
      if (saveBtn) saveBtn.disabled = false;
    }
  });
}

// ---------- CANCEL TICKET MODAL ----------
function openCancelTicketModal(id) {
  if (!hasPerm('action_ticket_cancel')) return toast('You do not have permission to cancel tickets.');
  const t = tickets.find(x => x.id === id);
  if (!t) return;
  if (['closed', 'cancelled'].includes(ticketStatus(t))) {
    return toast('This ticket cannot be cancelled.');
  }

  const paid = totalPaid(t);
  const subjectLabel = ticketSubjectLabel(t);

  if (paid > 0 && !canAdmin()) {
    $('modal').className = 'modal';
    $('modal').innerHTML = `
      <div class="modalbox narrow">
        <div class="pagehead">
          <div><h2>Administrator Required</h2></div>
          <button type="button" class="light btn-sm" data-action="open-ticket" data-id="${esc(id)}">&#8592; Back</button>
        </div>
        <div class="notice danger">Ticket <b>${esc(t.ticket_number)}</b> already has <b>${money(paid)}</b> in recorded payments. Only an Administrator can cancel a paid ticket.</div>
        <div class="actions" style="justify-content:flex-end">
          <button type="button" class="light" data-action="open-ticket" data-id="${esc(id)}">Close</button>
        </div>
      </div>
    `;
    return;
  }

  $('modal').className = 'modal';
  $('modal').innerHTML = `
    <div class="modalbox narrow">
      <div class="pagehead">
        <div>
          <h2>Cancel ticket</h2>
          <div class="sub">${esc(t.ticket_number)} &middot; ${esc(subjectLabel)}</div>
        </div>
        <button type="button" class="light btn-sm" data-action="open-ticket" data-id="${esc(id)}">&#8592; Back</button>
      </div>
      ${paid > 0 ? `<div class="notice danger">Warning: This ticket has <b>${money(paid)}</b> recorded. Cancelling will mark those payments as <b>voided</b> and exclude the ticket from revenue.</div>` : ''}
      <form id="cancelTicketForm">
        <div class="field">
          <label for="cancelReason">Cancellation reason *</label>
          <textarea id="cancelReason" rows="3" required maxlength="200" placeholder="e.g. Customer left before service / duplicate entry"></textarea>
        </div>
        <div class="actions" style="justify-content:flex-end">
          <button type="button" class="light" data-action="open-ticket" data-id="${esc(id)}">Keep ticket</button>
          <button type="submit" class="btn" id="confirmCancelTicketBtn">Cancel ticket</button>
        </div>
      </form>
    </div>
  `;

  $('cancelTicketForm').addEventListener('submit', async e => {
    e.preventDefault();
    const reason = $('cancelReason').value.trim();
    if (!reason) return toast('Enter a cancellation reason.');
    const btn = $('confirmCancelTicketBtn');
    btn.disabled = true;

    try {
      const stampNote = `[CANCELLED by ${profile.full_name}: ${reason}]`;
      const updatedNotes = t.notes ? `${t.notes}\n${stampNote}` : stampNote;

      const { error } = await sb.from('tickets').update({
        status: 'cancelled',
        exit_at: now(),
        notes: updatedNotes
      }).eq('id', id);

      if (error) {
        if (/check|constraint|tickets_status/i.test(error.message || '')) {
          throw new Error('Database constraint blocks "cancelled" status. Run supabase_upgrade.sql in Supabase SQL Editor first.');
        }
        throw error;
      }

      if (paid > 0) {
        const pErr = await sb.from('payments').update({ status: 'voided' }).eq('ticket_id', id).eq('status', 'recorded');
        if (pErr.error) {
          console.warn('Could not void payments via RLS:', pErr.error);
          toast('Ticket cancelled, but voiding payments failed (check RLS in supabase_upgrade.sql).');
        }
      }

      const roleRecipients = getRelevantStaffIds(['administrator', 'receptionist', 'cashier']);
      if (roleRecipients.length) {
        await dispatchTicketNotification({
          recipientIds: roleRecipients,
          title: `Ticket Cancelled (${subjectLabel})`,
          body: `${profile.full_name} cancelled ticket ${t.ticket_number} (${subjectLabel}). Reason: ${reason}`,
          subject: `Ticket Cancelled: ${subjectLabel} (${t.ticket_number})`,
          ticketNumber: t.ticket_number,
          plateNumber: subjectLabel,
          ticketId: id,
          skipDbInsert: false
        });
      }
      const assignedRecipients = getTicketAttendantIds(t).filter(uid => uid !== user?.id);
      if (assignedRecipients.length) {
        await dispatchTicketNotification({
          recipientIds: assignedRecipients,
          title: `Ticket Cancelled (${subjectLabel})`,
          body: `${profile.full_name} cancelled your assigned ticket ${t.ticket_number} (${subjectLabel}). Reason: ${reason}`,
          subject: `Ticket Cancelled: ${subjectLabel} (${t.ticket_number})`,
          ticketNumber: t.ticket_number,
          plateNumber: subjectLabel,
          ticketId: id,
          skipDbInsert: true
        });
      }

      await loadAll();
      openTicket(id);
      toast('Ticket cancelled.');
    } catch (err) {
      fail(err);
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}

// ---------- PRINT RECEIPT ----------
function printReceipt(id) {
  if (!hasPerm('action_receipt_print')) return toast('You do not have permission to print receipts.');
  const t = tickets.find(x => x.id === id);
  if (!t) return;
  const paid = totalPaid(t);
  const att = getTicketAttendantLabel(t) || 'Unassigned';
  const isCarpet = isCarpetTicket(t);

  $('printArea').className = '';
  $('printArea').innerHTML = `<div class="receipt">
    <div class="receipt-head">
      <img src="logo.png" alt="" onerror="this.style.display='none'">
      <h2>SHINE DISTRICT<br>AUTO CENTRE</h2>
      <div>${isCarpet ? 'CARPET CLEANING RECEIPT' : 'CAR WASH RECEIPT'}</div>
    </div>
    <hr>
    Ticket: ${esc(t.ticket_number)}<br>
    ${isCarpet ? `Order: ${esc(ticketSubjectLabel(t))}` : `Plate: ${esc(t.vehicles?.plate_number || '')}`}<br>
    Date: ${esc(fmt(t.entry_at))}<br>
    Customer: ${esc(t.customers?.full_name || 'Walk-in')}<br>
    Attendant(s): ${esc(att)}<br>
    Status: ${esc(ticketStatus(t).toUpperCase())}
    <hr>
    ${(t.ticket_services || []).map(x => {
    const qty = Number(x.quantity || 1);
    const qtyTxt = qty > 1 ? ` x${qty}` : '';
    return `<div>${esc(x.service_name_snapshot)}${esc(qtyTxt)} <span class="r" style="float:right">${money(lineTotal(x))}</span></div>`;
  }).join('')}
    <hr>
    Subtotal <span style="float:right">${money(t.subtotal_kes)}</span><br>
    Discount <span style="float:right">-${money(t.discount_kes)}</span>
    <h3>Total <span style="float:right">${money(t.total_kes)}</span></h3>
    Paid <span style="float:right">${money(paid)}</span><br>
    Balance <span style="float:right">${money(Math.max(0, Number(t.total_kes || 0) - paid))}</span>
    <hr>
    <div style="text-align:center">Thank you for choosing us!</div>
  </div>`;
  window.print();
}

// ---------- SERVICES ----------
function renderServices() {
  const canEditSvc = hasPerm('page_services');
  $('serviceList').innerHTML = services.length
    ? services.map(s => `
        <div class="svc-row">
          <div><b>${esc(s.name)}</b></div>
          <div class="svc-actions">
            <b>${money(s.price_kes)}</b>
            ${canEditSvc ? `<button type="button" class="light btn-sm" data-action="edit-service" data-id="${esc(s.id)}">Edit</button>` : ''}
          </div>
        </div>
      `).join('')
    : '<div class="empty">No active services configured.</div>';
  $('addServiceCard').classList.toggle('hidden', !canEditSvc);
}

function openEditService(id) {
  if (!hasPerm('page_services')) return toast('Services management access required.');
  const s = services.find(x => x.id === id);
  if (!s) return;

  $('modal').className = 'modal';
  $('modal').innerHTML = `<div class="modalbox narrow">
    <div class="pagehead">
      <div><h2>Edit service</h2><div class="sub">Update service name, pricing, or availability.</div></div>
      <button type="button" class="light btn-sm" data-action="close-modal">&#10005;</button>
    </div>
    <form id="editServiceForm">
      <div class="field">
        <label for="editSvcName">Service name *</label>
        <input id="editSvcName" value="${esc(s.name)}" maxlength="100" required>
      </div>
      <div class="field">
        <label for="editSvcPrice">Price (KSh) *</label>
        <input id="editSvcPrice" type="number" min="0" step="1" value="${Number(s.price_kes)}" required>
      </div>
      <div class="actions" style="justify-content:space-between">
        <div>
          <button class="btn" type="submit" id="saveServiceBtn">Save changes</button>
          <button class="light" type="button" data-action="close-modal">Cancel</button>
        </div>
        <button class="red" type="button" id="removeServiceBtn">Remove service</button>
      </div>
    </form>
  </div>`;

  $('removeServiceBtn').addEventListener('click', () => {
    showConfirmModal({
      title: 'Remove service',
      message: `Remove "${s.name}" from the active menu? Past tickets will keep their historical record.`,
      confirmLabel: 'Remove service',
      danger: true,
      onConfirm: async () => {
        try {
          const { error } = await sb.from('services').update({ active: false }).eq('id', id);
          if (error) throw error;
          closeModal();
          await loadAll();
          toast('Service removed from active list.');
        } catch (err) {
          fail(err);
        }
      }
    });
  });

  $('editServiceForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = $('saveServiceBtn');
    btn.disabled = true;
    try {
      const newName = $('editSvcName').value.trim();
      const newPrice = Math.round(Number($('editSvcPrice').value));
      if (!newName) throw new Error('Service name cannot be empty.');
      if (!Number.isFinite(newPrice) || newPrice < 0) throw new Error('Enter a valid price.');

      const { error } = await sb.from('services').update({ name: newName, price_kes: newPrice }).eq('id', id);
      if (error) throw error;

      closeModal();
      await loadAll();
      toast('Service updated.');
    } catch (err) {
      fail(err);
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}

$('serviceForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (!hasPerm('page_services')) return toast('Services management access required.');
  const btn = $('addServiceBtn');
  btn.disabled = true;
  try {
    const name = $('serviceName').value.trim();
    const price = Math.round(Number($('servicePrice').value));
    if (!name) throw new Error('Enter a service name.');
    if (!Number.isFinite(price) || price < 0) throw new Error('Enter a valid price.');

    const { error } = await sb.from('services').insert({ name, price_kes: price });
    if (error) throw error;
    $('serviceForm').reset();
    await loadAll();
    toast('Service added.');
  } catch (err) {
    fail(err);
  } finally {
    btn.disabled = false;
  }
});

// ---------- CUSTOMERS ----------
function buildCustomerDirectory() {
  const map = new Map();

  tickets.forEach(t => {
    const custId = t.customer_id;
    const plate = t.vehicles?.plate_number || (isCarpetTicket(t) ? 'CARPET' : '');
    const name = t.customers?.full_name || '';
    const phone = t.customers?.phone || '';
    const normPh = normalizePhone(phone);
    const key = custId ? `cust_${custId}` : (normPh ? `ph_${normPh}` : `plate_${plate || t.id}`);

    if (!map.has(key)) {
      map.set(key, {
        key,
        name: name || 'Walk-in Customer',
        phone: phone || '—',
        plates: new Set(),
        models: new Set(),
        tickets: [],
        totalSpent: 0,
        lastVisit: t.entry_at
      });
    }

    const entry = map.get(key);
    if (name && entry.name === 'Walk-in Customer') entry.name = name;
    if (phone && entry.phone === '—') entry.phone = phone;
    if (plate) entry.plates.add(plate);
    if (t.vehicles?.make_model) entry.models.add(t.vehicles.make_model);
    entry.tickets.push(t);
    if (ticketStatus(t) !== 'cancelled') {
      entry.totalSpent += Number(t.total_kes || 0);
    }
    if (new Date(t.entry_at) > new Date(entry.lastVisit)) entry.lastVisit = t.entry_at;
  });

  return [...map.values()].sort((a, b) => new Date(b.lastVisit) - new Date(a.lastVisit));
}

function renderCustomers() {
  const q = ($('customerSearch')?.value || '').trim().toLowerCase();
  customerDirectory = buildCustomerDirectory().filter(c => {
    const hay = [c.name, c.phone, [...c.plates].join(' '), [...c.models].join(' ')].join(' ').toLowerCase();
    return hay.includes(q);
  });

  $('customerList').innerHTML = customerDirectory.length
    ? `<table>
        <thead>
          <tr>
            <th>Customer</th>
            <th>Phone</th>
            <th>Vehicle(s) / Items</th>
            <th>Visits</th>
            <th>Total Billed</th>
            <th>Last Visit</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          ${customerDirectory.map((c, idx) => `
            <tr class="clickable" data-action="open-customer" data-idx="${idx}">
              <td><b>${esc(c.name)}</b></td>
              <td>${esc(c.phone)}</td>
              <td>${[...c.plates].map(p => `<span class="pill">${esc(p)}</span>`).join(' ') || '—'}</td>
              <td><b>${c.tickets.length}</b> ${c.tickets.length === 1 ? 'visit' : 'visits'}</td>
              <td>${money(c.totalSpent)}</td>
              <td>${esc(fmt(c.lastVisit))}</td>
              <td><button class="light btn-sm" type="button" data-action="open-customer" data-idx="${idx}">History</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table>`
    : '<div class="empty">No matching customers or vehicles found.</div>';
}

$('customerSearch')?.addEventListener('input', renderCustomers);

function openCustomerHistory(idx) {
  const c = customerDirectory[idx];
  if (!c) return;

  const platesStr = [...c.plates].join(', ') || 'No plate recorded';
  const modelsStr = [...c.models].join(', ');

  $('modal').className = 'modal';
  $('modal').innerHTML = `<div class="modalbox">
    <div class="pagehead">
      <div>
        <h2>${esc(c.name)}</h2>
        <div class="sub">Phone: ${esc(c.phone)} &middot; Vehicles/Items: ${esc(platesStr)}${modelsStr ? ` (${esc(modelsStr)})` : ''}</div>
      </div>
      <button type="button" class="light btn-sm" data-action="close-modal">&#10005;</button>
    </div>
    <div class="grid-3" style="margin-bottom:16px">
      <div class="card"><div class="statlabel">Total Visits</div><div class="stat" style="font-size:20px">${c.tickets.length}</div></div>
      <div class="card"><div class="statlabel">Total Billed</div><div class="stat" style="font-size:20px">${money(c.totalSpent)}</div></div>
      <div class="card"><div class="statlabel">Last Visit</div><div class="stat" style="font-size:15px;margin-top:10px">${esc(fmt(c.lastVisit))}</div></div>
    </div>
    <h3>Visit &amp; Service History</h3>
    <div class="tablewrap">
      ${ticketTable(c.tickets, true)}
    </div>
    <div class="actions"><button type="button" class="light" data-action="close-modal">Close</button></div>
  </div>`;
}

// ---------- REPORTS (DATE RANGE + PAYMENT BREAKDOWN + CSV/PDF) ----------
function getFilteredReportData() {
  const filtered = filterTicketList(tickets, {
    assignFilter: $('repAssignFilter')?.value || 'all',
    attendantFilter: $('repAttendantFilter')?.value || 'all',
    statusFilter: $('repStatusFilter')?.value || 'all',
    fromDate: $('repFromDate')?.value || '',
    toDate: $('repToDate')?.value || '',
    search: $('repSearch')?.value || ''
  });

  const nonCancelled = filtered.filter(t => ticketStatus(t) !== 'cancelled');
  const nonCancelledIds = new Set(nonCancelled.map(t => t.id));
  const filteredPayments = payments.filter(p => p.status === 'recorded' && nonCancelledIds.has(p.ticket_id));

  const byMethod = {
    mpesa: { total: 0, count: 0 },
    cash: { total: 0, count: 0 },
    card: { total: 0, count: 0 }
  };

  filteredPayments.forEach(p => {
    const m = (p.method || '').toLowerCase();
    const amt = Number(p.amount_kes || 0);
    if (byMethod[m]) {
      byMethod[m].total += amt;
      byMethod[m].count += 1;
    }
  });

  const rev = filteredPayments.reduce((a, p) => a + Number(p.amount_kes || 0), 0);

  let outstandingBalance = 0;
  let unpaidCount = 0;
  nonCancelled.forEach(t => {
    const bal = Math.max(0, Number(t.total_kes || 0) - totalPaid(t));
    if (bal > 0) {
      outstandingBalance += bal;
      unpaidCount += 1;
    }
  });

  return {
    filtered,
    rev,
    assigned: filtered.filter(t => isTicketAssigned(t)).length,
    unassigned: filtered.filter(t => !isTicketAssigned(t)).length,
    cancelledCount: filtered.length - nonCancelled.length,
    byMethod,
    outstandingBalance,
    unpaidCount
  };
}

function renderReports() {
  if (!hasPerm('page_reports')) return;
  const data = getFilteredReportData();

  $('allRevenue').textContent = money(data.rev);
  $('allTickets').textContent = String(data.filtered.length);
  $('assignedCount').textContent = String(data.assigned);
  $('unassignedCount').textContent = String(data.unassigned);

  $('repMpesaTotal').textContent = money(data.byMethod.mpesa.total);
  $('repMpesaCount').textContent = `${data.byMethod.mpesa.count} payment${data.byMethod.mpesa.count === 1 ? '' : 's'}`;
  $('repCashTotal').textContent = money(data.byMethod.cash.total);
  $('repCashCount').textContent = `${data.byMethod.cash.count} payment${data.byMethod.cash.count === 1 ? '' : 's'}`;
  $('repCardTotal').textContent = money(data.byMethod.card.total);
  $('repCardCount').textContent = `${data.byMethod.card.count} payment${data.byMethod.card.count === 1 ? '' : 's'}`;
  $('repBalanceTotal').textContent = money(data.outstandingBalance);
  $('repUnpaidCount').textContent = `${data.unpaidCount} ticket${data.unpaidCount === 1 ? '' : 's'} with balance`;
  $('repCancelledCount').textContent = String(data.cancelledCount);

  const trunc = $('reportTruncationNotice');
  if (tickets.length >= TICKET_LOAD_LIMIT || payments.length >= PAYMENT_LOAD_LIMIT) {
    trunc.textContent = `Showing up to the most recent ${TICKET_LOAD_LIMIT} tickets and ${PAYMENT_LOAD_LIMIT} payments.`;
    trunc.classList.remove('hidden');
  } else {
    trunc.classList.add('hidden');
  }

  $('reportTable').innerHTML = ticketTable(data.filtered, true);
}

['repAssignFilter', 'repAttendantFilter', 'repStatusFilter'].forEach(id => {
  $(id)?.addEventListener('change', renderReports);
});
['repFromDate', 'repToDate'].forEach(id => {
  $(id)?.addEventListener('change', () => {
    document.querySelectorAll('[data-preset-group="report"]').forEach(b => b.classList.remove('active'));
    renderReports();
  });
});
$('repSearch')?.addEventListener('input', renderReports);

document.querySelectorAll('[data-preset-group]').forEach(btn => {
  btn.addEventListener('click', () => applyPreset(btn.dataset.presetGroup, btn.dataset.preset));
});

function downloadCsv(filename, headers, rows) {
  const content = [headers.map(csvCell).join(','), ...rows.map(r => r.map(csvCell).join(','))].join('\r\n');
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function exportReportCSV() {
  if (!hasPerm('page_reports')) return toast('Reports access required.');
  const { filtered } = getFilteredReportData();
  if (!filtered.length) return toast('No records to export.');

  const headers = [
    'Ticket Number',
    'Category',
    'Plate / Item',
    'Customer Name',
    'Phone',
    'Assigned Attendant(s)',
    'Services',
    'Entry Time',
    'Status',
    'Subtotal (KSh)',
    'Discount (KSh)',
    'Total (KSh)',
    'Paid (KSh)',
    'Payment Methods',
    'Balance (KSh)'
  ];

  const rows = filtered.map(t => {
    const pmts = ticketPayments(t.id);
    const paid = pmts.reduce((a, p) => a + Number(p.amount_kes || 0), 0);
    const methods = [...new Set(pmts.map(p => (p.method || '').toUpperCase()))].join(' + ') || '—';
    const bal = ticketStatus(t) === 'cancelled' ? 0 : Math.max(0, Number(t.total_kes || 0) - paid);
    return [
      t.ticket_number,
      isCarpetTicket(t) ? 'Carpet Cleaning' : 'Vehicle Wash',
      ticketSubjectLabel(t),
      t.customers?.full_name || 'Walk-in',
      t.customers?.phone || '',
      getTicketAttendantLabel(t) || 'Unassigned',
      serviceNames(t),
      fmtActivityDate(t.entry_at),
      ticketStatus(t),
      t.subtotal_kes || 0,
      t.discount_kes || 0,
      t.total_kes || 0,
      paid,
      methods,
      bal
    ];
  });

  downloadCsv(`shine-district-report-${today()}.csv`, headers, rows);
  toast('CSV report downloaded.');
}

function buildReportFilterFilename() {
  const parts = ['ShineDistrict'];

  const activePreset = document.querySelector('[data-preset-group="report"].active');
  const fromVal = $('repFromDate')?.value || '';
  const toVal = $('repToDate')?.value || '';
  const assignVal = $('repAssignFilter')?.value || 'all';
  const attSel = $('repAttendantFilter');
  const attVal = attSel?.value || 'all';
  const attName = attVal !== 'all' ? (attSel.options[attSel.selectedIndex]?.text || '') : '';
  const statusVal = $('repStatusFilter')?.value || 'all';
  const searchVal = $('repSearch')?.value?.trim() || '';

  if (activePreset && activePreset.dataset.preset !== 'all') {
    parts.push(activePreset.textContent.trim());
  } else if (fromVal && toVal) {
    parts.push(fromVal === toVal ? fromVal : `${fromVal}_to_${toVal}`);
  } else if (fromVal) {
    parts.push(`From_${fromVal}`);
  } else if (toVal) {
    parts.push(`To_${toVal}`);
  } else {
    parts.push('All_Dates');
  }

  if (assignVal !== 'all') parts.push(assignVal);
  if (attName) parts.push(attName);
  if (statusVal !== 'all') parts.push(statusVal);
  if (searchVal) parts.push(searchVal);

  const clean = parts
    .join('_')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');

  return `${clean || 'ShineDistrict_Report'}.pdf`;
}

function getReportFilterSummaryLabel() {
  const items = [];
  const activePreset = document.querySelector('[data-preset-group="report"].active');
  const fromVal = $('repFromDate')?.value || '';
  const toVal = $('repToDate')?.value || '';
  const assignVal = $('repAssignFilter')?.value || 'all';
  const attSel = $('repAttendantFilter');
  const attVal = attSel?.value || 'all';
  const statusVal = $('repStatusFilter')?.value || 'all';
  const searchVal = $('repSearch')?.value?.trim() || '';

  if (fromVal || toVal) {
    items.push(`Period: ${fromVal || 'Start'} to ${toVal || 'Latest'}`);
  } else if (activePreset) {
    items.push(`Period: ${activePreset.textContent.trim()}`);
  }
  if (assignVal !== 'all') items.push(`Assignment: ${assignVal}`);
  if (attVal !== 'all') items.push(`Attendant: ${attSel.options[attSel.selectedIndex]?.text || ''}`);
  if (statusVal !== 'all') items.push(`Status: ${statusVal}`);
  if (searchVal) items.push(`Search: "${searchVal}"`);

  return items.length ? items.join('  •  ') : 'All Records (No Active Filters)';
}

async function resolvePdfLogoDataUrl() {
  const existingImg = document.querySelector('.top-brand img, .side-logo img, .login-banner img');
  const src = existingImg?.getAttribute('src') || 'logo.png';
  try {
    const img = await loadImageElement(src);
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 128;
    canvas.height = img.naturalHeight || 128;
    canvas.getContext('2d').drawImage(img, 0, 0);
    return canvas.toDataURL('image/png');
  } catch {
    return '';
  }
}

async function exportReportPDF() {
  if (!hasPerm('page_reports')) return toast('Reports access required.');
  const data = getFilteredReportData();
  if (!data.filtered.length) return toast('No records to export.');

  const filename = buildReportFilterFilename();
  const filterSummary = getReportFilterSummaryLabel();
  const logoDataUrl = await resolvePdfLogoDataUrl();

  const reportHtml = `<div class="pdf-report" id="pdfRenderRoot">
    <div class="pdf-report-banner">
      <div class="pdf-brand-left">
        ${logoDataUrl ? `<img src="${logoDataUrl}" alt="Shine District Auto Centre">` : ''}
        <div>
          <h2>Shine District Auto Centre</h2>
          <p>SmartWash Cloud &bull; Ticket &amp; Sales Summary Report</p>
        </div>
      </div>
      <div class="pdf-meta-right">
        <div><b>Generated:</b> ${esc(fmtActivityDate(now()))}</div>
        <div><b>Prepared by:</b> ${esc(profile?.full_name || 'Administrator')}</div>
        <div><b>Total Records:</b> ${data.filtered.length}</div>
      </div>
    </div>

    <div class="pdf-filter-strip">
      <span><b>Applied Filter:</b> ${esc(filterSummary)}</span>
    </div>

    <div class="pdf-kpi-grid">
      <div class="pdf-kpi-card" style="border-color:#a7e3c5;background:#f0fdf4;">
        <small style="color:#166534;">Collected Revenue</small>
        <b style="color:#166534;">${money(data.rev)}</b>
      </div>
      <div class="pdf-kpi-card">
        <small>Total Tickets</small>
        <b>${data.filtered.length} (${data.assigned} Assigned &middot; ${data.unassigned} Unassigned)</b>
      </div>
      <div class="pdf-kpi-card" style="border-color:${data.outstandingBalance > 0 ? '#fecaca' : '#e2e8f0'};">
        <small>Outstanding Balance</small>
        <b style="color:${data.outstandingBalance > 0 ? '#b91c1c' : '#0f172a'};">${money(data.outstandingBalance)}</b>
      </div>
      <div class="pdf-kpi-card">
        <small>Cancelled Tickets</small>
        <b>${data.cancelledCount}</b>
      </div>
    </div>

    <div class="pdf-modes-grid">
      <div class="pdf-mode-card mpesa">
        <div>
          <div class="pdf-mode-label">M-Pesa Collected</div>
          <div class="pdf-mode-sub">${data.byMethod.mpesa.count} payment${data.byMethod.mpesa.count === 1 ? '' : 's'}</div>
        </div>
        <div class="pdf-mode-val">${money(data.byMethod.mpesa.total)}</div>
      </div>
      <div class="pdf-mode-card cash">
        <div>
          <div class="pdf-mode-label">Cash Collected</div>
          <div class="pdf-mode-sub">${data.byMethod.cash.count} payment${data.byMethod.cash.count === 1 ? '' : 's'}</div>
        </div>
        <div class="pdf-mode-val">${money(data.byMethod.cash.total)}</div>
      </div>
      <div class="pdf-mode-card card">
        <div>
          <div class="pdf-mode-label">Card Collected</div>
          <div class="pdf-mode-sub">${data.byMethod.card.count} payment${data.byMethod.card.count === 1 ? '' : 's'}</div>
        </div>
        <div class="pdf-mode-val">${money(data.byMethod.card.total)}</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th style="width:28px;">#</th>
          <th>Ticket</th>
          <th>Plate / Item</th>
          <th>Customer</th>
          <th>Attendant(s)</th>
          <th>Services</th>
          <th>Entry</th>
          <th>Status</th>
          <th style="text-align:right;">Total</th>
          <th style="text-align:right;">Paid</th>
        </tr>
      </thead>
      <tbody>
        ${data.filtered.map((t, idx) => {
    const st = ticketStatus(t);
    return `<tr>
            <td>${idx + 1}</td>
            <td><b>${esc(t.ticket_number)}</b></td>
            <td><b>${esc(ticketSubjectLabel(t))}</b></td>
            <td>${esc(t.customers?.full_name || 'Walk-in')}</td>
            <td>${esc(getTicketAttendantLabel(t) || 'Unassigned')}</td>
            <td>${esc(serviceNames(t) || '—')}</td>
            <td>${esc(fmtActivityDate(t.entry_at))}</td>
            <td><span class="pdf-status-badge ${esc(st)}">${esc(st)}</span></td>
            <td style="text-align:right;">${money(t.total_kes)}</td>
            <td style="text-align:right;font-weight:700;">${money(totalPaid(t))}</td>
          </tr>`;
  }).join('')}
      </tbody>
    </table>

    <div class="pdf-footer-note">
      <span>Shine District Auto Centre &bull; SmartWash Cloud</span>
      <span>${esc(filename)}</span>
    </div>
  </div>`;

  // Fallback to browser Save-as-PDF if html2pdf library is unavailable
  if (typeof window.html2pdf !== 'function') {
    const prevTitle = document.title;
    document.title = filename.replace(/\.pdf$/i, '');
    $('printArea').className = '';
    $('printArea').innerHTML = reportHtml;
    window.print();
    setTimeout(() => { document.title = prevTitle; }, 1000);
    return;
  }

  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-9999px';
  container.style.top = '0';
  container.style.width = '1040px';
  container.style.background = '#ffffff';
  container.innerHTML = reportHtml;
  document.body.appendChild(container);

  const element = container.querySelector('#pdfRenderRoot');
  const exportBtn = $('exportPdfBtn');
  if (exportBtn) exportBtn.disabled = true;
  toast(`Saving ${filename}...`);

  try {
    const worker = window.html2pdf()
      .set({
        margin: [8, 8, 8, 8],
        filename,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, logging: false },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' },
        pagebreak: { mode: ['css', 'legacy'] }
      })
      .from(element)
      .toPdf();

    const pdf = await worker.get('pdf');
    const totalPages = pdf.internal.getNumberOfPages();

    // Remove trailing blank page when single-page content fits within A4 landscape height
    if (totalPages > 1) {
      const pageHeightMm = pdf.internal.pageSize.getHeight();
      const contentWidthMm = pdf.internal.pageSize.getWidth() - 16;
      const renderedHeightMm = (element.offsetHeight * contentWidthMm) / 1040;
      if (renderedHeightMm <= pageHeightMm - 14) {
        pdf.deletePage(totalPages);
      }
    }

    pdf.save(filename);
    toast(`Saved ${filename}`);
  } catch (err) {
    fail(err);
  } finally {
    container.remove();
    if (exportBtn) exportBtn.disabled = false;
  }
}

$('exportCsvBtn')?.addEventListener('click', exportReportCSV);
$('exportPdfBtn')?.addEventListener('click', exportReportPDF);

// ---------- SHIFTS & COMMISSIONS ----------
function loadShiftStore() {
  try {
    const raw = localStorage.getItem(SHIFT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : { active: {}, history: [] };
  } catch {
    return { active: {}, history: [] };
  }
}

function saveShiftStore(store) {
  localStorage.setItem(SHIFT_STORAGE_KEY, JSON.stringify(store));
}

function loadCommissionConfig() {
  try {
    const raw = localStorage.getItem(COMM_CFG_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      basis: parsed.basis === 'billed' ? 'billed' : 'paid',
      defaultRate: Number.isFinite(Number(parsed.defaultRate)) ? Number(parsed.defaultRate) : 10,
      overrides: parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {}
    };
  } catch {
    return { basis: 'paid', defaultRate: 10, overrides: {} };
  }
}

function saveCommissionConfig(cfg) {
  localStorage.setItem(COMM_CFG_STORAGE_KEY, JSON.stringify(cfg));
}

function getStaffCommissionRate(staffId, cfg) {
  const ov = cfg.overrides?.[staffId];
  if (ov !== undefined && ov !== null && ov !== '' && Number.isFinite(Number(ov))) {
    return Number(ov);
  }
  return cfg.defaultRate;
}

function getActiveShift() {
  if (!user) return null;
  const store = loadShiftStore();
  return store.active?.[user.id] || null;
}

function computeShiftWindowMetrics(staffId, startedAtIso, endedAtIso = now()) {
  const startMs = new Date(startedAtIso).getTime();
  const endMs = new Date(endedAtIso).getTime();

  const shiftTickets = tickets.filter(t => {
    if (ticketStatus(t) === 'cancelled') return false;
    const ms = new Date(t.entry_at).getTime();
    return ms >= startMs && ms <= endMs && (isTicketAssignedTo(t, staffId) || t.created_by === staffId);
  });

  const shiftPayments = payments.filter(p => {
    if (p.status !== 'recorded') return false;
    const ms = new Date(p.paid_at).getTime();
    return ms >= startMs && ms <= endMs && p.received_by === staffId;
  });

  const collected = shiftPayments.reduce((a, p) => a + Number(p.amount_kes || 0), 0);
  const byMethod = { mpesa: 0, cash: 0, card: 0 };
  shiftPayments.forEach(p => {
    const m = (p.method || '').toLowerCase();
    if (byMethod[m] !== undefined) byMethod[m] += Number(p.amount_kes || 0);
  });

  return {
    ticketCount: shiftTickets.length,
    assignedCount: shiftTickets.filter(t => isTicketAssignedTo(t, staffId)).length,
    collected,
    byMethod
  };
}

function updateTopShiftIndicator() {
  const btn = $('topShiftBtn');
  const lbl = $('topShiftLabel');
  if (!btn || !lbl) return;

  const canClockIn = !canAdmin() && hasPerm('action_shift_clock');
  btn.classList.toggle('hidden', !canClockIn);
  if (!canClockIn) return;

  const active = getActiveShift();
  if (active) {
    const elapsed = Date.now() - new Date(active.started_at).getTime();
    btn.classList.add('on-shift');
    lbl.textContent = `On shift (${fmtDuration(elapsed)})`;
  } else {
    btn.classList.remove('on-shift');
    lbl.textContent = 'Off shift';
  }
}

function startShiftTimer() {
  if (shiftTimerInterval) clearInterval(shiftTimerInterval);
  updateTopShiftIndicator();
  shiftTimerInterval = setInterval(() => {
    updateTopShiftIndicator();
    if (currentPage === 'shifts') renderMyShiftPanel();
  }, 30000);
}

function renderMyShiftPanel() {
  if (!user || !profile) return;
  const canClockIn = !canAdmin() && hasPerm('action_shift_clock');
  if ($('myShiftCard')) $('myShiftCard').classList.toggle('hidden', !canClockIn);
  updateTopShiftIndicator();

  if (!canClockIn) {
    if ($('myShiftActions')) $('myShiftActions').innerHTML = '';
    if ($('myShiftLiveMetrics')) $('myShiftLiveMetrics').innerHTML = '';
    return;
  }

  const active = getActiveShift();
  if (active) {
    const elapsed = Date.now() - new Date(active.started_at).getTime();
    const metrics = computeShiftWindowMetrics(user.id, active.started_at);
    $('myShiftSub').textContent = `Clocked in at ${fmt(active.started_at)} (${fmtDuration(elapsed)})${active.station ? ` · ${active.station}` : ''}`;
    $('myShiftActions').innerHTML = `<button type="button" class="btn" id="clockOutBtn">Clock out &amp; handover</button>`;
    $('myShiftLiveMetrics').innerHTML = `
      <div class="grid">
        <div class="card"><div class="statlabel">Shift Duration</div><div class="stat">${esc(fmtDuration(elapsed))}</div></div>
        <div class="card"><div class="statlabel">Tickets Handled</div><div class="stat">${metrics.ticketCount}</div></div>
        <div class="card"><div class="statlabel">Payments Received</div><div class="stat">${money(metrics.collected)}</div></div>
        <div class="card"><div class="statlabel">M-Pesa / Cash / Card</div><div class="stat" style="font-size:14px;margin-top:10px">${money(metrics.byMethod.mpesa)} / ${money(metrics.byMethod.cash)} / ${money(metrics.byMethod.card)}</div></div>
      </div>
    `;
    $('clockOutBtn').addEventListener('click', openClockOutModal);
  } else {
    $('myShiftSub').textContent = 'You are currently off shift. Clock in to start tracking shift duration and handover totals.';
    $('myShiftActions').innerHTML = `<button type="button" class="green" id="clockInBtn">Clock in</button>`;
    $('myShiftLiveMetrics').innerHTML = '';
    $('clockInBtn').addEventListener('click', openClockInModal);
  }
}

function openClockInModal() {
  if (canAdmin() || !hasPerm('action_shift_clock')) {
    return toast('Shift clock-in is only enabled for non-administrator staff.');
  }
  $('modal').className = 'modal';
  $('modal').innerHTML = `
    <div class="modalbox narrow">
      <div class="pagehead">
        <div><h2>Clock in to shift</h2><div class="sub">${esc(profile.full_name)} &middot; ${esc(profile.role)}</div></div>
        <button type="button" class="light btn-sm" data-action="close-modal">&#10005;</button>
      </div>
      <form id="clockInForm">
        <div class="field">
          <label for="shiftStation">Bay / Station (Optional)</label>
          <input id="shiftStation" maxlength="60" placeholder="e.g. Bay 1, Front Desk, Cashier">
        </div>
        <div class="actions" style="justify-content:flex-end">
          <button type="button" class="light" data-action="close-modal">Cancel</button>
          <button type="submit" class="green">Start shift</button>
        </div>
      </form>
    </div>
  `;
  $('clockInForm').addEventListener('submit', e => {
    e.preventDefault();
    const store = loadShiftStore();
    store.active[user.id] = {
      id: 'SH-' + Date.now(),
      staff_id: user.id,
      staff_name: profile.full_name,
      role: profile.role,
      station: $('shiftStation').value.trim(),
      started_at: now()
    };
    saveShiftStore(store);
    closeModal();
    renderShiftsAndCommissions();
    toast('Shift started.');
  });
}

function openClockOutModal() {
  const active = getActiveShift();
  if (!active) return;
  const endTime = now();
  const elapsed = new Date(endTime).getTime() - new Date(active.started_at).getTime();
  const metrics = computeShiftWindowMetrics(user.id, active.started_at, endTime);

  $('modal').className = 'modal';
  $('modal').innerHTML = `
    <div class="modalbox narrow">
      <div class="pagehead">
        <div><h2>Clock out &amp; shift handover</h2><div class="sub">Started ${esc(fmt(active.started_at))} (${esc(fmtDuration(elapsed))})</div></div>
        <button type="button" class="light btn-sm" data-action="close-modal">&#10005;</button>
      </div>
      <div class="ticket-summary-bar" style="margin-top:0">
        <span>Tickets: <b>${metrics.ticketCount}</b></span>
        <span>Collected: <b>${money(metrics.collected)}</b></span>
        <span>Cash: <b>${money(metrics.byMethod.cash)}</b></span>
      </div>
      <form id="clockOutForm">
        <div class="field">
          <label for="shiftHandoverNote">Handover note (Optional)</label>
          <textarea id="shiftHandoverNote" rows="3" maxlength="240" placeholder="e.g. Cash reconciled, Bay 2 hose checked"></textarea>
        </div>
        <div class="actions" style="justify-content:flex-end">
          <button type="button" class="light" data-action="close-modal">Stay on shift</button>
          <button type="submit" class="btn">Clock out</button>
        </div>
      </form>
    </div>
  `;

  $('clockOutForm').addEventListener('submit', e => {
    e.preventDefault();
    const store = loadShiftStore();
    const closedShift = {
      ...active,
      ended_at: endTime,
      duration_ms: elapsed,
      tickets_handled: metrics.ticketCount,
      collected_kes: metrics.collected,
      mpesa_kes: metrics.byMethod.mpesa,
      cash_kes: metrics.byMethod.cash,
      card_kes: metrics.byMethod.card,
      note: $('shiftHandoverNote').value.trim()
    };
    delete store.active[user.id];
    store.history.unshift(closedShift);
    store.history = store.history.slice(0, 200);
    saveShiftStore(store);
    closeModal();
    renderShiftsAndCommissions();
    toast('Shift closed and logged.');
  });
}

function getTicketShareForStaff(t, staffId) {
  const attIds = getTicketAttendantIds(t);
  if (!attIds.includes(staffId)) return 0;
  if (attIds.length === 1) return 1;

  const lines = t.ticket_services || [];
  const totalGross = lines.reduce((a, l) => a + lineTotal(l), 0);
  if (!lines.length || totalGross <= 0) return 1 / attIds.length;

  const mineGross = lines
    .filter(l => getServiceLineAttendantId(t, l) === staffId)
    .reduce((a, l) => a + lineTotal(l), 0);

  return mineGross / totalGross;
}

function getCommissionRows() {
  const cfg = loadCommissionConfig();
  const fromDate = $('shiftFromDate')?.value || '';
  const toDate = $('shiftToDate')?.value || '';
  const seeAll = hasPerm('action_commission_all');
  const staffFilter = seeAll ? ($('shiftAttendantFilter')?.value || 'all') : user.id;

  const targetProfiles = profiles.filter(p => {
    if (!seeAll && p.id !== user?.id) return false;
    if (staffFilter !== 'all' && p.id !== staffFilter) return false;
    return true;
  });

  const periodTickets = filterTicketList(tickets, {
    assignFilter: 'assigned',
    attendantFilter: staffFilter,
    statusFilter: 'all',
    fromDate,
    toDate,
    search: ''
  });

  return targetProfiles.map(p => {
    const mine = periodTickets.filter(t => isTicketAssignedTo(t, p.id));
    const activeMine = mine.filter(t => ticketStatus(t) !== 'cancelled');
    const completedMine = activeMine.filter(t => ['completed', 'closed'].includes(ticketStatus(t)));
    const cancelledCount = mine.length - activeMine.length;

    const billedTotal = Math.round(completedMine.reduce((a, t) => a + Number(t.total_kes || 0) * getTicketShareForStaff(t, p.id), 0));
    const collectedTotal = Math.round(activeMine.reduce((a, t) => a + Math.min(Number(t.total_kes || 0), totalPaid(t)) * getTicketShareForStaff(t, p.id), 0));

    const durations = completedMine
      .filter(t => t.service_started_at && t.service_finished_at)
      .map(t => new Date(t.service_finished_at).getTime() - new Date(t.service_started_at).getTime())
      .filter(ms => ms >= 0);
    const avgDurationMs = durations.length
      ? durations.reduce((a, b) => a + b, 0) / durations.length
      : null;

    const rate = getStaffCommissionRate(p.id, cfg);
    const baseAmount = cfg.basis === 'billed' ? billedTotal : collectedTotal;
    const commissionKes = Math.round((baseAmount * rate) / 100);

    return {
      staff: p,
      assignedCount: activeMine.length,
      completedCount: completedMine.length,
      cancelledCount,
      avgDurationMs,
      billedTotal,
      collectedTotal,
      rate,
      commissionKes
    };
  }).filter(r => r.assignedCount > 0 || r.cancelledCount > 0 || r.staff.active || r.staff.id === user?.id);
}

function renderShiftsAndCommissions() {
  if (!user) return;
  renderMyShiftPanel();

  const cfg = loadCommissionConfig();
  $('commissionRuleBadge').textContent = `${cfg.defaultRate}% default of ${cfg.basis === 'billed' ? 'Completed Ticket Total' : 'Collected Payments'}`;

  const rows = getCommissionRows();
  const totals = rows.reduce((acc, r) => {
    acc.completed += r.completedCount;
    acc.billed += r.billedTotal;
    acc.collected += r.collectedTotal;
    acc.commission += r.commissionKes;
    return acc;
  }, { completed: 0, billed: 0, collected: 0, commission: 0 });

  $('commTicketsCount').textContent = String(totals.completed);
  $('commBilledTotal').textContent = money(totals.billed);
  $('commPaidTotal').textContent = money(totals.collected);
  $('commEarnedTotal').textContent = money(totals.commission);

  $('commissionTable').innerHTML = rows.length
    ? `<table>
        <thead>
          <tr>
            <th>Staff</th>
            <th>Role</th>
            <th>Assigned</th>
            <th>Completed</th>
            <th>Avg Wash Time</th>
            <th>Billed Share</th>
            <th>Collected Share</th>
            <th>Rate</th>
            <th>Commission</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(r => `
            <tr>
              <td><b>${esc(r.staff.full_name)}</b></td>
              <td>${esc(r.staff.role)}</td>
              <td>${r.assignedCount}</td>
              <td>${r.completedCount}</td>
              <td>${r.avgDurationMs !== null ? esc(fmtDuration(r.avgDurationMs)) : '—'}</td>
              <td>${money(r.billedTotal)}</td>
              <td>${money(r.collectedTotal)}</td>
              <td><b>${r.rate}%</b></td>
              <td><b style="color:var(--green)">${money(r.commissionKes)}</b></td>
            </tr>
          `).join('')}
        </tbody>
      </table>`
    : '<div class="empty">No assigned ticket data in this date range.</div>';

  const store = loadShiftStore();
  const seeAll = hasPerm('action_commission_all');
  const history = (store.history || []).filter(h => seeAll || h.staff_id === user.id);
  $('shiftHistoryTable').innerHTML = history.length
    ? `<table>
        <thead>
          <tr>
            <th>Staff</th>
            <th>Station</th>
            <th>Clock In</th>
            <th>Clock Out</th>
            <th>Duration</th>
            <th>Tickets</th>
            <th>Collected</th>
            <th>Handover Note</th>
          </tr>
        </thead>
        <tbody>
          ${history.slice(0, 50).map(h => `
            <tr>
              <td><b>${esc(h.staff_name)}</b></td>
              <td>${esc(h.station || '—')}</td>
              <td>${esc(fmt(h.started_at))}</td>
              <td>${esc(fmt(h.ended_at))}</td>
              <td>${esc(fmtDuration(h.duration_ms))}</td>
              <td>${Number(h.tickets_handled || 0)}</td>
              <td>${money(h.collected_kes || 0)}</td>
              <td>${esc(h.note || '—')}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>`
    : '<div class="empty">No completed shifts recorded on this browser yet.</div>';
}

$('commissionSettingsBtn')?.addEventListener('click', () => {
  if (!hasPerm('action_commission_all')) return toast('Commission management access required.');
  const cfg = loadCommissionConfig();

  $('modal').className = 'modal';
  $('modal').innerHTML = `
    <div class="modalbox">
      <div class="pagehead">
        <div><h2>Commission Rules</h2><div class="sub">Configure default commission % and optional per-staff overrides.</div></div>
        <button type="button" class="light btn-sm" data-action="close-modal">&#10005;</button>
      </div>
      <form id="commissionCfgForm">
        <div class="two">
          <div class="field">
            <label for="cfgBasis">Commission Calculation Basis</label>
            <select id="cfgBasis">
              <option value="paid" ${cfg.basis === 'paid' ? 'selected' : ''}>Collected Payments (Recommended)</option>
              <option value="billed" ${cfg.basis === 'billed' ? 'selected' : ''}>Completed Ticket Total</option>
            </select>
          </div>
          <div class="field">
            <label for="cfgDefaultRate">Default Commission Rate (%)</label>
            <input id="cfgDefaultRate" type="number" min="0" max="100" step="0.5" value="${cfg.defaultRate}" required>
          </div>
        </div>
        <div class="field">
          <label>Per-Staff Rate Overrides (% — leave blank to use default)</label>
          <div class="tablewrap">
            <table>
              <thead><tr><th>Staff</th><th>Role</th><th>Custom Rate (%)</th></tr></thead>
              <tbody>
                ${profiles.filter(p => p.active).map(p => `
                  <tr>
                    <td><b>${esc(p.full_name)}</b></td>
                    <td>${esc(p.role)}</td>
                    <td><input type="number" min="0" max="100" step="0.5" class="cfg-override" data-staff-id="${esc(p.id)}" value="${cfg.overrides[p.id] ?? ''}" placeholder="${cfg.defaultRate}"></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
        <div class="actions" style="justify-content:flex-end">
          <button type="button" class="light" data-action="close-modal">Cancel</button>
          <button type="submit" class="btn">Save rules</button>
        </div>
      </form>
    </div>
  `;

  $('commissionCfgForm').addEventListener('submit', e => {
    e.preventDefault();
    const defaultRate = Math.min(100, Math.max(0, Number($('cfgDefaultRate').value) || 0));
    const overrides = {};
    document.querySelectorAll('.cfg-override').forEach(inp => {
      const val = inp.value.trim();
      if (val !== '' && Number.isFinite(Number(val))) {
        overrides[inp.dataset.staffId] = Math.min(100, Math.max(0, Number(val)));
      }
    });
    saveCommissionConfig({
      basis: $('cfgBasis').value,
      defaultRate,
      overrides
    });
    closeModal();
    renderShiftsAndCommissions();
    toast('Commission rules saved.');
  });
});

$('exportCommissionCsvBtn')?.addEventListener('click', () => {
  if (!hasPerm('action_commission_all')) return toast('Commission export access required.');
  const rowsData = getCommissionRows();
  if (!rowsData.length) return toast('No commission records to export.');
  const headers = ['Staff Name', 'Role', 'Assigned Tickets', 'Completed Tickets', 'Avg Wash Time', 'Billed Share (KSh)', 'Collected Share (KSh)', 'Rate (%)', 'Commission (KSh)'];
  const rows = rowsData.map(r => [
    r.staff.full_name,
    r.staff.role,
    r.assignedCount,
    r.completedCount,
    r.avgDurationMs !== null ? fmtDuration(r.avgDurationMs) : '—',
    r.billedTotal,
    r.collectedTotal,
    r.rate,
    r.commissionKes
  ]);
  downloadCsv(`shine-district-commissions-${today()}.csv`, headers, rows);
  toast('Commissions CSV downloaded.');
});

['shiftFromDate', 'shiftToDate'].forEach(id => {
  $(id)?.addEventListener('change', () => {
    document.querySelectorAll('[data-preset-group="shift"]').forEach(b => b.classList.remove('active'));
    renderShiftsAndCommissions();
  });
});
$('shiftAttendantFilter')?.addEventListener('change', renderShiftsAndCommissions);

// ---------- STAFF MANAGEMENT (ADMIN) ----------
function showCredentialsFallbackModal(email, password, errorMsg) {
  $('modal').className = 'modal';
  $('modal').innerHTML = `
    <div class="modalbox narrow">
      <div class="pagehead">
        <div><h2>Staff account created</h2><div class="sub">Credential email could not be sent automatically.</div></div>
        <button type="button" class="light btn-sm" data-action="close-modal">&#10005;</button>
      </div>
      <div class="notice">Email error: ${esc(errorMsg)}. Please share these login credentials securely with the staff member:</div>
      <div class="cred-box">
        <div><b>Email:</b> ${esc(email)}</div>
        <div><b>Temporary Password:</b> ${esc(password)}</div>
      </div>
      <div class="actions" style="justify-content:flex-end">
        <button type="button" class="btn" id="copyCredsBtn">Copy credentials</button>
        <button type="button" class="light" data-action="close-modal">Done</button>
      </div>
    </div>
  `;
  $('copyCredsBtn').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(`Email: ${email}\nPassword: ${password}`);
      toast('Credentials copied to clipboard.');
    } catch {
      toast('Copy failed — please copy manually.');
    }
  });
}

$('addStaffForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (!hasPerm('page_staff')) return toast('Staff management access required.');
  const btn = $('createStaffBtn');
  btn.disabled = true;

  const staffEmail = $('staffEmail').value.trim();
  const staffPassword = $('staffPassword').value;
  const staffName = $('staffName').value.trim();
  const staffRole = $('staffRole').value;

  try {
    const { error } = await sb.rpc('admin_create_staff', {
      p_email: staffEmail,
      p_password: staffPassword,
      p_full_name: staffName,
      p_role: staffRole
    });
    if (error) throw error;

    let mailFailedMsg = null;
    try {
      const { data: mailRes, error: mailErr } = await sb.functions.invoke('send-staff-credentials', {
        body: {
          email: staffEmail,
          password: staffPassword,
          full_name: staffName,
          role: staffRole,
          login_url: window.location.origin
        }
      });
      if (mailErr || mailRes?.error) {
        mailFailedMsg = mailRes?.error || mailErr.message;
      }
    } catch (mailEx) {
      mailFailedMsg = mailEx.message || 'Email function unreachable';
    }

    $('addStaffForm').reset();
    await loadAll();

    if (mailFailedMsg) {
      showCredentialsFallbackModal(staffEmail, staffPassword, mailFailedMsg);
    } else {
      toast(`Staff user created and credentials emailed to ${staffEmail}.`);
    }
  } catch (err) {
    fail(err);
  } finally {
    btn.disabled = false;
  }
});

async function updateStaffMember(staffId, field, value) {
  if (!hasPerm('page_staff')) return toast('Staff management access required.');
  if (staffId === user?.id) return toast('You cannot modify your own role or active status here.');
  try {
    const patch = { [field]: value };
    const { error } = await sb.from('profiles').update(patch).eq('id', staffId);
    if (error) throw error;
    if (field === 'role') {
      saveLocalUserPerms(staffId, null);
    }
    toast('Staff profile updated.');
    await loadAll();
  } catch (err) {
    fail(err);
  }
}

function openUserPermissionsModal(staffId) {
  if (!hasPerm('page_staff')) return toast('Staff management access required.');
  const target = profiles.find(p => p.id === staffId);
  if (!target) return;

  const isTargetAdmin = target.role === 'administrator';
  let draft = getUserEffectivePermissions(target);

  function renderPermChecks() {
    const pages = FEATURE_PERMISSIONS.filter(f => f.group === 'pages');
    const actions = FEATURE_PERMISSIONS.filter(f => f.group === 'actions');

    const renderList = items => items.map(f => {
      const locked = isTargetAdmin && (f.key === 'action_shift_clock' || f.key === 'page_staff');
      const checked = locked ? (f.key === 'page_staff') : Boolean(draft[f.key]);
      return `
        <label class="perm-item">
          <input type="checkbox" class="perm-chk" data-perm-key="${esc(f.key)}" ${checked ? 'checked' : ''} ${locked ? 'disabled' : ''}>
          <span>
            <b>${esc(f.label)}</b>
            <small>${esc(f.desc)}${locked ? (f.key === 'action_shift_clock' ? ' (Locked off)' : ' (Required for admin)') : ''}</small>
          </span>
        </label>
      `;
    }).join('');

    return `
      <div class="perm-group-title">Pages &amp; Modules</div>
      <div class="perm-grid">${renderList(pages)}</div>
      <div class="perm-group-title">Features &amp; Actions</div>
      <div class="perm-grid">${renderList(actions)}</div>
    `;
  }

  $('modal').className = 'modal';
  $('modal').innerHTML = `
    <div class="modalbox">
      <div class="pagehead">
        <div>
          <h2>Access &amp; Features: ${esc(target.full_name)}</h2>
          <div class="sub">Base role: <b style="text-transform:capitalize">${esc(target.role)}</b> &middot; Customize which pages and features this user can access.</div>
        </div>
        <button type="button" class="light btn-sm" data-action="close-modal">&#10005;</button>
      </div>
      <div class="preset-bar">
        <span class="muted" style="font-size:12px;font-weight:650">Quick Presets:</span>
        <button type="button" class="preset-btn" id="permPresetRole">Role Defaults</button>
        <button type="button" class="preset-btn" id="permPresetAll">Grant All</button>
        <button type="button" class="preset-btn" id="permPresetMinimal">View Only</button>
      </div>
      <form id="userPermsForm">
        <div id="permChecklistBody">${renderPermChecks()}</div>
        <div class="actions" style="justify-content:flex-end">
          <button type="button" class="light" data-action="close-modal">Cancel</button>
          <button type="submit" class="btn" id="saveUserPermsBtn">Save permissions</button>
        </div>
      </form>
    </div>
  `;

  function syncDraftFromDom() {
    document.querySelectorAll('#permChecklistBody .perm-chk').forEach(chk => {
      if (!chk.disabled) draft[chk.dataset.permKey] = chk.checked;
    });
  }

  $('permPresetRole').addEventListener('click', () => {
    draft = { ...(ROLE_DEFAULT_PERMISSIONS[target.role] || ROLE_DEFAULT_PERMISSIONS.attendant) };
    $('permChecklistBody').innerHTML = renderPermChecks();
  });

  $('permPresetAll').addEventListener('click', () => {
    FEATURE_PERMISSIONS.forEach(f => { draft[f.key] = true; });
    if (isTargetAdmin) draft.action_shift_clock = false;
    $('permChecklistBody').innerHTML = renderPermChecks();
  });

  $('permPresetMinimal').addEventListener('click', () => {
    FEATURE_PERMISSIONS.forEach(f => { draft[f.key] = false; });
    draft.page_dashboard = true;
    draft.page_vehicles = true;
    if (isTargetAdmin) {
      draft.page_staff = true;
      draft.action_shift_clock = false;
    }
    $('permChecklistBody').innerHTML = renderPermChecks();
  });

  $('userPermsForm').addEventListener('submit', async e => {
    e.preventDefault();
    syncDraftFromDom();
    if (isTargetAdmin) {
      draft.action_shift_clock = false;
      draft.page_staff = true;
    }
    const btn = $('saveUserPermsBtn');
    btn.disabled = true;

    try {
      const { error } = await sb.from('profiles').update({ permissions: draft }).eq('id', staffId);
      if (error) {
        if (/permissions|column|schema cache/i.test(error.message || '')) {
          saveLocalUserPerms(staffId, draft);
          target.permissions = null;
          closeModal();
          renderAll();
          applyRolePermissions();
          toast('Saved on this browser. Run supabase_upgrade.sql to sync per-user permissions across devices.');
          return;
        }
        throw error;
      }

      saveLocalUserPerms(staffId, null);
      closeModal();
      await loadAll();
      toast(`Permissions saved for ${target.full_name}.`);
    } catch (err) {
      fail(err);
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}

function openEditStaffModal(staffId) {
  if (!hasPerm('page_staff')) return toast('Staff management access required.');
  const target = profiles.find(p => p.id === staffId);
  if (!target) return;

  const isSelf = target.id === user?.id;
  const initialEmail = target.email || (isSelf ? (user?.email || '') : '');

  $('modal').className = 'modal';
  $('modal').innerHTML = `
    <div class="modalbox">
      <div class="pagehead">
        <div>
          <h2>Edit User &amp; Reset Password</h2>
          <div class="sub">${esc(target.full_name)}${initialEmail ? ` &middot; ${esc(initialEmail)}` : ''}</div>
        </div>
        <button type="button" class="light btn-sm" data-action="close-modal">&#10005;</button>
      </div>

      <form id="editStaffDetailsForm">
        <h3 style="margin-top:0;margin-bottom:8px">User Details</h3>
        <div class="two">
          <div class="field">
            <label for="editStaffName">Full name *</label>
            <input id="editStaffName" required maxlength="100" value="${esc(target.full_name || '')}">
          </div>
          <div class="field">
            <label for="editStaffEmail">Email address</label>
            <input id="editStaffEmail" type="email" maxlength="120" value="${esc(initialEmail)}" placeholder="user@shinedistrict.co.ke">
          </div>
          <div class="field">
            <label for="editStaffRole">Role *</label>
            <select id="editStaffRole" ${isSelf ? 'disabled' : ''}>
              <option value="attendant" ${target.role === 'attendant' ? 'selected' : ''}>Attendant</option>
              <option value="receptionist" ${target.role === 'receptionist' ? 'selected' : ''}>Receptionist</option>
              <option value="cashier" ${target.role === 'cashier' ? 'selected' : ''}>Cashier</option>
              <option value="administrator" ${target.role === 'administrator' ? 'selected' : ''}>Administrator</option>
            </select>
          </div>
          <div class="field">
            <label>Account Status</label>
            <label class="service" style="margin-top:0">
              <input type="checkbox" id="editStaffActive" ${target.active ? 'checked' : ''} ${isSelf ? 'disabled' : ''}>
              <span>Active (can sign in)</span>
            </label>
          </div>
        </div>
        <div class="actions" style="justify-content:flex-end;margin-top:6px">
          <button type="submit" class="btn" id="saveStaffDetailsBtn">Save user details</button>
        </div>
      </form>

      <hr style="margin:18px 0">

      <form id="resetStaffPassForm">
        <h3 style="margin-top:0;margin-bottom:6px">Reset Password</h3>
        <p class="muted" style="font-size:12px;margin-top:0">Set a new temporary password directly, or send a password-reset link to the user&apos;s email.</p>
        <div class="two">
          <div class="field">
            <label for="resetStaffNewPass">New temporary password (min. 6 characters) *</label>
            <div class="input-group">
              <input id="resetStaffNewPass" type="password" minlength="6" required autocomplete="new-password" placeholder="Enter new password">
              <button type="button" class="light btn-sm" id="toggleResetPassBtn">Show</button>
            </div>
          </div>
          <div class="field">
            <label>Email Notification</label>
            <label class="service" style="margin-top:0">
              <input type="checkbox" id="emailNewPassChk" checked>
              <span>Email new credentials to user</span>
            </label>
          </div>
        </div>
        <div class="actions" style="justify-content:space-between;flex-wrap:wrap">
          <button type="button" class="light" id="sendResetLinkBtn">Send reset link email</button>
          <div style="display:flex;gap:8px">
            <button type="button" class="light" data-action="close-modal">Close</button>
            <button type="submit" class="green" id="resetStaffPassBtn">Set new password</button>
          </div>
        </div>
      </form>
    </div>
  `;

  $('toggleResetPassBtn').addEventListener('click', () => {
    const inp = $('resetStaffNewPass');
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    $('toggleResetPassBtn').textContent = show ? 'Hide' : 'Show';
  });

  $('editStaffDetailsForm').addEventListener('submit', async e => {
    e.preventDefault();
    const newName = $('editStaffName').value.trim();
    const newEmail = $('editStaffEmail').value.trim();
    const newRole = isSelf ? target.role : $('editStaffRole').value;
    const newActive = isSelf ? target.active : $('editStaffActive').checked;

    if (!newName) return toast('Full name cannot be empty.');
    const btn = $('saveStaffDetailsBtn');
    btn.disabled = true;

    try {
      const { error: rpcErr } = await sb.rpc('admin_update_staff', {
        p_user_id: staffId,
        p_full_name: newName,
        p_email: newEmail || null,
        p_role: newRole,
        p_active: newActive
      });

      if (rpcErr) {
        if (/admin_update_staff|function|schema cache/i.test(rpcErr.message || '')) {
          const patch = { full_name: newName };
          if (!isSelf) {
            patch.role = newRole;
            patch.active = newActive;
          }
          const { error: upErr } = await sb.from('profiles').update(patch).eq('id', staffId);
          if (upErr) throw upErr;

          if (!isSelf && newRole !== target.role) {
            saveLocalUserPerms(staffId, null);
          }
          closeModal();
          await loadAll();
          if (newEmail && newEmail !== initialEmail) {
            toast('Name/role/status saved. Run supabase_upgrade.sql to enable updating login emails.');
          } else {
            toast('User details updated.');
          }
          return;
        }
        throw rpcErr;
      }

      if (!isSelf && newRole !== target.role) {
        saveLocalUserPerms(staffId, null);
      }
      if (isSelf && newEmail && user) {
        user.email = newEmail;
      }
      closeModal();
      await loadAll();
      toast(`Updated details for ${newName}.`);
    } catch (err) {
      fail(err);
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  $('resetStaffPassForm').addEventListener('submit', async e => {
    e.preventDefault();
    const newPass = $('resetStaffNewPass').value;
    const emailForCreds = $('editStaffEmail').value.trim();
    const shouldEmail = $('emailNewPassChk').checked;
    if (newPass.length < 6) return toast('Password must be at least 6 characters.');

    const btn = $('resetStaffPassBtn');
    btn.disabled = true;

    try {
      const { error: rpcErr } = await sb.rpc('admin_reset_staff_password', {
        p_user_id: staffId,
        p_new_password: newPass
      });

      if (rpcErr) {
        if (isSelf && /admin_reset_staff_password|function|schema cache/i.test(rpcErr.message || '')) {
          const { error: selfErr } = await sb.auth.updateUser({ password: newPass });
          if (selfErr) throw selfErr;
          closeModal();
          toast('Your password has been updated.');
          return;
        }
        if (/admin_reset_staff_password|function|schema cache/i.test(rpcErr.message || '')) {
          throw new Error('Direct password reset requires running supabase_upgrade.sql in Supabase SQL Editor (or use "Send reset link email").');
        }
        throw rpcErr;
      }

      let mailFailedMsg = null;
      if (shouldEmail && emailForCreds) {
        try {
          const { data: mailRes, error: mailErr } = await sb.functions.invoke('send-staff-credentials', {
            body: {
              email: emailForCreds,
              password: newPass,
              full_name: $('editStaffName').value.trim() || target.full_name,
              role: $('editStaffRole').value,
              login_url: window.location.origin
            }
          });
          if (mailErr || mailRes?.error) {
            mailFailedMsg = mailRes?.error || mailErr.message;
          }
        } catch (mailEx) {
          mailFailedMsg = mailEx.message || 'Email function unreachable';
        }
      }

      closeModal();
      if (shouldEmail && emailForCreds && !mailFailedMsg) {
        toast(`Password reset and emailed to ${emailForCreds}.`);
      } else {
        showCredentialsFallbackModal(
          emailForCreds || target.full_name,
          newPass,
          mailFailedMsg || 'Password reset completed — share these new login details with the user'
        );
      }
    } catch (err) {
      fail(err);
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  $('sendResetLinkBtn').addEventListener('click', async () => {
    const emailTarget = $('editStaffEmail').value.trim();
    if (!emailTarget) return toast('Enter the user\'s email address first.');
    const btn = $('sendResetLinkBtn');
    btn.disabled = true;
    try {
      const { error } = await sb.auth.resetPasswordForEmail(emailTarget, {
        redirectTo: window.location.origin
      });
      if (error) throw error;
      toast(`Password reset link sent to ${emailTarget}.`);
    } catch (err) {
      fail(err);
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}

function renderStaff() {
  if (!hasPerm('page_staff')) {
    $('staffList').innerHTML = '<div class="empty">Staff management access required.</div>';
    return;
  }
  $('staffList').innerHTML = profiles.map(p => {
    const custom = hasCustomPermissions(p);
    return `
      <div class="staff-row">
        <div>
          <b>${esc(p.full_name)}</b>
          ${p.email ? `<div class="muted" style="font-size:12px">${esc(p.email)}</div>` : ''}
          <div class="muted" style="font-size:12px">
            ${p.active ? 'Active' : 'Inactive'} &middot; Joined ${esc(fmt(p.created_at))}
            &middot; <span class="pill ${custom ? 'assigned-pill' : ''}">${custom ? 'Custom access' : 'Role defaults'}</span>
          </div>
        </div>
        <div class="staff-controls">
          <button type="button" class="light btn-sm" data-action="edit-staff" data-id="${esc(p.id)}">Edit &amp; Password</button>
          <button type="button" class="light btn-sm" data-action="edit-permissions" data-id="${esc(p.id)}">Access &amp; Features</button>
          <select class="staff-role-select" data-staff-id="${esc(p.id)}" ${p.id === user.id ? 'disabled' : ''}>
            <option value="attendant" ${p.role === 'attendant' ? 'selected' : ''}>Attendant</option>
            <option value="receptionist" ${p.role === 'receptionist' ? 'selected' : ''}>Receptionist</option>
            <option value="cashier" ${p.role === 'cashier' ? 'selected' : ''}>Cashier</option>
            <option value="administrator" ${p.role === 'administrator' ? 'selected' : ''}>Administrator</option>
          </select>
          ${p.id !== user.id
        ? `<button type="button" class="${p.active ? 'red' : 'green'} btn-sm" data-action="toggle-staff-active" data-id="${esc(p.id)}" data-next="${p.active ? 'false' : 'true'}">${p.active ? 'Deactivate' : 'Activate'}</button>`
        : '<span class="pill">You</span>'}
        </div>
      </div>
    `;
  }).join('') || '<div class="empty">No staff profiles found.</div>';
}

$('staffList')?.addEventListener('change', e => {
  const sel = e.target.closest('.staff-role-select');
  if (sel) {
    updateStaffMember(sel.dataset.staffId, 'role', sel.value);
  }
});

// ---------- DELEGATED CLICK HANDLERS ----------
document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const action = el.dataset.action;
  const id = el.dataset.id;

  switch (action) {
    case 'open-ticket':
      if (id) openTicket(id);
      break;
    case 'close-modal':
      closeModal();
      break;
    case 'open-notif':
      openNotification(id, el.dataset.ticketId || '');
      break;
    case 'save-attendant':
      assignTicketAttendant(id);
      break;
    case 'change-status':
      changeStatus(id, el.dataset.status);
      break;
    case 'open-payment':
      openPaymentModal(id);
      break;
    case 'edit-ticket':
      openEditTicketModal(id);
      break;
    case 'cancel-ticket':
      openCancelTicketModal(id);
      break;
    case 'print-receipt':
      printReceipt(id);
      break;
    case 'edit-service':
      openEditService(id);
      break;
    case 'open-customer':
      openCustomerHistory(Number(el.dataset.idx));
      break;
    case 'toggle-staff-active':
      updateStaffMember(id, 'active', el.dataset.next === 'true');
      break;
    case 'edit-staff':
      openEditStaffModal(id);
      break;
    case 'edit-permissions':
      openUserPermissionsModal(id);
      break;
    case 'use-anpr':
      useAnprEvent(id);
      break;
    case 'dismiss-anpr':
      dismissAnprEvent(id);
      break;
    default:
      break;
  }
});

// ---------- ANPR CAMERA & GATE INTEGRATION ----------
function loadAnprConfig() {
  try {
    const raw = localStorage.getItem(ANPR_CFG_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      mode: ['standby', 'cloud_webhook', 'http_ocr'].includes(parsed.mode) ? parsed.mode : 'standby',
      cameraName: String(parsed.cameraName || 'Entry Gate 1'),
      minConfidence: Number.isFinite(Number(parsed.minConfidence)) ? Number(parsed.minConfidence) : 75,
      cloudFeedEnabled: Boolean(parsed.cloudFeedEnabled),
      endpointUrl: String(parsed.endpointUrl || ''),
      apiKey: String(parsed.apiKey || '')
    };
  } catch {
    return {
      mode: 'standby',
      cameraName: 'Entry Gate 1',
      minConfidence: 75,
      cloudFeedEnabled: false,
      endpointUrl: '',
      apiKey: ''
    };
  }
}

function saveAnprConfig(cfg) {
  localStorage.setItem(ANPR_CFG_STORAGE_KEY, JSON.stringify(cfg));
}

async function initAnprIntegration() {
  if (anprChannel) {
    sb.removeChannel(anprChannel);
    anprChannel = null;
  }
  const cfg = loadAnprConfig();
  if (cfg.cloudFeedEnabled) {
    await loadAnprEvents();
    subscribeAnprFeed();
  }
  renderAnprPanel();
}

async function loadAnprEvents() {
  if (!user) return;
  const cfg = loadAnprConfig();
  if (!cfg.cloudFeedEnabled) return;

  const { data, error } = await sb
    .from('anpr_events')
    .select('*')
    .eq('status', 'new')
    .gte('confidence', cfg.minConfidence)
    .order('detected_at', { ascending: false })
    .limit(12);

  if (error) {
    console.warn('ANPR cloud feed notice:', error.message);
    toast('ANPR cloud feed unavailable. Run supabase_upgrade.sql to create anpr_events.');
    return;
  }

  const localOnly = anprEvents.filter(ev => ev.is_local);
  anprEvents = [...localOnly, ...(data || [])]
    .sort((a, b) => new Date(b.detected_at) - new Date(a.detected_at))
    .slice(0, 12);
  renderAnprPanel();
}

function subscribeAnprFeed() {
  if (anprChannel) sb.removeChannel(anprChannel);
  const cfg = loadAnprConfig();
  if (!user || !cfg.cloudFeedEnabled) return;

  anprChannel = sb
    .channel('anpr-gate-events')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'anpr_events' },
      payload => {
        const ev = payload.new;
        if (!ev || ev.status !== 'new') return;
        if (Number(ev.confidence || 0) < cfg.minConfidence) return;
        if (!anprEvents.some(x => x.id === ev.id)) {
          anprEvents.unshift(ev);
          anprEvents = anprEvents.slice(0, 12);
          renderAnprPanel();
          toast(`ANPR Gate (${ev.camera_name || cfg.cameraName}): ${ev.plate_number} (${Math.round(ev.confidence || 0)}%)`);
        }
      }
    )
    .subscribe();
}

function renderAnprPanel() {
  const pill = $('anprStatusPill');
  const gate = $('anprGateLabel');
  const helper = $('anprHelperText');
  const queue = $('anprQueue');
  if (!pill || !gate || !helper || !queue) return;

  const cfg = loadAnprConfig();
  gate.textContent = cfg.cameraName;

  if (cfg.cloudFeedEnabled || cfg.mode === 'http_ocr') {
    pill.className = 'pill anpr-status-pill live';
    pill.textContent = cfg.cloudFeedEnabled
      ? (cfg.mode === 'http_ocr' ? 'Cloud Feed + OCR Bridge' : 'Cloud Feed Active')
      : 'HTTP OCR Ready';
    helper.textContent = `Listening for gate reads (>= ${cfg.minConfidence}% confidence). Click "Use Plate" on any capture to populate the ticket form.`;
  } else {
    pill.className = 'pill anpr-status-pill standby';
    pill.textContent = 'Standby (Hardware Pending)';
    helper.innerHTML = 'Ready for ANPR hardware or webhook integration. Use device camera capture, simulate a gate read, or enable the Supabase <code>anpr_events</code> live feed in ANPR Settings once hardware is selected.';
  }

  const visible = anprEvents.filter(ev => ev.status === 'new').slice(0, 8);
  queue.innerHTML = visible.length
    ? visible.map(ev => {
      const norm = normalizePlate(ev.plate_number);
      const knownVeh = vehicles.find(v => normalizePlate(v.plate_number) === norm);
      const conf = ev.confidence != null ? `${Math.round(ev.confidence)}%` : 'Manual';
      return `
          <div class="anpr-event">
            <div class="anpr-event-left">
              ${ev.image_url ? `<img class="anpr-thumb" src="${esc(ev.image_url)}" alt="Plate capture">` : ''}
              <div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                  <span class="anpr-plate-badge">${esc(norm)}</span>
                  <span class="pill">${esc(conf)}</span>
                  ${knownVeh ? `<span class="pill assigned-pill">Returning${knownVeh.make_model ? ` · ${esc(knownVeh.make_model)}` : ''}</span>` : ''}
                </div>
                <div class="muted" style="font-size:11px;margin-top:4px">
                  ${esc(ev.camera_name || cfg.cameraName)} &middot; ${esc(fmt(ev.detected_at))}
                </div>
              </div>
            </div>
            <div style="display:flex;gap:6px">
              <button type="button" class="btn btn-sm" data-action="use-anpr" data-id="${esc(ev.id)}">Use Plate</button>
              <button type="button" class="light btn-sm" data-action="dismiss-anpr" data-id="${esc(ev.id)}">Dismiss</button>
            </div>
          </div>
        `;
    }).join('')
    : '';
}

function useAnprEvent(eventId) {
  const ev = anprEvents.find(x => x.id === eventId);
  if (!ev) return;
  const plate = normalizePlate(ev.plate_number);
  switchNewTicketTab('vehicle');
  if ($('plate')) {
    $('plate').value = plate;
    activeAnprEventId = ev.id;
    handlePlateLookup();
    $('plate').focus();
    toast(`Loaded ANPR plate ${plate}.`);
  }
}

async function dismissAnprEvent(eventId) {
  const ev = anprEvents.find(x => x.id === eventId);
  anprEvents = anprEvents.filter(x => x.id !== eventId);
  if (activeAnprEventId === eventId) activeAnprEventId = null;
  renderAnprPanel();

  if (ev && !ev.is_local) {
    await sb.from('anpr_events').update({ status: 'ignored' }).eq('id', eventId);
  }
}

async function claimAnprEvent(eventId, ticketId) {
  const ev = anprEvents.find(x => x.id === eventId);
  anprEvents = anprEvents.filter(x => x.id !== eventId);
  renderAnprPanel();

  if (ev && !ev.is_local) {
    await sb.from('anpr_events').update({
      status: 'claimed',
      ticket_id: ticketId
    }).eq('id', eventId);
  }
}

function simulateAnprDetection() {
  if (!hasPerm('action_anpr_use')) return toast('ANPR camera access is not enabled for your account.');
  const cfg = loadAnprConfig();
  const samplePlates = ['KDA 482M', 'KDL 910C', 'KDM 204Q', 'KCZ 771X', 'KDB 319J', 'KDG 550K'];
  let chosenPlate = samplePlates[Math.floor(Math.random() * samplePlates.length)];
  if (vehicles.length && Math.random() < 0.5) {
    const v = vehicles[Math.floor(Math.random() * vehicles.length)];
    if (v?.plate_number) chosenPlate = normalizePlate(v.plate_number);
  }
  const conf = Math.floor(88 + Math.random() * 11);
  const simEvent = {
    id: 'anpr-local-' + Date.now(),
    plate_number: chosenPlate,
    confidence: conf,
    camera_name: cfg.cameraName + ' (Simulated)',
    status: 'new',
    detected_at: now(),
    is_local: true
  };
  anprEvents.unshift(simEvent);
  anprEvents = anprEvents.slice(0, 12);
  renderAnprPanel();
  toast(`Simulated ANPR detection: ${chosenPlate} (${conf}%)`);
}

// ---------- ON-DEVICE ANPR OCR (TESSERACT.JS + KENYAN PLATE PARSER) ----------
let tesseractScriptPromise = null;
let ocrWorkerPromise = null;
let ocrProgressHandler = null;

function ensureTesseractLoaded() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (tesseractScriptPromise) return tesseractScriptPromise;

  tesseractScriptPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
    s.async = true;
    s.onload = () => {
      if (window.Tesseract) resolve(window.Tesseract);
      else reject(new Error('Tesseract.js loaded without global Tesseract object.'));
    };
    s.onerror = () => {
      tesseractScriptPromise = null;
      reject(new Error('Could not load OCR engine from CDN. Check internet connection.'));
    };
    document.head.appendChild(s);
  });
  return tesseractScriptPromise;
}

async function getOcrWorker(onProgress) {
  ocrProgressHandler = onProgress || null;
  if (ocrWorkerPromise) return ocrWorkerPromise;

  ocrWorkerPromise = (async () => {
    const Tesseract = await ensureTesseractLoaded();
    const worker = await Tesseract.createWorker('eng', 1, {
      logger: m => {
        if (ocrProgressHandler && m.status === 'recognizing text') {
          ocrProgressHandler(Math.round((m.progress || 0) * 100));
        }
      }
    });
    await worker.setParameters({
      tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ',
      tessedit_pageseg_mode: '6'
    });
    return worker;
  })();

  try {
    return await ocrWorkerPromise;
  } catch (err) {
    ocrWorkerPromise = null;
    throw err;
  }
}

function preprocessPlateCanvas(sourceEl, useGuideCrop = false) {
  const sw = sourceEl.videoWidth || sourceEl.naturalWidth || sourceEl.width;
  const sh = sourceEl.videoHeight || sourceEl.naturalHeight || sourceEl.height;
  if (!sw || !sh) return null;

  const sx = useGuideCrop ? Math.round(sw * 0.16) : 0;
  const sy = useGuideCrop ? Math.round(sh * 0.30) : 0;
  const cw = useGuideCrop ? Math.round(sw * 0.68) : sw;
  const ch = useGuideCrop ? Math.round(sh * 0.40) : sh;

  const targetW = Math.max(480, Math.min(960, cw * 2));
  const scale = targetW / cw;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(cw * scale);
  canvas.height = Math.round(ch * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(sourceEl, sx, sy, cw, ch, 0, 0, canvas.width, canvas.height);

  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = imgData.data;
  let minLum = 255;
  let maxLum = 0;

  for (let i = 0; i < d.length; i += 4) {
    const lum = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0;
    d[i] = d[i + 1] = d[i + 2] = lum;
    if (lum < minLum) minLum = lum;
    if (lum > maxLum) maxLum = lum;
  }

  const span = Math.max(24, maxLum - minLum);
  for (let i = 0; i < d.length; i += 4) {
    const stretched = Math.min(255, Math.max(0, Math.round(((d[i] - minLum) / span) * 255)));
    d[i] = d[i + 1] = d[i + 2] = stretched;
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

function fixLetters(str) {
  return str.replace(/0/g, 'O').replace(/1/g, 'I').replace(/5/g, 'S').replace(/8/g, 'B').replace(/2/g, 'Z');
}

function fixDigits(str) {
  return str.replace(/[OQ]/g, '0').replace(/[IL]/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2').replace(/G/g, '6');
}

function extractPlateFromOcrText(rawText) {
  const cleaned = String(rawText || '').toUpperCase().replace(/[^A-Z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return { plate: '', matched: false, raw: '' };

  const govMatch = cleaned.match(/\b(GK\s*[A-Z]?\s*\d{3,4}[A-Z]?|[0-9]{2,3}\s*CG\s*\d{2,4}[A-Z]?|\d{1,3}\s*CD\s*\d{1,4}[A-Z]?)\b/);
  if (govMatch) {
    return { plate: normalizePlate(govMatch[0]), matched: true, raw: cleaned };
  }

  const compact = cleaned.replace(/\s+/g, '');

  const keMatch = compact.match(/K[A-Z01582]{2}[0-9OILSZB]{3}[A-Z01582]/);
  if (keMatch) {
    const tok = keMatch[0];
    const prefix = 'K' + fixLetters(tok.slice(1, 3));
    const digits = fixDigits(tok.slice(3, 6));
    const suffix = fixLetters(tok.slice(6, 7));
    return { plate: `${prefix} ${digits}${suffix}`, matched: true, raw: cleaned };
  }

  const oldKeMatch = compact.match(/K[A-Z01582][0-9OILSZB]{3}[A-Z01582]/);
  if (oldKeMatch) {
    const tok = oldKeMatch[0];
    const prefix = 'K' + fixLetters(tok.slice(1, 2));
    const digits = fixDigits(tok.slice(2, 5));
    const suffix = fixLetters(tok.slice(5, 6));
    return { plate: `${prefix} ${digits}${suffix}`, matched: true, raw: cleaned };
  }

  const tokens = cleaned.split(' ').filter(t => t.length >= 3 && t.length <= 9 && /[A-Z0-9]/.test(t));
  for (let i = 0; i < tokens.length - 1; i++) {
    const pair = tokens[i] + tokens[i + 1];
    if (pair.length >= 6 && pair.length <= 8 && /[A-Z]/.test(pair) && /\d/.test(pair)) {
      return { plate: `${tokens[i]} ${tokens[i + 1]}`, matched: false, raw: cleaned };
    }
  }
  const single = tokens.find(t => t.length >= 5 && /[A-Z]/.test(t) && /\d/.test(t));
  if (single) return { plate: single, matched: false, raw: cleaned };

  return { plate: '', matched: false, raw: cleaned };
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image for OCR.'));
    img.src = src;
  });
}

function openAnprCameraModal() {
  if (!hasPerm('action_anpr_use')) return toast('ANPR camera access is not enabled for your account.');
  const cfg = loadAnprConfig();
  let capturedDataUrl = '';
  let capturedCropCanvas = null;
  let detectedConfidence = 100;
  let autoScanRunning = false;
  let autoScanTimer = null;
  let lastSeenPlate = '';

  function stopAutoScan() {
    autoScanRunning = false;
    if (autoScanTimer) {
      clearTimeout(autoScanTimer);
      autoScanTimer = null;
    }
  }

  activeModalCleanup = () => {
    stopAutoScan();
  };

  $('modal').className = 'modal';
  $('modal').innerHTML = `
    <div class="modalbox">
      <div class="pagehead">
        <div>
          <h2>Camera / Plate Capture</h2>
          <div class="sub">Align the plate inside the guide frame — capture triggers automatically once detected.</div>
        </div>
        <button type="button" class="light btn-sm" data-action="close-modal">&#10005;</button>
      </div>

      <div class="anpr-video-wrap">
        <video id="anprVideo" autoplay playsinline muted class="hidden"></video>
        <div id="anprGuideBox" class="anpr-guide-box hidden"><span>Align number plate here</span></div>
        <img id="anprPreviewImg" alt="Captured plate preview" class="hidden">
        <div id="anprCamPlaceholder" class="muted" style="color:#cbd5e1;padding:24px;text-align:center">
          Click "Start Camera" or upload a photo below.
        </div>
      </div>

      <div id="anprOcrStatus" class="anpr-ocr-status hidden"></div>

      <div class="actions" style="margin-top:0;margin-bottom:12px;align-items:center">
        <button type="button" class="btn btn-sm" id="anprStartCamBtn">&#128247; Start Camera</button>
        <button type="button" class="gold btn-sm hidden" id="anprSnapBtn">&#128248; Capture Now</button>
        <label class="light btn-sm" style="cursor:pointer;display:inline-flex;align-items:center;gap:6px">
          &#128193; Upload Photo
          <input type="file" id="anprFileInput" accept="image/*" class="hidden">
        </label>
        <button type="button" class="light btn-sm hidden" id="anprLocalOcrBtn">&#128269; Re-scan Plate (OCR)</button>
        ${cfg.mode === 'http_ocr' && cfg.endpointUrl ? `<button type="button" class="green btn-sm hidden" id="anprRunOcrBtn">&#9889; Run OCR Endpoint</button>` : ''}
        <label style="margin-left:auto;display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:650;cursor:pointer">
          <input type="checkbox" id="anprAutoCaptureChk" checked>
          <span>Auto-capture on detect</span>
        </label>
      </div>

      <form id="anprCaptureForm">
        <div class="two">
          <div class="field">
            <label for="anprManualPlate">Detected / Confirmed Plate *</label>
            <input id="anprManualPlate" required maxlength="18" placeholder="KDA 123A" style="text-transform:uppercase" value="${esc($('plate')?.value || '')}">
          </div>
          <div class="field">
            <label for="anprCaptureGate">Camera / Gate</label>
            <input id="anprCaptureGate" maxlength="50" value="${esc(cfg.cameraName)}">
          </div>
        </div>
        <div class="actions" style="justify-content:flex-end">
          <button type="button" class="light" data-action="close-modal">Cancel</button>
          <button type="submit" class="btn">Load Plate into Ticket</button>
        </div>
      </form>
    </div>
  `;

  const videoEl = $('anprVideo');
  const guideEl = $('anprGuideBox');
  const previewEl = $('anprPreviewImg');
  const placeholderEl = $('anprCamPlaceholder');
  const ocrStatusEl = $('anprOcrStatus');

  function setOcrStatus(text, tone = '') {
    if (!ocrStatusEl || !ocrStatusEl.isConnected) return;
    ocrStatusEl.className = `anpr-ocr-status ${tone}`.trim();
    ocrStatusEl.textContent = text;
    ocrStatusEl.classList.remove('hidden');
  }

  function freezeVideoSnapshot() {
    const canvas = document.createElement('canvas');
    const maxW = 1024;
    const scale = Math.min(1, maxW / videoEl.videoWidth);
    canvas.width = Math.round(videoEl.videoWidth * scale);
    canvas.height = Math.round(videoEl.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);

    capturedCropCanvas = preprocessPlateCanvas(videoEl, true);
    capturedDataUrl = canvas.toDataURL('image/jpeg', 0.88);
    stopAutoScan();
    stopCameraStream();
    videoEl.classList.add('hidden');
    guideEl.classList.add('hidden');
    $('anprSnapBtn').classList.add('hidden');
    $('anprStartCamBtn').textContent = '📷 Restart Camera';
    previewEl.src = capturedDataUrl;
    previewEl.classList.remove('hidden');
    $('anprLocalOcrBtn').classList.remove('hidden');
    if ($('anprRunOcrBtn')) $('anprRunOcrBtn').classList.remove('hidden');
  }

  async function runLocalOcr(preferGuideCrop) {
    if (!capturedDataUrl) return;
    const rescanBtn = $('anprLocalOcrBtn');
    if (rescanBtn) rescanBtn.disabled = true;

    try {
      setOcrStatus('Loading on-device OCR engine...');
      const worker = await getOcrWorker(pct => {
        setOcrStatus(`Reading number plate (${pct}%)...`);
      });

      const imgEl = await loadImageElement(capturedDataUrl);
      let result = null;
      let parsed = { plate: '', matched: false, raw: '' };

      if (preferGuideCrop && capturedCropCanvas) {
        const resCrop = await worker.recognize(capturedCropCanvas);
        parsed = extractPlateFromOcrText(resCrop?.data?.text || '');
        result = resCrop;
      }

      if (!parsed.plate) {
        const fullCanvas = preprocessPlateCanvas(imgEl, false) || imgEl;
        const resFull = await worker.recognize(fullCanvas);
        const fullParsed = extractPlateFromOcrText(resFull?.data?.text || '');
        if (fullParsed.plate || !parsed.raw) {
          parsed = fullParsed;
          result = resFull;
        }
      }

      const conf = Math.round(result?.data?.confidence || 0);
      if (parsed.plate) {
        detectedConfidence = Math.max(50, Math.min(99, conf || 85));
        $('anprManualPlate').value = parsed.plate;
        setOcrStatus(
          `Detected: ${parsed.plate} (${detectedConfidence}% confidence)${parsed.matched ? '' : ' — please verify'}`,
          parsed.matched ? 'ok' : 'warn'
        );
      } else {
        detectedConfidence = 100;
        setOcrStatus(
          `Could not isolate plate automatically${parsed.raw ? ` (read: "${parsed.raw.slice(0, 32)}")` : ''}. Please type or re-capture closer.`,
          'warn'
        );
      }
      $('anprManualPlate').focus();
    } catch (err) {
      console.warn('Local OCR error:', err);
      setOcrStatus(`OCR unavailable (${err.message || 'error'}). Enter plate manually.`, 'warn');
    } finally {
      if (rescanBtn) rescanBtn.disabled = false;
    }
  }

  async function scheduleNextScanPass() {
    if (!autoScanRunning) return;
    autoScanTimer = setTimeout(runAutoScanPass, 650);
  }

  async function runAutoScanPass() {
    if (!autoScanRunning || !videoEl.isConnected || !activeCameraStream) return;
    if (!$('anprAutoCaptureChk')?.checked) {
      setOcrStatus('Live camera active. Auto-capture paused — click "Capture Now" anytime.');
      return scheduleNextScanPass();
    }
    if (!videoEl.videoWidth) return scheduleNextScanPass();

    try {
      setOcrStatus('Scanning live feed for number plate...');
      const worker = await getOcrWorker(null);
      if (!autoScanRunning || !videoEl.isConnected || !activeCameraStream) return;

      const cropCanvas = preprocessPlateCanvas(videoEl, true);
      if (!cropCanvas) return scheduleNextScanPass();

      const res = await worker.recognize(cropCanvas);
      if (!autoScanRunning || !videoEl.isConnected || !activeCameraStream) return;

      const parsed = extractPlateFromOcrText(res?.data?.text || '');
      const conf = Math.round(res?.data?.confidence || 0);

      if (parsed.matched && parsed.plate) {
        const isHighConf = conf >= 72;
        const isConfirmedRepeat = parsed.plate === lastSeenPlate;
        lastSeenPlate = parsed.plate;

        if (isHighConf || isConfirmedRepeat) {
          detectedConfidence = Math.max(60, Math.min(99, conf || 85));
          freezeVideoSnapshot();
          $('anprManualPlate').value = parsed.plate;
          setOcrStatus(`Auto-captured: ${parsed.plate} (${detectedConfidence}% confidence)`, 'ok');
          toast(`Auto-captured plate ${parsed.plate}`);
          $('anprManualPlate').focus();
          return;
        }
        setOcrStatus(`Reading ${parsed.plate} (${conf}%) — hold steady to confirm...`);
      } else {
        lastSeenPlate = '';
        setOcrStatus('Scanning live feed — align plate inside the yellow box...');
      }
    } catch (err) {
      console.warn('Live auto-scan warning:', err);
      setOcrStatus('Live OCR paused — click "Capture Now" or check internet for OCR engine.', 'warn');
      autoScanRunning = false;
      return;
    }

    scheduleNextScanPass();
  }

  $('anprStartCamBtn').addEventListener('click', async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      return toast('Camera access is not supported in this browser. Use Upload Photo instead.');
    }
    try {
      stopAutoScan();
      stopCameraStream();
      lastSeenPlate = '';
      activeCameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      videoEl.srcObject = activeCameraStream;
      videoEl.classList.remove('hidden');
      guideEl.classList.remove('hidden');
      previewEl.classList.add('hidden');
      placeholderEl.classList.add('hidden');
      $('anprSnapBtn').classList.remove('hidden');
      $('anprLocalOcrBtn').classList.add('hidden');
      if ($('anprRunOcrBtn')) $('anprRunOcrBtn').classList.add('hidden');

      autoScanRunning = true;
      setOcrStatus('Initializing live auto-detect...');
      autoScanTimer = setTimeout(runAutoScanPass, 800);
    } catch (err) {
      toast('Could not access camera: ' + (err.message || 'Permission denied'));
    }
  });

  $('anprSnapBtn').addEventListener('click', async () => {
    if (!videoEl.videoWidth) return toast('Camera stream is not ready yet.');
    freezeVideoSnapshot();
    await runLocalOcr(true);
  });

  $('anprFileInput').addEventListener('change', e => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      stopAutoScan();
      stopCameraStream();
      capturedCropCanvas = null;
      capturedDataUrl = String(reader.result || '');
      videoEl.classList.add('hidden');
      guideEl.classList.add('hidden');
      $('anprSnapBtn').classList.add('hidden');
      placeholderEl.classList.add('hidden');
      previewEl.src = capturedDataUrl;
      previewEl.classList.remove('hidden');
      $('anprLocalOcrBtn').classList.remove('hidden');
      if ($('anprRunOcrBtn')) $('anprRunOcrBtn').classList.remove('hidden');
      await runLocalOcr(false);
    };
    reader.readAsDataURL(file);
  });

  $('anprLocalOcrBtn')?.addEventListener('click', () => {
    runLocalOcr(Boolean(capturedCropCanvas));
  });

  $('anprRunOcrBtn')?.addEventListener('click', async () => {
    if (!capturedDataUrl) return toast('Capture or upload a plate photo first.');
    if (!cfg.endpointUrl) return toast('Configure your OCR Endpoint URL in ANPR Settings first.');
    const btn = $('anprRunOcrBtn');
    btn.disabled = true;
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (cfg.apiKey) headers['Authorization'] = `Bearer ${cfg.apiKey}`;
      const res = await fetch(cfg.endpointUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          image_base64: capturedDataUrl,
          camera_name: $('anprCaptureGate').value.trim() || cfg.cameraName
        })
      });
      if (!res.ok) throw new Error(`OCR service returned HTTP ${res.status}`);
      const json = await res.json();
      const detected = normalizePlate(json.plate_number || json.plate || json.results?.[0]?.plate || '');
      if (!detected) throw new Error('OCR endpoint did not return a plate number.');
      detectedConfidence = Number(json.confidence || json.results?.[0]?.score || 95);
      $('anprManualPlate').value = detected;
      setOcrStatus(`Cloud OCR detected: ${detected} (${Math.round(detectedConfidence)}%)`, 'ok');
      toast(`OCR detected plate: ${detected}`);
    } catch (err) {
      fail(err);
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  $('anprCaptureForm').addEventListener('submit', e => {
    e.preventDefault();
    const plate = normalizePlate($('anprManualPlate').value);
    if (!plate || plate.length < 3) return toast('Enter a valid number plate.');

    const gateName = $('anprCaptureGate').value.trim() || cfg.cameraName;
    if (capturedDataUrl) {
      const ev = {
        id: 'anpr-cam-' + Date.now(),
        plate_number: plate,
        confidence: detectedConfidence,
        camera_name: gateName,
        image_url: capturedDataUrl,
        status: 'new',
        detected_at: now(),
        is_local: true
      };
      anprEvents.unshift(ev);
      anprEvents = anprEvents.slice(0, 12);
      renderAnprPanel();
    }

    switchNewTicketTab('vehicle');
    if ($('plate')) {
      $('plate').value = plate;
      handlePlateLookup();
    }
    closeModal();
    toast(`Plate ${plate} loaded into ticket form.`);
  });
}

function openAnprSettingsModal() {
  if (!hasPerm('action_anpr_config')) return toast('ANPR settings access is not enabled for your account.');
  const cfg = loadAnprConfig();
  const webhookExample = `${SUPABASE_URL}/rest/v1/anpr_events`;

  $('modal').className = 'modal';
  $('modal').innerHTML = `
    <div class="modalbox">
      <div class="pagehead">
        <div>
          <h2>ANPR Hardware &amp; Gateway Settings</h2>
          <div class="sub">Configure camera feed, confidence threshold, and HTTP OCR bridge when hardware arrives.</div>
        </div>
        <button type="button" class="light btn-sm" data-action="close-modal">&#10005;</button>
      </div>
      <form id="anprCfgForm">
        <div class="two">
          <div class="field">
            <label for="anprMode">Integration Mode</label>
            <select id="anprMode">
              <option value="standby" ${cfg.mode === 'standby' ? 'selected' : ''}>Standby (Manual + Device Camera)</option>
              <option value="cloud_webhook" ${cfg.mode === 'cloud_webhook' ? 'selected' : ''}>IP ANPR Camera Webhook (Supabase Feed)</option>
              <option value="http_ocr" ${cfg.mode === 'http_ocr' ? 'selected' : ''}>HTTP OCR Bridge / Plate Recognizer API</option>
            </select>
          </div>
          <div class="field">
            <label for="anprCamName">Default Gate / Camera Name</label>
            <input id="anprCamName" maxlength="50" value="${esc(cfg.cameraName)}" placeholder="Entry Gate 1">
          </div>
          <div class="field">
            <label for="anprMinConf">Minimum Confidence Threshold (%)</label>
            <input id="anprMinConf" type="number" min="0" max="100" step="1" value="${cfg.minConfidence}">
          </div>
          <div class="field">
            <label>Supabase Live Feed</label>
            <label class="service" style="margin-top:0">
              <input type="checkbox" id="anprCloudEnabled" ${cfg.cloudFeedEnabled ? 'checked' : ''}>
              <span>Subscribe to <code>anpr_events</code> table</span>
            </label>
          </div>
        </div>

        <div class="two">
          <div class="field">
            <label for="anprEndpointUrl">HTTP OCR Endpoint URL (Optional)</label>
            <input id="anprEndpointUrl" type="url" value="${esc(cfg.endpointUrl)}" placeholder="https://api.platerecognizer.com/v1/plate-reader/">
          </div>
          <div class="field">
            <label for="anprApiKey">OCR API Token / Bearer Key (Optional)</label>
            <input id="anprApiKey" type="password" value="${esc(cfg.apiKey)}" placeholder="Token...">
          </div>
        </div>

        <div class="notice info" style="font-size:12px">
          <b>Hardware Webhook Endpoint:</b> Once you run <code>supabase_upgrade.sql</code>, your ANPR camera/NVR gateway can POST detections directly to:<br>
          <code>${esc(webhookExample)}</code> with JSON <code>{"plate_number":"KDA 123A","confidence":96.4,"camera_name":"Entry Gate 1"}</code>.
        </div>

        <div class="actions" style="justify-content:flex-end">
          <button type="button" class="light" data-action="close-modal">Cancel</button>
          <button type="submit" class="btn">Save ANPR settings</button>
        </div>
      </form>
    </div>
  `;

  $('anprCfgForm').addEventListener('submit', async e => {
    e.preventDefault();
    const updated = {
      mode: $('anprMode').value,
      cameraName: $('anprCamName').value.trim() || 'Entry Gate 1',
      minConfidence: Math.min(100, Math.max(0, Number($('anprMinConf').value) || 75)),
      cloudFeedEnabled: $('anprCloudEnabled').checked,
      endpointUrl: $('anprEndpointUrl').value.trim(),
      apiKey: $('anprApiKey').value.trim()
    };
    saveAnprConfig(updated);
    closeModal();
    await initAnprIntegration();
    toast('ANPR settings saved.');
  });
}

$('anprCaptureBtn')?.addEventListener('click', openAnprCameraModal);
$('plateScanBtn')?.addEventListener('click', openAnprCameraModal);
$('anprSimulateBtn')?.addEventListener('click', simulateAnprDetection);
$('anprConfigBtn')?.addEventListener('click', openAnprSettingsModal);

// ---------- RENDER ALL ----------
function renderAll() {
  renderDashboard();
  renderServiceChoices();
  renderVehicles();
  renderCustomers();
  renderServices();
  renderReports();
  renderStaff();
  renderShiftsAndCommissions();
  renderAnprPanel();
}

boot().catch(err => {
  console.error(err);
  $('loginView').classList.remove('hidden');
  $('loginError').textContent = err.message || 'Unable to connect to Supabase.';
  $('loginError').classList.remove('hidden');
});
