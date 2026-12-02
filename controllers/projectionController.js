(() => {
    function initialize(app, navigate, params) {
        const bookId = encodeURIComponent(params.get('bookId'));
        const bookRoute = (route) => `${route}?bookId=${bookId}`;
        const layout = app.querySelector('.projection-layout');
        const sidebar = app.querySelector('#projection-sidebar');
        const sidebarTrigger = app.querySelector('#projection-sidebar-trigger');
        if (layout && sidebar && sidebarTrigger) {
            let hideTimer;
            const setSidebarVisible = (visible) => {
                clearTimeout(hideTimer);
                layout.classList.toggle('sidebar-visible', visible);
                sidebar.inert = !visible;
                sidebarTrigger.setAttribute('aria-expanded', String(visible));
            };
            const scheduleSidebarHide = () => {
                clearTimeout(hideTimer);
                hideTimer = setTimeout(() => {
                    if (!sidebar.contains(document.activeElement)) setSidebarVisible(false);
                }, 400);
            };
            const updateSidebarFromPointer = (event) => {
                if (event.pointerType === 'touch') return;
                const sidebarBounds = sidebar.getBoundingClientRect();
                const pointerInsideSidebar = event.clientX >= sidebarBounds.left
                    && event.clientX <= sidebarBounds.right
                    && event.clientY >= sidebarBounds.top
                    && event.clientY <= sidebarBounds.bottom;
                if (event.clientX <= 18 || pointerInsideSidebar) {
                    setSidebarVisible(true);
                } else {
                    scheduleSidebarHide();
                }
            };

            sidebar.inert = true;
            sidebarTrigger.addEventListener('pointerenter', () => setSidebarVisible(true));
            sidebarTrigger.addEventListener('focus', () => setSidebarVisible(true));
            sidebarTrigger.addEventListener('click', () => setSidebarVisible(true));
            sidebarTrigger.addEventListener('keydown', (event) => {
                if (event.key === 'Escape') {
                    sidebarTrigger.blur();
                    setSidebarVisible(false);
                }
            });
            layout.addEventListener('pointermove', updateSidebarFromPointer);
            layout.addEventListener('pointerleave', scheduleSidebarHide);
            sidebar.addEventListener('pointerenter', () => clearTimeout(hideTimer));
            sidebar.addEventListener('pointerleave', scheduleSidebarHide);
            sidebar.addEventListener('focusout', (event) => {
                if (!sidebar.contains(event.relatedTarget)) scheduleSidebarHide();
            });
            sidebarTrigger.addEventListener('blur', scheduleSidebarHide);
        }

        app.querySelector('#salirProyeccion')?.addEventListener('click', () => {
            navigate(bookRoute('#book'));
        });

        const readingSession = app.querySelector('#readingSession');
        const openActivity = () => navigate(bookRoute('#reading-session'));
        readingSession?.addEventListener('click', openActivity);

        const manualPages = [...app.querySelectorAll('[data-manual-page]')];
        const previousButton = app.querySelector('#previous-manual-page');
        const nextButton = app.querySelector('#next-manual-page');
        const indicator = app.querySelector('#manual-page-indicator');
        const progressSegments = [...app.querySelectorAll('[data-page-progress]')];
        const readingMessage = app.querySelector('#reading-message');
        const readingView = app.querySelector('.lectura-en-proyeccin');
        let currentPage = 0;

        const showPage = (index) => {
            currentPage = Math.max(0, Math.min(manualPages.length - 1, index));
            manualPages.forEach((page, pageIndex) => {
                page.hidden = pageIndex !== currentPage;
            });
            progressSegments.forEach((segment, pageIndex) => {
                segment.classList.toggle('is-read', pageIndex <= currentPage);
            });
            previousButton.disabled = currentPage === 0;
            nextButton.disabled = currentPage === manualPages.length - 1;
            indicator.textContent = `Página ${currentPage + 1} de ${manualPages.length}`;
            readingMessage.textContent = currentPage === manualPages.length - 1
                ? (readingSession ? 'Lectura terminada. ¡Ahora conversemos!' : 'Lectura terminada.')
                : 'Usa las flechas para avanzar por el cuento.';
        };

        if (manualPages.length && previousButton && nextButton && indicator) {
            previousButton.addEventListener('click', () => showPage(currentPage - 1));
            nextButton.addEventListener('click', () => showPage(currentPage + 1));
            showPage(0);

            const decreaseTextSize = app.querySelector('#decreaseTextSize');
            const increaseTextSize = app.querySelector('#increaseTextSize');
            let fontSize = 30;
            decreaseTextSize?.addEventListener('click', () => {
                fontSize = Math.max(18, fontSize - 2);
                readingView.style.setProperty('--reading-font-size', `${fontSize}px`);
            });
            increaseTextSize?.addEventListener('click', () => {
                fontSize = Math.min(48, fontSize + 2);
                readingView.style.setProperty('--reading-font-size', `${fontSize}px`);
            });
        }
    }

    window.ProjectionController = { initialize };
})();
