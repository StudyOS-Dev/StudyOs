document.addEventListener("DOMContentLoaded", () => {
    const nameid = document.getElementById("name");
    const currentUser = JSON.parse(localStorage.getItem("currentUser"));
    if (currentUser && nameid) {
        // const welcomeMessage = document.getElementById("welcome-message");
        // welcomeMessage.textContent = `Welcome, ${currentUser.name}!`;
        nameid.innerText = currentUser.name+"?";
    }else {
        window.location.href = "login.html";
    }
});