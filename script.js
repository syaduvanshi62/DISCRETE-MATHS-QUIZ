/***************
 * DNA Canvas  *
 ***************/
const canvas = document.getElementById('dnaCanvas');
const ctx = canvas.getContext('2d', { alpha: true });

function resizeCanvas(){
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

let t = 0;
function drawDNA(){
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0,0,w,h);

  const cx = w/2;
  const amplitude = Math.min(140, w * 0.12);     // helix width
  const gap = 20;                                 // vertical spacing between points
  const speed = 0.02;                             // wave animation speed
  const phaseSpeed = 0.12;                        // twist speed

  for (let y = -60; y < h + 60; y += gap){
    const progress = (y + (t*phaseSpeed*60)) / h;
    const angle = progress * Math.PI * 2 + t * speed * 60;

    // Left & right strands (sine wave)
    const offset = Math.sin(angle) * amplitude;
    const x1 = cx - offset;
    const x2 = cx + offset;

    // Depth shading factor
    const depth = (Math.cos(angle) + 1) / 2; // 0..1
    const r1 = 3 + depth * 2;
    const r2 = 3 + (1 - depth) * 2;

    // Blue strand (back)
    ctx.beginPath();
    ctx.fillStyle = `rgba(58,160,255,${0.35 + (1-depth)*0.5})`;
    ctx.shadowColor = 'rgba(7, 7, 7, 0.4)';
    ctx.shadowBlur = 12;
    ctx.arc(x1, y, r2, 0, Math.PI*2);
    ctx.fill();

    // Connecting ladder
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x2, y);
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(255,255,255,${0.06 + depth*0.12})`;
    ctx.stroke();

    // Red strand (front)
    ctx.beginPath();
    ctx.fillStyle = `rgba(255,77,79,${0.35 + depth*0.5})`;
    ctx.shadowColor = 'rgba(255,77,79,0.45)';
    ctx.shadowBlur = 14;
    ctx.arc(x2, y, r1, 0, Math.PI*2);
    ctx.fill();
  }

  // soft vignette
  const grad = ctx.createRadialGradient(w/2, h/2, Math.min(w,h)/6, w/2, h/2, Math.max(w,h)/1.1);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = grad;
  ctx.fillRect(0,0,w,h);

  t += 0.012;
  requestAnimationFrame(drawDNA);
}
drawDNA();

/**********************
 * App State & Storage
 **********************/
const STORAGE_KEY = 'donors_v3';
let donors = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');

const $ = (sel) => document.querySelector(sel);
const donorForm = $('#donorForm');
const donorList = $('#donorList');
const donorCount = $('#donorCount');
const noResults = $('#noResults');
const formError = $('#formError');

// set max date to today for lastDonationDate
(function setDateMax(){
  const el = $('#lastDonationDate');
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth()+1).padStart(2,'0');
  const dd = String(today.getDate()).padStart(2,'0');
  el.max = `${yyyy}-${mm}-${dd}`;
})();

/**********************
 * Rendering
 **********************/
function render(list = donors){
  donorList.innerHTML = '';
  donorCount.textContent = String(list.length);
  noResults.hidden = list.length !== 0;

  list.forEach(d => {
    const card = document.createElement('div');
    card.className = 'donor-card';
    card.innerHTML = `
      <div class="donor-head">
        <div class="donor-name">${escapeHTML(d.name)}</div>
        <div class="badge">${d.bloodGroup}</div>
      </div>
      <div class="meta">📍 ${escapeHTML(d.city)}${d.lastDonationDate ? ` • 🩸 ${d.lastDonationDate}` : ''}</div>
      <div>📞 ${escapeHTML(d.phone)}</div>
      ${d.email ? `<div>✉️ ${escapeHTML(d.email)}</div>` : ''}
      <div class="actions-row">
        ${d.email ? `<a class="btn" href="mailto:${encodeURIComponent(d.email)}?subject=Blood%20Donation%20Request&body=Hi%20${encodeURIComponent(d.name)},%0AWe%20need%20${encodeURIComponent(d.bloodGroup)}%20blood." target="_blank" rel="noopener">Email</a>` : ''}
        <button class="btn" data-copy="${d.phone}">Copy Phone</button>
        <button class="btn" data-remove="${d.id}">Remove</button>
      </div>
    `;
    donorList.appendChild(card);
  });

  // attach lightweight handlers (event delegation preferred but ok)
  donorList.querySelectorAll('[data-copy]').forEach(btn=>{
    btn.addEventListener('click', ()=> {
      const phone = btn.getAttribute('data-copy');
      navigator.clipboard?.writeText(phone);
      toast(`Copied: ${phone}`);
    });
  });
  donorList.querySelectorAll('[data-remove]').forEach(btn=>{
    btn.addEventListener('click', ()=> {
      const id = btn.getAttribute('data-remove');
      if(confirm('Remove this donor?')){
        donors = donors.filter(x=>x.id!==id);
        persist();
        applyFilters();
      }
    });
  });
}

function escapeHTML(s=''){
  return s.replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'
  }[c]));
}

function persist(){
  localStorage.setItem(STORAGE_KEY, JSON.stringify(donors));
}

/**********************
 * Form Validation
 **********************/
donorForm.addEventListener('submit', (e)=>{
  e.preventDefault();
  formError.textContent = '';

  // built-in validation
  if(!donorForm.checkValidity()){
    donorForm.reportValidity();
    return;
  }

  // extra checks
  const name = $('#name').value.trim();
  const phone = $('#phone').value.trim();
  const email = $('#email').value.trim();
  const bloodGroup = $('#bloodGroup').value;
  const city = $('#city').value.trim();
  const lastDonationDate = $('#lastDonationDate').value;

  // future date guard (also enforced by max attribute)
  if(lastDonationDate){
    const sel = new Date(lastDonationDate);
    const today = new Date();
    if(sel > today){
      formError.textContent = 'Last donation date cannot be in the future.';
      return;
    }
  }
  //phone
  document.getElementById("phone").addEventListener("input",function()
{
  this.value=this.value.replace(/[^0-9+]/g,""); //allow digits,+ and space
});

  // Unique (name+phone) basic duplication check
  const exists = donors.some(d => d.phone === phone);
  if(exists){
    formError.textContent = 'This phone number is already registered.';
    return;
  }

  const donor = {
    id: String(Date.now()),
    name, phone, email, bloodGroup, city,
    lastDonationDate: lastDonationDate || ''
  };

  donors.unshift(donor);
  persist();
  donorForm.reset();
  toast('Thank you for registering as a donor!');
  applyFilters(); // refresh list with current filters
});

/**********************
 * Filters
 **********************/
const searchQuery = $('#searchQuery');
const searchBlood = $('#searchBlood');
const searchCity = $('#searchCity');
$('#clearBtn').addEventListener('click', ()=>{
  searchQuery.value = '';
  searchBlood.value = '';
  searchCity.value = '';
  render(donors);
});

[searchQuery, searchBlood, searchCity].forEach(el=>{
  el.addEventListener('input', debounce(applyFilters, 180));
  if(el.tagName === 'SELECT') el.addEventListener('change', applyFilters);
});

function applyFilters(){
  const q = searchQuery.value.trim().toLowerCase();
  const bg = searchBlood.value;
  const city = searchCity.value.trim().toLowerCase();

  const filtered = donors.filter(d=>{
    if(bg && d.bloodGroup !== bg) return false;
    if(city && !d.city.toLowerCase().includes(city)) return false;
    if(q && !(d.name.toLowerCase().includes(q) || d.phone.includes(q))) return false;
    return true;
  });

  render(filtered);
}

function debounce(fn, ms){
  let t; return (...args)=>{ clearTimeout(t); t=setTimeout(()=>fn(...args), ms); };
}

/**********************
 * Excel Export (SheetJS)
 **********************/
$('#exportExcelBtn').addEventListener('click', ()=>{
  if(!donors.length){
    toast('No donors to export.');
    return;
  }
  try{
    const data = donors.map(d => ({
      Name: d.name,
      Phone: d.phone,
      Email: d.email || '',
      BloodGroup: d.bloodGroup,
      City: d.city,
      LastDonationDate: d.lastDonationDate
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Donors');
    XLSX.writeFile(wb, 'donors.xlsx'); // triggers download
    toast('Exported donors.xlsx');
  }catch(err){
    console.error(err);
    fallbackCSVExport();
  }
});

function fallbackCSVExport(){
  // If SheetJS failed/blocked, export CSV
  const header = ['Name','Phone','Email','BloodGroup','City','LastDonationDate'];
  const lines = [header.join(',')].concat(
    donors.map(d => [d.name, d.phone, d.email||'', d.bloodGroup, d.city, d.lastDonationDate].map(csvSafe).join(','))
  );
  const blob = new Blob([lines.join('\\n')], {type:'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'donors.csv'; a.click();
  URL.revokeObjectURL(url);
  toast('Exported donors.csv');
}
function csvSafe(s=''){
  return `"${String(s).replace(/"/g,'""')}"`;
}

/**********************
 * Tiny Toast
 **********************/
let toastTimer;
function toast(msg){
  let el = document.getElementById('toast');
  if(!el){
    el = document.createElement('div');
    el.id='toast';
    el.style.position='fixed';
    el.style.bottom='22px';
    el.style.left='50%';
    el.style.transform='translateX(-50%)';
    el.style.padding='10px 14px';
    el.style.borderRadius='12px';
    el.style.color='#0c1220';
    el.style.background='linear-gradient(135deg,#ffe7e7,#e6f2ff)';
    el.style.border='1px solid #ffffff80';
    el.style.boxShadow='0 10px 25px rgba(0,0,0,.25)';
    el.style.zIndex='10';
    el.style.fontWeight='600';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.style.opacity='1';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>{ el.style.opacity='0'; }, 2000);
}

// Initial render
applyFilters();
