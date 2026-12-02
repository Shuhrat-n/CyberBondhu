// ============================================
// CYBERBONDHU - MAIN JAVASCRIPT
// ============================================

const $ = (id) => document.getElementById(id);


// ---------- PAGE NAVIGATION ----------

function showPage(pageId) {
    document.querySelectorAll(".page").forEach(page => {
        page.classList.add("hidden");
    });

    const selectedPage = $(pageId);

    if (selectedPage) {
        selectedPage.classList.remove("hidden");
    }
     // Show nav only if not on login/register
    const nav = document.querySelector(".navigation");
    if (pageId === "login" || pageId === "register" || !jwtToken) {
        nav.style.display = "none";
    } else {
        nav.style.display = "flex";
    }

    // Highlight the active navigation button
    document.querySelectorAll(".navigation button").forEach(button => {
        const isActive = button.dataset.page === pageId;
        button.classList.toggle("is-active", isActive);

        if (isActive) {
            button.setAttribute("aria-current", "page");
        } else {
            button.removeAttribute("aria-current");
        }
    });

    window.scrollTo({ top: 0, behavior: "smooth" });

    if (pageId !== "game") {
        document.body.classList.remove("in-lesson");
    }

    // Opening the game always starts at the learning path.
    if (pageId === "game") {
        openGamePath();
    }
}


// ============================================
// CONFIGURATION
// ============================================

const BASE_URL = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
    ? "http://localhost:8080"
    : "https://spotlight-finalist-refill.ngrok-free.dev";

const API_BASE_URL = `${BASE_URL}/api/vault`;
const AUTH_URL = `${BASE_URL}/api/auth`;
const GAME_API_URL = `${BASE_URL}/api/game`;
const WEBAUTHN_URL = `${BASE_URL}/api/webauthn`;

let jwtToken = null;
let currentVaultData = [];


// ---------- API HELPER ----------

async function apiRequest(url, options = {}) {
    if (!jwtToken) {
        throw new Error("You are not signed in yet. Make sure the backend is running, then try again.");
    }

    const response = await fetch(url, {
        ...options,
        headers: {
            ...(options.headers || {}),
            "Authorization": `Bearer ${jwtToken}`
        }
    });

    if (!response.ok) {
        let message = "Something went wrong.";

        try {
            const errorData = await response.json();
            message = errorData.error || errorData.message || message;
        } catch (_) {
            message = response.statusText || message;
        }

        throw new Error(message);
    }

    if (response.status === 204) {
        return null;
    }

    return response.json();
}

// ---------- AUTHENTICATION ----------

// On page load, check if a token exists
function checkAuth() {
    const token = localStorage.getItem("jwtToken");
    const nav = document.querySelector(".navigation");
    if (token) {
        jwtToken = token;
        if (nav) nav.style.display = "flex";
        showPage("home");
        updateStats();
        loadVaultEntries();
        loadGameProgress();
        refreshBioStatus();
    } else {
        jwtToken = null;
        if (nav) nav.style.display = "none";
        showPage("login");
        refreshBioStatus();
    }
}

// Login form submit
document.getElementById("loginForm").addEventListener("submit", async function(event) {
    event.preventDefault();
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

    try {
        const response = await fetch(`${AUTH_URL}/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password })
        });

        if (!response.ok) throw new Error("Invalid email or password");

        const data = await response.json();
        jwtToken = data.token;
        localStorage.setItem("jwtToken", jwtToken);
        $("bioEmail").value = email;
        $("loginBioEmail").value = email;

        showPage("home");
        updateStats();
        await loadVaultEntries();
        await loadGameProgress();
        await refreshBioStatus();

        alert("Login successful!");

    } catch (error) {
        alert("Login failed: " + error.message);
    }
});

// Register form submit
document.getElementById("registerForm").addEventListener("submit", async function(event) {
    event.preventDefault();
    const fullName = document.getElementById("regFullName").value.trim();
    const email = document.getElementById("regEmail").value.trim();
    const password = document.getElementById("regPassword").value;

    try {
        const response = await fetch(`${AUTH_URL}/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ fullName, email, password })
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(errorText);
        }

        $("loginEmail").value = email;
        $("loginBioEmail").value = email;
        alert("Registration successful! Please log in.");
        showPage("login");

    } catch (error) {
        alert("Registration failed: " + error.message);
    }
});

// Logout function (optional, but good for demo)
function logout() {
    jwtToken = null;
    currentVaultData = [];
    localStorage.removeItem("jwtToken");
    showPage("login");
    $("loginEmail").value = "";
    $("loginPassword").value = "";
}

// ---------- LOGIN ----------

// ============================================
// PASSWORD VAULT - READ
// ============================================

async function loadVaultEntries() {
    const vaultList = $("vaultList");

    if (!vaultList) return;

    vaultList.textContent = "Loading your saved passwords...";

    try {
        const data = await apiRequest(API_BASE_URL);

        if (!Array.isArray(data)) {
            throw new Error("Unexpected response from the server.");
        }

        currentVaultData = data;
        vaultList.replaceChildren();

        if (data.length === 0) {
            const emptyMessage = document.createElement("p");
            emptyMessage.textContent = "You have not saved any passwords yet.";
            vaultList.appendChild(emptyMessage);
            return;
        }

        data.forEach(item => {
            const card = document.createElement("div");
            card.className = "vault-item";

            const info = document.createElement("div");
            info.className = "vault-info";

            const heading = document.createElement("h3");
            heading.textContent = item.siteName;

            const website = document.createElement("p");
            website.textContent = `Website: ${item.siteUrl}`;

            const username = document.createElement("p");
            username.textContent = `Username: ${item.accountUsername}`;

            const passwordLine = document.createElement("p");

            const passwordLabel = document.createElement("strong");
            passwordLabel.textContent = "Password: ";

            const passwordSpan = document.createElement("span");
            passwordSpan.id = `pass-${item.entryId}`;
            passwordSpan.className = "password-hidden";
            passwordSpan.textContent = "••••••••";

            passwordLine.append(passwordLabel, passwordSpan);
            info.append(heading, website, username, passwordLine);

            const actions = document.createElement("div");
            actions.className = "vault-actions";

            const viewButton = document.createElement("button");
            viewButton.type = "button";
            viewButton.className = "view-btn";
            viewButton.textContent = "Show password";
            viewButton.addEventListener("click", () => {
                toggleView(item.entryId, viewButton);
            });

            const editButton = document.createElement("button");
            editButton.type = "button";
            editButton.className = "edit-btn";
            editButton.textContent = "Edit";
            editButton.addEventListener("click", () => {
                editVaultItem(item.entryId);
            });

            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "delete-btn";
            deleteButton.textContent = "Delete";
            deleteButton.addEventListener("click", () => {
                deleteVaultItem(item.entryId);
            });

            actions.append(viewButton, editButton, deleteButton);
            card.append(info, actions);
            vaultList.appendChild(card);
        });

    } catch (error) {
        console.error("Vault loading error:", error);
        vaultList.textContent = error.message;
    }
}


// ============================================
// PASSWORD VAULT - ENCRYPTION DATA FORMAT
// ============================================

function getEncryptionParts(item) {
    if (item.salt) {
        return {
            salt: item.salt,
            iv: item.iv,
            ciphertext: item.encryptedPassword
        };
    }

    // Compatibility with older project records (salt:ciphertext)
    if (item.encryptedPassword && item.encryptedPassword.includes(":")) {
        const separator = item.encryptedPassword.indexOf(":");

        return {
            salt: item.encryptedPassword.substring(0, separator),
            iv: item.iv,
            ciphertext: item.encryptedPassword.substring(separator + 1)
        };
    }

    // Fingerprint-era records have no salt: the key comes from your fingerprint.
    if (item.encryptedPassword && item.iv) {
        return {
            salt: null,
            iv: item.iv,
            ciphertext: item.encryptedPassword
        };
    }

    throw new Error("This saved entry has incomplete encryption information.");
}


// ============================================
// PASSWORD VAULT - SHOW / HIDE PASSWORD
// ============================================

async function toggleView(entryId, button) {
    const passSpan = $(`pass-${entryId}`);
    if (!passSpan || !button) return;

    // Hide if already visible
    if (!passSpan.classList.contains("password-hidden")) {
        passSpan.textContent = "••••••••";
        passSpan.classList.add("password-hidden");
        button.textContent = "Show password";
        return;
    }

    const item = currentVaultData.find(entry => entry.entryId === entryId);
    if (!item) return;

    try {
        // 1. Unlock with fingerprint
        const vaultKey = await getVaultKeyWithFallback(jwtToken);

        // 2. Decrypt the password using the vault key
        const encryptedParts = getEncryptionParts(item);
        const iv = b64u.dec(encryptedParts.iv);
        const ct = b64u.dec(encryptedParts.ciphertext);

        const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, vaultKey, ct);
        const decryptedData = JSON.parse(new TextDecoder().decode(decrypted));

        passSpan.textContent = decryptedData.password;
        passSpan.classList.remove("password-hidden");
        button.textContent = "Hide password";

    } catch (error) {
        console.error("Decryption error:", error);
        alert(friendlyBioError(error));
    }
}


// ============================================
// PASSWORD VAULT - CREATE / UPDATE
// ============================================

const vaultForm = $("vaultForm");

vaultForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const entryId = $("entryId").value;
    const isEditing = entryId !== "";

    const siteName = $("siteName").value.trim();
    const siteUrl = $("siteUrl").value.trim();
    const accountUsername = $("accountUsername").value.trim();
    const rawPassword = $("accountPassword").value;

    if (!siteName || !siteUrl || !accountUsername) {
        alert("Please complete all required information.");
        return;
    }

    let encryptedPassword;
    let salt;
    let iv;

    try {
        if (rawPassword !== "") {
            // 1. Unlock with fingerprint to get the vault key
            const vaultKey = await getVaultKeyWithFallback(jwtToken);

            // 2. Encrypt the password using the vault key
            const ivBytes = crypto.getRandomValues(new Uint8Array(12));
            const ct = await crypto.subtle.encrypt(
                { name: "AES-GCM", iv: ivBytes },
                vaultKey,
                new TextEncoder().encode(JSON.stringify({ password: rawPassword }))
            );

            encryptedPassword = b64u.enc(ct);
            iv = b64u.enc(ivBytes);
            salt = null; // No salt needed: the key comes from the fingerprint

        } else if (isEditing) {
            const oldEntry = currentVaultData.find(item => item.entryId === Number(entryId));
            if (!oldEntry) throw new Error("The existing vault entry could not be found.");
            const oldEncryption = getEncryptionParts(oldEntry);
            encryptedPassword = oldEncryption.ciphertext;
            salt = oldEncryption.salt;
            iv = oldEncryption.iv;

        } else {
            alert("Please enter a password.");
            return;
        }

        const newEntry = { siteName, siteUrl, accountUsername, encryptedPassword, salt, iv };

        const url = isEditing ? `${API_BASE_URL}/${entryId}` : API_BASE_URL;
        const method = isEditing ? "PUT" : "POST";

        await apiRequest(url, {
            method: method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(newEntry)
        });

        alert(
            isEditing
                ? "Password entry updated successfully!"
                : "Password encrypted and saved successfully!"
        );

        resetForm();
        await loadVaultEntries();

    } catch (error) {
        console.error("Save error:", error);
        alert("Unable to save the password: " + friendlyBioError(error));
    }
});


// ============================================
// PASSWORD VAULT - EDIT / RESET / DELETE
// ============================================

function editVaultItem(entryId) {
    const item = currentVaultData.find(entry => entry.entryId === entryId);

    if (!item) return;

    $("formTitle").textContent = "Edit Saved Password";
    $("submitBtn").textContent = "Update Password";
    $("cancelBtn").style.display = "inline-block";

    $("entryId").value = item.entryId;
    $("siteName").value = item.siteName;
    $("siteUrl").value = item.siteUrl;
    $("accountUsername").value = item.accountUsername;

    // Leave password blank to keep the old encrypted password.
    $("accountPassword").value = "";
    $("accountPassword").placeholder =
        "Enter a new password, or leave blank to keep the current one.";
    $("accountPassword").required = false;

    window.scrollTo({ top: 0, behavior: "smooth" });
}

function resetForm() {
    $("vaultForm").reset();

    $("entryId").value = "";
    $("formTitle").textContent = "Add a New Password";
    $("submitBtn").textContent = "Save Password";
    $("cancelBtn").style.display = "none";
    $("accountPassword").placeholder = "";
    $("accountPassword").required = true;
}

async function deleteVaultItem(entryId) {
    const confirmed = confirm("Are you sure you want to delete this saved password?");

    if (!confirmed) return;

    try {
        await apiRequest(
            `${API_BASE_URL}/${entryId}`,
            { method: "DELETE" }
        );

        alert("Password entry deleted.");
        await loadVaultEntries();

    } catch (error) {
        console.error("Delete error:", error);
        alert("Unable to delete this entry: " + error.message);
    }
}


// ============================================
// SAFETY GAME - SAVED LEARNING STATS
// (XP, streak and lessons finished are stored in this browser)
// ============================================

const LESSON_SIZE = 5;          // scenarios per lesson
const MIN_LESSONS = 6;          // minimum nodes on the path
const XP_PER_CORRECT = 10;
const STORE_KEY = "cyberbondhu.learning.v1";

function loadLearning() {
    const fresh = { xp: 0, streak: 0, lastDay: null, lessonsDone: 0 };

    try {
        const raw = localStorage.getItem(STORE_KEY);
        if (!raw) return fresh;

        const data = JSON.parse(raw);
        return {
            xp: Number(data.xp) || 0,
            streak: Number(data.streak) || 0,
            lastDay: typeof data.lastDay === "string" ? data.lastDay : null,
            lessonsDone: Number(data.lessonsDone) || 0
        };
    } catch (_) {
        return fresh;
    }
}

let learning = loadLearning();

function saveLearning() {
    try {
        localStorage.setItem(STORE_KEY, JSON.stringify(learning));
    } catch (_) {
        // Storage can be blocked. The game still works for this visit.
    }
}

function dayKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

function yesterdayKey() {
    const date = new Date();
    date.setDate(date.getDate() - 1);
    return dayKey(date);
}

// A streak only counts if you practiced today or yesterday.
function currentStreak() {
    if (!learning.lastDay) return 0;
    const alive = learning.lastDay === dayKey() || learning.lastDay === yesterdayKey();
    return alive ? learning.streak : 0;
}

function recordPracticeToday() {
    const today = dayKey();
    if (learning.lastDay === today) return;

    learning.streak = learning.lastDay === yesterdayKey() ? learning.streak + 1 : 1;
    learning.lastDay = today;
}

function updateStats() {
    $("statStreak").textContent = currentStreak();
    $("statXp").textContent = learning.xp;
    $("statLessons").textContent = learning.lessonsDone;
}


// ============================================
// SAFETY GAME - LEARNING PATH
// ============================================

let totalScenarioCount = 0;     // filled from /api/game/progress
let lessonLoading = false;

const PATH_SHIFTS = [0, 54, 84, 54, 0, -54, -84, -54];
const PATH_DECOR = { 1: "doyel", 3: "shiyal", 5: "bagha" };

function totalLessons() {
    return Math.max(MIN_LESSONS, Math.ceil(totalScenarioCount / LESSON_SIZE));
}

function showGameView(view) {
    document.body.classList.toggle("in-lesson", view === "lesson");
    $("gamePathView").classList.toggle("hidden", view !== "path");
    $("gameLessonView").classList.toggle("hidden", view !== "lesson");
    $("gameCompleteView").classList.toggle("hidden", view !== "complete");
}

function showGameNotice(message) {
    const notice = $("gameNotice");
    if (!notice) return;

    notice.textContent = message || "";
    notice.classList.toggle("hidden", !message);
}

function openGamePath() {
    showGameView("path");
    hideFeedback();
    showGameNotice("");
    updateStats();
    renderPath();
}

function renderPath() {
    const list = $("pathNodes");
    if (!list) return;

    list.replaceChildren();

    const total = totalLessons();
    const done = Math.min(learning.lessonsDone, total);

    for (let i = 0; i < total; i++) {
        const state = i < done ? "done" : i === done ? "current" : "locked";
        const isFinal = i === total - 1;
        const shift = PATH_SHIFTS[i % PATH_SHIFTS.length];

        const item = document.createElement("li");
        const wrap = document.createElement("div");
        wrap.className = "node-wrap";
        wrap.style.setProperty("--shift", `${shift}px`);

        const node = document.createElement("button");
        node.type = "button";
        node.className = `path-node ${state}`;

        const stateText = state === "done" ? "completed" : state === "current" ? "start here" : "locked";
        node.setAttribute("aria-label", `${isFinal ? "Final challenge" : `Lesson ${i + 1}`}, ${stateText}`);

        if (isFinal) {
            node.textContent = "🏆";
        } else {
            node.textContent = state === "done" ? "✓" : state === "current" ? "★" : "🔒";
        }

        if (state === "locked") {
            node.disabled = true;
        } else {
            node.addEventListener("click", () => startLesson(i));
        }

        if (state === "current") {
            const bubble = document.createElement("span");
            bubble.className = "start-bubble";
            bubble.textContent = "START";
            node.append(bubble);
        }

        const label = document.createElement("span");
        label.className = "node-label";
        label.textContent = isFinal ? "Final challenge" : `Lesson ${i + 1}`;

        wrap.append(node, label);
        item.append(wrap);

        // Characters wait beside some of the lessons.
        const decor = PATH_DECOR[i];
        if (decor && i < total - 1) {
            const img = document.createElement("img");
            img.src = `assets/${decor}.jpg`;
            img.alt = "";
            img.className = `path-decor ${shift > 0 ? "left" : "right"}`;
            item.append(img);
        }

        list.appendChild(item);
    }
}


// ============================================
// SAFETY GAME - LESSON
// ============================================

let lesson = {
    index: 0,
    scenarios: [],
    current: 0,
    answered: 0,
    correct: 0,
    xp: 0,
    locked: false,
    afterFeedback: "next"
};

const SAFE_TITLES = ["Safe choice!", "Sharp eyes!", "Well spotted!"];
const UNSAFE_TITLES = ["Be careful!", "Not quite!", "Watch out!"];

async function startLesson(lessonIndex) {
    if (lessonLoading || lessonIndex > learning.lessonsDone) return;

    lessonLoading = true;
    showGameNotice("");

    try {
        const scenarios = await apiRequest(
            `${GAME_API_URL}/start?lang=en&limit=${LESSON_SIZE}`
        );

        if (!Array.isArray(scenarios) || scenarios.length === 0) {
            throw new Error("No game scenarios are available.");
        }

        lesson = {
            index: lessonIndex,
            scenarios: scenarios,
            current: 0,
            answered: 0,
            correct: 0,
            xp: 0,
            locked: false,
            afterFeedback: "next"
        };

        showGameView("lesson");
        displayQuestion();
        window.scrollTo({ top: 0, behavior: "smooth" });

    } catch (error) {
        console.error("Game loading error:", error);
        showGameNotice(error.message || "Unable to load the lesson. Please try again.");
    } finally {
        lessonLoading = false;
    }
}

function updateLessonProgress() {
    const total = lesson.scenarios.length || 1;
    const percent = Math.round((lesson.answered / total) * 100);

    $("lessonProgressFill").style.width = `${percent}%`;
    $("lessonProgressTrack").setAttribute("aria-valuenow", String(percent));
}

function displayQuestion() {
    const scenario = lesson.scenarios[lesson.current];
    if (!scenario) return;

    lesson.locked = false;

    $("gameScenarioCount").textContent =
        `${lesson.current + 1} / ${lesson.scenarios.length}`;
    $("gameScenarioTitle").textContent = scenario.title;
    $("gameMessage").textContent = scenario.message;

    const choices = $("gameChoices");
    choices.replaceChildren();

    scenario.choices.forEach((choice, position) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "choice";
        button.dataset.choiceId = String(choice.id);

        const key = document.createElement("span");
        key.className = "choice-key";
        key.textContent = String(position + 1);
        key.setAttribute("aria-hidden", "true");

        const text = document.createElement("span");
        text.textContent = choice.text;

        button.append(key, text);
        button.addEventListener("click", () => {
            answerChoice(scenario, choice, button);
        });

        choices.appendChild(button);
    });

    hideFeedback();
    updateLessonProgress();
}

async function answerChoice(scenario, choice, button) {
    if (lesson.locked) return;
    lesson.locked = true;

    const buttons = [...$("gameChoices").querySelectorAll(".choice")];
    buttons.forEach(b => { b.disabled = true; });
    button.classList.add("selected");

    try {
        const result = await apiRequest(`${GAME_API_URL}/submit?lang=en`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                scenarioId: scenario.id,
                choiceId: choice.id
            })
        });

        const safe = result.safe === true;

        // Colour the buttons
        buttons.forEach(b => {
            b.classList.remove("selected");

            if (String(result.correctChoiceId) === b.dataset.choiceId) {
                b.classList.add("correct");
            } else if (b === button && !safe) {
                b.classList.add("wrong");
            } else {
                b.classList.add("dim");
            }
        });

        lesson.answered++;

        if (safe) {
            lesson.correct++;
            lesson.xp += XP_PER_CORRECT;
            learning.xp += XP_PER_CORRECT;
            saveLearning();
            updateStats();
        }

        updateLessonProgress();

        const titles = safe ? SAFE_TITLES : UNSAFE_TITLES;

        showFeedback({
            type: safe ? "safe" : "danger",
            character: safe ? "bagha" : "doyel",
            title: titles[(lesson.answered - 1) % titles.length],
            message: result.feedback || "Thank you for answering.",
            safest: safe ? "" : `The safest action: ${result.correctChoiceText || ""}`,
            after: "next",
            button: lesson.current >= lesson.scenarios.length - 1 ? "Finish" : "Continue"
        });

        loadGameProgress(); // refresh the Home ring in the background

    } catch (error) {
        console.error("Answer submission error:", error);

        lesson.locked = false;
        button.classList.remove("selected");
        buttons.forEach(b => { b.disabled = false; });

        showFeedback({
            type: "danger",
            character: "doyel",
            title: "Connection problem",
            message: error.message || "Unable to submit your answer. Please try again.",
            safest: "",
            after: "dismiss",
            button: "Try again"
        });
    }
}

function showFeedback({ type, character, title, message, safest, after, button }) {
    const sheet = $("gameFeedback");

    sheet.className = `feedback-sheet ${type}`;
    $("feedbackChar").src = `assets/${character}.jpg`;
    $("feedbackTitle").textContent = (type === "safe" ? "✅ " : "⚠️ ") + title;
    $("feedbackMessage").textContent = message;

    const safestLine = $("feedbackSafest");
    safestLine.textContent = safest;
    safestLine.classList.toggle("hidden", !safest);

    lesson.afterFeedback = after;

    const nextButton = $("gameNextBtn");
    nextButton.textContent = button;

    $("gameLessonView").classList.add("has-feedback");
    nextButton.focus({ preventScroll: true });

    // Scroll just enough so the coloured answers stay visible above the panel.
    requestAnimationFrame(() => {
        const choicesBottom = $("gameChoices").getBoundingClientRect().bottom;
        const visibleBottom = window.innerHeight - sheet.offsetHeight - 16;
        const overflow = choicesBottom - visibleBottom;

        if (overflow > 0) {
            window.scrollBy({ top: overflow, behavior: "smooth" });
        }
    });
}

function hideFeedback() {
    const sheet = $("gameFeedback");
    if (!sheet) return;

    sheet.className = "feedback-sheet hidden";
    $("gameLessonView").classList.remove("has-feedback");
}

function onContinue() {
    if (lesson.afterFeedback === "dismiss") {
        hideFeedback();
        return;
    }

    hideFeedback();

    if (lesson.current >= lesson.scenarios.length - 1) {
        finishLesson();
        return;
    }

    lesson.current++;
    displayQuestion();
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function finishLesson() {
    const total = lesson.scenarios.length;
    const accuracy = total === 0 ? 0 : Math.round((lesson.correct / total) * 100);
    const isFinalLesson = lesson.index === totalLessons() - 1;

    recordPracticeToday();

    // Only the newest lesson unlocks the next one. Replays do not.
    if (lesson.index === learning.lessonsDone) {
        learning.lessonsDone = Math.min(learning.lessonsDone + 1, totalLessons());
    }

    saveLearning();
    updateStats();

    let message;

    if (isFinalLesson && lesson.index === learning.lessonsDone - 1) {
        message = "You finished the whole path. Sheyal Pondit has no tricks left for you!";
    } else if (accuracy === 100) {
        message = "Perfect score! Sheyal Pondit could not fool you.";
    } else if (accuracy >= 60) {
        message = "Nice work! Keep practicing to beat all of Sheyal Pondit's tricks.";
    } else {
        message = "Good try! Every mistake teaches you a new warning sign.";
    }

    $("completeTitle").textContent = accuracy >= 60 ? "Lesson complete!" : "Lesson finished!";
    $("completeMessage").textContent = message;
    $("completeXp").textContent = `+${lesson.xp}`;
    $("completeAccuracy").textContent = `${accuracy}%`;
    $("completeStreak").textContent = currentStreak();

    showGameView("complete");
    window.scrollTo({ top: 0, behavior: "smooth" });

    loadGameProgress();
}

function quitLesson() {
    if (lesson.answered > 0 &&
        !confirm("Quit this lesson? Your answers so far are already saved.")) {
        return;
    }

    openGamePath();
}


// ---------- DASHBOARD PROGRESS (Home page ring) ----------

async function loadGameProgress() {
    const circle = $("gameProgressCircle");
    const percentText = $("gameProgressPercent");
    const progressText = $("gameProgressText");

    if (!circle || !percentText || !progressText) return;

    try {
        const progress = await apiRequest(`${GAME_API_URL}/progress`);

        const percent = Math.max(0, Math.min(100, Number(progress.safetyPercent) || 0));

        circle.style.setProperty("--progress", `${percent}%`);
        circle.setAttribute("aria-valuenow", String(percent));
        percentText.textContent = `${percent}%`;

        progressText.textContent =
            `${progress.completedScenarios} of ${progress.totalScenarios} scenarios completed`;

        totalScenarioCount = Number(progress.totalScenarios) || 0;

        // Keep the path the right length once we know the scenario count.
        if (!$("gamePathView").classList.contains("hidden")) {
            renderPath();
        }

    } catch (error) {
        console.error("Game progress error:", error);
        progressText.textContent = "Your game progress could not be loaded.";
    }
}


// ============================================
// SCAM MESSAGE CHECKER
// ============================================

async function checkMessage() {
    const messageInput = $("messageInput");
    const result = $("result");
    const message = messageInput.value.trim();

    result.replaceChildren();
    result.className = "result";

    if (message.length === 0) {
        result.textContent = "Please paste a message before checking.";
        result.classList.add("warning");
        return;
    }

    result.textContent = "Analyzing message securely...";

    try {
        // Call backend using the existing API helper
        const response = await apiRequest(`${BASE_URL}/api/scam/check`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message: message, lang: "en" })
        });

        const heading = document.createElement("h2");

        if (response.riskLevel === "HIGH") {
            result.classList.add("warning");
            heading.textContent = "⚠️ Warning: High Risk Detected";
        } else if (response.riskLevel === "MEDIUM") {
            result.classList.add("warning");
            heading.textContent = "⚡ Caution: Possible Scam";
        } else {
            result.classList.add("safe");
            heading.textContent = "✅ No Common Warning Signs Detected";
        }

        const explanationList = document.createElement("ul");
        (Array.isArray(response.explanations) ? response.explanations : []).forEach(exp => {
            const li = document.createElement("li");
            li.textContent = exp;
            explanationList.appendChild(li);
        });

        result.replaceChildren(heading, explanationList);

    } catch (error) {
        console.error("Backend error:", error);
        result.className = "result warning";
        result.textContent = "Error connecting to the secure server. Please ensure you are logged in.";
    }
}
/////////////////////////////////////// 
//const API = "http://localhost:8080/api";
const API = `${BASE_URL}/api`;
const PRF_SALT = new TextEncoder().encode("cyberbondhu-vault-v1");

const b64u = {
    enc: (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)))
        .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
    dec: (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)),
};

// --- vault key + wrapping ---
const newVaultKey = () =>
    crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);

async function kek(secret) {
    const base = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
        { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: new TextEncoder().encode("vault-key-wrap") },
        base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

async function wrapVaultKey(vaultKey, secret) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const raw = await crypto.subtle.exportKey("raw", vaultKey);
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await kek(secret), raw);
    return b64u.enc(iv) + "." + b64u.enc(ct);
}

async function unwrapVaultKey(wrapped, secret) {
    const [iv, ct] = wrapped.split(".").map(b64u.dec);
    const raw = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, await kek(secret), ct);
    return crypto.subtle.importKey("raw", raw, "AES-GCM", true, ["encrypt", "decrypt"]);
}

// --- ask the fingerprint sensor for the PRF secret ---
async function prfSecret(credentialIds) {
    const assertion = await navigator.credentials.get({
        publicKey: {
            challenge: crypto.getRandomValues(new Uint8Array(32)),
            allowCredentials: credentialIds.map(id => ({ type: "public-key", id })),
            userVerification: "required",
            extensions: { prf: { eval: { first: PRF_SALT } } },
        }
    });

    const secret = assertion.getClientExtensionResults().prf?.results?.first;
    if (!secret) throw new Error("PRF_UNSUPPORTED");

    return { secret, credentialId: b64u.enc(assertion.rawId) };
}

async function readError(response, fallback) {
    try {
        const data = await response.json();
        return data.error || data.message || fallback;
    } catch (_) {
        return fallback;
    }
}

// --- list this user's enrolled fingerprints ---
async function fetchCredentials(token) {
    const res = await fetch(`${API}/webauthn/credentials`, {
        headers: { Authorization: `Bearer ${token}` }
    });

    if (!res.ok) throw new Error("Could not check your fingerprint settings.");
    return res.json();
}

// Password fallback: the master password wraps the same random vault key.
// The password itself is never sent to or stored by the backend.
async function derivePasswordWrapKey(password, salt) {
    const material = await crypto.subtle.importKey(
        "raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]
    );
    return crypto.subtle.deriveKey(
        { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
        material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]
    );
}

async function wrapVaultKeyWithPassword(vaultKey, password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const rawKey = await crypto.subtle.exportKey("raw", vaultKey);
    const wrappingKey = await derivePasswordWrapKey(password, salt);
    const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, wrappingKey, rawKey);
    return [b64u.enc(salt), b64u.enc(iv), b64u.enc(ciphertext)].join(".");
}

async function unwrapVaultKeyWithPassword(wrapped, password) {
    const parts = String(wrapped || "").split(".");
    if (parts.length !== 3) throw new Error("PASSWORD_FALLBACK_NOT_SET");
    const [saltText, ivText, ciphertextText] = parts;
    const salt = b64u.dec(saltText);
    const iv = b64u.dec(ivText);
    const ciphertext = b64u.dec(ciphertextText);
    if (salt.length !== 16 || iv.length !== 12) throw new Error("Invalid password fallback data");
    const wrappingKey = await derivePasswordWrapKey(password, salt);
    const rawKey = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, wrappingKey, ciphertext);
    return crypto.subtle.importKey("raw", rawKey, "AES-GCM", true, ["encrypt", "decrypt"]);
}

async function savePasswordFallback(token, wrappedVaultKeyPassword) {
    const response = await fetch(`${API}/webauthn/password-wrap`, {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ wrappedVaultKeyPassword })
    });
    if (!response.ok) throw new Error(await readError(response, "Could not save password fallback."));
}

async function getVaultKeyWithFallback(token) {
    try {
        return await unlockWithFingerprint(token);
    } catch (biometricError) {
        const list = await fetchCredentials(token);
        const savedWrap = list.find(item => item.wrappedVaultKeyPassword)?.wrappedVaultKeyPassword;
        if (!savedWrap) {
            throw new Error("Fingerprint unlock failed and a vault master-password fallback has not been set up. Use Set Up Fingerprint to configure it.");
        }

        const password = prompt("Fingerprint unlock did not work. Enter your CyberBondhu vault master password:");
        if (!password) throw biometricError;

        try {
            return await unwrapVaultKeyWithPassword(savedWrap, password);
        } catch (_) {
            throw new Error("The vault master password is incorrect.");
        }
    }
}

// --- enroll (after normal login) ---
async function enrollFingerprint(token, vaultKey, wrappedVaultKeyPassword) {
    const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

    const optionsRes = await fetch(`${API}/webauthn/register/options`, { method: "POST", headers });
    if (!optionsRes.ok) throw new Error(await readError(optionsRes, "Setup failed"));

    const { publicKey } = await optionsRes.json();
    publicKey.challenge = b64u.dec(publicKey.challenge);
    publicKey.user.id = b64u.dec(publicKey.user.id);
    (publicKey.excludeCredentials || []).forEach(c => c.id = b64u.dec(c.id));
    publicKey.extensions = { ...(publicKey.extensions || {}), prf: {} };

    const cred = await navigator.credentials.create({ publicKey });
    if (!cred.getClientExtensionResults().prf?.enabled) throw new Error("PRF_UNSUPPORTED");

    const { secret } = await prfSecret([cred.rawId]);   // second touch to get the secret
    const wrappedVaultKey = await wrapVaultKey(vaultKey, secret);

    const res = await fetch(`${API}/webauthn/register/verify`, {
        method: "POST", headers,
        body: JSON.stringify({
            wrappedVaultKey,
            wrappedVaultKeyPassword,
            credential: {
                id: cred.id, rawId: b64u.enc(cred.rawId), type: cred.type,
                response: {
                    clientDataJSON: b64u.enc(cred.response.clientDataJSON),
                    attestationObject: b64u.enc(cred.response.attestationObject)
                },
                clientExtensionResults: {},
            },
        }),
    });

    if (!res.ok) throw new Error(await readError(res, "Setup failed"));
}

// --- unlock the vault with a fingerprint ---
async function unlockWithFingerprint(token) {
    const list = await fetchCredentials(token);
    if (list.length === 0) throw new Error("NO_FINGERPRINT");

    const { secret, credentialId } = await prfSecret(list.map(c => b64u.dec(c.credentialId)));
    const match = list.find(c => c.credentialId === credentialId);
    if (!match) throw new Error("NO_FINGERPRINT");

    return unwrapVaultKey(match.wrappedVaultKey, secret);   // CryptoKey for entries
}

// --- log in with a fingerprint instead of a password ---
async function loginWithFingerprint(email) {
    const optionsRes = await fetch(`${API}/webauthn/login/options`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
    });

    if (!optionsRes.ok) {
        throw new Error(await readError(optionsRes, "Fingerprint sign-in is not set up for this account."));
    }

    const { requestId, options } = await optionsRes.json();
    const pk = options.publicKey;
    pk.challenge = b64u.dec(pk.challenge);
    (pk.allowCredentials || []).forEach(c => c.id = b64u.dec(c.id));

    const a = await navigator.credentials.get({ publicKey: pk });

    const res = await fetch(`${API}/webauthn/login/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            requestId,
            credential: {
                id: a.id, rawId: b64u.enc(a.rawId), type: a.type,
                response: {
                    clientDataJSON: b64u.enc(a.response.clientDataJSON),
                    authenticatorData: b64u.enc(a.response.authenticatorData),
                    signature: b64u.enc(a.response.signature),
                    userHandle: a.response.userHandle ? b64u.enc(a.response.userHandle) : null
                },
                clientExtensionResults: {}
            }
        }),
    });

    if (!res.ok) throw new Error(await readError(res, "Fingerprint not recognised."));

    return (await res.json()).token;
}


// ---------- FINGERPRINT - FRIENDLY MESSAGES AND STATUS ----------

function friendlyBioError(error) {
    const name = error && error.name;
    const message = error && error.message;

    if (message === "NO_FINGERPRINT") {
        return "Biometric unlock is not set up yet. Press \"Set Up Fingerprint\" first.";
    }
    if (message === "PASSWORD_FALLBACK_NOT_SET") {
        return "Vault master-password fallback is not set up yet.";
    }
    if (message && message.includes("vault master-password fallback has not been set up")) {
        return message;
    }
    if (message === "PRF_UNSUPPORTED") {
        return "This browser or device does not support the secure fingerprint-key feature (PRF). " +
            "Try the latest Chrome or Safari, or a different device.";
    }
    if (name === "NotAllowedError") {
        return "The fingerprint check was cancelled or timed out. Please try again.";
    }
    if (name === "InvalidStateError") {
        return "A fingerprint is already set up on this device.";
    }
    if (name === "SecurityError") {
        return "Open the site at http://localhost:5500 (not an IP address). " +
            "Fingerprint unlock only works on the address set in the backend.";
    }

    return message || "Something went wrong with the fingerprint check.";
}

function setBioStatus(text, kind) {
    document.querySelectorAll(".bio-status").forEach(element => {
        element.textContent = text;
        element.classList.remove("ok", "warn");

        if (kind) element.classList.add(kind);
    });
}

async function refreshBioStatus() {
    if (!window.isSecureContext || !window.PublicKeyCredential) {
        setBioStatus(
            "Fingerprint unlock needs a modern browser and the address http://localhost:5500.",
            "warn"
        );
        return;
    }

    try {
        const hasSensor =
            await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();

        if (!hasSensor) {
            setBioStatus("This device has no fingerprint or face unlock available.", "warn");
            return;
        }

        if (!jwtToken) {
            setBioStatus("Fingerprint unlock is available on this device. Waiting to sign in...", "");
            return;
        }

        const list = await fetchCredentials(jwtToken);

        if (list.length > 0) {
            const hasFallback = list.some(item => Boolean(item.wrappedVaultKeyPassword));
            setBioStatus(
                hasFallback
                    ? `Biometric unlock is enabled. Vault master-password fallback is also configured.`
                    : `Biometric unlock is enabled. Add a vault master-password fallback for recovery.`,
                hasFallback ? "ok" : "warn"
            );
        } else {
            setBioStatus("Fingerprint unlock is not set up yet.", "warn");
        }

    } catch (error) {
        console.error("Fingerprint status error:", error);
        setBioStatus(friendlyBioError(error), "warn");
    }
}

async function setupFingerprint() {
    if (!jwtToken) {
        alert("Please log in with your email and password first.");
        return;
    }

    if (!window.isSecureContext || !navigator.credentials || !window.PublicKeyCredential) {
        alert("Fingerprint/passkey setup requires a supported browser on HTTPS or localhost.");
        return;
    }

    try {
        const existing = await fetchCredentials(jwtToken);

        // Reuse the existing vault key so previously saved entries remain decryptable.
        const vaultKey = existing.length > 0
            ? await getVaultKeyWithFallback(jwtToken)
            : await newVaultKey();

        const masterPassword = prompt("Create a vault master password for backup unlock (at least 8 characters):");
        if (!masterPassword || masterPassword.length < 8) {
            alert("Please choose a vault master password with at least 8 characters.");
            return;
        }
        const confirmPassword = prompt("Re-enter your vault master password:");
        if (confirmPassword !== masterPassword) {
            alert("The passwords did not match. Fingerprint setup was cancelled.");
            return;
        }

        const wrappedVaultKeyPassword = await wrapVaultKeyWithPassword(vaultKey, masterPassword);

        // Add a password-wrapped copy to existing credentials first, for recovery.
        if (existing.length > 0) {
            await savePasswordFallback(jwtToken, wrappedVaultKeyPassword);
        }

        await enrollFingerprint(jwtToken, vaultKey, wrappedVaultKeyPassword);

        alert("Biometric/passkey setup completed. Your vault also has a password fallback.");
        await refreshBioStatus();

    } catch (error) {
        console.error("Biometric setup error:", error);
        alert("Biometric setup failed: " + friendlyBioError(error));
    }
}

// Set or reset the password fallback without registering another biometric credential.
async function setupPasswordFallback() {
    if (!jwtToken) {
        alert("Please log in first.");
        return;
    }

    try {
        const existing = await fetchCredentials(jwtToken);
        if (existing.length === 0) {
            alert("Set up fingerprint/passkey unlock first.");
            return;
        }

        const vaultKey = await getVaultKeyWithFallback(jwtToken);
        const password = prompt("Create a vault master password (at least 8 characters):");
        if (!password || password.length < 8) {
            alert("Please choose a password with at least 8 characters.");
            return;
        }
        const confirmation = prompt("Re-enter your vault master password:");
        if (confirmation !== password) {
            alert("The passwords did not match.");
            return;
        }

        const wrapped = await wrapVaultKeyWithPassword(vaultKey, password);
        await savePasswordFallback(jwtToken, wrapped);
        alert("Vault master-password fallback saved.");
        await refreshBioStatus();
    } catch (error) {
        alert("Could not set up password fallback: " + friendlyBioError(error));
    }
}

async function signInWithFingerprint(emailInputId = "bioEmail") {
    if (!window.isSecureContext || !window.PublicKeyCredential || !navigator.credentials) {
        alert("Biometric sign-in requires a supported browser on HTTPS or localhost.");
        return;
    }

    const emailField = $(emailInputId);
    const email = emailField ? emailField.value.trim() : "";

    if (!email) {
        alert("Please type your email first.");
        return;
    }

    try {
        jwtToken = await loginWithFingerprint(email);
        localStorage.setItem("jwtToken", jwtToken);
        $("bioEmail").value = email;
        $("loginBioEmail").value = email;

        showPage("home");
        updateStats();
        await loadVaultEntries();
        await loadGameProgress();
        await refreshBioStatus();

        alert("Signed in with your fingerprint!");

    } catch (error) {
        console.error("Fingerprint sign-in error:", error);
        alert("Fingerprint sign-in failed: " + friendlyBioError(error));
    }
}


// ============================================
// INITIALIZE PROJECT
// ============================================

window.addEventListener("DOMContentLoaded", () => {
    $("gameNextBtn").addEventListener("click", onContinue);
    $("lessonCloseBtn").addEventListener("click", quitLesson);
    $("completeContinueBtn").addEventListener("click", openGamePath);

    $("bioEmail").value = "";

    // Keyboard shortcuts in a lesson: 1-4 pick an answer, Enter continues.
    document.addEventListener("keydown", (event) => {
        if ($("gameLessonView").classList.contains("hidden")) return;

        const feedbackOpen = !$("gameFeedback").classList.contains("hidden");

        if (feedbackOpen && event.key === "Enter" && document.activeElement !== $("gameNextBtn")) {
            $("gameNextBtn").click();
            return;
        }

        if (!feedbackOpen && !lesson.locked && /^[1-9]$/.test(event.key)) {
            const buttons = $("gameChoices").querySelectorAll(".choice");
            const target = buttons[Number(event.key) - 1];

            if (target) target.click();
        }
    });

    updateStats();
    checkAuth();
});