/* Student Performance — vanilla JS (localStorage) */
(function () {
  "use strict";

  const KEYS = {
    students: "spps.students.v2",
    session: "spps.session.v2",
  };

  const ADMIN = {
    username: "admin",
    password: "admin123",
    role: "admin",
    displayName: "System Admin",
  };

  const SUBJECTS = [
    "Mathematics",
    "Physics",
    "Chemistry",
    "English",
    "Computer Science",
    "Elective",
  ];

  const DEFAULT_COLLEGE = "SIT degree college, Tumkuru";

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function writeJson(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function getStudents() {
    return readJson(KEYS.students, []);
  }

  function saveStudents(list) {
    writeJson(KEYS.students, list);
  }

  function getSession() {
    return readJson(KEYS.session, null);
  }

  function setSession(user) {
    writeJson(KEYS.session, user);
  }

  function clearSession() {
    localStorage.removeItem(KEYS.session);
  }

  function normalizeId(id) {
    return String(id || "")
      .trim()
      .toLowerCase();
  }

  function normalizeName(name) {
    return String(name || "")
      .trim()
      .replace(/\s+/g, " ")
      .toLowerCase();
  }

  function findByStudentId(studentId) {
    const id = normalizeId(studentId);
    return getStudents().find((s) => normalizeId(s.studentId) === id) || null;
  }

  function studentDisplayName(student) {
    // Prefer `name`; accept legacy `fullName` if present.
    return String(student && (student.name || student.fullName) || "");
  }

  function findByName(name) {
    const n = normalizeName(name);
    return getStudents().find((s) => normalizeName(studentDisplayName(s)) === n) || null;
  }

  /** Match login input against studentId, username, or full name (case-insensitive). */
  function matchesLoginIdentity(student, input) {
    const idOrUser = normalizeId(input);
    const nameKey = normalizeName(input);
    return (
      normalizeId(student.username) === idOrUser ||
      normalizeId(student.studentId) === idOrUser ||
      normalizeName(studentDisplayName(student)) === nameKey
    );
  }

  /** True when profile + 6 marks were saved (not just signup). */
  function isProfileComplete(student) {
    if (!student) return false;
    const marks = Array.isArray(student.marks) ? student.marks : [];
    if (marks.length < SUBJECTS.length) return false;
    if (marks.some((m) => m === "" || m == null || Number.isNaN(Number(m)))) return false;
    if (!String(studentDisplayName(student) || "").trim()) return false;
    if (!String(student.address || "").trim()) return false;
    if (!String(student.phone || "").trim()) return false;
    if (!String(student.branch || "").trim()) return false;
    if (!String(student.year || "").trim()) return false;
    const age = Number(student.age);
    const attendance = Number(student.attendance);
    const studyHours = Number(student.studyHours);
    if (Number.isNaN(age) || age < 10) return false;
    if (Number.isNaN(attendance)) return false;
    if (Number.isNaN(studyHours)) return false;
    return true;
  }

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function averageMarks(marks) {
    const vals = SUBJECTS.map((_, i) => Number(marks[i]));
    if (vals.some((v) => Number.isNaN(v))) return NaN;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  }

  /** Simple client-side prediction from attendance, study hours, avg of 6 marks. */
  function predict(student) {
    const attendance = clamp(Number(student.attendance) || 0, 0, 100);
    const hours = clamp(Number(student.studyHours) || 0, 0, 16);
    const avg = clamp(averageMarks(student.marks) || 0, 0, 100);

    const attendanceNorm = attendance / 100;
    const marksNorm = avg / 100;
    const hoursNorm = clamp(hours / 10, 0, 1);

    const weights = { attendance: 0.32, marks: 0.48, studyHours: 0.2 };
    const raw =
      attendanceNorm * weights.attendance +
      marksNorm * weights.marks +
      hoursNorm * weights.studyHours;
    const score = clamp(raw * 100, 0, 100);

    let grade = "F";
    if (score >= 85) grade = "A";
    else if (score >= 70) grade = "B";
    else if (score >= 55) grade = "C";
    else if (score >= 40) grade = "D";

    let risk = "High";
    if (score >= 70) risk = "Low";
    else if (score >= 50) risk = "Moderate";

    const riskClass =
      risk === "Low" ? "badge--low" : risk === "Moderate" ? "badge--moderate" : "badge--high";

    let narrative;
    if (risk === "High") {
      narrative =
        "Elevated risk. Improve attendance and study hours alongside weaker subjects.";
    } else if (risk === "Moderate") {
      narrative =
        "On a workable trajectory. Steady attendance and a bit more study time should help.";
    } else {
      narrative =
        "Strong projection. Current attendance and study patterns support continued success.";
    }

    return {
      score: Math.round(score * 10) / 10,
      grade,
      risk,
      riskClass,
      avgMarks: Math.round(avg * 10) / 10,
      narrative,
      contributions: {
        attendance: Math.round(attendanceNorm * weights.attendance * 1000) / 10,
        marks: Math.round(marksNorm * weights.marks * 1000) / 10,
        studyHours: Math.round(hoursNorm * weights.studyHours * 1000) / 10,
      },
    };
  }

  function signup(payload) {
    const studentId = String(payload.studentId || "").trim();
    const name = String(payload.name || "").trim().replace(/\s+/g, " ");
    const username = String(payload.username || studentId).trim();
    const password = String(payload.password || "");

    if (!studentId) return { ok: false, error: "Student ID is required." };
    if (!name) return { ok: false, error: "Name is required." };
    if (!username) return { ok: false, error: "Username is required." };
    if (password.length < 4) return { ok: false, error: "Password must be at least 4 characters." };
    if (normalizeId(username) === ADMIN.username) {
      return { ok: false, error: "That username is reserved." };
    }
    if (findByStudentId(studentId)) {
      return { ok: false, error: "Student ID already exists. Choose a unique ID." };
    }
    if (findByName(name)) {
      return { ok: false, error: "A student with this name already exists." };
    }
    const users = getStudents();
    if (users.some((s) => normalizeId(s.username) === normalizeId(username))) {
      return { ok: false, error: "Username already taken." };
    }

    // Signup collects only ID, name, password. Profile + marks are filled after login.
    const record = {
      studentId,
      username,
      password,
      name,
      age: "",
      address: "",
      phone: "",
      college: DEFAULT_COLLEGE,
      branch: "",
      year: "",
      attendance: "",
      studyHours: "",
      marks: SUBJECTS.map(function () {
        return "";
      }),
      createdAt: new Date().toISOString(),
    };

    users.unshift(record);
    saveStudents(users);
    setSession({
      role: "student",
      username: record.username,
      studentId: record.studentId,
      displayName: record.name,
    });
    return { ok: true, student: record };
  }

  function updateStudentProfile(studentId, payload) {
    const list = getStudents();
    const idx = list.findIndex((s) => normalizeId(s.studentId) === normalizeId(studentId));
    if (idx < 0) return { ok: false, error: "Student not found." };

    const current = list[idx];
    const name = String(payload.name || "").trim().replace(/\s+/g, " ");
    if (!name) return { ok: false, error: "Name is required." };

    const nameClash = list.find(
      (s) =>
        normalizeId(s.studentId) !== normalizeId(studentId) &&
        normalizeName(studentDisplayName(s)) === normalizeName(name)
    );
    if (nameClash) return { ok: false, error: "A student with this name already exists." };

    const marks = SUBJECTS.map((_, i) => Number(payload.marks[i]));
    if (marks.some((m) => Number.isNaN(m) || m < 0 || m > 100)) {
      return { ok: false, error: "Enter valid marks (0–100) for all 6 subjects." };
    }

    const next = {
      ...current,
      name,
      age: Number(payload.age),
      address: String(payload.address || "").trim(),
      phone: String(payload.phone || "").trim(),
      college: DEFAULT_COLLEGE,
      branch: String(payload.branch || "").trim(),
      year: String(payload.year || "").trim(),
      attendance: Number(payload.attendance),
      studyHours: Number(payload.studyHours),
      marks,
      updatedAt: new Date().toISOString(),
    };

    if (Number.isNaN(next.age) || next.age < 10 || next.age > 80) {
      return { ok: false, error: "Enter a valid age." };
    }
    if (Number.isNaN(next.attendance) || next.attendance < 0 || next.attendance > 100) {
      return { ok: false, error: "Attendance must be 0–100%." };
    }
    if (Number.isNaN(next.studyHours) || next.studyHours < 0 || next.studyHours > 16) {
      return { ok: false, error: "Study hours must be 0–16." };
    }
    if (!next.address || !next.phone || !next.branch || !next.year) {
      return { ok: false, error: "Please fill address, phone, branch, and year." };
    }

    list[idx] = next;
    saveStudents(list);
    const session = getSession();
    if (session && session.role === "student") {
      setSession({ ...session, displayName: next.name });
    }
    return { ok: true, student: next };
  }

  function login(username, password, expectedRole) {
    const u = String(username || "").trim();
    const p = String(password || "");

    if (normalizeId(u) === ADMIN.username && p === ADMIN.password) {
      if (expectedRole && expectedRole !== "admin") {
        return { ok: false, error: "Switch to the Admin tab for this account." };
      }
      const user = {
        role: "admin",
        username: ADMIN.username,
        displayName: ADMIN.displayName,
      };
      setSession(user);
      return { ok: true, user };
    }

    // Passwords are stored in plain text (demo app). Match identity by
    // studentId OR username OR full name (case-insensitive, trimmed).
    const student =
      getStudents().find((s) => matchesLoginIdentity(s, u) && String(s.password || "") === p) ||
      null;

    if (!student) return { ok: false, error: "Invalid username/student ID or password." };
    if (expectedRole && expectedRole !== "student") {
      return { ok: false, error: "Switch to the Student tab for this account." };
    }

    const user = {
      role: "student",
      username: student.username,
      studentId: student.studentId,
      displayName: studentDisplayName(student),
    };
    setSession(user);
    return { ok: true, user };
  }

  function logout() {
    clearSession();
  }

  function requireRole(role, redirect) {
    const session = getSession();
    if (!session || session.role !== role) {
      window.location.href = redirect || "login.html";
      return null;
    }
    return session;
  }

  function searchStudents(query) {
    const q = String(query || "")
      .trim()
      .toLowerCase();
    if (!q) return getStudents();
    return getStudents().filter(
      (s) =>
        normalizeId(s.studentId).includes(q) ||
        normalizeName(s.name).includes(q) ||
        normalizeId(s.username).includes(q)
    );
  }

  function renderHeaderUser(el) {
    if (!el) return;
    const session = getSession();
    if (!session) {
      el.textContent = "";
      return;
    }
    el.textContent = session.displayName + " · " + session.role;
  }

  function fillPredictionBox(container, student) {
    if (!container || !student) return;
    const p = predict(student);
    container.innerHTML =
      '<div class="result">' +
      '<div class="result__score">' +
      p.score +
      "</div>" +
      '<div class="result__meta">' +
      '<span class="badge ' +
      p.riskClass +
      '">Risk: ' +
      p.risk +
      "</span>" +
      '<span class="badge badge--low">Grade ' +
      p.grade +
      "</span>" +
      "<span class=\"chip\">Avg marks " +
      p.avgMarks +
      "</span>" +
      "</div>" +
      '<p class="desc" style="margin-top:1rem">' +
      p.narrative +
      "</p>" +
      "</div>" +
      '<div class="stats" style="margin-top:1rem">' +
      '<div class="stat"><small>Attendance</small><strong>' +
      p.contributions.attendance +
      "</strong></div>" +
      '<div class="stat"><small>Marks</small><strong>' +
      p.contributions.marks +
      "</strong></div>" +
      '<div class="stat"><small>Study hours</small><strong>' +
      p.contributions.studyHours +
      "</strong></div>" +
      '<div class="stat"><small>Attendance %</small><strong>' +
      student.attendance +
      "%</strong></div>" +
      "</div>";
  }

  function marksInputsHtml(values) {
    return SUBJECTS.map(function (label, i) {
      const v = values && values[i] != null ? values[i] : "";
      return (
        '<div class="field">' +
        "<label for=\"mark" +
        i +
        '">' +
        label +
        " (0–100)</label>" +
        '<input id="mark' +
        i +
        '" name="mark' +
        i +
        '" type="number" min="0" max="100" step="0.1" required value="' +
        v +
        '">' +
        "</div>"
      );
    }).join("");
  }

  function readMarksFromForm(form) {
    return SUBJECTS.map(function (_, i) {
      return form.elements["mark" + i].value;
    });
  }

  window.SPPS = {
    SUBJECTS,
    DEFAULT_COLLEGE,
    getStudents,
    getSession,
    signup,
    updateStudentProfile,
    login,
    logout,
    requireRole,
    searchStudents,
    findByStudentId,
    isProfileComplete,
    predict,
    renderHeaderUser,
    fillPredictionBox,
    marksInputsHtml,
    readMarksFromForm,
    averageMarks,
  };
})();
