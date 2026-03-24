const BASE_URL = 'http://localhost:3000';

// ── App State ─────────────────────────────────────────────────────────────────

const state = {
  userType: 'new',      // 'new' | 'existing'
  passengerId: null,
  fullName: null,
  phone: null,
  email: null,
  passengerIdValid: null,  // null = unchecked, true = valid, false = invalid
  fromStationId: null,
  fromStationName: null,
  toStationId: null,
  toStationName: null,
  ticketId: null,
  fare: null,
};

let currentStep = 1;

// ── Utility ───────────────────────────────────────────────────────────────────

function showError(id, msg) {
  const el = document.getElementById(id);
  el.textContent = msg;
  el.classList.add('visible');
}

function clearError(id) {
  const el = document.getElementById(id);
  el.textContent = '';
  el.classList.remove('visible');
}

function showLoading(id, show) {
  const el = document.getElementById(id);
  el.classList.toggle('hidden', !show);
}

async function apiFetch(path, options = {}) {
  const res = await fetch(BASE_URL + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { message: text }; }
  if (!res.ok) {
    const errMsg = json.message || json.error || JSON.stringify(json);
    throw new Error(errMsg);
  }
  return json;
}

// ── Progress bar ──────────────────────────────────────────────────────────────

function updateProgress(step) {
  const dots  = document.querySelectorAll('.progress-step');
  const lines = document.querySelectorAll('.progress-line');

  dots.forEach((el, i) => {
    el.classList.remove('active', 'done');
    if (i + 1 === step) el.classList.add('active');
    else if (i + 1 < step) el.classList.add('done');
  });

  lines.forEach((el, i) => {
    el.classList.toggle('done', i + 1 < step);
  });
}

// ── Step Navigation ───────────────────────────────────────────────────────────

function goToStep(n) {
  document.getElementById(`step-${currentStep}`).classList.remove('active');
  currentStep = n;
  document.getElementById(`step-${currentStep}`).classList.add('active');
  updateProgress(currentStep);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ── Step 1 ────────────────────────────────────────────────────────────────────

function selectUserType(type) {
  state.userType = type;

  document.getElementById('btn-new-user').classList.toggle('active', type === 'new');
  document.getElementById('btn-existing-user').classList.toggle('active', type === 'existing');
  document.getElementById('new-user-info').classList.toggle('hidden', type !== 'new');
  document.getElementById('existing-user-input').classList.toggle('hidden', type !== 'existing');
  clearError('step1-error');

  // Clear new-user fields when switching away
  if (type !== 'new') {
    document.getElementById('new-full-name').value = '';
    document.getElementById('new-phone').value     = '';
    document.getElementById('new-email').value     = '';
  }
}

function generatePassengerId() {
  // Random 4-digit passenger ID
  return Math.floor(1000 + Math.random() * 9000);
}

// ── Passenger ID Real-Time Validation ────────────────────────────────────────

function onPidInput() {
  // Clear stale validation result whenever the user edits the field
  state.passengerIdValid = null;
  const msg = document.getElementById('pid-validation-msg');
  msg.textContent = '';
  msg.className = 'pid-msg';
  clearError('step1-error');
}

async function validatePassengerId() {
  const input = document.getElementById('existing-passenger-id');
  const val   = parseInt(input.value);
  const msg   = document.getElementById('pid-validation-msg');

  // Nothing entered — hide message, reset flag
  if (!val || val < 1) {
    state.passengerIdValid = null;
    msg.textContent = '';
    msg.className = 'pid-msg';
    return;
  }

  msg.textContent = 'Checking…';
  msg.className = 'pid-msg pid-checking';

  try {
    await apiFetch(`/api/passengers/${val}`);
    state.passengerIdValid = true;
    msg.textContent = '✓ Passenger ID valid';
    msg.className = 'pid-msg pid-valid';
  } catch {
    state.passengerIdValid = false;
    msg.textContent = '✕ Passenger ID not found';
    msg.className = 'pid-msg pid-invalid';
  }
}

async function goToStep2() {
  clearError('step1-error');

  if (state.userType === 'new') {
    const name = document.getElementById('new-full-name').value.trim();
    if (!name) {
      showError('step1-error', 'Please enter your full name.');
      return;
    }
    state.fullName = name;
    state.phone    = document.getElementById('new-phone').value.trim() || null;
    state.email    = document.getElementById('new-email').value.trim() || null;
    goToStep(2);
  } else {
    const val = parseInt(document.getElementById('existing-passenger-id').value);
    if (!val || val < 1) {
      showError('step1-error', 'Please enter a valid Passenger ID.');
      return;
    }
    // If validation was never run (user skipped blur), run it now and block
    if (state.passengerIdValid === null) {
      showError('step1-error', 'Please wait — validating Passenger ID…');
      await validatePassengerId();
    }
    if (state.passengerIdValid === false) {
      showError('step1-error', 'Passenger ID not found. Please check and try again.');
      return;
    }
    state.passengerId = val;
    state.fullName    = null;
    state.phone       = null;
    state.email       = null;
    goToStep(2);
  }
}

// ── Step 2 ────────────────────────────────────────────────────────────────────

async function loadStations() {
  try {
    const stations = await apiFetch('/stations');
    const fromSel = document.getElementById('from-station');
    const toSel   = document.getElementById('to-station');

    fromSel.innerHTML = '<option value="">-- Select Station --</option>';
    toSel.innerHTML   = '<option value="">-- Select Station --</option>';

    stations.forEach(s => {
      const id   = s.id   ?? s.station_id   ?? s;
      const name = s.name ?? s.station_name ?? `Station ${id}`;
      fromSel.appendChild(new Option(name, id));
      toSel.appendChild(new Option(name, id));
    });
  } catch (err) {
    console.error('Failed to load stations:', err);
    const placeholder = '<option value="">-- Failed to load --</option>';
    document.getElementById('from-station').innerHTML = placeholder;
    document.getElementById('to-station').innerHTML   = placeholder;
  }
}

function goToStep3() {
  clearError('step2-error');

  const fromSel = document.getElementById('from-station');
  const toSel   = document.getElementById('to-station');
  const fromId  = parseInt(fromSel.value);
  const toId    = parseInt(toSel.value);

  if (!fromId) {
    showError('step2-error', 'Please select a From station.');
    return;
  }
  if (!toId) {
    showError('step2-error', 'Please select a To station.');
    return;
  }
  if (fromId === toId) {
    showError('step2-error', 'From and To stations cannot be the same.');
    return;
  }

  state.fromStationId   = fromId;
  state.fromStationName = fromSel.options[fromSel.selectedIndex].text;
  state.toStationId     = toId;
  state.toStationName   = toSel.options[toSel.selectedIndex].text;

  // Populate preview
  document.getElementById('preview-pid').textContent  = state.passengerId;
  document.getElementById('preview-from').textContent = state.fromStationName;
  document.getElementById('preview-to').textContent   = state.toStationName;

  goToStep(3);
}

// ── Step 3 ────────────────────────────────────────────────────────────────────

async function confirmTicket() {
  clearError('step3-error');
  const btn = document.getElementById('btn-confirm');

  btn.disabled = true;
  showLoading('step3-loading', true);

  try {
    const body = {
      passenger_id:  state.passengerId,
      entry_station: state.fromStationId,
      exit_station:  state.toStationId,
    };
    if (state.fullName)  body.full_name     = state.fullName;
    if (state.phone)     body.phone_number  = state.phone;
    if (state.email)     body.email         = state.email;

    const data = await apiFetch('/api/tickets/issue', {
      method: 'POST',
      body: JSON.stringify(body),
    });

    // Accept various response shapes
    state.ticketId = data.ticket_id ?? data.ticketId ?? data.id ?? data.ticket?.id ?? null;
    state.fare     = data.fare      ?? data.amount   ?? data.ticket?.fare ?? null;
    state.line = data.line;
    state.arrivalTime = data.arrival_time;

    // Populate payment step
    document.getElementById('pay-ticket-id').textContent =
      state.ticketId !== null ? state.ticketId : '(see backend)';

    document.getElementById('ticket-fare').textContent = "₹" + state.fare;
    document.getElementById('ticket-line').textContent = state.line;
    document.getElementById('ticket-time').textContent = state.arrivalTime;

    goToStep(4);
  } catch (err) {
    showError('step3-error', `Failed to issue ticket: ${err.message}`);
  } finally {
    btn.disabled = false;
    showLoading('step3-loading', false);
  }
}

// ── Step 4 ────────────────────────────────────────────────────────────────────

async function payNow() {
  clearError('step4-error');
  const btn = document.getElementById('btn-pay');

  if (state.ticketId === null) {
    showError('step4-error', 'No ticket ID available. Please go back and re-issue the ticket.');
    return;
  }

  btn.disabled = true;
  showLoading('step4-loading', true);

  try {
    const data = await apiFetch('/api/tickets/pay', {
      method: 'POST',
      body: JSON.stringify({
        ticket_id:      state.ticketId,
        payment_method: 'CARD',
      }),
    });

    // Update fare from pay response if available
    if (data.fare || data.amount) {
      state.fare = data.fare ?? data.amount;
    }

    populateTicket();
    goToStep(5);
  } catch (err) {
    showError('step4-error', `Payment failed: ${err.message}`);
  } finally {
    btn.disabled = false;
    showLoading('step4-loading', false);
  }
}

// ── Step 5 ────────────────────────────────────────────────────────────────────

function populateTicket() {
  document.getElementById('ticket-from').textContent = state.fromStationName;
  document.getElementById('ticket-to').textContent   = state.toStationName;
  document.getElementById('ticket-id').textContent   = state.ticketId ?? '—';
  document.getElementById('ticket-pid').textContent  = state.passengerId;

  document.getElementById('ticket-fare').textContent =
    state.fare != null ? `₹${state.fare}` : '—';

  document.getElementById('ticket-time').textContent =
    state.arrivalTime || '—';

  // 🔥 ADD THIS
  document.getElementById('ticket-line').textContent =
    state.line || '—';
}

// ── Reset ─────────────────────────────────────────────────────────────────────

function resetFlow() {
  Object.assign(state, {
    userType: 'new',
    passengerId: generatePassengerId(),
    fullName: null, phone: null, email: null,
    fromStationId: null, fromStationName: null,
    toStationId: null,   toStationName: null,
    ticketId: null,
    fare: null,
  });

  document.getElementById('generated-id').textContent = state.passengerId;
  selectUserType('new');
  clearError('step1-error');
  clearError('step2-error');
  clearError('step3-error');
  clearError('step4-error');
  document.getElementById('existing-passenger-id').value = '';
  document.getElementById('new-full-name').value         = '';
  document.getElementById('new-phone').value             = '';
  document.getElementById('new-email').value             = '';
  document.getElementById('from-station').value = '';
  document.getElementById('to-station').value   = '';

  goToStep(1);
}

// ── Cancel Ticket ─────────────────────────────────────────────────────────────

async function cancelTicket() {
  if (state.ticketId === null) {
    alert('No active ticket to cancel.');
    return;
  }

  const confirmed = confirm(`Cancel ticket #${state.ticketId}? This cannot be undone.`);
  if (!confirmed) return;

  const btn = document.getElementById('btn-cancel');
  btn.disabled = true;
  btn.textContent = 'Cancelling…';

  try {
    await apiFetch('/api/tickets/cancel', {
      method: 'POST',
      body: JSON.stringify({ ticket_id: state.ticketId }),
    });
    alert(`Ticket #${state.ticketId} has been cancelled successfully.`);
    resetFlow();
  } catch (err) {
    alert(`Failed to cancel ticket: ${err.message}`);
    btn.disabled = false;
    btn.textContent = '✕ Cancel Ticket';
  }
}

// ── Init ──────────────────────────────────────────────────────────────────────

state.passengerId = generatePassengerId();
document.getElementById('generated-id').textContent = state.passengerId;
selectUserType('new');
loadStations();
updateProgress(1);
