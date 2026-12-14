(() => {
  'use strict';

  const STORAGE_KEY = 'nhip-lam-v1';
  const $ = (selector) => document.querySelector(selector);
  const state = loadState();
  let selectedPersonId = state.people.find((person) => !person.archived)?.id || '';
  let reportPersonId = 'all';
  let reportMode = 'week';
  let periodOffset = 0;
  let editingPersonId = null;
  let editingSessionId = null;
  let toastTimer;
  let lastAttendanceAction = 0;

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return {
        people: Array.isArray(saved.people) ? saved.people : [],
        sessions: Array.isArray(saved.sessions) ? saved.sessions : []
      };
    } catch {
      return { people: [], sessions: [] };
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch {
      toast('Không lưu được dữ liệu. Hãy kiểm tra bộ nhớ trình duyệt.');
      return false;
    }
  }

  function uid() {
    return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function localDateKey(date) {
    const d = new Date(date);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function fromDateKey(key) {
    const [year, month, day] = key.split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  function timeText(value) {
    return new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value));
  }

  function dateText(value, options = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) {
    return new Intl.DateTimeFormat('vi-VN', options).format(new Date(value));
  }

  function shiftOf(date) {
    return new Date(date).getHours() < 12 ? 'morning' : 'afternoon';
  }

  function shiftLabel(shift) {
    return shift === 'morning' ? 'Ca sáng' : 'Ca chiều';
  }

  function personName(id) {
    return state.people.find((person) => person.id === id)?.name || 'Nhân sự đã xóa';
  }

  function activeSession(id) {
    return state.sessions.find((session) => session.personId === id && !session.outAt);
  }

  function sessionMs(session, now = new Date()) {
    return Math.max(0, new Date(session.outAt || now).getTime() - new Date(session.inAt).getTime());
  }

  function workMs(session, now = new Date()) {
    const start = new Date(session.inAt).getTime();
    const end = new Date(session.outAt || now).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
    const day = new Date(start);
    day.setHours(0, 0, 0, 0);
    let total = 0;
    while (day.getTime() < end) {
      for (const [fromHour, fromMinute, toHour, toMinute] of [[8, 0, 12, 0], [13, 30, 17, 30]]) {
        const windowStart = new Date(day);
        const windowEnd = new Date(day);
        windowStart.setHours(fromHour, fromMinute, 0, 0);
        windowEnd.setHours(toHour, toMinute, 0, 0);
        total += Math.max(0, Math.min(end, windowEnd.getTime()) - Math.max(start, windowStart.getTime()));
      }
      day.setDate(day.getDate() + 1);
    }
    return total;
  }

  function durationText(ms) {
    const minutes = Math.floor(ms / 60000);
    return `${Math.floor(minutes / 60)} giờ ${String(minutes % 60).padStart(2, '0')} phút`;
  }

  function shortDuration(ms) {
    return `${(ms / 3600000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}`;
  }

  function initials(name) {
    return name.trim().split(/\s+/).slice(-2).map((part) => part[0]?.toUpperCase() || '').join('');
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  }

  function toast(message) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3300);
  }

  function renderClock() {
    const now = new Date();
    const clock = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(now);
    $('#header-clock').textContent = clock;
    $('#main-clock').textContent = clock;
    $('#clock-date').textContent = dateText(now);
    $('#current-shift').textContent = shiftLabel(shiftOf(now));
    $('#today-label').textContent = dateText(now);
  }

  function renderSelectors() {
    const activePeople = state.people.filter((person) => !person.archived);
    if (!activePeople.some((person) => person.id === selectedPersonId)) selectedPersonId = activePeople[0]?.id || '';
    $('#employee-choices').innerHTML = activePeople.length
      ? activePeople.map((person) => `<label class="employee-choice"><input type="radio" name="attendance-person" value="${escapeHtml(person.id)}" ${person.id === selectedPersonId ? 'checked' : ''}><span>${escapeHtml(person.name)}</span></label>`).join('')
      : '<div class="empty-mini">Chưa có nhân sự.</div>';
    const backdatePersonId = $('#backdate-dialog').open ? $('#backdate-person').value : selectedPersonId;
    $('#backdate-person').innerHTML = activePeople.map((person) => `<option value="${escapeHtml(person.id)}">${escapeHtml(person.name)}</option>`).join('');
    $('#backdate-person').value = activePeople.some((person) => person.id === backdatePersonId) ? backdatePersonId : selectedPersonId;

    const reportPeople = state.people.filter((person) => !person.archived);
    $('#report-person').innerHTML = '<option value="all">Tất cả nhân sự</option>' + reportPeople.map((person) => `<option value="${escapeHtml(person.id)}">${escapeHtml(person.name)}</option>`).join('');
    if (!reportPeople.some((person) => person.id === reportPersonId)) reportPersonId = 'all';
    $('#report-person').value = reportPersonId;
  }

  function renderDashboard() {
    const now = new Date();
    const todayKey = localDateKey(now);
    const activePeople = state.people.filter((person) => !person.archived);
    const visibleIds = new Set(activePeople.map((person) => person.id));
    const todaySessions = state.sessions.filter((session) => visibleIds.has(session.personId) && localDateKey(session.inAt) === todayKey);
    const todayEvents = state.sessions.filter((session) => visibleIds.has(session.personId)).flatMap((session) => [
      ...(localDateKey(session.inAt) === todayKey ? [{ personId: session.personId, shift: session.shift, type: 'in', at: session.inAt }] : []),
      ...(session.outAt && localDateKey(session.outAt) === todayKey ? [{ personId: session.personId, shift: session.shift, type: 'out', at: session.outAt }] : [])
    ]).sort((a, b) => new Date(b.at) - new Date(a.at));
    $('#stat-people').textContent = activePeople.length;
    $('#stat-working').textContent = activePeople.filter((person) => activeSession(person.id)).length;
    $('#stat-hours').innerHTML = `${shortDuration(todaySessions.reduce((sum, session) => sum + workMs(session, now), 0))}<span class="stat-unit"> giờ</span>`;
    $('#today-count').textContent = `${todayEvents.length} sự kiện`;

    const selected = selectedPersonId ? activeSession(selectedPersonId) : null;
    const attendanceButton = $('#attendance-button');
    attendanceButton.disabled = !selectedPersonId;
    $('#open-backdate').disabled = !selectedPersonId;
    attendanceButton.classList.toggle('button-primary', !selected);
    attendanceButton.classList.toggle('button-dark', !!selected);
    attendanceButton.innerHTML = selected
      ? '<span class="action-arrow">↘</span> Ra về'
      : '<span class="action-arrow">↗</span> Vào làm';
    if (!selectedPersonId) {
      $('#employee-status').textContent = 'Thêm nhân sự để bắt đầu chấm công.';
    } else if (selected) {
      $('#employee-status').innerHTML = `Đang làm việc từ <strong>&nbsp;${timeText(selected.inAt)} · ${shiftLabel(selected.shift)}&nbsp;</strong>`;
    } else {
      $('#employee-status').textContent = 'Chưa vào làm. Sẵn sàng ghi nhận giờ vào.';
    }

    $('#today-list').innerHTML = todayEvents.length
      ? todayEvents.map((entry) => {
        const name = personName(entry.personId);
        const label = entry.type === 'in' ? 'Vào' : 'Ra';
        return `<div class="activity-row"><div class="activity-person"><span class="avatar">${escapeHtml(initials(name))}</span><div><strong>${escapeHtml(name)}</strong><small>${shiftLabel(entry.shift)}</small></div></div><span class="activity-time"><span class="event-badge ${entry.type}">${label}</span> <strong>${timeText(entry.at)}</strong></span></div>`;
      }).join('')
      : '<div class="empty-mini"><span class="empty-symbol">◷</span>Chưa có lượt chấm công hôm nay.<br>Chọn nhân sự và nhấn “Vào làm” để bắt đầu.</div>';
  }

  function periodBounds() {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (reportMode === 'week') {
      start.setDate(start.getDate() - ((start.getDay() + 6) % 7) + periodOffset * 7);
      const end = new Date(start);
      end.setDate(end.getDate() + 7);
      return { start, end, label: `${dateText(start, { day: '2-digit', month: '2-digit' })} – ${dateText(new Date(end.getTime() - 1), { day: '2-digit', month: '2-digit', year: 'numeric' })}` };
    }
    start.setDate(1);
    start.setMonth(start.getMonth() + periodOffset);
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
    return { start, end, label: `Tháng ${start.getMonth() + 1}/${start.getFullYear()}` };
  }

  function reportRows() {
    const { start, end } = periodBounds();
    return state.sessions.filter((session) => {
      const date = new Date(session.inAt);
      return date >= start && date < end && state.people.some((person) => person.id === session.personId && !person.archived) && (reportPersonId === 'all' || session.personId === reportPersonId);
    }).sort((a, b) => new Date(b.inAt) - new Date(a.inAt));
  }

  function groupedReportRows(sessions, now = new Date()) {
    const byShift = new Map();
    const byDay = new Map();
    for (const session of sessions) {
      const dayKey = localDateKey(session.inAt);
      const dayPersonKey = `${dayKey}|${session.personId}`;
      const shiftKey = `${dayPersonKey}|${session.shift}`;
      const duration = sessionMs(session, now);
      const workDuration = workMs(session, now);
      byDay.set(dayPersonKey, (byDay.get(dayPersonKey) || 0) + workDuration);
      const row = byShift.get(shiftKey) || {
        dayKey, personId: session.personId, shift: session.shift,
        inAt: session.inAt, outAt: session.outAt, duration: 0, workDuration: 0, count: 0, open: false
      };
      if (new Date(session.inAt) < new Date(row.inAt)) row.inAt = session.inAt;
      if (session.outAt && (!row.outAt || new Date(session.outAt) > new Date(row.outAt))) row.outAt = session.outAt;
      row.open ||= !session.outAt;
      row.duration += duration;
      row.workDuration += workDuration;
      row.count++;
      byShift.set(shiftKey, row);
    }
    return [...byShift.values()].map((row) => ({ ...row, dayTotal: byDay.get(`${row.dayKey}|${row.personId}`) }))
      .sort((a, b) => b.dayKey.localeCompare(a.dayKey) || personName(a.personId).localeCompare(personName(b.personId), 'vi') || (a.shift === 'morning' ? -1 : 1));
  }

  function renderReport() {
    const { label } = periodBounds();
    const sessions = reportRows();
    const now = new Date();
    const rows = groupedReportRows(sessions, now);
    $('#period-label').textContent = label;
    $('#week-button').classList.toggle('selected', reportMode === 'week');
    $('#month-button').classList.toggle('selected', reportMode === 'month');
    $('#week-button').setAttribute('aria-pressed', reportMode === 'week');
    $('#month-button').setAttribute('aria-pressed', reportMode === 'month');
    $('#report-hours').textContent = durationText(sessions.reduce((sum, session) => sum + workMs(session, now), 0));
    $('#report-sessions').textContent = `${sessions.length} lượt`;
    $('#report-body').innerHTML = rows.map((row) => {
      const date = dateText(row.inAt, { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
      const shiftClass = row.shift === 'afternoon' ? ' afternoon' : '';
      const shift = `${shiftLabel(row.shift)}${row.count > 1 ? ` · ${row.count} lượt` : ''}`;
      return `<tr><td>${escapeHtml(date)}</td><td>${escapeHtml(personName(row.personId))}</td><td><span class="shift-chip${shiftClass}">${shift}</span></td><td>${timeText(row.inAt)}</td><td class="${row.open ? 'td-muted' : ''}">${row.open ? 'Đang làm' : timeText(row.outAt)}</td><td>${durationText(row.duration)}</td><td>${durationText(row.dayTotal)}</td></tr>`;
    }).join('');
    $('#report-empty').classList.toggle('hidden', rows.length > 0);
    $('#export-csv-button').disabled = rows.length === 0;
  }

  function renderPeople() {
    const people = state.people.filter((person) => !person.archived);
    const todayKey = localDateKey(new Date());
    $('#people-count-label').textContent = `${people.length} nhân sự`;
    $('#people-body').innerHTML = people.map((person) => {
      const working = !!activeSession(person.id);
      const hours = state.sessions.filter((session) => session.personId === person.id && localDateKey(session.inAt) === todayKey).reduce((sum, session) => sum + workMs(session), 0);
      return `<tr><td><div class="person-cell"><span class="avatar">${escapeHtml(initials(person.name))}</span><div><strong>${escapeHtml(person.name)}</strong><small>Nhân sự</small></div></div></td><td><span class="status-pill${working ? ' working' : ''}">${working ? 'Đang làm việc' : 'Chưa vào làm'}</span></td><td>${durationText(hours)}</td><td><div class="row-actions"><button type="button" data-edit="${escapeHtml(person.id)}">Sửa</button><button type="button" class="delete" data-delete="${escapeHtml(person.id)}">Xóa</button></div></td></tr>`;
    }).join('');
    $('#people-empty').classList.toggle('hidden', people.length > 0);
  }

  function renderAll() {
    renderClock();
    renderSelectors();
    renderDashboard();
    renderReport();
    renderPeople();
  }

  function showView(view) {
    const names = { dashboard: 'Tổng quan', report: 'Báo cáo', people: 'Nhân sự' };
    if (!names[view]) view = 'dashboard';
    for (const name of Object.keys(names)) {
      $(`#${name}-view`).classList.toggle('hidden', view !== name);
      document.querySelector(`[data-view-link="${name}"]`).classList.toggle('active', view === name);
    }
    $('#breadcrumb-current').textContent = names[view];
    if (view === 'report') renderReport();
    if (view === 'people') renderPeople();
  }

  function checkIn() {
    if (!selectedPersonId) return toast('Hãy thêm hoặc chọn nhân sự.');
    if (activeSession(selectedPersonId)) return toast('Nhân sự này đã vào làm. Hãy ghi giờ ra trước.');
    const now = new Date();
    state.sessions.push({ id: uid(), personId: selectedPersonId, inAt: now.toISOString(), outAt: null, shift: shiftOf(now) });
    saveState();
    renderAll();
    toast(`Đã ghi giờ vào lúc ${timeText(now)}.`);
  }

  function checkOut() {
    if (!selectedPersonId) return toast('Hãy chọn nhân sự.');
    const session = activeSession(selectedPersonId);
    if (!session) return toast('Chưa có giờ vào để ghi giờ ra.');
    const now = new Date();
    session.outAt = now.toISOString();
    saveState();
    renderAll();
    toast(`Đã ghi giờ ra lúc ${timeText(now)}.`);
  }

  function openPersonDialog(id = null) {
    editingPersonId = id;
    $('#dialog-title').textContent = id ? 'Sửa nhân sự' : 'Thêm nhân sự';
    $('#person-name').value = id ? personName(id) : '';
    $('#person-dialog').showModal();
    $('#person-name').focus();
  }

  function savePerson(event) {
    event.preventDefault();
    const name = $('#person-name').value.trim().replace(/\s+/g, ' ');
    if (!name) return;
    if (editingPersonId) {
      const person = state.people.find((item) => item.id === editingPersonId);
      if (person) person.name = name;
      toast('Đã cập nhật nhân sự.');
    } else {
      const person = { id: uid(), name, archived: false };
      state.people.push(person);
      selectedPersonId = person.id;
      toast('Đã thêm nhân sự.');
    }
    saveState();
    $('#person-dialog').close();
    renderAll();
  }

  function deletePerson(id) {
    const person = state.people.find((item) => item.id === id);
    if (!person) return;
    if (activeSession(id)) return toast('Hãy ghi giờ ra trước khi xóa nhân sự.');
    if (!confirm(`Ẩn ${person.name} khỏi danh sách, Hôm nay và báo cáo? Lịch sử vẫn nằm trong bản sao lưu.`)) return;
    person.archived = true;
    saveState();
    renderAll();
    toast('Đã xóa nhân sự khỏi danh sách.');
  }

  function renderBackdateHistory() {
    const personId = $('#backdate-person').value;
    const dayKey = $('#backdate-date').value;
    const sessions = state.sessions.filter((session) => session.personId === personId && localDateKey(session.inAt) === dayKey && session.outAt)
      .sort((a, b) => new Date(a.inAt) - new Date(b.inAt));
    $('#backdate-existing').innerHTML = sessions.length
      ? sessions.map((session) => `<div class="backdate-entry"><span>${timeText(session.inAt)}–${timeText(session.outAt)} · ${durationText(workMs(session))}</span><button type="button" data-backdate-edit="${escapeHtml(session.id)}">Sửa</button><button type="button" data-backdate-delete="${escapeHtml(session.id)}">Xóa</button></div>`).join('')
      : '<p>Chưa có lượt nào.</p>';
  }

  function resetBackdateForm() {
    editingSessionId = null;
    $('#backdate-title').textContent = 'Chấm bù ngày trước';
    $('#save-backdate').textContent = 'Lưu chấm công';
    $('#backdate-in').value = '08:00';
    $('#backdate-out').value = '17:30';
  }

  function openBackdateDialog() {
    if (!selectedPersonId) return toast('Hãy thêm nhân sự trước.');
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    resetBackdateForm();
    $('#backdate-date').max = localDateKey(yesterday);
    $('#backdate-date').value = localDateKey(yesterday);
    $('#backdate-person').value = selectedPersonId;
    renderBackdateHistory();
    $('#backdate-dialog').showModal();
  }

  function saveBackdate(event) {
    event.preventDefault();
    const personId = $('#backdate-person').value;
    const dayKey = $('#backdate-date').value;
    const start = new Date(`${dayKey}T${$('#backdate-in').value}:00`);
    const end = new Date(`${dayKey}T${$('#backdate-out').value}:00`);
    if (!state.people.some((person) => person.id === personId && !person.archived)) return toast('Hãy chọn nhân sự đang quản lý.');
    if (!dayKey || dayKey >= localDateKey(new Date()) || localDateKey(start) !== dayKey || localDateKey(end) !== dayKey) return toast('Chỉ chấm bù cho ngày trước hôm nay.');
    if (!(start < end)) return toast('Giờ ra phải sau giờ vào trong cùng ngày.');
    const overlap = state.sessions.some((session) => session.personId === personId && session.id !== editingSessionId && start < new Date(session.outAt || 8640000000000000) && end > new Date(session.inAt));
    if (overlap) return toast('Khoảng giờ này trùng với lượt chấm công đã có.');
    const original = editingSessionId ? state.sessions.find((session) => session.id === editingSessionId) : null;
    if (editingSessionId && (!original || !original.outAt || original.personId !== personId || localDateKey(original.inAt) !== dayKey)) return toast('Không tìm thấy lượt cần sửa.');
    const record = original || { id: uid(), personId };
    record.inAt = start.toISOString();
    record.outAt = end.toISOString();
    record.shift = shiftOf(start);
    if (!original) state.sessions.push(record);
    if (!saveState()) return;
    resetBackdateForm();
    renderBackdateHistory();
    renderAll();
    toast(original ? 'Đã sửa lượt chấm công.' : 'Đã chấm bù ngày trước.');
  }

  function handleBackdateHistory(event) {
    const edit = event.target.closest('[data-backdate-edit]');
    const remove = event.target.closest('[data-backdate-delete]');
    if (edit) {
      const session = state.sessions.find((item) => item.id === edit.dataset.backdateEdit);
      if (!session) return;
      editingSessionId = session.id;
      $('#backdate-title').textContent = 'Sửa giờ chấm công';
      $('#save-backdate').textContent = 'Lưu thay đổi';
      $('#backdate-in').value = timeText(session.inAt);
      $('#backdate-out').value = timeText(session.outAt);
      $('#backdate-in').focus();
    }
    if (remove) {
      const session = state.sessions.find((item) => item.id === remove.dataset.backdateDelete);
      if (!session || !confirm(`Xóa lượt ${timeText(session.inAt)}–${timeText(session.outAt)}?`)) return;
      state.sessions = state.sessions.filter((item) => item.id !== session.id);
      if (!saveState()) return;
      resetBackdateForm();
      renderBackdateHistory();
      renderAll();
      toast('Đã xóa lượt chấm công.');
    }
  }

  function exportCsv() {
    const sessions = reportRows();
    if (!sessions.length) return;
    const csvCell = (value) => {
      const text = String(value);
      const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const days = new Map();
    for (const session of sessions) {
      const key = `${localDateKey(session.inAt)}|${session.personId}`;
      if (!days.has(key)) days.set(key, { dayKey: localDateKey(session.inAt), personId: session.personId, all: [] });
      const day = days.get(key);
      day.all.push(session);
    }
    const period = periodBounds();
    const hours = (ms) => (Math.floor(ms / 60000) / 60).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const data = [
      ['BÁO CÁO CHẤM CÔNG'],
      ['Kỳ', `${localDateKey(period.start)} đến ${localDateKey(new Date(period.end.getTime() - 1))}`],
      ['Nhân sự', reportPersonId === 'all' ? 'Tất cả nhân sự' : personName(reportPersonId)],
      [],
      ['Ngày', 'Nhân sự', 'Vào sáng', 'Ra sáng', 'Vào chiều', 'Ra chiều', 'Số lượt', 'Có mặt (giờ)', 'Giờ công (giờ)', 'Trạng thái'],
      ...[...days.values()].sort((a, b) => a.dayKey.localeCompare(b.dayKey) || personName(a.personId).localeCompare(personName(b.personId), 'vi')).map((day) => {
        const eventTime = (type, morning) => {
          const values = day.all.map((item) => item[type]).filter(Boolean).filter((value) => (new Date(value).getHours() < 12) === morning);
          return values.length ? timeText(type === 'inAt' ? values.reduce((a, b) => new Date(a) < new Date(b) ? a : b) : values.reduce((a, b) => new Date(a) > new Date(b) ? a : b)) : '';
        };
        return [day.dayKey, personName(day.personId), eventTime('inAt', true), eventTime('outAt', true), eventTime('inAt', false), eventTime('outAt', false), day.all.length,
          hours(day.all.reduce((sum, item) => sum + sessionMs(item), 0)), hours(day.all.reduce((sum, item) => sum + workMs(item), 0)), day.all.some((item) => !item.outAt) ? 'Đang làm' : 'Đã hoàn tất'];
      })
    ];
    data.push([], ['TỔNG CỘNG', '', '', '', '', '', sessions.length, hours(sessions.reduce((sum, item) => sum + sessionMs(item), 0)), hours(sessions.reduce((sum, item) => sum + workMs(item), 0))]);
    const blob = new Blob(['\uFEFF', data.map((row) => row.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `bao-cao-cham-cong-${reportMode}-${localDateKey(period.start)}-${reportPersonId === 'all' ? 'tat-ca' : 'nhan-su'}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadFile(content, filename, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function backupData() {
    downloadFile(JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), people: state.people, sessions: state.sessions }, null, 2), `sao-luu-cham-cong-${localDateKey(new Date())}.json`, 'application/json');
  }

  async function restoreData(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data.people) || !Array.isArray(data.sessions) ||
          !data.people.every((person) => typeof person.id === 'string' && typeof person.name === 'string' && person.name.trim()) ||
          !data.sessions.every((session) => typeof session.id === 'string' && typeof session.personId === 'string' && !Number.isNaN(Date.parse(session.inAt)) && (session.outAt === null || !Number.isNaN(Date.parse(session.outAt))) && ['morning', 'afternoon'].includes(session.shift))) {
        throw new Error('invalid backup');
      }
      if (!confirm('Khôi phục sẽ thay thế toàn bộ dữ liệu hiện có trên trình duyệt này. Tiếp tục?')) return;
      state.people = data.people;
      state.sessions = data.sessions;
      selectedPersonId = '';
      reportPersonId = 'all';
      saveState();
      renderAll();
      toast('Đã khôi phục dữ liệu.');
    } catch {
      toast('Tệp sao lưu không hợp lệ.');
    }
  }

  $('#employee-choices').addEventListener('change', (event) => {
    if (!event.target.matches('input[name="attendance-person"]')) return;
    selectedPersonId = event.target.value;
    renderDashboard();
  });
  $('#report-person').addEventListener('change', (event) => { reportPersonId = event.target.value; renderReport(); });
  $('#attendance-button').addEventListener('click', () => {
    if (Date.now() - lastAttendanceAction < 2000) return toast('Đợi 2 giây trước khi chấm công tiếp.');
    lastAttendanceAction = Date.now();
    if (activeSession(selectedPersonId)) checkOut();
    else checkIn();
  });
  $('#open-add-person').addEventListener('click', () => openPersonDialog());
  $('#person-form').addEventListener('submit', savePerson);
  $('#close-dialog').addEventListener('click', () => $('#person-dialog').close());
  $('#cancel-dialog').addEventListener('click', () => $('#person-dialog').close());
  $('#open-backdate').addEventListener('click', openBackdateDialog);
  $('#backdate-form').addEventListener('submit', saveBackdate);
  $('#close-backdate').addEventListener('click', () => $('#backdate-dialog').close());
  $('#cancel-backdate').addEventListener('click', () => $('#backdate-dialog').close());
  $('#backdate-person').addEventListener('change', () => { resetBackdateForm(); renderBackdateHistory(); });
  $('#backdate-date').addEventListener('change', () => { resetBackdateForm(); renderBackdateHistory(); });
  $('#backdate-existing').addEventListener('click', handleBackdateHistory);
  $('#people-body').addEventListener('click', (event) => {
    const edit = event.target.closest('[data-edit]');
    const remove = event.target.closest('[data-delete]');
    if (edit) openPersonDialog(edit.dataset.edit);
    if (remove) deletePerson(remove.dataset.delete);
  });
  $('#week-button').addEventListener('click', () => { reportMode = 'week'; periodOffset = 0; renderReport(); });
  $('#month-button').addEventListener('click', () => { reportMode = 'month'; periodOffset = 0; renderReport(); });
  $('#previous-period').addEventListener('click', () => { periodOffset--; renderReport(); });
  $('#next-period').addEventListener('click', () => { periodOffset++; renderReport(); });
  $('#export-csv-button').addEventListener('click', exportCsv);
  $('#backup-button').addEventListener('click', backupData);
  $('#restore-button').addEventListener('click', () => $('#restore-file').click());
  $('#restore-file').addEventListener('change', restoreData);
  $('#dashboard-report-button').addEventListener('click', () => { location.hash = 'bao-cao'; });
  window.addEventListener('hashchange', () => showView(({ '#tong-quan': 'dashboard', '#bao-cao': 'report', '#nhan-su': 'people' })[location.hash]));
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return;
    const updated = loadState();
    state.people = updated.people;
    state.sessions = updated.sessions;
    renderAll();
  });

  renderAll();
  showView(({ '#tong-quan': 'dashboard', '#bao-cao': 'report', '#nhan-su': 'people' })[location.hash]);
  let lastMinute = new Date().getMinutes();
  setInterval(() => {
    renderClock();
    const minute = new Date().getMinutes();
    if (minute !== lastMinute) {
      lastMinute = minute;
      renderDashboard();
      if (!$('#report-view').classList.contains('hidden')) renderReport();
      if (!$('#people-view').classList.contains('hidden')) renderPeople();
    }
  }, 1000);
})();
