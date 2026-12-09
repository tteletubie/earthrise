(() => {
    function initialize(app, navigate, params) {
        const bookId = encodeURIComponent(params.get('bookId'));
        const reader = app.querySelector('#immersiveReader');
        window.ProjectionController?.initializeSidebar(app);
        const pages = [...app.querySelectorAll('[data-reader-page]')];
        const previousButton = app.querySelector('#lectorAnterior');
        const nextButton = app.querySelector('#lectorSiguiente');
        const indicator = app.querySelector('#lectorIndicador');
        const progress = app.querySelector('#lectorProgresoLinea');
        const profileSelect = app.querySelector('#lectorPerfil');

        window.api?.speech.voices().then((voices) => {
            if (!profileSelect || !Array.from(voices || []).length) return;
            profileSelect.replaceChildren(...voices.map((voice) => {
                const option = document.createElement('option');
                option.value = voice.id;
                option.textContent = voice.name;
                return option;
            }));
        }).catch(() => {});
        const speedSelect = app.querySelector('#lectorVelocidad');
        const playButton = app.querySelector('#lectorReproducir');
        const storageKey = `earthrise-reader-position-${params.get('bookId')}`;
        let currentPage = Number(localStorage.getItem(storageKey) || 0);
        let narrationAudio = null;
        let narrationUrl = null;

        app.querySelector('#salirLector')?.addEventListener('click', () => {
            stopNarration();
            navigate(`#book?bookId=${bookId}`);
        });

        let narrationQueue = [];
        let narrationIndex = 0;
        let narrationRequestId = 0;

        function stopNarration() {
            narrationRequestId += 1;
            if (narrationAudio) {
                narrationAudio.pause();
                narrationAudio.currentTime = 0;
            }
            narrationQueue = [];
            narrationIndex = 0;
            if (narrationUrl) {
                URL.revokeObjectURL(narrationUrl);
                narrationUrl = null;
            }
            narrationAudio = null;
            app.querySelectorAll('.lector-texto.is-narrating').forEach((element) => element.classList.remove('is-narrating'));
            if (playButton) {
                playButton.disabled = false;
                playButton.classList.remove('is-playing');
                playButton.innerHTML = '<i data-lucide="play" aria-hidden="true"></i><span>Escuchar página</span>';
                window.lucide?.createIcons();
            }
        }

        function updatePlayButton(playing) {
            if (!playButton) return;
            playButton.classList.toggle('is-playing', playing);
            playButton.innerHTML = playing
                ? '<i data-lucide="pause" aria-hidden="true"></i><span>Pausar narración</span>'
                : '<i data-lucide="play" aria-hidden="true"></i><span>Escuchar página</span>';
            window.lucide?.createIcons();
        }

        async function narrateCurrentPage() {
            const textElement = pages[currentPage]?.querySelector('[data-reader-text]');
            if (!textElement) return;

            if (narrationAudio?.paused === false) {
                narrationAudio.pause();
                updatePlayButton(false);
                return;
            }
            if (narrationAudio?.paused && narrationAudio.currentTime > 0) {
                narrationAudio.play().then(() => updatePlayButton(true)).catch(() => updatePlayButton(false));
                return;
            }

            stopNarration();
            const requestId = narrationRequestId;
            textElement.classList.add('is-narrating');
            if (playButton) {
                playButton.disabled = true;
                playButton.innerHTML = '<i data-lucide="loader-circle" aria-hidden="true"></i><span>Preparando voz...</span>';
                window.lucide?.createIcons();
            }

            const result = await window.api?.speech.synthesize({
                text: textElement.textContent,
                profile: profileSelect?.value || 'female',
                speed: Number(speedSelect?.value || 1)
            });

            // The page changed or narration was stopped while the voice was being prepared.
            if (requestId !== narrationRequestId) return;

            if (playButton) playButton.disabled = false;
            if (!result?.success) {
                textElement.classList.remove('is-narrating');
                if (playButton) {
                    playButton.innerHTML = '<i data-lucide="volume-x" aria-hidden="true"></i><span>Voz no disponible</span>';
                    window.lucide?.createIcons();
                }
                return;
            }

            const binary = atob(result.wavBase64);
            const bytes = new Uint8Array(binary.length);
            for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
            narrationUrl = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
            narrationAudio = new Audio(narrationUrl);
            narrationAudio.onended = () => {
                textElement.classList.remove('is-narrating');
                stopNarration();
                if (currentPage < pages.length - 1) showPage(currentPage + 1);
            };
            narrationAudio.onerror = () => {
                textElement.classList.remove('is-narrating');
                stopNarration();
            };

            narrationAudio.play().then(() => updatePlayButton(true)).catch(() => updatePlayButton(false));
        }

        const updateProgress = (index) => {
            currentPage = Math.max(0, Math.min(pages.length - 1, index));
            localStorage.setItem(storageKey, String(currentPage));
            const title = app.querySelector('.lector-titulo strong')?.textContent?.trim();
            const cover = app.querySelector('.lector-ilustracion img')?.getAttribute('src') || '';
            localStorage.setItem('earthrise-last-reader', JSON.stringify({
                bookId: params.get('bookId'),
                title: title || 'Libro',
                cover,
                page: currentPage + 1,
                total: pages.length,
                updatedAt: Date.now()
            }));
            pages.forEach((page, pageIndex) => {
                page.classList.toggle('is-active', pageIndex === currentPage);
            });
            if (previousButton) previousButton.disabled = currentPage === 0;
            if (nextButton) nextButton.disabled = currentPage === pages.length - 1;
            if (indicator) indicator.textContent = `Página ${currentPage + 1} de ${pages.length}`;
            if (progress) progress.style.setProperty('--lector-progress', `${pages.length > 1 ? (currentPage / (pages.length - 1)) * 100 : 100}%`);
        };

        const showPage = (index) => {
            stopNarration();
            const targetPage = Math.max(0, Math.min(pages.length - 1, index));
            const scrollContainer = app.querySelector('#lectorPaginas');
            const target = pages[targetPage];
            if (scrollContainer && target) {
                scrollContainer.scrollTo({
                    top: target.offsetTop,
                    behavior: 'smooth'
                });
            }
            updateProgress(targetPage);
        };

        if (pages.length) {
            currentPage = Math.max(0, Math.min(pages.length - 1, currentPage));
            previousButton?.addEventListener('click', () => showPage(currentPage - 1));
            nextButton?.addEventListener('click', () => showPage(currentPage + 1));
            playButton?.addEventListener('click', narrateCurrentPage);

            const scrollContainer = app.querySelector('#lectorPaginas');
            if (scrollContainer && 'IntersectionObserver' in window) {
                const pageObserver = new IntersectionObserver((entries) => {
                    entries.forEach((entry) => {
                        entry.target.classList.toggle('is-in-view', entry.isIntersecting);
                    });
                }, {
                    root: scrollContainer,
                    rootMargin: '-8% 0px -8% 0px',
                    threshold: [0.18, 0.55]
                });
                pages.forEach((page) => pageObserver.observe(page));
            }

            if (scrollContainer) {
                let scrollFrame;
                scrollContainer.addEventListener('scroll', () => {
                    if (scrollFrame) cancelAnimationFrame(scrollFrame);
                    scrollFrame = requestAnimationFrame(() => {
                        const scrollRange = scrollContainer.scrollHeight - scrollContainer.clientHeight;
                        const scrollPercentage = scrollRange > 0
                            ? (scrollContainer.scrollTop / scrollRange) * 100
                            : 100;
                        if (progress) progress.style.setProperty('--lector-progress', `${Math.max(0, Math.min(100, scrollPercentage))}%`);

                        const containerTop = scrollContainer.getBoundingClientRect().top;
                        let nearestIndex = 0;
                        let nearestDistance = Number.POSITIVE_INFINITY;
                        pages.forEach((page, pageIndex) => {
                            const distance = Math.abs(page.getBoundingClientRect().top - containerTop);
                            if (distance < nearestDistance) {
                                nearestDistance = distance;
                                nearestIndex = pageIndex;
                            }
                        });
                        updateProgress(nearestIndex);
                    });
                }, { passive: true });

                requestAnimationFrame(() => {
                    const target = pages[currentPage];
                    if (target) {
                        scrollContainer.scrollTop = target.offsetTop - scrollContainer.offsetTop;
                        updateProgress(currentPage);
                    }
                });
            }

            let fontSize = 30;
            app.querySelector('#leerDisminuirTexto')?.addEventListener('click', () => {
                fontSize = Math.max(18, fontSize - 2);
                reader?.style.setProperty('--lector-font-size', `${fontSize}px`);
            });
            app.querySelector('#leerAumentarTexto')?.addEventListener('click', () => {
                fontSize = Math.min(48, fontSize + 2);
                reader?.style.setProperty('--lector-font-size', `${fontSize}px`);
            });

            document.addEventListener('keydown', readerKeyHandler);
        }

        function readerKeyHandler(event) {
            if (event.key === 'ArrowLeft') showPage(currentPage - 1);
            if (event.key === 'ArrowRight') showPage(currentPage + 1);
            if (event.code === 'Space' && event.target === document.body) {
                event.preventDefault();
                narrateCurrentPage();
            }
        }

        app.querySelector('#leerPantallaCompleta')?.addEventListener('click', () => {
            if (!document.fullscreenElement) reader?.requestFullscreen?.().catch(() => {});
            else document.exitFullscreen?.().catch(() => {});
        });

        window.addEventListener('beforeunload', stopNarration, { once: true });
    }

    window.ReaderController = { initialize };
})();
