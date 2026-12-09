(() => {
    function initializeSidebar(app) {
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
    }

    function initialize(app, navigate, params) {
        const bookId = encodeURIComponent(params.get('bookId'));
        const bookRoute = (route) => `${route}?bookId=${bookId}`;
        initializeSidebar(app);

        app.querySelector('#salirProyeccion')?.addEventListener('click', () => {
            navigate(bookRoute('#book'));
        });

        const readingSession = app.querySelector('#readingSession');
        const openActivity = () => {
            const activityId = params.get('activityId');
            navigate(`${bookRoute('#reading-session')}${activityId ? `&activityId=${encodeURIComponent(activityId)}` : ''}`);
        };
        readingSession?.addEventListener('click', openActivity);

        const manualPages = [...app.querySelectorAll('[data-manual-page]')];
        const previousButton = app.querySelector('#previous-manual-page');
        const nextButton = app.querySelector('#next-manual-page');
        const indicator = app.querySelector('#manual-page-indicator');
        const progressSegments = [...app.querySelectorAll('[data-page-progress]')];
        const readingMessage = app.querySelector('#reading-message');
        const readingView = app.querySelector('.lectura-en-proyeccin');
        let currentPage = 0;
        let pageTurnAudioContext;

        const playPageTurnSound = () => {
            if (!window.AudioContext) return;

            pageTurnAudioContext ??= new window.AudioContext();
            if (pageTurnAudioContext.state === 'suspended') {
                pageTurnAudioContext.resume().catch((error) => {
                    console.warn('No se pudo reproducir el sonido de cambio de página.', error);
                });
            }

            const duration = 0.48;
            const startTime = pageTurnAudioContext.currentTime;
            const buffer = pageTurnAudioContext.createBuffer(
                1,
                Math.ceil(pageTurnAudioContext.sampleRate * duration),
                pageTurnAudioContext.sampleRate,
            );
            const samples = buffer.getChannelData(0);
            let lowNoise = 0;
            let midNoise = 0;
            for (let sample = 0; sample < samples.length; sample += 1) {
                const whiteNoise = Math.random() * 2 - 1;
                lowNoise += 0.025 * (whiteNoise - lowNoise);
                midNoise += 0.16 * (whiteNoise - midNoise);
                samples[sample] = lowNoise * 0.7 + (midNoise - lowNoise) * 0.8
                    + (whiteNoise - midNoise) * 0.25;
            }

            const addRustle = (offset, length, volumeLevel, highPass) => {
                const source = pageTurnAudioContext.createBufferSource();
                const filter = pageTurnAudioContext.createBiquadFilter();
                const volume = pageTurnAudioContext.createGain();
                const layerStart = startTime + offset;
                source.buffer = buffer;
                filter.type = highPass ? 'highpass' : 'bandpass';
                filter.frequency.setValueAtTime(highPass ? 2600 : 1500, layerStart);
                filter.frequency.linearRampToValueAtTime(highPass ? 1100 : 550, layerStart + length);
                filter.Q.value = 0.55;
                volume.gain.setValueAtTime(0.0001, layerStart);
                volume.gain.linearRampToValueAtTime(volumeLevel, layerStart + length * 0.1);
                volume.gain.linearRampToValueAtTime(volumeLevel * 0.4, layerStart + length * 0.55);
                volume.gain.exponentialRampToValueAtTime(0.0001, layerStart + length);
                source.connect(filter);
                filter.connect(volume);
                volume.connect(pageTurnAudioContext.destination);
                source.start(layerStart);
                source.stop(layerStart + length);
            };

            addRustle(0, duration, 0.18, false);
            addRustle(0.11, 0.3, 0.09, true);
        };

        const showPage = (index) => {
            const previousPage = currentPage;
            currentPage = Math.max(0, Math.min(manualPages.length - 1, index));
            if (currentPage !== previousPage) {
                playPageTurnSound();
            }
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

    window.ProjectionController = { initialize, initializeSidebar };
})();
