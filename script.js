// ============================================
// CYBERBONDHU - MAIN JAVASCRIPT
// ============================================

// ---------- PAGE NAVIGATION ----------

function showPage(pageId) {
    document.querySelectorAll(".page").forEach(page => {
        page.classList.add("hidden");
    });

    const selectedPage = document.getElementById(pageId);

    if (selectedPage) {
        selectedPage.classList.remove("hidden");
    }
     // Show nav only if not on login/register
    const nav = document.querySelector(".navigation");
    if (pageId === "login" || pageId === "register") {
        nav.style.display = "none";
    } else {
        nav.style.display = "flex";
    }

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });

    // Load a fresh round whenever the user opens the game page.
    if (pageId === "game") {
        loadGameScenarios();
    }
}


// ============================================
// VAULT CONFIGURATION
// ============================================

// Demo configuration from the existing project.
// Replace these with the authenticated user's details
// when the login flow is connected to the UI.

const CURRENT_USER_ID = 1;
const BASE_URL = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
    ? "http://localhost:8080"
    : " https://spotlight-finalist-refill.ngrok-free.dev";

const API_BASE_URL = `${BASE_URL}/api/vault`;
const AUTH_URL = `${BASE_URL}/api/auth`;
const GAME_API_URL = `${BASE_URL}/api/game`;
const WEBAUTHN_URL = `${BASE_URL}/api/webauthn`;

let jwtToken = null;
let currentVaultData = [];


// ---------- API HELPER ----------

async function apiRequest(url, options = {}) {
    if (!jwtToken) {
        throw new Error("Please log in before using the Password Vault.");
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
        nav.style.display = "flex";
        loadVaultEntries();
        loadGameProgress();
    } else {
        nav.style.display = "none";
        showPage("login"); // Force login if no token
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
        localStorage.setItem("jwtToken", jwtToken); // Save token for future visits

        alert("Login successful!");
        showPage("home");
        await loadVaultEntries();
        await loadGameProgress();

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

        alert("Registration successful! Please log in.");
        showPage("login");

    } catch (error) {
        alert("Registration failed: " + error.message);
    }
});

// Logout function (optional, but good for demo)
function logout() {
    jwtToken = null;
    localStorage.removeItem("jwtToken");
    showPage("login");
}

// ---------- LOGIN ----------

/*async function autoLogin() {
    const vaultList = document.getElementById("vaultList");

    try {
        if (vaultList) {
            vaultList.textContent = "Connecting to your Password Vault...";
        }

        const response = await fetch(`${AUTH_URL}/login`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email: "nakiba.demo@example.com",
                password: "Nakiba@Demo1"
            })
        });

        if (!response.ok) {
            throw new Error("Login failed. Please check the backend.");
        }

        const data = await response.json();

        if (!data.token) {
            throw new Error("The server did not return an authentication token.");
        }

        jwtToken = data.token;

        await loadVaultEntries();
        await loadGameProgress();

        // If the user opened the game while login was still completing,
        // load the scenarios now that the JWT is available.
        const gamePage = document.getElementById("game");
        if (gamePage && !gamePage.classList.contains("hidden")) {
            await loadGameScenarios();
        }

    } catch (error) {
        console.error("Login error:", error);

        if (vaultList) {
            vaultList.textContent =
                "Unable to connect. Please make sure the backend is running.";
        }
    }
}*/


// ============================================
// PASSWORD VAULT - READ
// ============================================

async function loadVaultEntries() {
    const vaultList = document.getElementById("vaultList");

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
            emptyMessage.textContent =
                "You have not saved any passwords yet.";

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
            username.textContent =
                `Username: ${item.accountUsername}`;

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

// Supports both:
// New format: separate salt, IV and ciphertext
// Old format: salt:ciphertext stored in encryptedPassword

function getEncryptionParts(item) {
    if (item.salt) {
        return {
            salt: item.salt,
            iv: item.iv,
            ciphertext: item.encryptedPassword
        };
    }

    // Compatibility with older project records
    if (item.encryptedPassword &&
        item.encryptedPassword.includes(":")) {

        const separator = item.encryptedPassword.indexOf(":");

        return {
            salt: item.encryptedPassword.substring(0, separator),
            iv: item.iv,
            ciphertext: item.encryptedPassword.substring(separator + 1)
        };
    }

    throw new Error("This saved entry has incomplete encryption information.");
}


// ============================================
// PASSWORD VAULT - SHOW / HIDE PASSWORD
// ============================================

async function toggleView(entryId, button) {
    const passSpan = document.getElementById(`pass-${entryId}`);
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
        const vaultKey = await unlockWithFingerprint(jwtToken);

        // 2. Decrypt the password using the vaultKey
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
        alert("Could not unlock the vault. Please ensure your fingerprint is set up.");
    }
}


// ============================================
// PASSWORD VAULT - CREATE / UPDATE
// ============================================

const vaultForm = document.getElementById("vaultForm");

vaultForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    const entryId = document.getElementById("entryId").value;
    const isEditing = entryId !== "";

    const siteName = document.getElementById("siteName").value.trim();
    const siteUrl = document.getElementById("siteUrl").value.trim();
    const accountUsername =
        document.getElementById("accountUsername").value.trim();

    const rawPassword =
        document.getElementById("accountPassword").value;

    if (!siteName || !siteUrl || !accountUsername) {
        alert("Please complete all required information.");
        return;
    }

    let encryptedPassword;
    let salt;
    let iv;

    try {
        if (rawPassword !== "") {
           // 1. Unlock with fingerprint to get the vaultKey
            const vaultKey = await unlockWithFingerprint(jwtToken);

            // 2. Encrypt the password using the vaultKey
            const ivBytes = crypto.getRandomValues(new Uint8Array(12));
            const ct = await crypto.subtle.encrypt(
                { name: "AES-GCM", iv: ivBytes },
                vaultKey,
                new TextEncoder().encode(JSON.stringify({ password: rawPassword }))
            );

            encryptedPassword = b64u.enc(ct);
            iv = b64u.enc(ivBytes);
            salt = null; // No salt needed anymore, the key comes from the fingerprint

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

        const newEntry = {
            siteName: siteName,
            siteUrl: siteUrl,
            accountUsername: accountUsername,
            encryptedPassword: encryptedPassword,
            salt: salt,
            iv: iv
        };

        const url = isEditing
            ? `${API_BASE_URL}/${entryId}`
            : API_BASE_URL;

        const method = isEditing ? "PUT" : "POST";

        await apiRequest(url, {
            method: method,
            headers: {
                "Content-Type": "application/json"
            },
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
        alert("Unable to save the password: " + error.message);
    }
});


// ============================================
// PASSWORD VAULT - EDIT
// ============================================

function editVaultItem(entryId) {
    const item = currentVaultData.find(
        entry => entry.entryId === entryId
    );

    if (!item) return;

    document.getElementById("formTitle").textContent =
        "Edit Saved Password";

    document.getElementById("submitBtn").textContent =
        "Update Password";

    document.getElementById("cancelBtn").style.display =
        "inline-block";

    document.getElementById("entryId").value = item.entryId;
    document.getElementById("siteName").value = item.siteName;
    document.getElementById("siteUrl").value = item.siteUrl;
    document.getElementById("accountUsername").value =
        item.accountUsername;

    // Leave password blank to keep the old encrypted password.
    document.getElementById("accountPassword").value = "";

    document.getElementById("accountPassword").placeholder =
        "Enter a new password, or leave blank to keep the current one.";

    document.getElementById("accountPassword").required = false;

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}


// ============================================
// PASSWORD VAULT - RESET FORM
// ============================================

function resetForm() {
    document.getElementById("vaultForm").reset();

    document.getElementById("entryId").value = "";

    document.getElementById("formTitle").textContent =
        "Add a New Password";

    document.getElementById("submitBtn").textContent =
        "Save Password";

    document.getElementById("cancelBtn").style.display =
        "none";

    document.getElementById("accountPassword").placeholder = "";

    document.getElementById("accountPassword").required = true;
}


// ============================================
// PASSWORD VAULT - DELETE
// ============================================

async function deleteVaultItem(entryId) {
    const confirmed = confirm(
        "Are you sure you want to delete this saved password?"
    );

    if (!confirmed) return;

    try {
        await apiRequest(
            `${API_BASE_URL}/${entryId}?userId=${CURRENT_USER_ID}`,
            {
                method: "DELETE"
            }
        );

        alert("Password entry deleted.");
        await loadVaultEntries();

    } catch (error) {
        console.error("Delete error:", error);
        alert("Unable to delete this entry: " + error.message);
    }
}


// ============================================
// CYBERBONDHU SAFETY GAME - FRONTEND INTEGRATION
// ============================================

let gameScenarios = [];
let currentGameIndex = 0;
let gameAnswerSubmitted = false;


// ---------- LOAD SCENARIOS ----------

async function loadGameScenarios() {
    const title = document.getElementById("gameScenarioTitle");
    const message = document.getElementById("gameMessage");
    const choicesContainer = document.getElementById("gameChoices");
    const feedback = document.getElementById("gameFeedback");
    const nextButton = document.getElementById("gameNextBtn");
    const count = document.getElementById("gameScenarioCount");

    // The game markup must exist in index.html.
    if (!title || !message || !choicesContainer || !feedback || !nextButton || !count) {
        console.warn("Game UI elements are missing from index.html.");
        return;
    }

    title.textContent = "Loading game...";
    message.textContent = "";
    choicesContainer.replaceChildren();
    feedback.replaceChildren();
    feedback.className = "game-feedback hidden";
    nextButton.classList.add("hidden");

    try {
        const scenarios = await apiRequest(
            `${GAME_API_URL}/start?lang=en&limit=5`
        );

        if (!Array.isArray(scenarios) || scenarios.length === 0) {
            throw new Error("No game scenarios are available.");
        }

        gameScenarios = scenarios;
        currentGameIndex = 0;
        displayGameScenario();

    } catch (error) {
        console.error("Game loading error:", error);
        title.textContent = "Unable to load the game";
        message.textContent = error.message ||
            "Please make sure the backend is running and you are logged in.";
        count.textContent = "Game unavailable";
    }
}


// ---------- DISPLAY CURRENT SCENARIO ----------

function displayGameScenario() {
    const scenario = gameScenarios[currentGameIndex];

    const title = document.getElementById("gameScenarioTitle");
    const message = document.getElementById("gameMessage");
    const choicesContainer = document.getElementById("gameChoices");
    const feedback = document.getElementById("gameFeedback");
    const nextButton = document.getElementById("gameNextBtn");
    const count = document.getElementById("gameScenarioCount");

    if (!title || !message || !choicesContainer || !feedback || !nextButton || !count) {
        return;
    }

    if (!scenario) {
        title.textContent = "Round Completed!";
        message.textContent = "You have finished all the scenarios in this round.";
        choicesContainer.replaceChildren();
        count.textContent = "Round completed";

        feedback.replaceChildren();
        feedback.className = "game-feedback safe";

        const heading = document.createElement("h2");
        heading.textContent = "🎉 Well done!";

        const explanation = document.createElement("p");
        explanation.textContent =
            "Keep practicing to improve your online safety skills.";

        feedback.append(heading, explanation);

        nextButton.textContent = "Play Again";
        nextButton.classList.remove("hidden");
        return;
    }

    gameAnswerSubmitted = false;

    count.textContent =
        `Scenario ${currentGameIndex + 1} of ${gameScenarios.length}`;

    title.textContent = scenario.title;
    message.textContent = scenario.message;

    choicesContainer.replaceChildren();
    feedback.replaceChildren();
    feedback.className = "game-feedback hidden";
    nextButton.classList.add("hidden");

    scenario.choices.forEach(choice => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "game-choice";
        button.textContent = choice.text;
        button.setAttribute("aria-label", `Choose: ${choice.text}`);

        button.addEventListener("click", () => {
            submitGameAnswer(scenario.id, choice.id);
        });

        choicesContainer.appendChild(button);
    });
}


// ---------- SUBMIT ANSWER ----------

async function submitGameAnswer(scenarioId, choiceId) {
    if (gameAnswerSubmitted) return;

    gameAnswerSubmitted = true;

    const choicesContainer = document.getElementById("gameChoices");
    const feedback = document.getElementById("gameFeedback");
    const nextButton = document.getElementById("gameNextBtn");

    if (!choicesContainer || !feedback || !nextButton) return;

    // Prevent the user from submitting more than one choice.
    choicesContainer.querySelectorAll("button").forEach(button => {
        button.disabled = true;
    });

    feedback.className = "game-feedback";
    feedback.textContent = "Checking your answer...";

    try {
        const result = await apiRequest(
            `${GAME_API_URL}/submit?lang=en`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    scenarioId: scenarioId,
                    choiceId: choiceId
                })
            }
        );

        feedback.replaceChildren();

        const heading = document.createElement("h2");
        const explanation = document.createElement("p");

        if (result.safe === true) {
            feedback.classList.add("safe");
            heading.textContent = "✅ Safe Choice!";
        } else {
            feedback.classList.add("danger");
            heading.textContent = "⚠️ Be Careful!";
        }

        explanation.textContent = result.feedback || "Thank you for answering.";
        feedback.append(heading, explanation);

        // If the selected option was unsafe, show the safe option.
        if (result.safe === false) {
            const correctAnswer = document.createElement("p");
            const label = document.createElement("strong");

            label.textContent = "The safest action: ";
            correctAnswer.append(
                label,
                document.createTextNode(result.correctChoiceText || "")
            );

            feedback.appendChild(correctAnswer);
        }

        nextButton.textContent = "Next Scenario";
        nextButton.classList.remove("hidden");

        await loadGameProgress();

    } catch (error) {
        console.error("Answer submission error:", error);

        gameAnswerSubmitted = false;
        feedback.className = "game-feedback danger";
        feedback.textContent =
            error.message || "Unable to submit your answer. Please try again.";

        choicesContainer.querySelectorAll("button").forEach(button => {
            button.disabled = false;
        });
    }
}


// ---------- NEXT SCENARIO ----------
function nextGameScenario() {
    // If we are at the last scenario, show the final result
    if (currentGameIndex >= gameScenarios.length - 1) {
        const title = document.getElementById("gameScenarioTitle");
        const message = document.getElementById("gameMessage");
        const choicesContainer = document.getElementById("gameChoices");
        const feedback = document.getElementById("gameFeedback");
        const nextButton = document.getElementById("gameNextBtn");
        const count = document.getElementById("gameScenarioCount");

        count.textContent = "Round Completed!";
        title.textContent = "🎉 Great Job!";
        message.textContent = "You have finished all the scenarios in this round. Check your updated Safety Progress on the Home page!";
        choicesContainer.replaceChildren();
        
        feedback.className = "game-feedback safe";
        feedback.innerHTML = "<h2>✅ Round Complete</h2><p>Your answers have been saved. Go back to the Home page to see your updated progress.</p>";
        
        nextButton.textContent = "Return to Home";
        nextButton.classList.remove("hidden");
        
        // Change the button to go home instead of restarting the game
        nextButton.onclick = () => {
            showPage("home");
            loadGameProgress(); // Refresh the home page progress
            nextButton.onclick = nextGameScenario; // Reset for next time
        };
        
        return;
    }

    currentGameIndex++;
    displayGameScenario();
}


// ---------- DASHBOARD PROGRESS ----------

async function loadGameProgress() {
    const circle = document.getElementById("gameProgressCircle");
    const percentText = document.getElementById("gameProgressPercent");
    const progressText = document.getElementById("gameProgressText");

    // The dashboard widget may not have been added yet.
    if (!circle || !percentText || !progressText) return;

    try {
        const progress = await apiRequest(`${GAME_API_URL}/progress`);

        const percent = Math.max(
            0,
            Math.min(100, Number(progress.safetyPercent) || 0)
        );

        circle.style.setProperty("--progress", `${percent}%`);
        circle.setAttribute("aria-valuenow", String(percent));
        percentText.textContent = `${percent}%`;

        progressText.textContent =
            `${progress.completedScenarios} of ${progress.totalScenarios} scenarios completed`;

    } catch (error) {
        console.error("Game progress error:", error);
        progressText.textContent = "Your game progress could not be loaded.";
    }
}


// ============================================
// SCAM MESSAGE CHECKER
// ============================================

async function checkMessage() {
    const messageInput = document.getElementById("messageInput");
    const result = document.getElementById("result");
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
            headers: {
                "Content-Type": "application/json"
            },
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
        response.explanations.forEach(exp => {
            const li = document.createElement("li");
            li.textContent = exp;
            explanationList.appendChild(li);
        });

        result.append(heading, explanationList);

    } catch (error) {
        console.error("Backend error:", error);
        result.classList.add("warning");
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
const newVaultKey = () => crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);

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
  const assertion = await navigator.credentials.get({ publicKey: {
    challenge: crypto.getRandomValues(new Uint8Array(32)),
    allowCredentials: credentialIds.map(id => ({ type: "public-key", id })),
    userVerification: "required",
    extensions: { prf: { eval: { first: PRF_SALT } } },
  }});
  const secret = assertion.getClientExtensionResults().prf?.results?.first;
  if (!secret) throw new Error("PRF_UNSUPPORTED");
  return { secret, credentialId: b64u.enc(assertion.rawId) };
}

// --- enroll (after normal login) ---
async function enrollFingerprint(token, vaultKey) {
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const { publicKey } = await (await fetch(`${BASE_URL}/webauthn/register/options`, { method: "POST", headers })).json();
  publicKey.challenge = b64u.dec(publicKey.challenge);
  publicKey.user.id = b64u.dec(publicKey.user.id);
  (publicKey.excludeCredentials || []).forEach(c => c.id = b64u.dec(c.id));
  publicKey.extensions = { ...(publicKey.extensions || {}), prf: {} };

  const cred = await navigator.credentials.create({ publicKey });
  if (!cred.getClientExtensionResults().prf?.enabled) throw new Error("PRF_UNSUPPORTED");

  const { secret } = await prfSecret([cred.rawId]);            // second touch to get the secret
  const wrappedVaultKey = await wrapVaultKey(vaultKey, secret);

  const res = await fetch(`${BASE_URL}/webauthn/register/verify`, {
    method: "POST", headers,
    body: JSON.stringify({
      wrappedVaultKey,
      credential: {
        id: cred.id, rawId: b64u.enc(cred.rawId), type: cred.type,
        response: { clientDataJSON: b64u.enc(cred.response.clientDataJSON),
                    attestationObject: b64u.enc(cred.response.attestationObject) },
        clientExtensionResults: {},
      },
    }),
  });
  if (!res.ok) {
  let msg = "Setup failed (" + res.status + ")";
  try { msg = (await res.json()).error || (await res.json()).message || msg; } catch (_) {}
  throw new Error(msg);
}
}

// --- unlock the vault with a fingerprint ---
async function unlockWithFingerprint(token) {
  const list = await (await fetch(`${BASE_URL}/webauthn/credentials`,
        { headers: { Authorization: `Bearer ${token}` } })).json();
  const { secret, credentialId } = await prfSecret(list.map(c => b64u.dec(c.credentialId)));
  const match = list.find(c => c.credentialId === credentialId);
  return unwrapVaultKey(match.wrappedVaultKey, secret);        // CryptoKey for encrypting/decrypting entries
}

// --- optional: log in with a fingerprint instead of a password ---
async function loginWithFingerprint(email) {
  const { requestId, options } = await (await fetch(`${BASE_URL}/webauthn/login/options`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) })).json();
  const pk = options.publicKey;
  pk.challenge = b64u.dec(pk.challenge);
  (pk.allowCredentials || []).forEach(c => c.id = b64u.dec(c.id));
  const a = await navigator.credentials.get({ publicKey: pk });

  const res = await fetch(`${BASE_URL}/webauthn/login/verify`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ requestId, credential: {
      id: a.id, rawId: b64u.enc(a.rawId), type: a.type,
      response: { clientDataJSON: b64u.enc(a.response.clientDataJSON),
                  authenticatorData: b64u.enc(a.response.authenticatorData),
                  signature: b64u.enc(a.response.signature),
                  userHandle: a.response.userHandle ? b64u.enc(a.response.userHandle) : null },
      clientExtensionResults: {} } }),
  });
  return (await res.json()).token;
}

async function setupFingerprint() {
    try {
        // 1. Generate a new vault key
        const vaultKey = await newVaultKey();

        // 2. Enroll the fingerprint
        await enrollFingerprint(jwtToken, vaultKey);

        alert("Fingerprint set up successfully! You can now unlock your vault with your fingerprint.");
    } catch (error) {
        console.error("Fingerprint setup error:", error);
        if (error.message === "PRF_UNSUPPORTED") {
            alert("Your device does not support the PRF extension. Please use a different device (like your phone).");
        } else {
            alert("Fingerprint setup failed: " + error.message);
        }
    }
}

// ============================================
// INITIALIZE PROJECT
// ============================================

window.addEventListener("DOMContentLoaded", () => {
    const nextButton = document.getElementById("gameNextBtn");

    if (nextButton) {
        nextButton.addEventListener("click", nextGameScenario);
    }

    //autoLogin();
    checkAuth();
});