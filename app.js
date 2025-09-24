/***** CONFIG *****/
const API_BASE = 'http://localhost:8080/api';
const byId = (id) => document.getElementById(id);

/***** AUTH *****/
const Auth = {
  me(){ return localStorage.getItem('ps_user'); },
  token(){ return localStorage.getItem('ps_token'); },
  set(email, token){ localStorage.setItem('ps_user', email); token && localStorage.setItem('ps_token', token); },
  clear(){ localStorage.removeItem('ps_user'); localStorage.removeItem('ps_token'); },
  require(){ const u = this.me(); if(!u){ location.href='login.html'; } return u; },

  async register(name, email, password){
    const res = await fetch(`${API_BASE}/auth/register`, {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({name,email,password})
    });
    const data = await res.json().catch(()=> ({}));
    if(!res.ok) throw new Error(data.message || res.statusText);
    this.set(email, data.token);
    location.href = 'home.html';
  },

  async login(email, password){
    const res = await fetch(`${API_BASE}/auth/login`, {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({email,password})
    });
    const data = await res.json().catch(()=> ({}));
    if(!res.ok) throw new Error(data.message || res.statusText);
    this.set(email, data.token);
    location.href = 'home.html';
  },

  logout(){ this.clear(); location.href = 'login.html'; }
};
window.Auth = Auth;

/***** FETCH WRAPPER *****/
async function safeJson(res){ const t = await res.text(); try { return t ? JSON.parse(t) : null; } catch { return t; } }
function msgOf(res, data){ return typeof data === 'string' ? data : (data?.message || res.statusText || `${res.status}`); }

async function api(path, options = {}){
  const url = API_BASE + (path.startsWith('/') ? path : `/${path}`);
  const headers = { 'Content-Type':'application/json', ...(options.headers||{}) };
  const tok = Auth.token(); if (tok) headers.Authorization = 'Bearer ' + tok;
  try{
    const res = await fetch(url, { ...options, headers });
    const data = await safeJson(res);
    if(!res.ok) throw new Error(msgOf(res, data));
    return data;
  }catch(e){
    if (e instanceof TypeError) throw new Error('Network error (CORS or server down). Open DevTools → Network.');
    throw e;
  }
}

/***** UTILS *****/
function toIso(id){ const v = byId(id)?.value; return v ? new Date(v).toISOString() : null; }
function fmt(dt){ return dt ? new Date(dt).toLocaleString() : '-'; }
function setBusy(btn, busy){ if(!btn) return; btn.disabled=!!busy; btn.dataset.label ??= btn.textContent; btn.textContent = busy ? 'Please wait…' : btn.dataset.label; }

/***** SLOTS CRUD (Dashboard/Add Slot) *****/
async function loadSlots(){
  const tbody = byId('slots-tbody'); if(!tbody) return;
  const slots = await api('/slots');
  tbody.innerHTML = slots.map(s=>`
    <tr>
      <td>${s.id}</td>
      <td><input class="slot-location" data-id="${s.id}" value="${s.location}"></td>
      <td>
        <select class="slot-size" data-id="${s.id}">
          ${['Small','Medium','Large'].map(x=>`<option ${x===s.size?'selected':''}>${x}</option>`).join('')}
        </select>
      </td>
      <td><span class="badge">${s.available? 'Available':'Unavailable'}</span></td>
      <td><input class="slot-price" data-id="${s.id}" type="number" step="0.01" value="${s.price ?? 0}"></td>
      <td class="row-actions">
        <button onclick="updateSlot(${s.id})">Save</button>
        <button onclick="toggleAvailability(${s.id}, ${!s.available})">${s.available? 'Disable':'Enable'}</button>
        <button onclick="deleteSlot(${s.id})">Delete</button>
      </td>
    </tr>`).join('');
}
async function createSlotForm(ev){
  ev.preventDefault();
  const payload = {
    location: byId('new-location').value.trim(),
    size: byId('new-size').value,
    available: true,
    price: parseFloat(byId('new-price').value || '0')
  };
  await api('/slots', { method:'POST', body: JSON.stringify(payload) });
  ev.target.reset();
  await loadSlots();
}
async function updateSlot(id){
  const get = sel => document.querySelector(`${sel}[data-id="${id}"]`);
  const location = get('.slot-location').value.trim();
  const size = get('.slot-size').value;
  const price = parseFloat(get('.slot-price').value||'0');
  const current = await api(`/slots/${id}`);
  const payload = { ...current, location, size, price };
  await api(`/slots/${id}`, { method:'PUT', body: JSON.stringify(payload) });
  await loadSlots();
}
async function toggleAvailability(id, newVal){
  const s = await api(`/slots/${id}`);
  s.available = newVal;
  await api(`/slots/${id}`, { method:'PUT', body: JSON.stringify(s) });
  await loadSlots();
}
async function deleteSlot(id){
  if(!confirm('Delete this slot?')) return;
  await api(`/slots/${id}`, { method:'DELETE' });
  await loadSlots();
}
window.updateSlot = updateSlot;
window.toggleAvailability = toggleAvailability;
window.deleteSlot = deleteSlot;

/***** BOOKINGS *****/
/*async function loadSlotsForBooking(){
  const sel = byId('bk-slot'); if(!sel) return;
  const slots = await api('/slots');
  sel.innerHTML = slots.filter(s=>s.available!==false)
    .map(s => `<option value="${s.id}">${s.location} • ${s.size} • Rs.${s.price ?? 0}</option>`).join('');
}*/

/*meka aluth code eka meka delete karanna*/

async function loadSlotsForBooking(){
  const sel = byId('bk-slot'); if(!sel) return;
  // ✅ now only fetch available slots
  const slots = await api('/slots?onlyAvailable=true');
  sel.innerHTML = slots.map(s =>
    `<option value="${s.id}">${s.location} • ${s.size} • Rs.${s.price ?? 0}</option>`
  ).join('');
}

async function loadBookings(){
  const tbody = byId('bookings-tbody'); if(!tbody) return;
  const me = Auth.me();
  let list;
  try { list = me ? await api(`/bookings/by-user?email=${encodeURIComponent(me)}`) : await api('/bookings'); }
  catch { list = await api('/bookings'); }
  tbody.innerHTML = list.map(b => `
    <tr>
      <td>${b.id}</td>
      <td>${b.slot?.location ?? '-'} ${b.slot?.size ? '('+b.slot.size+')':''}</td>
      <td>${fmt(b.startTimeUtc || b.startTime)}</td>
      <td>${fmt(b.endTimeUtc || b.endTime)}</td>
      <td>${((b.priceAtBooking ?? b.price) || 0).toFixed(2)}</td>
      <td><span class="badge">${b.status ?? '-'}</span></td>
      <td class="row-actions">
        <button onclick="deleteBooking(${b.id})">Delete</button>
      </td>
    </tr>`).join('');
}
async function createBooking(ev){
  ev.preventDefault();
  Auth.require();
  const btn = byId('bk-btn'); setBusy(btn, true);
  const slotId = parseInt(byId('bk-slot').value);
  const startIso = toIso('bk-start');
  const endIso   = toIso('bk-end');
  const userEmail = Auth.me() || 'guest@example.com';
  if(!slotId || !startIso || !endIso){ alert('Please fill all fields'); setBusy(btn,false); return; }

  try{
    // Style A (Instant)
    const payloadA = { slotId, userEmail, startTime: startIso, endTime: endIso };
    await api('/bookings', { method:'POST', body: JSON.stringify(payloadA) });
  }catch(eA){
    // Style B (LocalDateTime without Z)
    const noZ = s => new Date(s).toISOString().slice(0,19);
    const payloadB = { slot:{id:slotId}, userEmail, startTime: noZ(startIso), endTime: noZ(endIso) };
    await api('/bookings', { method:'POST', body: JSON.stringify(payloadB) });
  }
  alert('Booked!');
  await loadBookings();
  setBusy(btn,false);
}
async function deleteBooking(id){
  if(!confirm('Cancel this booking?')) return;
  await api(`/bookings/${id}`, { method:'DELETE' });
  await loadBookings();
}
window.deleteBooking = deleteBooking;

/***** PAYMENTS (INSTANT MARK-AS-PAID) *****/
async function loadUnpaid(){
  const tbody = byId('pay-tbody'); if(!tbody) return;
  const me = Auth.require();
  const data = await api(`/bookings/by-user?email=${encodeURIComponent(me)}`);
  tbody.innerHTML = data
    .filter(b => (b.status || '').toUpperCase() === 'BOOKED')
    .map(b => `
      <tr id="row-${b.id}">
        <td>${b.id}</td>
        <td>${b.slot?.location ?? '-'}</td>
        <td>${((b.priceAtBooking ?? b.price) || 0).toFixed(2)}</td>
        <td class="row-actions"><button onclick="pay(${b.id})">Pay</button></td>
      </tr>
    `).join('');
}

/* NEW: mark as PAID via bookings PUT, then remove from table */
async function pay(bookingId){
  const row = document.getElementById(`row-${bookingId}`);
  const btn = row?.querySelector('button'); setBusy(btn, true);
  try {
    // Get existing booking (to preserve other fields)
    const b = await api(`/bookings/${bookingId}`);
    const payload = {
      //slotId: b.slot?.id,           // our backend accepts either slotId or slot.id in update
      slot: b.slot,
      userEmail: b.userEmail,
      startTime: b.startTime,
      endTime: b.endTime,
      price: b.price,
      status: 'PAID'
    };
    await api(`/bookings/${bookingId}`, { method:'PUT', body: JSON.stringify(payload) });

    alert('Payment successful ✅');
    // Remove the row from unpaid list
    row?.parentNode?.removeChild(row);
	
	// Redirect to ticket page with booking ID
    window.location.href = 'ticket.html?booking=' + bookingId;
	
  } catch (e) {
    alert('Payment failed: ' + e.message);
  } finally {
    setBusy(btn, false);
  }
}
window.pay = pay;

/***** BOOTSTRAP *****/
document.addEventListener('DOMContentLoaded', async () => {
  const page = document.body.dataset.page || '';
  const meEl = byId('me-email'); if(meEl) meEl.textContent = Auth.me() || 'Guest';

  try{
    if (page === 'dashboard')   { Auth.require(); await loadSlots(); await loadBookings(); byId('create-slot-form')?.addEventListener('submit', createSlotForm); }
    if (page === 'add-slot')    { Auth.require(); byId('create-slot-form')?.addEventListener('submit', createSlotForm); }
    if (page === 'book-slot')   { Auth.require(); await loadSlotsForBooking(); byId('booking-form')?.addEventListener('submit', createBooking); await loadBookings(); }
    if (page === 'payment')     { Auth.require(); await loadUnpaid(); }
  }catch(e){
    alert(e.message); console.error(e);
  }
});
