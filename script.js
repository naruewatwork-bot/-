console.log('Script loading...');

// API Configuration
const API_URL = 'https://script.google.com/macros/s/AKfycbxwGS4HqqdHYCUZG44qOxY3z64QyYjRDVtkIAHmtCHGRBi-kVW4c9wnxVXC9Ahg8Yv9/exec';

// State
const ADMIN_USER = 'admin';
const ADMIN_PASS = '1234';
let students = [];
let attendanceData = {};
let subjects = [];

let currentUser = null; // Store current logged in student

// --- API Helpers ---

async function callApi(action, data = {}) {
    showLoading();
    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            mode: 'no-cors', // Important for Google Apps Script Web App
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ action, ...data }),
        });
        // With no-cors, we can't get the response status or body directly in a standard way
        // But Google Apps Script usually redirects or returns opaque response.
        // Actually, for reading data we might need CORS or 'cors' mode if deployed properly regarding "Anyone" access.
        // Wait, if set to "Anyone", it *should* return CORS headers. Let's try 'cors' first.
        // If 'no-cors', we can't read response. We NEED to read response for 'get_all'.
    } catch (error) {
        console.error('API Error:', error);
        alert('เกิดข้อผิดพลาดในการเชื่อมต่อกับเซิร์ฟเวอร์');
    } finally {
        hideLoading();
    }
}

// Improved Fetch for Apps Script
async function fetchData(action, data = {}, silent = false) {
    if (!silent) showLoading();
    try {
        // Use GET for get_all to avoid preflight issues sometimes, OR keep POST.
        // Apps Script doPost is robust.

        let options = {
            method: 'POST',
            body: JSON.stringify({ action, ...data })
        };

        // Special case for get_all - maybe use GET?
        let url = API_URL;
        if (action === 'get_all') {
            // Add cache busting timestamp
            url += `?action=get_all&_t=${new Date().getTime()}`;
            options = { method: 'GET' };
        }

        const response = await fetch(url, options);
        if (!response.ok) throw new Error('Network response was not ok');
        const result = await response.json();
        return result;
    } catch (error) {
        console.error('Fetch Error:', error);
        // alert('ไม่สามารถดึงข้อมูลได้ กรุณาลองใหม่');
        return null;
    } finally {
        if (!silent) hideLoading();
    }
}

async function loadData(forceRefresh = false) {
    // 1. Try Cache First (Skip if forceRefresh is true)
    let hasCache = false;

    if (!forceRefresh) {
        const cached = localStorage.getItem('localDataCache');
        if (cached) {
            try {
                const parsed = JSON.parse(cached);
                students = parsed.students || [];
                subjects = parsed.subjects || [];
                attendanceData = parsed.attendanceData || {};
                hasCache = true;
                console.log('Loaded from local cache');
            } catch (e) {
                console.error('Cache parse error', e);
            }
        }
    }

    // 2. Background Fetch (Smart Sync)
    // If we have cache and NOT forced, don't block UI (silent = true).
    // If no cache OR forced, block UI (silent = false).
    const silent = hasCache && !forceRefresh;
    const fetchPromise = fetchData('get_all', {}, silent);

    const handleNewData = (result) => {
        if (result && result.success) {
            students = result.students || [];
            subjects = result.subjects || [];
            attendanceData = result.attendanceData || {};

            // Update Cache
            localStorage.setItem('localDataCache', JSON.stringify({
                students, subjects, attendanceData
            }));
            console.log('Data synced from cloud');

            // Refresh UI components
            populateSubjectDropdowns();
            renderStudents();
            renderSubjects();
            renderApproveTable();
            renderAttendanceTable();

            // Re-link currentUser if logged in
            if (currentUser) {
                const freshUser = students.find(s => s.id === currentUser.id);
                if (freshUser) {
                    currentUser = freshUser;
                    renderStudentDashboard();
                }
            }
        }
    };

    if (hasCache && !forceRefresh) {
        // If cached and not forced, let fetch happen in background and return immediately
        fetchPromise.then(handleNewData);
    } else {
        // No cache OR Forced refresh, must await
        const result = await fetchPromise;
        handleNewData(result);
    }
}

// --- Loading UI ---
const loadingOverlay = document.getElementById('loading-overlay');
function showLoading() {
    if (loadingOverlay) loadingOverlay.classList.remove('hidden');
}
function hideLoading() {
    if (loadingOverlay) loadingOverlay.classList.add('hidden');
}


// DOM Elements
const loginSection = document.getElementById('login-section');
const registerSection = document.getElementById('register-section');
const dashboardSection = document.getElementById('dashboard-section');
const studentDashboardSection = document.getElementById('student-dashboard-section');

// Login DOM
const loginForm = document.getElementById('login-form');
const usernameInput = document.getElementById('username');
const passwordInput = document.getElementById('password');
const logoutBtn = document.getElementById('logout-btn');
const goToRegisterBtn = document.getElementById('go-to-register-btn');

// Register DOM
const registerForm = document.getElementById('register-form');
const backToLoginBtn = document.getElementById('back-to-login-btn');

// Student Dashboard DOM
const studentLogoutBtn = document.getElementById('student-logout-btn');
const studentNameDisplay = document.getElementById('student-name-display');
const infoId = document.getElementById('info-id');
const infoName = document.getElementById('info-name');
const infoClass = document.getElementById('info-class');
const infoNo = document.getElementById('info-no');
const infoDob = document.getElementById('info-dob');
const infoPhone = document.getElementById('info-phone');
const todayDateDisplay = document.getElementById('today-date-display');
const selfCheckinBtn = document.getElementById('self-checkin-btn');
const checkinStatusText = document.getElementById('checkin-status-text');
const studentHistoryBody = document.getElementById('student-history-body');
const checkinSubjectSelect = document.getElementById('checkin-subject'); // NEW

// Admin Manage Students DOM
const addStudentForm = document.getElementById('add-student-form');
const studentListBody = document.getElementById('student-list-body');
const emptyState = document.getElementById('empty-state');
const studentCount = document.getElementById('student-count');

// Admin Manage Subjects DOM (NEW)
const addSubjectForm = document.getElementById('add-subject-form');
const subjectListBody = document.getElementById('subject-list-body');
const subjectCodeInput = document.getElementById('subject-code');
const subjectNameInput = document.getElementById('subject-name');

// Admin Approve Student DOM
const approveListBody = document.getElementById('approve-list-body');
const approveEmptyState = document.getElementById('approve-empty-state');
const pendingCountBadge = document.getElementById('pending-count-badge');

// Admin Attendance DOM
const attendanceDateInput = document.getElementById('attendance-date');
const attendanceSubjectSelect = document.getElementById('attendance-subject'); // NEW
const attendanceListBody = document.getElementById('attendance-list-body');
const countPresent = document.getElementById('count-present');
const countAbsent = document.getElementById('count-absent');
const countLate = document.getElementById('count-late');
const saveAttendanceBtn = document.getElementById('save-attendance-btn');
const attendanceEmptyState = document.getElementById('attendance-empty-state');

// Tabs DOM
const tabBtns = document.querySelectorAll('.tab-btn');
const tabContents = document.querySelectorAll('.tab-content');

const toast = document.getElementById('toast');
const printReportBtn = document.getElementById('print-report-btn'); // NEW

// --- Init ---
// Set default date to today
if (attendanceDateInput) {
    attendanceDateInput.valueAsDate = new Date();
} else {
    // console.error('attendanceDateInput not found!');
}

// ...

if (printReportBtn) {
    printReportBtn.addEventListener('click', printAttendanceReport);
}


function printAttendanceReport() {
    const activeStudents = students.filter(s => s.status === 'approved' || !s.status);
    const date = attendanceDateInput.value;
    const subjectCode = attendanceSubjectSelect.value;

    if (!date) { alert('กรุณาเลือกวันที่'); return; }

    // Get Subject Name
    let subjectName = 'ทุกรายวิชา';
    if (subjectCode !== 'all' && subjectCode) {
        const subj = subjects.find(s => s.code === subjectCode);
        subjectName = subj ? `${subj.code} - ${subj.name}` : subjectCode;
    }

    const dateStr = formatDate(date);
    const todayData = attendanceData[date] || {};

    // Group students by Class
    const classes = [...new Set(activeStudents.map(s => s.class || 'ไม่ระบุ'))].sort();

    // Generate Print Content
    let printContent = `
        <style>
            @media print {
                @page { margin: 1cm; size: A4; }
                body { font-family: 'Sarabun', 'Kanit', sans-serif; -webkit-print-color-adjust: exact; }
                .page-break { page-break-after: always; }
                h1, h2, h3 { text-align: center; margin: 10px 0; }
                table { width: 100%; border-collapse: collapse; margin-top: 10px; }
                th, td { border: 1px solid #000; padding: 6px; font-size: 12px; text-align: center; }
                th { background-color: #f0f0f0; }
                .text-left { text-align: left; }
                .summary-box { border: 1px solid #000; padding: 10px; margin: 20px 0; display: inline-block; }
            }
        </style>
        <h1>รายงานการเช็คชื่อ</h1>
        <h2>วิชา: ${subjectName}</h2>
        <h3>วันที่: ${dateStr}</h3>
    `;

    classes.forEach((cls, index) => {
        const classStudents = activeStudents.filter(s => (s.class || 'ไม่ระบุ') === cls);
        classStudents.sort((a, b) => a.no - b.no);

        if (classStudents.length === 0) return;

        printContent += `
            <div class="${index > 0 ? 'page-break' : ''}">
                <h3>ระดับชั้น: ${cls}</h3>
                <table>
                    <thead>
                        <tr>
                            <th style="width: 50px;">เลขที่</th>
                            <th style="width: 100px;">รหัสนักเรียน</th>
                            <th class="text-left">ชื่อ - นามสกุล</th>
                            <th style="width: 80px;">สถานะ</th>
                        </tr>
                    </thead>
                    <tbody>
        `;

        let p = 0, a = 0, l = 0, m = 0;

        classStudents.forEach(student => {
            // Determine status
            // If subjectCode is specific:
            let status = 's'; // default
            if (subjectCode && subjectCode !== 'all') {
                const subjData = todayData[subjectCode] || {};
                status = subjData[student.id];
            } else {
                // If "All", this is tricky. Just show "-" or aggregate?
                // Let's assume specific subject for now because report usually needs context.
                // If All, we might show status for ALL subjects? Too complex for simple table.
                status = '-';
            }

            let statusText = '';
            if (status === 'present') { statusText = 'มา'; p++; }
            else if (status === 'absent') { statusText = 'ขาด'; a++; }
            else if (status === 'late') { statusText = 'สาย'; l++; }
            else { statusText = '-'; m++; }

            printContent += `
                <tr>
                    <td>${student.no}</td>
                    <td>${student.id}</td>
                    <td class="text-left">${student.prefix}${student.firstname} ${student.lastname}</td>
                    <td>${statusText}</td>
                </tr>
            `;
        });

        printContent += `
                    </tbody>
                </table>
                <div class="summary-box">
                    <strong>สรุปยอด:</strong> 
                    มา: ${p} | ขาด: ${a} | สาย: ${l} | ไม่ระบุ: ${m} | 
                    <strong>รวม: ${classStudents.length}</strong>
                </div>
            </div>
        `;
    });

    // Create a hidden iframe or window to print
    const updateWin = window.open('', '', 'height=600,width=800');
    updateWin.document.write('<html><head><title>Print Report</title>');
    updateWin.document.write('<link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;700&display=swap" rel="stylesheet">');
    updateWin.document.write('</head><body>');
    updateWin.document.write(printContent);
    updateWin.document.write('</body></html>');
    updateWin.document.close();

    // Wait for fonts to load roughly?
    setTimeout(() => {
        updateWin.focus();
        updateWin.print();
        updateWin.close();
    }, 1000);
}

// Check for saved session on init
document.addEventListener('DOMContentLoaded', async () => {
    // 1. Load Data from Google Sheets FIRST
    await loadData();

    // 2. Then restore session
    const savedSession = localStorage.getItem('userSession');
    if (savedSession) {
        try {
            const session = JSON.parse(savedSession);
            if (session.role === 'admin') {
                loginSection.classList.add('hidden');
                dashboardSection.classList.remove('hidden');
                populateSubjectDropdowns(); // Populate
                renderStudents();
                renderSubjects();
                renderApproveTable();
                renderAttendanceTable();
            } else if (session.role === 'student') {
                const student = students.find(s => s.id === session.id);
                if (student) {
                    if (student.status !== 'approved') {
                        localStorage.removeItem('userSession');
                        loginSection.classList.remove('hidden'); // Ensure login is shown
                        return;
                    }
                    currentUser = student;
                    loginSection.classList.add('hidden');
                    studentDashboardSection.classList.remove('hidden');
                    populateSubjectDropdowns(); // Populate queries for checkin
                    renderStudentDashboard();
                } else {
                    // Student not found (deleted?), clear session
                    localStorage.removeItem('userSession');
                    loginSection.classList.remove('hidden');
                }
            }
        } catch (e) {
            console.error('Error restoring session:', e);
            localStorage.removeItem('userSession');
            loginSection.classList.remove('hidden');
        }
    } else {
        loginSection.classList.remove('hidden');
    }
});

// --- Authentication & Navigation ---

if (loginForm) {
    loginForm.addEventListener('submit', (e) => {
        console.log('Login form submitted');
        e.preventDefault();
        try {
            const user = usernameInput.value.trim();
            const pass = passwordInput.value.trim();
            console.log('Login attempt:', user);

            // Check Admin
            if (user === ADMIN_USER && pass === ADMIN_PASS) {
                console.log('Admin login success');
                // Save Session
                localStorage.setItem('userSession', JSON.stringify({ role: 'admin' }));

                loginSection.classList.add('hidden');
                dashboardSection.classList.remove('hidden');
                populateSubjectDropdowns(); // Populate Subjects
                renderStudents();
                renderSubjects(); // Admin might go here
                renderApproveTable();
                renderAttendanceTable();
            }
            // Check Student
            else {
                const student = students.find(s => s.id === user && s.password === pass);
                if (student) {
                    if (student.status !== 'approved') {
                        alert('บัญชีของคุณอยู่ระหว่างการรออนุมัติจากผู้ดูแลระบบ');
                        return;
                    }
                    console.log('Student login success');
                    currentUser = student;

                    if (currentUser.forceChangePassword) {
                        // Show Force Change Password Modal
                        forceChangeModal.classList.remove('hidden');
                        loginSection.classList.add('hidden');
                        // Don't save session yet, wait for password change
                    } else {
                        // Save Session
                        localStorage.setItem('userSession', JSON.stringify({ role: 'student', id: student.id }));

                        loginSection.classList.add('hidden');
                        studentDashboardSection.classList.remove('hidden');
                        populateSubjectDropdowns();
                        renderStudentDashboard();
                    }
                } else {
                    console.log('Login failed');
                    alert('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง!');
                    passwordInput.value = '';
                }
            }
        } catch (error) {
            console.error('Login error:', error);
            alert('เกิดข้อผิดพลาด: ' + error.message);
        }
    });
} else {
    console.error('Login form NOT found!');
    alert('Critical Error: Login form not found');
}

// Admin Logout
logoutBtn.addEventListener('click', () => {
    if (confirm('ต้องการออกจากระบบ?')) {
        localStorage.removeItem('userSession');
        dashboardSection.classList.add('hidden');
        loginSection.classList.remove('hidden');
        usernameInput.value = '';
        passwordInput.value = '';
    }
});

// Student Logout
studentLogoutBtn.addEventListener('click', () => {
    if (confirm('ต้องการออกจากระบบ?')) {
        localStorage.removeItem('userSession');
        currentUser = null;
        studentDashboardSection.classList.add('hidden');
        loginSection.classList.remove('hidden');
        usernameInput.value = '';
        passwordInput.value = '';
    }
});

// Go to Register
goToRegisterBtn.addEventListener('click', () => {
    loginSection.classList.add('hidden');
    registerSection.classList.remove('hidden');
});

// Back to Login
backToLoginBtn.addEventListener('click', () => {
    registerSection.classList.add('hidden');
    loginSection.classList.remove('hidden');
});

// --- Registration Logic ---

registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const id = document.getElementById('reg-id').value.trim();
    const no = document.getElementById('reg-no').value.trim();
    const studentClass = document.getElementById('reg-class').value.trim();
    const prefix = document.getElementById('reg-prefix').value;
    const firstname = document.getElementById('reg-firstname').value.trim();
    const lastname = document.getElementById('reg-lastname').value.trim();
    const dob = document.getElementById('reg-dob').value;
    const phone = document.getElementById('reg-phone').value.trim();
    const password = document.getElementById('reg-password').value.trim();

    if (students.some(s => s.id === id)) {
        alert('รหัสนักเรียนนี้มีอยู่ในระบบแล้ว');
        return;
    }

    const newStudent = {
        id,
        no: parseInt(no),
        class: studentClass,
        prefix,
        firstname,
        lastname,
        dob,
        phone,
        password,
        status: 'pending', // Default status for registration
        registeredDate: new Date().toISOString()
    };

    // Optimistic UI Update? Or Wait? Wait is safer for consistency.
    await callApi('save_student', { student: newStudent });

    // Refresh local data
    await loadData(true);

    registerForm.reset();
    alert('ลงทะเบียนสำเร็จ! กรุณารอการอนุมัติจากผู้ดูแลระบบก่อนเข้าใช้งาน');

    // Switch back to login
    registerSection.classList.add('hidden');
    loginSection.classList.remove('hidden');
});

// --- Student Dashboard Logic ---

function renderStudentDashboard() {
    if (!currentUser) return;

    // Show Info
    studentNameDisplay.textContent = `${currentUser.prefix}${currentUser.firstname}`;
    infoId.textContent = currentUser.id;
    infoName.textContent = `${currentUser.prefix}${currentUser.firstname} ${currentUser.lastname}`;
    infoClass.textContent = currentUser.class || '-';
    infoNo.textContent = currentUser.no;
    infoDob.textContent = formatDate(currentUser.dob) || '-';
    infoPhone.textContent = currentUser.phone || '-';

    // Show Date
    const today = new Date().toISOString().split('T')[0];
    todayDateDisplay.textContent = new Date().toLocaleDateString('th-TH', {
        year: 'numeric', month: 'long', day: 'numeric'
    });

    // Check Check-in Status (For selected subject? Or just general?)
    // Complex now: A student can check in MULTIPLE times (different subjects).
    // Let's show "Check in" as always available (unless checked in for ALL subjects?)
    // Or just show result of the *Selected* subject in the dropdown dynamically?

    // Update Status Text based on dropdown selection
    const subjectCode = checkinSubjectSelect.value;
    updateCheckinStatusText(subjectCode);

    renderStudentHistory();
}

// Update status text when subject changes
if (checkinSubjectSelect) {
    checkinSubjectSelect.addEventListener('change', () => {
        updateCheckinStatusText(checkinSubjectSelect.value);
    });
}

function updateCheckinStatusText(subjectCode) {
    if (!subjectCode) {
        selfCheckinBtn.classList.remove('hidden');
        checkinStatusText.classList.add('hidden');
        return;
    }

    const today = new Date().toISOString().split('T')[0];
    const todayData = attendanceData[today] || {};
    const subjectData = todayData[subjectCode] || {};
    const status = subjectData[currentUser.id];

    if (status === 'present') {
        selfCheckinBtn.classList.add('hidden');
        checkinStatusText.classList.remove('hidden');
        checkinStatusText.textContent = `คุณเช็คชื่อวิชานี้เรียบร้อยแล้ว (มา)`;
        checkinStatusText.className = 'status-summary present';
    } else if (status === 'late') {
        selfCheckinBtn.classList.add('hidden');
        checkinStatusText.classList.remove('hidden');
        checkinStatusText.textContent = `คุณเช็คชื่อวิชานี้แล้ว (สาย)`;
        checkinStatusText.className = 'status-summary late';
    } else if (status === 'absent') {
        selfCheckinBtn.classList.add('hidden');
        checkinStatusText.classList.remove('hidden');
        checkinStatusText.textContent = `คุณถูกระบุว่าขาดเรียนในวิชานี้`;
        checkinStatusText.className = 'status-summary absent';
    } else {
        selfCheckinBtn.classList.remove('hidden');
        checkinStatusText.classList.add('hidden');
    }
}

selfCheckinBtn.addEventListener('click', async () => {
    if (!currentUser) return;
    const subjectCode = checkinSubjectSelect.value;
    const today = new Date().toISOString().split('T')[0];

    if (!subjectCode) {
        alert('กรุณาเลือกวิชาที่จะเช็คชื่อ');
        return;
    }

    // Save Attendance via API
    // Need records object format: { studentId: status }
    const records = {};
    records[currentUser.id] = 'present';

    await callApi('save_attendance', {
        records: records,
        date: today,
        subjectCode: subjectCode
    });

    // Refresh Data
    await loadData(true);

    showToast('เช็คชื่อเรียบร้อยแล้ว!');
    renderStudentDashboard();
});

function renderStudentHistory() {
    studentHistoryBody.innerHTML = '';
    const dates = Object.keys(attendanceData).sort().reverse();

    dates.forEach(date => {
        const dayData = attendanceData[date];
        // Iterate over subjects in that day
        Object.keys(dayData).forEach(subjCode => {
            const status = dayData[subjCode][currentUser.id];
            if (status) {
                const tr = document.createElement('tr');
                let statusText = '';
                let statusClass = '';

                if (status === 'present') { statusText = 'มา'; statusClass = 'status-present'; }
                else if (status === 'late') { statusText = 'สาย'; statusClass = 'status-late'; }
                else if (status === 'absent') { statusText = 'ขาด'; statusClass = 'status-absent'; }

                // Lookup Subject Name
                const subject = subjects.find(s => s.code === subjCode);
                const subjName = subject ? subject.name : subjCode;

                tr.innerHTML = `
                    <td>${formatDate(date)}</td>
                    <td>${subjCode} - ${subjName}</td>
                    <td class="${statusClass}">${statusText}</td>
                `;
                studentHistoryBody.appendChild(tr);
            }
        });
    });

    if (studentHistoryBody.children.length === 0) {
        studentHistoryBody.innerHTML = '<tr><td colspan="3" style="text-align:center;">ยังไม่มีประวัติการเช็คชื่อ</td></tr>';
    }
}


// --- Tabs Logic (Admin) ---
tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        tabBtns.forEach(b => b.classList.remove('active'));
        tabContents.forEach(c => {
            c.classList.add('hidden');
            c.classList.remove('active');
        });

        btn.classList.add('active');
        const tabId = btn.getAttribute('data-tab');
        const targetTab = document.getElementById(tabId);
        targetTab.classList.remove('hidden');
        targetTab.classList.add('active');

        if (tabId === 'attendance-tab') {
            renderAttendanceTable();
        } else if (tabId === 'approve-tab') {
            renderApproveTable();
        } else if (tabId === 'subjects-tab') {
            renderSubjects();
        }
    });
});


// --- Subject Management (Admin) ---

// Render Subjects Table
function renderSubjects() {
    if (!subjectListBody) return;
    subjectListBody.innerHTML = '';

    if (subjects.length === 0) {
        subjectListBody.innerHTML = '<tr><td colspan="3" style="text-align:center;">ยังไม่มีรายวิชา</td></tr>';
    } else {
        subjects.forEach(subject => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${subject.code}</td>
                <td>${subject.name}</td>
                <td>
                    <button class="btn-danger" onclick="deleteSubject('${subject.code}')" style="padding: 5px 10px; font-size: 0.85rem;">
                        <span class="material-symbols-outlined" style="font-size: 1rem;">delete</span>
                    </button>
                </td>
            `;
            subjectListBody.appendChild(tr);
        });
    }
}

// Add Subject
if (addSubjectForm) {
    addSubjectForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const code = document.getElementById('subject-code').value.trim();
        const name = document.getElementById('subject-name').value.trim();

        if (!code || !name) {
            alert('กรุณากรอกรหัสวิชาและชื่อวิชา');
            return;
        }

        if (subjects.some(s => s.code === code)) {
            alert('รหัสวิชานี้มีอยู่ในระบบแล้ว');
            return;
        }

        const newSubject = { code, name };
        await callApi('save_subject', { subject: newSubject });
        await loadData(true);
        renderSubjects();
        addSubjectForm.reset();
        showToast('เพิ่มวิชาเรียบร้อยแล้ว');
    });
}

window.deleteSubject = async (code) => {
    if (confirm('ยืนยันการลบวิชานี้? การลบวิชาจะลบข้อมูลการเช็คชื่อทั้งหมดที่เกี่ยวข้องกับวิชานี้ด้วย')) {
        await callApi('delete_subject', { code: code });
        await loadData(true);
        renderSubjects();
        showToast('ลบวิชาเรียบร้อยแล้ว');
    }
};


// --- Student Management (Admin) ---

addStudentForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const id = document.getElementById('student-id').value.trim();
    const no = document.getElementById('student-no').value.trim();
    const studentClass = document.getElementById('student-class').value.trim();
    const prefix = document.getElementById('student-prefix').value;
    const firstname = document.getElementById('student-firstname').value.trim();
    const lastname = document.getElementById('student-lastname').value.trim();
    const password = document.getElementById('student-password').value.trim();

    if (!studentClass) {
        alert('กรุณากรอกระดับชั้น');
        return;
    }

    if (students.some(s => s.id === id)) {
        alert('รหัสนักเรียนนี้มีอยู่ในระบบแล้ว');
        return;
    }

    const newStudent = {
        id,
        no: parseInt(no),
        class: studentClass,
        prefix,
        firstname,
        lastname,
        password: password || '1234', // Default to 1234 if empty, though required in HTML
        status: 'approved', // Admin added students are auto-approved
        forceChangePassword: false,
        dob: '' // Admin added students might not have DOB set initially
    };

    await callApi('save_student', { student: newStudent });
    await loadData(true);
    renderStudents();

    addStudentForm.reset();
    showToast('เพิ่มข้อมูลเรียบร้อยแล้ว');
});

window.deleteStudent = async (id) => {
    if (confirm('ยันยันการลบข้อมูลนักเรียนคนนี้?')) {
        await callApi('delete_student', { id: id });
        await loadData(true);
        renderStudents();
    }
};

window.approveStudent = async (id) => {
    const student = students.find(s => s.id === id);
    if (student && confirm(`อนุมัติการลงทะเบียนของ ${student.firstname} ${student.lastname}?`)) {
        student.status = 'approved';
        await callApi('save_student', { student: student });
        await loadData(true);
        renderApproveTable();
        renderStudents();
        showToast('อนุมัติผู้ใช้งานเรียบร้อยแล้ว');
    }
};

window.rejectStudent = async (id) => {
    const student = students.find(s => s.id === id);
    if (student && confirm(`ปฏิเสธและลบคำขอของ ${student.firstname} ${student.lastname}?`)) {
        await callApi('delete_student', { id: id });
        await loadData(true);
        renderApproveTable();
        showToast('ปฏิเสธคำขอเรียบร้อยแล้ว');
    }
}

// Deprecated in favor of API calls
function saveStudents() {
    // localStorage.setItem('students', JSON.stringify(students));
}

// State for Filters
let currentManageFilter = 'all';
let currentAttendanceFilter = 'all';

function renderClassFilters(containerId, classes, currentFilter, onFilterChange) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = '';

    // "All" button
    const allBtn = document.createElement('button');
    allBtn.className = `filter-btn ${currentFilter === 'all' ? 'active' : ''}`;
    allBtn.textContent = 'แสดงทั้งหมด';
    allBtn.onclick = () => onFilterChange('all');
    container.appendChild(allBtn);

    // Class buttons
    classes.forEach(cls => {
        const btn = document.createElement('button');
        btn.className = `filter-btn ${currentFilter === cls ? 'active' : ''}`;
        btn.textContent = cls;
        btn.onclick = () => onFilterChange(cls);
        container.appendChild(btn);
    });
}

// Edit Student Logic
const editStudentModal = document.getElementById('edit-student-modal');
const editStudentForm = document.getElementById('edit-student-form');

window.openEditModal = (studentId) => {
    const student = students.find(s => s.id === studentId);
    if (!student) return;

    document.getElementById('edit-student-id-original').value = student.id;
    document.getElementById('edit-student-id').value = student.id;
    document.getElementById('edit-student-class').value = student.class || '';
    document.getElementById('edit-student-no').value = student.no;
    document.getElementById('edit-student-prefix').value = student.prefix;
    document.getElementById('edit-student-firstname').value = student.firstname;
    document.getElementById('edit-student-lastname').value = student.lastname;

    editStudentModal.classList.remove('hidden');
};

window.closeEditModal = () => {
    editStudentModal.classList.add('hidden');
};

editStudentForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const originalId = document.getElementById('edit-student-id-original').value;
    const student = students.find(s => s.id === originalId);

    if (student) {
        student.class = document.getElementById('edit-student-class').value.trim();
        student.no = parseInt(document.getElementById('edit-student-no').value.trim());
        student.prefix = document.getElementById('edit-student-prefix').value;
        student.firstname = document.getElementById('edit-student-firstname').value.trim();
        student.lastname = document.getElementById('edit-student-lastname').value.trim();

        saveStudents();
        renderStudents();
        closeEditModal();
        showToast('แก้ไขข้อมูลเรียบร้อยแล้ว');
    }
});

window.resetPassword = (studentId) => {
    if (!confirm('คุณต้องการรีเซ็ตรหัสผ่านของนักเรียนคนนี้เป็นวันเกิดหรือไม่?')) return;

    const student = students.find(s => s.id === studentId);
    if (student) {
        let newPass = '1234';
        if (student.dob) {
            const d = new Date(student.dob);
            const day = String(d.getDate()).padStart(2, '0');
            const month = String(d.getMonth() + 1).padStart(2, '0');
            const year = d.getFullYear() + 543;
            newPass = `${day}${month}${year}`;
        }

        student.password = newPass;
        student.forceChangePassword = true;
        saveStudents();
        alert(`รีเซ็ตรหัสผ่านเรียบร้อยแล้ว\nรหัสผ่านใหม่คือ: ${newPass}\nนักเรียนจะต้องเปลี่ยนรหัสผ่านเมื่อเข้าสู่ระบบครั้งถัดไป`);
    }
};

function renderStudents() {
    studentListBody.innerHTML = '';

    const activeStudents = students.filter(s => s.status === 'approved' || !s.status);
    const classes = [...new Set(activeStudents.map(s => s.class || 'ไม่ระบุ'))].sort();

    renderClassFilters('manage-class-filters', classes, currentManageFilter, (filter) => {
        currentManageFilter = filter;
        renderStudents();
    });

    studentCount.textContent = `${activeStudents.length} คน`;

    if (activeStudents.length === 0) {
        emptyState.classList.remove('hidden');
    } else {
        emptyState.classList.add('hidden');

        const classesToShow = (currentManageFilter === 'all') ? classes : [currentManageFilter];

        classesToShow.forEach(cls => {
            const headerTr = document.createElement('tr');
            headerTr.innerHTML = `<td colspan="5" class="class-group-header">ระดับชั้น: ${cls}</td>`;
            studentListBody.appendChild(headerTr);

            const classStudents = activeStudents.filter(s => (s.class || 'ไม่ระบุ') === cls);
            classStudents.sort((a, b) => a.no - b.no);

            classStudents.forEach((student) => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                        <td>${student.class || '-'}</td>
                        <td>${student.no}</td>
                        <td>${student.id}</td>
                        <td>${student.prefix}${student.firstname} ${student.lastname}</td>
                        <td>
                            <div style="display: flex; gap: 5px;">
                                <button class="btn-secondary" onclick="openEditModal('${student.id}')" style="padding: 6px 10px; font-size: 0.85rem;">
                                    <span class="material-symbols-outlined" style="font-size: 1rem;">edit</span> แก้ไข
                                </button>
                                <button class="btn-secondary" onclick="resetPassword('${student.id}')" style="padding: 6px 10px; font-size: 0.85rem; color: var(--warning); border-color: rgba(245, 158, 11, 0.3);">
                                    <span class="material-symbols-outlined" style="font-size: 1rem;">lock_reset</span>
                                </button>
                                <button class="btn-danger" onclick="deleteStudent('${student.id}')" style="padding: 6px 10px; font-size: 0.85rem;">
                                    <span class="material-symbols-outlined" style="font-size: 1rem;">delete</span>
                                </button>
                            </div>
                        </td>
                    `;
                studentListBody.appendChild(tr);
            });
        });
    }

    updatePendingBadge();
}

// Force Change Password Logic
const forceChangeModal = document.getElementById('force-change-password-modal');
const forceChangeForm = document.getElementById('force-change-password-form');

if (forceChangeForm) {
    forceChangeForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const newPass = document.getElementById('new-password').value.trim();
        const confirmPass = document.getElementById('confirm-new-password').value.trim();

        if (newPass !== confirmPass) {
            alert('รหัสผ่านไม่ตรงกัน กรุณากรอกใหม่');
            return;
        }

        if (currentUser) {
            currentUser.password = newPass;
            currentUser.forceChangePassword = false;
            saveStudents();

            alert('เปลี่ยนรหัสผ่านเรียบร้อยแล้ว เข้าสู่ระบบได้เลย');
            forceChangeModal.classList.add('hidden');

            loginSection.classList.add('hidden');
            studentDashboardSection.classList.remove('hidden');
            renderStudentDashboard();
        }
    });
}

function renderApproveTable() {
    approveListBody.innerHTML = '';
    const pendingStudents = students.filter(s => s.status === 'pending');

    // Sort by registration date?
    pendingStudents.sort((a, b) => new Date(b.registeredDate || 0) - new Date(a.registeredDate || 0));

    if (pendingStudents.length === 0) {
        approveEmptyState.classList.remove('hidden');
    } else {
        approveEmptyState.classList.add('hidden');

        pendingStudents.forEach(student => {
            const tr = document.createElement('tr');
            const dateStr = student.registeredDate ? formatDate(student.registeredDate) : '-';
            tr.innerHTML = `
                <td>${dateStr}</td>
                <td>${student.class || '-'}</td>
                <td>${student.id}</td>
                <td>${student.prefix}${student.firstname} ${student.lastname}</td>
                <td>${student.phone || '-'}</td>
                <td>
                    <button class="btn-success" onclick="approveStudent('${student.id}')">อนุมัติ</button>
                    <button class="btn-danger" onclick="rejectStudent('${student.id}')">ปฏิเสธ</button>
                </td>
            `;
            approveListBody.appendChild(tr);
        });
    }

    updatePendingBadge();
}

function updatePendingBadge() {
    const pendingCount = students.filter(s => s.status === 'pending').length;
    if (pendingCountBadge) {
        pendingCountBadge.textContent = pendingCount;
        if (pendingCount > 0) {
            pendingCountBadge.classList.remove('hidden');
        } else {
            pendingCountBadge.classList.add('hidden');
        }
    }
}

// --- Subjects Logic (Admin) ---

function saveSubjects() {
    localStorage.setItem('subjects', JSON.stringify(subjects));
    populateSubjectDropdowns();
}

function populateSubjectDropdowns() {
    console.log('Populating subject dropdowns with:', subjects);

    // Admin Attendance Dropdown
    if (attendanceSubjectSelect) {
        const currentVal = attendanceSubjectSelect.value;
        attendanceSubjectSelect.innerHTML = '<option value="">-- เลือกวิชา (ทั้งหมด) --</option>';
        subjects.forEach(sub => {
            const option = document.createElement('option');
            option.value = sub.code;
            option.textContent = `${sub.code} - ${sub.name}`;
            attendanceSubjectSelect.appendChild(option);
        });

        // Restore selection if it still exists
        if (currentVal && subjects.some(s => s.code === currentVal)) {
            attendanceSubjectSelect.value = currentVal;
        } else {
            attendanceSubjectSelect.value = ""; // Reset if not found
        }
    }

    // Student Checkin Dropdown
    if (checkinSubjectSelect) {
        const currentVal = checkinSubjectSelect.value;
        checkinSubjectSelect.innerHTML = '<option value="">-- เลือกวิชา --</option>';
        subjects.forEach(s => {
            const option = document.createElement('option');
            option.value = s.code;
            option.textContent = `${s.code} - ${s.name}`;
            checkinSubjectSelect.appendChild(option);
        });

        if (currentVal && subjects.some(s => s.code === currentVal)) {
            checkinSubjectSelect.value = currentVal;
        } else {
            checkinSubjectSelect.value = "";
        }
    }
}

// Deprecated in favor of API
function saveSubjects() {
    // localStorage.setItem('subjects', JSON.stringify(subjects));
}

// --- Attendance Logic (Admin) ---

attendanceDateInput.addEventListener('change', () => {
    renderAttendanceTable();
});

attendanceSubjectSelect.addEventListener('change', () => {
    renderAttendanceTable();
});

saveAttendanceBtn.addEventListener('click', () => {
    const date = attendanceDateInput.value;
    const subjectCode = attendanceSubjectSelect.value;

    if (!date) return;
    if (!subjectCode) {
        alert('กรุณาเลือกวิชาที่ต้องการบันทึกการเช็คชื่อ');
        return;
    }

    const records = {};
    let savedCount = 0;

    // Only check attendance for Approved students
    const activeStudents = students.filter(s => s.status === 'approved' || !s.status);

    activeStudents.forEach(student => {
        const selected = document.querySelector(`input[name="status-${student.id}"]:checked`);
        if (selected) {
            records[student.id] = selected.value;
            savedCount++;
        }
    });

    if (savedCount === 0 && activeStudents.length > 0) {
        alert('กรุณาเลือกสถานะการมาเรียนอย่างน้อย 1 คน');
        return;
    }

    // Structure: attendanceData[date][subjectCode][studentId]
    if (!attendanceData[date]) attendanceData[date] = {};
    const existingSubjectData = attendanceData[date][subjectCode] || {};

    attendanceData[date][subjectCode] = { ...existingSubjectData, ...records };

    localStorage.setItem('attendanceRecords', JSON.stringify(attendanceData));
    showToast(`บันทึกการเช็คชื่อ ${subjectCode} วันที่ ${date} เรียบร้อยแล้ว`);
    updateAttendanceSummary();
});

function renderAttendanceTable() {
    attendanceListBody.innerHTML = '';
    const date = attendanceDateInput.value;
    const subjectCode = attendanceSubjectSelect.value;

    // Safety check for subjectCode. If empty, show instruction?
    // If Admin selects "All" (empty), maybe just show empty or ask to select.
    // Let's enforce selection for editing.

    const activeStudents = students.filter(s => s.status === 'approved' || !s.status);

    if (activeStudents.length === 0) {
        attendanceEmptyState.classList.remove('hidden');
        attendanceEmptyState.textContent = 'ไม่มีข้อมูลนักเรียน';
        return;
    }

    if (!subjectCode) {
        attendanceEmptyState.classList.remove('hidden');
        attendanceListBody.innerHTML = '';
        // Optional: Change text to "Please select a subject"
        attendanceEmptyState.innerHTML = '<p>กรุณาเลือกวิชาเพื่อทำการเช็คชื่อ</p>';
        return;
    }

    attendanceEmptyState.classList.add('hidden');

    // Get Data
    const dayData = attendanceData[date] || {};
    const currentRecords = dayData[subjectCode] || {};

    // Group by Class
    const classes = [...new Set(activeStudents.map(s => s.class || 'ไม่ระบุ'))].sort();

    // Render Filters
    renderClassFilters('attendance-class-filters', classes, currentAttendanceFilter, (filter) => {
        currentAttendanceFilter = filter;
        renderAttendanceTable();
    });

    const classesToShow = (currentAttendanceFilter === 'all') ? classes : [currentAttendanceFilter];

    classesToShow.forEach(cls => {
        // Header Row
        const headerTr = document.createElement('tr');
        headerTr.innerHTML = `<td colspan="4" class="class-group-header">ระดับชั้น: ${cls}</td>`;
        attendanceListBody.appendChild(headerTr);

        // Filter and Sort
        const classStudents = activeStudents.filter(s => (s.class || 'ไม่ระบุ') === cls);
        classStudents.sort((a, b) => a.no - b.no);

        classStudents.forEach(student => {
            const status = currentRecords[student.id] || '';

            const tr = document.createElement('tr');
            tr.innerHTML = `
                    <td>${student.no}</td>
                    <td>${student.id}</td>
                    <td>${student.prefix}${student.firstname} ${student.lastname}</td>
                    <td>
                        <div class="status-options">
                            <label class="status-option">
                                <input type="radio" name="status-${student.id}" value="present" ${status === 'present' ? 'checked' : ''}>
                                มา
                            </label>
                            <label class="status-option">
                                <input type="radio" name="status-${student.id}" value="absent" ${status === 'absent' ? 'checked' : ''}>
                                ขาด
                            </label>
                            <label class="status-option">
                                <input type="radio" name="status-${student.id}" value="late" ${status === 'late' ? 'checked' : ''}>
                                สาย
                            </label>
                        </div>
                    </td>
                `;
            attendanceListBody.appendChild(tr);
        });
    });

    updateAttendanceSummary();
}


function updateAttendanceSummary() {
    // Count ONLY from current rendered table to reflect checked values
    let p = 0, a = 0, l = 0;

    // We count based on radio checked state in the DOM
    const radios = attendanceListBody.querySelectorAll('input[type="radio"]:checked');
    radios.forEach(radio => {
        if (radio.value === 'present') p++;
        if (radio.value === 'absent') a++;
        if (radio.value === 'late') l++;
    });

    countPresent.textContent = p;
    countAbsent.textContent = a;
    countLate.textContent = l;
}

attendanceListBody.addEventListener('change', (e) => {
    if (e.target.type === 'radio') {
        updateAttendanceSummary();
    }
});

function showToast(message) {
    toast.textContent = message;
    toast.classList.remove('hidden');
    setTimeout(() => {
        toast.classList.add('hidden');
    }, 3000);
}

function formatDate(dateString) {
    if (!dateString) return '';
    const date = new Date(dateString);
    return date.toLocaleDateString('th-TH', { year: 'numeric', month: '2-digit', day: '2-digit' });
}


