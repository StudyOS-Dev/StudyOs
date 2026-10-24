document.addEventListener("DOMContentLoaded", () => {
    let currentUser = null;
    try {
        currentUser = JSON.parse(localStorage.getItem("currentUser"));
    } catch (e) {
        console.error("StudyOS: Invalid session data", e);
    }

    if (!currentUser) {
        window.location.href = "login.html";
        return;
    }

    const logoutBtn = document.getElementById("logout");
    if (logoutBtn) {
        logoutBtn.addEventListener("click", () => {
            localStorage.removeItem("currentUser");
            window.location.href = "login.html";
        });
    }
});
