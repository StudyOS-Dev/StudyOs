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

    function getFolders() {
        const allFolders = JSON.parse(localStorage.getItem('folders')) || {};
        return allFolders[currentUser?.email] || [];
    }

    function renderLatestFolders() {
        const folders = getFolders();
        const grid = document.getElementById('latest-folders-grid');
        grid.innerHTML = '';

        if (folders.length === 0) {
            grid.innerHTML = `<p class="text-on-surface-variant text-sm">No folders yet. Head to your Library to create one.</p>`;
            return;
        }

        // show most recently modified first, max 4
        const latest = [...folders]
            .sort((a, b) => new Date(b.lastModified) - new Date(a.lastModified))
            .slice(0, 4);

        latest.forEach((folder, i) => {
            const card = document.createElement('div');
            card.className = "bg-surface-container-low/60 backdrop-blur-md border border-outline-variant/30 rounded-xl p-6 hover:border-primary/60 hover:bg-surface-container-low transition-all cursor-pointer group flex flex-col h-full relative overflow-hidden hover:shadow-lg hover:z-10 duration-300 hover:scale-[1.02] hover:shadow-xl hover:scale-110 hover:shadow-[0_0_30px_rgba(46,91,255,0.5)]";
            // card.innerHTML = `
            //     <div class="absolute top-0 right-0 w-16 h-16 ${style.bg} rounded-bl-3xl -z-10 transition-colors"></div>
            //     <div class="w-12 h-12 rounded-lg bg-surface-variant flex items-center justify-center mb-4 ${style.text} group-hover:scale-110 transition-transform">
            //         <span class="material-symbols-outlined">${folder.icon}</span>
            //     </div>
            //     <h3 class="font-headline-lg-mobile text-headline-lg-mobile text-on-surface mb-1">${escapeHTML(folder.name)}</h3>
            //     <p class="font-body-md text-body-md text-on-surface-variant text-sm mb-4 flex-1">${escapeHTML(folder.description || '')}</p>
            //     <div class="flex items-center justify-between mt-auto pt-4 border-t border-outline-variant/20">
            //         <span class="font-label-md text-label-md text-on-surface-variant text-xs">${folder.itemCount || 0} Items</span>
            //         <span class="material-symbols-outlined text-on-surface-variant group-hover:text-primary transition-colors text-[20px]">more_horiz</span>
            //     </div>
            // `;
            card.innerHTML = `
                <div class="absolute top-0 right-0 w-16 h-16 bg-primary/10 rounded-bl-3xl -z-10 transition-colors"></div>

                <div class="w-12 h-12 rounded-lg bg-surface-variant flex items-center justify-center mb-4 text-primary group-hover:scale-110 transition-transform">
                    <span class="material-symbols-outlined">folder</span>
                </div>

                <h3 class="font-headline-lg-mobile text-headline-lg-mobile text-on-surface mb-1">
                    ${escapeHTML(folder.name)}
                </h3>

                <p class="font-body-md text-body-md text-on-surface-variant text-sm mb-4 flex-1">
                    ${escapeHTML(folder.description || '')}
                </p>

                <div class="flex items-center justify-between mt-auto pt-4 border-t border-outline-variant/20">
                    <span class="font-label-md text-label-md text-on-surface-variant text-xs">
                        ${folder.itemCount || 0} Items
                    </span>

                    <span class="material-symbols-outlined text-on-surface-variant group-hover:text-primary transition-colors text-[20px]">
                        more_horiz
                    </span>
                </div>
            `;
            card.addEventListener('click', () => {
                window.location.href = 'folder.html?id=' + folder.id;
            });
            grid.appendChild(card);
        });
    }

    function escapeHTML(str) {
        return str.replace(/[&<>'"]/g, tag => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
        }[tag] || tag));
    }
    renderLatestFolders();
});

