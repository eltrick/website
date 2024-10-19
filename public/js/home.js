function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function setAge() {
    let ageTxt = document.getElementById("age-txt");

    if(!!ageTxt) {
        const birthday = new Date("1997-06-12T00:00:00");
        const now = new Date();
    
        let age = now.getFullYear() - birthday.getFullYear();
        let deltaMonth = now.getMonth() - birthday.getMonth();
    
        if(deltaMonth < 0 || (deltaMonth === 0 && now.getDate() < birthday.getDate())) {
            age--;
        }
        ageTxt.innerHTML += age.toString();
    }
}

function setupButtons() {
    const homeText = "HOME";
    const contactText = "CONTACT";
    const aboutText = "ABOUT";

    let homeBtn = document.getElementById("home-btn");
    let contactBtn = document.getElementById("contact-btn");
    let aboutBtn = document.getElementById("about-btn");

    if(!!homeBtn) {
        homeBtn.textContent = homeText;
        
        homeBtn.onclick = () => {
            location.href = "home.html";
        };
        homeBtn.onmouseover = () => {
            homeBtn.textContent = homeText + "?";
        };
        homeBtn.onmouseout = () => {
            homeBtn.textContent = homeText;
        };
    }
    if(!!contactBtn) {
        contactBtn.textContent = contactText;

        contactBtn.onclick = () => {
            location.href = "contact.html";
        };
    }
    if(!!aboutBtn) {
        aboutBtn.textContent = aboutText;

        aboutBtn.onclick = () => {
            location.href = "about.html";
        };
    }
}

async function animateOpening() {
    let titles = document.getElementsByClassName("title");
    let titleTexts = [];
    for(let t = 0; t < titles.length; t++) {
        titleTexts.push(titles[t].innerHTML);
        titles[t].innerHTML = "";
    }

    for(let t = 0; t < titleTexts.length; t++) {
        for(let i = 0; i < titleTexts[t].length; i++)
        {
            titles[t].innerHTML += titleTexts[t][i];
            await sleep(10);
        }
        await sleep(50);
    }
}

setAge();
setupButtons();
animateOpening();