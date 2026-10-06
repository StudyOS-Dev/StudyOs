let signup_name=document.getElementById("signup-name");
let signup_email=document.getElementById("signup-email");
let signup_username=document.getElementById("signup-username");
let signup_password=document.getElementById("signup-password");
let signup_confirm=document.getElementById("signup-confirm");
let btn_signup=document.getElementById("btn-signup");
let signup_error=document.getElementById("signup-error");
// --  regex--
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
const usernameRegex = /^[a-zA-Z0-9_]{3,20}$/;
// -- obj of obj for storing values of users--
const users = JSON.parse(localStorage.getItem("users")) || {};

console.log(users);
btn_signup.addEventListener("click",()=>{
    
    const email = signup_email.value.trim().toLowerCase();
    const username = signup_username.value.trim().toLowerCase();

    if(signup_name.value.trim()=="" || email=="" || username=="" || signup_password.value=="" || signup_confirm.value==""){
        signup_error.textContent = "All fields are required";
        signup_error.classList.remove("hidden");
    }else if (!emailRegex.test(email)) {
        signup_error.textContent = "Enter a valid email address";
        signup_error.classList.remove("hidden");
    }else if (!usernameRegex.test(username)) {
        signup_error.textContent = "Username must be 3-20 characters using only letters, numbers, or underscores";
        signup_error.classList.remove("hidden");
    }else if(email in users || Object.values(users).some(user => user.username === username)){
        signup_error.textContent = "Email already exists";
        signup_error.classList.remove("hidden");
    }else if(!passwordRegex.test(signup_password.value)){
        signup_error.textContent = "Password must be at least 8 characters long and contain at least one uppercase letter, one lowercase letter, one number, and one special character";
        signup_error.classList.remove("hidden");
    }else if(signup_password.value!==signup_confirm.value){
        signup_error.textContent = "Passwords do not match";
        signup_error.classList.remove("hidden");
    }else{
        users[email] = {
            name: signup_name.value.trim(),
            username: username,
            email: email,
            password: signup_password.value
        };
        signup_error.classList.add("hidden");
        localStorage.setItem("users", JSON.stringify(users));
        alert("Account created successfully!");
        signup_name.value = "";
        signup_email.value = "";
        signup_username.value = "";
        signup_password.value = "";
        signup_confirm.value = "";
    }
     
})


// -- login page--
let login_email=document.getElementById("email");
let login_password=document.getElementById("password");
let btn_login=document.getElementById("btn-login");
let login_error=document.getElementById("login-error");

btn_login.addEventListener("click",()=>{
    const identifier = login_email.value.trim().toLowerCase();
    const user = users[identifier] || Object.values(users).find(
        storedUser => storedUser.username === identifier
    );

    if (!identifier || !login_password.value) {
        login_error.textContent = "Email/username and password are required";
        login_error.classList.remove("hidden");
    } else if (!user || user.password !== login_password.value) {
        login_error.textContent = "Invalid email/username or password";
        login_error.classList.remove("hidden");
    } else {
        login_error.classList.add("hidden");
        localStorage.setItem("currentUser", JSON.stringify({
            name: user.name,
            username: user.username,
            email: user.email
        }));
        // alert(`Welcome, ${user.name}!`);
        login_email.value = "";
        login_password.value = "";
        window.location.href = "dashboard.html";
    }
    
});


